import JSZip from 'jszip';
import { BatchSignItem, ExportArtifactSummary } from '../types/sign';
import {
  buildDefaultSignFilename,
  canvasToPngBlob,
  renderSignToCanvas,
  resolveEffectiveFontWeight,
  sanitizeOutputFilename,
  triggerBlobDownload,
} from './canvasRenderer';
import { ensureCanvasFontLoaded } from './fontLoader';

function loadImageElement(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function deduplicateFilename(fileName: string, used: Set<string>): string {
  if (!used.has(fileName)) {
    used.add(fileName);
    return fileName;
  }

  const base = fileName.replace(/\.png$/i, '');
  let counter = 2;
  while (used.has(`${base}_${counter}.png`)) {
    counter++;
  }
  const unique = `${base}_${counter}.png`;
  used.add(unique);
  return unique;
}

export async function exportBatchToZip(
  items: BatchSignItem[],
  zipName: string
): Promise<ExportArtifactSummary | null> {
  if (items.length === 0) return null;

  const zip = new JSZip();
  const usedNames = new Set<string>();
  const imageCache = new Map<string, HTMLImageElement | null>();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const { state } = item;

    // Ensure every enabled layer's and area's font (including extraFonts) is ready for Canvas 2D
    const fontLoads: Promise<void>[] = [];
    for (const l of Object.values(state.layers)) {
      if (!l.enabled) continue;
      fontLoads.push(
        ensureCanvasFontLoaded(
          l.fontFamily,
          resolveEffectiveFontWeight(l.fontFamily, l.fontWeight),
          l.italic,
          l.fontSize
        )
      );
      for (const extra of l.extraFonts ?? []) {
        fontLoads.push(
          ensureCanvasFontLoaded(
            extra,
            resolveEffectiveFontWeight(extra, l.fontWeight),
            l.italic,
            l.fontSize
          )
        );
      }
    }

    for (const area of state.areas ?? []) {
      if (!area.enabled) continue;
      fontLoads.push(
        ensureCanvasFontLoaded(
          area.fontFamily,
          resolveEffectiveFontWeight(area.fontFamily, area.fontWeight),
          area.italic,
          area.fontSize
        )
      );
      for (const extra of area.extraFonts ?? []) {
        fontLoads.push(
          ensureCanvasFontLoaded(
            extra,
            resolveEffectiveFontWeight(extra, area.fontWeight),
            area.italic,
            area.fontSize
          )
        );
      }
      if (area.lines === 2) {
        fontLoads.push(
          ensureCanvasFontLoaded(
            area.subFontFamily,
            resolveEffectiveFontWeight(area.subFontFamily, area.subFontWeight),
            area.italic,
            area.subFontSize
          )
        );
      }
    }
    await Promise.all([document.fonts.ready, ...fontLoads]);

    let bgImg: HTMLImageElement | null = null;
    if (state.background.type === 'image' && state.background.imageUrl) {
      if (imageCache.has(state.background.imageUrl)) {
        bgImg = imageCache.get(state.background.imageUrl) ?? null;
      } else {
        bgImg = await loadImageElement(state.background.imageUrl);
        imageCache.set(state.background.imageUrl, bgImg);
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(state.width));
    canvas.height = Math.max(1, Math.round(state.height));

    renderSignToCanvas(canvas, state, {
      forExport: true,
      phaseIndex: 0,
      scrollElapsedSec: 0,
      bgImage: bgImg,
    });

    const pngBlob = await canvasToPngBlob(canvas);
    const rawItemName =
      item.fileName && item.fileName.trim()
        ? item.fileName
        : buildDefaultSignFilename(state);
    const safePngName = sanitizeOutputFilename(rawItemName, 'png', `letreiro_${i + 1}`);
    const uniquePngName = deduplicateFilename(safePngName, usedNames);

    zip.file(uniquePngName, pngBlob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const finalZipName = sanitizeOutputFilename(
    zipName && zipName.trim() ? zipName : 'letreiros_proton_bus',
    'zip',
    'letreiros_proton_bus'
  );

  triggerBlobDownload(zipBlob, finalZipName);

  return {
    format: 'zip',
    outputFilename: finalZipName,
    width: Math.max(1, Math.round(items[0].state.width)),
    height: Math.max(1, Math.round(items[0].state.height)),
    fileSizeBytes: zipBlob.size,
    signIds: items.map((it) => it.id),
    metadata: {
      itemCount: items.length,
      filenames: Array.from(usedNames),
    },
  };
}
