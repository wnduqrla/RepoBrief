import { describe, expect, it, vi } from 'vitest';
import type { PanelState } from '@/components/summary-panel';
import { createSummaryController, type PortLike } from '@/entrypoints/content/controller';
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
  });
  return { c, ports, states, visible, expanded, openOptions };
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
});
