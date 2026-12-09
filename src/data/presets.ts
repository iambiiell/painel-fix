import {
  DbPresetRecord,
  ExportBackground,
  FontOption,
  LedConfig,
  PetropolisCompanyPreset,
  PetropolisConfig,
  ResolutionPresetId,
  SelectionRect,
  SignArea,
  SignPreset,
  SignState,
  TextLayerConfig,
  TextLayerId,
} from '../types/sign';

export const RESOLUTION_PRESETS: {
  id: ResolutionPresetId;
  label: string;
  hint: string;
  width: number;
  height: number;
}[] = [
  { id: '1024x512', label: '1024 × 512', hint: 'Padrão Alta Resolução', width: 1024, height: 512 },
  { id: '1024x256', label: '1024 × 256', hint: 'Frontal Largo', width: 1024, height: 256 },
  { id: '512x256', label: '512 × 256', hint: 'Padrão Clássico', width: 512, height: 256 },
  { id: '512x128', label: '512 × 128', hint: 'Lateral / Auxiliar', width: 512, height: 128 },
  { id: 'custom', label: 'Customizado', hint: 'Largura e altura livres', width: 1024, height: 512 },
];

export const BUILTIN_FONTS: FontOption[] = [
  { id: 'mobitec-6x6', name: 'Mobitec 6x6 (LED Compacta)', family: 'Silkscreen', category: 'led' },
  { id: 'mobitec-7x6', name: 'Mobitec 7x6 (LED Matricial)', family: 'VT323', category: 'led' },
  { id: 'dotgothic', name: 'DotGothic16 (LED 16px)', family: 'DotGothic16', category: 'led' },
  { id: 'anton', name: 'Anton (Condensada Pesada)', family: 'Anton', category: 'condensed' },
  { id: 'bebas', name: 'Bebas Neue (Letreiro Alto)', family: 'Bebas Neue', category: 'condensed' },
  { id: 'oswald', name: 'Oswald (Condensada Clássica)', family: 'Oswald', category: 'condensed' },
  { id: 'barlow', name: 'Barlow Condensed (Moderna)', family: 'Barlow Condensed', category: 'condensed' },
  { id: 'archivo', name: 'Archivo Black (Negrito Largo)', family: 'Archivo Black', category: 'bold' },
  { id: 'impact', name: 'Impact (Sistema)', family: 'Impact', category: 'bold' },
  { id: 'arial-black', name: 'Arial Black (Sistema)', family: 'Arial Black', category: 'bold' },
];

export const LED_COLOR_SWATCHES = [
  { name: 'Âmbar LED', hex: '#FFB000' },
  { name: 'Branco Frio', hex: '#FFFFFF' },
  { name: 'Verde Limão', hex: '#00FF66' },
  { name: 'Vermelho Rubi', hex: '#FF2A2A' },
  { name: 'Azul Elétrico', hex: '#00A2FF' },
  { name: 'Laranja Mobitec', hex: '#FF7A00' },
];

export function createInitialState(): SignState {
  const width = 1024;
  const height = 512;

  return {
    schemaVersion: 2,
    resolutionPreset: '1024x512',
    width,
    height,
    mode: 'led',
    itineraryLines: 2,
    previewMode: 'realistic',
    exportBackground: 'black',
    background: {
      type: 'preset',
      color: '#0F172A',
      imageUrl: null,
      imageName: null,
      imageFit: 'cover',
      imageOpacity: 100,
      overlayDarkness: 0,
      keepPetropolisDividers: true,
    },
    showGuides: false,
    led: {
      bgColor: '#000000',
      dotMatrix: false,
      dotPitch: 6,
      dotGap: 0.28,
      glowIntensity: 0,
      showSplitArea: true,
      splitRatio: 0.26,
      showDividerLine: false,
      dividerColor: '#262626',
    },
    petropolis: {
      leftWidthRatio: 0.28,
      topRowRatio: 0.62,
      leftBgColor: '#0047AB',
      rightTopBgColor: '#FFFFFF',
      rightBottomBgColor: '#E2E8F0',
      dividerColor: '#0F172A',
      dividerWidth: 4,
      outerBorderColor: '#0F172A',
      outerBorderWidth: 6,
      autoContrastLine: true,
    },
    layers: {
      lineNumber: {
        id: 'lineNumber',
        label: 'Número da Linha',
        enabled: true,
        text: '404',
        phases: ['404'],
        fontFamily: 'Silkscreen',
        fontWeight: '400',
        italic: false,
        uppercase: true,
        fontSize: 150,
        letterSpacing: 0,
        scaleX: 90,
        autoFit: true,
        x: Math.round(width * 0.13),
        y: Math.round(height * 0.5),
        align: 'center',
        color: '#FFB000',
        boxBgColor: 'transparent',
        boxBorderColor: '#FFB000',
        boxBorderWidth: 0,
        boxPaddingX: 16,
        boxPaddingY: 12,
        boxRadius: 0,
        strokeColor: '#000000',
        strokeWidth: 0,
        shadowEnabled: false,
        shadowBlur: 10,
      },
      mainText: {
        id: 'mainText',
        label: 'Texto Principal (Linha 1)',
        enabled: true,
        text: 'RODOVIÁRIA BINGEN',
        phases: ['TERMINAL CENTRO', 'DUQUES / QUITANDINHA'],
        fontFamily: 'DotGothic16',
        fontWeight: '400',
        italic: false,
        uppercase: true,
        fontSize: 112,
        letterSpacing: 2,
        scaleX: 88,
        autoFit: true,
        x: Math.round(width * 0.63),
        y: Math.round(height * 0.34),
        align: 'center',
        color: '#FFB000',
        boxBgColor: 'transparent',
        boxBorderColor: '#FFB000',
        boxBorderWidth: 0,
        boxPaddingX: 14,
        boxPaddingY: 8,
        boxRadius: 0,
        strokeColor: '#000000',
        strokeWidth: 0,
        shadowEnabled: false,
        shadowBlur: 10,
      },
      subText: {
        id: 'subText',
        label: 'Texto Secundário (Linha 2 / Via)',
        enabled: true,
        text: 'VIA ALTO DA SERRA / CENTRO',
        phases: ['SERVIÇO COMUM', 'AR CONDICIONADO'],
        fontFamily: 'VT323',
        fontWeight: '400',
        italic: false,
        uppercase: true,
        fontSize: 78,
        letterSpacing: 3,
        scaleX: 95,
        autoFit: true,
        x: Math.round(width * 0.63),
        y: Math.round(height * 0.72),
        align: 'center',
        color: '#FFB000',
        boxBgColor: 'transparent',
        boxBorderColor: '#FFB000',
        boxBorderWidth: 0,
        boxPaddingX: 12,
        boxPaddingY: 6,
        boxRadius: 0,
        strokeColor: '#000000',
        strokeWidth: 0,
        shadowEnabled: false,
        shadowBlur: 10,
      },
      auxText: {
        id: 'auxText',
        label: 'Letreiro Auxiliar / Vista',
        enabled: false,
        text: 'TARIFA R$ 5,30',
        phases: ['TARIFA R$ 5,30'],
        fontFamily: 'Barlow Condensed',
        fontWeight: '800',
        italic: false,
        uppercase: true,
        fontSize: 44,
        letterSpacing: 2,
        scaleX: 100,
        autoFit: true,
        x: Math.round(width * 0.13),
        y: Math.round(height * 0.84),
        align: 'center',
        color: '#0F172A',
        boxBgColor: '#FFB000',
        boxBorderColor: '#FFFFFF',
        boxBorderWidth: 0,
        boxPaddingX: 16,
        boxPaddingY: 6,
        boxRadius: 4,
        strokeColor: '#000000',
        strokeWidth: 0,
        shadowEnabled: false,
        shadowBlur: 10,
      },
    },
    scrollPanels: [
      {
        id: 'panel-1',
        mainText: 'RODOVIÁRIA BINGEN',
        subText: 'VIA ALTO DA SERRA / CENTRO',
      },
      {
        id: 'panel-2',
        mainText: 'TERMINAL CENTRO',
        subText: 'VIA DUARTE DA SILVEIRA',
      },
    ],
    areas: [],
    animation: {
      mode: 'static',
      playing: false,
      phaseIntervalMs: 2500,
      scrollSpeed: 130,
      scrollTarget: 'mainText',
    },
  };
}

export function computeAreaAutoFontSizes(
  boxWidth: number,
  boxHeight: number,
  lines: 1 | 2
): { fontSize: number; subFontSize: number; paddingX: number; paddingY: number } {
  const paddingX = Math.max(4, Math.min(14, Math.round(boxWidth * 0.015)));
  const paddingY = Math.max(2, Math.min(10, Math.round(boxHeight * 0.03)));
  const innerH = Math.max(16, boxHeight - paddingY * 2);

  if (lines === 1) {
    return {
      fontSize: Math.max(12, Math.round(innerH * 0.72)),
      subFontSize: Math.max(10, Math.round(innerH * 0.34)),
      paddingX,
      paddingY,
    };
  }

  return {
    fontSize: Math.max(12, Math.round(innerH * 0.44)),
    subFontSize: Math.max(10, Math.round(innerH * 0.3)),
    paddingX,
    paddingY,
  };
}

export function createAreaFromRect(
  rect: SelectionRect,
  state: SignState,
  index: number
): SignArea {
  const mainLayer = state.layers.mainText;
  const subLayer = state.layers.subText;
  const lines: 1 | 2 = rect.height >= 90 && state.itineraryLines === 2 ? 2 : 1;
  const fitted = computeAreaAutoFontSizes(rect.width, rect.height, lines);

  return {
    id: `area-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Área ${index}`,
    enabled: true,
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.max(24, Math.round(rect.width)),
    height: Math.max(20, Math.round(rect.height)),
    bgColor: 'transparent',
    borderColor: mainLayer.color || '#FFB000',
    borderWidth: 0,
    paddingX: fitted.paddingX,
    paddingY: fitted.paddingY,
    lines,
    mainText: `LETREIRO ${index}`,
    subText: 'VIA PRINCIPAL',
    uppercase: mainLayer.uppercase,
    fontFamily: mainLayer.fontFamily,
    fontWeight: mainLayer.fontWeight,
    italic: mainLayer.italic,
    fontSize: fitted.fontSize,
    subFontFamily: subLayer.fontFamily,
    subFontWeight: subLayer.fontWeight,
    subFontSize: fitted.subFontSize,
    letterSpacing: mainLayer.letterSpacing,
    scaleX: mainLayer.scaleX,
    autoFit: true,
    align: 'center',
    verticalAlign: 'middle',
    color: mainLayer.color,
    subColor: subLayer.color,
    strokeColor: mainLayer.strokeColor,
    strokeWidth: mainLayer.strokeWidth,
    shadowEnabled: mainLayer.shadowEnabled,
    shadowBlur: mainLayer.shadowBlur,
  };
}

export const PETROPOLIS_FIXO_PRESET: SignPreset = {
  id: 'petropolis-fixo',
  name: 'Padrão Petrópolis (Fixo)',
  description: 'Vista fixa em acrílico dividida com faixa azul da linha à esquerda e destino em duas faixas.',
  mode: 'petropolis',
  isBuiltin: true,
  isCustom: false,
  apply: (w, h) => {
    const base = createInitialState().layers;
    return {
      mode: 'petropolis',
      presetId: 'petropolis-fixo',
      itineraryLines: 2,
      exportBackground: 'black',
      petropolis: {
        leftWidthRatio: 0.28,
        topRowRatio: 0.62,
        leftBgColor: '#0047AB',
        rightTopBgColor: '#FFFFFF',
        rightBottomBgColor: '#E2E8F0',
        dividerColor: '#0F172A',
        dividerWidth: 4,
        outerBorderColor: '#0F172A',
        outerBorderWidth: 6,
        autoContrastLine: true,
      },
      layers: {
        ...base,
        lineNumber: {
          ...base.lineNumber,
          enabled: true,
          fontFamily: 'Anton',
          fontWeight: '400',
          fontSize: Math.round(h * 0.36),
          x: Math.round(w * 0.14),
          y: Math.round(h * 0.5),
          align: 'center',
          color: '#FFFFFF',
        },
        mainText: {
          ...base.mainText,
          enabled: true,
          fontFamily: 'Barlow Condensed',
          fontWeight: '800',
          fontSize: Math.round(h * 0.22),
          x: Math.round(w * 0.64),
          y: Math.round(h * 0.31),
          align: 'center',
          color: '#0F172A',
        },
        subText: {
          ...base.subText,
          enabled: true,
          fontFamily: 'Barlow Condensed',
          fontWeight: '700',
          fontSize: Math.round(h * 0.14),
          x: Math.round(w * 0.64),
          y: Math.round(h * 0.81),
          align: 'center',
          color: '#1E293B',
        },
        auxText: {
          ...base.auxText,
          enabled: false,
        },
      },
    };
  },
};

export const SIGN_PRESETS: SignPreset[] = [
  {
    id: 'led-amber',
    name: 'LED Âmbar Clássico',
    description: 'Letreiro âmbar tradicional com número à esquerda e 2 linhas de destino.',
    mode: 'led',
    isBuiltin: true,
    isCustom: false,
    apply: (w, h) => ({
      mode: 'led',
      presetId: 'led-amber',
      led: {
        bgColor: '#000000',
        dotMatrix: false,
        dotPitch: Math.max(4, Math.round(w / 170)),
        dotGap: 0.28,
        glowIntensity: 0,
        showSplitArea: true,
        splitRatio: 0.26,
        showDividerLine: false,
        dividerColor: '#262626',
      },
      layers: {
        ...createInitialState().layers,
        lineNumber: {
          ...createInitialState().layers.lineNumber,
          fontSize: Math.round(h * 0.3),
          x: Math.round(w * 0.13),
          y: Math.round(h * 0.5),
          color: '#FFB000',
        },
        mainText: {
          ...createInitialState().layers.mainText,
          fontSize: Math.round(h * 0.22),
          x: Math.round(w * 0.63),
          y: Math.round(h * 0.34),
          color: '#FFB000',
        },
        subText: {
          ...createInitialState().layers.subText,
          fontSize: Math.round(h * 0.15),
          x: Math.round(w * 0.63),
          y: Math.round(h * 0.72),
          color: '#FFB000',
        },
        auxText: {
          ...createInitialState().layers.auxText,
          fontSize: Math.round(h * 0.09),
          x: Math.round(w * 0.13),
          y: Math.round(h * 0.84),
        },
      },
    }),
  },
  {
    id: 'led-white-mixed',
    name: 'LED Branco + Linha Âmbar',
    description: 'Padrão urbano moderno com número da linha âmbar e destino em LED branco de alta nitidez.',
    mode: 'led',
    isBuiltin: true,
    isCustom: false,
    apply: (w, h) => {
      const base = createInitialState().layers;
      return {
        mode: 'led',
        presetId: 'led-white-mixed',
        led: {
          bgColor: '#000000',
          dotMatrix: false,
          dotPitch: Math.max(4, Math.round(w / 180)),
          dotGap: 0.24,
          glowIntensity: 0,
          showSplitArea: true,
          splitRatio: 0.25,
          showDividerLine: true,
          dividerColor: '#1E293B',
        },
        layers: {
          ...base,
          lineNumber: {
            ...base.lineNumber,
            text: '700',
            fontFamily: 'Anton',
            fontWeight: '400',
            fontSize: Math.round(h * 0.32),
            x: Math.round(w * 0.125),
            y: Math.round(h * 0.5),
            color: '#FFB000',
          },
          mainText: {
            ...base.mainText,
            text: 'TERMINAL ITAIPAVA',
            fontFamily: 'Barlow Condensed',
            fontSize: Math.round(h * 0.24),
            x: Math.round(w * 0.625),
            y: Math.round(h * 0.35),
            color: '#FFFFFF',
          },
          subText: {
            ...base.subText,
            text: 'VIA CORRÊAS / BONSUCESSO',
            fontFamily: 'Barlow Condensed',
            fontSize: Math.round(h * 0.15),
            x: Math.round(w * 0.625),
            y: Math.round(h * 0.72),
            color: '#E2E8F0',
          },
          auxText: {
            ...base.auxText,
            enabled: false,
            x: Math.round(w * 0.125),
            y: Math.round(h * 0.85),
          },
        },
      };
    },
  },
  {
    id: 'led-lateral',
    name: 'Letreiro Lateral / Auxiliar',
    description: 'Texto centralizado contínuo ideal para visores laterais (512×128 ou 1024×256).',
    mode: 'led',
    isBuiltin: true,
    isCustom: false,
    apply: (w, h) => {
      const base = createInitialState().layers;
      return {
        mode: 'led',
        presetId: 'led-lateral',
        led: {
          bgColor: '#000000',
          dotMatrix: false,
          dotPitch: Math.max(3, Math.round(w / 170)),
          dotGap: 0.26,
          glowIntensity: 0,
          showSplitArea: false,
          splitRatio: 0.22,
          showDividerLine: false,
          dividerColor: '#262626',
        },
        layers: {
          ...base,
          lineNumber: {
            ...base.lineNumber,
            enabled: false,
            x: Math.round(w * 0.12),
            y: Math.round(h * 0.5),
          },
          mainText: {
            ...base.mainText,
            text: '404 DUQUES - VIA BINGEN / RODOVIÁRIA',
            fontFamily: 'DotGothic16',
            fontWeight: '400',
            fontSize: Math.round(h * 0.36),
            x: Math.round(w * 0.5),
            y: Math.round(h * 0.38),
            align: 'center',
            color: '#FFB000',
          },
          subText: {
            ...base.subText,
            text: 'CENTRO · ALTO DA SERRA · QUITANDINHA',
            fontFamily: 'VT323',
            fontSize: Math.round(h * 0.24),
            x: Math.round(w * 0.5),
            y: Math.round(h * 0.76),
            align: 'center',
            color: '#FFB000',
          },
          auxText: {
            ...base.auxText,
            enabled: false,
          },
        },
      };
    },
  },
];

export const LAYER_ORDER: TextLayerId[] = ['lineNumber', 'mainText', 'subText', 'auxText'];

export function extractPresetConfigFromState(state: SignState): Record<string, unknown> {
  return {
    mode: state.mode,
    width: state.width,
    height: state.height,
    itineraryLines: state.itineraryLines,
    exportBackground: state.exportBackground,
    background: {
      ...state.background,
      imageUrl:
        state.background.imageUrl && state.background.imageUrl.length < 300000
          ? state.background.imageUrl
          : null,
    },
    led: { ...state.led },
    petropolis: { ...state.petropolis },
    layers: JSON.parse(JSON.stringify(state.layers)),
    areas: JSON.parse(JSON.stringify(state.areas ?? [])),
  };
}

export function buildPresetFromDbRecord(record: DbPresetRecord): SignPreset {
  const localMatch =
    record.id === 'petropolis-fixo'
      ? PETROPOLIS_FIXO_PRESET
      : SIGN_PRESETS.find((p) => p.id === record.id);

  if (localMatch && record.is_builtin) {
    return {
      ...localMatch,
      name: record.name || localMatch.name,
      description: record.description || localMatch.description,
      mode: record.sign_mode === 'petropolis' ? 'petropolis' : localMatch.mode,
      isBuiltin: true,
      isCustom: false,
      configJson: record.config_json,
    };
  }

  let cfg: Record<string, unknown> = {};
  try {
    if (typeof record.config_json === 'string') {
      const parsed = JSON.parse(record.config_json);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        cfg = parsed as Record<string, unknown>;
      }
    } else if (
      record.config_json &&
      typeof record.config_json === 'object' &&
      !Array.isArray(record.config_json)
    ) {
      cfg = record.config_json;
    }
  } catch {
    cfg = {};
  }

  const signMode =
    record.sign_mode === 'petropolis' || cfg.mode === 'petropolis'
      ? 'petropolis'
      : 'led';

  return {
    id: record.id,
    name: record.name || 'Preset',
    description: record.description || 'Preset personalizado salvo no PainelFix.',
    mode: signMode,
    isBuiltin: Boolean(record.is_builtin),
    isCustom: !record.is_builtin,
    configJson: cfg,
    apply: (w, h) => {
      const base = createInitialState();
      const cfgWidth = typeof cfg.width === 'number' && cfg.width >= 64 ? cfg.width : w;
      const cfgHeight = typeof cfg.height === 'number' && cfg.height >= 32 ? cfg.height : h;
      const ratioX = w / cfgWidth;
      const ratioY = h / cfgHeight;

      const rawLayers = (cfg.layers ?? null) as Partial<Record<TextLayerId, TextLayerConfig>> | null;
      const rawColors = (cfg.colors ?? null) as Partial<Record<TextLayerId, string>> | null;
      const nextLayers = { ...base.layers };

      for (const id of LAYER_ORDER) {
        const storedLayer = rawLayers?.[id];
        if (storedLayer) {
          nextLayers[id] = {
            ...base.layers[id],
            ...storedLayer,
            x: Math.round((storedLayer.x ?? base.layers[id].x) * ratioX),
            y: Math.round((storedLayer.y ?? base.layers[id].y) * ratioY),
            fontSize: Math.max(10, Math.round((storedLayer.fontSize ?? base.layers[id].fontSize) * ratioY)),
          };
        } else if (rawColors?.[id]) {
          nextLayers[id] = {
            ...base.layers[id],
            color: rawColors[id] as string,
          };
        }
      }

      const rawLed = (cfg.led ?? null) as Partial<LedConfig> | null;
      const rawPetropolis = (cfg.petropolis ?? null) as Partial<PetropolisConfig> | null;
      const rawBg = (cfg.background ?? null) as Partial<SignState['background']> | null;
      const rawAreas = Array.isArray(cfg.areas) ? (cfg.areas as SignArea[]) : undefined;

      return {
        mode: signMode,
        presetId: record.id,
        itineraryLines: cfg.itineraryLines === 1 ? 1 : 2,
        exportBackground:
          (cfg.exportBackground as ExportBackground | undefined) ?? base.exportBackground,
        background: rawBg ? { ...base.background, ...rawBg } : base.background,
        led: rawLed ? { ...base.led, ...rawLed } : base.led,
        petropolis: rawPetropolis
          ? { ...base.petropolis, ...rawPetropolis }
          : base.petropolis,
        layers: nextLayers,
        ...(rawAreas
          ? {
              areas: rawAreas.map((a) => ({
                ...a,
                x: Math.round(a.x * ratioX),
                y: Math.round(a.y * ratioY),
                width: Math.max(24, Math.round(a.width * ratioX)),
                height: Math.max(20, Math.round(a.height * ratioY)),
                fontSize: Math.max(8, Math.round(a.fontSize * ratioY)),
                subFontSize: Math.max(8, Math.round(a.subFontSize * ratioY)),
              })),
            }
          : {}),
      };
    },
  };
}

export function mergeDbPresetsWithLocal(
  localPresets: SignPreset[],
  dbRecords: DbPresetRecord[]
): SignPreset[] {
  const byId = new Map<string, SignPreset>();
  if (Array.isArray(localPresets)) {
    for (const p of localPresets) {
      if (p && p.id) byId.set(p.id, p);
    }
  }
  if (Array.isArray(dbRecords)) {
    for (const row of dbRecords) {
      if (!row || !row.id || row.is_active === false) continue;
      byId.set(row.id, buildPresetFromDbRecord(row));
    }
  }
  return Array.from(byId.values());
}

export function presetToDbRecord(
  preset: SignPreset,
  fallbackConfig?: Record<string, unknown>
): DbPresetRecord {
  const config =
    preset.configJson && Object.keys(preset.configJson).length > 0
      ? preset.configJson
      : fallbackConfig ?? {};
  return {
    id: preset.id,
    name: preset.name,
    description: preset.description,
    sign_mode: preset.mode,
    config_json: config,
    is_builtin: Boolean(preset.isBuiltin),
    is_active: true,
  };
}

