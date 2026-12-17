import { describe, expect, it, vi } from 'vitest';
import { createAutoSummary, type VisibilityWatcher } from '@/entrypoints/content/auto-summary';

function setup(enabled = true) {
  const cbs = new Map<Element, (visible: boolean) => void>();
  const removers = new Map<Element, (() => void) | undefined>();
  const watcher: VisibilityWatcher = {
    watch: (el, cb, onRemoved) => {
      cbs.set(el, cb);
      removers.set(el, onRemoved);
    },
  };
  const timers: { fn: () => void; ms: number }[] = [];
  const state = { enabled };
  const auto = createAutoSummary({
    watcher,
    isEnabled: () => state.enabled,
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
  });
  const card = (key: string, onRemoved?: () => void) => {
    const el = document.createElement('article');
    const open = vi.fn();
    auto.register(key, el, open, onRemoved);
    return {
      el,
      open,
      show: () => cbs.get(el)!(true),
      hide: () => cbs.get(el)!(false),
      remove: () => removers.get(el)?.(),
    };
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

  it('같은 레포 카드가 여러 개면 보이는 카드마다 연다', () => {
    const { card } = setup();
    const first = card('o/r');
    const second = card('o/r');
    second.show();
    first.show();
    first.show();
    expect(second.open).toHaveBeenCalledOnce();
    expect(first.open).toHaveBeenCalledOnce();
  });

  it('사용자가 열거나 접은 레포는 같은 레포의 다른 카드도 열지 않는다', () => {
    const { auto, card } = setup();
    const a = card('o/r');
    a.show();
    auto.userToggled('o/r'); // 자동으로 열린 박스를 사용자가 접었다
    const other = card('o/r');
    other.show();
    expect(other.open).not.toHaveBeenCalled();
    // 뒤로 가기로 다시 만든 카드도 마찬가지
    a.remove();
    const back = card('o/r');
    back.show();
    expect(back.open).not.toHaveBeenCalled();
  });

  it('paused는 그 레포의 카드를 모두 다시 열 수 있게 한다', () => {
    const { auto, card, timers } = setup();
    const a = card('o/r');
    const b = card('o/r');
    const c = card('x/y');
    a.show();
    b.show();
    c.show();
    auto.paused('o/r', 30);
    timers[0]!.fn();
    expect(a.open).toHaveBeenCalledTimes(2);
    expect(b.open).toHaveBeenCalledTimes(2);
    expect(c.open).toHaveBeenCalledOnce();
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
    c.show(); // 재개를 기다리는 동안이라 열지 않는다
    expect(c.open).not.toHaveBeenCalled();

    timers[0]!.fn();
    expect(a.open).toHaveBeenCalledTimes(2);
    expect(b.open).toHaveBeenCalledOnce(); // 지금은 안 보이므로 다시 열지 않는다
    expect(c.open).toHaveBeenCalledOnce();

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
    b.show(); // 재개를 기다리는 동안이라 열지 않는다
    auto.rateLimited(30);
    expect(timers).toHaveLength(1); // 예약은 한 번만
    expect(b.open).not.toHaveBeenCalled();

    timers[0]!.fn();
    expect(a.open).toHaveBeenCalledOnce(); // 오류를 보여 주는 박스는 그대로 둔다
    expect(b.open).toHaveBeenCalledOnce();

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

  it('재개를 기다리는 동안 새로 보인 카드는 열지 않는다', () => {
    const { auto, card, timers } = setup();
    const a = card('o/r');
    const b = card('x/y');
    a.show();
    auto.paused('o/r', 30);
    b.show();
    auto.enabledChanged();
    expect(a.open).toHaveBeenCalledOnce();
    expect(b.open).not.toHaveBeenCalled();
    timers[0]!.fn();
    expect(a.open).toHaveBeenCalledTimes(2);
    expect(b.open).toHaveBeenCalledOnce();
  });

  it('키 없음 paused 뒤에는 설정이 바뀌기 전까지 열지 않는다', () => {
    const { auto, card, timers } = setup();
    const a = card('o/r');
    const b = card('x/y');
    a.show();
    auto.paused('o/r');
    b.show();
    a.hide();
    a.show();
    expect(timers).toHaveLength(0);
    expect(a.open).toHaveBeenCalledOnce();
    expect(b.open).not.toHaveBeenCalled();
    auto.enabledChanged();
    expect(a.open).toHaveBeenCalledTimes(2);
    expect(b.open).toHaveBeenCalledOnce();
  });

  it('자동 상자가 잘못된 키 오류를 받으면 자동 요약을 멈춘다', () => {
    const { auto, card, timers } = setup();
    const a = card('o/r');
    const b = card('x/y');
    a.show();
    auto.invalidKey();
    b.show();
    a.hide();
    a.show();
    expect(timers).toHaveLength(0);
    // 오류를 보여 주는 카드는 기억에 남아 다시 열지 않는다
    expect(a.open).toHaveBeenCalledOnce();
    expect(b.open).not.toHaveBeenCalled();
    auto.enabledChanged();
    expect(a.open).toHaveBeenCalledOnce();
    expect(b.open).toHaveBeenCalledOnce();
  });

  it('사용자가 직접 연 레포는 재개 때 다시 열지 않는다', () => {
    const { auto, card, timers } = setup();
    const a = card('o/r');
    const b = card('x/y');
    a.show();
    auto.paused('o/r', 30);
    b.show(); // 재개 대기 중이라 열리지 않았다
    auto.userToggled('x/y'); // 사용자가 눌러 열었다가 접었다
    timers[0]!.fn();
    expect(a.open).toHaveBeenCalledTimes(2);
    expect(b.open).not.toHaveBeenCalled();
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

  it('카드가 사라지면 진행 중인 자동 요청을 끊고, 다시 만든 카드는 연다', () => {
    const { auto, card, timers } = setup();
    const dispose = vi.fn();
    const a = card('o/r', dispose);
    a.show();
    a.remove();
    expect(dispose).toHaveBeenCalledOnce();
    // 사라진 카드는 재개 때 열지 않는다
    auto.rateLimited(1);
    timers[0]!.fn();
    expect(a.open).toHaveBeenCalledOnce();
    // 뒤로 가기로 다시 만든 카드는 새 카드라 연다(끝난 요약은 캐시에서 바로 온다)
    const back = card('o/r');
    back.show();
    expect(back.open).toHaveBeenCalledOnce();
  });
});
