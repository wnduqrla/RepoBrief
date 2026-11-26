/** 포인터가 delayMs 이상 머물면 cb를 한 번만 부른다. 스쳐 지나가는 마우스로 GitHub 요청 한도를 쓰지 않기 위해서. */
export function onHoverIntent(el: HTMLElement, delayMs: number, cb: () => void): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let fired = false;
  el.addEventListener('pointerenter', () => {
    if (fired) return;
    timer = setTimeout(() => {
      fired = true;
      cb();
    }, delayMs);
  });
  el.addEventListener('pointerleave', () => clearTimeout(timer));
}
