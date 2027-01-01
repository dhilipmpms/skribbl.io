import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BRUSH_SIZES,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  STUDIO_PALETTE,
  type ClearAction,
  type DrawAction,
  type DrawTool,
  type FillAction,
  type StrokeBatchPayload,
  type StrokePoint,
} from '@skribbl/shared';
import { Paintbrush, Eraser, PaintBucket, Undo2, Trash2 } from 'lucide-react';
import type { TypedClientSocket } from '../socket';

interface CanvasBoardProps {
  socket: TypedClientSocket | null;
  canDraw: boolean;
  initialHistory: DrawAction[];
  overlay?: React.ReactNode;
  statusBar?: React.ReactNode;
  isMobile?: boolean;
  canvasFrameStyle?: React.CSSProperties;
  onToolbarHeightChange?: (height: number) => void;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [27, 27, 36];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Fast non-recursive scanline flood fill on a 960x600 RGBA ImageData buffer.
 * Uses small color distance tolerance so anti-aliased strokes fill crisply.
 */
function floodFill(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillHex: string,
  tolerance = 28
): void {
  const w = CANVAS_WIDTH;
  const h = CANVAS_HEIGHT;
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(startX)));
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(startY)));

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const [fr, fg, fb] = hexToRgb(fillHex);

  const idx0 = (y0 * w + x0) * 4;
  const sr = data[idx0];
  const sg = data[idx0 + 1];
  const sb = data[idx0 + 2];

  // Skip if already the target color
  if (Math.abs(sr - fr) <= 2 && Math.abs(sg - fg) <= 2 && Math.abs(sb - fb) <= 2) {
    return;
  }

  const matches = (pos: number): boolean => {
    const dr = data[pos] - sr;
    const dg = data[pos + 1] - sg;
    const db = data[pos + 2] - sb;
    return Math.abs(dr) <= tolerance && Math.abs(dg) <= tolerance && Math.abs(db) <= tolerance;
  };

  const visited = new Uint8Array(w * h);
  const stack: number[] = [x0, y0];

  while (stack.length > 0) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    let pIdx = y * w + x;
    if (visited[pIdx]) continue;

    while (x >= 0 && matches(pIdx * 4) && !visited[pIdx]) {
      x--;
      pIdx--;
    }
    x++;
    pIdx++;

    let spanUp = false;
    let spanDown = false;

    while (x < w && matches(pIdx * 4) && !visited[pIdx]) {
      visited[pIdx] = 1;
      const d = pIdx * 4;
      data[d] = fr;
      data[d + 1] = fg;
      data[d + 2] = fb;
      data[d + 3] = 255;

      if (y > 0) {
        const upIdx = pIdx - w;
        const upMatch = !visited[upIdx] && matches(upIdx * 4);
        if (!spanUp && upMatch) {
          stack.push(x, y - 1);
          spanUp = true;
        } else if (spanUp && !upMatch) {
          spanUp = false;
        }
      }

      if (y < h - 1) {
        const dnIdx = pIdx + w;
        const dnMatch = !visited[dnIdx] && matches(dnIdx * 4);
        if (!spanDown && dnMatch) {
          stack.push(x, y + 1);
          spanDown = true;
        } else if (spanDown && !dnMatch) {
          spanDown = false;
        }
      }

      x++;
      pIdx++;
    }
  }

  ctx.putImageData(img, 0, 0);
}

function clearWhite(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

function drawStrokeSegment(
  ctx: CanvasRenderingContext2D,
  color: string,
  size: number,
  from: StrokePoint,
  to: StrokePoint
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (from.x === to.x && from.y === to.y) {
    ctx.beginPath();
    ctx.arc(from.x, from.y, size / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }
  ctx.restore();
}

function replayActions(ctx: CanvasRenderingContext2D, actions: DrawAction[]): void {
  clearWhite(ctx);
  // Start from the most recent clear action for performance
  let startIdx = 0;
  for (let i = actions.length - 1; i >= 0; i--) {
    if (actions[i].type === 'clear') {
      startIdx = i + 1;
      break;
    }
  }
  for (let i = startIdx; i < actions.length; i++) {
    const act = actions[i];
    if (act.type === 'fill') {
      floodFill(ctx, act.x, act.y, act.color);
    } else if (act.type === 'stroke') {
      const pts = act.points;
      if (pts.length === 1) {
        drawStrokeSegment(ctx, act.color, act.size, pts[0], pts[0]);
      } else {
        ctx.save();
        ctx.strokeStyle = act.color;
        ctx.lineWidth = act.size;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let p = 1; p < pts.length; p++) {
          ctx.lineTo(pts[p].x, pts[p].y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}

export const CanvasBoard: React.FC<CanvasBoardProps> = ({
  socket,
  canDraw,
  initialHistory,
  overlay,
  statusBar,
  isMobile = false,
  canvasFrameStyle,
  onToolbarHeightChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mobileToolbarRef = useRef<HTMLDivElement | null>(null);
  const colorTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sizeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [tool, setTool] = useState<DrawTool>('brush');
  const [color, setColor] = useState<string>(STUDIO_PALETTE[0]);
  const [size, setSize] = useState<number>(BRUSH_SIZES[1]);
  const [openPicker, setOpenPicker] = useState<'color' | 'size' | null>(null);

  // Active local stroke state
  const isDrawingRef = useRef(false);
  const strokeIdRef = useRef<string | null>(null);
  const strokeToolRef = useRef<'brush' | 'eraser'>('brush');
  const strokeColorRef = useRef<string>(STUDIO_PALETTE[0]);
  const strokeSizeRef = useRef<number>(BRUSH_SIZES[1]);
  const lastLocalPtRef = useRef<StrokePoint | null>(null);
  const pendingPointsRef = useRef<StrokePoint[]>([]);
  const batchIsStartRef = useRef(false);
  const flushTimerRef = useRef<number | null>(null);

  // Remote stroke continuity tracker
  const remoteLastPtRef = useRef<Map<string, StrokePoint>>(new Map());

  const getCtx = useCallback((): CanvasRenderingContext2D | null => {
    return canvasRef.current?.getContext('2d', { willReadFrequently: true }) ?? null;
  }, []);

  // Replay initial history (on mount / reconnect / turn change)
  useEffect(() => {
    const ctx = getCtx();
    if (!ctx) return;
    remoteLastPtRef.current.clear();
    replayActions(ctx, initialHistory);
  }, [initialHistory, getCtx]);

  // Subscribe to remote canvas socket events
  useEffect(() => {
    if (!socket) return;

    const onStrokeBatch = (batch: StrokeBatchPayload) => {
      const ctx = getCtx();
      if (!ctx || batch.points.length === 0) return;

      const drawColor = batch.tool === 'eraser' ? '#FFFFFF' : batch.color;
      let prev = batch.isStart ? null : remoteLastPtRef.current.get(batch.strokeId) ?? null;

      for (const pt of batch.points) {
        if (!prev) {
          drawStrokeSegment(ctx, drawColor, batch.size, pt, pt);
        } else {
          drawStrokeSegment(ctx, drawColor, batch.size, prev, pt);
        }
        prev = pt;
      }

      if (batch.isEnd) {
        remoteLastPtRef.current.delete(batch.strokeId);
      } else if (prev) {
        if (remoteLastPtRef.current.size > 120) {
          const oldest = remoteLastPtRef.current.keys().next().value;
          if (oldest) remoteLastPtRef.current.delete(oldest);
        }
        remoteLastPtRef.current.set(batch.strokeId, prev);
      }
    };

    const onFill = (action: FillAction) => {
      const ctx = getCtx();
      if (!ctx) return;
      floodFill(ctx, action.x, action.y, action.color);
    };

    const onClear = (_action: ClearAction) => {
      const ctx = getCtx();
      if (!ctx) return;
      remoteLastPtRef.current.clear();
      clearWhite(ctx);
    };

    const onSync = ({ history }: { history: DrawAction[] }) => {
      const ctx = getCtx();
      if (!ctx) return;
      remoteLastPtRef.current.clear();
      replayActions(ctx, history);
    };

    socket.on('canvas:strokeBatch', onStrokeBatch);
    socket.on('canvas:fill', onFill);
    socket.on('canvas:clear', onClear);
    socket.on('canvas:sync', onSync);

    return () => {
      socket.off('canvas:strokeBatch', onStrokeBatch);
      socket.off('canvas:fill', onFill);
      socket.off('canvas:clear', onClear);
      socket.off('canvas:sync', onSync);
    };
  }, [socket, getCtx]);

  const flushBatch = useCallback(
    (isEnd: boolean) => {
      const strokeId = strokeIdRef.current;
      if (!strokeId || !socket) {
        pendingPointsRef.current = [];
        return;
      }
      const pts = pendingPointsRef.current;
      if (pts.length === 0 && !isEnd) return;

      if (pts.length > 0) {
        socket.emit('canvas:strokeBatch', {
          strokeId,
          tool: strokeToolRef.current,
          color: strokeColorRef.current,
          size: strokeSizeRef.current,
          points: pts,
          isStart: batchIsStartRef.current,
          isEnd,
        });
        batchIsStartRef.current = false;
        pendingPointsRef.current = [];
      }
    },
    [socket]
  );

  // Clean up flush timer if drawing ends or component unmounts
  useEffect(() => {
    return () => {
      if (flushTimerRef.current !== null) {
        window.clearInterval(flushTimerRef.current);
        flushTimerRef.current = null;
      }
    };
  }, []);

  const toLogicalPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = ((e.clientX - rect.left) * CANVAS_WIDTH) / rect.width;
    const y = ((e.clientY - rect.top) * CANVAS_HEIGHT) / rect.height;
    return {
      x: Math.max(0, Math.min(CANVAS_WIDTH, Math.round(x * 10) / 10)),
      y: Math.max(0, Math.min(CANVAS_HEIGHT, Math.round(y * 10) / 10)),
    };
  };

  // Close mobile pickers when drawing permission or layout mode changes
  useEffect(() => {
    if (!canDraw || !isMobile) {
      setOpenPicker(null);
    }
  }, [canDraw, isMobile]);

  // Dismiss mobile pickers on outside click or Escape
  useEffect(() => {
    if (!openPicker) return;
    const onPointerDown = (e: PointerEvent) => {
      if (mobileToolbarRef.current && !mobileToolbarRef.current.contains(e.target as Node)) {
        setOpenPicker(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const prev = openPicker;
        setOpenPicker(null);
        if (prev === 'color') colorTriggerRef.current?.focus();
        if (prev === 'size') sizeTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openPicker]);

  // Report mobile toolbar height so GameScreen can shrink canvas accurately when keyboard opens
  useEffect(() => {
    if (!onToolbarHeightChange) return;
    if (!isMobile || !canDraw) {
      onToolbarHeightChange(0);
      return;
    }
    const el = mobileToolbarRef.current;
    if (!el) {
      onToolbarHeightChange(0);
      return;
    }
    const report = () => onToolbarHeightChange(Math.ceil(el.getBoundingClientRect().height));
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobile, canDraw, onToolbarHeightChange]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw || !socket) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (openPicker) setOpenPicker(null);

    const pt = toLogicalPoint(e);
    const ctx = getCtx();
    if (!pt || !ctx) return;

    if (tool === 'fill') {
      // Flood fill immediately locally, then emit to server (which broadcasts authoritatively)
      floodFill(ctx, pt.x, pt.y, color);
      socket.emit('canvas:fill', { color, x: Math.floor(pt.x), y: Math.floor(pt.y) });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const activeTool: 'brush' | 'eraser' = tool === 'eraser' ? 'eraser' : 'brush';
    const activeColor = activeTool === 'eraser' ? '#FFFFFF' : color;
    const strokeId = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    isDrawingRef.current = true;
    strokeIdRef.current = strokeId;
    strokeToolRef.current = activeTool;
    strokeColorRef.current = activeColor;
    strokeSizeRef.current = size;
    lastLocalPtRef.current = pt;
    pendingPointsRef.current = [pt];
    batchIsStartRef.current = true;

    drawStrokeSegment(ctx, activeColor, size, pt, pt);

    // Flush batched points about every 30ms
    if (flushTimerRef.current !== null) window.clearInterval(flushTimerRef.current);
    flushTimerRef.current = window.setInterval(() => {
      flushBatch(false);
    }, 30);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !canDraw) return;
    const pt = toLogicalPoint(e);
    const ctx = getCtx();
    if (!pt || !ctx) return;

    const prev = lastLocalPtRef.current;
    if (prev) {
      const dx = pt.x - prev.x;
      const dy = pt.y - prev.y;
      if (dx * dx + dy * dy < 1.2) return; // skip sub-pixel jitter
      drawStrokeSegment(ctx, strokeColorRef.current, strokeSizeRef.current, prev, pt);
    } else {
      drawStrokeSegment(ctx, strokeColorRef.current, strokeSizeRef.current, pt, pt);
    }
    lastLocalPtRef.current = pt;
    pendingPointsRef.current.push(pt);
  };

  const finishStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (e) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    if (flushTimerRef.current !== null) {
      window.clearInterval(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    flushBatch(true);
    strokeIdRef.current = null;
    lastLocalPtRef.current = null;
  };

  // Stop active stroke if turn ends mid-stroke
  useEffect(() => {
    if (!canDraw && isDrawingRef.current) {
      finishStroke();
    }
  });

  const handleUndo = () => {
    if (!canDraw || !socket) return;
    socket.emit('canvas:undo');
  };

  const handleClear = () => {
    if (!canDraw || !socket) return;
    const ctx = getCtx();
    if (ctx) clearWhite(ctx);
    socket.emit('canvas:clear');
  };

  // Keyboard shortcuts for drawer: B=brush, E=eraser, G=fill, Ctrl/Cmd+Z=undo
  useEffect(() => {
    if (!canDraw) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key.toLowerCase() === 'b') {
        setTool('brush');
      } else if (e.key.toLowerCase() === 'e') {
        setTool('eraser');
      } else if (e.key.toLowerCase() === 'g') {
        setTool('fill');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="canvas-column">
      <div className={`canvas-frame ${canDraw ? 'can-draw' : 'readonly'}`} style={isMobile ? canvasFrameStyle : undefined}>
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className={`draw-canvas ${canDraw ? 'can-draw' : 'readonly'}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onPointerLeave={finishStroke}
        />
        {overlay}
      </div>

      {canDraw ? (
        isMobile ? (
          <div className="mobile-toolbar-wrap" ref={mobileToolbarRef}>
            {openPicker === 'color' && (
              <div
                id="mobile-color-picker"
                className="mobile-picker-popover color-popover"
                role="group"
                aria-label="Color palette"
              >
                <div className="mobile-palette-grid">
                  {STUDIO_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`mobile-palette-swatch ${color === c && tool !== 'eraser' ? 'active' : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() => {
                        setColor(c);
                        if (tool === 'eraser') setTool('brush');
                        setOpenPicker(null);
                      }}
                      aria-label={`Color ${c}`}
                    />
                  ))}
                </div>
              </div>
            )}

            {openPicker === 'size' && (
              <div
                id="mobile-size-picker"
                className="mobile-picker-popover size-popover"
                role="group"
                aria-label="Brush size"
              >
                {BRUSH_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`mobile-size-option ${size === s ? 'active' : ''}`}
                    onClick={() => {
                      setSize(s);
                      setOpenPicker(null);
                    }}
                    aria-label={`Size ${s}px`}
                  >
                    <span
                      className="size-dot"
                      style={{
                        width: `${Math.min(26, Math.max(6, s * 0.72))}px`,
                        height: `${Math.min(26, Math.max(6, s * 0.72))}px`,
                        backgroundColor: tool === 'eraser' ? '#9CA3AF' : color,
                      }}
                    />
                    <span className="mobile-size-label mono">{s}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="canvas-toolbar mobile-canvas-toolbar" role="toolbar" aria-label="Drawing tools">
              <button
                type="button"
                className={`mobile-tool-btn ${tool === 'brush' ? 'active' : ''}`}
                onClick={() => {
                  setTool('brush');
                  setOpenPicker(null);
                }}
                aria-label="Brush"
                aria-pressed={tool === 'brush'}
                title="Brush"
              >
                <Paintbrush size={18} strokeWidth={2.4} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`mobile-tool-btn ${tool === 'eraser' ? 'active' : ''}`}
                onClick={() => {
                  setTool('eraser');
                  setOpenPicker(null);
                }}
                aria-label="Eraser"
                aria-pressed={tool === 'eraser'}
                title="Eraser"
              >
                <Eraser size={18} strokeWidth={2.4} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`mobile-tool-btn ${tool === 'fill' ? 'active' : ''}`}
                onClick={() => {
                  setTool('fill');
                  setOpenPicker(null);
                }}
                aria-label="Fill"
                aria-pressed={tool === 'fill'}
                title="Fill"
              >
                <PaintBucket size={18} strokeWidth={2.4} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="mobile-tool-btn"
                onClick={() => {
                  setOpenPicker(null);
                  handleUndo();
                }}
                aria-label="Undo"
                title="Undo"
              >
                <Undo2 size={18} strokeWidth={2.4} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="mobile-tool-btn danger"
                onClick={() => {
                  setOpenPicker(null);
                  handleClear();
                }}
                aria-label="Clear canvas"
                title="Clear"
              >
                <Trash2 size={18} strokeWidth={2.4} aria-hidden="true" />
              </button>
              <button
                ref={colorTriggerRef}
                type="button"
                className={`mobile-tool-btn picker-trigger ${openPicker === 'color' ? 'open' : ''}`}
                onClick={() => setOpenPicker((p) => (p === 'color' ? null : 'color'))}
                aria-label={`Color ${color}`}
                aria-expanded={openPicker === 'color'}
                aria-controls="mobile-color-picker"
                title="Choose color"
              >
                <span
                  className="mobile-color-chip"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
              </button>
              <button
                ref={sizeTriggerRef}
                type="button"
                className={`mobile-tool-btn picker-trigger ${openPicker === 'size' ? 'open' : ''}`}
                onClick={() => setOpenPicker((p) => (p === 'size' ? null : 'size'))}
                aria-label={`Brush size ${size}px`}
                aria-expanded={openPicker === 'size'}
                aria-controls="mobile-size-picker"
                title="Choose size"
              >
                <span
                  className="size-dot"
                  style={{
                    width: `${Math.min(24, Math.max(6, size * 0.65))}px`,
                    height: `${Math.min(24, Math.max(6, size * 0.65))}px`,
                    backgroundColor: tool === 'eraser' ? '#9CA3AF' : color,
                  }}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        ) : (
          <div className="canvas-toolbar" role="toolbar" aria-label="Drawing tools">
            <div className="toolbar-top">
              <div className="tool-group">
                <button
                  type="button"
                  className={`tool-btn ${tool === 'brush' ? 'active' : ''}`}
                  onClick={() => setTool('brush')}
                  title="Brush (B)"
                >
                  <Paintbrush size={16} strokeWidth={2.5} />
                  Brush
                </button>
                <button
                  type="button"
                  className={`tool-btn ${tool === 'eraser' ? 'active' : ''}`}
                  onClick={() => setTool('eraser')}
                  title="Eraser (E)"
                >
                  <Eraser size={16} strokeWidth={2.5} />
                  Eraser
                </button>
                <button
                  type="button"
                  className={`tool-btn ${tool === 'fill' ? 'active' : ''}`}
                  onClick={() => setTool('fill')}
                  title="Flood fill (G)"
                >
                  <PaintBucket size={16} strokeWidth={2.5} />
                  Fill
                </button>
              </div>

              <div className="size-group" role="group" aria-label="Brush size">
                {BRUSH_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`size-btn ${size === s ? 'active' : ''}`}
                    onClick={() => setSize(s)}
                    aria-label={`Size ${s}px`}
                  >
                    <span
                      className="size-dot"
                      style={{
                        width: `${Math.min(24, Math.max(6, s * 0.65))}px`,
                        height: `${Math.min(24, Math.max(6, s * 0.65))}px`,
                        backgroundColor: tool === 'eraser' ? '#9CA3AF' : color,
                      }}
                    />
                  </button>
                ))}
              </div>

              <div className="tool-group">
                <button type="button" className="tool-btn" onClick={handleUndo} title="Undo (Ctrl+Z)">
                  <Undo2 size={16} strokeWidth={2.5} />
                  Undo
                </button>
                <button type="button" className="tool-btn danger" onClick={handleClear} title="Clear canvas">
                  <Trash2 size={16} strokeWidth={2.5} />
                  Clear
                </button>
              </div>
            </div>

            <div className="palette-grid" role="group" aria-label="Color palette">
              {STUDIO_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`palette-swatch ${color === c && tool !== 'eraser' ? 'active' : ''}`}
                  style={{ backgroundColor: c }}
                  onClick={() => {
                    setColor(c);
                    if (tool === 'eraser') setTool('brush');
                  }}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
          </div>
        )
      ) : (
        statusBar && <div className="viewer-status-bar">{statusBar}</div>
      )}
    </div>
  );
};
