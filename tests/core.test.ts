import { describe, expect, it, vi } from 'vitest';
import { composeCommands, createHistory } from '../packages/core/dist/index.js';
import type { Command } from '../packages/core/dist/index.js';

function counter() {
  let value = 0;
  return {
    read: () => value,
    command: (amount: number): Command => ({
      label: String(amount),
      apply: () => { value += amount; },
      revert: () => { value -= amount; },
    }),
  };
}

describe('history', () => {
  it('executes, undoes and redoes in chronological order', () => {
    const history = createHistory();
    const state = counter();
    expect(history.execute(state.command(3))).toBe(true);
    history.execute(state.command(5));
    expect(history.undo()).toBe(true);
    expect(state.read()).toBe(3);
    expect(history.getSnapshot().entries.map(({ label, applied }) => [label, applied])).toEqual([['3', true], ['5', false]]);
    expect(history.redo()).toBe(true);
    expect(state.read()).toBe(8);
  });

  it.each(['execute', 'record'] as const)('%s discards the redo branch', method => {
    const history = createHistory();
    const state = counter();
    history.execute(state.command(3));
    history.undo();
    const next = state.command(7);
    if (method === 'record') next.apply();
    expect(history[method](next)).toBe(true);
    expect(state.read()).toBe(7);
    expect(history.redo()).toBe(false);
    expect(history.getSnapshot().entries.map(entry => entry.label)).toEqual(['7']);
  });

  it('evicts the oldest entry and clears history while preserving the editor', () => {
    const history = createHistory({ limit: 2 });
    const state = counter();
    expect(history.clear()).toBe(false);
    expect(history.undo()).toBe(false);
    expect(history.redo()).toBe(false);
    expect(() => createHistory({ limit: 0 })).toThrow(RangeError);
    for (const amount of [3, 5, 7]) history.execute(state.command(amount));
    expect(history.getSnapshot().entries.map(entry => entry.label)).toEqual(['5', '7']);
    history.undo();
    history.undo();
    expect(history.undo()).toBe(false);
    expect(state.read()).toBe(3);
    expect(history.clear()).toBe(true);
    expect(history.redo()).toBe(false);
    expect(state.read()).toBe(3);
  });

  it('publishes one frozen snapshot per change and isolates subscriber errors', () => {
    const report = vi.fn();
    const history = createHistory({ onListenerError: report });
    const original = history.getSnapshot();
    const error = new Error('subscriber');
    history.subscribe(() => { throw error; });
    const listener = vi.fn();
    const unsubscribe = history.subscribe(listener);
    history.undo();
    expect(history.getSnapshot()).toBe(original);
    history.execute(counter().command(1));
    const snapshot = history.getSnapshot();
    expect(snapshot).not.toBe(original);
    expect(history.getSnapshot()).toBe(snapshot);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.entries)).toBe(true);
    expect(Object.isFrozen(snapshot.entries[0])).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(error);
    unsubscribe();
    history.clear();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('leaves the snapshot and cursor untouched after failures or reentrant calls', () => {
    const history = createHistory();
    const apply = vi.fn();
    const revert = vi.fn();
    const error = new Error('command failed');
    const listener = vi.fn();
    history.subscribe(listener);
    history.execute({ label: 'Test', apply, revert });
    let snapshot = history.getSnapshot();
    revert.mockImplementationOnce(() => { throw error; });
    expect(() => history.undo()).toThrow(error);
    expect(history.getSnapshot()).toBe(snapshot);
    history.undo();
    snapshot = history.getSnapshot();
    apply.mockImplementationOnce(() => { throw error; });
    expect(() => history.redo()).toThrow(error);
    expect(() => history.execute({ label: 'Reentrant', apply: () => history.clear(), revert })).toThrow(/reentrant/);
    expect(history.getSnapshot()).toBe(snapshot);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('composeCommands', () => {
  function setup() {
    const log: string[] = [];
    const command = (name: string) => ({
      label: name,
      apply: vi.fn(() => { log.push('+' + name); }),
      revert: vi.fn(() => { log.push('-' + name); }),
    });
    const [a, b, c] = ['a', 'b', 'c'].map(command);
    return { a, b, c, log, batch: composeCommands('Batch', [a, b, c]) };
  }

  it('applies forward and reverts backward using one history entry', () => {
    const { batch, log } = setup();
    const history = createHistory();
    history.execute(batch);
    history.undo();
    expect(log).toEqual(['+a', '+b', '+c', '-c', '-b', '-a']);
    expect(history.getSnapshot().entries).toHaveLength(1);
  });

  it('compensates completed work in both directions', () => {
    const { a, c, batch, log } = setup();
    const error = new Error('failure');
    c.apply.mockImplementationOnce(() => { throw error; });
    expect(batch.apply).toThrow(error);
    expect(log.splice(0)).toEqual(['+a', '+b', '-b', '-a']);
    a.revert.mockImplementationOnce(() => { throw error; });
    expect(batch.revert).toThrow(error);
    expect(log).toEqual(['-c', '-b', '+b', '+c']);
  });

  it('keeps all failures and attempts remaining compensation', () => {
    const { b, c, batch, log } = setup();
    const original = new Error('apply failed');
    const compensation = new Error('revert failed');
    c.apply.mockImplementationOnce(() => { throw original; });
    b.revert.mockImplementationOnce(() => { throw compensation; });
    expect(batch.apply).toThrow(AggregateError);
    c.apply.mockImplementationOnce(() => { throw original; });
    b.revert.mockImplementationOnce(() => { throw compensation; });
    try {
      batch.apply();
    } catch (error) {
      expect((error as AggregateError).errors).toEqual([original, compensation]);
    }
    expect(log.slice(-3)).toEqual(['+a', '+b', '-a']);
  });
});
