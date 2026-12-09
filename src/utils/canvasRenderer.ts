import { LAYER_ORDER } from '../data/presets';
import {
  FontTextRule,
  MultiFontMode,
  SelectionRect,
  SignArea,
  SignState,
  TextLayerConfig,
  TextLayerId,
} from '../types/sign';

export interface LayerBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  paddingX: number;
}

export interface RenderOptions {
  forExport?: boolean;
  phaseIndex?: number;
  scrollElapsedSec?: number;
  bgImage?: HTMLImageElement | null;
  selectedAreaId?: string | null;
  draftSelectionRect?: SelectionRect | null;
}

export function getAreaHandleSize(state: Pick<SignState, 'width' | 'height'>): number {
  return Math.max(10, Math.min(24, Math.round(Math.min(state.width, state.height) * 0.03)));
}

export function getContrastTextColor(hexColor: string): string {
  const clean = hexColor.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance > 0.52 ? '#0F172A' : '#FFFFFF';
}

export function isScrollPanelWidth(width: number): boolean {
  return width > 2048;
}

export const SINGLE_WEIGHT_400_FONTS = new Set([
  'DotGothic16',
  'VT323',
  'Anton',
  'Bebas Neue',
  'Archivo Black',
]);

export function resolveEffectiveFontWeight(fontFamily: string, requestedWeight: string): string {
  if (SINGLE_WEIGHT_400_FONTS.has(fontFamily)) {
    return '400';
  }
  return requestedWeight || '400';
}

export function computeRemainingCenterX(state: SignState): number {
  const { width, mode, petropolis, led, layers } = state;
  if (!layers.lineNumber.enabled) {
    return Math.round(width / 2);
  }
  if (mode === 'petropolis') {
    const splitX = Math.round(width * petropolis.leftWidthRatio);
    return Math.round(splitX + (width - splitX) / 2);
  }
  if (led.showSplitArea) {
    const splitX = Math.round(width * led.splitRatio);
    return Math.round(splitX + (width - splitX) / 2);
  }
  return Math.round(width / 2);
}

export function getLayerBounds(state: SignState, layerId: TextLayerId): LayerBounds {
  const { width, height, mode, petropolis, led, layers } = state;

  if (mode === 'petropolis') {
    const hasLine = layers.lineNumber.enabled;
    const splitX = hasLine ? Math.round(width * petropolis.leftWidthRatio) : 0;
    const splitY = Math.round(height * petropolis.topRowRatio);
    const padLeft = Math.max(8, Math.round(width * 0.02));
    const padRight = Math.max(12, Math.round(width * 0.03));

    if (layerId === 'lineNumber') {
      return { x: 0, y: 0, width: Math.round(width * petropolis.leftWidthRatio), height, paddingX: padLeft };
    }
    if (layerId === 'mainText') {
      return {
        x: splitX,
        y: 0,
        width: width - splitX,
        height: layers.subText.enabled ? splitY : height,
        paddingX: padRight,
      };
    }
    if (layerId === 'subText') {
      return { x: splitX, y: splitY, width: width - splitX, height: height - splitY, paddingX: padRight };
    }
    return { x: 0, y: 0, width, height, paddingX: padLeft };
  }

  // LED Mode
  const pad = Math.max(12, Math.round(width * 0.03));
  if (led.showSplitArea && layers.lineNumber.enabled) {
    const splitX = Math.round(width * led.splitRatio);
    if (layerId === 'lineNumber') {
      return { x: 0, y: 0, width: splitX, height, paddingX: Math.max(8, Math.round(width * 0.018)) };
    }
    if (layerId === 'mainText' || layerId === 'subText') {
      return { x: splitX, y: 0, width: width - splitX, height, paddingX: pad };
    }
  }

  return { x: 0, y: 0, width, height, paddingX: pad };
}

export function computeQuickAlign(
  state: SignState,
  layerId: TextLayerId,
  action: 'left' | 'center' | 'right' | 'middleY'
): Partial<TextLayerConfig> {
  const bounds = getLayerBounds(state, layerId);

  if (action === 'left') {
    return {
      align: 'left',
      x: Math.round(bounds.x + bounds.paddingX),
    };
  }
  if (action === 'center') {
    return {
      align: 'center',
      x: Math.round(bounds.x + bounds.width / 2),
    };
  }
  if (action === 'right') {
    return {
      align: 'right',
      x: Math.round(bounds.x + bounds.width - bounds.paddingX),
    };
  }
  return {
    y: Math.round(bounds.y + bounds.height / 2),
  };
}

function measureSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number
): number {
  if (!text) return 0;
  if (letterSpacing === 0) {
    return ctx.measureText(text).width;
  }
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    total += ctx.measureText(text[i]).width;
    if (i < text.length - 1) {
      total += letterSpacing;
    }
  }
  return total;
}

interface TextVisualBounds {
  advanceWidth: number;
  inkLeft: number;
  inkRight: number;
  inkWidth: number;
  ascent: number;
  descent: number;
  inkHeight: number;
}

interface TextFontSegment {
  text: string;
  primaryFamily: string;
  fontStack: string;
}

function buildFontStack(primary: string, allFonts: string[]): string {
  const ordered = [primary, ...allFonts.filter((f) => f !== primary)];
  return `${ordered.map((f) => `"${f}"`).join(', ')}, sans-serif`;
}

function isWordBoundaryChar(ch: string | undefined): boolean {
  if (!ch) return true;
  return !/[\p{L}\p{N}]/u.test(ch);
}

export function resolveCustomCharFonts(
  text: string,
  primaryFont: string,
  extraFonts: string[],
  fontTextRules?: FontTextRule[]
): string[] {
  const charFonts = new Array<string>(text.length).fill(primaryFont);
  if (!text || !fontTextRules || fontTextRules.length === 0 || extraFonts.length === 0) {
    return charFonts;
  }

  const validExtraSet = new Set(extraFonts);
  const validRules = fontTextRules.filter(
    (r) => r && r.text.trim().length > 0 && validExtraSet.has(r.fontFamily)
  );
  if (validRules.length === 0) return charFonts;

  // Evaluate occurrence-specific rules and longer phrases first so they take priority
  const sortedRules = [...validRules].sort((a, b) => {
    const aSpecific = a.occurrence !== undefined ? 1 : 0;
    const bSpecific = b.occurrence !== undefined ? 1 : 0;
    if (aSpecific !== bSpecific) return bSpecific - aSpecific;
    return b.text.length - a.text.length;
  });

  const assigned = new Array<boolean>(text.length).fill(false);
  const lowerText = text.toLowerCase();

  for (const rule of sortedRules) {
    const needle = rule.text.toLowerCase();
    if (!needle) continue;
    const isWordMode = rule.matchType === 'word';

    let searchFrom = 0;
    let matchCount = 0;

    while (searchFrom <= lowerText.length - needle.length) {
      const idx = lowerText.indexOf(needle, searchFrom);
      if (idx === -1) break;

      const endIdx = idx + needle.length;
      const boundaryOk =
        !isWordMode ||
        (isWordBoundaryChar(text[idx - 1]) && isWordBoundaryChar(text[endIdx]));

      if (boundaryOk) {
        const shouldApply =
          rule.occurrence === undefined || rule.occurrence === matchCount;
        matchCount++;

        if (shouldApply) {
          let anyFree = false;
          for (let k = idx; k < endIdx; k++) {
            if (!assigned[k]) {
              anyFree = true;
              break;
            }
          }
          if (anyFree) {
            for (let k = idx; k < endIdx; k++) {
              if (!assigned[k]) {
                charFonts[k] = rule.fontFamily;
                assigned[k] = true;
              }
            }
          }
          if (rule.occurrence !== undefined) {
            break;
          }
        }
      }

      searchFrom = idx + 1;
    }
  }

  return charFonts;
}

function buildTextFontSegments(
  text: string,
  primaryFont: string,
  extraFonts?: string[],
  mode: MultiFontMode = 'fallback',
  fontTextRules?: FontTextRule[]
): TextFontSegment[] {
  const uniqueFonts: string[] = [];
  for (const f of [primaryFont, ...(extraFonts ?? [])]) {
    if (f && !uniqueFonts.includes(f)) {
      uniqueFonts.push(f);
    }
  }
  if (uniqueFonts.length === 0) uniqueFonts.push('Oswald');

  if (uniqueFonts.length === 1 || mode === 'fallback') {
    return [
      {
        text,
        primaryFamily: uniqueFonts[0],
        fontStack: buildFontStack(uniqueFonts[0], uniqueFonts),
      },
    ];
  }

  if (mode === 'custom') {
    if (!text) {
      return [
        {
          text,
          primaryFamily: uniqueFonts[0],
          fontStack: buildFontStack(uniqueFonts[0], uniqueFonts),
        },
      ];
    }
    const charFonts = resolveCustomCharFonts(
      text,
      uniqueFonts[0],
      uniqueFonts.slice(1),
      fontTextRules
    );
    const segments: TextFontSegment[] = [];
    let currentFamily = charFonts[0];
    let currentChunk = text[0];

    for (let i = 1; i < text.length; i++) {
      if (charFonts[i] === currentFamily) {
        currentChunk += text[i];
      } else {
        segments.push({
          text: currentChunk,
          primaryFamily: currentFamily,
          fontStack: buildFontStack(currentFamily, uniqueFonts),
        });
        currentFamily = charFonts[i];
        currentChunk = text[i];
      }
    }
    segments.push({
      text: currentChunk,
      primaryFamily: currentFamily,
      fontStack: buildFontStack(currentFamily, uniqueFonts),
    });
    return segments;
  }

  if (mode === 'numbers') {
    const parts = text.split(/(\d+)/);
    const segments: TextFontSegment[] = [];
    for (const part of parts) {
      if (!part) continue;
      const isDigits = /^\d+$/.test(part);
      const fam = isDigits ? uniqueFonts[1] : uniqueFonts[0];
      segments.push({
        text: part,
        primaryFamily: fam,
        fontStack: buildFontStack(fam, uniqueFonts),
      });
    }
    return segments.length > 0
      ? segments
      : [{ text, primaryFamily: uniqueFonts[0], fontStack: buildFontStack(uniqueFonts[0], uniqueFonts) }];
  }

  if (mode === 'first-word') {
    const match = text.match(/^(\s*\S+)([\s\S]*)$/);
    if (match && match[2].length > 0) {
      return [
        {
          text: match[1],
          primaryFamily: uniqueFonts[0],
          fontStack: buildFontStack(uniqueFonts[0], uniqueFonts),
        },
        {
          text: match[2],
          primaryFamily: uniqueFonts[1],
          fontStack: buildFontStack(uniqueFonts[1], uniqueFonts),
        },
      ];
    }
    return [
      {
        text,
        primaryFamily: uniqueFonts[0],
        fontStack: buildFontStack(uniqueFonts[0], uniqueFonts),
      },
    ];
  }

  // 'alternate-words'
  const tokens = text.split(/(\s+)/);
  const segments: TextFontSegment[] = [];
  let wordIdx = 0;
  for (const token of tokens) {
    if (!token) continue;
    if (/^\s+$/.test(token)) {
      const fam = uniqueFonts[0];
      segments.push({
        text: token,
        primaryFamily: fam,
        fontStack: buildFontStack(fam, uniqueFonts),
      });
    } else {
      const fam = uniqueFonts[wordIdx % uniqueFonts.length];
      wordIdx++;
      segments.push({
        text: token,
        primaryFamily: fam,
        fontStack: buildFontStack(fam, uniqueFonts),
      });
    }
  }
  return segments.length > 0
    ? segments
    : [{ text, primaryFamily: uniqueFonts[0], fontStack: buildFontStack(uniqueFonts[0], uniqueFonts) }];
}

function buildMultiFontSpec(
  primaryFamily: string,
  fontStack: string,
  requestedWeight: string,
  italic: boolean,
  fontSize: number
): string {
  const effectiveWeight = resolveEffectiveFontWeight(primaryFamily, requestedWeight);
  return `${italic ? 'italic ' : ''}${effectiveWeight} ${fontSize}px ${fontStack}`;
}

function measureSegmentedVisualBounds(
  ctx: CanvasRenderingContext2D,
  segments: TextFontSegment[],
  fontWeight: string,
  italic: boolean,
  fontSize: number,
  letterSpacing: number
): TextVisualBounds {
  const fullText = segments.map((s) => s.text).join('');
  if (!fullText) {
    return {
      advanceWidth: 0,
      inkLeft: 0,
      inkRight: 0,
      inkWidth: 0,
      ascent: fontSize * 0.72,
      descent: fontSize * 0.06,
      inkHeight: fontSize * 0.78,
    };
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  if (segments.length === 1) {
    ctx.font = buildMultiFontSpec(
      segments[0].primaryFamily,
      segments[0].fontStack,
      fontWeight,
      italic,
      fontSize
    );
    return measureTextVisualBounds(ctx, segments[0].text, letterSpacing, fontSize);
  }

  let cursorX = 0;
  let minInkLeft = Infinity;
  let maxInkRight = -Infinity;
  let maxAscent = 0;
  let maxDescent = 0;
  let charRemaining = fullText.length;

  for (const seg of segments) {
    if (!seg.text) continue;
    ctx.font = buildMultiFontSpec(
      seg.primaryFamily,
      seg.fontStack,
      fontWeight,
      italic,
      fontSize
    );

    if (letterSpacing === 0) {
      const m = ctx.measureText(seg.text);
      if (
        typeof m.actualBoundingBoxLeft === 'number' &&
        typeof m.actualBoundingBoxRight === 'number' &&
        (m.actualBoundingBoxLeft !== 0 || m.actualBoundingBoxRight !== 0)
      ) {
        minInkLeft = Math.min(minInkLeft, cursorX - m.actualBoundingBoxLeft);
        maxInkRight = Math.max(maxInkRight, cursorX + m.actualBoundingBoxRight);
      } else {
        minInkLeft = Math.min(minInkLeft, cursorX);
        maxInkRight = Math.max(maxInkRight, cursorX + m.width);
      }
      if (typeof m.actualBoundingBoxAscent === 'number') {
        maxAscent = Math.max(maxAscent, m.actualBoundingBoxAscent);
      }
      if (typeof m.actualBoundingBoxDescent === 'number') {
        maxDescent = Math.max(maxDescent, m.actualBoundingBoxDescent);
      }
      cursorX += m.width;
      charRemaining -= seg.text.length;
    } else {
      for (let i = 0; i < seg.text.length; i++) {
        const cm = ctx.measureText(seg.text[i]);
        charRemaining--;
        if (
          typeof cm.actualBoundingBoxLeft === 'number' &&
          typeof cm.actualBoundingBoxRight === 'number' &&
          (cm.actualBoundingBoxLeft !== 0 || cm.actualBoundingBoxRight !== 0)
        ) {
          minInkLeft = Math.min(minInkLeft, cursorX - cm.actualBoundingBoxLeft);
          maxInkRight = Math.max(maxInkRight, cursorX + cm.actualBoundingBoxRight);
        } else {
          minInkLeft = Math.min(minInkLeft, cursorX);
          maxInkRight = Math.max(maxInkRight, cursorX + cm.width);
        }
        if (typeof cm.actualBoundingBoxAscent === 'number') {
          maxAscent = Math.max(maxAscent, cm.actualBoundingBoxAscent);
        }
        if (typeof cm.actualBoundingBoxDescent === 'number') {
          maxDescent = Math.max(maxDescent, cm.actualBoundingBoxDescent);
        }
        cursorX += cm.width + (charRemaining > 0 ? letterSpacing : 0);
      }
    }
  }

  const inkLeft = Number.isFinite(minInkLeft) ? minInkLeft : 0;
  const inkRight = Number.isFinite(maxInkRight) ? maxInkRight : cursorX;
  const inkWidth = Math.max(0, inkRight - inkLeft) || cursorX;
  const ascent = maxAscent > 0 ? maxAscent : fontSize * 0.72;
  const descent = maxAscent > 0 || maxDescent > 0 ? maxDescent : fontSize * 0.06;

  return {
    advanceWidth: cursorX,
    inkLeft,
    inkRight,
    inkWidth,
    ascent,
    descent,
    inkHeight: Math.max(1, ascent + descent),
  };
}

function drawSegmentedText(
  ctx: CanvasRenderingContext2D,
  segments: TextFontSegment[],
  fontWeight: string,
  italic: boolean,
  fontSize: number,
  startX: number,
  y: number,
  letterSpacing: number,
  strokeWidth: number,
  strokeColor: string,
  bounds?: TextVisualBounds
): void {
  const fullText = segments.map((s) => s.text).join('');
  if (!fullText) return;

  if (segments.length === 1) {
    ctx.font = buildMultiFontSpec(
      segments[0].primaryFamily,
      segments[0].fontStack,
      fontWeight,
      italic,
      fontSize
    );
    drawSpacedText(
      ctx,
      segments[0].text,
      startX,
      y,
      letterSpacing,
      strokeWidth,
      strokeColor
    );
    return;
  }

  const measured =
    bounds ??
    measureSegmentedVisualBounds(
      ctx,
      segments,
      fontWeight,
      italic,
      fontSize,
      letterSpacing
    );

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const yOffset = (measured.ascent - measured.descent) / 2;
  const drawY = y + yOffset;

  let cursorX = startX;
  let charRemaining = fullText.length;

  for (const seg of segments) {
    if (!seg.text) continue;
    ctx.font = buildMultiFontSpec(
      seg.primaryFamily,
      seg.fontStack,
      fontWeight,
      italic,
      fontSize
    );

    if (letterSpacing === 0) {
      if (strokeWidth > 0) {
        ctx.lineWidth = strokeWidth;
        ctx.strokeStyle = strokeColor;
        ctx.lineJoin = 'round';
        ctx.strokeText(seg.text, cursorX, drawY);
      }
      ctx.fillText(seg.text, cursorX, drawY);
      cursorX += ctx.measureText(seg.text).width;
      charRemaining -= seg.text.length;
    } else {
      for (let i = 0; i < seg.text.length; i++) {
        const ch = seg.text[i];
        charRemaining--;
        if (strokeWidth > 0) {
          ctx.lineWidth = strokeWidth;
          ctx.strokeStyle = strokeColor;
          ctx.lineJoin = 'round';
          ctx.strokeText(ch, cursorX, drawY);
        }
        ctx.fillText(ch, cursorX, drawY);
        cursorX += ctx.measureText(ch).width + (charRemaining > 0 ? letterSpacing : 0);
      }
    }
  }
}

function measureTextVisualBounds(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number,
  fontSize: number
): TextVisualBounds {
  if (!text) {
    return {
      advanceWidth: 0,
      inkLeft: 0,
      inkRight: 0,
      inkWidth: 0,
      ascent: fontSize * 0.72,
      descent: fontSize * 0.06,
      inkHeight: fontSize * 0.78,
    };
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  if (letterSpacing === 0) {
    const m = ctx.measureText(text);
    const adv = m.width;
    const hasH =
      typeof m.actualBoundingBoxLeft === 'number' &&
      typeof m.actualBoundingBoxRight === 'number';
    const inkLeft = hasH ? -m.actualBoundingBoxLeft : 0;
    const inkRight = hasH ? m.actualBoundingBoxRight : adv;
    const inkWidth = Math.max(0, inkRight - inkLeft) || adv;
    const hasV =
      typeof m.actualBoundingBoxAscent === 'number' &&
      typeof m.actualBoundingBoxDescent === 'number' &&
      (m.actualBoundingBoxAscent > 0 || m.actualBoundingBoxDescent > 0);
    const ascent = hasV ? m.actualBoundingBoxAscent : fontSize * 0.72;
    const descent = hasV ? m.actualBoundingBoxDescent : fontSize * 0.06;
    return {
      advanceWidth: adv,
      inkLeft: inkWidth > 0 ? inkLeft : 0,
      inkRight: inkWidth > 0 ? inkRight : adv,
      inkWidth: inkWidth || adv,
      ascent,
      descent,
      inkHeight: Math.max(1, ascent + descent),
    };
  }

  let cursorX = 0;
  let minInkLeft = Infinity;
  let maxInkRight = -Infinity;
  let maxAscent = 0;
  let maxDescent = 0;

  for (let i = 0; i < text.length; i++) {
    const cm = ctx.measureText(text[i]);
    if (
      typeof cm.actualBoundingBoxLeft === 'number' &&
      typeof cm.actualBoundingBoxRight === 'number' &&
      (cm.actualBoundingBoxLeft !== 0 || cm.actualBoundingBoxRight !== 0)
    ) {
      minInkLeft = Math.min(minInkLeft, cursorX - cm.actualBoundingBoxLeft);
      maxInkRight = Math.max(maxInkRight, cursorX + cm.actualBoundingBoxRight);
    } else {
      minInkLeft = Math.min(minInkLeft, cursorX);
      maxInkRight = Math.max(maxInkRight, cursorX + cm.width);
    }
    if (typeof cm.actualBoundingBoxAscent === 'number') {
      maxAscent = Math.max(maxAscent, cm.actualBoundingBoxAscent);
    }
    if (typeof cm.actualBoundingBoxDescent === 'number') {
      maxDescent = Math.max(maxDescent, cm.actualBoundingBoxDescent);
    }
    cursorX += cm.width + (i < text.length - 1 ? letterSpacing : 0);
  }

  const inkLeft = Number.isFinite(minInkLeft) ? minInkLeft : 0;
  const inkRight = Number.isFinite(maxInkRight) ? maxInkRight : cursorX;
  const inkWidth = Math.max(0, inkRight - inkLeft) || cursorX;
  const ascent = maxAscent > 0 ? maxAscent : fontSize * 0.72;
  const descent = maxAscent > 0 || maxDescent > 0 ? maxDescent : fontSize * 0.06;

  return {
    advanceWidth: cursorX,
    inkLeft,
    inkRight,
    inkWidth,
    ascent,
    descent,
    inkHeight: Math.max(1, ascent + descent),
  };
}

function computeCenteredTextBaselineY(
  ctx: CanvasRenderingContext2D,
  text: string
): {
  baseline: CanvasTextBaseline;
  yOffset: number;
} {
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText(text);
  const ascent = metrics.actualBoundingBoxAscent;
  const descent = metrics.actualBoundingBoxDescent;
  if (
    typeof ascent === 'number' &&
    typeof descent === 'number' &&
    (ascent > 0 || descent > 0)
  ) {
    return {
      baseline: 'alphabetic',
      yOffset: (ascent - descent) / 2,
    };
  }
  return {
    baseline: 'middle',
    yOffset: 0,
  };
}

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  startX: number,
  y: number,
  letterSpacing: number,
  strokeWidth: number,
  strokeColor: string
): void {
  if (!text) return;
  const { baseline, yOffset } = computeCenteredTextBaselineY(ctx, text);
  ctx.textAlign = 'left';
  ctx.textBaseline = baseline;
  const drawY = y + yOffset;

  if (letterSpacing === 0) {
    if (strokeWidth > 0) {
      ctx.lineWidth = strokeWidth;
      ctx.strokeStyle = strokeColor;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, startX, drawY);
    }
    ctx.fillText(text, startX, drawY);
    return;
  }

  let cursorX = startX;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (strokeWidth > 0) {
      ctx.lineWidth = strokeWidth;
      ctx.strokeStyle = strokeColor;
      ctx.lineJoin = 'round';
      ctx.strokeText(ch, cursorX, drawY);
    }
    ctx.fillText(ch, cursorX, drawY);
    cursorX += ctx.measureText(ch).width + letterSpacing;
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function getActiveLayerText(
  layer: TextLayerConfig,
  state: SignState,
  phaseIndex: number
): string {
  let raw = layer.text;
  if (state.animation.mode === 'phases') {
    const allPhases = [layer.text, ...layer.phases].filter((p) => p.trim().length > 0);
    if (allPhases.length > 0) {
      raw = allPhases[phaseIndex % allPhases.length];
    }
  }
  return layer.uppercase ? raw.toUpperCase() : raw;
}

function drawSingleLayer(
  ctx: CanvasRenderingContext2D,
  state: SignState,
  layer: TextLayerConfig,
  options: RenderOptions,
  applyGlow: boolean,
  overrideText?: string,
  overrideBounds?: LayerBounds,
  overrideX?: number
): void {
  if (!layer.enabled) return;

  const phaseIndex = options.phaseIndex ?? 0;
  const rawBase =
    overrideText !== undefined
      ? layer.uppercase
        ? overrideText.toUpperCase()
        : overrideText
      : getActiveLayerText(layer, state, phaseIndex);
  const text = rawBase;
  if (!text) return;

  const bounds = overrideBounds ?? getLayerBounds(state, layer.id);
  const segments = buildTextFontSegments(
    text,
    layer.fontFamily,
    layer.extraFonts,
    layer.multiFontMode ?? 'fallback',
    layer.fontTextRules
  );

  ctx.save();
  const visualBounds = measureSegmentedVisualBounds(
    ctx,
    segments,
    layer.fontWeight,
    layer.italic,
    layer.fontSize,
    layer.letterSpacing
  );

  const rawWidth = visualBounds.advanceWidth;
  let effectiveScaleX = layer.scaleX / 100;

  const isScrolling =
    !isScrollPanelWidth(state.width) &&
    state.animation.mode === 'scroll' &&
    state.animation.playing &&
    (state.animation.scrollTarget === layer.id ||
      (state.animation.scrollTarget === 'both' &&
        (layer.id === 'mainText' || layer.id === 'subText')));

  const targetX = overrideX ?? layer.x;
  const targetAlign = layer.align;

  // Auto-compress horizontally to prevent overflow in destination names
  if ((layer.autoFit || overrideBounds !== undefined) && !isScrolling && rawWidth > 0) {
    let maxAvailableWidth = bounds.width - bounds.paddingX * 2;
    if (targetAlign === 'left') {
      maxAvailableWidth = Math.max(40, bounds.x + bounds.width - bounds.paddingX - targetX);
    } else if (targetAlign === 'right') {
      maxAvailableWidth = Math.max(40, targetX - (bounds.x + bounds.paddingX));
    } else {
      const distLeft = targetX - (bounds.x + bounds.paddingX);
      const distRight = bounds.x + bounds.width - bounds.paddingX - targetX;
      const symmetric = Math.min(distLeft, distRight) * 2;
      maxAvailableWidth = Math.max(bounds.width * 0.45, symmetric);
    }
    if (rawWidth * effectiveScaleX > maxAvailableWidth) {
      effectiveScaleX = Math.max(0.32, maxAvailableWidth / rawWidth);
    }
  }

  const scaledWidth = rawWidth * effectiveScaleX;

  // Resolve text color (auto-contrast for Petrópolis line number if enabled)
  let textColor = layer.color;
  if (
    state.mode === 'petropolis' &&
    layer.id === 'lineNumber' &&
    state.petropolis.autoContrastLine
  ) {
    textColor = getContrastTextColor(state.petropolis.leftBgColor);
  }

  // Handle scrolling clip & X position
  let anchorX = targetX;
  let drawAlign = targetAlign;

  if (isScrolling) {
    const clipX = bounds.x + Math.max(4, bounds.paddingX * 0.4);
    const clipW = bounds.width - Math.max(8, bounds.paddingX * 0.8);
    ctx.beginPath();
    ctx.rect(clipX, bounds.y, clipW, bounds.height);
    ctx.clip();

    const elapsed = options.scrollElapsedSec ?? 0;
    const travelDistance = clipW + scaledWidth + 60;
    const offset = (elapsed * state.animation.scrollSpeed) % travelDistance;
    anchorX = clipX + clipW - offset;
    drawAlign = 'left';
  }

  // Optional layer background box
  if (
    !isScrolling &&
    (layer.boxBgColor !== 'transparent' || layer.boxBorderWidth > 0)
  ) {
    const boxW = scaledWidth + layer.boxPaddingX * 2;
    const boxH = layer.fontSize * 1.05 + layer.boxPaddingY * 2;
    let boxLeft = anchorX - layer.boxPaddingX;
    if (drawAlign === 'center') {
      boxLeft = anchorX - boxW / 2;
    } else if (drawAlign === 'right') {
      boxLeft = anchorX - scaledWidth - layer.boxPaddingX;
    }
    const boxTop = layer.y - boxH / 2;

    drawRoundedRectPath(ctx, boxLeft, boxTop, boxW, boxH, layer.boxRadius);
    if (layer.boxBgColor !== 'transparent') {
      ctx.fillStyle = layer.boxBgColor;
      ctx.fill();
    }
    if (layer.boxBorderWidth > 0) {
      ctx.lineWidth = layer.boxBorderWidth;
      ctx.strokeStyle = layer.boxBorderColor;
      ctx.stroke();
    }
  }

  // Compute unscaled local X offset relative to anchorX
  let localStartX = 0;
  if (drawAlign === 'center') {
    localStartX = -rawWidth / 2;
  } else if (drawAlign === 'right') {
    localStartX = -rawWidth;
  }

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  const effectiveShadowBlur = layer.shadowEnabled
    ? Math.max(1, layer.shadowBlur || 10)
    : applyGlow && state.mode === 'led' && state.led.glowIntensity > 0
      ? state.led.glowIntensity
      : 0;

  if (effectiveShadowBlur > 0) {
    ctx.shadowColor = textColor;
    ctx.shadowBlur = effectiveShadowBlur;
  }

  ctx.translate(anchorX, layer.y);
  ctx.scale(effectiveScaleX, 1);
  ctx.fillStyle = textColor;

  drawSegmentedText(
    ctx,
    segments,
    layer.fontWeight,
    layer.italic,
    layer.fontSize,
    localStartX,
    0,
    layer.letterSpacing,
    layer.strokeWidth,
    layer.strokeColor,
    visualBounds
  );

  ctx.restore();
}

function buildDotMatrixShadePattern(
  ctx: CanvasRenderingContext2D,
  pitch: number,
  gap: number
): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = pitch;
  tile.height = pitch;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const radius = Math.max(0.8, (pitch * (1 - gap)) / 2);
  tctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  tctx.beginPath();
  tctx.rect(0, 0, pitch, pitch);
  tctx.arc(pitch / 2, pitch / 2, radius, 0, Math.PI * 2, true);
  tctx.fill('evenodd');

  return ctx.createPattern(tile, 'repeat');
}

function drawPetropolisDividers(ctx: CanvasRenderingContext2D, state: SignState): void {
  const { width, height, petropolis, layers } = state;
  const hasLine = layers.lineNumber.enabled;
  const splitX = hasLine ? Math.round(width * petropolis.leftWidthRatio) : 0;
  const splitY = Math.round(height * petropolis.topRowRatio);

  if (petropolis.dividerWidth > 0) {
    ctx.fillStyle = petropolis.dividerColor;
    if (hasLine) {
      ctx.fillRect(
        Math.round(splitX - petropolis.dividerWidth / 2),
        0,
        petropolis.dividerWidth,
        height
      );
    }
    if (layers.subText.enabled) {
      ctx.fillRect(
        splitX,
        Math.round(splitY - petropolis.dividerWidth / 2),
        width - splitX,
        petropolis.dividerWidth
      );
    }
  }

  if (petropolis.outerBorderWidth > 0) {
    ctx.strokeStyle = petropolis.outerBorderColor;
    ctx.lineWidth = petropolis.outerBorderWidth;
    const inset = petropolis.outerBorderWidth / 2;
    ctx.strokeRect(
      inset,
      inset,
      width - petropolis.outerBorderWidth,
      height - petropolis.outerBorderWidth
    );
  }
}

function drawPetropolisBackground(ctx: CanvasRenderingContext2D, state: SignState): void {
  const { width, height, petropolis, layers } = state;
  const hasLine = layers.lineNumber.enabled;
  const splitX = hasLine ? Math.round(width * petropolis.leftWidthRatio) : 0;
  const splitY = layers.subText.enabled ? Math.round(height * petropolis.topRowRatio) : height;

  // Left block (Line Number box)
  if (hasLine) {
    ctx.fillStyle = petropolis.leftBgColor;
    ctx.fillRect(0, 0, splitX, height);
  }

  // Right top block (Main Destination)
  ctx.fillStyle = petropolis.rightTopBgColor;
  ctx.fillRect(splitX, 0, width - splitX, splitY);

  // Right bottom block (Via / Itinerary strip)
  if (layers.subText.enabled) {
    ctx.fillStyle = petropolis.rightBottomBgColor;
    ctx.fillRect(splitX, splitY, width - splitX, height - splitY);
  }

  drawPetropolisDividers(ctx, state);
}

function drawCustomBackgroundImage(
  ctx: CanvasRenderingContext2D,
  state: SignState,
  img: HTMLImageElement
): void {
  const { width, height, background } = state;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, background.imageOpacity / 100));

  if (background.imageFit === 'stretch') {
    ctx.drawImage(img, 0, 0, width, height);
  } else {
    const scale =
      background.imageFit === 'cover'
        ? Math.max(width / iw, height / ih)
        : Math.min(width / iw, height / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (width - dw) / 2;
    const dy = (height - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  ctx.restore();
}

function drawRealisticOverlay(ctx: CanvasRenderingContext2D, state: SignState): void {
  const { width, height, mode } = state;

  ctx.save();

  // Subtle internal casing vignette
  const vignette = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.25,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.72
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, mode === 'led' ? 'rgba(0,0,0,0.42)' : 'rgba(15,23,42,0.22)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  // Acrylic / glass diagonal reflection
  const glass = ctx.createLinearGradient(0, 0, width * 0.85, height);
  glass.addColorStop(0, 'rgba(255, 255, 255, 0.11)');
  glass.addColorStop(0.32, 'rgba(255, 255, 255, 0.03)');
  glass.addColorStop(0.34, 'rgba(255, 255, 255, 0.0)');
  glass.addColorStop(0.68, 'rgba(255, 255, 255, 0.015)');
  glass.addColorStop(1, 'rgba(255, 255, 255, 0.06)');
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, width, height);

  // Inner dark housing rim
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.lineWidth = Math.max(4, Math.round(Math.min(width, height) * 0.02));
  ctx.strokeRect(0, 0, width, height);

  ctx.restore();
}

function drawGuidesOverlay(ctx: CanvasRenderingContext2D, state: SignState): void {
  const { width, height, mode, petropolis, led, layers, scrollPanels } = state;

  ctx.save();
  ctx.lineWidth = 1.5;

  // 4% Safe Margin Guide
  const marginX = Math.round(width * 0.04);
  const marginY = Math.round(height * 0.06);
  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
  ctx.strokeRect(marginX, marginY, width - marginX * 2, height - marginY * 2);

  // Center Crosshairs
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)';
  ctx.beginPath();
  ctx.moveTo(width / 2, 0);
  ctx.lineTo(width / 2, height);
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  // Split Area Guides
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.7)';
  const hasLine = layers.lineNumber.enabled;
  let contentStartX = 0;

  if (mode === 'petropolis') {
    const splitX = hasLine ? Math.round(width * petropolis.leftWidthRatio) : 0;
    contentStartX = splitX;
    const splitY = Math.round(height * petropolis.topRowRatio);
    ctx.beginPath();
    if (hasLine) {
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, height);
    }
    if (layers.subText.enabled) {
      ctx.moveTo(splitX, splitY);
      ctx.lineTo(width, splitY);
    }
    ctx.stroke();
  } else if (led.showSplitArea && hasLine) {
    const splitX = Math.round(width * led.splitRatio);
    contentStartX = splitX;
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, height);
    ctx.stroke();
  }

  // scrollPanel Slot Guides when width > 2048
  if (isScrollPanelWidth(width) && scrollPanels.length > 1) {
    const availW = width - contentStartX;
    const slotW = availW / scrollPanels.length;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
    ctx.beginPath();
    for (let i = 1; i < scrollPanels.length; i++) {
      const gx = Math.round(contentStartX + i * slotW);
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawAreaTextLine(
  ctx: CanvasRenderingContext2D,
  area: SignArea,
  text: string,
  fontFamily: string,
  extraFonts: string[] | undefined,
  fontWeight: string,
  fontSize: number,
  color: string,
  centerY: number,
  innerX: number,
  innerW: number,
  state: SignState,
  applyGlow: boolean,
  preMeasured?: TextVisualBounds
): void {
  if (!text) return;

  const segments = buildTextFontSegments(
    text,
    fontFamily,
    extraFonts,
    area.multiFontMode ?? 'fallback',
    area.fontTextRules
  );

  ctx.save();

  const bounds =
    preMeasured ??
    measureSegmentedVisualBounds(
      ctx,
      segments,
      fontWeight,
      area.italic,
      fontSize,
      area.letterSpacing
    );
  const visualW = bounds.inkWidth > 0 ? bounds.inkWidth : bounds.advanceWidth;
  let effectiveScaleX = area.scaleX / 100;

  if (area.autoFit && visualW > 0 && visualW * effectiveScaleX > innerW) {
    effectiveScaleX = Math.max(0.1, innerW / visualW);
  }

  let anchorX = innerX + innerW / 2;
  let localStartX = -(bounds.inkLeft + bounds.inkRight) / 2;
  if (area.align === 'left') {
    anchorX = innerX;
    localStartX = -bounds.inkLeft;
  } else if (area.align === 'right') {
    anchorX = innerX + innerW;
    localStartX = -bounds.inkRight;
  }

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  const effectiveShadowBlur = area.shadowEnabled
    ? Math.max(1, area.shadowBlur || 10)
    : applyGlow && state.mode === 'led' && state.led.glowIntensity > 0
      ? state.led.glowIntensity
      : 0;

  if (effectiveShadowBlur > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = effectiveShadowBlur;
  }

  ctx.translate(anchorX, centerY);
  ctx.scale(effectiveScaleX, 1);
  ctx.fillStyle = color;

  drawSegmentedText(
    ctx,
    segments,
    fontWeight,
    area.italic,
    fontSize,
    localStartX,
    0,
    area.letterSpacing,
    area.strokeWidth,
    area.strokeColor,
    bounds
  );

  ctx.restore();
}

function drawSignArea(
  ctx: CanvasRenderingContext2D,
  state: SignState,
  area: SignArea,
  applyGlow: boolean
): void {
  if (!area.enabled || area.width < 4 || area.height < 4) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.width, area.height);
  ctx.clip();

  if (area.bgColor && area.bgColor !== 'transparent') {
    ctx.fillStyle = area.bgColor;
    ctx.fillRect(area.x, area.y, area.width, area.height);
  }

  if (area.borderWidth > 0) {
    const inset = area.borderWidth / 2;
    ctx.lineWidth = area.borderWidth;
    ctx.strokeStyle = area.borderColor || '#FFB000';
    ctx.strokeRect(
      area.x + inset,
      area.y + inset,
      Math.max(1, area.width - area.borderWidth),
      Math.max(1, area.height - area.borderWidth)
    );
  }

  const padX = Math.max(0, Math.min(Math.floor(area.width / 2) - 4, area.paddingX));
  const padY = Math.max(0, Math.min(Math.floor(area.height / 2) - 4, area.paddingY));
  const innerX = area.x + padX;
  const innerY = area.y + padY;
  const innerW = Math.max(8, area.width - padX * 2);
  const innerH = Math.max(8, area.height - padY * 2);

  const rawMain = area.uppercase ? area.mainText.toUpperCase() : area.mainText;
  const rawSub = area.uppercase ? area.subText.toUpperCase() : area.subText;
  const showTwoLines = area.lines === 2 && rawSub.trim().length > 0;
  const multiMode = area.multiFontMode ?? 'fallback';

  if (!showTwoLines) {
    let effFontSize = area.fontSize;
    const mainSegs = buildTextFontSegments(
      rawMain,
      area.fontFamily,
      area.extraFonts,
      multiMode,
      area.fontTextRules
    );
    ctx.save();
    let mainBounds = measureSegmentedVisualBounds(
      ctx,
      mainSegs,
      area.fontWeight,
      area.italic,
      effFontSize,
      area.letterSpacing
    );

    if (area.autoFit && mainBounds.inkHeight > innerH && effFontSize > 8) {
      const vScale = Math.max(0.2, innerH / mainBounds.inkHeight);
      effFontSize = Math.max(8, Math.floor(effFontSize * vScale));
      mainBounds = measureSegmentedVisualBounds(
        ctx,
        mainSegs,
        area.fontWeight,
        area.italic,
        effFontSize,
        area.letterSpacing
      );
    }
    ctx.restore();

    let centerY = innerY + innerH / 2;
    if (area.verticalAlign === 'top') {
      centerY = innerY + mainBounds.inkHeight / 2;
    } else if (area.verticalAlign === 'bottom') {
      centerY = innerY + innerH - mainBounds.inkHeight / 2;
    }

    drawAreaTextLine(
      ctx,
      area,
      rawMain,
      area.fontFamily,
      area.extraFonts,
      area.fontWeight,
      effFontSize,
      area.color,
      centerY,
      innerX,
      innerW,
      state,
      applyGlow,
      mainBounds
    );
  } else {
    let effMainSize = area.fontSize;
    let effSubSize = area.subFontSize;
    let gap = Math.max(4, Math.round(innerH * 0.08));
    const mainSegs = buildTextFontSegments(
      rawMain,
      area.fontFamily,
      area.extraFonts,
      multiMode,
      area.fontTextRules
    );
    const subSegs = buildTextFontSegments(
      rawSub,
      area.subFontFamily,
      area.extraFonts,
      multiMode,
      area.fontTextRules
    );

    ctx.save();
    let mainBounds = measureSegmentedVisualBounds(
      ctx,
      mainSegs,
      area.fontWeight,
      area.italic,
      effMainSize,
      area.letterSpacing
    );
    let subBounds = measureSegmentedVisualBounds(
      ctx,
      subSegs,
      area.subFontWeight,
      area.italic,
      effSubSize,
      area.letterSpacing
    );

    const neededH = mainBounds.inkHeight + gap + subBounds.inkHeight;
    if (area.autoFit && neededH > innerH) {
      const vScale = Math.max(0.2, innerH / neededH);
      effMainSize = Math.max(8, Math.floor(effMainSize * vScale));
      effSubSize = Math.max(8, Math.floor(effSubSize * vScale));
      gap = Math.max(2, Math.floor(gap * vScale));
      mainBounds = measureSegmentedVisualBounds(
        ctx,
        mainSegs,
        area.fontWeight,
        area.italic,
        effMainSize,
        area.letterSpacing
      );
      subBounds = measureSegmentedVisualBounds(
        ctx,
        subSegs,
        area.subFontWeight,
        area.italic,
        effSubSize,
        area.letterSpacing
      );
    }
    ctx.restore();

    const blockH = mainBounds.inkHeight + gap + subBounds.inkHeight;

    let topEdge = innerY + (innerH - blockH) / 2;
    if (area.verticalAlign === 'top') {
      topEdge = innerY;
    } else if (area.verticalAlign === 'bottom') {
      topEdge = innerY + innerH - blockH;
    }

    const mainCenterY = topEdge + mainBounds.inkHeight / 2;
    const subCenterY = topEdge + mainBounds.inkHeight + gap + subBounds.inkHeight / 2;

    drawAreaTextLine(
      ctx,
      area,
      rawMain,
      area.fontFamily,
      area.extraFonts,
      area.fontWeight,
      effMainSize,
      area.color,
      mainCenterY,
      innerX,
      innerW,
      state,
      applyGlow,
      mainBounds
    );
    drawAreaTextLine(
      ctx,
      area,
      rawSub,
      area.subFontFamily,
      area.extraFonts,
      area.subFontWeight,
      effSubSize,
      area.subColor,
      subCenterY,
      innerX,
      innerW,
      state,
      applyGlow,
      subBounds
    );
  }

  ctx.restore();
}

function drawAllTextLayers(
  targetCtx: CanvasRenderingContext2D,
  state: SignState,
  options: RenderOptions,
  applyGlow: boolean
): void {
  const { width, mode, petropolis, led, layers, scrollPanels } = state;

  if (isScrollPanelWidth(width) && scrollPanels.length > 0) {
    // Line number & Aux render normally
    drawSingleLayer(targetCtx, state, layers.lineNumber, options, applyGlow);
    drawSingleLayer(targetCtx, state, layers.auxText, options, applyGlow);

    const hasLine = layers.lineNumber.enabled;
    const startX =
      mode === 'petropolis' && hasLine
        ? Math.round(width * petropolis.leftWidthRatio)
        : mode === 'led' && led.showSplitArea && hasLine
          ? Math.round(width * led.splitRatio)
          : 0;

    const availW = width - startX;
    const count = scrollPanels.length;
    const slotW = availW / count;
    const slotPad = Math.max(24, Math.round(slotW * 0.05));

    for (let i = 0; i < count; i++) {
      const panel = scrollPanels[i];
      const slotX = startX + i * slotW;
      const slotCenterX = Math.round(slotX + slotW / 2);

      const mainTargetX =
        layers.mainText.align === 'left'
          ? Math.round(slotX + slotPad)
          : layers.mainText.align === 'right'
            ? Math.round(slotX + slotW - slotPad)
            : slotCenterX;

      const mainBounds: LayerBounds = {
        x: slotX,
        y: 0,
        width: slotW,
        height: layers.subText.enabled && mode === 'petropolis'
          ? Math.round(state.height * petropolis.topRowRatio)
          : state.height,
        paddingX: slotPad,
      };
      drawSingleLayer(
        targetCtx,
        state,
        layers.mainText,
        options,
        applyGlow,
        panel.mainText,
        mainBounds,
        mainTargetX
      );

      if (layers.subText.enabled) {
        const subTargetX =
          layers.subText.align === 'left'
            ? Math.round(slotX + slotPad)
            : layers.subText.align === 'right'
              ? Math.round(slotX + slotW - slotPad)
              : slotCenterX;

        const subBounds: LayerBounds = {
          x: slotX,
          y: mode === 'petropolis' ? Math.round(state.height * petropolis.topRowRatio) : 0,
          width: slotW,
          height:
            mode === 'petropolis'
              ? state.height - Math.round(state.height * petropolis.topRowRatio)
              : state.height,
          paddingX: slotPad,
        };
        drawSingleLayer(
          targetCtx,
          state,
          layers.subText,
          options,
          applyGlow,
          panel.subText,
          subBounds,
          subTargetX
        );
      }
    }
  } else {
    for (const id of LAYER_ORDER) {
      drawSingleLayer(targetCtx, state, state.layers[id], options, applyGlow);
    }
  }

  for (const area of state.areas ?? []) {
    drawSignArea(targetCtx, state, area, applyGlow);
  }
}

function drawAreasOverlay(
  ctx: CanvasRenderingContext2D,
  state: SignState,
  options: RenderOptions
): void {
  const areas = state.areas ?? [];
  const selectedId = options.selectedAreaId ?? null;
  const draft = options.draftSelectionRect ?? null;
  if (areas.length === 0 && !draft) return;

  const handleSize = getAreaHandleSize(state);
  const labelFontSize = Math.max(11, Math.min(18, Math.round(state.height * 0.032)));

  ctx.save();

  for (const area of areas) {
    if (!area.enabled) continue;
    const isSelected = area.id === selectedId;

    ctx.save();
    ctx.lineWidth = isSelected ? 2.5 : 1.5;
    ctx.setLineDash(isSelected ? [8, 4] : [5, 5]);
    ctx.strokeStyle = isSelected ? '#F59E0B' : 'rgba(56, 189, 248, 0.72)';
    ctx.strokeRect(area.x, area.y, area.width, area.height);

    if (isSelected) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.06)';
      ctx.fillRect(area.x, area.y, area.width, area.height);
    }

    // Area name pill
    ctx.setLineDash([]);
    ctx.font = `600 ${labelFontSize}px sans-serif`;
    const tagText = `${area.name} (${area.width}×${area.height})`;
    const tagMetrics = ctx.measureText(tagText);
    const tagW = tagMetrics.width + 12;
    const tagH = labelFontSize + 8;
    const tagX = Math.max(2, Math.min(state.width - tagW - 2, area.x));
    const tagY = area.y >= tagH + 4 ? area.y - tagH - 2 : area.y + 4;

    ctx.fillStyle = isSelected ? '#F59E0B' : 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(tagX, tagY, tagW, tagH);
    ctx.fillStyle = isSelected ? '#0B0F17' : '#38BDF8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, tagX + 6, tagY + tagH / 2 + 0.5);

    if (isSelected) {
      const half = handleSize / 2;
      const corners = [
        [area.x, area.y],
        [area.x + area.width, area.y],
        [area.x, area.y + area.height],
        [area.x + area.width, area.y + area.height],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2;
        ctx.fillRect(cx - half, cy - half, handleSize, handleSize);
        ctx.strokeRect(cx - half, cy - half, handleSize, handleSize);
      }
    }

    ctx.restore();
  }

  if (draft && draft.width > 1 && draft.height > 1) {
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.fillRect(draft.x, draft.y, draft.width, draft.height);
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = '#38BDF8';
    ctx.strokeRect(draft.x, draft.y, draft.width, draft.height);

    ctx.setLineDash([]);
    ctx.font = `700 ${labelFontSize}px monospace`;
    const dimLabel = `${Math.round(draft.width)} × ${Math.round(draft.height)} px`;
    const w = ctx.measureText(dimLabel).width + 12;
    const h = labelFontSize + 8;
    const lx = Math.max(4, Math.min(state.width - w - 4, draft.x));
    const ly = draft.y >= h + 6 ? draft.y - h - 4 : draft.y + 6;
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(lx, ly, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(dimLabel, lx + 6, ly + h / 2 + 0.5);
    ctx.restore();
  }

  ctx.restore();
}

export function renderSignToCanvas(
  canvas: HTMLCanvasElement,
  state: SignState,
  options: RenderOptions = {}
): void {
  const { width, height, mode, led, exportBackground } = state;
  const forExport = options.forExport ?? false;
  const isRealistic = !forExport && state.previewMode === 'realistic';

  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);

  // 1. Background Base
  const bgType = state.background.type;

  if (bgType === 'color') {
    ctx.fillStyle = state.background.color || '#0F172A';
    ctx.fillRect(0, 0, width, height);
    if (mode === 'petropolis' && state.background.keepPetropolisDividers) {
      drawPetropolisDividers(ctx, state);
    }
  } else if (bgType === 'image') {
    ctx.fillStyle = state.background.color || '#000000';
    ctx.fillRect(0, 0, width, height);
    if (options.bgImage && options.bgImage.complete) {
      drawCustomBackgroundImage(ctx, state, options.bgImage);
    }
    if (state.background.overlayDarkness > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${state.background.overlayDarkness / 100})`;
      ctx.fillRect(0, 0, width, height);
    }
    if (mode === 'petropolis' && state.background.keepPetropolisDividers) {
      drawPetropolisDividers(ctx, state);
    }
  } else if (bgType === 'transparent') {
    if (isRealistic) {
      ctx.fillStyle = '#05070B';
      ctx.fillRect(0, 0, width, height);
    }
    if (mode === 'petropolis' && state.background.keepPetropolisDividers) {
      drawPetropolisDividers(ctx, state);
    }
  } else if (mode === 'petropolis') {
    drawPetropolisBackground(ctx, state);
  } else {
    if (exportBackground === 'black' || isRealistic) {
      ctx.fillStyle = led.bgColor || '#000000';
      ctx.fillRect(0, 0, width, height);
    }
  }

  if (mode === 'led') {
    // Optional LED divider line between line number and destination
    if (led.showSplitArea && led.showDividerLine) {
      const splitX = Math.round(width * led.splitRatio);
      ctx.fillStyle = led.dividerColor;
      ctx.fillRect(splitX - 1, Math.round(height * 0.1), 2, Math.round(height * 0.8));
    }
  }

  // 2. Render Text Layers (never cut or mask fonts on export)
  if (!forExport && mode === 'led' && led.dotMatrix) {
    const textCanvas = document.createElement('canvas');
    textCanvas.width = width;
    textCanvas.height = height;
    const tctx = textCanvas.getContext('2d');

    if (tctx) {
      drawAllTextLayers(tctx, state, options, true);

      // Subtle non-destructive LED cell shading inside lit pixels only (preview only)
      const shadePattern = buildDotMatrixShadePattern(tctx, led.dotPitch, led.dotGap);
      if (shadePattern) {
        tctx.save();
        tctx.globalCompositeOperation = 'source-atop';
        tctx.fillStyle = shadePattern;
        tctx.fillRect(0, 0, width, height);
        tctx.restore();
      }

      ctx.drawImage(textCanvas, 0, 0);
    }
  } else {
    drawAllTextLayers(ctx, state, options, true);
  }

  // 3. Realistic Glass & Housing Overlay (preview only)
  if (isRealistic) {
    drawRealisticOverlay(ctx, state);
  }

  // 4. Alignment Guides & Interactive Area Selection Overlays (preview only)
  if (!forExport && state.showGuides) {
    drawGuidesOverlay(ctx, state);
  }
  if (!forExport) {
    drawAreasOverlay(ctx, state, options);
  }
}

export function normalizeFilenamePart(input: string, fallback: string, maxLen = 40): string {
  const ascii = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen)
    .replace(/^_+|_+$/g, '');
  return ascii || fallback;
}

export function buildDefaultSignFilename(state: SignState): string {
  const lineSlug = state.layers.lineNumber.enabled
    ? normalizeFilenamePart(state.layers.lineNumber.text || '', 'linha', 16)
    : 'letreiro';
  const destSlug = normalizeFilenamePart(
    state.layers.mainText.text || '',
    'proton_bus',
    28
  );
  return `${lineSlug}_${destSlug}_${state.width}x${state.height}`;
}

export function sanitizeOutputFilename(
  rawName: string,
  extension: string,
  fallback = 'letreiro'
): string {
  const stripped = rawName.trim().replace(new RegExp(`\\.${extension}$`, 'i'), '');
  const clean = normalizeFilenamePart(stripped, fallback, 64);
  return `${clean}.${extension}`;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob || blob.size === 0) {
        reject(new Error('Falha ao gerar imagem PNG.'));
        return;
      }
      resolve(blob.type === 'image/png' ? blob : new Blob([blob], { type: 'image/png' }));
    }, 'image/png');
  });
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.setAttribute('download', fileName);
  link.type = blob.type || 'application/octet-stream';
  link.style.display = 'none';

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Keep object URL alive long enough for Save-As dialogs and large canvases
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function exportSignToPng(
  state: SignState,
  phaseIndex = 0,
  bgImage?: HTMLImageElement | null,
  customFileName?: string
): Promise<{
  format: 'png';
  outputFilename: string;
  width: number;
  height: number;
  fileSizeBytes: number;
  metadata: Record<string, unknown>;
} | null> {
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = Math.max(1, Math.round(state.width));
  exportCanvas.height = Math.max(1, Math.round(state.height));

  renderSignToCanvas(exportCanvas, state, {
    forExport: true,
    phaseIndex,
    scrollElapsedSec: 0,
    bgImage,
  });

  const fileName = sanitizeOutputFilename(
    customFileName && customFileName.trim() ? customFileName : buildDefaultSignFilename(state),
    'png',
    'letreiro_proton_bus'
  );

  return canvasToPngBlob(exportCanvas)
    .then((pngBlob) => {
      triggerBlobDownload(pngBlob, fileName);
      return {
        format: 'png' as const,
        outputFilename: fileName,
        width: exportCanvas.width,
        height: exportCanvas.height,
        fileSizeBytes: pngBlob.size,
        metadata: {
          mode: state.mode,
          presetId: state.presetId ?? null,
          transparentBg: state.exportBackground === 'transparent',
          phaseIndex,
        },
      };
    })
    .catch(() => null);
}

