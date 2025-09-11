'use client';
import { useEffect, useRef } from 'react';

/**
 * Canvas-based grid renderer (no seam lines), no inertia, snap-to-target to avoid bounce.
 * - Smooth zoom-to-cursor, drag pan, pinch zoom.
 * - Center button fits full 4583×4583 into viewport.
 * - Lines aligned to device pixels for crisp look.
 */

type Rect = { x:number; y:number; w:number; h:number; color:string; label?:string };

const clamp = (v:number, min:number, max:number)=> Math.max(min, Math.min(max, v));

export default function PixelGrid() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef    = useRef<HTMLCanvasElement>(null);

  // target = where we want to be; view = what we draw (for smoothing)
  const target = useRef({ x: 0, y: 0, scale: 0.18 });
  const view   = useRef({ x: 0, y: 0, scale: 0.18 });

  // gestures
  const dragging  = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const viewStart = useRef({ x: 0, y: 0 });

  const pointers   = useRef<Map<number,{x:number;y:number}>>(new Map());
  const pinchStart = useRef<{ dist:number; cx:number; cy:number; scale:number } | null>(null);

  // constants
  const GRID_SIZE = 4583;
  const MIN_SCALE = 0.05;
  const MAX_SCALE = 8;

  // Demo drawings (aligned to whole-number coords)
  const drawings: Rect[] = [
    { x: 200,  y: 300,  w: 220, h: 140, color: '#fde68a', label: 'Ad spot' },
    { x: 1200, y: 900,  w: 180, h: 180, color: '#bfdbfe', label: '#1024' },
    { x: 2300, y: 1600, w: 300, h: 200, color: '#fecaca', label: 'Sold' },
    { x: 3400, y: 600,  w: 160, h: 120, color: '#bbf7d0' },
    { x: 3800, y: 2200, w: 240, h: 200, color: '#ddd6fe', label: 'Hot' },
  ];

  // Fit & center entire grid in current viewport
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
    // snap immediately to avoid visible bounce
    view.current.scale = scale;
    view.current.x = x;
    view.current.y = y;
  };

  // Size canvas to container using DPR
  const resizeCanvas = () => {
    const canvas = canvasRef.current;
    const cont   = containerRef.current;
    if (!canvas || !cont) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const { clientWidth: w, clientHeight: h } = cont;
    canvas.width  = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width  = `${w}px`;
    canvas.style.height = `${h}px`;
  };

  // Draw loop
  useEffect(() => {
    let raf = 0;
    const EPS = 0.001; // snap threshold to kill tiny bounces

    const draw = () => {
      const canvas = canvasRef.current;
      const cont   = containerRef.current;
      if (!canvas || !cont) { raf = requestAnimationFrame(draw); return; }

      // interpolate a bit, then snap when very close so it stops
      const nx = view.current.x + (target.current.x - view.current.x) * 0.25;
      const ny = view.current.y + (target.current.y - view.current.y) * 0.25;
      const ns = view.current.scale + (target.current.scale - view.current.scale) * 0.2;

      view.current.x = Math.abs(nx - target.current.x) < EPS ? target.current.x : nx;
      view.current.y = Math.abs(ny - target.current.y) < EPS ? target.current.y : ny;
      view.current.scale = Math.abs(ns - target.current.scale) < EPS ? target.current.scale : ns;

      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const ctx = canvas.getContext('2d')!;
      const { clientWidth: vw, clientHeight: vh } = cont;

      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.scale(dpr, dpr);
      ctx.imageSmoothingEnabled = false;

      // background
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, vw, vh);

      // world transform
      ctx.save();
      ctx.translate(view.current.x, view.current.y);
      ctx.scale(view.current.scale, view.current.scale);

      // grid
      const scale = view.current.scale;
      let step = 10; // world units between grid lines
      if (scale < 0.25) step = 50;
      if (scale < 0.12) step = 100;
      if (scale > 1.5)  step = 10;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, GRID_SIZE, GRID_SIZE);

      // align strokes to pixel grid to avoid blur/shimmer
      const align = (v:number) => Math.round(v) + 0.5;
      ctx.lineWidth = 1 / scale;           // 1 CSS px
      ctx.strokeStyle = 'rgba(0,0,0,0.08)';

      // verticals
      for (let x = 0; x <= GRID_SIZE; x += step) {
        ctx.beginPath();
        ctx.moveTo(align(x), 0);
        ctx.lineTo(align(x), GRID_SIZE);
        ctx.stroke();
      }
      // horizontals
      for (let y = 0; y <= GRID_SIZE; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, align(y));
        ctx.lineTo(GRID_SIZE, align(y));
        ctx.stroke();
      }

      // black border around full grid
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2 / scale;
      ctx.strokeRect(align(0), align(0), GRID_SIZE, GRID_SIZE);

      // drawings (aligned to whole coords)
      for (const d of drawings) {
        const x = Math.round(d.x);
        const y = Math.round(d.y);
        const w = Math.round(d.w);
        const h = Math.round(d.h);

        ctx.fillStyle = d.color;
        ctx.strokeStyle = 'rgba(0,0,0,0.15)';
        ctx.lineWidth = 1 / scale;
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.fill();
        ctx.stroke();

        if (d.label) {
          const pad = 2 / scale;
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.font = `${Math.max(10 / scale, 8)}px system-ui, -apple-system, Segoe UI, Roboto`;
          const textW = ctx.measureText(d.label).width;
          const boxW = textW + 6 / scale;
          const boxH = 14 / scale;
          ctx.fillRect(x + pad, y + pad, boxW, boxH);
          ctx.fillStyle = '#374151';
          ctx.fillText(d.label, x + pad + 3 / scale, y + pad + boxH - 4 / scale);
        }
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  // mount & resize
  useEffect(() => {
    resizeCanvas();
    centerToFit();
    const onResize = () => { resizeCanvas(); centerToFit(); };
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

      // keep cursor-centered zoom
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
    viewStart.current  = { x: target.current.x, y: target.current.y };
  };
  const onMouseMove = (e: React.MouseEvent) => {
    if (!dragging.current) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    target.current.x = viewStart.current.x + dx;
    target.current.y = viewStart.current.y + dy;
  };
  const endDrag = () => (dragging.current = false);

  // Touch/pointer pan + pinch
  useEffect(() => {
    const cont = containerRef.current!;
    cont.style.touchAction = 'none';

    const onDown = (e: PointerEvent) => {
      (e.target as Element).setPointerCapture?.(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.current.size === 1) {
        dragging.current = true;
        dragStart.current = { x: e.clientX, y: e.clientY };
        viewStart.current  = { x: target.current.x, y: target.current.y };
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

        // keep pinch-center anchored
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

  // UI helpers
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
      <canvas ref={canvasRef} className="absolute inset-0 block" />
      <div className="absolute right-3 bottom-3 flex gap-2">
        <button onClick={() => zoom(-1)} className="px-3 py-2 rounded-xl2 border shadow-sm bg-white">−</button>
        <button onClick={() => zoom(1)} className="px-3 py-2 rounded-xl2 border shadow-sm bg-white">+</button>
        <button onClick={centerToFit} className="px-3 py-2 rounded-xl2 border shadow-sm bg-white">center</button>
      </div>
    </div>
  );
}
