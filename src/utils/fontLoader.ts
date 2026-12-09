import { DbFontRecord, FontOption } from '../types/sign';

const SUPPORTED_EXTENSIONS = ['.ttf', '.otf', '.woff', '.woff2'];
const MAX_STORED_FONT_BYTES = 1_500_000;

export function isSupportedFontFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function getFontFileFormat(fileName: string): string {
  const match = fileName.toLowerCase().match(/\.(ttf|otf|woff2?)$/);
  return match ? match[1] : 'ttf';
}

export function getFontBaseName(fileName: string): string {
  const withoutExt = fileName.replace(/\.(ttf|otf|woff2?)$/i, '');
  const cleaned = withoutExt.replace(/[^a-zA-Z0-9\u00C0-\u017F _-]/g, '').trim();
  return cleaned || `CustomFont_${Date.now()}`;
}

export function normalizeFontKey(raw: string): string {
  return raw
    .replace(/\.(ttf|otf|woff2?)$/i, '')
    .replace(/__[a-z0-9]+$/i, '')
    .replace(/\([^)]*\)/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export function findDuplicateFont(
  fileName: string,
  existingFonts: FontOption[]
): FontOption | undefined {
  const incomingFileLower = fileName.trim().toLowerCase();
  const incomingKey = normalizeFontKey(getFontBaseName(fileName));

  return existingFonts.find((existing) => {
    if (existing.fileName && existing.fileName.trim().toLowerCase() === incomingFileLower) {
      return true;
    }
    const familyKey = normalizeFontKey(existing.family);
    const nameKey = normalizeFontKey(existing.name);
    return (
      incomingKey.length > 0 &&
      (incomingKey === familyKey || incomingKey === nameKey)
    );
  });
}

export function fileToFontDataUrl(file: File): Promise<string | null> {
  if (file.size > MAX_STORED_FONT_BYTES) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function isSafeFontStorageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^data:(font\/|application\/font|application\/octet-stream|application\/x-font)/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function loadCustomFontFile(
  file: File,
  existingId?: string
): Promise<FontOption> {
  if (!isSupportedFontFile(file.name)) {
    throw new Error('Formato inválido. Use arquivos .ttf, .otf, .woff ou .woff2.');
  }

  const baseName = getFontBaseName(file.name);
  const uniqueFamily = `${baseName}__${Math.random().toString(36).slice(2, 6)}`;
  const [buffer, storageUrl] = await Promise.all([
    file.arrayBuffer(),
    fileToFontDataUrl(file),
  ]);

  let fontFace: FontFace;
  try {
    fontFace = new FontFace(uniqueFamily, buffer, {
      weight: '100 900',
      style: 'normal',
    });
  } catch {
    fontFace = new FontFace(uniqueFamily, buffer);
  }

  const loadedFace = await fontFace.load();
  document.fonts.add(loadedFace);
  try {
    await document.fonts.load(`400 24px "${uniqueFamily}"`);
  } catch {
    // Ignore if already available in document.fonts
  }

  return {
    id: existingId ?? `custom-${uniqueFamily}`,
    name: `${baseName} (Enviada)`,
    family: uniqueFamily,
    category: 'custom',
    isCustom: true,
    fileName: file.name,
    sourceType: 'upload',
    fileFormat: getFontFileFormat(file.name),
    storageUrl,
    isActive: true,
  };
}

export async function loadCustomFontFromRecord(
  record: DbFontRecord
): Promise<FontOption | null> {
  if (!record || record.is_active === false) return null;

  const isCustomUpload =
    record.source_type === 'upload' || record.category === 'custom';
  const category =
    record.category === 'led' ||
    record.category === 'condensed' ||
    record.category === 'bold' ||
    record.category === 'custom'
      ? record.category
      : isCustomUpload
        ? 'custom'
        : 'led';

  if (
    isCustomUpload &&
    record.storage_url &&
    isSafeFontStorageUrl(record.storage_url) &&
    typeof document !== 'undefined' &&
    document.fonts
  ) {
    const alreadyLoaded = Array.from(document.fonts).some(
      (face) =>
        face.family === record.font_family ||
        face.family === `"${record.font_family}"`
    );
    if (!alreadyLoaded) {
      try {
        let face: FontFace;
        try {
          face = new FontFace(record.font_family, `url("${record.storage_url}")`, {
            weight: '100 900',
            style: 'normal',
          });
        } catch {
          face = new FontFace(record.font_family, `url("${record.storage_url}")`);
        }
        const loaded = await face.load();
        document.fonts.add(loaded);
        await document.fonts.load(`400 24px "${record.font_family}"`).catch(() => {});
      } catch {
        // Keep metadata even if stored font URL cannot load offline
      }
    }
  }

  return {
    id: record.id,
    name: record.name,
    family: record.font_family,
    category,
    isCustom: isCustomUpload,
    sourceType: record.source_type,
    fileFormat: record.file_format,
    storageUrl: record.storage_url,
    isActive: record.is_active,
  };
}

export async function ensureCanvasFontLoaded(
  fontFamily: string,
  fontWeight: string,
  italic: boolean,
  fontSize = 48
): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const spec = `${italic ? 'italic ' : ''}${fontWeight} ${Math.max(12, Math.round(fontSize))}px "${fontFamily}"`;
  try {
    await document.fonts.load(spec);
  } catch {
    // Ignore load failures for fallback system fonts
  }
}

export function removeCustomFont(family: string): void {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    for (const face of document.fonts) {
      if (face.family === family || face.family === `"${family}"`) {
        document.fonts.delete(face);
      }
    }
  } catch {
    // Ignore delete failures
  }
}
