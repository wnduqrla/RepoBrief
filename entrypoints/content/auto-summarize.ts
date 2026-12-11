export function autoSummarizeWhenVisible(
  target: HTMLElement,
  hasApiKey: () => Promise<boolean>,
  summarize: () => void,
): () => void {
  let active = true;
  let triggered = false;
  const observer = new IntersectionObserver((entries) => {
    if (!active || triggered || !entries.some((entry) => entry.isIntersecting)) return;
    triggered = true;
    observer.disconnect();
    void hasApiKey()
      .then((configured) => {
        if (active && configured) summarize();
      })
      .catch(() => {});
  });
  observer.observe(target);
  return () => {
    active = false;
    observer.disconnect();
  };
}
