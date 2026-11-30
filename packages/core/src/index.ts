export interface Command {
  readonly label: string;
  apply(): void;
  revert(): void;
}

export interface HistorySnapshot {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly entries: readonly Readonly<{ id: number; label: string; applied: boolean }>[];
}

export interface History {
  execute(command: Command): boolean;
  record(command: Command): boolean;
  undo(): boolean;
  redo(): boolean;
  clear(): boolean;
  getSnapshot(): HistorySnapshot;
  subscribe(listener: () => void): () => void;
}

export interface HistoryOptions {
  limit?: number;
  onListenerError?: (error: unknown) => void;
}

export function createHistory({ limit = 100, onListenerError }: HistoryOptions = {}): History {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('Expected a positive integer limit');
  const entries: { id: number; label: string; command: Command }[] = [];
  const listeners = new Set<{ notify: () => void }>();
  let cursor = 0;
  let nextId = 0;
  let busy = false;

  function makeSnapshot(): HistorySnapshot {
    return Object.freeze({
      canUndo: cursor > 0,
      canRedo: cursor < entries.length,
      entries: Object.freeze(entries.map(({ id, label }, index) =>
        Object.freeze({ id, label, applied: index < cursor }))),
    });
  }
  let snapshot = makeSnapshot();

  function update(operation: () => boolean): boolean {
    if (busy) throw new Error('History mutations cannot be reentrant');
    busy = true;
    try {
      if (!operation()) return false;
      snapshot = makeSnapshot();
      for (const subscription of [...listeners]) {
        if (!listeners.has(subscription)) continue;
        try {
          subscription.notify();
        } catch (error) {
          try {
            onListenerError?.(error);
          } catch {
            // Error reporting must not interrupt delivery to other subscribers.
          }
        }
      }
      return true;
    } finally {
      busy = false;
    }
  }

  function append(command: Command, apply: boolean): boolean {
    return update(() => {
      const label = command.label;
      if (apply) command.apply();
      entries.splice(cursor, entries.length - cursor, { id: ++nextId, label, command });
      if (entries.length > limit) entries.shift();
      cursor = entries.length;
      return true;
    });
  }

  return {
    execute: command => append(command, true),
    record: command => append(command, false),
    undo: () => update(() => {
      if (cursor === 0) return false;
      entries[cursor - 1].command.revert();
      cursor--;
      return true;
    }),
    redo: () => update(() => {
      if (cursor === entries.length) return false;
      entries[cursor].command.apply();
      cursor++;
      return true;
    }),
    clear: () => update(() => {
      if (entries.length === 0) return false;
      entries.length = 0;
      cursor = 0;
      return true;
    }),
    getSnapshot: () => snapshot,
    subscribe(listener) {
      const subscription = { notify: listener };
      listeners.add(subscription);
      return () => { listeners.delete(subscription); };
    },
  };
}

export function composeCommands(label: string, commands: readonly Command[]): Command {
  const forward = [...commands];
  const backward = [...forward].reverse();

  function run(order: readonly Command[], action: 'apply' | 'revert', compensate: 'apply' | 'revert') {
    const completed: Command[] = [];
    try {
      for (const command of order) {
        command[action]();
        completed.push(command);
      }
    } catch (original) {
      const failures: unknown[] = [];
      for (const command of completed.reverse()) {
        try {
          command[compensate]();
        } catch (error) {
          failures.push(error);
        }
      }
      if (failures.length) throw new AggregateError([original, ...failures], 'Command compensation failed');
      throw original;
    }
  }

  return {
    label,
    apply: () => run(forward, 'apply', 'revert'),
    revert: () => run(backward, 'revert', 'apply'),
  };
}
