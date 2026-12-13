import { describe, expect, it, vi } from 'vitest';
import { createAutoSummary, type VisibilityWatcher } from '@/entrypoints/content/auto-summary';

function setup(enabled = true) {
  const cbs = new Map<Element, (visible: boolean) => void>();
  const watcher: VisibilityWatcher = { watch: (el, cb) => cbs.set(el, cb) };
  const timers: { fn: () => void; ms: number }[] = [];
  const state = { enabled };
  const auto = createAutoSummary({
    watcher,
    isEnabled: () => state.enabled,
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
  });
  const card = (key: string) => {
    const el = document.createElement('article');
    const open = vi.fn();
    auto.register(key, el, open);
    return { el, open, show: () => cbs.get(el)!(true), hide: () => cbs.get(el)!(false) };
  };
  return { auto, card, timers, state };
}

describe('createAutoSummary', () => {
  it('켜져 있으면 보이는 순간 한 번 연다', () => {
    const { card } = setup();
    const a = card('o/r');
    expect(a.open).not.toHaveBeenCalled();
    a.show();
    a.show();
    expect(a.open).toHaveBeenCalledOnce();
  });

  it('꺼져 있으면 열지 않는다', () => {
    const { card } = setup(false);
    const a = card('o/r');
    a.show();
    expect(a.open).not.toHaveBeenCalled();
  });

  it('접었다가 다시 보여도 다시 열지 않는다', () => {
    const { card } = setup();
    const a = card('o/r');
    a.show();
    a.hide();
    a.show();
    expect(a.open).toHaveBeenCalledOnce();
  });

  it('같은 레포 카드가 둘이면 처음 보인 카드만 연다', () => {
    const { card } = setup();
    const first = card('o/r');
    const second = card('o/r');
    second.show();
    first.show();
    expect(second.open).toHaveBeenCalledOnce();
    expect(first.open).not.toHaveBeenCalled();
  });

  it('paused를 받으면 시간이 지난 뒤 보이는 카드를 다시 연다', () => {
    const { auto, card, timers } = setup();
    const a = card('o/r');
    const b = card('x/y');
    const c = card('p/q');
    a.show();
    b.show();
    auto.paused('o/r', 30);
    auto.paused('x/y', 30);
    // 재시도 예약은 한 번만
    expect(timers).toHaveLength(1);
    expect(timers[0]!.ms).toBe(30_000);
    b.hide();
    c.show(); // 멈춘 동안 새로 보인 카드도 백그라운드가 paused로 돌려준다
    auto.paused('p/q', 25);
    expect(timers).toHaveLength(1);

    timers[0]!.fn();
    expect(a.open).toHaveBeenCalledTimes(2);
    expect(b.open).toHaveBeenCalledOnce(); // 지금은 안 보이므로 다시 열지 않는다
    expect(c.open).toHaveBeenCalledTimes(2);

    // 재시도가 끝났으니 다음 paused는 새로 예약한다
    auto.paused('o/r', 10);
    expect(timers).toHaveLength(2);
  });

  it('한도 오류는 그 카드를 다시 열지 않고 나머지를 재개한다', () => {
    const { auto, card, timers } = setup();
    const a = card('o/r');
    const b = card('x/y');
    a.show();
    auto.rateLimited(30);
    expect(timers).toHaveLength(1);
    expect(timers[0]!.ms).toBe(30_000);
    b.show(); // 멈춘 동안 보인 카드는 백그라운드가 paused로 돌려준다
    auto.paused('x/y', 28);
    auto.rateLimited(30);
    expect(timers).toHaveLength(1); // 예약은 한 번만

    timers[0]!.fn();
    expect(a.open).toHaveBeenCalledOnce(); // 오류를 보여 주는 박스는 그대로 둔다
    expect(b.open).toHaveBeenCalledTimes(2);

    auto.rateLimited(5);
    expect(timers).toHaveLength(2);
  });

  it('재시도 없는 paused(키 없음)는 다시 열지 않는다', () => {
    const { auto, card, timers } = setup();
    const a = card('o/r');
    a.show();
    auto.paused('o/r');
    expect(timers).toHaveLength(0);
    expect(a.open).toHaveBeenCalledOnce();
  });

  it('재시도 시각에 꺼져 있으면 열지 않는다', () => {
    const { auto, card, timers, state } = setup();
    const a = card('o/r');
    a.show();
    auto.paused('o/r', 5);
    state.enabled = false;
    timers[0]!.fn();
    expect(a.open).toHaveBeenCalledOnce();
  });

  it('설정을 켜면 이미 보이는 카드를 연다', () => {
    const { auto, card, state } = setup(false);
    const a = card('o/r');
    const b = card('x/y');
    a.show();
    auto.enabledChanged();
    expect(a.open).not.toHaveBeenCalled();
    state.enabled = true;
    auto.enabledChanged();
    expect(a.open).toHaveBeenCalledOnce();
    expect(b.open).not.toHaveBeenCalled();
  });
});
