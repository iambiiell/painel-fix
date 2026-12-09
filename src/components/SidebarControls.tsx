import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  Bookmark,
  CheckCircle2,
  CopyPlus,
  Crop,
  Eye,
  EyeOff,
  FolderArchive,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Minus,
  Palette,
  Plus,
  Save,
  Search,
  Trash2,
  Type,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  LAYER_ORDER,
  LED_COLOR_SWATCHES,
  RESOLUTION_PRESETS,
} from '../data/presets';
import {
  BackgroundImageFit,
  BackgroundType,
  BatchSignItem,
  CustomBackgroundConfig,
  DbExportRecord,
  DuplicateFontCandidate,
  ExportBackground,
  ExportProfile,
  FontOption,
  FontWeightOption,
  ResolutionPresetId,
  ScrollPanelItem,
  SignArea,
  SignPreset,
  SignState,
  TextLayerConfig,
  TextLayerId,
  VerticalAlign,
} from '../types/sign';
import { isScrollPanelWidth, sanitizeOutputFilename } from '../utils/canvasRenderer';
import { CanvasToolMode } from './CanvasPreview';
import { FontPicker, MultiFontControls } from './FontPicker';
import { NumericField } from './NumericField';

export type SidebarTab = 'layout' | 'text' | 'areas' | 'fonts' | 'colors' | 'batch';

interface SidebarControlsProps {
  state: SignState;
  activeTab: SidebarTab;
  activeLayer: TextLayerId;
  fonts: FontOption[];
  presets: SignPreset[];
  exportHistory: DbExportRecord[];
  onChangeTab: (tab: SidebarTab) => void;
  onSelectLayer: (id: TextLayerId) => void;
  onChangeResolution: (presetId: ResolutionPresetId, w?: number, h?: number) => void;
  onApplyPreset: (preset: SignPreset) => void;
  onSaveCustomPreset: (name: string, description: string, existingId?: string) => void;
  onDeleteCustomPreset: (presetId: string) => void;
  onUpdateLed: (patch: Partial<SignState['led']>) => void;
  onUpdateAnimation: (patch: Partial<SignState['animation']>) => void;
  onUpdateLayer: (layerId: TextLayerId, patch: Partial<TextLayerConfig>) => void;
  onQuickAlign: (layerId: TextLayerId, action: 'left' | 'center' | 'right' | 'middleY') => void;
  onChangeItineraryLines: (lines: 1 | 2) => void;
  onApplyMobitecPreset: (variant: '6x6' | '7x6') => void;
  onAddScrollPanel: () => void;
  onUpdateScrollPanel: (id: string, patch: Partial<ScrollPanelItem>) => void;
  onRemoveScrollPanel: (id: string) => void;
  onChangeExportBackground: (bg: ExportBackground) => void;
  onUpdateBackground: (patch: Partial<CustomBackgroundConfig>) => void;
  onUploadBackgroundImage: (file: File) => void;
  onUploadFonts: (
    files: FileList
  ) => Promise<{ addedCount: number; duplicateNames: string[]; invalidCount: number }>;
  onRemoveCustomFont: (font: FontOption) => void;
  pendingDuplicateFonts: DuplicateFontCandidate[];
  onResolveDuplicateFont: (candidateId: string, action: 'replace' | 'ignore') => void;
  onResolveAllDuplicateFonts: (action: 'replace' | 'ignore') => void;
  profiles: ExportProfile[];
  selectedProfileId: string;
  onSelectProfile: (id: string) => void;
  onApplyProfile: (id: string, keepTexts: boolean) => void;
  onSaveProfile: (name: string) => void;
  onDeleteProfile: (id: string) => void;
  batchItems: BatchSignItem[];
  activeBatchId: string;
  zipFileName: string;
  isExportingZip: boolean;
  onChangeZipFileName: (name: string) => void;
  onSelectBatchItem: (id: string) => void;
  onAddFreshBatchItem: () => void;
  onDuplicateBatchItem: (id: string) => void;
  onRemoveBatchItem: (id: string) => void;
  onUpdateBatchItemName: (id: string, fileName: string) => void;
  onUpdateBatchItemLayerText: (
    itemId: string,
    layerId: 'lineNumber' | 'mainText' | 'subText',
    text: string
  ) => void;
  onApplyStyleToAllBatch: () => void;
  onExportZip: () => void;
  canvasTool: CanvasToolMode;
  selectedAreaId: string | null;
  onChangeCanvasTool: (tool: CanvasToolMode) => void;
  onSelectArea: (areaId: string | null) => void;
  onAddDefaultArea: () => void;
  onUpdateArea: (areaId: string, patch: Partial<SignArea>) => void;
  onRemoveArea: (areaId: string) => void;
  onDuplicateArea: (areaId: string) => void;
  onFitAreaFontsToBox: (areaId: string) => void;
  onCopyMainStyleToArea: (areaId: string) => void;
}

const LAYER_SHORT_NAMES: Record<TextLayerId, string> = {
  lineNumber: 'Linha',
  mainText: 'Principal',
  subText: 'Secundário',
  auxText: 'Auxiliar',
};

const BG_COLOR_SWATCHES = [
  { name: 'Preto', hex: '#000000' },
  { name: 'Branco', hex: '#FFFFFF' },
  { name: 'Azul Escuro', hex: '#0047AB' },
  { name: 'Vermelho Escuro', hex: '#C62828' },
  { name: 'Verde Escuro', hex: '#1B8A3D' },
  { name: 'Cinza Grafite', hex: '#1E293B' },
];

export function SidebarControls({
  state,
  activeTab,
  activeLayer,
  fonts,
  presets,
  exportHistory,
  onChangeTab,
  onSelectLayer,
  onChangeResolution,
  onApplyPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onUpdateLed,
  onUpdateAnimation,
  onUpdateLayer,
  onQuickAlign,
  onChangeItineraryLines,
  onApplyMobitecPreset,
  onAddScrollPanel,
  onUpdateScrollPanel,
  onRemoveScrollPanel,
  onChangeExportBackground,
  onUpdateBackground,
  onUploadBackgroundImage,
  onUploadFonts,
  onRemoveCustomFont,
  pendingDuplicateFonts,
  onResolveDuplicateFont,
  onResolveAllDuplicateFonts,
  profiles,
  selectedProfileId,
  onSelectProfile,
  onApplyProfile,
  onSaveProfile,
  onDeleteProfile,
  batchItems,
  activeBatchId,
  zipFileName,
  isExportingZip,
  onChangeZipFileName,
  onSelectBatchItem,
  onAddFreshBatchItem,
  onDuplicateBatchItem,
  onRemoveBatchItem,
  onUpdateBatchItemName,
  onUpdateBatchItemLayerText,
  onApplyStyleToAllBatch,
  onExportZip,
  canvasTool,
  selectedAreaId,
  onChangeCanvasTool,
  onSelectArea,
  onAddDefaultArea,
  onUpdateArea,
  onRemoveArea,
  onDuplicateArea,
  onFitAreaFontsToBox,
  onCopyMainStyleToArea,
}: SidebarControlsProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bgImageInputRef = useRef<HTMLInputElement | null>(null);
  const [fontUploadStatus, setFontUploadStatus] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [isDraggingFont, setIsDraggingFont] = useState(false);
  const [fontCatalogQuery, setFontCatalogQuery] = useState('');
  const [newProfileName, setNewProfileName] = useState('');
  const [keepTextsOnProfile, setKeepTextsOnProfile] = useState(true);
  const [profileSavedNotice, setProfileSavedNotice] = useState<string | null>(null);
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetDesc, setNewPresetDesc] = useState('');
  const [presetSavedNotice, setPresetSavedNotice] = useState<string | null>(null);

  const currentLayer = state.layers[activeLayer];
  const areas = state.areas ?? [];
  const selectedArea = areas.find((a) => a.id === selectedAreaId) ?? areas[0] ?? null;

  const filteredCatalogFonts = useMemo(() => {
    const q = fontCatalogQuery.trim().toLowerCase();
    if (!q) return fonts;
    return fonts.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.family.toLowerCase().includes(q) ||
        (f.fileName?.toLowerCase().includes(q) ?? false)
    );
  }, [fonts, fontCatalogQuery]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      const result = await onUploadFonts(files);
      if (result.duplicateNames.length > 0) {
        const prefix =
          result.addedCount > 0 ? `${result.addedCount} fonte(s) carregada(s). ` : '';
        setFontUploadStatus({
          type: 'warning',
          message: `${prefix}Fonte(s) duplicada(s) encontrada(s): ${result.duplicateNames.join(', ')}. Confirme abaixo se deseja substituir.`,
        });
      } else if (result.addedCount > 0) {
        setFontUploadStatus({
          type: 'success',
          message:
            result.addedCount === 1
              ? `Fonte "${files[0].name}" carregada na lista.`
              : `${result.addedCount} fontes carregadas na lista.`,
        });
      }
    } catch (err) {
      setFontUploadStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro ao carregar arquivo de fonte.',
      });
    }
  };

  const renderLayerSelectorPills = () => (
    <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
      {LAYER_ORDER.map((id) => {
        const active = activeLayer === id;
        const enabled = state.layers[id].enabled;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectLayer(id)}
            className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
              active
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : enabled
                  ? 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {LAYER_SHORT_NAMES[id]}
          </button>
        );
      })}
    </div>
  );

  return (
    <aside className="w-full lg:w-[430px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/90 bg-[#0F1420] flex flex-col max-h-[55vh] lg:max-h-none overflow-hidden">
      {/* Navigation Tabs */}
      <div className="shrink-0 grid grid-cols-6 border-b border-slate-800/90 bg-[#0D121C]">
        {(
          [
            { id: 'layout', label: 'Layout', icon: LayoutGrid },
            { id: 'text', label: 'Texto', icon: AlignLeft },
            {
              id: 'areas',
              label: areas.length > 0 ? `Áreas (${areas.length})` : 'Áreas',
              icon: Crop,
            },
            {
              id: 'fonts',
              label:
                pendingDuplicateFonts.length > 0
                  ? `Fontes (${pendingDuplicateFonts.length})`
                  : 'Fontes',
              icon: Type,
            },
            { id: 'colors', label: 'Cores', icon: Palette },
            { id: 'batch', label: `Lote (${batchItems.length})`, icon: FolderArchive },
          ] as { id: SidebarTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-2.5 px-1 text-[10px] font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'border-amber-500 text-amber-400 bg-[#0F1420]'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* TAB 1: LAYOUT & PRESETS */}
        {activeTab === 'layout' && (
          <>
            {/* Export Profiles Manager */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Bookmark className="w-3.5 h-3.5 text-amber-400" />
                  <span>Perfil de Exportação</span>
                </h2>
                <span className="text-[11px] text-slate-400">
                  {profiles.length} salvos
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Selecionar Perfil de Exportação"
                  value={selectedProfileId}
                  onChange={(e) => {
                    onSelectProfile(e.target.value);
                    onApplyProfile(e.target.value, keepTextsOnProfile);
                  }}
                  className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500 cursor-pointer"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.snapshot.width}×{p.snapshot.height})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onApplyProfile(selectedProfileId, keepTextsOnProfile)}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Aplicar
                </button>
                {profiles.find((p) => p.id === selectedProfileId && !p.isBuiltin) && (
                  <button
                    type="button"
                    onClick={() => onDeleteProfile(selectedProfileId)}
                    title="Excluir perfil selecionado"
                    className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-red-400 hover:border-red-500/40 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepTextsOnProfile}
                  onChange={(e) => setKeepTextsOnProfile(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-amber-500"
                />
                <span>Manter textos atuais ao aplicar perfil</span>
              </label>

              <div className="flex items-center gap-1.5 pt-0.5">
                <input
                  type="text"
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newProfileName.trim()) {
                      const trimmed = newProfileName.trim();
                      onSaveProfile(trimmed);
                      setNewProfileName('');
                      setProfileSavedNotice(`Perfil "${trimmed}" salvo!`);
                      window.setTimeout(() => setProfileSavedNotice(null), 2500);
                    }
                  }}
                  placeholder="Nome do perfil favorito..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  disabled={!newProfileName.trim()}
                  onClick={() => {
                    const trimmed = newProfileName.trim();
                    if (!trimmed) return;
                    onSaveProfile(trimmed);
                    setNewProfileName('');
                    setProfileSavedNotice(`Perfil "${trimmed}" salvo!`);
                    window.setTimeout(() => setProfileSavedNotice(null), 2500);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar</span>
                </button>
              </div>

              {profileSavedNotice && (
                <p className="text-[11px] text-emerald-400">{profileSavedNotice}</p>
              )}
            </div>

            <hr className="border-slate-800/80" />

            {/* Proton Bus Resolution */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200">Resolução do Proton Bus</h2>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {state.width} × {state.height} px
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {RESOLUTION_PRESETS.map((res) => {
                  const selected = state.resolutionPreset === res.id;
                  return (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() =>
                        onChangeResolution(
                          res.id,
                          res.id === 'custom' ? state.width : res.width,
                          res.id === 'custom' ? state.height : res.height
                        )
                      }
                      className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        res.id === 'custom' ? 'col-span-2' : ''
                      } ${
                        selected
                          ? 'bg-amber-500/12 border-amber-500/60 text-amber-300'
                          : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-semibold font-mono tabular-nums">
                        {res.label}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{res.hint}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Largura (px)</label>
                  <NumericField
                    ariaLabel="Largura do letreiro em pixels"
                    value={state.width}
                    min={64}
                    max={8192}
                    onCommit={(val) => onChangeResolution('custom', val, state.height)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Altura (px)</label>
                  <NumericField
                    ariaLabel="Altura do letreiro em pixels"
                    value={state.height}
                    min={32}
                    max={2048}
                    onCommit={(val) => onChangeResolution('custom', state.width, val)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {isScrollPanelWidth(state.width) && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 space-y-1.5">
                  <p className="text-xs font-semibold text-amber-300">
                    Modo scrollPanel ativo (largura &gt; 2048 px)
                  </p>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Este letreiro será utilizado como <span className="font-mono text-amber-200">scrollPanel</span> dentro do jogo. Os espaços entre os textos e o tamanho da fonte são ajustados automaticamente conforme os letreiros principais abaixo.
                  </p>
                </div>
              )}
            </div>

            <hr className="border-slate-800/80" />

            {/* 1 Linha vs 2 Linhas & Número da Linha */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200">Estrutura do Itinerário</h2>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.layers.lineNumber.enabled}
                    onChange={(e) =>
                      onUpdateLayer('lineNumber', { enabled: e.target.checked })
                    }
                    className="rounded border-slate-700 bg-slate-900 text-amber-500"
                  />
                  <span>Exibir Linha</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-900 border border-slate-800">
                <button
                  type="button"
                  onClick={() => onChangeItineraryLines(1)}
                  className={`py-2 px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    state.itineraryLines === 1
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  1 Linha (Fonte Grande)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeItineraryLines(2)}
                  className={`py-2 px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    state.itineraryLines === 2
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  2 Linhas (Compacto)
                </button>
              </div>

              {state.itineraryLines === 2 && (
                <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 space-y-2">
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Sugestão para 2 linhas: use fontes menores como <strong className="text-slate-100">Mobitec 6x6</strong> ou <strong className="text-slate-100">Mobitec 7x6</strong> para encaixe nítido no letreiro.
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onApplyMobitecPreset('6x6')}
                      className="py-1.5 px-2 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-amber-300 transition-colors cursor-pointer"
                    >
                      Aplicar Mobitec 6x6
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyMobitecPreset('7x6')}
                      className="py-1.5 px-2 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-amber-300 transition-colors cursor-pointer"
                    >
                      Aplicar Mobitec 7x6
                    </button>
                  </div>
                </div>
              )}

              {isScrollPanelWidth(state.width) && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      Letreiros Principais ({state.scrollPanels.length})
                    </span>
                    <button
                      type="button"
                      onClick={onAddScrollPanel}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Adicionar Texto Principal</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {state.scrollPanels.map((panel, index) => (
                      <div
                        key={panel.id}
                        className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-mono tabular-nums text-amber-400">
                            Letreiro {index + 1}
                          </span>
                          {state.scrollPanels.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onRemoveScrollPanel(panel.id)}
                              title="Remover letreiro"
                              className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={panel.mainText}
                          onChange={(e) =>
                            onUpdateScrollPanel(panel.id, { mainText: e.target.value })
                          }
                          placeholder={`Texto principal ${index + 1}`}
                          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                        />
                        {state.itineraryLines === 2 && (
                          <input
                            type="text"
                            value={panel.subText}
                            onChange={(e) =>
                              onUpdateScrollPanel(panel.id, { subText: e.target.value })
                            }
                            placeholder={`Linha 2 / Via ${index + 1}`}
                            className="w-full px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-300 focus:outline-none focus:border-amber-500"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <hr className="border-slate-800/80" />

            {/* General & Custom Presets */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200">Presets Prontos</h2>
                <span className="text-[11px] text-slate-400">
                  {presets.length} disponíveis
                </span>
              </div>

              <div className="space-y-1.5">
                {presets.map((preset) => {
                  const isActivePreset = state.presetId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className={`rounded-lg border transition-colors ${
                        isActivePreset
                          ? 'bg-amber-500/10 border-amber-500/50'
                          : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onApplyPreset(preset)}
                        className="w-full text-left px-3 py-2.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-100 truncate">
                            {preset.name}
                          </span>
                          <span className="text-[11px] text-amber-400 shrink-0">
                            {isActivePreset ? 'Ativo' : 'Aplicar'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                          {preset.description}
                        </p>
                      </button>

                      {preset.isCustom && (
                        <div className="flex items-center justify-end gap-1.5 px-3 pb-2 border-t border-slate-800/70 pt-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onSaveCustomPreset(preset.name, preset.description, preset.id);
                              setPresetSavedNotice(`Preset "${preset.name}" atualizado!`);
                              window.setTimeout(() => setPresetSavedNotice(null), 2500);
                            }}
                            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-medium text-amber-300 cursor-pointer"
                          >
                            Atualizar com layout atual
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomPreset(preset.id)}
                            title="Excluir preset personalizado"
                            className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 space-y-1.5">
                <div className="text-[11px] font-medium text-slate-300">
                  Salvar layout atual como preset personalizado
                </div>
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="Nome do preset (ex: Linha 404 Azul)..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newPresetDesc}
                    onChange={(e) => setNewPresetDesc(e.target.value)}
                    placeholder="Descrição curta (opcional)"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    disabled={!newPresetName.trim()}
                    onClick={() => {
                      const trimmed = newPresetName.trim();
                      if (!trimmed) return;
                      onSaveCustomPreset(
                        trimmed,
                        newPresetDesc.trim() || 'Preset personalizado do PainelFix.'
                      );
                      setNewPresetName('');
                      setNewPresetDesc('');
                      setPresetSavedNotice(`Preset "${trimmed}" salvo!`);
                      window.setTimeout(() => setPresetSavedNotice(null), 2500);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salvar Preset</span>
                  </button>
                </div>
                {presetSavedNotice && (
                  <p className="text-[11px] text-emerald-400">{presetSavedNotice}</p>
                )}
              </div>
            </div>

            <hr className="border-slate-800/80" />

            {/* Animation / Multi-Phase / Scrolling */}
            <div className="space-y-3">
              <h2 className="text-xs font-semibold text-slate-200">
                Preview Animado (Fases & Rolagem)
              </h2>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                {(
                  [
                    { id: 'static', label: 'Estático' },
                    { id: 'phases', label: 'Fases' },
                    { id: 'scroll', label: 'Rolante' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onUpdateAnimation({
                        mode: item.id,
                        playing: item.id !== 'static',
                      })
                    }
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      state.animation.mode === item.id
                        ? 'bg-slate-800 text-amber-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {state.animation.mode === 'phases' && (
                <div className="space-y-2">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Tempo por fase</span>
                    <span className="font-mono tabular-nums">
                      {(state.animation.phaseIntervalMs / 1000).toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={800}
                    max={6000}
                    step={200}
                    value={state.animation.phaseIntervalMs}
                    onChange={(e) =>
                      onUpdateAnimation({ phaseIntervalMs: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                  <p className="text-[11px] text-slate-400">
                    Edite as mensagens de cada fase na aba Texto.
                  </p>
                </div>
              )}

              {state.animation.mode === 'scroll' && (
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Camada com texto rolante
                    </label>
                    <select
                      value={state.animation.scrollTarget}
                      onChange={(e) =>
                        onUpdateAnimation({
                          scrollTarget: e.target.value as 'mainText' | 'subText' | 'both',
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                    >
                      <option value="mainText">Texto Principal (Linha 1)</option>
                      <option value="subText">Texto Secundário (Linha 2)</option>
                      <option value="both">Principal + Secundário</option>
                    </select>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Velocidade da rolagem</span>
                      <span className="font-mono tabular-nums">
                        {state.animation.scrollSpeed} px/s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={320}
                      step={10}
                      value={state.animation.scrollSpeed}
                      onChange={(e) =>
                        onUpdateAnimation({ scrollSpeed: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 2: TEXT & ALIGNMENT */}
        {activeTab === 'text' && (
          <>
            {renderLayerSelectorPills()}

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-semibold text-slate-200">{currentLayer.label}</span>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentLayer.enabled}
                  onChange={(e) => onUpdateLayer(activeLayer, { enabled: e.target.checked })}
                  className="rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-amber-500"
                />
                <span>Exibir camada</span>
              </label>
            </div>

            {/* scrollPanel Alert & Multi-panel Editor inside Text Tab as well */}
            {isScrollPanelWidth(state.width) && (activeLayer === 'mainText' || activeLayer === 'subText') ? (
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/40 text-[11px] text-amber-200 leading-relaxed">
                  scrollPanel ativo ({state.width}px): edite os textos principais abaixo; o espaçamento e tamanho da fonte são ajustados automaticamente.
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-300">
                    Textos Principais ({state.scrollPanels.length})
                  </span>
                  <button
                    type="button"
                    onClick={onAddScrollPanel}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Adicionar Letreiro</span>
                  </button>
                </div>
                {state.scrollPanels.map((panel, index) => (
                  <div key={panel.id} className="flex items-center gap-1.5">
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 w-6 shrink-0">
                      P{index + 1}
                    </span>
                    <input
                      type="text"
                      value={activeLayer === 'mainText' ? panel.mainText : panel.subText}
                      onChange={(e) =>
                        onUpdateScrollPanel(
                          panel.id,
                          activeLayer === 'mainText'
                            ? { mainText: e.target.value }
                            : { subText: e.target.value }
                        )
                      }
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                    />
                    {state.scrollPanels.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemoveScrollPanel(panel.id)}
                        title="Remover"
                        className="p-1.5 rounded text-slate-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-slate-400">
                    Texto da camada (Fase 1)
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentLayer.uppercase}
                      onChange={(e) => onUpdateLayer(activeLayer, { uppercase: e.target.checked })}
                      className="rounded border-slate-700 bg-slate-900 text-amber-500"
                    />
                    <span>Caixa Alta</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={currentLayer.text}
                  onChange={(e) => onUpdateLayer(activeLayer, { text: e.target.value })}
                  placeholder="Digite o texto do letreiro..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>
            )}

            {/* Multi-Phase Texts */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-400">
                  Fases alternadas ({currentLayer.phases.length + 1})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLayer(activeLayer, {
                      phases: [...currentLayer.phases, ''],
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Adicionar fase</span>
                </button>
              </div>
              {currentLayer.phases.map((phaseText, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 w-6 shrink-0">
                    F{idx + 2}
                  </span>
                  <input
                    type="text"
                    value={phaseText}
                    onChange={(e) => {
                      const next = [...currentLayer.phases];
                      next[idx] = e.target.value;
                      onUpdateLayer(activeLayer, { phases: next });
                    }}
                    placeholder={`Texto da fase ${idx + 2}`}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = currentLayer.phases.filter((_, i) => i !== idx);
                      onUpdateLayer(activeLayer, { phases: next });
                    }}
                    title="Remover fase"
                    className="p-1.5 rounded-md text-slate-500 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <hr className="border-slate-800/80" />

            {/* Typography Controls */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Tipografia</h3>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Fonte da camada</label>
                <FontPicker
                  fonts={fonts}
                  value={currentLayer.fontFamily}
                  onChange={(family) => onUpdateLayer(activeLayer, { fontFamily: family })}
                  onRemoveCustomFont={onRemoveCustomFont}
                  ariaLabel="Fonte da camada"
                />
              </div>

              <MultiFontControls
                fonts={fonts}
                primaryFont={currentLayer.fontFamily}
                extraFonts={currentLayer.extraFonts ?? []}
                multiFontMode={currentLayer.multiFontMode ?? 'fallback'}
                fontTextRules={currentLayer.fontTextRules ?? []}
                sampleText={(() => {
                  const raw =
                    isScrollPanelWidth(state.width) &&
                    (activeLayer === 'mainText' || activeLayer === 'subText')
                      ? state.scrollPanels
                          .map((p) => (activeLayer === 'mainText' ? p.mainText : p.subText))
                          .filter((t) => t.trim().length > 0)
                          .join(' | ')
                      : currentLayer.text;
                  return currentLayer.uppercase ? raw.toUpperCase() : raw;
                })()}
                onChange={(patch) => onUpdateLayer(activeLayer, patch)}
                onRemoveCustomFont={onRemoveCustomFont}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Peso</label>
                  <select
                    value={currentLayer.fontWeight}
                    onChange={(e) =>
                      onUpdateLayer(activeLayer, {
                        fontWeight: e.target.value as FontWeightOption,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  >
                    <option value="400">Regular (400)</option>
                    <option value="600">SemiBold (600)</option>
                    <option value="700">Negrito (700)</option>
                    <option value="800">ExtraBold (800)</option>
                    <option value="900">Black (900)</option>
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentLayer.italic}
                      onChange={(e) => onUpdateLayer(activeLayer, { italic: e.target.checked })}
                      className="rounded border-slate-700 bg-slate-900 text-amber-500"
                    />
                    <span>Itálico</span>
                  </label>
                </div>
              </div>

              {/* Font Size */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-slate-400">Tamanho da fonte (px)</label>
                  <NumericField
                    ariaLabel="Tamanho da fonte em pixels"
                    value={currentLayer.fontSize}
                    min={8}
                    max={600}
                    onCommit={(val) => onUpdateLayer(activeLayer, { fontSize: val })}
                    className="w-16 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-right font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <input
                  type="range"
                  min={10}
                  max={Math.max(240, Math.round(state.height * 0.85))}
                  value={Math.min(Math.max(240, Math.round(state.height * 0.85)), currentLayer.fontSize)}
                  onChange={(e) => onUpdateLayer(activeLayer, { fontSize: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              {/* ScaleX (50% - 150%) + Auto-fit */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-slate-400">
                    Escala Horizontal (scaleX %)
                  </label>
                  <NumericField
                    ariaLabel="Escala horizontal em porcentagem"
                    value={currentLayer.scaleX}
                    min={50}
                    max={150}
                    onCommit={(val) => onUpdateLayer(activeLayer, { scaleX: val })}
                    className="w-16 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-right font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={currentLayer.scaleX}
                  onChange={(e) => onUpdateLayer(activeLayer, { scaleX: Number(e.target.value) })}
                  className="w-full"
                />
                <label className="mt-1.5 inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={currentLayer.autoFit}
                    onChange={(e) => onUpdateLayer(activeLayer, { autoFit: e.target.checked })}
                    className="rounded border-slate-700 bg-slate-900 text-amber-500"
                  />
                  <span>Auto-comprimir largura se texto longo ultrapassar margem</span>
                </label>
              </div>

              {/* Letter Spacing */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-slate-400">
                    Espaçamento entre letras (px)
                  </label>
                  <NumericField
                    ariaLabel="Espaçamento entre letras em pixels"
                    value={currentLayer.letterSpacing}
                    min={-20}
                    max={60}
                    onCommit={(val) => onUpdateLayer(activeLayer, { letterSpacing: val })}
                    className="w-16 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-right font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <input
                  type="range"
                  min={-14}
                  max={32}
                  value={Math.max(-14, Math.min(32, currentLayer.letterSpacing))}
                  onChange={(e) =>
                    onUpdateLayer(activeLayer, { letterSpacing: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>
            </div>

            <hr className="border-slate-800/80" />

            {/* Alignment & Fine X/Y Position */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Posição & Alinhamento Rápido</h3>

              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => onQuickAlign(activeLayer, 'left')}
                  title="Alinhar à Esquerda do Bloco"
                  className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    currentLayer.align === 'left'
                      ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                  <span>Esq</span>
                </button>
                <button
                  type="button"
                  onClick={() => onQuickAlign(activeLayer, 'center')}
                  title="Centralizar Horizontalmente no Bloco"
                  className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    currentLayer.align === 'center'
                      ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <AlignCenter className="w-3.5 h-3.5" />
                  <span>Centro</span>
                </button>
                <button
                  type="button"
                  onClick={() => onQuickAlign(activeLayer, 'right')}
                  title="Alinhar à Direita do Bloco"
                  className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    currentLayer.align === 'right'
                      ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <AlignRight className="w-3.5 h-3.5" />
                  <span>Dir</span>
                </button>
                <button
                  type="button"
                  onClick={() => onQuickAlign(activeLayer, 'middleY')}
                  title="Centralizar Verticalmente no Bloco"
                  className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg border bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  <AlignVerticalJustifyCenter className="w-3.5 h-3.5" />
                  <span>Vert</span>
                </button>
              </div>

              {/* Fine X */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] text-slate-400">Posição X (px)</label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(activeLayer, { x: currentLayer.x - 1 })}
                      aria-label="Mover 1px para esquerda"
                      className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <NumericField
                      ariaLabel="Posição X em pixels"
                      value={currentLayer.x}
                      min={-1000}
                      max={state.width + 1000}
                      onCommit={(val) => onUpdateLayer(activeLayer, { x: val })}
                      className="w-16 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-center font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(activeLayer, { x: currentLayer.x + 1 })}
                      aria-label="Mover 1px para direita"
                      className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={state.width}
                  value={Math.max(0, Math.min(state.width, currentLayer.x))}
                  onChange={(e) => onUpdateLayer(activeLayer, { x: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              {/* Fine Y */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] text-slate-400">Posição Y (px)</label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(activeLayer, { y: currentLayer.y - 1 })}
                      aria-label="Mover 1px para cima"
                      className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <NumericField
                      ariaLabel="Posição Y em pixels"
                      value={currentLayer.y}
                      min={-1000}
                      max={state.height + 1000}
                      onCommit={(val) => onUpdateLayer(activeLayer, { y: val })}
                      className="w-16 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-center font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(activeLayer, { y: currentLayer.y + 1 })}
                      aria-label="Mover 1px para baixo"
                      className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={state.height}
                  value={Math.max(0, Math.min(state.height, currentLayer.y))}
                  onChange={(e) => onUpdateLayer(activeLayer, { y: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            </div>
          </>
        )}

        {/* TAB 3: CUSTOM AREAS & SPECIFIC SIGN ADJUSTMENTS */}
        {activeTab === 'areas' && (
          <>
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <Crop className="w-3.5 h-3.5 text-amber-400" />
                  <span>Áreas Selecionadas ({areas.length})</span>
                </h2>
                <span className="text-[10px] text-slate-400">
                  Ajuste um letreiro por área
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChangeCanvasTool(canvasTool === 'select-area' ? 'move' : 'select-area')
                  }
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    canvasTool === 'select-area'
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/50 text-amber-300'
                  }`}
                >
                  <Crop className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {canvasTool === 'select-area' ? 'Cancelar Seleção' : 'Selecionar no Canvas'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onAddDefaultArea}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Nova Área</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Clique em <strong className="text-slate-200">Selecionar no Canvas</strong> e arraste um retângulo sobre a tela para criar uma área. Depois ajuste texto, fonte, alinhamento e cores exclusivos daquela área.
              </p>
            </div>

            {areas.length === 0 ? (
              <div className="p-5 rounded-xl border border-dashed border-slate-800 bg-slate-900/40 text-center space-y-2">
                <Crop className="w-6 h-6 text-slate-500 mx-auto" />
                <p className="text-xs font-medium text-slate-300">
                  Nenhuma área criada ainda
                </p>
                <p className="text-[11px] text-slate-500">
                  Selecione uma região no canvas ou clique em "Nova Área" para posicionar um letreiro específico (ex: frontal, lateral, linha ou aviso).
                </p>
              </div>
            ) : (
              <>
                {/* Area Selector List */}
                <div className="space-y-1.5">
                  {areas.map((area) => {
                    const isSelected = selectedArea?.id === area.id;
                    return (
                      <div
                        key={area.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
                          isSelected
                            ? 'bg-amber-500/12 border-amber-500/60'
                            : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectArea(area.id)}
                          className="flex-1 text-left min-w-0 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-xs font-semibold truncate ${
                                isSelected ? 'text-amber-300' : 'text-slate-200'
                              }`}
                            >
                              {area.name}
                            </span>
                            <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                              {area.width}×{area.height}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {area.mainText || '(sem texto)'}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onUpdateArea(area.id, { enabled: !area.enabled })}
                            title={area.enabled ? 'Ocultar área' : 'Mostrar área'}
                            className={`p-1 rounded hover:bg-slate-800 cursor-pointer ${
                              area.enabled ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {area.enabled ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateArea(area.id)}
                            title="Duplicar área"
                            className="p-1 rounded text-slate-400 hover:text-amber-300 hover:bg-slate-800 cursor-pointer"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveArea(area.id)}
                            title="Excluir área"
                            className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {selectedArea && (
                  <>
                    <hr className="border-slate-800/80" />

                    {/* Area Name & Geometry */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-slate-200">
                          Região da Área
                        </h3>
                        <button
                          type="button"
                          onClick={() => onFitAreaFontsToBox(selectedArea.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-amber-300 cursor-pointer"
                        >
                          <Wand2 className="w-3 h-3" />
                          <span>Ajustar Fonte à Área</span>
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Nome da Área
                        </label>
                        <input
                          type="text"
                          value={selectedArea.name}
                          onChange={(e) =>
                            onUpdateArea(selectedArea.id, { name: e.target.value })
                          }
                          placeholder="ex: Letreiro Lateral"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">X (px)</label>
                          <NumericField
                            ariaLabel="Posição X da área"
                            value={selectedArea.x}
                            min={0}
                            max={Math.max(0, state.width - 24)}
                            onCommit={(val) => onUpdateArea(selectedArea.id, { x: val })}
                            className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Y (px)</label>
                          <NumericField
                            ariaLabel="Posição Y da área"
                            value={selectedArea.y}
                            min={0}
                            max={Math.max(0, state.height - 20)}
                            onCommit={(val) => onUpdateArea(selectedArea.id, { y: val })}
                            className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Largura</label>
                          <NumericField
                            ariaLabel="Largura da área"
                            value={selectedArea.width}
                            min={24}
                            max={state.width}
                            onCommit={(val) => onUpdateArea(selectedArea.id, { width: val })}
                            className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Altura</label>
                          <NumericField
                            ariaLabel="Altura da área"
                            value={selectedArea.height}
                            min={20}
                            max={state.height}
                            onCommit={(val) => onUpdateArea(selectedArea.id, { height: val })}
                            className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      </div>
                    </div>

                    <hr className="border-slate-800/80" />

                    {/* Area Letreiro Text */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-slate-200">
                          Letreiro desta Área
                        </h3>
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedArea.uppercase}
                            onChange={(e) =>
                              onUpdateArea(selectedArea.id, { uppercase: e.target.checked })
                            }
                            className="rounded border-slate-700 bg-slate-900 text-amber-500"
                          />
                          <span>Caixa Alta</span>
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                        <button
                          type="button"
                          onClick={() => onUpdateArea(selectedArea.id, { lines: 1 })}
                          className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            selectedArea.lines === 1
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          1 Linha
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateArea(selectedArea.id, { lines: 2 })}
                          className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            selectedArea.lines === 2
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          2 Linhas
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Texto Principal da Área
                        </label>
                        <input
                          type="text"
                          value={selectedArea.mainText}
                          onChange={(e) =>
                            onUpdateArea(selectedArea.id, { mainText: e.target.value })
                          }
                          placeholder="Digite o texto desta área..."
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      {selectedArea.lines === 2 && (
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Texto Secundário / Via da Área
                          </label>
                          <input
                            type="text"
                            value={selectedArea.subText}
                            onChange={(e) =>
                              onUpdateArea(selectedArea.id, { subText: e.target.value })
                            }
                            placeholder="Texto da segunda linha..."
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      )}
                    </div>

                    <hr className="border-slate-800/80" />

                    {/* Area Typography */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-slate-200">
                          Tipografia da Área
                        </h3>
                        <button
                          type="button"
                          onClick={() => onCopyMainStyleToArea(selectedArea.id)}
                          className="text-[11px] font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
                        >
                          Copiar estilo principal
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Fonte Principal
                        </label>
                        <FontPicker
                          fonts={fonts}
                          value={selectedArea.fontFamily}
                          onChange={(family) =>
                            onUpdateArea(selectedArea.id, { fontFamily: family })
                          }
                          onRemoveCustomFont={onRemoveCustomFont}
                          compact
                          ariaLabel="Fonte principal da área"
                        />
                      </div>

                      <MultiFontControls
                        fonts={fonts}
                        primaryFont={selectedArea.fontFamily}
                        extraFonts={selectedArea.extraFonts ?? []}
                        multiFontMode={selectedArea.multiFontMode ?? 'fallback'}
                        fontTextRules={selectedArea.fontTextRules ?? []}
                        sampleText={(() => {
                          const raw =
                            selectedArea.lines === 2 && selectedArea.subText.trim().length > 0
                              ? `${selectedArea.mainText} ${selectedArea.subText}`
                              : selectedArea.mainText;
                          return selectedArea.uppercase ? raw.toUpperCase() : raw;
                        })()}
                        onChange={(patch) => onUpdateArea(selectedArea.id, patch)}
                        onRemoveCustomFont={onRemoveCustomFont}
                      />

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">Peso</label>
                          <select
                            value={selectedArea.fontWeight}
                            onChange={(e) =>
                              onUpdateArea(selectedArea.id, {
                                fontWeight: e.target.value as FontWeightOption,
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                          >
                            <option value="400">Regular (400)</option>
                            <option value="600">SemiBold (600)</option>
                            <option value="700">Negrito (700)</option>
                            <option value="800">ExtraBold (800)</option>
                            <option value="900">Black (900)</option>
                          </select>
                        </div>
                        <div className="flex items-end pb-1">
                          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedArea.italic}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, { italic: e.target.checked })
                              }
                              className="rounded border-slate-700 bg-slate-900 text-amber-500"
                            />
                            <span>Itálico</span>
                          </label>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] text-slate-400">
                            Tamanho da fonte (px)
                          </label>
                          <NumericField
                            ariaLabel="Tamanho da fonte da área"
                            value={selectedArea.fontSize}
                            min={8}
                            max={600}
                            onCommit={(val) =>
                              onUpdateArea(selectedArea.id, { fontSize: val })
                            }
                            className="w-16 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-right font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <input
                          type="range"
                          min={8}
                          max={Math.max(160, selectedArea.height)}
                          value={Math.min(Math.max(160, selectedArea.height), selectedArea.fontSize)}
                          onChange={(e) =>
                            onUpdateArea(selectedArea.id, { fontSize: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>

                      {selectedArea.lines === 2 && (
                        <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2">
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              Fonte Secundária (Linha 2)
                            </label>
                            <FontPicker
                              fonts={fonts}
                              value={selectedArea.subFontFamily}
                              onChange={(family) =>
                                onUpdateArea(selectedArea.id, { subFontFamily: family })
                              }
                              onRemoveCustomFont={onRemoveCustomFont}
                              compact
                              ariaLabel="Fonte secundária da área"
                            />
                          </div>
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] text-slate-400">
                                Tamanho 2ª linha (px)
                              </label>
                              <NumericField
                                ariaLabel="Tamanho da fonte secundária da área"
                                value={selectedArea.subFontSize}
                                min={8}
                                max={400}
                                onCommit={(val) =>
                                  onUpdateArea(selectedArea.id, { subFontSize: val })
                                }
                                className="w-16 px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-xs text-right font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                              />
                            </div>
                            <input
                              type="range"
                              min={8}
                              max={Math.max(120, Math.round(selectedArea.height * 0.7))}
                              value={Math.min(
                                Math.max(120, Math.round(selectedArea.height * 0.7)),
                                selectedArea.subFontSize
                              )}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, {
                                  subFontSize: Number(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] text-slate-400">
                            Escala Horizontal (scaleX %)
                          </label>
                          <NumericField
                            ariaLabel="Escala horizontal da área"
                            value={selectedArea.scaleX}
                            min={50}
                            max={150}
                            onCommit={(val) => onUpdateArea(selectedArea.id, { scaleX: val })}
                            className="w-16 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-right font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <input
                          type="range"
                          min={50}
                          max={150}
                          value={selectedArea.scaleX}
                          onChange={(e) =>
                            onUpdateArea(selectedArea.id, { scaleX: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                        <label className="mt-1.5 inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedArea.autoFit}
                            onChange={(e) =>
                              onUpdateArea(selectedArea.id, { autoFit: e.target.checked })
                            }
                            className="rounded border-slate-700 bg-slate-900 text-amber-500"
                          />
                          <span>Auto-comprimir largura dentro da área</span>
                        </label>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] text-slate-400">
                            Espaçamento entre letras (px)
                          </label>
                          <NumericField
                            ariaLabel="Espaçamento entre letras da área"
                            value={selectedArea.letterSpacing}
                            min={-20}
                            max={60}
                            onCommit={(val) =>
                              onUpdateArea(selectedArea.id, { letterSpacing: val })
                            }
                            className="w-16 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-right font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <input
                          type="range"
                          min={-14}
                          max={32}
                          value={Math.max(-14, Math.min(32, selectedArea.letterSpacing))}
                          onChange={(e) =>
                            onUpdateArea(selectedArea.id, {
                              letterSpacing: Number(e.target.value),
                            })
                          }
                          className="w-full"
                        />
                      </div>
                    </div>

                    <hr className="border-slate-800/80" />

                    {/* Alignment Inside Area */}
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-slate-200">
                        Alinhamento dentro da Área
                      </h3>

                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'left', label: 'Esq', icon: AlignLeft },
                            { id: 'center', label: 'Centro', icon: AlignCenter },
                            { id: 'right', label: 'Dir', icon: AlignRight },
                          ] as const
                        ).map((opt) => {
                          const Icon = opt.icon;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onUpdateArea(selectedArea.id, { align: opt.id })}
                              className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border text-xs font-medium cursor-pointer ${
                                selectedArea.align === opt.id
                                  ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'top', label: 'Topo' },
                            { id: 'middle', label: 'Meio' },
                            { id: 'bottom', label: 'Base' },
                          ] as { id: VerticalAlign; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onUpdateArea(selectedArea.id, { verticalAlign: opt.id })
                            }
                            className={`py-1.5 px-2 rounded-lg border text-xs font-medium cursor-pointer ${
                              selectedArea.verticalAlign === opt.id
                                ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            Margem Horizontal (px)
                          </label>
                          <NumericField
                            ariaLabel="Margem horizontal interna da área"
                            value={selectedArea.paddingX}
                            min={0}
                            max={200}
                            onCommit={(val) =>
                              onUpdateArea(selectedArea.id, { paddingX: val })
                            }
                            className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            Margem Vertical (px)
                          </label>
                          <NumericField
                            ariaLabel="Margem vertical interna da área"
                            value={selectedArea.paddingY}
                            min={0}
                            max={200}
                            onCommit={(val) =>
                              onUpdateArea(selectedArea.id, { paddingY: val })
                            }
                            className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      </div>
                    </div>

                    <hr className="border-slate-800/80" />

                    {/* Colors, Shadow & Area Box */}
                    <div className="space-y-3">
                      <h3 className="text-xs font-semibold text-slate-200">
                        Cores & Estilo da Área
                      </h3>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {LED_COLOR_SWATCHES.map((swatch) => (
                          <button
                            key={swatch.hex}
                            type="button"
                            title={swatch.name}
                            onClick={() =>
                              onUpdateArea(selectedArea.id, {
                                color: swatch.hex,
                                subColor: swatch.hex,
                              })
                            }
                            className={`w-7 h-7 rounded-md border transition-transform cursor-pointer ${
                              selectedArea.color.toUpperCase() === swatch.hex.toUpperCase()
                                ? 'border-white scale-105'
                                : 'border-slate-700 hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Cor Principal
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={selectedArea.color}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, { color: e.target.value })
                              }
                              className="w-8 h-8 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                            />
                            <input
                              type="text"
                              value={selectedArea.color}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, { color: e.target.value })
                              }
                              className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100 uppercase"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Fundo da Área
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={
                                selectedArea.bgColor === 'transparent'
                                  ? '#000000'
                                  : selectedArea.bgColor
                              }
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, { bgColor: e.target.value })
                              }
                              className="w-8 h-8 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateArea(selectedArea.id, {
                                  bgColor:
                                    selectedArea.bgColor === 'transparent'
                                      ? '#000000'
                                      : 'transparent',
                                })
                              }
                              className={`flex-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                                selectedArea.bgColor === 'transparent'
                                  ? 'bg-slate-800 border-slate-700 text-slate-300'
                                  : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                              }`}
                            >
                              {selectedArea.bgColor === 'transparent' ? 'Transp.' : 'Limpar'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {selectedArea.lines === 2 && (
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Cor 2ª linha
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={selectedArea.subColor}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, { subColor: e.target.value })
                              }
                              className="w-8 h-8 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                            />
                            <input
                              type="text"
                              value={selectedArea.subColor}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, { subColor: e.target.value })
                              }
                              className="flex-1 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100 uppercase"
                            />
                          </div>
                        </div>
                      )}

                      {/* Shadow Toggle */}
                      <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-200">
                            Sombra por volta da fonte
                          </span>
                          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-950 border border-slate-800 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateArea(selectedArea.id, { shadowEnabled: false })
                              }
                              className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                                !selectedArea.shadowEnabled
                                  ? 'bg-slate-800 text-white'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              Não
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateArea(selectedArea.id, { shadowEnabled: true })
                              }
                              className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                                selectedArea.shadowEnabled
                                  ? 'bg-amber-500 text-slate-950 font-semibold'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              Sim
                            </button>
                          </div>
                        </div>
                        {selectedArea.shadowEnabled && (
                          <div>
                            <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                              <span>Intensidade</span>
                              <span className="font-mono tabular-nums">
                                {selectedArea.shadowBlur}px
                              </span>
                            </div>
                            <input
                              type="range"
                              min={2}
                              max={30}
                              value={selectedArea.shadowBlur}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, {
                                  shadowBlur: Number(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                            <span>Borda da Área</span>
                            <span className="font-mono tabular-nums">
                              {selectedArea.borderWidth}px
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={selectedArea.borderColor}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, { borderColor: e.target.value })
                              }
                              className="w-7 h-7 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                            />
                            <input
                              type="range"
                              min={0}
                              max={10}
                              value={selectedArea.borderWidth}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, {
                                  borderWidth: Number(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                            <span>Contorno Texto</span>
                            <span className="font-mono tabular-nums">
                              {selectedArea.strokeWidth}px
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={selectedArea.strokeColor}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, { strokeColor: e.target.value })
                              }
                              className="w-7 h-7 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                            />
                            <input
                              type="range"
                              min={0}
                              max={10}
                              value={selectedArea.strokeWidth}
                              onChange={(e) =>
                                onUpdateArea(selectedArea.id, {
                                  strokeWidth: Number(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}

        {/* TAB 4: CUSTOM FONTS & ASSIGNMENT */}
        {activeTab === 'fonts' && (
          <>
            {/* Upload Custom Font Dropzone */}
            <div className="space-y-2.5">
              <h2 className="text-xs font-semibold text-slate-200">
                Carregar Fonte do Computador
              </h2>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFont(true);
                }}
                onDragLeave={() => setIsDraggingFont(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFont(false);
                  handleFilesSelected(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border border-dashed rounded-xl p-5 text-center transition-colors cursor-pointer ${
                  isDraggingFont
                    ? 'border-amber-400 bg-amber-500/10'
                    : 'border-slate-700 bg-slate-900/60 hover:border-slate-500'
                }`}
              >
                <Upload className="w-6 h-6 text-amber-400 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-200">
                  Clique ou arraste arquivos de fonte aqui
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Formatos suportados: .ttf, .otf, .woff, .woff2 (FontFace API)
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".ttf,.otf,.woff,.woff2"
                  multiple
                  onChange={(e) => {
                    handleFilesSelected(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>

              {fontUploadStatus && (
                <p
                  className={`text-xs px-3 py-2 rounded-lg border ${
                    fontUploadStatus.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : fontUploadStatus.type === 'warning'
                        ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                        : 'bg-red-500/10 border-red-500/30 text-red-300'
                  }`}
                >
                  {fontUploadStatus.message}
                </p>
              )}

              {pendingDuplicateFonts.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/50 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-amber-200">
                          Fontes duplicadas detectadas ({pendingDuplicateFonts.length})
                        </p>
                        <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                          As fontes abaixo já existem no sistema. Deseja substituir pelas novas versões ou ignorar?
                        </p>
                      </div>
                    </div>
                  </div>

                  {pendingDuplicateFonts.length > 1 && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onResolveAllDuplicateFonts('replace')}
                        className="py-1.5 px-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold cursor-pointer"
                      >
                        Substituir Todas
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveAllDuplicateFonts('ignore')}
                        className="py-1.5 px-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium cursor-pointer"
                      >
                        Ignorar Todas
                      </button>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {pendingDuplicateFonts.map((dup) => (
                      <div
                        key={dup.id}
                        className="p-2 rounded-lg bg-slate-950/90 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-slate-100 truncate">
                            {dup.file.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            Já cadastrada como: {dup.existingFont.name}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onResolveDuplicateFont(dup.id, 'replace')}
                            className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold cursor-pointer"
                          >
                            Substituir
                          </button>
                          <button
                            type="button"
                            onClick={() => onResolveDuplicateFont(dup.id, 'ignore')}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer"
                          >
                            Ignorar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <hr className="border-slate-800/80" />

            {/* Per-layer Font Assignment */}
            <div className="space-y-3">
              <h2 className="text-xs font-semibold text-slate-200">
                Fontes Aplicadas por Camada
              </h2>
              {LAYER_ORDER.map((id) => {
                const layer = state.layers[id];
                return (
                  <div key={id} className="space-y-1">
                    <label className="block text-[11px] text-slate-400">{layer.label}</label>
                    <FontPicker
                      fonts={fonts}
                      value={layer.fontFamily}
                      onChange={(family) => onUpdateLayer(id, { fontFamily: family })}
                      onRemoveCustomFont={onRemoveCustomFont}
                      compact
                      ariaLabel={`Fonte da camada ${layer.label}`}
                    />
                  </div>
                );
              })}
            </div>

            <hr className="border-slate-800/80" />

            {/* Installed Font Catalog */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200">
                  Catálogo de Fontes ({filteredCatalogFonts.length}
                  {fontCatalogQuery.trim() ? ` de ${fonts.length}` : ''})
                </h2>
                <span className="text-[11px] text-slate-400">
                  Aplicar em: {LAYER_SHORT_NAMES[activeLayer]}
                </span>
              </div>

              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 focus-within:border-amber-500">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={fontCatalogQuery}
                  onChange={(e) => setFontCatalogQuery(e.target.value)}
                  placeholder="Pesquisar fonte no catálogo..."
                  className="flex-1 min-w-0 bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
                />
                {fontCatalogQuery && (
                  <button
                    type="button"
                    onClick={() => setFontCatalogQuery('')}
                    aria-label="Limpar pesquisa do catálogo"
                    className="text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {filteredCatalogFonts.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    Nenhuma fonte encontrada para "{fontCatalogQuery}".
                  </p>
                ) : (
                  filteredCatalogFonts.map((font) => {
                    const isAssigned = currentLayer.fontFamily === font.family;
                    const isExtraAssigned = (currentLayer.extraFonts ?? []).includes(font.family);
                    return (
                      <div
                        key={font.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border transition-colors ${
                          isAssigned
                            ? 'bg-amber-500/10 border-amber-500/50'
                            : isExtraAssigned
                              ? 'bg-sky-500/10 border-sky-500/40'
                              : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onUpdateLayer(activeLayer, { fontFamily: font.family })}
                          className="flex-1 text-left min-w-0 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
                            <span className="truncate">{font.name}</span>
                            {isExtraAssigned && !isAssigned && (
                              <span className="px-1.5 py-0.2 rounded bg-sky-500/20 text-[9px] text-sky-300 shrink-0">
                                Extra
                              </span>
                            )}
                          </div>
                          <div
                            className="text-base text-slate-100 truncate mt-0.5"
                            style={{ fontFamily: `"${font.family}", sans-serif` }}
                          >
                            404 DUQUES · BINGEN
                          </div>
                        </button>

                        {font.isCustom && (
                          <button
                            type="button"
                            onClick={() => onRemoveCustomFont(font)}
                            title="Remover fonte enviada"
                            className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-slate-800 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </>
        )}

        {/* TAB 4: COLORS & EFFECTS */}
        {activeTab === 'colors' && (
          <>
            {/* Custom Sign Background (Color, Transparent, or Image) */}
            <div className="space-y-3">
              <h2 className="text-xs font-semibold text-slate-200">
                Fundo do Letreiro (Cor ou Imagem)
              </h2>

              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                {(
                  [
                    { id: 'preset', label: 'Padrão' },
                    { id: 'transparent', label: 'Transp.' },
                    { id: 'color', label: 'Cor' },
                    { id: 'image', label: 'Imagem' },
                  ] as { id: BackgroundType; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onUpdateBackground({ type: item.id });
                      if (item.id === 'transparent') {
                        onChangeExportBackground('transparent');
                      } else if (item.id === 'preset') {
                        onChangeExportBackground('black');
                      }
                    }}
                    className={`py-1.5 px-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      state.background.type === item.id
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {state.background.type === 'color' && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {BG_COLOR_SWATCHES.map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.name}
                        onClick={() => onUpdateBackground({ color: swatch.hex })}
                        className={`w-7 h-7 rounded-md border transition-transform cursor-pointer ${
                          state.background.color.toUpperCase() === swatch.hex.toUpperCase()
                            ? 'border-amber-400 scale-105'
                            : 'border-slate-700 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={state.background.color}
                      onChange={(e) => onUpdateBackground({ color: e.target.value })}
                      className="w-9 h-8 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={state.background.color}
                      onChange={(e) => onUpdateBackground({ color: e.target.value })}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100 uppercase"
                    />
                  </div>
                </div>
              )}

              {state.background.type === 'image' && (
                <div className="space-y-3">
                  <input
                    ref={bgImageInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onUploadBackgroundImage(file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />

                  {state.background.imageUrl ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700">
                      <div className="flex items-center gap-2 min-w-0">
                        <ImageIcon className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="text-xs text-slate-200 truncate">
                          {state.background.imageName || 'Imagem carregada'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => bgImageInputRef.current?.click()}
                          className="px-2 py-1 rounded text-[11px] font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
                        >
                          Trocar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBackground({ imageUrl: null, imageName: null })
                          }
                          title="Remover imagem"
                          className="p-1 rounded text-slate-400 hover:text-red-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => bgImageInputRef.current?.click()}
                      className="w-full py-4 px-3 rounded-xl border border-dashed border-slate-700 hover:border-amber-500/60 bg-slate-900/60 text-center transition-colors cursor-pointer"
                    >
                      <ImageIcon className="w-5 h-5 text-amber-400 mx-auto mb-1.5" />
                      <div className="text-xs font-medium text-slate-200">
                        Escolher imagem de fundo
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        PNG, JPG ou WebP do computador
                      </div>
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Ajuste</label>
                      <select
                        value={state.background.imageFit}
                        onChange={(e) =>
                          onUpdateBackground({
                            imageFit: e.target.value as BackgroundImageFit,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                      >
                        <option value="cover">Preencher (Cover)</option>
                        <option value="contain">Ajustar inteiro</option>
                        <option value="stretch">Esticar 100%</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Cor de base
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={state.background.color}
                          onChange={(e) => onUpdateBackground({ color: e.target.value })}
                          className="w-8 h-8 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={state.background.color}
                          onChange={(e) => onUpdateBackground({ color: e.target.value })}
                          className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100 uppercase"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>Opacidade</span>
                        <span className="font-mono tabular-nums">
                          {state.background.imageOpacity}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={state.background.imageOpacity}
                        onChange={(e) =>
                          onUpdateBackground({ imageOpacity: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>Escurecer</span>
                        <span className="font-mono tabular-nums">
                          {state.background.overlayDarkness}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={85}
                        value={state.background.overlayDarkness}
                        onChange={(e) =>
                          onUpdateBackground({ overlayDarkness: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>
              )}

            </div>

            <hr className="border-slate-800/80" />

            {renderLayerSelectorPills()}

            {/* Active Layer Colors */}
            <div className="space-y-3 pt-1">
              <h2 className="text-xs font-semibold text-slate-200">
                Cores da Camada ({LAYER_SHORT_NAMES[activeLayer]})
              </h2>

              {/* LED Swatches */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {LED_COLOR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={swatch.name}
                    onClick={() => onUpdateLayer(activeLayer, { color: swatch.hex })}
                    className={`w-7 h-7 rounded-md border transition-transform cursor-pointer ${
                      currentLayer.color.toUpperCase() === swatch.hex.toUpperCase()
                        ? 'border-white scale-105'
                        : 'border-slate-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Cor do Texto</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={currentLayer.color}
                      onChange={(e) => onUpdateLayer(activeLayer, { color: e.target.value })}
                      className="w-8 h-8 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={currentLayer.color}
                      onChange={(e) => onUpdateLayer(activeLayer, { color: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100 uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Fundo da Caixa
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={
                        currentLayer.boxBgColor === 'transparent'
                          ? '#000000'
                          : currentLayer.boxBgColor
                      }
                      onChange={(e) => onUpdateLayer(activeLayer, { boxBgColor: e.target.value })}
                      className="w-8 h-8 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(activeLayer, {
                          boxBgColor:
                            currentLayer.boxBgColor === 'transparent' ? '#FFB000' : 'transparent',
                        })
                      }
                      className={`flex-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        currentLayer.boxBgColor === 'transparent'
                          ? 'bg-slate-800 border-slate-700 text-slate-300'
                          : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      }`}
                    >
                      {currentLayer.boxBgColor === 'transparent' ? 'Sem fundo' : 'Limpar'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Font Shadow Toggle (uses the same color selected for the font) */}
              <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-slate-200">
                      Sombra por volta da fonte
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Quando ativada, usa a mesma cor selecionada para a fonte
                    </div>
                  </div>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-950 border border-slate-800 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(activeLayer, { shadowEnabled: false })}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        !currentLayer.shadowEnabled
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Não
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(activeLayer, { shadowEnabled: true })}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        currentLayer.shadowEnabled
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full border border-black/30"
                        style={{ backgroundColor: currentLayer.color }}
                      />
                      <span>Sim</span>
                    </button>
                  </div>
                </div>

                {currentLayer.shadowEnabled && (
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Intensidade da Sombra</span>
                      <span className="font-mono tabular-nums">{currentLayer.shadowBlur}px</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={30}
                      value={currentLayer.shadowBlur}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer, { shadowBlur: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                )}
              </div>

              {/* Box Border & Text Stroke */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Borda da Caixa</span>
                    <span className="font-mono tabular-nums">
                      {currentLayer.boxBorderWidth}px
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={currentLayer.boxBorderColor}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer, { boxBorderColor: e.target.value })
                      }
                      className="w-7 h-7 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                    />
                    <input
                      type="range"
                      min={0}
                      max={10}
                      value={currentLayer.boxBorderWidth}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer, { boxBorderWidth: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Contorno do Texto</span>
                    <span className="font-mono tabular-nums">{currentLayer.strokeWidth}px</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={currentLayer.strokeColor}
                      onChange={(e) => onUpdateLayer(activeLayer, { strokeColor: e.target.value })}
                      className="w-7 h-7 rounded bg-slate-900 border border-slate-700 cursor-pointer shrink-0"
                    />
                    <input
                      type="range"
                      min={0}
                      max={12}
                      value={currentLayer.strokeWidth}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer, { strokeWidth: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              </div>
            </div>

            <hr className="border-slate-800/80" />

            {/* LED Panel Controls */}
            <div className="space-y-3">
              <h2 className="text-xs font-semibold text-slate-200">
                Efeitos de Matriz LED & Exportação
              </h2>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1.5">
                  Fundo do arquivo PNG exportado
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-900 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => onChangeExportBackground('black')}
                    className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      state.exportBackground === 'black'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Preto Sólido
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeExportBackground('transparent')}
                    className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      state.exportBackground === 'transparent'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Transparente
                  </button>
                </div>
              </div>

              <label className="flex items-center justify-between py-1 cursor-pointer">
                <div>
                  <div className="text-xs text-slate-200">Efeito Matriz de Pontos (LED Dots)</div>
                  <div className="text-[10px] text-slate-400">
                    Apenas visualização — exportação PNG mantém fontes sólidas sem cortes
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={state.led.dotMatrix}
                  onChange={(e) => onUpdateLed({ dotMatrix: e.target.checked })}
                  className="rounded border-slate-700 bg-slate-900 text-amber-500"
                />
              </label>

              {state.led.dotMatrix && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Tamanho do Ponto</span>
                      <span className="font-mono tabular-nums">{state.led.dotPitch}px</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={14}
                      value={state.led.dotPitch}
                      onChange={(e) => onUpdateLed({ dotPitch: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Espaço entre LEDs</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(state.led.dotGap * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={55}
                      value={Math.round(state.led.dotGap * 100)}
                      onChange={(e) => onUpdateLed({ dotGap: Number(e.target.value) / 100 })}
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Intensidade de Brilho (Glow)</span>
                  <span className="font-mono tabular-nums">{state.led.glowIntensity}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={28}
                  value={state.led.glowIntensity}
                  onChange={(e) => onUpdateLed({ glowIntensity: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              <label className="flex items-center justify-between py-1 cursor-pointer">
                <span className="text-xs text-slate-200">
                  Dividir área da linha à esquerda
                </span>
                <input
                  type="checkbox"
                  checked={state.led.showSplitArea}
                  onChange={(e) => onUpdateLed({ showSplitArea: e.target.checked })}
                  className="rounded border-slate-700 bg-slate-900 text-amber-500"
                />
              </label>

              {state.led.showSplitArea && (
                <label className="flex items-center justify-between py-1 cursor-pointer">
                  <span className="text-xs text-slate-300">Exibir linha divisória vertical</span>
                  <input
                    type="checkbox"
                    checked={state.led.showDividerLine}
                    onChange={(e) => onUpdateLed({ showDividerLine: e.target.checked })}
                    className="rounded border-slate-700 bg-slate-900 text-amber-500"
                  />
                </label>
              )}
            </div>
          </>
        )}

        {/* TAB 5: MULTI-IMAGE BATCH & ZIP EXPORT */}
        {activeTab === 'batch' && (
          <>
            {/* ZIP Package Name & Download */}
            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <FolderArchive className="w-4 h-4 text-amber-400" />
                  <span>Pacote ZIP para Exportação</span>
                </h2>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {batchItems.length} {batchItems.length === 1 ? 'imagem' : 'imagens'}
                </span>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Nome do arquivo .zip
                </label>
                <div className="flex items-center rounded-lg bg-slate-950 border border-slate-700 focus-within:border-amber-500 overflow-hidden">
                  <input
                    type="text"
                    value={zipFileName}
                    onChange={(e) => onChangeZipFileName(e.target.value)}
                    placeholder="ex: letreiros_linha_404"
                    className="flex-1 min-w-0 px-3 py-2 bg-transparent text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none"
                  />
                  <span className="px-2.5 py-2 bg-slate-900 text-xs font-mono text-slate-400 border-l border-slate-700">
                    .zip
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1 font-mono truncate">
                  Arquivo final: {sanitizeOutputFilename(zipFileName || 'letreiros_proton_bus', 'zip', 'letreiros_proton_bus')}
                </p>
              </div>

              <button
                type="button"
                disabled={isExportingZip || batchItems.length === 0}
                onClick={onExportZip}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition-colors cursor-pointer disabled:cursor-wait"
              >
                {isExportingZip ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FolderArchive className="w-4 h-4" />
                )}
                <span>
                  {isExportingZip
                    ? 'Compactando imagens PNG...'
                    : `Baixar Pacote ZIP (${batchItems.length} PNGs)`}
                </span>
              </button>
            </div>

            {/* Batch Creation & Style Sync Actions */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onDuplicateBatchItem(activeBatchId)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-amber-300 transition-colors cursor-pointer"
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                  <span>Duplicar Atual</span>
                </button>
                <button
                  type="button"
                  onClick={onAddFreshBatchItem}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Padrão</span>
                </button>
              </div>

              {batchItems.length > 1 && (
                <button
                  type="button"
                  onClick={onApplyStyleToAllBatch}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-slate-900/70 hover:bg-slate-800 border border-slate-800 text-[11px] font-medium text-slate-300 transition-colors cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Aplicar fonte/cores/resolução da atual em todas as imagens</span>
                </button>
              )}
            </div>

            <hr className="border-slate-800/80" />

            {/* Multi-Image Simultaneous Editor List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">
                  Editar Imagens & Nomes ({batchItems.length})
                </h3>
                <span className="text-[10px] text-slate-400">Salvo automaticamente</span>
              </div>

              <div className="space-y-2.5">
                {batchItems.map((item, idx) => {
                  const isCurrent = item.id === activeBatchId;
                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border space-y-2 transition-colors ${
                        isCurrent
                          ? 'bg-amber-500/8 border-amber-500/60'
                          : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectBatchItem(item.id)}
                          className="inline-flex items-center gap-1.5 text-left min-w-0 cursor-pointer"
                        >
                          {isCurrent ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          ) : (
                            <span className="w-3.5 h-3.5 rounded-full border border-slate-600 shrink-0" />
                          )}
                          <span
                            className={`text-xs font-semibold truncate ${
                              isCurrent ? 'text-amber-300' : 'text-slate-200'
                            }`}
                          >
                            Imagem {idx + 1} · {item.state.width}×{item.state.height}
                          </span>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={() => onSelectBatchItem(item.id)}
                              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-medium text-slate-200 cursor-pointer"
                            >
                              Abrir
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDuplicateBatchItem(item.id)}
                            title="Duplicar esta imagem"
                            className="p-1 rounded text-slate-400 hover:text-amber-300 hover:bg-slate-800 cursor-pointer"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                          </button>
                          {batchItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onRemoveBatchItem(item.id)}
                              title="Remover imagem do lote"
                              className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Saved Filename */}
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">
                          Nome salvo no ZIP
                        </label>
                        <div className="flex items-center rounded-md bg-slate-950 border border-slate-700 focus-within:border-amber-500 overflow-hidden">
                          <input
                            type="text"
                            value={item.fileName}
                            onChange={(e) => onUpdateBatchItemName(item.id, e.target.value)}
                            placeholder={`letreiro_${idx + 1}`}
                            className="flex-1 min-w-0 px-2 py-1 bg-transparent text-xs font-mono text-slate-100 focus:outline-none"
                          />
                          <span className="px-1.5 py-1 bg-slate-900 text-[10px] font-mono text-slate-400 border-l border-slate-700">
                            .png
                          </span>
                        </div>
                      </div>

                      {/* Inline Text Fields for Bulk Editing */}
                      <div className="grid grid-cols-3 gap-1.5">
                        {item.state.layers.lineNumber.enabled && (
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">
                              Linha
                            </label>
                            <input
                              type="text"
                              value={item.state.layers.lineNumber.text}
                              onChange={(e) =>
                                onUpdateBatchItemLayerText(item.id, 'lineNumber', e.target.value)
                              }
                              className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                            />
                          </div>
                        )}
                        <div className={item.state.layers.lineNumber.enabled ? 'col-span-2' : 'col-span-3'}>
                          <label className="block text-[10px] text-slate-500 mb-0.5">
                            Destino Principal
                          </label>
                          <input
                            type="text"
                            value={item.state.layers.mainText.text}
                            onChange={(e) =>
                              onUpdateBatchItemLayerText(item.id, 'mainText', e.target.value)
                            }
                            className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      </div>

                      {item.state.layers.subText.enabled && (
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">
                            Texto Secundário / Via
                          </label>
                          <input
                            type="text"
                            value={item.state.layers.subText.text}
                            onChange={(e) =>
                              onUpdateBatchItemLayerText(item.id, 'subText', e.target.value)
                            }
                            className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {exportHistory.length > 0 && (
              <>
                <hr className="border-slate-800/80" />
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-200">
                      Histórico de Exportações ({exportHistory.length})
                    </h3>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {exportHistory.slice(0, 15).map((rec, idx) => {
                      const sizeKb = Math.max(1, Math.round((rec.file_size_bytes || 0) / 1024));
                      const dateStr = rec.created_at
                        ? new Date(rec.created_at).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Agora';
                      return (
                        <div
                          key={`${rec.id ?? rec.output_filename}-${idx}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-slate-200 truncate">
                              {rec.output_filename}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {rec.width}×{rec.height} · {sizeKb} KB
                            </div>
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                            {dateStr}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
