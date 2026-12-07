import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

const WIDTHS = { thin: 2, medium: 3.2, bold: 5 };

/** Freehand pad that works with finger, stylus and mouse (Pointer Events). */
const SignaturePad = forwardRef(function SignaturePad({ color = '#111111', thickness = 'medium', onChange }, ref) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const strokes = useRef([]); // [{ color, width, points: [{x, y}] }] in CSS pixels
  const current = useRef(null);
  const [hasInk, setHasInk] = useState(false);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const ratio = canvas.width / canvas.clientWidth;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    strokes.current.forEach(({ color: c, width, points }) => {
      ctx.strokeStyle = c;
      ctx.fillStyle = c;
      ctx.lineWidth = width;
      if (points.length === 1) {
        ctx.beginPath();
        ctx.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length - 1; i += 1) {
        const mx = (points[i].x + points[i + 1].x) / 2;
        const my = (points[i].y + points[i + 1].y) / 2;
        ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    });
  }, []);

  const sync = useCallback(() => {
    const has = strokes.current.length > 0;
    setHasInk(has);
    onChange?.(has);
  }, [onChange]);

  // keep the bitmap sharp on every screen and follow width changes (phone rotation)
  useEffect(() => {
    const canvas = canvasRef.current;
    const fit = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || (canvas.width === Math.round(w * ratio) && canvas.height === Math.round(h * ratio))) return;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      redraw();
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [redraw]);

  const pos = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const down = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    canvasRef.current.setPointerCapture?.(e.pointerId);
    current.current = { color, width: WIDTHS[thickness] || WIDTHS.medium, points: [pos(e)] };
    strokes.current.push(current.current);
    redraw();
    sync();
  };
  const move = (e) => {
    if (!current.current) return;
    e.preventDefault();
    const evs = e.nativeEvent.getCoalescedEvents ? e.nativeEvent.getCoalescedEvents() : [e];
    (evs.length ? evs : [e]).forEach((ev) => current.current.points.push(pos(ev)));
    redraw();
  };
  const up = () => { current.current = null; };

  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current,
    isEmpty: () => strokes.current.length === 0,
    clear: () => { strokes.current = []; redraw(); sync(); },
    undo: () => { strokes.current.pop(); redraw(); sync(); },
  }), [redraw, sync]);

  return (
    <div className="sig-pad" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="sig-canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={up}
        aria-label="Signature drawing area. Draw your signature with your finger, a stylus or the mouse."
      />
      {!hasInk && <div className="sig-hint"><i className="bi bi-pencil me-2" />Sign here</div>}
      <div className="sig-baseline" aria-hidden="true" />
    </div>
  );
});

export default SignaturePad;
