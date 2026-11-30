// @vitest-environment jsdom
import { StrictMode, act, createElement, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createHistory } from '../packages/core/dist/index.js';
import type { History } from '../packages/core/dist/index.js';
import { useHistory, useHistoryShortcuts } from '../packages/react/dist/index.js';

const command = { label: 'Edit', apply() {}, revert() {} };
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function View({ history }: { history: History }) {
  const scope = useRef<HTMLDivElement>(null);
  const state = useHistory(history);
  useHistoryShortcuts(history, scope);
  return createElement('div', { ref: scope, tabIndex: 0 },
    createElement('output', null, String(state.canUndo) + '/' + String(state.canRedo) + '/' + state.entries.length),
    createElement('input'),
    createElement('textarea'),
    createElement('select'),
    createElement('div', { contentEditable: true, suppressContentEditableWarning: true }, createElement('span')));
}

it('updates the snapshot and balances subscriptions under Strict Mode', () => {
  const history = createHistory();
  const unsubscribe = vi.fn();
  const subscribe = vi.fn((listener: () => void) => {
    const remove = history.subscribe(listener);
    return () => { unsubscribe(); remove(); };
  });
  act(() => root.render(createElement(StrictMode, null, createElement(View, { history: { ...history, subscribe } }))));
  expect(subscribe).toHaveBeenCalledTimes(2);
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  act(() => { history.execute(command); });
  expect(host.querySelector('output')?.textContent).toBe('true/false/1');
  act(() => root.render(null));
  expect(unsubscribe).toHaveBeenCalledTimes(2);
});

function key(element: HTMLElement, key = 'z', extra: KeyboardEventInit = {}) {
  element.focus();
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ctrlKey: true, key, ...extra });
  act(() => { element.dispatchEvent(event); });
  return event.defaultPrevented;
}

it('scopes shortcuts and only prevents a key when history changes', () => {
  const left = createHistory();
  const right = createHistory();
  left.execute(command);
  right.execute(command);
  act(() => root.render(createElement('section', null, createElement(View, { history: left }), createElement(View, { history: right }))));
  const [, target] = host.querySelectorAll<HTMLElement>('[tabindex]');
  expect(key(target)).toBe(true);
  expect(left.getSnapshot().canUndo).toBe(true);
  expect(right.getSnapshot().canRedo).toBe(true);
  expect(key(target)).toBe(false);
  expect(key(target, 'y')).toBe(true);
  expect(key(target, 'z', { metaKey: true, ctrlKey: false })).toBe(true);
  expect(key(target, 'Z', { metaKey: true, ctrlKey: false, shiftKey: true })).toBe(true);
});

it('preserves native shortcuts inside editing fields', () => {
  const history = createHistory();
  history.execute(command);
  act(() => root.render(createElement(View, { history })));
  for (const target of host.querySelectorAll<HTMLElement>('input, textarea, select, [contenteditable] span')) {
    expect(key(target)).toBe(false);
  }
  expect(history.getSnapshot().canUndo).toBe(true);
});
