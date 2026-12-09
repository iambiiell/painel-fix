import React, { useEffect, useRef, useState } from 'react';
import {
  CopyPlus,
  Crop,
  Eye,
  Grid,
  History,
  Layers,
  Maximize2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BatchSignItem,
  ExportBackground,
  ExportProfile,
  PreviewMode,
  SelectionRect,
  SignArea,
  SignRevisionRecord,
  SignState,
  TextLayerId,
} from '../types/sign';
import {
  getAreaHandleSize,
  renderSignToCanvas,
  resolveEffectiveFontWeight,
} from '../utils/canvasRenderer';
import { ensureCanvasFontLoaded } from '../utils/fontLoader';

export type CanvasToolMode = 'move' | 'select-area';

interface CanvasPreviewProps {
  state: SignState;
  activeLayer: TextLayerId;
  canvasTool: CanvasToolMode;
  selectedAreaId: string | null;
  fontsVersion: number;
  bgImage: HTMLImageElement | null;
  profiles: ExportProfile[];
  selectedProfileId: string;
  batchItems: BatchSignItem[];
  activeBatchId: string;
  onChangeCanvasTool: (tool: CanvasToolMode) => void;
  onSelectArea: (areaId: string | null) => void;
  onCreateAreaFromRect: (rect: SelectionRect) => void;
  onUpdateArea: (areaId: string, patch: Partial<SignArea>) => void;
  onSelectBatchItem: (id: string) => void;
  onUpdateBatchItemName: (id: string, fileName: string) => void;
  onDuplicateBatchItem: (id: string) => void;
  onOpenBatchTab: () => void;
  onApplyProfile: (id: string) => void;
  onChangePreviewMode: (mode: PreviewMode) => void;
  onToggleGuides: () => void;
  onChangeExportBackground: (bg: ExportBackground) => void;
  onTogglePlay: () => void;
  onNudgeLayer: (layerId: TextLayerId, x: number, y: number) => void;
  onSelectLayer: (layerId: TextLayerId) => void;
  onResetCurrent: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  revisions: SignRevisionRecord[];
  onSaveRevision: (label: string) => void;
  onRestoreRevision: (revision: SignRevisionRecord) => void;
  onDeleteRevision: (revisionId: string) => void;
}

const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

type DragAction =
  | {
      kind: 'layer';
      startClientX: number;
      startClientY: number;
      startLayerX: number;
      startLayerY: number;
    }
  | {
      kind: 'draw-area';
      startX: number;
      startY: number;
    }
  | {
      kind: 'move-area';
      areaId: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: 'resize-area';
      areaId: string;
      corner: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    };

export function CanvasPreview({
  state,
  activeLayer,
  canvasTool,
  selectedAreaId,
  fontsVersion,
  bgImage,
  profiles,
  selectedProfileId,
  batchItems,
  activeBatchId,
  onChangeCanvasTool,
  onSelectArea,
  onCreateAreaFromRect,
  onUpdateArea,
  onSelectBatchItem,
  onUpdateBatchItemName,
  onDuplicateBatchItem,
  onOpenBatchTab,
  onApplyProfile,
  onChangePreviewMode,
  onToggleGuides,
  onChangeExportBackground,
  onTogglePlay,
  onNudgeLayer,
  onSelectLayer,
  onResetCurrent,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  revisions,
  onSaveRevision,
  onRestoreRevision,
  onDeleteRevision,
}: CanvasPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const revisionsPopoverRef = useRef<HTMLDivElement | null>(null);
  const [zoomMode, setZoomMode] = useState<'fit' | 'custom'>('fit');
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [draftSelectionRect, setDraftSelectionRect] = useState<SelectionRect | null>(null);
  const [hoverCursor, setHoverCursor] = useState<string>('move');
  const [showRevisionsPanel, setShowRevisionsPanel] = useState(false);
  const [revisionLabelInput, setRevisionLabelInput] = useState('');
  const [revisionSearch, setRevisionSearch] = useState('');
  const [revisionScope, setRevisionScope] = useState<'current' | 'all'>('current');
  const [revisionNotice, setRevisionNotice] = useState<string | null>(null);
  const scrollStartRef = useRef<number>(performance.now());
  const dragRef = useRef<DragAction | null>(null);

  const activeBatchItem = batchItems.find((b) => b.id === activeBatchId) ?? batchItems[0];

  const safeRevisions = Array.isArray(revisions)
    ? revisions.filter((r) => Boolean(r && typeof r === 'object' && r.id && r.sign_id))
    : [];
  const currentSignRevisions = safeRevisions.filter((r) => r.sign_id === activeBatchId);
  const scopedRevisions =
    revisionScope === 'current' ? currentSignRevisions : safeRevisions;
  const normalizedRevisionQuery = revisionSearch.trim().toLowerCase();
  const visibleRevisions = normalizedRevisionQuery
    ? scopedRevisions.filter((rev) => {
        const revState = rev.state_json;
        const areaTexts = (revState?.areas ?? [])
          .map((a) => `${a.name ?? ''} ${a.mainText ?? ''} ${a.subText ?? ''}`)
          .join(' ');
        const formattedTime = rev.created_at
          ? new Date(rev.created_at).toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })
          : '';
        const haystack = [
          rev.label,
          rev.file_name,
          revState?.layers?.lineNumber?.text ?? '',
          revState?.layers?.mainText?.text ?? '',
          revState?.layers?.subText?.text ?? '',
          revState?.layers?.auxText?.text ?? '',
          areaTexts,
          revState ? `${revState.width}x${revState.height}` : '',
          formattedTime,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(normalizedRevisionQuery);
      })
    : scopedRevisions;

  useEffect(() => {
    if (!showRevisionsPanel) return;
    const handleOutside = (ev: MouseEvent) => {
      if (
        revisionsPopoverRef.current &&
        !revisionsPopoverRef.current.contains(ev.target as Node)
      ) {
        setShowRevisionsPanel(false);
      }
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setShowRevisionsPanel(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showRevisionsPanel]);

  const getCurrentEffectiveScale = (): number => {
    if (zoomMode === 'custom') return zoomScale;
    const canvas = canvasRef.current;
    if (canvas && state.width > 0) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0) {
        return Math.max(0.15, Math.min(4, rect.width / state.width));
      }
    }
    return 1;
  };

  const applyZoomDelta = (delta: number) => {
    const current = getCurrentEffectiveScale();
    const next = Math.max(0.2, Math.min(4, Math.round((current + delta) * 100) / 100));
    setZoomMode('custom');
    setZoomScale(next);
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.15 : -0.15;
    applyZoomDelta(step);
  };

  // Handle multi-phase animation timer
  useEffect(() => {
    if (state.animation.mode !== 'phases' || !state.animation.playing) {
      setPhaseIndex(0);
      return;
    }

    const timer = window.setInterval(() => {
      setPhaseIndex((prev) => prev + 1);
    }, Math.max(600, state.animation.phaseIntervalMs));

    return () => window.clearInterval(timer);
  }, [state.animation.mode, state.animation.playing, state.animation.phaseIntervalMs]);

  // Render canvas (static or continuous scroll animation)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let rafId = 0;

    const drawFrame = (now: number) => {
      const elapsedSec = (now - scrollStartRef.current) / 1000;
      try {
        renderSignToCanvas(canvas, state, {
          forExport: false,
          phaseIndex: state.animation.mode === 'phases' ? phaseIndex : 0,
          scrollElapsedSec: elapsedSec,
          bgImage,
          selectedAreaId,
          draftSelectionRect,
        });
      } catch {
        // Ignore transient canvas render errors
      }

      if (state.animation.mode === 'scroll' && state.animation.playing) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    if (state.animation.mode === 'scroll' && state.animation.playing) {
      scrollStartRef.current = performance.now();
      rafId = requestAnimationFrame(drawFrame);
    } else {
      drawFrame(performance.now());
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [state, phaseIndex, fontsVersion, bgImage, selectedAreaId, draftSelectionRect]);

  // Ensure all active layer and area fonts are downloaded and re-render canvas as soon as ready
  useEffect(() => {
    let active = true;

    const redraw = () => {
      if (active && canvasRef.current) {
        try {
          renderSignToCanvas(canvasRef.current, state, {
            forExport: false,
            phaseIndex: state.animation.mode === 'phases' ? phaseIndex : 0,
            scrollElapsedSec: 0,
            bgImage,
            selectedAreaId,
            draftSelectionRect,
          });
        } catch {
          // Ignore transient canvas render errors
        }
      }
    };

    const layerFontLoads: Promise<void>[] = [];
    for (const l of Object.values(state.layers)) {
      if (!l.enabled) continue;
      layerFontLoads.push(
        ensureCanvasFontLoaded(
          l.fontFamily,
          resolveEffectiveFontWeight(l.fontFamily, l.fontWeight),
          l.italic,
          l.fontSize
        )
      );
      for (const extra of l.extraFonts ?? []) {
        layerFontLoads.push(
          ensureCanvasFontLoaded(
            extra,
            resolveEffectiveFontWeight(extra, l.fontWeight),
            l.italic,
            l.fontSize
          )
        );
      }
    }

    const areaFontLoads: Promise<void>[] = [];
    for (const area of state.areas ?? []) {
      if (!area.enabled) continue;
      areaFontLoads.push(
        ensureCanvasFontLoaded(
          area.fontFamily,
          resolveEffectiveFontWeight(area.fontFamily, area.fontWeight),
          area.italic,
          area.fontSize
        )
      );
      for (const extra of area.extraFonts ?? []) {
        areaFontLoads.push(
          ensureCanvasFontLoaded(
            extra,
            resolveEffectiveFontWeight(extra, area.fontWeight),
            area.italic,
            area.fontSize
          )
        );
      }
      if (area.lines === 2) {
        areaFontLoads.push(
          ensureCanvasFontLoaded(
            area.subFontFamily,
            resolveEffectiveFontWeight(area.subFontFamily, area.subFontWeight),
            area.italic,
            area.subFontSize
          )
        );
      }
    }

    const fontSet = typeof document !== 'undefined' ? document.fonts : undefined;
    const readyPromise = fontSet?.ready ?? Promise.resolve();
    Promise.all([readyPromise, ...layerFontLoads, ...areaFontLoads])
      .then(redraw)
      .catch(() => {});
    fontSet?.addEventListener?.('loadingdone', redraw);

    return () => {
      active = false;
      fontSet?.removeEventListener?.('loadingdone', redraw);
    };
  }, [state, phaseIndex, bgImage, selectedAreaId, draftSelectionRect]);

  const clientToCanvasCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.max(0, Math.min(state.width, ((clientX - rect.left) / rect.width) * state.width));
    const y = Math.max(0, Math.min(state.height, ((clientY - rect.top) / rect.height) * state.height));
    return { x, y };
  };

  const hitTestCornerHandle = (
    area: SignArea,
    px: number,
    py: number
  ): 'nw' | 'ne' | 'sw' | 'se' | null => {
    const radius = Math.max(14, getAreaHandleSize(state) * 1.15);
    const corners: { key: 'nw' | 'ne' | 'sw' | 'se'; cx: number; cy: number }[] = [
      { key: 'nw', cx: area.x, cy: area.y },
      { key: 'ne', cx: area.x + area.width, cy: area.y },
      { key: 'sw', cx: area.x, cy: area.y + area.height },
      { key: 'se', cx: area.x + area.width, cy: area.y + area.height },
    ];
    for (const c of corners) {
      if (Math.abs(px - c.cx) <= radius && Math.abs(py - c.cy) <= radius) {
        return c.key;
      }
    }
    return null;
  };

  const findAreaAtPoint = (px: number, py: number): SignArea | null => {
    const areas = state.areas ?? [];
    for (let i = areas.length - 1; i >= 0; i--) {
      const a = areas[i];
      if (!a.enabled) continue;
      if (px >= a.x && px <= a.x + a.width && py >= a.y && py <= a.y + a.height) {
        return a;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pt = clientToCanvasCoords(e.clientX, e.clientY);
    if (!pt) return;

    canvas.setPointerCapture(e.pointerId);

    if (canvasTool === 'select-area') {
      dragRef.current = {
        kind: 'draw-area',
        startX: pt.x,
        startY: pt.y,
      };
      setDraftSelectionRect({
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        width: 0,
        height: 0,
      });
      return;
    }

    // Check resize handles of the currently selected area first
    const selectedArea = (state.areas ?? []).find((a) => a.id === selectedAreaId && a.enabled);
    if (selectedArea) {
      const corner = hitTestCornerHandle(selectedArea, pt.x, pt.y);
      if (corner) {
        dragRef.current = {
          kind: 'resize-area',
          areaId: selectedArea.id,
          corner,
          startX: pt.x,
          startY: pt.y,
          origX: selectedArea.x,
          origY: selectedArea.y,
          origW: selectedArea.width,
          origH: selectedArea.height,
        };
        return;
      }
    }

    // Check if user clicked inside any enabled area
    const hitArea = findAreaAtPoint(pt.x, pt.y);
    if (hitArea) {
      onSelectArea(hitArea.id);
      dragRef.current = {
        kind: 'move-area',
        areaId: hitArea.id,
        startX: pt.x,
        startY: pt.y,
        origX: hitArea.x,
        origY: hitArea.y,
        origW: hitArea.width,
        origH: hitArea.height,
      };
      return;
    }

    // Otherwise drag the active text layer
    if (selectedAreaId) {
      onSelectArea(null);
    }
    const layer = state.layers[activeLayer];
    dragRef.current = {
      kind: 'layer',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startLayerX: layer.x,
      startLayerY: layer.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const drag = dragRef.current;

    if (!drag) {
      if (canvasTool === 'select-area') {
        setHoverCursor('crosshair');
        return;
      }
      const pt = clientToCanvasCoords(e.clientX, e.clientY);
      if (pt) {
        const selectedArea = (state.areas ?? []).find(
          (a) => a.id === selectedAreaId && a.enabled
        );
        if (selectedArea) {
          const corner = hitTestCornerHandle(selectedArea, pt.x, pt.y);
          if (corner === 'nw' || corner === 'se') {
            setHoverCursor('nwse-resize');
            return;
          }
          if (corner === 'ne' || corner === 'sw') {
            setHoverCursor('nesw-resize');
            return;
          }
        }
        const hitArea = findAreaAtPoint(pt.x, pt.y);
        setHoverCursor(hitArea ? 'grab' : 'move');
      }
      return;
    }

    if (drag.kind === 'draw-area') {
      const pt = clientToCanvasCoords(e.clientX, e.clientY);
      if (!pt) return;
      const x = Math.min(drag.startX, pt.x);
      const y = Math.min(drag.startY, pt.y);
      const width = Math.abs(pt.x - drag.startX);
      const height = Math.abs(pt.y - drag.startY);
      setDraftSelectionRect({
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
      });
      return;
    }

    if (drag.kind === 'move-area') {
      const pt = clientToCanvasCoords(e.clientX, e.clientY);
      if (!pt) return;
      const dx = Math.round(pt.x - drag.startX);
      const dy = Math.round(pt.y - drag.startY);
      const nextX = Math.max(0, Math.min(state.width - drag.origW, drag.origX + dx));
      const nextY = Math.max(0, Math.min(state.height - drag.origH, drag.origY + dy));
      onUpdateArea(drag.areaId, { x: nextX, y: nextY });
      return;
    }

    if (drag.kind === 'resize-area') {
      const pt = clientToCanvasCoords(e.clientX, e.clientY);
      if (!pt) return;
      const minW = 24;
      const minH = 20;
      const right = drag.origX + drag.origW;
      const bottom = drag.origY + drag.origH;
      let nextX = drag.origX;
      let nextY = drag.origY;
      let nextW = drag.origW;
      let nextH = drag.origH;

      if (drag.corner === 'nw' || drag.corner === 'sw') {
        const clampedX = Math.max(0, Math.min(right - minW, Math.round(pt.x)));
        nextX = clampedX;
        nextW = right - clampedX;
      } else {
        nextW = Math.max(minW, Math.min(state.width - drag.origX, Math.round(pt.x - drag.origX)));
      }

      if (drag.corner === 'nw' || drag.corner === 'ne') {
        const clampedY = Math.max(0, Math.min(bottom - minH, Math.round(pt.y)));
        nextY = clampedY;
        nextH = bottom - clampedY;
      } else {
        nextH = Math.max(minH, Math.min(state.height - drag.origY, Math.round(pt.y - drag.origY)));
      }

      onUpdateArea(drag.areaId, { x: nextX, y: nextY, width: nextW, height: nextH });
      return;
    }

    // Standard text layer drag
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const scaleX = state.width / rect.width;
    const scaleY = state.height / rect.height;

    const dx = Math.round((e.clientX - drag.startClientX) * scaleX);
    const dy = Math.round((e.clientY - drag.startClientY) * scaleY);

    onNudgeLayer(activeLayer, drag.startLayerX + dx, drag.startLayerY + dy);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    const drag = dragRef.current;
    dragRef.current = null;

    if (drag?.kind === 'draw-area') {
      const pt = clientToCanvasCoords(e.clientX, e.clientY);
      const finalRect = pt
        ? {
            x: Math.round(Math.min(drag.startX, pt.x)),
            y: Math.round(Math.min(drag.startY, pt.y)),
            width: Math.round(Math.abs(pt.x - drag.startX)),
            height: Math.round(Math.abs(pt.y - drag.startY)),
          }
        : draftSelectionRect;

      setDraftSelectionRect(null);
      if (finalRect && finalRect.width >= 16 && finalRect.height >= 16) {
        onCreateAreaFromRect(finalRect);
      }
    }
  };

  const isCheckerboard =
    state.previewMode === 'clean' &&
    (state.background.type === 'transparent' ||
      (state.background.type === 'preset' && state.exportBackground === 'transparent'));

  const zoomStyle: React.CSSProperties =
    zoomMode === 'fit'
      ? {
          maxWidth: '100%',
          maxHeight: '100%',
          width: 'auto',
          height: 'auto',
          fontSynthesis: 'none',
        }
      : {
          width: `${Math.round(state.width * zoomScale)}px`,
          height: `${Math.round(state.height * zoomScale)}px`,
          maxWidth: 'none',
          maxHeight: 'none',
          fontSynthesis: 'none',
        };

  const selectZoomValue =
    zoomMode === 'fit'
      ? 'fit'
      : ZOOM_PRESETS.some((p) => Math.abs(p - zoomScale) < 0.01)
        ? String(ZOOM_PRESETS.find((p) => Math.abs(p - zoomScale) < 0.01))
        : 'custom';

  return (
    <section className="flex-1 min-w-0 flex flex-col bg-[#080B12] overflow-hidden">
      {/* Preview Toolbar */}
      <div className="shrink-0 border-b border-slate-800/80 bg-[#0D121C]/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Realistic vs Clean Texture Segmented Switch */}
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => onChangePreviewMode('realistic')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                state.previewMode === 'realistic'
                  ? 'bg-slate-800 text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Preview Realista</span>
            </button>
            <button
              type="button"
              onClick={() => onChangePreviewMode('clean')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                state.previewMode === 'clean'
                  ? 'bg-slate-800 text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Textura Limpa</span>
            </button>
          </div>

          {/* Guides Toggle */}
          <button
            type="button"
            onClick={onToggleGuides}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              state.showGuides
                ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid className="w-3.5 h-3.5 shrink-0" />
            <span>Guias</span>
          </button>

          {/* Select Area Tool Toggle */}
          <button
            type="button"
            onClick={() =>
              onChangeCanvasTool(canvasTool === 'select-area' ? 'move' : 'select-area')
            }
            title="Clique e arraste no letreiro para delimitar uma área e ajustar um letreiro específico nela"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              canvasTool === 'select-area'
                ? 'bg-amber-500 border-amber-400 text-slate-950 font-semibold'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            <Crop className="w-3.5 h-3.5 shrink-0" />
            <span>Selecionar Área</span>
          </button>

          {/* Export Background Switch */}
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => onChangeExportBackground('black')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                state.exportBackground === 'black'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Fundo Preto
            </button>
            <button
              type="button"
              onClick={() => onChangeExportBackground('transparent')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                state.exportBackground === 'transparent'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Transparente
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {state.animation.mode !== 'static' && (
            <button
              type="button"
              onClick={onTogglePlay}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                state.animation.playing
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {state.animation.playing ? (
                <>
                  <Pause className="w-3.5 h-3.5 shrink-0" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  <span>Simular</span>
                </>
              )}
            </button>
          )}

          {/* Quick Export Profile selector */}
          <select
            aria-label="Perfil de Exportação Rápido"
            value={selectedProfileId}
            onChange={(e) => onApplyProfile(e.target.value)}
            className="max-w-[175px] px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer truncate"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                Perfil: {p.name}
              </option>
            ))}
          </select>

          {/* Interactive Zoom Controls */}
          <div className="inline-flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => applyZoomDelta(-0.25)}
              title="Diminuir zoom (Ctrl + Scroll)"
              aria-label="Diminuir zoom"
              className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            <select
              aria-label="Zoom do Canvas"
              value={selectZoomValue}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'fit') {
                  setZoomMode('fit');
                } else if (v !== 'custom') {
                  setZoomMode('custom');
                  setZoomScale(Number(v));
                }
              }}
              className="px-1.5 py-1 bg-transparent text-xs font-mono tabular-nums text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="fit" className="bg-slate-900">
                Ajustar
              </option>
              {ZOOM_PRESETS.map((z) => (
                <option key={z} value={String(z)} className="bg-slate-900">
                  {Math.round(z * 100)}%
                </option>
              ))}
              {selectZoomValue === 'custom' && (
                <option value="custom" className="bg-slate-900">
                  {Math.round(zoomScale * 100)}%
                </option>
              )}
            </select>

            <button
              type="button"
              onClick={() => applyZoomDelta(0.25)}
              title="Aumentar zoom (Ctrl + Scroll)"
              aria-label="Aumentar zoom"
              className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            {zoomMode === 'custom' && (
              <button
                type="button"
                onClick={() => setZoomMode('fit')}
                title="Ajustar à tela"
                aria-label="Ajustar zoom à tela"
                className="p-1.5 rounded-md text-amber-400 hover:bg-slate-800 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Undo & Redo Controls */}
          <div className="inline-flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Desfazer última edição (Ctrl+Z)"
              aria-label="Desfazer edição"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
            >
              <Undo2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Desfazer</span>
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="Refazer edição (Ctrl+Y ou Ctrl+Shift+Z)"
              aria-label="Refazer edição"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
            >
              <Redo2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Refazer</span>
            </button>
          </div>

          {/* Saved Edits (Checkpoints for Restore & Redo) */}
          <div ref={revisionsPopoverRef} className="relative">
            <button
              type="button"
              onClick={() => setShowRevisionsPanel((v) => !v)}
              title="Salvar edições e restaurar versões anteriores"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showRevisionsPanel
                  ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
            >
              <History className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              <span>Edições</span>
              {currentSignRevisions.length > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-slate-800 text-[10px] font-mono tabular-nums text-amber-300">
                  {currentSignRevisions.length}
                </span>
              )}
            </button>

            {showRevisionsPanel && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-700/90 bg-[#0F1522] shadow-2xl z-40 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-100">
                      Salvar & Restaurar Edições
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      Salve pontos da edição atual para restaurar ou refazer quando quiser.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRevisionsPanel(false)}
                    aria-label="Fechar painel de edições"
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const defaultLabel = `${state.layers.lineNumber.enabled && state.layers.lineNumber.text ? `${state.layers.lineNumber.text} · ` : ''}${state.layers.mainText.text || 'Edição salva'}`.slice(0, 60);
                    const finalLabel = revisionLabelInput.trim() || defaultLabel;
                    onSaveRevision(finalLabel);
                    setRevisionLabelInput('');
                    setRevisionNotice(`Edição "${finalLabel}" salva!`);
                    window.setTimeout(() => setRevisionNotice(null), 2500);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={revisionLabelInput}
                    onChange={(e) => setRevisionLabelInput(e.target.value)}
                    placeholder="Nome do edit (ex: Fonte Anton v2)..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salvar Edit</span>
                  </button>
                </form>

                {revisionNotice && (
                  <p className="text-[11px] text-emerald-400">{revisionNotice}</p>
                )}

                <div className="border-t border-slate-800 pt-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-300">
                      Versões salvas ({normalizedRevisionQuery ? `${visibleRevisions.length} de ${scopedRevisions.length}` : visibleRevisions.length})
                    </span>
                    <div className="inline-flex items-center p-0.5 rounded bg-slate-900 border border-slate-800 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setRevisionScope('current')}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          revisionScope === 'current'
                            ? 'bg-slate-800 text-amber-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Este letreiro
                      </button>
                      <button
                        type="button"
                        onClick={() => setRevisionScope('all')}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          revisionScope === 'all'
                            ? 'bg-slate-800 text-amber-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Todos ({safeRevisions.length})
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={revisionSearch}
                      onChange={(e) => setRevisionSearch(e.target.value)}
                      placeholder="Pesquisar edit por nome, linha ou texto..."
                      aria-label="Pesquisar edit salvo"
                      className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                    {revisionSearch && (
                      <button
                        type="button"
                        onClick={() => setRevisionSearch('')}
                        aria-label="Limpar pesquisa de edits"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {visibleRevisions.length === 0 ? (
                  <div className="text-[11px] text-slate-500 py-3 text-center space-y-1.5">
                    <p>
                      {normalizedRevisionQuery
                        ? `Nenhum edit encontrado para "${revisionSearch.trim()}".`
                        : 'Nenhum edit salvo ainda. Salve a edição atual acima para restaurar ou refazer depois.'}
                    </p>
                    {normalizedRevisionQuery && (
                      <button
                        type="button"
                        onClick={() => setRevisionSearch('')}
                        className="text-amber-400 hover:text-amber-300 underline cursor-pointer"
                      >
                        Limpar pesquisa
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {visibleRevisions.map((rev) => {
                      const timeStr = rev.created_at
                        ? new Date(rev.created_at).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Agora';
                      const revState = rev.state_json;
                      const previewSubtitle = revState
                        ? `${revState.width}×${revState.height} · ${revState.layers?.mainText?.text || rev.file_name || ''}`
                        : rev.file_name;

                      return (
                        <div
                          key={rev.id}
                          className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-100 truncate">
                                {rev.label}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {previewSubtitle}
                              </div>
                            </div>
                            <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                              {timeStr}
                            </span>
                          </div>

                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onRestoreRevision(rev);
                                setRevisionNotice(`Edit "${rev.label}" restaurado!`);
                                window.setTimeout(() => setRevisionNotice(null), 2500);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-[11px] font-semibold text-amber-300 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restaurar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRevision(rev.id)}
                              title="Excluir edição salva"
                              className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onResetCurrent}
            title="Restaurar padrão da imagem atual"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Restaurar</span>
          </button>
        </div>
      </div>

      {/* Multi-Image Batch Strip & Saved Filename Bar */}
      <div className="shrink-0 border-b border-slate-800/80 bg-[#0A0E17] px-4 py-2 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1 py-0.5">
          <button
            type="button"
            onClick={onOpenBatchTab}
            className="text-[11px] font-semibold text-slate-400 hover:text-amber-400 whitespace-nowrap shrink-0 mr-1 cursor-pointer"
          >
            Lote ({batchItems.length}):
          </button>
          {batchItems.map((item, idx) => {
            const isCurrent = item.id === activeBatchId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectBatchItem(item.id)}
                title={item.fileName}
                className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                  isCurrent
                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-300 font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {idx + 1}. {item.fileName || `imagem_${idx + 1}`}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onDuplicateBatchItem(activeBatchId)}
            title="Duplicar imagem atual para criar outra no lote"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-dashed border-slate-700 hover:border-amber-500/60 text-xs font-medium text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CopyPlus className="w-3.5 h-3.5" />
            <span>Nova do Lote</span>
          </button>
        </div>

        {activeBatchItem && (
          <div className="flex items-center gap-1.5 shrink-0">
            <label
              htmlFor="active-batch-filename"
              className="text-[11px] text-slate-400 whitespace-nowrap"
            >
              Arquivo:
            </label>
            <div className="flex items-center rounded-md bg-slate-900 border border-slate-700 focus-within:border-amber-500 overflow-hidden">
              <input
                id="active-batch-filename"
                type="text"
                value={activeBatchItem.fileName}
                onChange={(e) => onUpdateBatchItemName(activeBatchItem.id, e.target.value)}
                placeholder="nome_do_arquivo"
                className="w-36 sm:w-44 px-2 py-1 bg-transparent text-xs font-mono text-slate-100 focus:outline-none"
              />
              <span className="px-1.5 py-1 bg-slate-800/80 text-[11px] font-mono text-slate-400 border-l border-slate-700">
                .png
              </span>
            </div>
          </div>
        )}
      </div>

      {canvasTool === 'select-area' && (
        <div className="shrink-0 bg-amber-500/12 border-b border-amber-500/40 px-4 py-1.5 flex items-center justify-between gap-2 text-xs text-amber-200">
          <span>
            Modo Seleção de Área ativo: clique e arraste sobre o letreiro para criar uma área e configurar o texto específico nela.
          </span>
          <button
            type="button"
            onClick={() => onChangeCanvasTool('move')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900/80 border border-amber-500/40 text-amber-300 hover:text-white text-[11px] shrink-0 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Cancelar</span>
          </button>
        </div>
      )}

      {/* Main Canvas Viewport (supports Ctrl+Scroll zoom and full overflow panning) */}
      <div
        ref={viewportRef}
        onWheel={handleWheelZoom}
        className="flex-1 overflow-auto p-6 lg:p-8"
      >
        <div className="min-w-full min-h-full flex items-center justify-center">
          <div
            className={`relative flex items-center justify-center transition-all ${
              state.previewMode === 'realistic'
                ? 'p-4 sm:p-5 rounded-xl bg-[#11151E] border border-slate-700/70 shadow-2xl'
                : 'p-1 rounded-md border border-slate-800/80'
            }`}
          >
            {/* Realistic Bus Housing Inner Frame */}
            <div
              className={`relative overflow-hidden ${
                state.previewMode === 'realistic'
                  ? 'rounded-md ring-2 ring-black shadow-inner'
                  : ''
              } ${isCheckerboard ? 'bg-checkerboard' : 'bg-black'}`}
            >
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                  ...zoomStyle,
                  cursor: canvasTool === 'select-area' ? 'crosshair' : hoverCursor,
                }}
                className="block touch-none select-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Quick Layer Selector & Canvas Metadata Footer */}
      <div className="shrink-0 border-t border-slate-800/80 bg-[#0D121C]/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1 text-xs text-slate-400 mr-1.5">
            <Layers className="w-3.5 h-3.5" />
            <span>Camada ativa:</span>
          </span>
          {(
            [
              { id: 'lineNumber', short: 'Linha' },
              { id: 'mainText', short: 'Principal' },
              { id: 'subText', short: 'Secundário' },
              { id: 'auxText', short: 'Auxiliar' },
            ] as { id: TextLayerId; short: string }[]
          ).map((item) => {
            const isSelected = activeLayer === item.id;
            const isEnabled = state.layers[item.id].enabled;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectLayer(item.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : isEnabled
                      ? 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700'
                      : 'bg-slate-900/50 text-slate-500 border border-slate-800/60'
                }`}
              >
                {item.short}
                {!isEnabled && ' (oculta)'}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
          <span>
            {state.width} × {state.height} px
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Zoom {zoomMode === 'fit' ? 'Ajustar' : `${Math.round(zoomScale * 100)}%`}
          </span>
          {state.width > 2048 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-400">
                scrollPanel ({state.scrollPanels.length} textos)
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>
            {state.exportBackground === 'transparent' ? 'PNG Transparente' : 'PNG Fundo Preto'}
          </span>
        </div>
      </div>
    </section>
  );
}
