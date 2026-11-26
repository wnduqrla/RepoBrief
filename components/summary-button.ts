import { messages, type Locale } from '@/lib/i18n';
import { icon } from './icons';

export function createSummaryButton(onToggle: () => void, locale: Locale = 'ko'): {
  el: HTMLButtonElement;
  setExpanded(expanded: boolean): void;
} {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'grs-btn';
  const label = document.createElement('span');
  label.textContent = messages(locale).summarize;
  const caret = document.createElement('span');
  caret.className = 'grs-caret';
  caret.dataset.part = 'caret';
  el.append(icon('spark'), label, caret);
  el.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onToggle();
  });

  function setExpanded(expanded: boolean) {
    el.setAttribute('aria-expanded', String(expanded));
    caret.dataset.dir = expanded ? 'up' : 'down';
    caret.replaceChildren(icon(expanded ? 'caretUp' : 'caretDown', 12));
  }
  setExpanded(false);

  return { el, setExpanded };
}
