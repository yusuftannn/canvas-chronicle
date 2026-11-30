import { composeCommands } from '@canvas-chronicle/core';
import type { Command, History } from '@canvas-chronicle/core';
import type { Node } from 'konva/lib/Node.js';
import type { Container } from 'konva/lib/Container.js';
import type { Group } from 'konva/lib/Group.js';
import type { Layer } from 'konva/lib/Layer.js';
import type { Shape } from 'konva/lib/Shape.js';
import { stages } from 'konva/lib/Stage.js';

type Parent = Container;
type Child = Group | Layer | Shape;
type Attributes = Readonly<Record<string, unknown>>;

function isLive(parent: Parent) {
  const stage = parent.getStage();
  return stage !== null && stages.includes(stage);
}

function attached(node: Node): Parent {
  const parent = node.getParent();
  if (!parent || !isLive(parent)) throw new Error('Expected a node attached to a live stage');
  return parent;
}

function requireParent(node: Node, parent: Parent) {
  if (attached(node) !== parent) throw new Error('Node parent changed outside history');
}

function insert(parent: Parent, node: Child, index: number) {
  if (!isLive(parent) || node.getParent()) throw new Error('Expected a live parent and detached node');
  if (!Number.isInteger(index) || index < 0 || index > parent.getChildren().length) {
    throw new RangeError('Invalid insertion index');
  }
  parent.add(node);
  node.setZIndex(index);
}

export function addNode(parent: Parent, node: Child, label = 'Add node', index?: number): Command {
  let insertionIndex = index ?? (node.getParent() === parent ? node.getZIndex() : undefined);
  return {
    label,
    apply() {
      const next = insertionIndex ?? parent.getChildren().length;
      insert(parent, node, next);
      insertionIndex = next;
    },
    revert() {
      requireParent(node, parent);
      node.remove();
    },
  };
}

export function removeNode(node: Child, label = 'Delete node'): Command {
  const parent = attached(node);
  let index = node.getZIndex();
  return {
    label,
    apply() {
      requireParent(node, parent);
      index = node.getZIndex();
      node.remove();
    },
    revert: () => insert(parent, node, index),
  };
}

export function removeNodes(nodes: readonly Child[], label = 'Delete nodes'): Command {
  return composeCommands(label, [...new Set(nodes)].map(node => removeNode(node)));
}

export function reorderNode(node: Child, index: number, label = 'Reorder node'): Command {
  const parent = attached(node);
  let previous = node.getZIndex();
  function move(next: number) {
    requireParent(node, parent);
    if (!Number.isInteger(next) || next < 0 || next >= parent.getChildren().length) {
      throw new RangeError('Invalid layer index');
    }
    node.setZIndex(next);
  }
  return {
    label,
    apply() {
      previous = node.getZIndex();
      move(index);
    },
    revert: () => move(previous),
  };
}

function attributeCommand(node: Node, parent: Parent, before: Attributes, after: Attributes, label: string): Command {
  function set(values: Attributes) {
    requireParent(node, parent);
    node.setAttrs(values);
  }
  return { label, apply: () => set(after), revert: () => set(before) };
}

export function updateAttributes(node: Node, values: Attributes, label = 'Change attributes'): Command {
  const parent = attached(node);
  const before = Object.fromEntries(Object.keys(values).map(key => [key, node.getAttr(key)]));
  return attributeCommand(node, parent, before, { ...values }, label);
}

const transformKeys = ['x', 'y', 'width', 'height', 'scaleX', 'scaleY', 'rotation', 'skewX', 'skewY', 'offsetX', 'offsetY'] as const;

function readTransform(node: Node) {
  return Object.fromEntries(transformKeys.map(key => [key, node[key]()]));
}

/** Capture once at gesture start, then record at gesture end. */
export function beginTransform(nodes: readonly Node[], label = 'Transform nodes') {
  const initial = [...new Set(nodes)].map(node => ({ node, parent: attached(node), before: readTransform(node) }));
  let finished = false;
  return (history: History): boolean => {
    if (finished) return false;
    const commands: Command[] = [];
    for (const { node, parent, before } of initial) {
      requireParent(node, parent);
      const after = readTransform(node);
      const changed = transformKeys.filter(key => !Object.is(before[key], after[key]));
      if (!changed.length) continue;
      commands.push(attributeCommand(
        node,
        parent,
        Object.fromEntries(changed.map(key => [key, before[key]])),
        Object.fromEntries(changed.map(key => [key, after[key]])),
        label,
      ));
    }
    const recorded = commands.length > 0 && history.record(composeCommands(label, commands));
    finished = true;
    return recorded;
  };
}
