import { getCached, setCached } from '@/lib/cache';
import { streamGenerate } from '@/lib/gemini';
import { createRepoContextLoader } from '@/lib/readme';
import { apiKeyItem, getLocale, modelItem } from '@/lib/settings';
import { prefetchIfNeeded, summarize, type SummarizeDeps } from '@/lib/summarize';
import { SUMMARIZE_PORT, type BgMessage, type SummarizeRequest } from '@/lib/types';

export default defineBackground(() => {
  const loader = createRepoContextLoader();

  const deps: SummarizeDeps = {
    getApiKey: () => apiKeyItem.getValue(),
    getModel: () => modelItem.getValue(),
    getLocale: () => getLocale(),
    loadContext: (ref, hint) => loader.load(ref, hint),
    stream: (apiKey, model, body, signal) => streamGenerate(apiKey, model, body, { signal }),
    getCached: (ref, model, locale) => getCached(ref, model, locale),
    setCached,
    now: () => Date.now(),
  };

  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void browser.runtime.openOptionsPage();
  });

  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== SUMMARIZE_PORT) return;
    const controller = new AbortController();
    port.onDisconnect.addListener(() => controller.abort());
    port.onMessage.addListener((msg: SummarizeRequest) => {
      if (msg?.type !== 'summarize') return;
      void summarize(msg.ref, deps, (event) => port.postMessage(event), controller.signal, msg.hint);
    });
  });

  browser.runtime.onMessage.addListener((msg: BgMessage) => {
    if (msg?.type === 'prefetch') void prefetchIfNeeded(msg.ref, deps, loader.prefetch, msg.hint);
    if (msg?.type === 'open-options') void browser.runtime.openOptionsPage();
  });
});
