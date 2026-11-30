// @vitest-environment jsdom
import Konva from 'konva';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { composeCommands, createHistory } from '../packages/core/dist/index.js';
import { addNode, beginTransform, removeNode, removeNodes, reorderNode, updateAttributes } from '../packages/konva/dist/index.js';

let stage: Konva.Stage;
let layer: Konva.Layer;

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return new Proxy({ canvas: this }, {
      get: (target, property) => Reflect.get(target, property) ?? (() => undefined),
    }) as unknown as CanvasRenderingContext2D;
  });
  const container = document.createElement('div');
  document.body.append(container);
  stage = new Konva.Stage({ container, width: 200, height: 100 });
  layer = new Konva.Layer();
  stage.add(layer);
});

afterEach(() => {
  stage.destroy();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it('restores the same node, parent and index for add and delete', () => {
  const history = createHistory();
  const [first, last, middle] = Array.from({ length: 3 }, () => new Konva.Rect());
  layer.add(first, last);
  history.execute(addNode(layer, middle, 'Insert', 1));
  expect(layer.getChildren()).toEqual([first, middle, last]);
  history.undo();
  expect(middle.getParent()).toBeNull();
  history.redo();
  history.execute(removeNode(middle));
  expect(layer.getChildren()).toEqual([first, last]);
  history.undo();
  expect(layer.getChildren()).toEqual([first, middle, last]);
  expect(middle.getParent()).toBe(layer);
  history.redo();
  expect(middle.getParent()).toBeNull();
});

it('ignores unchanged gestures and records many position and transform updates once', () => {
  const history = createHistory();
  const rect = new Konva.Rect({ x: 1, y: 2 });
  const circle = new Konva.Circle({ x: 10 });
  layer.add(rect, circle);
  expect(beginTransform([rect])(history)).toBe(false);
  const finish = beginTransform([rect, circle], 'Resize selection');
  for (let index = 0; index < 200; index++) rect.position({ x: index, y: index + 1 });
  rect.scale({ x: 2, y: 3 });
  circle.rotation(45);
  expect(finish(history)).toBe(true);
  expect(finish(history)).toBe(false);
  expect(history.getSnapshot().entries).toHaveLength(1);
  history.undo();
  expect(rect.position()).toEqual({ x: 1, y: 2 });
  expect(rect.scale()).toEqual({ x: 1, y: 1 });
  expect(circle.rotation()).toBe(0);
  history.redo();
  expect(rect.position()).toEqual({ x: 199, y: 200 });
  expect(rect.scale()).toEqual({ x: 2, y: 3 });
  expect(circle.rotation()).toBe(45);
});

it('appends batch additions in order and records an already attached node at its current index', () => {
  const history = createHistory();
  const [first, last, recorded] = Array.from({ length: 3 }, () => new Konva.Rect());
  history.execute(composeCommands('Add shapes', [addNode(layer, first), addNode(layer, last)]));
  expect(layer.getChildren()).toEqual([first, last]);
  history.undo();
  history.redo();
  layer.add(recorded);
  recorded.setZIndex(1);
  history.record(addNode(layer, recorded));
  history.undo();
  expect(layer.getChildren()).toEqual([first, last]);
  history.redo();
  expect(layer.getChildren()).toEqual([first, recorded, last]);
});

it('undoes unordered batch deletion and discards its redo branch on a new edit', () => {
  const history = createHistory();
  const nodes = Array.from({ length: 4 }, () => new Konva.Rect({ fill: 'red' }));
  layer.add(...nodes);
  history.execute(removeNodes([nodes[0], nodes[2], nodes[0]]));
  expect(layer.getChildren()).toEqual([nodes[1], nodes[3]]);
  history.undo();
  expect(layer.getChildren()).toEqual(nodes);
  history.redo();
  history.undo();
  history.execute(reorderNode(nodes[0], 3));
  expect(history.redo()).toBe(false);
  expect(layer.getChildren()).toEqual([...nodes.slice(1), nodes[0]]);
  history.undo();
  expect(layer.getChildren()).toEqual(nodes);
  history.execute(updateAttributes(nodes[0], { fill: 'blue' }));
  expect(nodes[0].fill()).toBe('blue');
  history.undo();
  expect(nodes[0].fill()).toBe('red');
});

it('rejects a destroyed attached node and an invalid parent without moving history', () => {
  const history = createHistory();
  const node = new Konva.Rect();
  layer.add(node);
  history.execute(updateAttributes(node, { x: 5 }));
  node.destroy();
  const snapshot = history.getSnapshot();
  expect(history.undo).toThrow(/live stage/);
  expect(history.getSnapshot()).toBe(snapshot);

  const inserted = new Konva.Rect();
  history.execute(addNode(layer, inserted));
  history.undo();
  layer.remove();
  expect(history.redo).toThrow(/live parent/);
  expect(inserted.getParent()).toBeNull();
  layer.destroy();

  const addLayer = addNode(stage, new Konva.Layer());
  stage.destroy();
  expect(() => history.execute(addLayer)).toThrow(/live parent/);
});
