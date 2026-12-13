import { describe, expect, it, vi } from 'vitest';
import type { PanelState } from '@/components/summary-panel';
import { createSummaryController, type PortLike } from '@/entrypoints/content/controller';
import { RATE_LIMIT_PAUSE_DEFAULT_SEC } from '@/lib/batcher';
import type { SummarizeEvent } from '@/lib/types';

const ref = { owner: 'o', name: 'r' };

function fakePort() {
  let onMsg: (e: SummarizeEvent) => void = () => {};
  let onDisc: () => void = () => {};
  const port: PortLike & { emit(e: SummarizeEvent): void; drop(): void } = {
    postMessage: vi.fn(),
    onMessage: { addListener: (cb) => (onMsg = cb) },
    onDisconnect: { addListener: (cb) => (onDisc = cb) },
    disconnect: vi.fn(),
    emit: (e) => onMsg(e),
    drop: () => onDisc(),
  };
  return port;
}

function setup(hint?: { description?: string; language?: string | null }) {
  const ports: ReturnType<typeof fakePort>[] = [];
  const states: PanelState[] = [];
  const visible: boolean[] = [];
  const expanded: boolean[] = [];
  const openOptions = vi.fn();
  const onPaused = vi.fn();
  const onRateLimited = vi.fn();
  const onUserOpen = vi.fn();
  const onInvalidKey = vi.fn();
  const c = createSummaryController({
    ref,
    hint,
    connect: () => {
      const p = fakePort();
      ports.push(p);
      return p;
    },
    panel: { render: (s) => states.push(s), setVisible: (v) => visible.push(v) },
    button: { setExpanded: (v) => expanded.push(v) },
    openOptions,
    getModel: () => 'gemini-3.1-flash-lite',
    onPaused,
    onRateLimited,
    onUserOpen,
    onInvalidKey,
  });
  return { c, ports, states, visible, expanded, openOptions, onPaused, onRateLimited, onUserOpen, onInvalidKey };
}

describe('createSummaryController', () => {
  it('열면 즉시 스켈레톤(모델명)과 함께 보이고 요청을 보낸다', () => {
    const { c, ports, states, visible, expanded } = setup();
    c.toggle();
    expect(visible.at(-1)).toBe(true);
    expect(expanded.at(-1)).toBe(true);
    expect(states[0]).toEqual({ status: 'loading', model: 'gemini-3.1-flash-lite' });
    expect(ports[0]!.postMessage).toHaveBeenCalledWith({ type: 'summarize', ref });
  });

  it('요청에 hint를 함께 보낸다', () => {
    const hint = { description: 'd', language: 'Go' };
    const { c, ports } = setup(hint);
    c.toggle();
    expect(ports[0]!.postMessage).toHaveBeenCalledWith({ type: 'summarize', ref, hint });
  });

  it('delta는 파싱해 streaming, done이면 연결을 닫는다', () => {
    const { c, ports, states } = setup();
    c.toggle();
    ports[0]!.emit({ type: 'start', model: 'gemini-3.8-flash' });
    ports[0]!.emit({ type: 'delta', text: '문제: A\n해결: B' });
    expect(states.at(-1)).toEqual({ status: 'streaming', model: 'gemini-3.8-flash', partial: { problem: 'A', solution: 'B' } });
    const summary = { problem: 'A', solution: 'B', audience: 'C' };
    ports[0]!.emit({ type: 'done', summary, model: 'gemini-3.8-flash', lowInfo: false, cached: false });
    expect(states.at(-1)).toEqual({ status: 'done', model: 'gemini-3.8-flash', summary, lowInfo: false });
    expect(ports[0]!.disconnect).toHaveBeenCalled();
  });

  it('완료 전에 연결이 끊기면 network 오류를 보여준다', () => {
    const { c, ports, states } = setup();
    c.toggle();
    ports[0]!.drop();
    expect(states.at(-1)).toMatchObject({ status: 'error', kind: 'network' });
  });

  it('완료 후 끊김은 무시한다', () => {
    const { c, ports, states } = setup();
    c.toggle();
    ports[0]!.emit({ type: 'done', summary: { problem: 'A', solution: 'B', audience: 'C' }, model: 'gemini-3.1-flash-lite', lowInfo: false, cached: true });
    const n = states.length;
    ports[0]!.drop();
    expect(states).toHaveLength(n);
  });

  it('닫으면 숨기고 연결을 끊으며, 이후 이벤트는 무시한다', () => {
    const { c, ports, states, visible, expanded } = setup();
    c.toggle();
    c.toggle();
    expect(visible.at(-1)).toBe(false);
    expect(expanded.at(-1)).toBe(false);
    expect(ports[0]!.disconnect).toHaveBeenCalled();
    const n = states.length;
    ports[0]!.emit({ type: 'delta', text: '문제: X' });
    ports[0]!.drop();
    expect(states).toHaveLength(n);
  });

  it('다시 시도는 새 연결로 처음부터 요약한다', () => {
    const { c, ports, states } = setup();
    c.toggle();
    ports[0]!.emit({ type: 'error', kind: 'network' });
    const err = states.at(-1) as Extract<PanelState, { status: 'error' }>;
    err.onRetry();
    expect(ports).toHaveLength(2);
    expect(ports[1]!.postMessage).toHaveBeenCalledWith({ type: 'summarize', ref });
    expect(states.at(-1)).toEqual({ status: 'loading', model: 'gemini-3.1-flash-lite' });
  });

  it('설정 열기는 openOptions를 부른다', () => {
    const { c, ports, states, openOptions } = setup();
    c.toggle();
    ports[0]!.emit({ type: 'error', kind: 'no-key' });
    (states.at(-1) as Extract<PanelState, { status: 'error' }>).onOpenOptions();
    expect(openOptions).toHaveBeenCalledOnce();
  });

  it('연결 자체가 실패하면 unknown 오류', () => {
    const states: PanelState[] = [];
    const c = createSummaryController({
      ref,
      connect: () => {
        throw new Error('Extension context invalidated.');
      },
      panel: { render: (s) => states.push(s), setVisible: () => {} },
      button: { setExpanded: () => {} },
      openOptions: () => {},
      getModel: () => 'gemini-3.1-flash-lite',
    });
    c.toggle();
    expect(states.at(-1)).toMatchObject({ status: 'error', kind: 'unknown' });
  });

  it('오류에 진단 정보가 있으면 콘솔(info)에 남긴다 — 확장 오류 페이지에는 쌓이지 않게', () => {
    const warn = vi.spyOn(console, 'info').mockImplementation(() => {});
    const { c, ports } = setup();
    c.toggle();
    ports[0]!.emit({ type: 'error', kind: 'unknown', detail: 'gemini http 503 UNAVAILABLE: busy' });
    expect(warn).toHaveBeenCalledWith('[RepoBrief] o/r 요약 실패:', 'unknown', 'gemini http 503 UNAVAILABLE: busy');
    warn.mockRestore();
  });

  it('open(auto)은 auto: true로 요청한다', () => {
    const { c, ports } = setup();
    c.open({ auto: true });
    expect(ports[0]!.postMessage).toHaveBeenCalledWith({ type: 'summarize', ref, auto: true });
  });

  it('자동으로 연 상자는 요약이 시작되기 전엔 펼치지 않는다', () => {
    const { c, ports, states, visible, expanded } = setup();
    c.open({ auto: true });
    expect(visible).toEqual([]);
    expect(expanded).toEqual([]);
    expect(states).toEqual([]);
    ports[0]!.emit({ type: 'start', model: 'gemini-3.8-flash' });
    expect(visible.at(-1)).toBe(true);
    expect(expanded.at(-1)).toBe(true);
    expect(states).toEqual([{ status: 'loading', model: 'gemini-3.8-flash' }]);

    // 캐시된 요약은 done만 온다: 그때 펼친다
    const second = setup();
    second.c.open({ auto: true });
    const summary = { problem: 'A', solution: 'B', audience: 'C' };
    second.ports[0]!.emit({ type: 'done', summary, model: 'gemini-3.1-flash-lite', lowInfo: false, cached: true });
    expect(second.visible).toEqual([true]);
    expect(second.expanded).toEqual([true]);
    expect(second.states.at(-1)).toMatchObject({ status: 'done', summary });
  });

  it('시작 전에 paused를 받으면 아무것도 보이지 않는다', () => {
    const { c, ports, states, visible, expanded, onPaused } = setup();
    c.open({ auto: true });
    ports[0]!.emit({ type: 'paused', retryAfterSec: 30 });
    expect(visible).not.toContain(true);
    expect(expanded).not.toContain(true);
    expect(states).toEqual([]);
    expect(ports[0]!.disconnect).toHaveBeenCalled();
    expect(onPaused).toHaveBeenCalledWith(30);
    // 다시 자동으로 열 수 있다
    c.open({ auto: true });
    expect(ports).toHaveLength(2);
  });

  it('숨은 채 진행 중인 자동 요청을 누르면 바로 펼치고, 그 뒤 paused면 직접 요청으로 다시 보낸다', () => {
    const { c, ports, states, visible, onPaused, onUserOpen } = setup();
    c.open({ auto: true });
    c.toggle();
    expect(onUserOpen).toHaveBeenCalledOnce();
    expect(visible.at(-1)).toBe(true);
    expect(states.at(-1)).toEqual({ status: 'loading', model: 'gemini-3.1-flash-lite' });
    expect(ports).toHaveLength(1);
    ports[0]!.emit({ type: 'paused', retryAfterSec: 30 });
    expect(onPaused).not.toHaveBeenCalled();
    expect(ports).toHaveLength(2);
    expect(ports[1]!.postMessage).toHaveBeenCalledWith({ type: 'summarize', ref });
    expect(visible.at(-1)).toBe(true);
    // 다음 누름은 접는다
    c.toggle();
    expect(visible.at(-1)).toBe(false);
  });

  it('직접 열 때만 onUserOpen을 부른다', () => {
    const { c, onUserOpen } = setup();
    c.toggle();
    c.toggle();
    expect(onUserOpen).toHaveBeenCalledOnce();
    c.open({ auto: true });
    expect(onUserOpen).toHaveBeenCalledOnce();
  });

  it('open()은 클릭처럼 auto 없이 요청한다', () => {
    const { c, ports } = setup();
    c.open();
    expect(ports[0]!.postMessage).toHaveBeenCalledWith({ type: 'summarize', ref });
    expect((ports[0]!.postMessage as ReturnType<typeof vi.fn>).mock.calls[0]![0]).not.toHaveProperty('auto');
  });

  it('paused를 받으면 오류 없이 접고 onPaused를 부른다', () => {
    const { c, ports, states, visible, expanded, onPaused } = setup();
    c.open({ auto: true });
    ports[0]!.emit({ type: 'start', model: 'gemini-3.1-flash-lite' });
    ports[0]!.emit({ type: 'paused', retryAfterSec: 30 });
    expect(states.some((s) => s.status === 'error')).toBe(false);
    expect(visible.at(-1)).toBe(false);
    expect(expanded.at(-1)).toBe(false);
    expect(ports[0]!.disconnect).toHaveBeenCalled();
    expect(onPaused).toHaveBeenCalledWith(30);
    // 접힌 뒤 끊김은 오류로 보이지 않는다
    ports[0]!.drop();
    expect(states.some((s) => s.status === 'error')).toBe(false);
    // 다시 열 수 있다
    c.toggle();
    expect(ports).toHaveLength(2);
    expect(visible.at(-1)).toBe(true);
  });

  it('재시도 없는 paused는 onPaused(undefined)', () => {
    const { c, ports, onPaused } = setup();
    c.open({ auto: true });
    ports[0]!.emit({ type: 'paused' });
    expect(onPaused).toHaveBeenCalledWith(undefined);
  });

  it('이미 열려 있으면 open은 아무것도 안 한다', () => {
    const { c, ports, states } = setup();
    c.toggle();
    const n = states.length;
    c.open({ auto: true });
    c.open();
    expect(ports).toHaveLength(1);
    expect(states).toHaveLength(n);
  });

  it('자동으로 연 상자도 한도 오류는 보여 주고 재개를 예약한다', () => {
    const { c, ports, states, visible, expanded, onPaused, onRateLimited } = setup();
    c.open({ auto: true });
    ports[0]!.emit({ type: 'error', kind: 'rate-limited', retryAfterSec: 20 });
    expect(states.at(-1)).toMatchObject({ status: 'error', kind: 'rate-limited', retryAfterSec: 20 });
    expect(visible.at(-1)).toBe(true);
    expect(expanded.at(-1)).toBe(true);
    expect(ports[0]!.disconnect).toHaveBeenCalled();
    expect(onRateLimited).toHaveBeenLastCalledWith(20);
    expect(onPaused).not.toHaveBeenCalled();

    // 다시 시도 없이 접었다 열면 새 요청(클릭)
    c.toggle();
    c.open({ auto: true });
    ports[1]!.emit({ type: 'error', kind: 'github-rate-limited' });
    expect(states.at(-1)).toMatchObject({ status: 'error', kind: 'github-rate-limited' });
    expect(onRateLimited).toHaveBeenLastCalledWith(RATE_LIMIT_PAUSE_DEFAULT_SEC);

    // 다른 오류는 재개를 예약하지 않는다
    c.toggle();
    c.open({ auto: true });
    ports[2]!.emit({ type: 'error', kind: 'busy' });
    expect(states.at(-1)).toMatchObject({ status: 'error', kind: 'busy' });
    expect(onRateLimited).toHaveBeenCalledTimes(2);
  });

  it('숨은 자동 상자는 연결이 끊겨도 펼치지 않는다', () => {
    const { c, ports, states, visible, expanded, onPaused } = setup();
    c.open({ auto: true });
    ports[0]!.drop();
    expect(states).toEqual([]);
    expect(visible).not.toContain(true);
    expect(expanded).not.toContain(true);
    // 자동 요약 쪽 기억은 그대로 둔다(다시 열면 같은 끊김이 되풀이될 수 있다)
    expect(onPaused).not.toHaveBeenCalled();
    // 사용자가 누르면 새로 요청한다
    c.toggle();
    expect(ports).toHaveLength(2);
    expect(ports[1]!.postMessage).toHaveBeenCalledWith({ type: 'summarize', ref });

    // 이미 펼친 자동 상자는 지금처럼 network 오류
    const shown = setup();
    shown.c.open({ auto: true });
    shown.ports[0]!.emit({ type: 'start', model: 'gemini-3.1-flash-lite' });
    shown.ports[0]!.drop();
    expect(shown.states.at(-1)).toMatchObject({ status: 'error', kind: 'network' });
  });

  it('자동 상자가 잘못된 키 오류를 받으면 자동 요약을 멈춘다', () => {
    const { c, ports, states, visible, onInvalidKey, onPaused } = setup();
    c.open({ auto: true });
    ports[0]!.emit({ type: 'error', kind: 'invalid-key' });
    // 오류는 그대로 보여 준다
    expect(states.at(-1)).toMatchObject({ status: 'error', kind: 'invalid-key' });
    expect(visible.at(-1)).toBe(true);
    expect(onInvalidKey).toHaveBeenCalledOnce();
    expect(onPaused).not.toHaveBeenCalled();

    // 직접 연 상자는 자동 요약과 상관없다
    const manual = setup();
    manual.c.toggle();
    manual.ports[0]!.emit({ type: 'error', kind: 'invalid-key' });
    expect(manual.onInvalidKey).not.toHaveBeenCalled();
  });

  it('직접 연 상자의 한도 오류는 지금처럼 보여 준다', () => {
    const { c, ports, states, onPaused, onRateLimited } = setup();
    c.toggle();
    ports[0]!.emit({ type: 'error', kind: 'rate-limited', retryAfterSec: 20 });
    expect(states.at(-1)).toMatchObject({ status: 'error', kind: 'rate-limited', retryAfterSec: 20 });
    expect(onPaused).not.toHaveBeenCalled();
    expect(onRateLimited).not.toHaveBeenCalled();
  });

  it('자동으로 연 상자의 다시 시도는 직접 요청으로 보낸다', () => {
    const { c, ports, states } = setup();
    c.open({ auto: true });
    ports[0]!.emit({ type: 'error', kind: 'network' });
    (states.at(-1) as Extract<PanelState, { status: 'error' }>).onRetry();
    expect(ports[1]!.postMessage).toHaveBeenCalledWith({ type: 'summarize', ref });
    ports[1]!.emit({ type: 'error', kind: 'rate-limited', retryAfterSec: 5 });
    expect(states.at(-1)).toMatchObject({ status: 'error', kind: 'rate-limited' });
  });

  it('dispose()는 진행 중인 요청을 끊고 아무것도 그리지 않는다', () => {
    const { c, ports, states, visible } = setup();
    c.open({ auto: true });
    ports[0]!.emit({ type: 'start', model: 'gemini-3.1-flash-lite' });
    const n = states.length;
    const v = visible.length;
    expect(c.dispose()).toBe(true);
    expect(ports[0]!.disconnect).toHaveBeenCalled();
    ports[0]!.emit({ type: 'delta', text: '문제: X' });
    ports[0]!.drop();
    expect(states).toHaveLength(n);
    expect(visible).toHaveLength(v);

    // 끝난 요청, 직접 연 요청은 false
    const done = setup();
    done.c.open({ auto: true });
    done.ports[0]!.emit({ type: 'done', summary: { problem: 'A', solution: 'B', audience: 'C' }, model: 'gemini-3.1-flash-lite', lowInfo: false, cached: true });
    expect(done.c.dispose()).toBe(false);
    const manual = setup();
    manual.c.toggle();
    expect(manual.c.dispose()).toBe(false);
    expect(manual.ports[0]!.disconnect).toHaveBeenCalled();
  });
});
