"use client";
import { useEffect, useRef } from 'react';

const clamp = (v:number, min:number, max:number)=> Math.max(min, Math.min(max, v));
const lerp = (a:number,b:number,t:number)=> a + (b-a)*t;

type Rect = { x:number; y:number; w:number; h:number; color:string; label?:string };

export default function PixelGrid() {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // smooth state (no inertia; we just lerp to target for smoothness)
  const target = useRef({ x: 0, y: 0, scale: 0.18 });
  const view   = useRef({ x: 0, y: 0, scale: 0.18 });

  // drag
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const viewStart = useRef({ x: 0, y: 0 });

  // pinch
  const pointers = useRef<Map<number,{x:number;y:number}>>(new Map());
  const pinchStart = useRef<{ dist:number; cx:number; cy:number; scale:number } | null>(null);

  const GRID_SIZE = 4583;
  const MIN_SCALE = 0.05;
  const MAX_SCALE = 8;

  const drawings: Rect[] = [
    { x: 200,  y: 300,  w: 220, h: 140, color: '#fde68a', label: 'Ad spot' },
    { x: 1200, y: 900,  w: 180, h: 180, color: '#bfdbfe', label: '#1024' },
    { x: 2300, y: 1600, w: 300, h: 200, color: '#fecaca', label: 'Sold' },
    { x: 3400, y: 600,  w: 160, h: 120, color: '#bbf7d0' },
    { x: 3800, y: 2200, w: 240, h: 200, color: '#ddd6fe', label: 'Hot' },
  ];

  // Fit the whole grid perfectly in the current container and center it
  const centerToFit = () => {
    const cont = containerRef.current;
    if (!cont) return;
    const rect = cont.getBoundingClientRect();
    const fitScale = Math.min(rect.width / GRID_SIZE, rect.height / GRID_SIZE);
    const scale = clamp(fitScale, MIN_SCALE, MAX_SCALE);
    const x = (rect.width  - GRID_SIZE * scale) / 2;
    const y = (rect.height - GRID_SIZE * scale) / 2;
    target.current.scale = scale;
    target.current.x = x;
    target.current.y = y;
  };

  // rAF loop (smooth transform only; no momentum)
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      view.current.x = lerp(view.current.x, target.current.x, 0.25);
      view.current.y = lerp(view.current.y, target.current.y, 0.25);
      view.current.scale = lerp(view.current.scale, target.current.scale, 0.2);

      const el = contentRef.current;
      const ov = overlayRef.current;
      const t = `translate(${view.current.x}px, ${view.current.y}px) scale(${view.current.scale})`;
      if (el) { el.style.transform = t; el.style.transformOrigin = 'top left'; }
      if (ov) { ov.style.transform = t; ov.style.transformOrigin = 'top left'; }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // On mount & on resize/orientation change, fit to screen so you can see everything
  useEffect(() => {
    centerToFit();
    const onResize = () => centerToFit();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize as any);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize as any);
    };
  }, []);

  // Wheel zoom to cursor
  useEffect(() => {
    const cont = containerRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = cont.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const old = target.current.scale;
      const factor = Math.exp((-e.deltaY / 100) * 0.2);
      const next = clamp(old * factor, MIN_SCALE, MAX_SCALE);
      const worldX = (cx - target.current.x) / old;
      const worldY = (cy - target.current.y) / old;
      target.current.scale = next;
      target.current.x = cx - worldX * next;
      target.current.y = cy - worldY * next;
    };
    cont.addEventListener('wheel', onWheel, { passive: false });
    return () => cont.removeEventListener('wheel', onWheel as any);
  }, []);

  // Mouse drag (no inertia)
  const onMouseDown = (e: React.MouseEvent) => {
    dragging.current = true;
    dragStart.current = { x: e.clientX, y: e.clientY };
    viewStart.current = { x: target.current.x, y: target.current.y };
  };
  const onMouseMove = (e: React.MouseEvent) => {
    if (!dragging.current) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    target.current.x = viewStart.current.x + dx;
    target.current.y = viewStart.current.y + dy;
  };
  const endDrag = () => (dragging.current = false);

  // Pointer events for pan + pinch
  useEffect(() => {
    const cont = containerRef.current!;
    cont.style.touchAction = 'none';
    const onDown = (e: PointerEvent) => {
      (e.target as Element).setPointerCapture?.(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.current.size === 1) {
        dragging.current = true;
        dragStart.current = { x: e.clientX, y: e.clientY };
        viewStart.current = { x: target.current.x, y: target.current.y };
      } else if (pointers.current.size === 2) {
        const pts = Array.from(pointers.current.values());
        const dx = pts[1].x - pts[0].x;
        const dy = pts[1].y - pts[0].y;
        const dist = Math.hypot(dx, dy);
        const cx = (pts[0].x + pts[1].x) / 2;
        const cy = (pts[0].y + pts[1].y) / 2;
        pinchStart.current = { dist, cx, cy, scale: target.current.scale };
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!pointers.current.has(e.pointerId)) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.current.size === 1 && dragging.current) {
        const dx = e.clientX - dragStart.current.x;
        const dy = e.clientY - dragStart.current.y;
        target.current.x = viewStart.current.x + dx;
        target.current.y = viewStart.current.y + dy;
      } else if (pointers.current.size === 2 && pinchStart.current) {
        const pts = Array.from(pointers.current.values());
        const dx = pts[1].x - pts[0].x;
        const dy = pts[1].y - pts[0].y;
        const dist = Math.hypot(dx, dy);
        const rect = cont.getBoundingClientRect();
        const cx = ((pts[0].x + pts[1].x) / 2) - rect.left;
        const cy = ((pts[0].y + pts[1].y) / 2) - rect.top;
        const old = target.current.scale;
        const next = clamp(pinchStart.current.scale * (dist / pinchStart.current.dist), MIN_SCALE, MAX_SCALE);
        const worldX = (cx - target.current.x) / old;
        const worldY = (cy - target.current.y) / old;
        target.current.scale = next;
        target.current.x = cx - worldX * next;
        target.current.y = cy - worldY * next;
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) pinchStart.current = null;
      dragging.current = false;
    };
    cont.addEventListener('pointerdown', onDown);
    cont.addEventListener('pointermove', onMove);
    cont.addEventListener('pointerup', onUp);
    cont.addEventListener('pointercancel', onUp);
    return () => {
      cont.removeEventListener('pointerdown', onDown);
      cont.removeEventListener('pointermove', onMove);
      cont.removeEventListener('pointerup', onUp);
      cont.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const gridStyle: React.CSSProperties = {
    backgroundImage:
      "linear-gradient(to right, rgba(0,0,0,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.08) 1px, transparent 1px)",
    backgroundSize: "10px 10px",
    width: GRID_SIZE,
    height: GRID_SIZE,
    border: "2px solid black" // visible outline of the full grid
  };

  const zoom = (dir: 1|-1) => {
    const cont = containerRef.current!;
    const rect = cont.getBoundingClientRect();
    const cx = rect.width/2, cy = rect.height/2;
    const old = target.current.scale;
    const next = clamp(old * (dir === 1 ? 1.25 : 0.8), MIN_SCALE, MAX_SCALE);
    const worldX = (cx - target.current.x) / old;
    const worldY = (cy - target.current.y) / old;
    target.current.scale = next;
    target.current.x = cx - worldX * next;
    target.current.y = cy - worldY * next;
  };

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 bg-neutral-50 overflow-hidden select-none"
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
      role="region"
      aria-label="Pixel grid viewport"
    >
      {/* base grid surface */}
      <div ref={contentRef} className="absolute top-0 left-0" style={gridStyle} />
      {/* drawings overlay */}
      <div ref={overlayRef} className="absolute top-0 left-0 pointer-events-none" style={{ width: GRID_SIZE, height: GRID_SIZE }}>
        {drawings.map((d, i) => (
          <div key={i} className="absolute border" style={{ left: d.x, top: d.y, width: d.w, height: d.h, background: d.color, borderColor: "rgba(0,0,0,0.15)", borderWidth: 1, borderStyle: "solid" }}>
            {d.label && (
              <div className="absolute left-1 top-1 text-[10px] font-medium text-neutral-700 bg-white/80 px-1 rounded">
                {d.label}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* mobile/desktop controls */}
      <div className="absolute right-3 bottom-3 flex gap-2">
        <button onClick={() => zoom(-1)} className="px-3 py-2 rounded-xl2 border shadow-sm bg-white">−</button>
        <button onClick={() => zoom(1)} className="px-3 py-2 rounded-xl2 border shadow-sm bg-white">+</button>
        <button onClick={centerToFit} className="px-3 py-2 rounded-xl2 border shadow-sm bg-white">center</button>
      </div>
    </div>
  );
}
