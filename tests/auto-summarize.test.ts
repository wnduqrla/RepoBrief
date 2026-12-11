import { afterEach, describe, expect, it, vi } from 'vitest';
import { autoSummarizeWhenVisible } from '@/entrypoints/content/auto-summarize';

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  callback: IntersectionObserverCallback;
  disconnect = vi.fn();
  observe = vi.fn();

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    MockIntersectionObserver.instances.push(this);
  }
}

describe('autoSummarizeWhenVisible', () => {
  afterEach(() => {
    MockIntersectionObserver.instances = [];
    vi.unstubAllGlobals();
  });

  it('only starts once after the target becomes visible and a key is configured', async () => {
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
    const target = document.createElement('section');
    const hasApiKey = vi.fn(async () => true);
    const summarize = vi.fn();
    autoSummarizeWhenVisible(target, hasApiKey, summarize);

    const observer = MockIntersectionObserver.instances[0]!;
    expect(observer.observe).toHaveBeenCalledWith(target);
    observer.callback([{ isIntersecting: false } as IntersectionObserverEntry], observer as unknown as IntersectionObserver);
    expect(hasApiKey).not.toHaveBeenCalled();

    observer.callback([{ isIntersecting: true } as IntersectionObserverEntry], observer as unknown as IntersectionObserver);
    observer.callback([{ isIntersecting: true } as IntersectionObserverEntry], observer as unknown as IntersectionObserver);
    await vi.waitFor(() => expect(summarize).toHaveBeenCalledOnce());
    expect(hasApiKey).toHaveBeenCalledOnce();
    expect(observer.disconnect).toHaveBeenCalledOnce();
  });

  it('does not automatically start when no key is configured', async () => {
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
    const summarize = vi.fn();
    autoSummarizeWhenVisible(document.createElement('section'), async () => false, summarize);

    MockIntersectionObserver.instances[0]!.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      MockIntersectionObserver.instances[0] as unknown as IntersectionObserver,
    );
    await Promise.resolve();
    expect(summarize).not.toHaveBeenCalled();
  });

  it('does not start after the observer is cleaned up', async () => {
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
    const summarize = vi.fn();
    const cleanup = autoSummarizeWhenVisible(document.createElement('section'), async () => true, summarize);
    cleanup();

    MockIntersectionObserver.instances[0]!.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      MockIntersectionObserver.instances[0] as unknown as IntersectionObserver,
    );
    await Promise.resolve();
    expect(summarize).not.toHaveBeenCalled();
  });
});
