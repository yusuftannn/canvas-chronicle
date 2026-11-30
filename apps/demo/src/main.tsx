import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createHistory } from '@canvas-chronicle/core';
import { useHistory, useHistoryShortcuts } from '@canvas-chronicle/react';
import { colors, createEditor } from './editor';
import type { SceneObject, Tool } from './editor';
import './style.css';

const colorNames = ['Mercan', 'Mint', 'Lavanta', 'Sarı', 'Lacivert'];

function App() {
  const host = useRef<HTMLDivElement>(null);
  const scope = useRef<HTMLElement>(null);
  const editor = useRef<ReturnType<typeof createEditor> | null>(null);
  const [history] = useState(createHistory);
  const [tool, setTool] = useState<Tool>('select');
  const [objects, setObjects] = useState<SceneObject[]>([]);
  const selection = objects.filter(object => object.selected).length;
  const scopedHistory = useMemo(() => ({
    ...history,
    undo: () => !editor.current?.isBusy() && history.undo(),
    redo: () => !editor.current?.isBusy() && history.redo(),
  }), [history]);
  const { entries, canUndo, canRedo, undo, redo } = useHistory(scopedHistory);
  useHistoryShortcuts(scopedHistory, scope);

  useEffect(() => {
    const current = createEditor(host.current!, history, setObjects);
    editor.current = current;
    return () => {
      editor.current = null;
      current.destroy();
      history.clear();
    };
  }, [history]);

  function chooseTool(next: Tool) {
    if (editor.current?.setTool(next)) setTool(next);
  }

  return (
    <main ref={scope} className="shell">
      <header className="heading">
        <div className="brand"><span aria-hidden="true">◈</span> Canvas Chronicle</div>
        <div className="history-actions" role="group" aria-label="Geçmiş eylemleri">
          <button disabled={!canUndo} onClick={undo} title="Ctrl/⌘ + Z">↶ Geri al</button>
          <button disabled={!canRedo} onClick={redo} title="Ctrl/⌘ + Shift + Z">↷ Yinele</button>
        </div>
      </header>
      <section className="workspace" aria-label="Çizim editörü">
        <div className="editor">
          <div className="toolbar">
            <div role="group" aria-label="Araçlar">
              <button aria-pressed={tool === 'select'} onClick={() => chooseTool('select')}>Seç</button>
              <button aria-pressed={tool === 'draw'} onClick={() => chooseTool('draw')}>Kalem</button>
              <button onClick={() => editor.current?.add('rect')}>Dikdörtgen</button>
              <button onClick={() => editor.current?.add('circle')}>Daire</button>
            </div>
            <div className="palette" role="group" aria-label="Renkler">
              {colors.map((color, index) => (
                <button key={color} className="swatch" style={{ background: color }} aria-label={colorNames[index]}
                  title={colorNames[index]} onClick={() => editor.current?.setColor(color)} />
              ))}
            </div>
            <div role="group" aria-label="Seçili nesne eylemleri">
              <button disabled={selection !== 1} onClick={() => editor.current?.reorder(true)}>Öne al</button>
              <button disabled={selection !== 1} onClick={() => editor.current?.reorder(false)}>Arkaya al</button>
              <button disabled={!selection} onClick={() => editor.current?.remove()}>Sil</button>
            </div>
          </div>
          <div ref={host} className="canvas" tabIndex={0} role="region" aria-label="Çizim alanı"
            onPointerDown={event => event.currentTarget.focus({ preventScroll: true })} />
          <footer className="editor-footer">
            <span>{selection} nesne seçili</span>
            <span>Birden çok nesne seçmek için Shift + tıkla</span>
          </footer>
        </div>
        <aside className="timeline" aria-label="İşlem geçmişi">
          <h1>İşlem geçmişi</h1>
          <div aria-live="polite">
            {entries.length ? (
              <ol>{entries.map(entry => (
                <li key={entry.id} className={entry.applied ? '' : 'pending'}>
                  <span>{entry.label}</span>
                  <small>{entry.applied ? 'Uygulandı' : 'Yineleme bekliyor'}</small>
                </li>
              ))}</ol>
            ) : <p>Henüz işlem yok.</p>}
          </div>
          <details className="objects">
            <summary>Nesneler</summary>
            <div role="group" aria-label="Sahne nesneleri">
              {objects.map(object => (
                <button key={object.id} disabled={tool !== 'select'} aria-pressed={object.selected}
                  onClick={() => editor.current?.toggleObject(object.id)}>{object.label}</button>
              ))}
              {objects.length === 0 && <p>Sahne boş.</p>}
            </div>
          </details>
        </aside>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
