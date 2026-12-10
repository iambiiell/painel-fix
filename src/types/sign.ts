export type ResolutionPresetId = '1024x512' | '1024x256' | '512x256' | '512x128' | 'custom';

export type SignMode = 'led' | 'petropolis';

export type PreviewMode = 'realistic' | 'clean';

export type ExportBackground = 'black' | 'transparent';

export type BackgroundType = 'preset' | 'transparent' | 'color' | 'image';

export type BackgroundImageFit = 'cover' | 'contain' | 'stretch';

export interface CustomBackgroundConfig {
  type: BackgroundType;
  color: string;
  imageUrl: string | null;
  imageName: string | null;
  imageFit: BackgroundImageFit;
  imageOpacity: number; // 10 to 100
  overlayDarkness: number; // 0 to 85
  keepPetropolisDividers: boolean;
}

export type TextLayerId = 'lineNumber' | 'mainText' | 'subText' | 'auxText';

export type TextAlign = 'left' | 'center' | 'right';

export type FontWeightOption = '400' | '600' | '700' | '800' | '900';

export type MultiFontMode = 'custom' | 'fallback' | 'first-word' | 'numbers' | 'alternate-words';

export interface FontTextRule {
  id: string;
  fontFamily: string;
  text: string;
  matchType?: 'word' | 'substring';
  occurrence?: number;
}

export interface TextLayerConfig {
  id: TextLayerId;
  label: string;
  enabled: boolean;
  text: string;
  phases: string[];
  fontFamily: string;
  extraFonts?: string[];
  multiFontMode?: MultiFontMode;
  fontTextRules?: FontTextRule[];
  fontWeight: FontWeightOption;
  italic: boolean;
  uppercase: boolean;
  fontSize: number;
  letterSpacing: number;
  scaleX: number; // 50 to 150 (%)
  autoFit: boolean;
  x: number;
  y: number;
  align: TextAlign;
  color: string;
  boxBgColor: string; // 'transparent' or hex
  boxBorderColor: string;
  boxBorderWidth: number;
  boxPaddingX: number;
  boxPaddingY: number;
  boxRadius: number;
  strokeColor: string;
  strokeWidth: number;
  shadowEnabled: boolean;
  shadowBlur: number;
}

export interface LedConfig {
  bgColor: string;
  dotMatrix: boolean;
  dotPitch: number; // 4 to 14 px
  dotGap: number; // 0.15 to 0.55
  glowIntensity: number; // 0 to 30
  showSplitArea: boolean;
  splitRatio: number; // 0.18 to 0.38
  showDividerLine: boolean;
  dividerColor: string;
}

export interface PetropolisConfig {
  leftWidthRatio: number; // 0.18 to 0.42
  topRowRatio: number; // 0.45 to 0.78
  leftBgColor: string;
  rightTopBgColor: string;
  rightBottomBgColor: string;
  dividerColor: string;
  dividerWidth: number;
  outerBorderColor: string;
  outerBorderWidth: number;
  autoContrastLine: boolean;
}

export interface AnimationConfig {
  mode: 'static' | 'phases' | 'scroll';
  playing: boolean;
  phaseIntervalMs: number;
  scrollSpeed: number;
  scrollTarget: 'mainText' | 'subText' | 'both';
}

export interface ScrollPanelItem {
  id: string;
  mainText: string;
  subText: string;
}

export type VerticalAlign = 'top' | 'middle' | 'bottom';

export interface SelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SignArea {
  id: string;
  name: string;
  enabled: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  bgColor: string; // 'transparent' or hex
  borderColor: string;
  borderWidth: number;
  paddingX: number;
  paddingY: number;
  lines: 1 | 2;
  mainText: string;
  subText: string;
  uppercase: boolean;
  fontFamily: string;
  extraFonts?: string[];
  multiFontMode?: MultiFontMode;
  fontTextRules?: FontTextRule[];
  fontWeight: FontWeightOption;
  italic: boolean;
  fontSize: number;
  subFontFamily: string;
  subFontWeight: FontWeightOption;
  subFontSize: number;
  letterSpacing: number;
  scaleX: number; // 50 to 150 (%)
  autoFit: boolean;
  align: TextAlign;
  verticalAlign: VerticalAlign;
  color: string;
  subColor: string;
  strokeColor: string;
  strokeWidth: number;
  shadowEnabled: boolean;
  shadowBlur: number;
}

export interface DuplicateFontCandidate {
  id: string;
  file: File;
  displayName: string;
  existingFont: FontOption;
}

export interface SignState {
  resolutionPreset: ResolutionPresetId;
  width: number;
  height: number;
  mode: SignMode;
  presetId?: string;
  itineraryLines: 1 | 2;
  previewMode: PreviewMode;
  exportBackground: ExportBackground;
  background: CustomBackgroundConfig;
  showGuides: boolean;
  led: LedConfig;
  petropolis: PetropolisConfig;
  layers: Record<TextLayerId, TextLayerConfig>;
  scrollPanels: ScrollPanelItem[];
  areas: SignArea[];
  animation: AnimationConfig;
  schemaVersion?: number;
}

export interface FontOption {
  id: string;
  name: string;
  family: string;
  category: 'led' | 'condensed' | 'bold' | 'custom';
  isCustom?: boolean;
  fileName?: string;
  sourceType?: string;
  fileFormat?: string | null;
  storageUrl?: string | null;
  isActive?: boolean;
}

export interface PetropolisCompanyPreset {
  id: string;
  name: string;
  color: string;
  textColor: string;
  sampleLine: string;
  sampleMain: string;
  sampleSub: string;
}

export interface SignPreset {
  id: string;
  name: string;
  description: string;
  mode: SignMode;
  isBuiltin?: boolean;
  isCustom?: boolean;
  configJson?: Record<string, unknown>;
  apply: (currentWidth: number, currentHeight: number) => Partial<SignState>;
}

export interface ExportProfile {
  id: string;
  name: string;
  isBuiltin?: boolean;
  createdAt: number;
  snapshot: {
    resolutionPreset: ResolutionPresetId;
    width: number;
    height: number;
    mode: SignMode;
    itineraryLines: 1 | 2;
    exportBackground: ExportBackground;
    background: CustomBackgroundConfig;
    led: LedConfig;
    petropolis: PetropolisConfig;
    layers: Record<TextLayerId, TextLayerConfig>;
    areas?: SignArea[];
  };
}

export interface BatchSignItem {
  id: string;
  fileName: string;
  hasCustomFileName?: boolean;
  state: SignState;
  updatedAt: number;
}

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error';

export interface DbPresetRecord {
  id: string;
  name: string;
  description: string;
  sign_mode: SignMode;
  config_json: Record<string, unknown>;
  is_builtin: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface DbFontRecord {
  id: string;
  name: string;
  font_family: string;
  category: string;
  source_type: string;
  file_format: string | null;
  storage_url: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface DbSignRecord {
  id: string;
  title: string;
  line_number: string;
  primary_destination: string;
  secondary_route: string;
  auxiliary_text: string;
  sign_mode: SignMode;
  preset_id: string | null;
  canvas_width: number;
  canvas_height: number;
  transparent_bg: boolean;
  state_json: Partial<SignState> & {
    fileName?: string;
    hasCustomFileName?: boolean;
    updatedAt?: number;
  };
  created_at?: string;
  updated_at?: string;
}

export interface DbExportRecord {
  id?: number | string;
  sign_id: string | null;
  output_filename: string;
  width: number;
  height: number;
  file_size_bytes: number;
  metadata_json: Record<string, unknown>;
  created_at?: string;
}

export interface ExportArtifactSummary {
  format: 'png' | 'zip';
  outputFilename: string;
  width: number;
  height: number;
  fileSizeBytes: number;
  signIds?: string[];
  metadata: Record<string, unknown>;
}

export interface SignRevisionRecord {
  id: string;
  sign_id: string;
  label: string;
  file_name: string;
  state_json: SignState;
  created_at?: string;
}

export interface AuthUser {
  id: string;
  full_name: string;
  email: string;
  username: string;
  is_admin?: boolean;
  subscription_status?: string;
  subscription_expires_at?: string | null;
  created_at?: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface ActivationKeyRecord {
  id: string;
  key_hint: string;
  plan_name: string;
  duration_days: number;
  max_uses: number;
  uses_count: number;
  is_active: boolean;
  expires_at?: string | null;
  redeemed_by_user_id?: string | null;
  redeemed_username?: string | null;
  redeemed_email?: string | null;
  redeemed_at?: string | null;
  created_at: string;
}

export interface GeneratedActivationKey extends ActivationKeyRecord {
  activationKey: string;
}


