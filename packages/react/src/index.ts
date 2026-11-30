import { useEffect, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';
import type { History } from '@canvas-chronicle/core';

export function useHistory(history: History) {
  const snapshot = useSyncExternalStore(history.subscribe, history.getSnapshot, history.getSnapshot);
  return { ...snapshot, undo: history.undo, redo: history.redo };
}

export function useHistoryShortcuts(history: History, scope: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = scope.current;
    if (!element) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey) return;
      for (const target of event.composedPath()) {
        if (!(target instanceof Element)) continue;
        if (target.matches('input, textarea, select')) return;
        const editable = target.getAttribute('contenteditable')?.toLowerCase();
        if (editable === 'false') break;
        if (editable === '' || editable === 'true' || editable === 'plaintext-only') return;
      }

      const key = event.key.toLowerCase();
      const modifier = event.ctrlKey || event.metaKey;
      const redo = (modifier && key === 'z' && event.shiftKey) ||
        (event.ctrlKey && key === 'y' && !event.shiftKey);
      const undo = modifier && key === 'z' && !event.shiftKey;
      if (redo ? history.redo() : undo && history.undo()) event.preventDefault();
    }

    element.addEventListener('keydown', onKeyDown);
    return () => element.removeEventListener('keydown', onKeyDown);
  }, [history, scope]);
}
