const SVG_NS = 'http://www.w3.org/2000/svg';

// design/logo/final/repobrief-symbol.svg 와 같은 도형. 세 줄은 글자색(currentColor)을 따라 라이트·다크에 맞춘다.
const BARS = 'M58 56H198A18 18 0 0 1 198 92H58A18 18 0 0 1 58 56Z M58 108H158A18 18 0 0 1 158 144H58A18 18 0 0 1 58 108Z M58 160H106A18 18 0 0 1 106 196H58A18 18 0 0 1 58 160Z';
const PERIOD = 'M146.92 178a19.08 19.08 0 1 0 38.16 0a19.08 19.08 0 1 0 -38.16 0Z';
export const PERIOD_AMBER = '#F5A524';

/** RepoBrief 'Period' 로고 심볼. */
export function logoMark(size: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 256 256');
  svg.setAttribute('aria-hidden', 'true');
  for (const [d, fill] of [
    [BARS, 'currentColor'],
    [PERIOD, PERIOD_AMBER],
  ] as const) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    svg.append(path);
  }
  return svg;
}
