import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, Search, Trash2, Type, X } from 'lucide-react';
import { FontOption, FontTextRule, MultiFontMode } from '../types/sign';
import { resolveCustomCharFonts } from '../utils/canvasRenderer';

interface FontPickerProps {
  fonts: FontOption[];
  value: string;
  onChange: (family: string) => void;
  onRemoveCustomFont?: (font: FontOption) => void;
  placeholder?: string;
  excludeFamilies?: string[];
  compact?: boolean;
  ariaLabel?: string;
}

export function FontPicker({
  fonts,
  value,
  onChange,
  onRemoveCustomFont,
  placeholder = 'Selecionar fonte...',
  excludeFamilies = [],
  compact = false,
  ariaLabel,
}: FontPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedFont = useMemo(
    () => fonts.find((f) => f.family === value),
    [fonts, value]
  );

  const filteredFonts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fonts.filter((f) => {
      if (excludeFamilies.includes(f.family) && f.family !== value) {
        return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.family.toLowerCase().includes(q) ||
        (f.fileName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [fonts, query, excludeFamilies, value]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      setQuery('');
      window.setTimeout(() => searchInputRef.current?.focus(), 20);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={ariaLabel}
          aria-expanded={open}
          onClick={handleToggle}
          className={`flex-1 min-w-0 flex items-center justify-between gap-2 rounded-lg bg-slate-900 border transition-colors text-left cursor-pointer ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-2.5 py-2 text-xs'
          } ${
            open
              ? 'border-amber-500 text-slate-100'
              : 'border-slate-700 hover:border-slate-600 text-slate-100'
          }`}
        >
          <div className="min-w-0 flex-1 flex items-center gap-2">
            <span className="truncate font-medium">
              {selectedFont ? selectedFont.name : value || placeholder}
            </span>
            {selectedFont?.isCustom && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-[10px] text-amber-300 shrink-0">
                Enviada
              </span>
            )}
          </div>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
              open ? 'rotate-180 text-amber-400' : ''
            }`}
          />
        </button>

        {selectedFont?.isCustom && onRemoveCustomFont && (
          <button
            type="button"
            onClick={() => onRemoveCustomFont(selectedFont)}
            title={`Excluir fonte "${selectedFont.name}"`}
            aria-label={`Excluir fonte ${selectedFont.name}`}
            className={`rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/40 shrink-0 cursor-pointer ${
              compact ? 'p-1.5' : 'p-2'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="rounded-lg bg-slate-950 border border-slate-700 p-2 space-y-2 shadow-lg">
          <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-md bg-slate-900 border border-slate-800 focus-within:border-amber-500">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pesquisar fonte pelo nome..."
              className="flex-1 min-w-0 bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Limpar pesquisa"
                className="text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
            {filteredFonts.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-slate-400">
                Nenhuma fonte encontrada para "{query}".
              </p>
            ) : (
              filteredFonts.map((f) => {
                const isSelected = f.family === value;
                return (
                  <div
                    key={f.id}
                    className={`w-full flex items-center justify-between gap-1.5 rounded-md transition-colors ${
                      isSelected
                        ? 'bg-amber-500/15 border border-amber-500/50 text-amber-300'
                        : 'border border-transparent hover:bg-slate-900 text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onChange(f.family);
                        setOpen(false);
                        setQuery('');
                      }}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-left cursor-pointer"
                    >
                      <div className="text-[11px] font-medium truncate">{f.name}</div>
                      <div
                        className="text-xs text-slate-400 truncate"
                        style={{ fontFamily: `"${f.family}", sans-serif` }}
                      >
                        404 CENTRO · VIA 1
                      </div>
                    </button>
                    <div className="flex items-center gap-1 pr-1.5 shrink-0">
                      {isSelected && (
                        <span className="text-[10px] font-semibold text-amber-400">
                          Ativa
                        </span>
                      )}
                      {f.isCustom && onRemoveCustomFont && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveCustomFont(f);
                          }}
                          title={`Excluir fonte "${f.name}"`}
                          aria-label={`Excluir fonte ${f.name}`}
                          className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export interface MultiFontPatch {
  extraFonts?: string[];
  multiFontMode?: MultiFontMode;
  fontTextRules?: FontTextRule[];
}

interface MultiFontControlsProps {
  fonts: FontOption[];
  primaryFont: string;
  extraFonts: string[];
  multiFontMode: MultiFontMode;
  fontTextRules: FontTextRule[];
  sampleText: string;
  onChange: (patch: MultiFontPatch) => void;
  onRemoveCustomFont?: (font: FontOption) => void;
}

const MULTI_FONT_MODES: { value: MultiFontMode; label: string; hint: string }[] = [
  {
    value: 'custom',
    label: 'Selecionar texto por fonte',
    hint: 'Clique nas palavras ou selecione um trecho do texto para escolher onde cada fonte será aplicada.',
  },
  {
    value: 'fallback',
    label: 'Fallback (símbolos/acentos)',
    hint: 'Usa a Fonte 1 e recorre às fontes extras quando faltar algum caractere.',
  },
  {
    value: 'first-word',
    label: '1ª palavra + restante',
    hint: 'A primeira palavra usa a Fonte 1; o restante do texto usa a Fonte 2.',
  },
  {
    value: 'numbers',
    label: 'Números na Fonte 2',
    hint: 'Dígitos (0-9) usam a Fonte 2 e letras continuam na Fonte 1.',
  },
  {
    value: 'alternate-words',
    label: 'Alternar por palavra',
    hint: 'Cada palavra alterna entre as fontes selecionadas na ordem.',
  },
];

const FONT_SLOT_STYLES = [
  {
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
    chipActive: 'bg-amber-500 text-slate-950 border-amber-400',
    wordActive: 'bg-amber-500/15 border-amber-500/60 text-amber-200',
  },
  {
    badge: 'bg-sky-500/20 text-sky-300 border-sky-500/50',
    chipActive: 'bg-sky-500 text-slate-950 border-sky-400',
    wordActive: 'bg-sky-500/15 border-sky-500/60 text-sky-200',
  },
  {
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
    chipActive: 'bg-emerald-500 text-slate-950 border-emerald-400',
    wordActive: 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200',
  },
  {
    badge: 'bg-violet-500/20 text-violet-300 border-violet-500/50',
    chipActive: 'bg-violet-500 text-slate-950 border-violet-400',
    wordActive: 'bg-violet-500/15 border-violet-500/60 text-violet-200',
  },
  {
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
    chipActive: 'bg-rose-500 text-slate-950 border-rose-400',
    wordActive: 'bg-rose-500/15 border-rose-500/60 text-rose-200',
  },
];

interface WordTokenInfo {
  text: string;
  start: number;
  end: number;
  wordOccurrence: number;
  totalWordOccurrences: number;
}

function tokenizeSampleText(sampleText: string): WordTokenInfo[] {
  const rawTokens: { text: string; start: number; end: number }[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(sampleText)) !== null) {
    rawTokens.push({
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  const totals = new Map<string, number>();
  for (const t of rawTokens) {
    const key = t.text.toLowerCase();
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }

  const seen = new Map<string, number>();
  return rawTokens.map((t) => {
    const key = t.text.toLowerCase();
    const occ = seen.get(key) ?? 0;
    seen.set(key, occ + 1);
    return {
      ...t,
      wordOccurrence: occ,
      totalWordOccurrences: totals.get(key) ?? 1,
    };
  });
}

function countSubstringOccurrences(
  source: string,
  target: string
): { total: number; indexAt: Map<number, number> } {
  const indexAt = new Map<number, number>();
  const lowerSrc = source.toLowerCase();
  const needle = target.toLowerCase();
  if (!needle) return { total: 0, indexAt };

  let pos = 0;
  let count = 0;
  while (pos <= lowerSrc.length - needle.length) {
    const idx = lowerSrc.indexOf(needle, pos);
    if (idx === -1) break;
    indexAt.set(idx, count);
    count++;
    pos = idx + 1;
  }
  return { total: count, indexAt };
}

export function MultiFontControls({
  fonts,
  primaryFont,
  extraFonts,
  multiFontMode,
  fontTextRules,
  sampleText,
  onChange,
  onRemoveCustomFont,
}: MultiFontControlsProps) {
  const [adding, setAdding] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [activeBrushFamily, setActiveBrushFamily] = useState<string>(
    extraFonts[0] ?? primaryFont
  );
  const [manualTextInput, setManualTextInput] = useState('');
  const [selectedSlice, setSelectedSlice] = useState<{
    text: string;
    start: number;
    end: number;
  } | null>(null);
  const selectableTextRef = useRef<HTMLInputElement | null>(null);

  const allSelectedFonts = useMemo(
    () => [primaryFont, ...extraFonts.filter((f) => f && f !== primaryFont)],
    [primaryFont, extraFonts]
  );

  // Keep active brush valid when fonts are added/removed
  useEffect(() => {
    if (extraFonts.length === 0) {
      setActiveBrushFamily(primaryFont);
      return;
    }
    if (!allSelectedFonts.includes(activeBrushFamily)) {
      setActiveBrushFamily(extraFonts[0]);
    } else if (activeBrushFamily === primaryFont && extraFonts.length > 0) {
      // keep user choice if explicitly set to primary; no forced switch
    }
  }, [allSelectedFonts, activeBrushFamily, extraFonts, primaryFont]);

  const usedSet = useMemo(
    () => new Set([primaryFont, ...extraFonts]),
    [primaryFont, extraFonts]
  );

  const availableToAdd = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    return fonts.filter((f) => {
      if (usedSet.has(f.family)) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.family.toLowerCase().includes(q) ||
        (f.fileName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [fonts, usedSet, addSearch]);

  const activeModeMeta =
    MULTI_FONT_MODES.find((m) => m.value === multiFontMode) ?? MULTI_FONT_MODES[0];

  const normalizedSample = useMemo(
    () => sampleText.replace(/\r?\n/g, ' '),
    [sampleText]
  );

  const wordTokens = useMemo(
    () => tokenizeSampleText(normalizedSample),
    [normalizedSample]
  );

  const charFonts = useMemo(
    () =>
      resolveCustomCharFonts(
        normalizedSample,
        primaryFont,
        extraFonts,
        fontTextRules
      ),
    [normalizedSample, primaryFont, extraFonts, fontTextRules]
  );

  const getFontSlotIndex = (family: string): number => {
    const idx = allSelectedFonts.indexOf(family);
    return idx >= 0 ? idx : 0;
  };

  const getFontShortLabel = (family: string): string =>
    `F${getFontSlotIndex(family) + 1}`;

  const getFontName = (family: string): string =>
    fonts.find((f) => f.family === family)?.name ?? family;

  const getSlotStyle = (slotIdx: number) =>
    FONT_SLOT_STYLES[slotIdx % FONT_SLOT_STYLES.length];

  const handleAddExtraFont = (family: string) => {
    const nextExtras = [...extraFonts, family];
    const shouldDefaultToCustom = extraFonts.length === 0 && multiFontMode === 'fallback';
    onChange({
      extraFonts: nextExtras,
      ...(shouldDefaultToCustom ? { multiFontMode: 'custom' } : {}),
    });
    setActiveBrushFamily(family);
    setAdding(false);
    setAddSearch('');
  };

  const handleRemoveExtraFont = (family: string) => {
    const nextExtras = extraFonts.filter((f) => f !== family);
    const nextRules = fontTextRules.filter((r) => r.fontFamily !== family);
    onChange({
      extraFonts: nextExtras,
      fontTextRules: nextRules,
    });
    if (activeBrushFamily === family) {
      setActiveBrushFamily(nextExtras[0] ?? primaryFont);
    }
  };

  const handleWordClick = (token: WordTokenInfo) => {
    // Determine the dominant font currently on this word token
    const currentWordFont = charFonts[token.start] ?? primaryFont;
    const tokenLower = token.text.toLowerCase();

    // Remove any existing rule that matches this exact token (either word-level or same-occurrence)
    const strippedRules = fontTextRules.filter((r) => {
      if (r.text.toLowerCase() !== tokenLower) return true;
      if (r.occurrence !== undefined) {
        return r.occurrence !== token.wordOccurrence;
      }
      return false;
    });

    // If brush is F1 OR word already uses the active brush, clicking clears it back to F1
    if (activeBrushFamily === primaryFont || currentWordFont === activeBrushFamily) {
      onChange({ fontTextRules: strippedRules });
      return;
    }

    const newRule: FontTextRule = {
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fontFamily: activeBrushFamily,
      text: token.text,
      matchType: 'word',
      ...(token.totalWordOccurrences > 1 ? { occurrence: token.wordOccurrence } : {}),
    };

    onChange({ fontTextRules: [...strippedRules, newRule] });
  };

  const handleCaptureSelection = () => {
    const el = selectableTextRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end <= start) {
      setSelectedSlice(null);
      return;
    }
    const rawSlice = normalizedSample.slice(start, end);
    if (!rawSlice.trim()) {
      setSelectedSlice(null);
      return;
    }
    setSelectedSlice({ text: rawSlice, start, end });
  };

  const handleApplySelection = () => {
    if (!selectedSlice) return;
    const targetFamily =
      activeBrushFamily === primaryFont ? extraFonts[0] : activeBrushFamily;
    if (!targetFamily) return;

    const { total, indexAt } = countSubstringOccurrences(
      normalizedSample,
      selectedSlice.text
    );
    const occ = total > 1 ? indexAt.get(selectedSlice.start) : undefined;

    const cleanedRules = fontTextRules.filter((r) => {
      if (r.text.toLowerCase() !== selectedSlice.text.toLowerCase()) return true;
      if (occ !== undefined && r.occurrence !== undefined) {
        return r.occurrence !== occ;
      }
      if (occ === undefined && r.occurrence === undefined) {
        return false;
      }
      return true;
    });

    const newRule: FontTextRule = {
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fontFamily: targetFamily,
      text: selectedSlice.text,
      matchType: 'substring',
      ...(occ !== undefined ? { occurrence: occ } : {}),
    };

    onChange({ fontTextRules: [...cleanedRules, newRule] });
    setSelectedSlice(null);
  };

  const handleAddManualTextRule = () => {
    const trimmed = manualTextInput.trim();
    if (!trimmed) return;
    const targetFamily =
      activeBrushFamily === primaryFont ? extraFonts[0] : activeBrushFamily;
    if (!targetFamily) return;

    const parts = trimmed
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    if (parts.length === 0) return;

    const nextRules = [...fontTextRules];
    for (const part of parts) {
      const existingIdx = nextRules.findIndex(
        (r) => r.text.toLowerCase() === part.toLowerCase() && r.occurrence === undefined
      );
      const rule: FontTextRule = {
        id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fontFamily: targetFamily,
        text: part,
        matchType: 'substring',
      };
      if (existingIdx >= 0) {
        nextRules[existingIdx] = rule;
      } else {
        nextRules.push(rule);
      }
    }

    onChange({ fontTextRules: nextRules });
    setManualTextInput('');
  };

  const targetBrushForExtra =
    activeBrushFamily === primaryFont ? extraFonts[0] : activeBrushFamily;

  return (
    <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-slate-300">
          Fontes no mesmo texto ({1 + extraFonts.length})
        </span>
        <div className="flex items-center gap-2.5">
          {extraFonts.length > 0 && (
            <button
              type="button"
              onClick={() => onChange({ extraFonts: [], fontTextRules: [] })}
              title="Remover todas as fontes extras adicionadas neste texto"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-red-300 hover:text-red-200 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Limpar extras</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAdding((prev) => !prev);
              setAddSearch('');
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
          >
            {adding ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            <span>{adding ? 'Fechar' : 'Adicionar fonte'}</span>
          </button>
        </div>
      </div>

      {extraFonts.length > 0 && (
        <div className="space-y-2">
          {/* Mode selector */}
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">
              Como aplicar as fontes no texto
            </label>
            <select
              value={multiFontMode}
              onChange={(e) => onChange({ multiFontMode: e.target.value as MultiFontMode })}
              className="w-full px-2 py-1.5 rounded-md bg-slate-950 border border-slate-700 text-[11px] text-slate-100 focus:outline-none focus:border-amber-500"
            >
              {MULTI_FONT_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
              {activeModeMeta.hint}
            </p>
          </div>

          {/* Extra font cards */}
          <div className="space-y-1.5">
            {extraFonts.map((fam, idx) => {
              const slotStyle = getSlotStyle(idx + 1);
              const rulesForFont = fontTextRules.filter((r) => r.fontFamily === fam);
              const isActiveBrush = activeBrushFamily === fam;

              return (
                <div
                  key={`${fam}-${idx}`}
                  className={`rounded-md bg-slate-950 border p-2 space-y-1.5 transition-colors ${
                    multiFontMode === 'custom' && isActiveBrush
                      ? 'border-sky-500/60'
                      : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveBrushFamily(fam)}
                      className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
                    >
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold shrink-0 ${slotStyle.badge}`}
                      >
                        F{idx + 2}
                      </span>
                      <span
                        className="text-xs text-slate-100 truncate"
                        style={{ fontFamily: `"${fam}", sans-serif` }}
                      >
                        {getFontName(fam)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveExtraFont(fam)}
                      title="Excluir esta fonte do texto"
                      aria-label={`Excluir ${getFontName(fam)} do texto`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] font-medium text-slate-300 hover:text-red-300 hover:border-red-500/40 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Excluir</span>
                    </button>
                  </div>

                  {multiFontMode === 'custom' && rulesForFont.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {rulesForFont.map((rule) => (
                        <span
                          key={rule.id}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] ${slotStyle.badge}`}
                        >
                          <span className="truncate max-w-[140px]">"{rule.text}"</span>
                          <button
                            type="button"
                            onClick={() =>
                              onChange({
                                fontTextRules: fontTextRules.filter((r) => r.id !== rule.id),
                              })
                            }
                            aria-label={`Remover trecho ${rule.text}`}
                            className="hover:text-white cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Interactive text-to-font assignment when in 'custom' mode */}
          {multiFontMode === 'custom' && (
            <div className="p-2.5 rounded-lg bg-slate-950/90 border border-slate-800 space-y-2.5">
              {/* Brush selector */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300">
                    <Type className="w-3 h-3 text-amber-400" />
                    <span>1. Escolha a fonte para aplicar:</span>
                  </span>
                  {fontTextRules.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChange({ fontTextRules: [] })}
                      className="text-[10px] text-slate-400 hover:text-red-300 cursor-pointer"
                    >
                      Limpar seleções
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {allSelectedFonts.map((fam, idx) => {
                    const isSelected = activeBrushFamily === fam;
                    const slotStyle = getSlotStyle(idx);
                    return (
                      <button
                        key={`brush-${fam}`}
                        type="button"
                        onClick={() => setActiveBrushFamily(fam)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-medium transition-colors cursor-pointer max-w-full ${
                          isSelected
                            ? slotStyle.chipActive
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span className="font-mono font-bold">
                          F{idx + 1}
                        </span>
                        <span className="truncate max-w-[115px]">
                          {idx === 0 ? `${getFontName(fam)} (Padrão)` : getFontName(fam)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Word-level interactive selector */}
              <div className="space-y-1">
                <span className="block text-[10px] text-slate-400">
                  2. Clique nas palavras do texto para aplicar{' '}
                  <strong className="text-slate-200">
                    {getFontShortLabel(activeBrushFamily)}
                  </strong>
                  :
                </span>
                {wordTokens.length === 0 ? (
                  <p className="text-[11px] text-slate-500 italic">
                    Digite um texto acima para selecionar as palavras.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 p-2 rounded-md bg-slate-900 border border-slate-800">
                    {wordTokens.map((token) => {
                      const assignedFam = charFonts[token.start] ?? primaryFont;
                      const slotIdx = getFontSlotIndex(assignedFam);
                      const slotStyle = getSlotStyle(slotIdx);
                      const isExtra = assignedFam !== primaryFont;

                      return (
                        <button
                          key={`${token.start}-${token.text}`}
                          type="button"
                          onClick={() => handleWordClick(token)}
                          title={
                            isExtra
                              ? `Usando ${getFontShortLabel(assignedFam)} (${getFontName(assignedFam)}). Clique para alterar.`
                              : `Clique para aplicar ${getFontShortLabel(activeBrushFamily)}`
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-xs transition-colors cursor-pointer ${
                            isExtra
                              ? slotStyle.wordActive
                              : 'bg-slate-950 border-slate-700 text-slate-200 hover:border-slate-500'
                          }`}
                        >
                          <span style={{ fontFamily: `"${assignedFam}", sans-serif` }}>
                            {token.text}
                          </span>
                          <span
                            className={`text-[9px] font-mono px-1 rounded ${
                              isExtra ? slotStyle.badge : 'text-slate-500'
                            }`}
                          >
                            F{slotIdx + 1}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Exact substring / character range selection */}
              {normalizedSample.trim().length > 0 && targetBrushForExtra && (
                <div className="space-y-1">
                  <span className="block text-[10px] text-slate-400">
                    Ou selecione com o mouse qualquer parte/letra do texto:
                  </span>
                  <input
                    ref={selectableTextRef}
                    type="text"
                    readOnly
                    value={normalizedSample}
                    onSelect={handleCaptureSelection}
                    onMouseUp={handleCaptureSelection}
                    onKeyUp={handleCaptureSelection}
                    aria-label="Selecione um trecho do texto para aplicar a fonte"
                    className="w-full px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-xs text-slate-100 select-text focus:outline-none focus:border-amber-500"
                  />
                  {selectedSlice && (
                    <button
                      type="button"
                      onClick={handleApplySelection}
                      className="w-full py-1.5 px-2.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-semibold transition-colors cursor-pointer truncate"
                    >
                      Aplicar {getFontShortLabel(targetBrushForExtra)} no trecho "{selectedSlice.text}"
                    </button>
                  )}
                </div>
              )}

              {/* Manual snippet input */}
              {targetBrushForExtra && (
                <div className="space-y-1">
                  <span className="block text-[10px] text-slate-400">
                    Ou digite o texto para aplicar {getFontShortLabel(targetBrushForExtra)} ({getFontName(targetBrushForExtra)}):
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={manualTextInput}
                      onChange={(e) => setManualTextInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddManualTextRule();
                        }
                      }}
                      placeholder="Ex: VIA, 404, TERMINAL"
                      className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      disabled={!manualTextInput.trim()}
                      onClick={handleAddManualTextRule}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-[11px] font-semibold text-amber-300 cursor-pointer disabled:cursor-not-allowed shrink-0"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {adding && (
        <div className="rounded-md bg-slate-950 border border-slate-700 p-2 space-y-1.5">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-900 border border-slate-800 focus-within:border-amber-500">
            <Search className="w-3 h-3 text-slate-400 shrink-0" />
            <input
              type="text"
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
              placeholder="Pesquisar fonte adicional..."
              className="flex-1 min-w-0 bg-transparent text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none"
              autoFocus
            />
          </div>
          <div className="max-h-36 overflow-y-auto space-y-1">
            {availableToAdd.length === 0 ? (
              <p className="py-2 text-center text-[11px] text-slate-400">
                Nenhuma fonte disponível encontrada.
              </p>
            ) : (
              availableToAdd.map((f) => (
                <div
                  key={f.id}
                  className="w-full flex items-center justify-between gap-1 rounded hover:bg-slate-900"
                >
                  <button
                    type="button"
                    onClick={() => handleAddExtraFont(f.family)}
                    className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2 py-1.5 text-left cursor-pointer"
                  >
                    <span className="text-[11px] text-slate-200 truncate">{f.name}</span>
                    <span
                      className="text-[11px] text-slate-400 truncate max-w-[100px]"
                      style={{ fontFamily: `"${f.family}", sans-serif` }}
                    >
                      ABC 123
                    </span>
                  </button>
                  {f.isCustom && onRemoveCustomFont && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveCustomFont(f);
                      }}
                      title={`Excluir fonte "${f.name}"`}
                      aria-label={`Excluir fonte ${f.name}`}
                      className="p-1 mr-1 rounded text-slate-400 hover:text-red-400 hover:bg-slate-800 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
