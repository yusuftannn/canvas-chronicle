import Konva from 'konva';
import type { History } from '@canvas-chronicle/core';
import { addNode, beginTransform, removeNodes, reorderNode, updateAttributes } from '@canvas-chronicle/konva';

export type Tool = 'select' | 'draw';
export type SceneObject = { id: number; label: string; selected: boolean };
export const colors = ['#fd805f', '#76c3a8', '#a990ee', '#f4c966', '#435a85'] as const;
const width = 800;
const height = 500;

export function createEditor(host: HTMLDivElement, history: History, onSceneChange: (objects: SceneObject[]) => void) {
  const stage = new Konva.Stage({ container: host, width, height });
  const art = new Konva.Layer();
  const overlay = new Konva.Layer();
  const transformer = new Konva.Transformer({ rotateEnabled: true, flipEnabled: false, padding: 5 });
  overlay.add(transformer);
  stage.add(art, overlay);

  let tool: Tool = 'select';
  let color: string = colors[0];
  let selected: Konva.Shape[] = [];
  let finishTransform: ReturnType<typeof beginTransform> | undefined;
  let stroke: { id: number; line: Konva.Line } | undefined;
  let additions = 0;
  let nextId = 0;
  const ids = new WeakMap<Konva.Shape, number>();

  function select(nodes: Konva.Shape[]) {
    selected = nodes.filter(node => node.getParent() === art);
    transformer.nodes(selected);
    onSceneChange(art.getChildren().filter((node): node is Konva.Shape => node instanceof Konva.Shape).map(node => {
      let id = ids.get(node);
      if (id === undefined) {
        id = ++nextId;
        ids.set(node, id);
      }
      const kind = node instanceof Konva.Rect ? 'Dikdörtgen' : node instanceof Konva.Circle ? 'Daire' : 'Çizgi';
      return { id, label: `${kind} ${id}`, selected: selected.includes(node) };
    }));
  }

  function toggleSelection(node: Konva.Shape) {
    select(selected.includes(node) ? selected.filter(item => item !== node) : [...selected, node]);
  }

  function shape(kind: 'rect' | 'circle', x: number, y: number, fill: string) {
    const attrs = { x, y, fill, draggable: tool === 'select', shadowColor: '#20202a', shadowOpacity: 0.13, shadowBlur: 16, shadowOffsetY: 7 };
    return kind === 'rect'
      ? new Konva.Rect({ ...attrs, width: 178, height: 126, cornerRadius: 14 })
      : new Konva.Circle({ ...attrs, radius: 69 });
  }

  const first = shape('rect', 138, 150, colors[0]);
  first.rotation(-12);
  const circle = shape('circle', 391, 224, colors[1]);
  const last = shape('rect', 501, 226, colors[2]);
  last.rotation(12);
  art.add(first, circle, last);
  select([first]);

  function resize() {
    const scale = host.clientWidth / width;
    if (scale <= 0) return;
    stage.size({ width: width * scale, height: height * scale });
    stage.scale({ x: scale, y: scale });
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();

  const unsubscribe = history.subscribe(() => {
    select(selected);
    for (const node of art.getChildren()) node.draggable(tool === 'select');
    transformer.forceUpdate();
  });

  stage.on('pointerdown.chronicle', event => {
    if (tool !== 'select') return;
    if (event.target === stage) select([]);
    if (!(event.target instanceof Konva.Shape) || event.target.getParent() !== art) return;
    const node = event.target;
    if (event.evt.shiftKey) {
      toggleSelection(node);
    } else if (!selected.includes(node)) {
      select([node]);
    }
  });
  art.on('dragstart.chronicle', event => {
    finishTransform = beginTransform([event.target], 'Nesneyi taşı');
  });
  function commitTransform() {
    const commit = finishTransform;
    finishTransform = undefined;
    commit?.(history);
  }
  art.on('dragend.chronicle', commitTransform);
  transformer.on('transformstart.chronicle', () => {
    finishTransform = beginTransform(selected, 'Boyutlandır / döndür');
  });
  transformer.on('transformend.chronicle', commitTransform);

  function point(event: PointerEvent) {
    stage.setPointersPositions(event);
    const position = stage.getPointerPosition();
    return position && stage.getAbsoluteTransform().copy().invert().point(position);
  }

  function startStroke(event: PointerEvent) {
    if (tool !== 'draw' || stroke || event.button !== 0) return;
    const position = point(event);
    if (!position) return;
    const line = new Konva.Line({
      points: [position.x, position.y, position.x + 0.01, position.y],
      stroke: color, strokeWidth: 5, lineCap: 'round', lineJoin: 'round', hitStrokeWidth: 16,
    });
    host.setPointerCapture(event.pointerId);
    art.add(line);
    stroke = { id: event.pointerId, line };
  }

  function moveStroke(event: PointerEvent) {
    if (stroke?.id !== event.pointerId) return;
    const position = point(event);
    if (position) stroke.line.points([...stroke.line.points(), position.x, position.y]);
  }

  function endStroke(event: PointerEvent) {
    if (stroke?.id !== event.pointerId) return;
    const { line } = stroke;
    stroke = undefined;
    if (event.type !== 'pointerup') {
      line.destroy();
      return;
    }
    history.record(addNode(art, line, 'Serbest çizim'));
  }

  host.addEventListener('pointerdown', startStroke);
  host.addEventListener('pointermove', moveStroke);
  host.addEventListener('pointerup', endStroke);
  host.addEventListener('pointercancel', endStroke);
  host.addEventListener('lostpointercapture', endStroke);

  const isBusy = () => Boolean(stroke || finishTransform);
  return {
    isBusy,
    toggleObject(id: number) {
      if (isBusy() || tool !== 'select') return;
      const node = art.getChildren().find(child => child instanceof Konva.Shape && ids.get(child) === id);
      if (node instanceof Konva.Shape) toggleSelection(node);
    },
    setTool(next: Tool) {
      if (isBusy()) return false;
      tool = next;
      if (tool === 'draw') select([]);
      for (const node of art.getChildren()) node.draggable(tool === 'select');
      return true;
    },
    add(kind: 'rect' | 'circle') {
      if (isBusy()) return;
      const shift = (additions++ % 6) * 22;
      const node = shape(kind, 245 + shift, 130 + shift, color);
      history.execute(addNode(art, node, kind === 'rect' ? 'Dikdörtgen ekle' : 'Daire ekle'));
      if (tool === 'select') select([node]);
    },
    setColor(next: string) {
      if (isBusy()) return;
      color = next;
      const node = selected.length === 1 ? selected[0] : undefined;
      if (!node) return;
      const key = node instanceof Konva.Line ? 'stroke' : 'fill';
      if (node.getAttr(key) !== color) history.execute(updateAttributes(node, { [key]: color }, 'Rengi değiştir'));
    },
    remove() {
      if (isBusy() || selected.length === 0) return;
      history.execute(removeNodes(selected, selected.length === 1 ? 'Nesneyi sil' : 'Seçili nesneleri sil'));
    },
    reorder(front: boolean) {
      if (isBusy() || selected.length !== 1) return;
      const [node] = selected;
      const index = front ? art.getChildren().length - 1 : 0;
      if (node.getZIndex() !== index) history.execute(reorderNode(node, index, front ? 'Öne al' : 'Arkaya al'));
    },
    destroy() {
      unsubscribe();
      resizeObserver.disconnect();
      host.removeEventListener('pointerdown', startStroke);
      host.removeEventListener('pointermove', moveStroke);
      host.removeEventListener('pointerup', endStroke);
      host.removeEventListener('pointercancel', endStroke);
      host.removeEventListener('lostpointercapture', endStroke);
      stage.destroy();
    },
  };
}
