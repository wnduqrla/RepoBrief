import { generateKeyPairSync, createVerify } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createJwt, publishToWebStore, type ServiceAccountKey } from '../scripts/cws-publish.ts';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const key: ServiceAccountKey = {
  client_email: 'publisher@example.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Fake fetch that answers by URL suffix and records every call. */
function fakeFetch(routes: Record<string, (Response | (() => Response))[]>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, init });
    const match = Object.keys(routes).find((suffix) => u.endsWith(suffix));
    const queue = match ? routes[match] : undefined;
    const next = queue?.length && queue.length > 1 ? queue.shift() : queue?.[0];
    if (!next) throw new Error(`unexpected request ${u}`);
    return typeof next === 'function' ? next() : next.clone();
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

const base = {
  zip: new Uint8Array([1, 2, 3]),
  publisherId: 'pub-1',
  extensionId: 'ext-1',
  key,
  sleep: async () => {},
  log: () => {},
};

describe('createJwt', () => {
  it('signs a jwt-bearer assertion with the Chrome Web Store scope', () => {
    const jwt = createJwt(key, 1_000);
    const [header, claims, sig] = jwt.split('.');
    const payload = JSON.parse(Buffer.from(claims!, 'base64url').toString());
    expect(payload).toMatchObject({
      iss: key.client_email,
      scope: 'https://www.googleapis.com/auth/chromewebstore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_000,
      exp: 4_600,
    });
    const ok = createVerify('RSA-SHA256').update(`${header}.${claims}`).verify(publicKey, Buffer.from(sig!, 'base64url'));
    expect(ok).toBe(true);
  });
});

describe('publishToWebStore', () => {
  it('uploads the zip and submits it for review', async () => {
    const { fn, calls } = fakeFetch({
      '/token': [json({ access_token: 'tok' })],
      ':fetchStatus': [json({})],
      ':upload': [json({ uploadState: 'SUCCEEDED', crxVersion: '1.1.0' })],
      ':publish': [json({ state: 'PENDING_REVIEW' })],
    });

    await expect(publishToWebStore({ ...base, fetchFn: fn })).resolves.toBe('PENDING_REVIEW');

    const upload = calls.find((c) => c.url.endsWith(':upload'))!;
    expect(upload.url).toBe('https://chromewebstore.googleapis.com/upload/v2/publishers/pub-1/items/ext-1:upload');
    expect(upload.init?.headers).toMatchObject({ Authorization: 'Bearer tok' });
    expect(upload.init?.body).toBe(base.zip);
    const publish = calls.find((c) => c.url.endsWith(':publish'))!;
    expect(publish.url).toBe('https://chromewebstore.googleapis.com/v2/publishers/pub-1/items/ext-1:publish');
  });

  it('polls fetchStatus while the upload is still processing', async () => {
    const { fn, calls } = fakeFetch({
      '/token': [json({ access_token: 'tok' })],
      ':fetchStatus': [json({}), json({ lastAsyncUploadState: 'IN_PROGRESS' }), json({ lastAsyncUploadState: 'SUCCEEDED' })],
      ':upload': [json({ uploadState: 'IN_PROGRESS' })],
      ':publish': [json({ state: 'PENDING_REVIEW' })],
    });

    await publishToWebStore({ ...base, fetchFn: fn });

    expect(calls.filter((c) => c.url.endsWith(':fetchStatus'))).toHaveLength(3);
  });

  it('stops before uploading when the previous version is still in review', async () => {
    const { fn, calls } = fakeFetch({
      '/token': [json({ access_token: 'tok' })],
      ':fetchStatus': [json({ submittedItemRevisionStatus: { state: 'PENDING_REVIEW' } })],
    });

    await expect(publishToWebStore({ ...base, fetchFn: fn })).rejects.toThrow(/still pending review/);
    expect(calls.some((c) => c.url.endsWith(':upload'))).toBe(false);
  });

  it('fails when the upload is rejected', async () => {
    const { fn } = fakeFetch({
      '/token': [json({ access_token: 'tok' })],
      ':fetchStatus': [json({})],
      ':upload': [json({ error: { message: 'version must be greater' } }, 400)],
    });

    await expect(publishToWebStore({ ...base, fetchFn: fn })).rejects.toThrow(/Upload failed: HTTP 400[\s\S]*version must be greater/);
  });

  it('fails when the upload ends in FAILED', async () => {
    const { fn, calls } = fakeFetch({
      '/token': [json({ access_token: 'tok' })],
      ':fetchStatus': [json({})],
      ':upload': [json({ uploadState: 'FAILED' })],
    });

    await expect(publishToWebStore({ ...base, fetchFn: fn })).rejects.toThrow(/uploadState: FAILED/);
    expect(calls.some((c) => c.url.endsWith(':publish'))).toBe(false);
  });
});
