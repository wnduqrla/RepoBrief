// Uploads a zip to the Chrome Web Store and submits it for review (Chrome Web Store API V2),
// authenticating as a service account. No dependencies: the JWT is signed with node:crypto.
// Usage: node scripts/cws-publish.ts <zip-path>
// Env: CWS_SERVICE_ACCOUNT_KEY (service account JSON key), CWS_PUBLISHER_ID, CWS_EXTENSION_ID
import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const SCOPE = 'https://www.googleapis.com/auth/chromewebstore';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://chromewebstore.googleapis.com';

export interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

type Fetch = typeof fetch;

const base64url = (input: string | Buffer) => Buffer.from(input).toString('base64url');

/** Signed JWT assertion for the OAuth 2.0 service account flow. */
export function createJwt(key: ServiceAccountKey, nowSeconds: number): string {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(JSON.stringify({
    iss: key.client_email,
    scope: SCOPE,
    aud: key.token_uri ?? TOKEN_URL,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  }));
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(key.private_key);
  return `${header}.${claims}.${base64url(signature)}`;
}

async function call<T>(fetchFn: Fetch, url: string, init: RequestInit, what: string): Promise<T> {
  const res = await fetchFn(url, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`${what} failed: HTTP ${res.status}\n${text}`);
  return (text ? JSON.parse(text) : {}) as T;
}

export async function getAccessToken(key: ServiceAccountKey, fetchFn: Fetch, nowSeconds = Math.floor(Date.now() / 1000)): Promise<string> {
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: createJwt(key, nowSeconds),
  });
  const json = await call<{ access_token?: string }>(fetchFn, key.token_uri ?? TOKEN_URL, { method: 'POST', body }, 'Token request');
  if (!json.access_token) throw new Error('Token response had no access_token');
  return json.access_token;
}

interface ItemStatus {
  submittedItemRevisionStatus?: { state?: string };
  lastAsyncUploadState?: string;
}

export interface PublishOptions {
  zip: Uint8Array<ArrayBuffer>;
  publisherId: string;
  extensionId: string;
  key: ServiceAccountKey;
  fetchFn?: Fetch;
  sleep?: (ms: number) => Promise<void>;
  log?: (msg: string) => void;
}

const IN_PROGRESS = new Set(['IN_PROGRESS', 'UPLOAD_IN_PROGRESS']);

/** Upload the zip, wait for processing, then submit for review. Returns the item state after publish. */
export async function publishToWebStore(opts: PublishOptions): Promise<string> {
  const fetchFn = opts.fetchFn ?? fetch;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const log = opts.log ?? console.log;
  const item = `publishers/${opts.publisherId}/items/${opts.extensionId}`;

  const token = await getAccessToken(opts.key, fetchFn);
  const auth = { Authorization: `Bearer ${token}` };
  const fetchStatus = () => call<ItemStatus>(fetchFn, `${API}/v2/${item}:fetchStatus`, { headers: auth }, 'fetchStatus');

  // A version still in review blocks a new submission, so fail early with a clear message.
  const before = await fetchStatus();
  if (before.submittedItemRevisionStatus?.state === 'PENDING_REVIEW') {
    throw new Error('The previous version is still pending review. Wait for it (or cancel it in the dashboard), then re-run this job.');
  }

  log(`Uploading ${opts.zip.byteLength} bytes…`);
  const upload = await call<{ uploadState?: string; crxVersion?: string }>(fetchFn, `${API}/upload/v2/${item}:upload`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/zip' },
    body: opts.zip,
  }, 'Upload');

  let state = upload.uploadState;
  for (let i = 0; state && IN_PROGRESS.has(state) && i < 24; i++) {
    await sleep(5000);
    state = (await fetchStatus()).lastAsyncUploadState;
  }
  if (state !== 'SUCCEEDED') throw new Error(`Upload did not succeed (uploadState: ${state ?? 'missing'})`);
  log(`Uploaded${upload.crxVersion ? ` version ${upload.crxVersion}` : ''}.`);

  const published = await call<{ state?: string; warningInfo?: { warnings?: { reason?: string; description?: string }[] } }>(
    fetchFn, `${API}/v2/${item}:publish`,
    { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ publishType: 'DEFAULT_PUBLISH' }) },
    'Publish',
  );
  for (const w of published.warningInfo?.warnings ?? []) log(`warning: ${w.reason ?? ''} ${w.description ?? ''}`.trim());
  log(`Submitted. Item state: ${published.state ?? 'unknown'}`);
  return published.state ?? 'unknown';
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

async function main(): Promise<void> {
  const zipPath = process.argv[2];
  if (!zipPath) throw new Error('usage: node scripts/cws-publish.ts <zip-path>');
  await publishToWebStore({
    zip: await readFile(zipPath),
    publisherId: requireEnv('CWS_PUBLISHER_ID'),
    extensionId: requireEnv('CWS_EXTENSION_ID'),
    key: JSON.parse(requireEnv('CWS_SERVICE_ACCOUNT_KEY')) as ServiceAccountKey,
  });
}

if (import.meta.main) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
