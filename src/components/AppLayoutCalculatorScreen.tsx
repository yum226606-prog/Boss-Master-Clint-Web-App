import React, { useState, useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Bookmark,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  History,
  Layers,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Ruler,
  Search,
  Settings,
  Share2,
  Sliders,
  Table2,
  Trash2,
  Unlock,
  Upload,
  Camera,
  Save,
  Sparkles,
  Edit2,
  User,
  X,
  Check,
  Zap,
  Tag,
  Percent,
  Copy,
  Phone,
  Radio,
  Bot,
  Clock,
  Send,
  ShieldCheck,
  CheckSquare,
  Palette,
  Scissors,
  LayoutGrid,
  DoorOpen,
  Puzzle,
  Award,
  Image as ImageIcon,
  Wrench,
  Crown,
  Calculator,
  Cloud,
  LogOut,
  MessageSquarePlus,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import bossLionLogoImg from '../assets/images/boss_lion_logo_1791741005749.jpg';
import bossLetterheadCleanImg from '../assets/images/boss_letterhead_bg_1791741019302.jpg';
import {
  BossUserRole,
  ClientAuthSession,
  computeRemainingSubscriptionDays,
  isOwnerIdentity,
  isValidImageSrc,
  loadCachedMasterEngineConfig,
  sanitizeImageUrl,
} from '../utils/adminApiConfig';
import {
  callSupabaseProxy,
  compressFileToJpegDataUrl,
  getEffectiveServerNowMs,
  uploadImageToUserUploadsBucket,
} from '../utils/supabaseClientConfig';
import { ClientProfileHubModal, ProfileHubTab } from './ClientProfileHubModal';

import {
  AluminiumCostRow,
  BossTab,
  ClientAppLayoutControlConfig,
  ClientSupportRequest,
  CutPiece,
  DgWindowItem,
  DoorItem,
  ExtraPiece,
  FixFrameItem,
  FormulaCategorySettings,
  FSectionFormula,
  GlassCostLine,
  GlassCutResult,
  GlassFormula,
  MeasurementUnit,
  MobileDownloadConfig,
  OpenableWindowItem,
  QuotationResult,
  SavedQuotation,
  SlidingDoorFormulaSettings,
  SlidingDoorItem,
  WindowFormulaSettings,
  WindowItem,
  DeletedBackupItem,
  AppOfferBanner,
  SubscriptionPackageConfig,
  BankAccountConfig,
} from '../types/bossModels';
import {
  barLengthsFor,
  computeDgWindowPieces,
  computeGlassCutsForState,
  computeOpenablePieces,
  computeSlidingDoorPieces,
  computeSlidingWindowPieces,
  formatDim,
  formatDimValueOnly,
  packSection,
  parseDimToInches,
  pricingGaugeForSection,
  toDotSutar,
  unitLabel,
} from '../utils/bossCalculationEngine';
import {
  DEFAULT_GLASS_COLORS_5MM,
  DEFAULT_GLASS_COLORS_8MM,
  DEFAULT_GLASS_COLORS_DG,
  DEFAULT_SECTIONS,
  GAUGES,
  OFFICIAL_COLORS,
  SECTION_LABELS,
  DG_SERIES_SCANNED_RATES,
  resolveSectionRate,
  normalizeSectionCode,
  normalizeGauge,
  normalizeOfficialColor,
  formatGaugeLabel,
  isSectionCodeMatch,
  resolveSectionLabel,
  findMatchingSectionRate,
} from '../utils/bossDefaultRates';
import {
  ITTEHAD_SCANNER_NOTICE,
  parseClientRateListTextSmart,
  scanIttehadRateList,
} from '../utils/rateListScanner';
import { Capacitor } from '@capacitor/core';
import {
  canvasesToPdfBlob,
  canvasToPdfBlob,
  dataUrlToFile,
  downloadBlobFile,
  downloadFilesSequentially,
  shareOrDownloadFile,
  shareOrDownloadFiles,
  triggerNativeOrIframePrint,
} from '../utils/bossPdfExporter';

interface AppLayoutCalculatorScreenProps {
  currentTab: BossTab;
  onSelectTab: (tab: BossTab) => void;
  ctxGauge: string;
  ctxGaugeMode: 'ON' | 'OFF';
  onSetCtxGauge: (g: string, mode: 'ON' | 'OFF') => void;
  ctxColor: string;
  onSetCtxColor: (c: string) => void;
  ctxFrameType: string;
  onSetCtxFrameType: (ft: string) => void;
  ctxGlassMode: 'ON' | 'OFF';
  ctxGlassGauge: string;
  ctxGlassColor: string;
  onSetCtxGlass: (g: string, c: string, mode: 'ON' | 'OFF') => void;
  availableColors: string[];
  onAddColor: (c: string) => void;
  onDeleteColor?: (c: string) => void;
  onEditColor?: (oldCol: string, newCol: string) => void;
  customSections: string[];
  onAddCustomSection: (sec: string, rate: number) => void;
  onDeleteSection?: (sec: string) => void;
  onAddCustomSectionPair: (s1: string, r1: number, s2: string, r2: number) => string;
  onAddGlassColor?: (gauge: string, color: string, rate: number) => void;
  onDeleteGlassColor?: (gauge: string, color: string) => void;
  onAddGlassGauge?: (gauge: string) => void;
  onDeleteGlassGauge?: (gauge: string) => void;
  isInstalled?: boolean;
  currentThemeName?: string;
  onTriggerInstall?: () => void;
  deletedBackupVault?: DeletedBackupItem[];
  onAddBackupItem?: (item: any) => void;
  onRestoreBackupItem?: (id: string | any) => void;
  windows: WindowItem[];
  onUpdateWindows: (list: WindowItem[]) => void;
  dgWindows: DgWindowItem[];
  onUpdateDgWindows: (list: DgWindowItem[]) => void;
  doors: DoorItem[];
  onUpdateDoors: (list: DoorItem[]) => void;
  fixframes: FixFrameItem[];
  onUpdateFixFrames: (list: FixFrameItem[]) => void;
  openableWindows: OpenableWindowItem[];
  onUpdateOpenableWindows: (list: OpenableWindowItem[]) => void;
  slidingDoors: SlidingDoorItem[];
  onUpdateSlidingDoors: (list: SlidingDoorItem[]) => void;
  projectExtras: ExtraPiece[];
  onUpdateProjectExtras: (list: ExtraPiece[]) => void;
  rates: Record<string, Record<string, Record<string, number>>>;
  onUpdateSectionRate: (gauge: string, color: string, sec: string, rate: number) => void;
  glassRates: Record<string, Record<string, number>>;
  onUpdateGlassRate: (gauge: string, color: string, rate: number) => void;
  hiddenSections: string[];
  onToggleHideSection: (sec: string) => void;
  onUnhideAllSections: () => void;
  windowFormula: WindowFormulaSettings;
  dgWindowFormula: WindowFormulaSettings;
  slidingDoorFormula: SlidingDoorFormulaSettings;
  doorFormula: FormulaCategorySettings;
  fixFormula: FormulaCategorySettings;
  openwinFormula: FormulaCategorySettings;
  fSectionFormula: FSectionFormula;
  glassFormulas: Record<string, GlassFormula>;
  measurementUnit: MeasurementUnit;
  onSetMeasurementUnit: (u: MeasurementUnit) => void;
  glassFittingOption: 'FIX_RUBBER' | 'U_PVC';
  onSetGlassFittingOption: (opt: 'FIX_RUBBER' | 'U_PVC') => void;
  companyName: string;
  companyTagline: string;
  companyAddress: string;
  companyPhone: string;
  companyNtn: string;
  onUpdateCompanyInfo: (info: {
    name: string;
    tagline: string;
    address: string;
    phone: string;
    ntn: string;
  }) => void;
  customerName: string;
  customerPhone: string;
  onSetCustomerInfo: (name: string, phone: string) => void;
  hardwareRate: number;
  markupPct: number;
  transportRent: number;
  labourCost: number;
  onUpdateDefaults: (hw: number, mp: number, tr: number, lc: number) => void;
  savedQuotations: SavedQuotation[];
  onSaveQuotationHistory: (q: SavedQuotation) => void;
  onDeleteQuotationHistory: (id: number) => void;
  onRestoreQuotation: (q: SavedQuotation) => void;
  onClearAllRates: () => void;
  onRestoreDefaultRates: () => void;
  onOpenThemeStudio: () => void;
  mainLogoUrl: string;
  letterheadBgUrl: string;
  isCustomLetterhead?: boolean;
  onUpdateLetterheadBgUrl?: (url: string) => void;
  onRestoreDefaultBrandingAssets?: () => void;
  rateListSavedAt?: number | null;
  rateSource?: 'ADMIN_CLOUD' | 'USER_LOCAL' | 'DEFAULT';
  onSyncOfficialAdminRates?: () => void;
  rateListEffectiveDate?: string;
  onUpdateEffectiveDate?: (d: string) => void;
  geminiApiKey?: string;
  onSaveRatesToDevice?: () => void;
  onApplyRateListRows?: (
    rows: { sectionTitle: string; sectionCode: string; gauge: string; color: string; rate: number }[],
    effectiveDate?: string
  ) => { updated: number; inserted: number };
  onBulkAdjustRatesPct?: (pct: number, gaugeFilter?: string, colorFilter?: string) => void;
  layoutConfig: ClientAppLayoutControlConfig;
  userLockedTabs?: Record<string, boolean>;
  onUpdateLayoutConfig?: (cfg: ClientAppLayoutControlConfig) => void;
  onExportFullBackup?: () => void;
  onImportFullBackup?: (jsonStr: string) => boolean;
  activeOffer?: AppOfferBanner | null;
  broadcasts?: AppOfferBanner[];
  mobileDownloadConfig?: MobileDownloadConfig | null;
  onSaveOffer?: (offer: AppOfferBanner | null) => void;
  packages?: SubscriptionPackageConfig[];
  onUpdatePackages?: (pkgs: SubscriptionPackageConfig[]) => void;
  bankAccounts?: BankAccountConfig[];
  clientDeviceId?: string;
  isSyncingCloud?: boolean;
  cloudAccessInfo?: {
    status: 'ACTIVE' | 'TRIAL' | 'BLOCKED' | 'FREE';
    tier: string;
    role?: BossUserRole;
    expiresAt: number | null;
    serverNowMs?: number;
    reason: string;
    lastSyncedAt: number | null;
  };
  authSession?: ClientAuthSession | null;
  onUpdateAuthSession?: (session: ClientAuthSession) => void;
  onLogout?: () => void;
  onAccountDeletedLogout?: () => void;
  onSyncFromSupabase?: (options?: {
    forceRates?: boolean;
    silent?: boolean;
    isManual?: boolean;
  }) => Promise<boolean>;
  onSyncUserProfileToCloud?: (profilePatch: {
    companyName?: string;
    companyAddress?: string;
    companyPhone?: string;
    companyNtn?: string;
    tagline?: string;
    selfieUrl?: string;
    shopPhotoUrl?: string;
    cnicFrontUrl?: string;
    cnicBackUrl?: string;
  }) => Promise<void> | void;
  supportRequests?: ClientSupportRequest[];
  isSubmittingSupportRequest?: boolean;
  onSubmitSupportRequest?: (payload: {
    userName: string;
    userPhone: string;
    userEmail: string;
    requestType: string;
    message: string;
  }) => Promise<boolean | { ok: boolean; error?: string }>;
  onRefreshSupportRequests?: () => Promise<void> | void;
  onDeleteSupportRequest?: (id: string) => Promise<void> | void;
  onClearAllSupportRequests?: () => Promise<void> | void;
  lastSeenSupportMs?: number;
  onMarkSupportMessagesRead?: () => void;
  isOnline?: boolean;
}

const DimensionInput: React.FC<{
  inches: number;
  unit: MeasurementUnit;
  onCommitInches: (inches: number) => void;
  className?: string;
}> = ({ inches, unit, onCommitInches, className }) => {
  const [text, setText] = useState(() => formatDimValueOnly(inches, unit));

  useEffect(() => {
    setText(formatDimValueOnly(inches, unit));
  }, [inches, unit]);

  return (
    <input
      type="text"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const parsed = parseDimToInches(text, unit);
        if (parsed > 0) {
          onCommitInches(parsed);
          setText(formatDimValueOnly(parsed, unit));
        } else {
          setText(formatDimValueOnly(inches, unit));
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
};

const drawBackgroundImageWithFit = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxW: number,
  boxH: number,
  keepProportions: boolean,
  fitStyle?: 'FILL' | 'CROP' | 'FIT'
) => {
  const iw = img.naturalWidth || img.width || boxW;
  const ih = img.naturalHeight || img.height || boxH;
  if (keepProportions || fitStyle === 'FIT') {
    const scale = Math.min(boxW / iw, boxH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (boxW - dw) / 2;
    const dy = (boxH - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else if (fitStyle === 'CROP') {
    const scale = Math.max(boxW / iw, boxH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (boxW - dw) / 2;
    const dy = (boxH - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    ctx.drawImage(img, 0, 0, boxW, boxH);
  }
};

const detectImageSurfaceIsLight = (
  img: HTMLImageElement | null,
  _opacity: number,
  brightness: number,
  darknessAlpha: number
): boolean => {
  if (!img) return false;
  try {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    // Sample against white paper at full image opacity so light/white letterheads are always detected accurately
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 24, 24);
    ctx.save();
    ctx.globalAlpha = 1;
    try {
      ctx.filter = `brightness(${Math.round(brightness * 100)}%)`;
    } catch {}
    ctx.drawImage(img, 0, 0, 24, 24);
    ctx.restore();
    if (darknessAlpha > 0) {
      ctx.fillStyle = `rgba(2, 3, 6, ${darknessAlpha})`;
      ctx.fillRect(0, 0, 24, 24);
    }
    const { data } = ctx.getImageData(4, 5, 16, 14);
    let totalLuma = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      totalLuma += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      count++;
    }
    return count > 0 && totalLuma / count >= 140;
  } catch {
    return false;
  }
};

export const AppLayoutCalculatorScreen: React.FC<AppLayoutCalculatorScreenProps> = (props) => {
  const {
    currentTab,
    onSelectTab,
    ctxGauge,
    ctxGaugeMode,
    onSetCtxGauge,
    ctxColor,
    onSetCtxColor,
    ctxFrameType,
    onSetCtxFrameType,
    ctxGlassMode,
    ctxGlassGauge,
    ctxGlassColor,
    onSetCtxGlass,
    availableColors,
    onAddColor,
    onDeleteColor = () => {},
    onEditColor = () => {},
    customSections,
    onAddCustomSection,
    onDeleteSection = () => {},
    onAddCustomSectionPair,
    onAddGlassColor = () => {},
    onDeleteGlassColor = () => {},
    onAddGlassGauge = () => {},
    onDeleteGlassGauge = () => {},
    isInstalled = false,
    currentThemeName = 'Obsidian',
    onTriggerInstall = () => {},
    deletedBackupVault = [],
    onAddBackupItem = () => {},
    onRestoreBackupItem = () => {},
    windows,
    onUpdateWindows,
    dgWindows,
    onUpdateDgWindows,
    doors,
    onUpdateDoors,
    fixframes,
    onUpdateFixFrames,
    openableWindows,
    onUpdateOpenableWindows,
    slidingDoors,
    onUpdateSlidingDoors,
    projectExtras,
    onUpdateProjectExtras,
    rates,
    onUpdateSectionRate,
    glassRates,
    onUpdateGlassRate,
    hiddenSections,
    onToggleHideSection,
    onUnhideAllSections,
    windowFormula,
    dgWindowFormula,
    slidingDoorFormula,
    doorFormula,
    fixFormula,
    openwinFormula,
    fSectionFormula,
    glassFormulas,
    measurementUnit,
    onSetMeasurementUnit,
    glassFittingOption,
    onSetGlassFittingOption,
    companyName,
    companyTagline,
    companyAddress,
    companyPhone,
    companyNtn,
    onUpdateCompanyInfo,
    customerName,
    customerPhone,
    onSetCustomerInfo,
    hardwareRate,
    markupPct,
    transportRent,
    labourCost,
    onUpdateDefaults,
    savedQuotations,
    onSaveQuotationHistory,
    onDeleteQuotationHistory,
    onRestoreQuotation,
    onClearAllRates,
    onRestoreDefaultRates,
    onOpenThemeStudio,
    mainLogoUrl,
    letterheadBgUrl,
    isCustomLetterhead = false,
    onUpdateLetterheadBgUrl = () => {},
    onRestoreDefaultBrandingAssets = () => {},
    rateListSavedAt = null,
    rateSource = 'DEFAULT',
    onSyncOfficialAdminRates,
    rateListEffectiveDate = '',
    onUpdateEffectiveDate,
    geminiApiKey = '',
    onSaveRatesToDevice = () => {},
    onApplyRateListRows,
    onBulkAdjustRatesPct,
    layoutConfig,
    userLockedTabs = {},
    onUpdateLayoutConfig = () => {},
    onExportFullBackup = () => {},
    onImportFullBackup = () => false,
    activeOffer,
    broadcasts = [],
    mobileDownloadConfig = null,
    onSaveOffer,
    packages = [],
    onUpdatePackages,
    bankAccounts = [],
    clientDeviceId: propDeviceId,
    isSyncingCloud = false,
    cloudAccessInfo,
    authSession = null,
    onUpdateAuthSession,
    onLogout,
    onAccountDeletedLogout = onLogout || (() => {}),
    onSyncFromSupabase,
    onSyncUserProfileToCloud,
    supportRequests = [],
    isSubmittingSupportRequest = false,
    onSubmitSupportRequest,
    onRefreshSupportRequests,
    onDeleteSupportRequest,
    onClearAllSupportRequests,
    lastSeenSupportMs = 0,
    onMarkSupportMessagesRead,
    isOnline = true,
  } = props;

  const [doorSubTab, setDoorSubTab] = useState<'DOORS' | 'FIX' | 'OP_WIN' | 'SLIDING'>('DOORS');
  const [ratesSubTab, setRatesSubTab] = useState<'RATES' | 'HARDWARE'>('RATES');
  const [rateCategoryTab, setRateCategoryTab] = useState<'ALUMINIUM' | 'GLASS'>('ALUMINIUM');
  const [rateViewMode, setRateViewMode] = useState<'GRID' | 'TABLE'>('GRID');
  const [rateMultiDeleteMode, setRateMultiDeleteMode] = useState(false);
  const [showAddColorForm, setShowAddColorForm] = useState(false);
  const [showAddSectionForm, setShowAddSectionForm] = useState(false);
  const [showAddGlassGaugeForm, setShowAddGlassGaugeForm] = useState(false);
  const [newGlassGaugeInput, setNewGlassGaugeInput] = useState('10');
  const [showAddGlassColorForm, setShowAddGlassColorForm] = useState(false);
  const [addGlassTargetGauge, setAddGlassTargetGauge] = useState('5');
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [profileHubTab, setProfileHubTab] = useState<ProfileHubTab | null>(null);
  const [profilePreselectedPkg, setProfilePreselectedPkg] = useState<SubscriptionPackageConfig | null>(null);
  const [dismissedBannerSignatures, setDismissedBannerSignatures] = useState<string[]>([]);

  const getBannerDismissKey = (b: AppOfferBanner) =>
    `${b.id}|${b.updatedAt || b.createdAt || ''}|${b.title}|${b.message}|${b.discountPct || ''}|${b.badgeText || ''}|${b.isActive}`;

  const unreadAdminSupportCount = supportRequests.filter((r) => {
    const hasAdmin = r.sender === 'ADMIN' || Boolean(r.adminReply);
    if (!hasAdmin) return false;
    const msgTs = Math.max(Number(r.repliedAt || 0), Number(r.createdAt || 0));
    return msgTs > lastSeenSupportMs;
  }).length;

  const openProfileHub = (tab: ProfileHubTab, pkg?: SubscriptionPackageConfig | null) => {
    if (pkg !== undefined) setProfilePreselectedPkg(pkg);
    setProfileHubTab(tab);
    if (tab === 'PACKAGE') {
      onSyncFromSupabase?.({ forceRates: false, silent: true });
    }
    if (tab === 'SUPPORT') {
      onMarkSupportMessagesRead?.();
      if (onRefreshSupportRequests) {
        Promise.resolve(onRefreshSupportRequests()).catch(() => {});
      }
    }
  };
  const [showBackgroundAdjustments, setShowBackgroundAdjustments] = useState(false);
  const [showClearQuotationModal, setShowClearQuotationModal] = useState(false);

  const handleConfirmClearQuotation = () => {
    onUpdateWindows([]);
    onUpdateDgWindows([]);
    onUpdateDoors([]);
    onUpdateFixFrames([]);
    onUpdateOpenableWindows([]);
    onUpdateSlidingDoors([]);
    onUpdateProjectExtras([]);
    onSetCustomerInfo('', '');
    onUpdateDefaults(hardwareRate, 0, 0, 0);
    setShowClearQuotationModal(false);
    showSettingsToast('✅ Quotation clear ho gayi! Ab nayi quotation shuru karein.');
  };
  const [draftHardwareStr, setDraftHardwareStr] = useState<string>(() =>
    hardwareRate > 0 ? String(hardwareRate) : ''
  );
  const [draftDiscountStr, setDraftDiscountStr] = useState<string>(() =>
    markupPct > 0 ? String(markupPct) : ''
  );
  const [draftLabourStr, setDraftLabourStr] = useState<string>(() =>
    labourCost > 0 ? String(labourCost) : ''
  );
  const [draftTransportStr, setDraftTransportStr] = useState<string>(() =>
    transportRent > 0 ? String(transportRent) : ''
  );

  useEffect(() => {
    setDraftHardwareStr((prev) => {
      const parsed = parseFloat(prev);
      if ((prev === '' && hardwareRate === 0) || (!Number.isNaN(parsed) && parsed === hardwareRate)) {
        return prev;
      }
      return hardwareRate > 0 ? String(hardwareRate) : '';
    });
  }, [hardwareRate]);

  useEffect(() => {
    setDraftDiscountStr((prev) => {
      const parsed = parseFloat(prev);
      if ((prev === '' && markupPct === 0) || (!Number.isNaN(parsed) && parsed === markupPct)) {
        return prev;
      }
      return markupPct > 0 ? String(markupPct) : '';
    });
  }, [markupPct]);

  useEffect(() => {
    setDraftLabourStr((prev) => {
      const parsed = parseFloat(prev);
      if ((prev === '' && labourCost === 0) || (!Number.isNaN(parsed) && parsed === labourCost)) {
        return prev;
      }
      return labourCost > 0 ? String(labourCost) : '';
    });
  }, [labourCost]);

  useEffect(() => {
    setDraftTransportStr((prev) => {
      const parsed = parseFloat(prev);
      if (
        (prev === '' && transportRent === 0) ||
        (!Number.isNaN(parsed) && parsed === transportRent)
      ) {
        return prev;
      }
      return transportRent > 0 ? String(transportRent) : '';
    });
  }, [transportRent]);

  const sanitizeDecimalText = (raw: string) =>
    raw.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');

  const handleDiscountTextChange = (raw: string) => {
    const cleaned = sanitizeDecimalText(raw);
    if (cleaned === '') {
      setDraftDiscountStr('');
      onUpdateDefaults(hardwareRate, 0, transportRent, labourCost);
      return;
    }
    const num = parseFloat(cleaned);
    const clamped = Number.isNaN(num) ? 0 : Math.min(100, Math.max(0, num));
    setDraftDiscountStr(!Number.isNaN(num) && num > 100 ? '100' : cleaned);
    onUpdateDefaults(hardwareRate, clamped, transportRent, labourCost);
  };

  const handleHardwareTextChange = (raw: string) => {
    const cleaned = sanitizeDecimalText(raw);
    setDraftHardwareStr(cleaned);
    const num = parseFloat(cleaned);
    onUpdateDefaults(Number.isNaN(num) ? 0 : Math.max(0, num), markupPct, transportRent, labourCost);
  };

  const handleLabourTextChange = (raw: string) => {
    const cleaned = sanitizeDecimalText(raw);
    setDraftLabourStr(cleaned);
    const num = parseFloat(cleaned);
    onUpdateDefaults(hardwareRate, markupPct, transportRent, Number.isNaN(num) ? 0 : Math.max(0, num));
  };

  const handleTransportTextChange = (raw: string) => {
    const cleaned = sanitizeDecimalText(raw);
    setDraftTransportStr(cleaned);
    const num = parseFloat(cleaned);
    onUpdateDefaults(hardwareRate, markupPct, Number.isNaN(num) ? 0 : Math.max(0, num), labourCost);
  };

  const [shareModalTarget, setShareModalTarget] = useState<
    | { kind: 'CHART'; chartType: 'CUTTING' | 'LENGTH' | 'GLASS' | 'QUOTATION'; mode: 'SHARE' | 'DOWNLOAD' }
    | { kind: 'HISTORY'; item: SavedQuotation; mode: 'SHARE' | 'DOWNLOAD' }
    | null
  >(null);
  const [preparedExportAssets, setPreparedExportAssets] = useState<{
    title: string;
    pngFile: File;
    pngFiles: File[];
    pdfFile: File;
    pngUrl: string;
    pngUrls: string[];
    pdfUrl: string;
  } | null>(null);
  const [isPreparingExport, setIsPreparingExport] = useState(false);
  const [isGeneratingExport, setIsGeneratingExport] = useState<'PNG' | 'PDF' | null>(null);
  const [printPreviewState, setPrintPreviewState] = useState<{
    title: string;
    previewImageUrl: string;
    previewImageUrls: string[];
    pdfUrl: string;
    fileName: string;
    pngFileName: string;
  } | null>(null);
  const a4WrapperRef = useRef<HTMLDivElement | null>(null);
  const [a4Scale, setA4Scale] = useState<number>(1);
  const [quoteZoom, setQuoteZoom] = useState<number>(1);
  const [quoteRefNumber, setQuoteRefNumber] = useState<string>(
    () => `#BOSS-${Math.floor(Date.now() / 1000).toString().slice(-4)}`
  );
  const pinchStateRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const effectiveA4Scale = Number((a4Scale * quoteZoom).toFixed(4));

  useEffect(() => {
    const updateA4Scale = () => {
      if (!a4WrapperRef.current) return;
      const avail = a4WrapperRef.current.clientWidth;
      if (avail > 0) {
        setA4Scale(Math.min(1, avail / 794));
      }
    };
    updateA4Scale();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && a4WrapperRef.current) {
      ro = new ResizeObserver(updateA4Scale);
      ro.observe(a4WrapperRef.current);
    }
    window.addEventListener('resize', updateA4Scale);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateA4Scale);
    };
  }, [currentTab]);

  // Active Device ID kept internally for Supabase sync only (never displayed in UI)
  const [clientDeviceId] = useState<string>(() => {
    if (propDeviceId) return propDeviceId;
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('boss_client_device_id');
      if (stored) return stored;
      const gen = 'DEV-' + Math.random().toString(36).substring(2, 10).toUpperCase();
      localStorage.setItem('boss_client_device_id', gen);
      return gen;
    }
    return 'DEV-CLIENT-DEFAULT';
  });

  const showSettingsToast = (msg: string) => {
    setSettingsNotice(msg);
    setTimeout(() => setSettingsNotice(null), 3200);
  };

  const handleImageFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    cb: (dataUrl: string) => void,
    label: string
  ) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const compressedDataUrl = await compressFileToJpegDataUrl(f, 800, 0.65, 120 * 1024);
      cb(compressedDataUrl);
      showSettingsToast(`${label} updated!`);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          cb(reader.result);
          showSettingsToast(`${label} updated!`);
        }
      };
      reader.readAsDataURL(f);
    }
  };

  const [letterheadImgFailed, setLetterheadImgFailed] = useState(false);
  const [bundledLetterheadImgFailed, setBundledLetterheadImgFailed] = useState(false);
  const [shopLogoImgFailed, setShopLogoImgFailed] = useState(false);
  const [mainLogoImgFailed, setMainLogoImgFailed] = useState(false);
  const [failedBannerKeys, setFailedBannerKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setLetterheadImgFailed(false);
    setBundledLetterheadImgFailed(false);
  }, [letterheadBgUrl]);

  useEffect(() => {
    setShopLogoImgFailed(false);
  }, [layoutConfig.shopLogoUrl, mainLogoUrl]);

  useEffect(() => {
    setMainLogoImgFailed(false);
  }, [mainLogoUrl]);

  const safeMainLogoUrl =
    !mainLogoImgFailed && isValidImageSrc(mainLogoUrl) ? mainLogoUrl : bossLionLogoImg;
  const safeLetterheadBgUrl =
    !letterheadImgFailed && isValidImageSrc(letterheadBgUrl)
      ? letterheadBgUrl
      : !bundledLetterheadImgFailed
      ? bossLetterheadCleanImg
      : '';

  const [letterheadImageIsLight, setLetterheadImageIsLight] = useState(false);
  useEffect(() => {
    let active = true;
    if (!layoutConfig.showLetterheadBackground || !safeLetterheadBgUrl) {
      setLetterheadImageIsLight(false);
      return;
    }
    const img = new Image();
    if (/^https?:\/\//i.test(safeLetterheadBgUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (!active) return;
      const isLight = detectImageSurfaceIsLight(
        img,
        layoutConfig.letterheadOpacity ?? 1,
        layoutConfig.letterheadBrightness ?? 1.15,
        Math.max(0, Math.min(0.85, (layoutConfig.backgroundDarkness ?? 0) / 100))
      );
      setLetterheadImageIsLight(isLight);
    };
    img.onerror = () => {
      if (active) setLetterheadImageIsLight(false);
    };
    img.src = safeLetterheadBgUrl;
    return () => {
      active = false;
    };
  }, [
    safeLetterheadBgUrl,
    layoutConfig.showLetterheadBackground,
    layoutConfig.letterheadOpacity,
    layoutConfig.letterheadBrightness,
    layoutConfig.backgroundDarkness,
  ]);

  // Active Shop Logo for Quotation & Charts (falls back to Official Golden Lion Main Icon if no custom Shop Logo is set or URL fails)
  const activeShopLogoUrl = !shopLogoImgFailed
    ? sanitizeImageUrl(layoutConfig.shopLogoUrl) || safeMainLogoUrl
    : bossLionLogoImg;

  // Dynamic 5mm & 8mm Glass Colors from live glassRates (supports separate Add & Delete for 5mm and 8mm!)
  const glassColors5mm =
    Object.keys(glassRates['5'] || {}).length > 0
      ? Object.keys(glassRates['5'])
      : DEFAULT_GLASS_COLORS_5MM;
  const glassColors8mm =
    Object.keys(glassRates['8'] || {}).length > 0
      ? Object.keys(glassRates['8'])
      : DEFAULT_GLASS_COLORS_8MM;
  const glassColorsDg =
    Object.keys(glassRates['DG'] || {}).length > 0
      ? Object.keys(glassRates['DG'])
      : DEFAULT_GLASS_COLORS_DG;
  const deletedSecs = layoutConfig.deletedSections || [];

  // Compact 3-Chip Per-Frame Spec Strip ([Sec: 1.6mm] [Glass: 5mm] [CLEAR]) matching Mobile UI
  const renderFrameGaugeAndGlassControls = (params: {
    sectionGauge: string;
    onChangeGauge: (g: string) => void;
    glassEnabled: boolean;
    onChangeGlassEnabled: (en: boolean) => void;
    glassGauge: string;
    glassColor: string;
    onChangeGlassSpec: (g: string, col: string) => void;
    isDgMode?: boolean;
  }) => {
    const isDgMode = Boolean(params.isDgMode);
    const isGaugeLocked = ctxGaugeMode === 'ON';
    const isGlassLocked = !isDgMode && ctxGlassMode === 'ON';
    const activeGauge = normalizeGauge(isGaugeLocked ? ctxGauge : params.sectionGauge || '1.6mm');
    const activeGlassGauge = isDgMode
      ? 'DG'
      : isGlassLocked
      ? ctxGlassGauge
      : params.glassGauge && params.glassGauge.toUpperCase() !== 'DG'
      ? params.glassGauge
      : '5';
    const rawAvailableGlassGauges = Object.keys(glassRates || {}).filter(
      (g) => g.toUpperCase() !== 'DG'
    );
    const availableGlassGauges =
      rawAvailableGlassGauges.length > 0 ? rawAvailableGlassGauges : ['5', '8'];
    const glassColorList = isDgMode
      ? glassColorsDg
      : Object.keys(glassRates[activeGlassGauge] || {}).length > 0
      ? Object.keys(glassRates[activeGlassGauge])
      : activeGlassGauge === '8'
      ? glassColors8mm
      : glassColors5mm;
    const rawGlassColor = isDgMode
      ? params.glassColor || glassColorList[0] || 'CLEAR'
      : isGlassLocked
      ? ctxGlassColor
      : params.glassColor || 'CLEAR';
    const activeGlassColor = glassColorList.includes(rawGlassColor)
      ? rawGlassColor
      : glassColorList[0] || 'CLEAR';

    return (
      <div className="grid grid-cols-3 gap-1.5 pt-0.5">
        {/* Chip 1: Section Gauge */}
        <div
          className={`px-2 py-1 rounded-full border text-[11px] flex items-center justify-between gap-1 min-w-0 ${
            isGaugeLocked
              ? 'bg-[#0C0F14] border-slate-700/80 text-slate-200'
              : 'bg-[#0C0F14] border-amber-500/80 text-amber-300'
          }`}
        >
          {isGaugeLocked ? (
            <button
              type="button"
              onClick={() => onSetCtxGauge(ctxGauge, 'OFF')}
              className="boss-flat-btn w-full flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-200 truncate cursor-pointer"
              title="Tap to unlock separate Gauge for this frame"
            >
              <span className="truncate">Sec: {formatGaugeLabel(activeGauge)}</span>
              <Lock className="w-3 h-3 text-slate-400 shrink-0" />
            </button>
          ) : (
            <div className="w-full flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => onSetCtxGauge(ctxGauge, 'ON')}
                className="boss-flat-btn text-amber-400 shrink-0"
                title="Lock back to Master Gauge"
              >
                <Unlock className="w-3 h-3" />
              </button>
              <select
                value={activeGauge}
                onChange={(e) => params.onChangeGauge(normalizeGauge(e.target.value))}
                className="w-full bg-transparent text-[11px] font-bold text-[#F5B738] focus:outline-none cursor-pointer truncate"
              >
                {GAUGES.map((g) => (
                  <option key={g} value={g} className="bg-[#14181F] text-white">
                    {formatGaugeLabel(g)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Chip 2: Glass Gauge */}
        <div
          className={`px-2 py-1 rounded-full border text-[11px] flex items-center justify-between gap-1 min-w-0 ${
            !params.glassEnabled
              ? 'bg-[#0C0F14]/60 border-rose-900/60 text-rose-400'
              : isDgMode
              ? 'bg-[#0C0F14] border-[#F5B738]/70 text-[#F5B738]'
              : isGlassLocked
              ? 'bg-[#0C0F14] border-slate-700/80 text-slate-200'
              : 'bg-[#0C0F14] border-sky-500/80 text-sky-300'
          }`}
        >
          {!params.glassEnabled ? (
            <button
              type="button"
              onClick={() => params.onChangeGlassEnabled(true)}
              className="boss-flat-btn w-full text-center text-[10px] font-bold text-rose-400 truncate cursor-pointer"
            >
              No Glass
            </button>
          ) : isDgMode ? (
            <div className="w-full text-center text-[11px] font-extrabold text-[#F5B738] truncate">
              DG Glass
            </div>
          ) : isGlassLocked ? (
            <button
              type="button"
              onClick={() => onSetCtxGlass(ctxGlassGauge, ctxGlassColor, 'OFF')}
              className="boss-flat-btn w-full flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-200 truncate cursor-pointer"
              title="Tap to unlock separate Glass Gauge & Color"
            >
              <span className="truncate">Glass: {activeGlassGauge}mm</span>
              <Lock className="w-3 h-3 text-slate-400 shrink-0" />
            </button>
          ) : (
            <div className="w-full flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => onSetCtxGlass(ctxGlassGauge, ctxGlassColor, 'ON')}
                className="boss-flat-btn text-sky-400 shrink-0"
                title="Lock back to Master Glass"
              >
                <Unlock className="w-3 h-3" />
              </button>
              <select
                value={activeGlassGauge}
                onChange={(e) => {
                  const gm = e.target.value;
                  const nextColors =
                    Object.keys(glassRates[gm] || {}).length > 0
                      ? Object.keys(glassRates[gm])
                      : gm === '8'
                      ? glassColors8mm
                      : glassColors5mm;
                  const validColor = nextColors.includes(activeGlassColor)
                    ? activeGlassColor
                    : nextColors[0] || 'CLEAR';
                  params.onChangeGlassSpec(gm, validColor);
                }}
                className="w-full bg-transparent text-[11px] font-bold text-sky-300 focus:outline-none cursor-pointer"
              >
                {availableGlassGauges.map((gm) => (
                  <option key={gm} value={gm} className="bg-[#14181F] text-white">
                    {gm}mm
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Chip 3: Glass Color */}
        <div
          className={`px-2 py-1 rounded-full border text-[11px] flex items-center justify-between gap-1 min-w-0 ${
            !params.glassEnabled
              ? 'bg-[#0C0F14]/60 border-rose-900/60 text-rose-400'
              : isGlassLocked
              ? 'bg-[#0C0F14] border-slate-700/80 text-slate-200'
              : 'bg-[#0C0F14] border-emerald-500/80 text-emerald-300'
          }`}
        >
          {!params.glassEnabled ? (
            <span className="w-full text-center text-[10px] font-bold text-rose-400 truncate">
              Disabled
            </span>
          ) : isGlassLocked ? (
            <button
              type="button"
              onClick={() => onSetCtxGlass(ctxGlassGauge, ctxGlassColor, 'OFF')}
              className="boss-flat-btn w-full flex items-center justify-between gap-1 text-[11px] font-bold text-slate-200 truncate cursor-pointer"
              title="Tap to unlock separate Glass Color"
            >
              <span className="truncate">{activeGlassColor}</span>
              <Lock className="w-3 h-3 text-slate-400 shrink-0" />
            </button>
          ) : (
            <select
              value={activeGlassColor}
              onChange={(e) => params.onChangeGlassSpec(activeGlassGauge, e.target.value)}
              className="w-full bg-transparent text-[11px] font-bold text-emerald-300 focus:outline-none cursor-pointer truncate"
            >
              {glassColorList.map((gc) => (
                <option key={gc} value={gc} className="bg-[#14181F] text-white">
                  {gc}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    );
  };
  const [showCompareCF, setShowCompareCF] = useState(false);
  const [showAddPairModal, setShowAddPairModal] = useState(false);
  const [confirmClearRates, setConfirmClearRates] = useState(false);
  const [pairSec1, setPairSec1] = useState('');
  const [pairRate1, setPairRate1] = useState('750');
  const [pairSec2, setPairSec2] = useState('');
  const [pairRate2, setPairRate2] = useState('850');

  // Extra Piece Form State
  const [extraSec, setExtraSec] = useState('M23');
  const [extraLenFt, setExtraLenFt] = useState('10');
  const [extraQty, setExtraQty] = useState('1');
  const [extraGauge, setExtraGauge] = useState<string>(() => normalizeGauge(ctxGauge || '1.6mm'));

  // Rates & Settings Sub-State
  const [rateGaugeTab, setRateGaugeTab] = useState<string>(() => normalizeGauge(ctxGauge || '1.6mm'));
  const [rateColorTab, setRateColorTab] = useState<string>(() =>
    normalizeOfficialColor(ctxColor || 'DULL')
  );
  const [rateSearch, setRateSearch] = useState('');
  const [newSecCodeInput, setNewSecCodeInput] = useState('');
  const [newSecRateInput, setNewSecRateInput] = useState('750');
  const [newColorInput, setNewColorInput] = useState('');
  const [editingColorName, setEditingColorName] = useState<string | null>(null);
  const [editingColorVal, setEditingColorVal] = useState('');
  const [newGlass5Color, setNewGlass5Color] = useState('');
  const [newGlass5Rate, setNewGlass5Rate] = useState('210');
  const [newGlass8Color, setNewGlass8Color] = useState('');
  const [newGlass8Rate, setNewGlass8Rate] = useState('340');
  const [historySearch, setHistorySearch] = useState('');
  const [showRateUpdater, setShowRateUpdater] = useState(false);
  const [ratePasteText, setRatePasteText] = useState('');
  const [rateScanLoading, setRateScanLoading] = useState(false);
  const [rateScanEffectiveDate, setRateScanEffectiveDate] = useState('');
  const [rateScanRows, setRateScanRows] = useState<
    { sectionTitle: string; sectionCode: string; gauge: string; color: string; rate: number }[]
  >([]);
  const [rateBulkPct, setRateBulkPct] = useState('5');
  const [rateBulkScope, setRateBulkScope] = useState<'CURRENT' | 'ALL'>('ALL');

  const parseClientRateListText = (raw: string) => {
    const res = parseClientRateListTextSmart(
      raw,
      normalizeGauge(rateGaugeTab || '1.6mm'),
      normalizeOfficialColor(rateColorTab || 'DULL')
    );
    if (res.effectiveDate) {
      setRateScanEffectiveDate(res.effectiveDate);
    }
    return res.rows;
  };

  const handleClientScanRateImages = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const selectedFiles = Array.from(fileList).slice(0, 3);
    setRateScanLoading(true);
    try {
      const result = await scanIttehadRateList({
        files: selectedFiles,
        rawTextInput: ratePasteText,
        apiKey: geminiApiKey,
        fallbackGauge: normalizeGauge(rateGaugeTab || '1.6mm'),
        fallbackColor: normalizeOfficialColor(rateColorTab || 'DULL'),
      });
      if (result.ok && result.rows.length > 0) {
        setRateScanRows(result.rows);
        if (result.effectiveDate) {
          setRateScanEffectiveDate(result.effectiveDate);
          onUpdateEffectiveDate?.(result.effectiveDate);
        }
        showSettingsToast(
          `✅ Extracted ${result.rows.length} ITTEHAD rates${result.effectiveDate ? ` (${result.effectiveDate})` : ''}! Review & click Apply & Save.`
        );
      } else {
        showSettingsToast(result.error || 'ITTEHAD rate sheet se valid rates nahi mil sake.');
      }
    } catch (err: any) {
      showSettingsToast(err?.message || 'Error scanning ITTEHAD rate sheet.');
    } finally {
      setRateScanLoading(false);
    }
  };

  // Compute all cut pieces for current state (or override frameType C vs F)
  const resolveOuterFrameSection = (
    currentOuter: string,
    targetFrameType: string | null = ctxFrameType !== 'OFF' ? ctxFrameType : null
  ) => {
    const pairMapF: Record<string, string> = {
      D54A: 'D54F',
      D54: 'D54F',
      D51: 'D51F',
      D51A: 'D51F',
      D42: 'D42F',
      D45: 'D45F',
      D45A: 'D45F',
    };
    const pairMapC: Record<string, string> = {
      D54F: 'D54A',
      D51F: 'D51A',
      D42F: 'D42',
      D45F: 'D45A',
    };
    if (targetFrameType) {
      const up = currentOuter.toUpperCase();
      const norm = normalizeSectionCode(currentOuter);
      if (targetFrameType === 'F') {
        return pairMapF[up] || pairMapF[norm] || (norm.endsWith('F') ? currentOuter : `${currentOuter}F`);
      }
      if (targetFrameType === 'C') {
        if (!norm.endsWith('F')) {
          return currentOuter;
        }
        return pairMapC[up] || pairMapC[norm] || currentOuter.replace(/f$/i, '');
      }
      return targetFrameType;
    }
    return currentOuter;
  };

  type QuoteSnapshotParams = {
    windows: WindowItem[];
    dgWindows: DgWindowItem[];
    doors: DoorItem[];
    fixframes: FixFrameItem[];
    openableWindows: OpenableWindowItem[];
    slidingDoors: SlidingDoorItem[];
    projectExtras: ExtraPiece[];
    ctxGauge: string;
    ctxGaugeMode: 'ON' | 'OFF';
    ctxColor: string;
    ctxFrameType: string;
    ctxGlassMode: 'ON' | 'OFF';
    ctxGlassGauge: string;
    ctxGlassColor: string;
    glassFittingOption: 'FIX_RUBBER' | 'U_PVC';
    measurementUnit: MeasurementUnit;
    rates: Record<string, Record<string, Record<string, number>>>;
    glassRates: Record<string, Record<string, number>>;
    customSections: string[];
    hiddenSections: string[];
    hardwareRate: number;
    markupPct: number;
    transportRent: number;
    labourCost: number;
    layoutConfig: ClientAppLayoutControlConfig;
  };

  const liveQuoteSnapshot: QuoteSnapshotParams = {
    windows,
    dgWindows,
    doors,
    fixframes,
    openableWindows,
    slidingDoors,
    projectExtras,
    ctxGauge,
    ctxGaugeMode,
    ctxColor,
    ctxFrameType,
    ctxGlassMode,
    ctxGlassGauge,
    ctxGlassColor,
    glassFittingOption,
    measurementUnit,
    rates,
    glassRates,
    customSections,
    hiddenSections,
    hardwareRate,
    markupPct,
    transportRent,
    labourCost,
    layoutConfig,
  };

  const getAllCutPiecesFromSnapshot = (
    snap: QuoteSnapshotParams,
    overrideFrameType: string | null = null
  ): CutPiece[] => {
    const all: CutPiece[] = [];
    const targetFt =
      overrideFrameType === 'OFF'
        ? null
        : overrideFrameType !== null
        ? overrideFrameType
        : snap.ctxFrameType !== 'OFF'
        ? snap.ctxFrameType
        : null;

    const masterGaugeActive = snap.ctxGaugeMode === 'ON';

    const resolveOuter = (currentOuter: string) =>
      resolveOuterFrameSection(currentOuter, targetFt);

    snap.windows.forEach((w, idx) => {
      const effFt = targetFt || (w.frameType ? w.frameType : 'C');
      const effGauge = normalizeGauge(masterGaugeActive ? snap.ctxGauge : w.sectionGauge);
      const winWithEff = { ...w, frameType: effFt, sectionGauge: effGauge };
      const src = `Window #${idx + 1} (${w.panelCount} Palay)`;
      computeSlidingWindowPieces(winWithEff, effFt, windowFormula, fSectionFormula).forEach((p) => {
        const normSec = normalizeSectionCode(p.section);
        all.push({
          ...p,
          source: src,
          gauge: normSec === 'D29' || normSec === 'D31' ? '1.2mm' : effGauge,
        });
      });
    });

    snap.dgWindows.forEach((dw, idx) => {
      const effFt =
        targetFt === 'F' || targetFt === 'C'
          ? targetFt
          : dw.frameType === 'F'
          ? 'F'
          : 'C';
      const effGauge = normalizeGauge(masterGaugeActive ? snap.ctxGauge : dw.sectionGauge);
      const dwWithEff: DgWindowItem = { ...dw, frameType: effFt, sectionGauge: effGauge };
      const src = `DG.Window #${idx + 1} (${dw.panelCount} Palay)`;
      computeDgWindowPieces(dwWithEff, effFt, dgWindowFormula, fSectionFormula).forEach((p) => {
        const normSec = normalizeSectionCode(p.section);
        all.push({
          ...p,
          source: src,
          gauge: normSec === 'DG29' || normSec === 'DG31' ? '1.2mm' : effGauge,
        });
      });
    });

    snap.doors.forEach((d, idx) => {
      const src = `Door #${idx + 1}`;
      const effOuter = resolveOuter(d.outer);
      const effGauge = normalizeGauge(masterGaugeActive ? snap.ctxGauge : d.sectionGauge);
      computeOpenablePieces(
        d.width,
        d.height,
        d.qty,
        effOuter,
        'door',
        doorFormula,
        d.extras,
        effGauge,
        fSectionFormula,
        0,
        0,
        d.d52Qty
      ).forEach((p) => all.push({ ...p, source: src, gauge: effGauge }));
    });

    snap.fixframes.forEach((f, idx) => {
      const src = `Fix Frame #${idx + 1}`;
      const effOuter = resolveOuter(f.outer);
      const effGauge = normalizeGauge(masterGaugeActive ? snap.ctxGauge : f.sectionGauge);
      computeOpenablePieces(
        f.width,
        f.height,
        f.qty,
        effOuter,
        'fix',
        fixFormula,
        f.extras,
        effGauge,
        fSectionFormula,
        f.d59Qty,
        f.d59aQty,
        0,
        {
          d59HeightQty: f.d59HeightQty,
          d59WidthQty: f.d59WidthQty,
          d59aHeightQty: f.d59aHeightQty,
          d59aWidthQty: f.d59aWidthQty,
        }
      ).forEach((p) => all.push({ ...p, source: src, gauge: effGauge }));
    });

    snap.openableWindows.forEach((op, idx) => {
      const src = `Openable Window #${idx + 1}`;
      const effOuter = resolveOuter(op.outer);
      const effGauge = normalizeGauge(masterGaugeActive ? snap.ctxGauge : op.sectionGauge);
      computeOpenablePieces(
        op.width,
        op.height,
        op.qty,
        effOuter,
        'openwin',
        openwinFormula,
        op.extras,
        effGauge,
        fSectionFormula,
        0,
        0,
        op.d52Qty
      ).forEach((p) => all.push({ ...p, source: src, gauge: effGauge }));
    });

    snap.slidingDoors.forEach((sd, idx) => {
      const src = `Sliding Door #${idx + 1} (${sd.panelCount} Palay)`;
      const effOuter = targetFt ? (targetFt === 'F' ? 'F' : targetFt === 'C' ? 'NORMAL' : targetFt) : sd.outer;
      const effGauge = normalizeGauge(masterGaugeActive ? snap.ctxGauge : sd.sectionGauge);
      computeSlidingDoorPieces(
        { ...sd, outer: effOuter, sectionGauge: effGauge },
        slidingDoorFormula,
        fSectionFormula
      ).forEach((p) =>
        all.push({
          ...p,
          source: src,
          gauge: normalizeSectionCode(p.section) === 'D31' ? '1.2mm' : effGauge,
        })
      );
    });

    snap.projectExtras.forEach((ex, idx) => {
      if (ex.lengthFt > 0 && ex.qty > 0) {
        const effGauge = masterGaugeActive ? snap.ctxGauge : ex.gauge || snap.ctxGauge;
        all.push({
          section: ex.section,
          length: ex.lengthFt * 12.0,
          qty: ex.qty,
          source: `Extra Piece #${idx + 1}`,
          label: `${ex.section} Extra profile (${ex.lengthFt} ft)`,
          gauge: effGauge,
        });
      }
    });

    return all;
  };

  const getAllCutPieces = (overrideFrameType: string | null = null): CutPiece[] =>
    getAllCutPiecesFromSnapshot(liveQuoteSnapshot, overrideFrameType);

  const resolveCanonicalSectionCode = (
    rawSection: string,
    customSecList: string[] = customSections
  ): string => {
    const trimmed = String(rawSection || '').trim();
    if (!trimmed) return '';
    const norm = normalizeSectionCode(trimmed);
    if (!norm) return trimmed.toUpperCase();
    const defaultHit = DEFAULT_SECTIONS.find((s) => normalizeSectionCode(s) === norm);
    if (defaultHit) return defaultHit;
    const customHit = customSecList.find((s) => normalizeSectionCode(s) === norm);
    if (customHit) return customHit;
    const labelHit = Object.keys(SECTION_LABELS).find((s) => normalizeSectionCode(s) === norm);
    if (labelHit) return labelHit;
    return trimmed.toUpperCase();
  };

  const glassCuts = computeGlassCutsForState({
    windows,
    dgWindows,
    doors,
    fixframes,
    openableWindows,
    slidingDoors,
    glassFormulas,
    windowFormula,
    dgWindowFormula,
    slidingDoorFormula,
    glassFittingOption,
    measurementUnit,
    ctxGlassMode,
    ctxGlassGauge,
    ctxGlassColor,
  });

  const calculateQuotationFromSnapshot = (
    snap: QuoteSnapshotParams,
    overrideFt: string = snap.ctxFrameType
  ): QuotationResult => {
    const snapDeletedSecs = snap.layoutConfig.deletedSections || [];
    const visiblePieces = getAllCutPiecesFromSnapshot(snap, overrideFt).filter(
      (p) =>
        !snap.hiddenSections.some((h) => isSectionCodeMatch(h, p.section)) &&
        !snapDeletedSecs.some((d) => isSectionCodeMatch(d, p.section))
    );
    const buckets: Record<string, { displaySec: string; gauge: string; pieces: CutPiece[] }> = {};
    visiblePieces.forEach((p) => {
      const effectiveGauge = p.gauge || snap.ctxGauge;
      const pGauge = pricingGaugeForSection(p.section, effectiveGauge);
      const normSec = normalizeSectionCode(p.section) || p.section.trim().toUpperCase();
      const key = `${normSec}|${pGauge}`;
      if (!buckets[key]) {
        buckets[key] = {
          displaySec: resolveCanonicalSectionCode(p.section, snap.customSections),
          gauge: pGauge,
          pieces: [],
        };
      }
      buckets[key].pieces.push(p);
    });

    const alumRows: AluminiumCostRow[] = [];
    let alumSubtotal = 0;

    Object.values(buckets).forEach(({ displaySec: sec, gauge: g, pieces }) => {
      const packed = packSection(pieces, barLengthsFor(sec));
      let totalBars = 0;
      let totalFt = 0;
      Object.entries(packed.tally).forEach(([lenStr, info]) => {
        totalBars += info.count;
        totalFt += info.count * Number(lenStr);
      });
      const rate = resolveSectionRate(snap.rates, g, snap.ctxColor, sec);
      const cost = totalFt * rate;
      if (totalBars > 0) {
        alumRows.push({
          section: sec,
          gauge: g,
          bars: totalBars,
          totalFt,
          ratePerFt: rate,
          cost,
        });
        alumSubtotal += cost;
      }
    });

    // Discount (%) deduction from Aluminium Subtotal (Replaces Markup %)
    const safeMarkup = Number(snap.markupPct) || 0;
    const safeHwRate = Number(snap.hardwareRate) || 0;
    const discountAmount = alumSubtotal * (Math.max(0, safeMarkup) / 100.0);
    const alumWithMarkup = Math.max(0, alumSubtotal - discountAmount);

    const totalUnits =
      snap.windows.reduce((s, i) => s + (Number(i.qty) || 0), 0) +
      snap.dgWindows.reduce((s, i) => s + (Number(i.qty) || 0), 0) +
      snap.doors.reduce((s, i) => s + (Number(i.qty) || 0), 0) +
      snap.fixframes.reduce((s, i) => s + (Number(i.qty) || 0), 0) +
      snap.openableWindows.reduce((s, i) => s + (Number(i.qty) || 0), 0) +
      snap.slidingDoors.reduce((s, i) => s + (Number(i.qty) || 0), 0);

    const hardwareTotal = snap.layoutConfig.showHardwareRow ? totalUnits * safeHwRate : 0;

    const snapGlassCuts = computeGlassCutsForState({
      windows: snap.windows,
      dgWindows: snap.dgWindows,
      doors: snap.doors,
      fixframes: snap.fixframes,
      openableWindows: snap.openableWindows,
      slidingDoors: snap.slidingDoors,
      glassFormulas,
      windowFormula,
      dgWindowFormula,
      slidingDoorFormula,
      glassFittingOption: snap.glassFittingOption,
      measurementUnit: snap.measurementUnit,
      ctxGlassMode: snap.ctxGlassMode,
      ctxGlassGauge: snap.ctxGlassGauge,
      ctxGlassColor: snap.ctxGlassColor,
    });

    const glassGroupMap: Record<string, { sqft: number; rate: number }> = {};
    snapGlassCuts.forEach((cut) => {
      const key =
        cut.glassGauge === 'DG'
          ? `DG Glass ${cut.glassColor}`
          : `${cut.glassGauge}mm ${cut.glassColor}`;
      const rate =
        Number(
          snap.glassRates[cut.glassGauge]?.[cut.glassColor] ??
            (cut.glassGauge === 'DG' ? snap.glassRates['DG']?.['CLEAR'] ?? 450 : 240)
        ) || 0;
      const cur = glassGroupMap[key] || { sqft: 0, rate };
      glassGroupMap[key] = { sqft: cur.sqft + (Number(cut.sqft) || 0), rate };
    });

    const glassLines: GlassCostLine[] = Object.entries(glassGroupMap).map(([key, val]) => ({
      description: `Glass ${key}`,
      sqft: val.sqft,
      rate: val.rate,
      total: val.sqft * val.rate,
    }));

    const glassTotal = glassLines.reduce((s, l) => s + (Number(l.total) || 0), 0);
    const effTransport = snap.layoutConfig.showTransportRow ? Number(snap.transportRent) || 0 : 0;
    const effLabour = snap.layoutConfig.showLabourRow ? Number(snap.labourCost) || 0 : 0;
    const grandTotal = alumWithMarkup + hardwareTotal + glassTotal + effTransport + effLabour;

    return {
      aluminiumRows: alumRows,
      alumTotal: alumSubtotal,
      alumWithMarkup,
      markupPct: snap.markupPct,
      totalUnits,
      hardwareTotal,
      glassTotal,
      glassLines,
      transportRent: effTransport,
      labourCost: effLabour,
      grandTotal,
    };
  };

  const calculateQuotation = (overrideFt: string = ctxFrameType): QuotationResult =>
    calculateQuotationFromSnapshot(liveQuoteSnapshot, overrideFt);

  const allPiecesVisible = getAllCutPieces().filter(
    (p) =>
      !hiddenSections.some((h) => isSectionCodeMatch(h, p.section)) &&
      !deletedSecs.some((d) => isSectionCodeMatch(d, p.section))
  );
  const sectionPiecesMap: Record<string, CutPiece[]> = {};
  const sectionNormDisplayMap: Record<string, string> = {};
  allPiecesVisible.forEach((p) => {
    const norm = normalizeSectionCode(p.section) || p.section.trim().toUpperCase();
    const displaySec = sectionNormDisplayMap[norm] || resolveCanonicalSectionCode(p.section);
    sectionNormDisplayMap[norm] = displaySec;
    if (!sectionPiecesMap[displaySec]) sectionPiecesMap[displaySec] = [];
    sectionPiecesMap[displaySec].push(p);
  });

  const activeQuote = calculateQuotation(ctxFrameType);
  const quoteC = calculateQuotation('C');
  const quoteF = calculateQuotation('F');

  const totalGlassPieces = glassCuts.reduce((sum, g) => sum + (Number(g.pieces) || 0), 0);
  const totalGlassSqFt = glassCuts.reduce((sum, g) => sum + (Number(g.sqft) || 0), 0);

  // Unified Official Quotation Page Planner (100% shared across Live Preview, Save Pic, Share, PDF, Print & History)
  type QuotePageBlock =
    | { kind: 'ITEMS_HEADER' }
    | { kind: 'ITEM_ROW'; item: { col1: string; col2: string; col3: string } }
    | { kind: 'ALUM_HEADER' }
    | { kind: 'ALUM_ROW'; row: AluminiumCostRow }
    | { kind: 'TOTALS_CARD' };

  const buildQuotationLayoutPlan = (
    hasBgPic: boolean,
    snap: QuoteSnapshotParams = liveQuoteSnapshot,
    quoteRes: QuotationResult = activeQuote,
    savedTotalsFallback?: {
      alumTotal: number;
      hardwareTotal: number;
      glassTotal: number;
      transportRent: number;
      labourCost: number;
      grandTotal: number;
    }
  ) => {
    const itemEntries: { col1: string; col2: string; col3: string }[] = [];
    snap.windows.forEach((w, idx) => {
      itemEntries.push({
        col1: `Window #${idx + 1} (${w.panelCount || 2}-Panel ${w.frameType})`,
        col2: `${formatDim(w.width, snap.measurementUnit)} × ${formatDim(w.height, snap.measurementUnit)} · ${formatGaugeLabel(w.sectionGauge)}`,
        col3: `Qty: ${w.qty || 1}`,
      });
    });
    snap.dgWindows.forEach((w, idx) => {
      itemEntries.push({
        col1: `DG Window #${idx + 1} (${w.panelCount || 2}-Panel ${w.frameType})`,
        col2: `${formatDim(w.width, snap.measurementUnit)} × ${formatDim(w.height, snap.measurementUnit)} · ${formatGaugeLabel(w.sectionGauge)}`,
        col3: `Qty: ${w.qty || 1}`,
      });
    });
    snap.doors.forEach((d, idx) => {
      itemEntries.push({
        col1: `Door #${idx + 1} (${d.outer})`,
        col2: `${formatDim(d.width, snap.measurementUnit)} × ${formatDim(d.height, snap.measurementUnit)} · ${formatGaugeLabel(d.sectionGauge)}`,
        col3: `Qty: ${d.qty || 1}`,
      });
    });
    snap.fixframes.forEach((f, idx) => {
      itemEntries.push({
        col1: `Fix Frame #${idx + 1} (${f.outer})`,
        col2: `${formatDim(f.width, snap.measurementUnit)} × ${formatDim(f.height, snap.measurementUnit)} · ${formatGaugeLabel(f.sectionGauge)}`,
        col3: `Qty: ${f.qty || 1}`,
      });
    });
    snap.openableWindows.forEach((o, idx) => {
      itemEntries.push({
        col1: `Openable #${idx + 1} (${o.outer})`,
        col2: `${formatDim(o.width, snap.measurementUnit)} × ${formatDim(o.height, snap.measurementUnit)} · ${formatGaugeLabel(o.sectionGauge)}`,
        col3: `Qty: ${o.qty || 1}`,
      });
    });
    snap.slidingDoors.forEach((s, idx) => {
      itemEntries.push({
        col1: `Sliding Door #${idx + 1} (${s.panelCount || 2}-Panel ${s.outer})`,
        col2: `${formatDim(s.width, snap.measurementUnit)} × ${formatDim(s.height, snap.measurementUnit)} · ${formatGaugeLabel(s.sectionGauge)}`,
        col3: `Qty: ${s.qty || 1}`,
      });
    });
    snap.projectExtras.forEach((ex, idx) => {
      itemEntries.push({
        col1: `Extra #${idx + 1} (${ex.section})`,
        col2: `${ex.lengthFt} ft · ${formatGaugeLabel(ex.gauge)}`,
        col3: `Qty: ${ex.qty || 1}`,
      });
    });

    const summaryLines: {
      label: string;
      value: string;
      tone?: 'muted' | 'green' | 'amber' | 'grand';
    }[] = savedTotalsFallback
      ? (() => {
          const linesOut: {
            label: string;
            value: string;
            tone?: 'muted' | 'green' | 'amber' | 'grand';
          }[] = [
            {
              label: 'Aluminium Net Total (Saved):',
              value: `Rs ${Math.round(savedTotalsFallback.alumTotal).toLocaleString()}`,
              tone: 'amber',
            },
          ];
          if (savedTotalsFallback.hardwareTotal > 0) {
            linesOut.push({
              label: `Hardware (${quoteRes.totalUnits} units):`,
              value: `Rs ${Math.round(savedTotalsFallback.hardwareTotal).toLocaleString()}`,
            });
          }
          if (savedTotalsFallback.glassTotal > 0) {
            linesOut.push({
              label: 'Glass Total Bill:',
              value: `Rs ${Math.round(savedTotalsFallback.glassTotal).toLocaleString()}`,
            });
          }
          if (savedTotalsFallback.transportRent > 0) {
            linesOut.push({
              label: 'Transport Rent:',
              value: `Rs ${Math.round(savedTotalsFallback.transportRent).toLocaleString()}`,
            });
          }
          if (savedTotalsFallback.labourCost > 0) {
            linesOut.push({
              label: 'Labour / Installation:',
              value: `Rs ${Math.round(savedTotalsFallback.labourCost).toLocaleString()}`,
            });
          }
          linesOut.push({
            label: 'NET GRAND TOTAL:',
            value: `Rs ${Math.round(savedTotalsFallback.grandTotal).toLocaleString()}`,
            tone: 'grand',
          });
          return linesOut;
        })()
      : (() => {
          const linesOut: {
            label: string;
            value: string;
            tone?: 'muted' | 'green' | 'amber' | 'grand';
          }[] = [
            {
              label: 'Aluminium Gross Total:',
              value: `Rs ${Math.round(quoteRes.alumTotal).toLocaleString()}`,
            },
          ];
          if (snap.layoutConfig.showDiscountRow) {
            linesOut.push({
              label: `Discount (${snap.markupPct}%):`,
              value: `- Rs ${Math.round(
                Math.max(0, quoteRes.alumTotal - quoteRes.alumWithMarkup)
              ).toLocaleString()}`,
              tone: 'green',
            });
          }
          linesOut.push({
            label: 'Aluminium Net Total (After Discount):',
            value: `Rs ${Math.round(quoteRes.alumWithMarkup).toLocaleString()}`,
            tone: 'amber',
          });
          if (snap.layoutConfig.showHardwareRow) {
            linesOut.push({
              label: `Hardware (${quoteRes.totalUnits} units × Rs ${snap.hardwareRate}):`,
              value: `Rs ${Math.round(quoteRes.hardwareTotal).toLocaleString()}`,
            });
          }
          quoteRes.glassLines.forEach((gl) => {
            linesOut.push({
              label: `${gl.description} (${gl.sqft.toFixed(1)} sq.ft @ Rs ${gl.rate}):`,
              value: `Rs ${Math.round(gl.total).toLocaleString()}`,
            });
          });
          if (snap.layoutConfig.showTransportRow && quoteRes.transportRent > 0) {
            linesOut.push({
              label: 'Transport Rent:',
              value: `Rs ${Math.round(quoteRes.transportRent).toLocaleString()}`,
            });
          }
          if (snap.layoutConfig.showLabourRow && quoteRes.labourCost > 0) {
            linesOut.push({
              label: 'Labour / Installation:',
              value: `Rs ${Math.round(quoteRes.labourCost).toLocaleString()}`,
            });
          }
          linesOut.push({
            label: 'NET GRAND TOTAL:',
            value: `Rs ${Math.round(quoteRes.grandTotal).toLocaleString()}`,
            tone: 'grand',
          });
          return linesOut;
        })();

    const a4H = 1556;
    const offsetPx = Math.max(
      0,
      Math.min(220, Math.round((snap.layoutConfig.topHeaderOffset ?? 0) * (1100 / 794)))
    );
    const rowGapPxCanvas = Math.round(
      Math.max(0, Math.min(150, snap.layoutConfig.contentRowSpacing ?? 10)) * (1100 / 794)
    );
    const isDigitalHdr = (snap.layoutConfig.headerStyle || 'USE_PIC_HEADER') === 'DIGITAL_HEADER';
    const headerBottomY = 142 + offsetPx;
    const customerStripY = (isDigitalHdr || !hasBgPic ? headerBottomY : 24 + offsetPx) + rowGapPxCanvas;
    const startY = customerStripY + 46;
    const footerTopY = a4H - 62;
    const maxNonLastBottomY = footerTopY - 16; // Fill full Page 1 height down to bottom ornament/border
    const twoBlankLinesGapPx = 48; // 2 empty lines vertical breathing room right above Terms & Conditions
    const maxLastBottomY = footerTopY - twoBlankLinesGapPx;

    const itemHeaderH = 32;
    const itemRowH = 31;
    const alumHeaderH = 36;
    const alumRowH = 34;
    const totalsCardH = 42 + summaryLines.length * 30;

    const pagesPlan: QuotePageBlock[][] = [[]];
    let curY = startY;
    const startNewPage = () => {
      pagesPlan.push([]);
      curY = startY;
    };
    const curPage = () => pagesPlan[pagesPlan.length - 1];

    if (itemEntries.length > 0) {
      if (curY + itemHeaderH + itemRowH > maxNonLastBottomY) startNewPage();
      curPage().push({ kind: 'ITEMS_HEADER' });
      curY += itemHeaderH;
      for (const item of itemEntries) {
        if (curY + itemRowH > maxNonLastBottomY) {
          startNewPage();
          curPage().push({ kind: 'ITEMS_HEADER' });
          curY += itemHeaderH;
        }
        curPage().push({ kind: 'ITEM_ROW', item });
        curY += itemRowH;
      }
      curY += 12;
    }

    if (quoteRes.aluminiumRows.length > 0) {
      if (curY + alumHeaderH + alumRowH > maxNonLastBottomY) startNewPage();
      curPage().push({ kind: 'ALUM_HEADER' });
      curY += alumHeaderH;
      for (const row of quoteRes.aluminiumRows) {
        if (curY + alumRowH > maxNonLastBottomY) {
          startNewPage();
          curPage().push({ kind: 'ALUM_HEADER' });
          curY += alumHeaderH;
        }
        curPage().push({ kind: 'ALUM_ROW', row });
        curY += alumRowH;
      }
      curY += 14;
    }

    // Reserve at least 2 empty lines above Terms & Conditions on final page
    if (curY + totalsCardH > maxLastBottomY) {
      startNewPage();
    }
    curPage().push({ kind: 'TOTALS_CARD' });

    return {
      itemEntries,
      summaryLines,
      pagesPlan,
      startY,
      itemHeaderH,
      itemRowH,
      alumHeaderH,
      alumRowH,
      totalsCardH,
      customerStripY,
      footerTopY,
    };
  };

  const drawTruncatedText = (
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    align: CanvasTextAlign = 'left'
  ) => {
    ctx.save();
    ctx.textAlign = align;
    let output = String(text || '');
    if (ctx.measureText(output).width > maxWidth) {
      while (output.length > 3 && ctx.measureText(`${output}...`).width > maxWidth) {
        output = output.slice(0, -1);
      }
      output = `${output}...`;
    }
    ctx.fillText(output, x, y);
    ctx.restore();
  };

  const loadExportImageSafe = async (src: string): Promise<HTMLImageElement | null> => {
    if (!isValidImageSrc(src)) return null;
    if (src.startsWith('data:') || src.startsWith('blob:')) {
      return new Promise((resolve) => {
        let settled = false;
        const done = (img: HTMLImageElement | null) => {
          if (settled) return;
          settled = true;
          resolve(img);
        };
        const timer = setTimeout(() => done(null), 2500);
        const im = new Image();
        im.onload = () => {
          clearTimeout(timer);
          done(im);
        };
        im.onerror = () => {
          clearTimeout(timer);
          done(null);
        };
        im.src = src;
      });
    }
    try {
      const controller = new AbortController();
      const fetchTimer = setTimeout(() => controller.abort(), 6000);
      const resp = await fetch(src, {
        mode: 'cors',
        cache: 'default',
        signal: controller.signal,
      });
      clearTimeout(fetchTimer);
      if (resp.ok) {
        const blob = await resp.blob();
        const objUrl = URL.createObjectURL(blob);
        const imgLoaded = await new Promise<HTMLImageElement | null>((resolve) => {
          let settled = false;
          const done = (img: HTMLImageElement | null) => {
            if (settled) return;
            settled = true;
            URL.revokeObjectURL(objUrl);
            resolve(img);
          };
          const timer = setTimeout(() => done(null), 2500);
          const im = new Image();
          im.onload = () => {
            clearTimeout(timer);
            done(im);
          };
          im.onerror = () => {
            clearTimeout(timer);
            done(null);
          };
          im.src = objUrl;
        });
        if (imgLoaded) return imgLoaded;
      }
    } catch {
      // Fallback below via crossOrigin Image load
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (img: HTMLImageElement | null) => {
        if (settled) return;
        settled = true;
        resolve(img);
      };
      const timer = setTimeout(() => done(null), 4000);
      const im = new Image();
      if (/^https?:\/\//i.test(src)) {
        im.crossOrigin = 'anonymous';
      }
      im.onload = () => {
        clearTimeout(timer);
        done(im);
      };
      im.onerror = () => {
        clearTimeout(timer);
        done(null);
      };
      im.src = src;
    });
  };

  // Shared Multi-Page A4 Official Quotation Renderer (used by Live Quotation & History Download/Share/Print)
  const renderQuotationDocumentCanvases = async (opts: {
    snap: QuoteSnapshotParams;
    quoteRes: QuotationResult;
    title: string;
    customerNameStr: string;
    customerPhoneStr: string;
    quoteRefStr: string;
    dateStr: string;
    bgUrl: string;
    savedTotalsFallback?: {
      alumTotal: number;
      hardwareTotal: number;
      glassTotal: number;
      transportRent: number;
      labourCost: number;
      grandTotal: number;
    };
  }): Promise<{
    canvas: HTMLCanvasElement;
    pageCanvases: HTMLCanvasElement[];
    title: string;
  }> => {
    const loadImg = loadExportImageSafe;
    const width = 1100;
    const a4PageHeight = 1556;
    const cfg = opts.snap.layoutConfig;
    const offsetPx = Math.max(
      0,
      Math.min(220, Math.round((cfg.topHeaderOffset ?? 0) * (1100 / 794)))
    );
    const rowGapPxCanvas = Math.round(
      Math.max(0, Math.min(150, cfg.contentRowSpacing ?? 10)) * (1100 / 794)
    );
    const isDigitalExportHeader = (cfg.headerStyle || 'USE_PIC_HEADER') === 'DIGITAL_HEADER';
    const keepProportionsExport = Boolean(cfg.keepFullLetterheadProportions);
    const fitStyleExport = keepProportionsExport ? 'FIT' : cfg.backgroundFitStyle || 'FILL';
    const rawBrightness = cfg.letterheadBrightness ?? 1.15;
    const rawOpacity = Math.max(0, Math.min(1, cfg.letterheadOpacity ?? 1));
    const darknessAlpha = Math.max(0, Math.min(0.85, (cfg.backgroundDarkness ?? 0) / 100));

    const headerTopY = 18 + offsetPx;
    const headerBottomY = 142 + offsetPx;
    const footerTopY = a4PageHeight - 62;

    const logoImg = await loadImg(activeShopLogoUrl);
    let bgImg: HTMLImageElement | null = null;
    if (cfg.showLetterheadBackground && opts.bgUrl) {
      bgImg = await loadImg(opts.bgUrl);
      if (!bgImg && opts.bgUrl !== bossLetterheadCleanImg) {
        bgImg = await loadImg(bossLetterheadCleanImg);
      }
    }

    const rawBgIsLight = bgImg
      ? detectImageSurfaceIsLight(bgImg, rawOpacity, rawBrightness, darknessAlpha)
      : false;
    const isLightCanvasPaper = Boolean(bgImg && rawBgIsLight);
    const customerStripY =
      (isDigitalExportHeader || !bgImg ? headerBottomY : 24 + offsetPx) + rowGapPxCanvas;

    const {
      summaryLines,
      pagesPlan,
      startY,
      itemHeaderH,
      itemRowH,
      alumHeaderH,
      alumRowH,
      totalsCardH,
    } = buildQuotationLayoutPlan(Boolean(bgImg), opts.snap, opts.quoteRes, opts.savedTotalsFallback);

    const totalPages = pagesPlan.length;
    const pageCanvases: HTMLCanvasElement[] = [];

    const tX = 36;
    const tW = width - 72; // 1028px
    const colWidths = [452, 102, 122, 166, 186];
    const colX = [
      tX,
      tX + colWidths[0],
      tX + colWidths[0] + colWidths[1],
      tX + colWidths[0] + colWidths[1] + colWidths[2],
      tX + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3],
      tX + tW,
    ];
    const rowBorderColor = isLightCanvasPaper
      ? 'rgba(17, 24, 39, 0.22)'
      : 'rgba(212, 175, 55, 0.28)';

    for (let pIdx = 0; pIdx < totalPages; pIdx++) {
      const pgCanvas = document.createElement('canvas');
      pgCanvas.width = width;
      pgCanvas.height = a4PageHeight;
      const pCtx = pgCanvas.getContext('2d');
      if (!pCtx) continue;

      const pageNum = pIdx + 1;
      pCtx.fillStyle = isLightCanvasPaper ? '#FFFFFF' : bgImg ? '#0A0F1C' : '#0B132B';
      pCtx.fillRect(0, 0, width, a4PageHeight);

      if (bgImg) {
        pCtx.save();
        pCtx.globalAlpha = rawOpacity;
        try {
          pCtx.filter = `brightness(${Math.round(rawBrightness * 100)}%)`;
        } catch {}
        drawBackgroundImageWithFit(
          pCtx,
          bgImg,
          width,
          a4PageHeight,
          keepProportionsExport,
          fitStyleExport
        );
        pCtx.restore();
      }

      if (darknessAlpha > 0) {
        pCtx.save();
        pCtx.fillStyle = `rgba(2, 3, 6, ${darknessAlpha})`;
        pCtx.fillRect(0, 0, width, a4PageHeight);
        pCtx.restore();
      }

      if (!bgImg) {
        pCtx.fillStyle = '#0B101A';
        pCtx.fillRect(18, headerTopY, width - 36, headerBottomY - headerTopY);
      }

      pCtx.strokeStyle = isLightCanvasPaper ? '#D4AF37' : '#F5B738';
      pCtx.lineWidth = 3;
      pCtx.strokeRect(16, 16, width - 32, a4PageHeight - 32);

      if (isDigitalExportHeader || !bgImg) {
        if (logoImg) {
          const bx = 38;
          const by = 32 + offsetPx;
          const bs = 84;
          const cx = bx + bs / 2;
          const cy = by + bs / 2;
          const radius = bs / 2;
          const drawBadgePath = () => {
            pCtx.beginPath();
            pCtx.arc(cx, cy, radius, 0, Math.PI * 2);
            pCtx.closePath();
          };
          pCtx.save();
          drawBadgePath();
          pCtx.fillStyle = '#0C0F14';
          pCtx.fill();
          pCtx.clip();
          const iw = logoImg.naturalWidth || logoImg.width || bs;
          const ih = logoImg.naturalHeight || logoImg.height || bs;
          const scale = Math.max(bs / iw, bs / ih);
          const dw = iw * scale;
          const dh = ih * scale;
          pCtx.drawImage(logoImg, cx - dw / 2, cy - dh / 2, dw, dh);
          pCtx.restore();
          pCtx.strokeStyle = '#F5B738';
          pCtx.lineWidth = 3;
          drawBadgePath();
          pCtx.stroke();
        }

        pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#F5B738';
        pCtx.font = 'bold 25px sans-serif';
        drawTruncatedText(pCtx, companyName || 'BOSS ALUMINIUM & GLASS', 138, 60 + offsetPx, 470);
        pCtx.fillStyle = isLightCanvasPaper ? '#78350F' : '#FDE68A';
        pCtx.font = '600 13.5px sans-serif';
        drawTruncatedText(pCtx, companyTagline || 'STRONGER · SMARTER · BETTER', 138, 86 + offsetPx, 470);
        pCtx.fillStyle = isLightCanvasPaper ? '#334155' : '#CBD5E1';
        pCtx.font = '12.5px sans-serif';
        drawTruncatedText(
          pCtx,
          `Phone: ${companyPhone} · ${companyAddress}${companyNtn?.trim() ? ` · NTN: ${companyNtn.trim()}` : ''}`,
          138,
          112 + offsetPx,
          470
        );

        pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#F5B738';
        pCtx.font = 'bold 17px monospace';
        drawTruncatedText(pCtx, opts.title, width - 40, 56 + offsetPx, 435, 'right');

        pCtx.fillStyle = isLightCanvasPaper ? '#78350F' : '#FDE68A';
        pCtx.font = 'bold 12.5px monospace';
        drawTruncatedText(
          pCtx,
          `${opts.quoteRefStr} · Page ${pageNum} of ${totalPages}`,
          width - 40,
          82 + offsetPx,
          435,
          'right'
        );

        pCtx.fillStyle = isLightCanvasPaper ? '#1F2937' : '#E2E8F0';
        pCtx.font = '12.5px monospace';
        drawTruncatedText(
          pCtx,
          `Date: ${opts.dateStr}${rateListEffectiveDate ? ` · Rates W.E.F: ${rateListEffectiveDate}` : ''}`,
          width - 40,
          108 + offsetPx,
          435,
          'right'
        );

        pCtx.strokeStyle = isLightCanvasPaper ? 'rgba(180, 130, 20, 0.65)' : '#F5B738';
        pCtx.lineWidth = 2;
        pCtx.beginPath();
        pCtx.moveTo(36, headerBottomY);
        pCtx.lineTo(width - 36, headerBottomY);
        pCtx.stroke();
      }

      // 100% Transparent Customer & Spec Summary Strip
      pCtx.strokeStyle = isLightCanvasPaper
        ? 'rgba(180, 130, 20, 0.4)'
        : 'rgba(212, 175, 55, 0.35)';
      pCtx.lineWidth = 1;
      pCtx.strokeRect(36, customerStripY, width - 72, 38);

      pCtx.fillStyle = isLightCanvasPaper ? '#111827' : '#E2E8F0';
      pCtx.font = '600 13px sans-serif';
      drawTruncatedText(
        pCtx,
        `Customer: ${opts.customerNameStr || 'Valued Client'}${
          opts.customerPhoneStr ? ` (${opts.customerPhoneStr})` : ''
        }`,
        50,
        customerStripY + 24,
        470,
        'left'
      );
      pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#FDE68A';
      pCtx.font = 'bold 12.5px monospace';
      drawTruncatedText(
        pCtx,
        `Color: ${normalizeOfficialColor(opts.snap.ctxColor)} · Gauge: ${formatGaugeLabel(
          opts.snap.ctxGauge
        )} · Frame: ${opts.snap.ctxFrameType}`,
        width - 50,
        customerStripY + 24,
        500,
        'right'
      );

      // Footer
      pCtx.strokeStyle = isLightCanvasPaper
        ? 'rgba(180, 130, 20, 0.45)'
        : 'rgba(245, 183, 56, 0.45)';
      pCtx.lineWidth = 1.25;
      pCtx.beginPath();
      pCtx.moveTo(36, footerTopY);
      pCtx.lineTo(width - 36, footerTopY);
      pCtx.stroke();

      if (pageNum === totalPages) {
        pCtx.fillStyle = isLightCanvasPaper ? '#334155' : '#CBD5E1';
        pCtx.font = '12px sans-serif';
        drawTruncatedText(
          pCtx,
          `Terms & Conditions: ${cfg.quotationFooterTerms || ''}`,
          40,
          a4PageHeight - 36,
          width - 310,
          'left'
        );
        pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#FDE68A';
        pCtx.font = 'bold 12px sans-serif';
        drawTruncatedText(
          pCtx,
          cfg.quotationSignatureLabel || 'Authorized Signature',
          width - 40,
          a4PageHeight - 36,
          250,
          'right'
        );
      } else {
        pCtx.fillStyle = isLightCanvasPaper ? '#334155' : '#CBD5E1';
        pCtx.font = '12px sans-serif';
        drawTruncatedText(
          pCtx,
          `Continued on Page ${pageNum + 1} of ${totalPages}...`,
          40,
          a4PageHeight - 36,
          620,
          'left'
        );
        pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#F5B738';
        pCtx.font = 'bold 12px monospace';
        drawTruncatedText(
          pCtx,
          `Page ${pageNum} of ${totalPages}`,
          width - 40,
          a4PageHeight - 36,
          200,
          'right'
        );
      }

      let y = startY;
      const blocks = pagesPlan[pIdx];
      for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
        const blk = blocks[bIdx];
        if (blk.kind === 'ITEMS_HEADER') {
          pCtx.strokeStyle = isLightCanvasPaper
            ? 'rgba(180, 130, 20, 0.45)'
            : 'rgba(245, 183, 56, 0.5)';
          pCtx.lineWidth = 1;
          pCtx.strokeRect(tX, y, tW, itemHeaderH);
          pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#F5B738';
          pCtx.font = 'bold 13px sans-serif';
          drawTruncatedText(
            pCtx,
            `PROJECT ITEMS & MEASUREMENTS (${opts.quoteRes.totalUnits} Units)`,
            tX + 12,
            y + 21,
            640,
            'left'
          );
          pCtx.font = 'bold 12px monospace';
          drawTruncatedText(pCtx, 'SPECIFICATIONS & QTY', width - 50, y + 21, 320, 'right');
          y += itemHeaderH;
        } else if (blk.kind === 'ITEM_ROW') {
          pCtx.strokeStyle = rowBorderColor;
          pCtx.lineWidth = 1;
          pCtx.strokeRect(tX, y, tW, itemRowH);
          pCtx.fillStyle = isLightCanvasPaper ? '#111827' : '#F8FAFC';
          pCtx.font = '600 13px sans-serif';
          drawTruncatedText(pCtx, blk.item.col1, tX + 12, y + 20, 350, 'left');
          pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#FDE68A';
          pCtx.font = '12.5px monospace';
          drawTruncatedText(pCtx, blk.item.col2, tX + 380, y + 20, 460, 'left');
          pCtx.fillStyle = isLightCanvasPaper ? '#047857' : '#34D399';
          pCtx.font = 'bold 12.5px monospace';
          drawTruncatedText(pCtx, blk.item.col3, width - 50, y + 20, 150, 'right');
          y += itemRowH;
          const nextKind = blocks[bIdx + 1]?.kind;
          if (nextKind && nextKind !== 'ITEM_ROW') y += 12;
        } else if (blk.kind === 'ALUM_HEADER') {
          pCtx.strokeStyle = isLightCanvasPaper
            ? 'rgba(17, 24, 39, 0.3)'
            : 'rgba(212, 175, 55, 0.48)';
          pCtx.lineWidth = 1;
          pCtx.strokeRect(tX, y, tW, alumHeaderH);
          for (let c = 1; c <= 4; c++) {
            pCtx.beginPath();
            pCtx.moveTo(colX[c], y);
            pCtx.lineTo(colX[c], y + alumHeaderH);
            pCtx.stroke();
          }
          pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#FDE68A';
          pCtx.font = 'bold 13px sans-serif';
          drawTruncatedText(pCtx, 'Section / Item', colX[0] + 14, y + 23, colWidths[0] - 24, 'left');
          drawTruncatedText(
            pCtx,
            'Bars',
            colX[1] + colWidths[1] / 2,
            y + 23,
            colWidths[1] - 12,
            'center'
          );
          drawTruncatedText(
            pCtx,
            'Feet',
            colX[2] + colWidths[2] / 2,
            y + 23,
            colWidths[2] - 12,
            'center'
          );
          drawTruncatedText(pCtx, 'Rate/ft', colX[4] - 14, y + 23, colWidths[3] - 20, 'right');
          drawTruncatedText(pCtx, 'Amount', colX[5] - 14, y + 23, colWidths[4] - 20, 'right');
          y += alumHeaderH;
        } else if (blk.kind === 'ALUM_ROW') {
          const r = blk.row;
          pCtx.strokeStyle = rowBorderColor;
          pCtx.lineWidth = 1;
          pCtx.strokeRect(tX, y, tW, alumRowH);
          for (let c = 1; c <= 4; c++) {
            pCtx.beginPath();
            pCtx.moveTo(colX[c], y);
            pCtx.lineTo(colX[c], y + alumRowH);
            pCtx.stroke();
          }
          pCtx.fillStyle = isLightCanvasPaper ? '#111827' : '#FFFFFF';
          pCtx.font = '600 13.5px sans-serif';
          drawTruncatedText(
            pCtx,
            `${resolveSectionLabel(r.section)} (${formatGaugeLabel(r.gauge)})`,
            colX[0] + 14,
            y + 22,
            colWidths[0] - 24,
            'left'
          );
          pCtx.fillStyle = isLightCanvasPaper ? '#1F2937' : '#E2E8F0';
          pCtx.font = '13.5px monospace';
          drawTruncatedText(
            pCtx,
            String(r.bars),
            colX[1] + colWidths[1] / 2,
            y + 22,
            colWidths[1] - 12,
            'center'
          );
          drawTruncatedText(
            pCtx,
            String(r.totalFt),
            colX[2] + colWidths[2] / 2,
            y + 22,
            colWidths[2] - 12,
            'center'
          );
          drawTruncatedText(
            pCtx,
            `Rs ${Math.round(r.ratePerFt).toLocaleString()}`,
            colX[4] - 14,
            y + 22,
            colWidths[3] - 20,
            'right'
          );
          pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#F5B738';
          pCtx.font = 'bold 14px monospace';
          drawTruncatedText(
            pCtx,
            `Rs ${Math.round(r.cost).toLocaleString()}`,
            colX[5] - 14,
            y + 22,
            colWidths[4] - 20,
            'right'
          );
          y += alumRowH;
          const nextKind = blocks[bIdx + 1]?.kind;
          if (nextKind && nextKind !== 'ALUM_ROW') y += 14;
        } else if (blk.kind === 'TOTALS_CARD') {
          pCtx.strokeStyle = isLightCanvasPaper
            ? 'rgba(180, 130, 20, 0.45)'
            : 'rgba(212, 175, 55, 0.45)';
          pCtx.lineWidth = 1.25;
          pCtx.strokeRect(tX, y, tW, totalsCardH);

          let ty = y + 26;
          summaryLines.forEach((sl) => {
            if (sl.tone === 'grand') {
              pCtx.strokeStyle = isLightCanvasPaper
                ? 'rgba(180, 130, 20, 0.65)'
                : 'rgba(245, 183, 56, 0.65)';
              pCtx.lineWidth = 1.5;
              pCtx.beginPath();
              pCtx.moveTo(tX + 16, ty - 15);
              pCtx.lineTo(tX + tW - 16, ty - 15);
              pCtx.stroke();
              ty += 5;
              pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#F5B738';
              pCtx.font = 'bold 18px monospace';
              drawTruncatedText(pCtx, sl.label, tX + 18, ty, 620, 'left');
              drawTruncatedText(pCtx, sl.value, tX + tW - 18, ty, 320, 'right');
            } else {
              pCtx.fillStyle =
                sl.tone === 'green'
                  ? isLightCanvasPaper
                    ? '#047857'
                    : '#34D399'
                  : sl.tone === 'amber'
                  ? isLightCanvasPaper
                    ? '#92400E'
                    : '#FCD34D'
                  : isLightCanvasPaper
                  ? '#1F2937'
                  : '#CBD5E1';
              pCtx.font = sl.tone === 'amber' ? 'bold 13.5px monospace' : '13.5px monospace';
              drawTruncatedText(pCtx, sl.label, tX + 18, ty, 660, 'left');

              pCtx.fillStyle =
                sl.tone === 'green'
                  ? isLightCanvasPaper
                    ? '#047857'
                    : '#34D399'
                  : sl.tone === 'amber'
                  ? isLightCanvasPaper
                    ? '#92400E'
                    : '#F5B738'
                  : isLightCanvasPaper
                  ? '#111827'
                  : '#FFFFFF';
              pCtx.font = 'bold 14px monospace';
              drawTruncatedText(pCtx, sl.value, tX + tW - 18, ty, 280, 'right');
            }
            ty += 30;
          });
          y += totalsCardH;
        }
      }

      pageCanvases.push(pgCanvas);
    }

    const stitchMulti = (pages: HTMLCanvasElement[]): HTMLCanvasElement => {
      if (pages.length === 1) return pages[0];
      const gap = 24;
      const totalH = pages.reduce((sum, c) => sum + c.height, 0) + gap * (pages.length - 1);
      const composite = document.createElement('canvas');
      composite.width = width;
      composite.height = totalH;
      const cCtx = composite.getContext('2d');
      if (cCtx) {
        cCtx.fillStyle = '#05070B';
        cCtx.fillRect(0, 0, width, totalH);
        let offsetY = 0;
        for (const pg of pages) {
          cCtx.drawImage(pg, 0, offsetY);
          offsetY += pg.height + gap;
        }
      }
      return composite;
    };

    const canvas = stitchMulti(pageCanvases);
    return { canvas, pageCanvases, title: opts.title };
  };

  // High-Resolution A4 Multi-Page Canvas Builder for Quotation & All Charts (used for PNG, PDF & Print)
  const buildChartExportCanvas = async (
    chartType: 'CUTTING' | 'LENGTH' | 'GLASS' | 'QUOTATION'
  ): Promise<{
    canvas: HTMLCanvasElement;
    pageCanvases: HTMLCanvasElement[];
    title: string;
  } | null> => {
    if (chartType === 'QUOTATION') {
      return renderQuotationDocumentCanvases({
        snap: liveQuoteSnapshot,
        quoteRes: activeQuote,
        title: 'OFFICIAL QUOTATION',
        customerNameStr: customerName || 'Valued Client',
        customerPhoneStr: customerPhone,
        quoteRefStr: quoteRefNumber,
        dateStr: new Date().toLocaleDateString('en-GB'),
        bgUrl: safeLetterheadBgUrl,
      });
    }

    const loadImg = loadExportImageSafe;
    const width = 1100;
    const a4PageHeight = 1556; // Exact 210:297 A4 Portrait aspect ratio (1100 * 297 / 210)
    const offsetPx = Math.max(
      0,
      Math.min(220, Math.round((layoutConfig.topHeaderOffset ?? 0) * (1100 / 794)))
    );
    const rowGapPxCanvas = Math.round(
      Math.max(0, Math.min(150, layoutConfig.contentRowSpacing ?? 10)) * (1100 / 794)
    );
    const isDigitalExportHeader =
      (layoutConfig.headerStyle || 'USE_PIC_HEADER') === 'DIGITAL_HEADER';
    const keepProportionsExport = Boolean(layoutConfig.keepFullLetterheadProportions);
    const fitStyleExport = keepProportionsExport ? 'FIT' : (layoutConfig.backgroundFitStyle || 'FILL');
    const rawBrightness = layoutConfig.letterheadBrightness ?? 1.15;
    const rawOpacity = Math.max(0, Math.min(1, layoutConfig.letterheadOpacity ?? 1));
    const darknessAlpha = Math.max(
      0,
      Math.min(0.85, (layoutConfig.backgroundDarkness ?? 0) / 100)
    );

    const headerTopY = 18 + offsetPx;
    const headerBottomY = 142 + offsetPx;
    const footerTopY = a4PageHeight - 62;
    const maxContentBottomY = footerTopY - 16;

    const logoImg = await loadImg(activeShopLogoUrl);
    let bgImg: HTMLImageElement | null = null;
    if (layoutConfig.showLetterheadBackground && safeLetterheadBgUrl) {
      bgImg = await loadImg(safeLetterheadBgUrl);
      if (!bgImg && safeLetterheadBgUrl !== bossLetterheadCleanImg) {
        bgImg = await loadImg(bossLetterheadCleanImg);
      }
    }

    const rawBgIsLight = bgImg ? detectImageSurfaceIsLight(bgImg, rawOpacity, rawBrightness, darknessAlpha) : false;
    const isLightCanvasPaper = Boolean(bgImg && rawBgIsLight);
    const customerStripY = (isDigitalExportHeader || !bgImg ? headerBottomY : 24 + offsetPx) + rowGapPxCanvas;

    const renderA4PageShell = (
      ctx: CanvasRenderingContext2D,
      pageNum: number,
      totalPages: number,
      docTitle: string
    ) => {
      // Base canvas fill (white when light letterhead is active; only dark navy when no picture background)
      ctx.fillStyle = isLightCanvasPaper ? '#FFFFFF' : bgImg ? '#0A0F1C' : '#0B132B';
      ctx.fillRect(0, 0, width, a4PageHeight);

      // Full luxury royal letterhead frame with Fit/Crop/Fill & Proportions support
      if (bgImg) {
        ctx.save();
        ctx.globalAlpha = rawOpacity;
        try {
          ctx.filter = `brightness(${Math.round(rawBrightness * 100)}%)`;
        } catch {}
        drawBackgroundImageWithFit(ctx, bgImg, width, a4PageHeight, keepProportionsExport, fitStyleExport);
        ctx.restore();
      }

      // Universal Background Darkness / Contrast Overlay (works in both Digital & Picture modes)
      if (darknessAlpha > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(2, 3, 6, ${darknessAlpha})`;
        ctx.fillRect(0, 0, width, a4PageHeight);
        ctx.restore();
      }

      // Header band stays 100% transparent whenever picture background is active
      if (!bgImg) {
        ctx.fillStyle = '#0B101A';
        ctx.fillRect(18, headerTopY, width - 36, headerBottomY - headerTopY);
      }

      // Outer Gold A4 Border
      ctx.strokeStyle = isLightCanvasPaper ? '#D4AF37' : '#F5B738';
      ctx.lineWidth = 3;
      ctx.strokeRect(16, 16, width - 32, a4PageHeight - 32);

      if (isDigitalExportHeader || !bgImg) {
        if (logoImg) {
          const bx = 38;
          const by = 32 + offsetPx;
          const bs = 84;
          const cx = bx + bs / 2;
          const cy = by + bs / 2;
          const radius = bs / 2;
          const drawBadgePath = () => {
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.closePath();
          };
          ctx.save();
          drawBadgePath();
          ctx.fillStyle = '#0C0F14';
          ctx.fill();
          ctx.clip();
          const iw = logoImg.naturalWidth || logoImg.width || bs;
          const ih = logoImg.naturalHeight || logoImg.height || bs;
          const scale = Math.max(bs / iw, bs / ih);
          const dw = iw * scale;
          const dh = ih * scale;
          ctx.drawImage(logoImg, cx - dw / 2, cy - dh / 2, dw, dh);
          ctx.restore();
          ctx.strokeStyle = '#F5B738';
          ctx.lineWidth = 3;
          drawBadgePath();
          ctx.stroke();
        }

        ctx.fillStyle = isLightCanvasPaper ? '#92400E' : '#F5B738';
        ctx.font = 'bold 25px sans-serif';
        drawTruncatedText(ctx, companyName || 'BOSS ALUMINIUM & GLASS', 138, 60 + offsetPx, 470);
        ctx.fillStyle = isLightCanvasPaper ? '#78350F' : '#FDE68A';
        ctx.font = '600 13.5px sans-serif';
        drawTruncatedText(ctx, companyTagline || 'STRONGER · SMARTER · BETTER', 138, 86 + offsetPx, 470);
        ctx.fillStyle = isLightCanvasPaper ? '#334155' : '#CBD5E1';
        ctx.font = '12.5px sans-serif';
        drawTruncatedText(
          ctx,
          `Phone: ${companyPhone} · ${companyAddress}${companyNtn?.trim() ? ` · NTN: ${companyNtn.trim()}` : ''}`,
          138,
          112 + offsetPx,
          470
        );

        ctx.fillStyle = isLightCanvasPaper ? '#92400E' : '#F5B738';
        ctx.font = 'bold 17px monospace';
        drawTruncatedText(ctx, `${docTitle}`, width - 40, 56 + offsetPx, 435, 'right');

        ctx.fillStyle = isLightCanvasPaper ? '#78350F' : '#FDE68A';
        ctx.font = 'bold 12.5px monospace';
        drawTruncatedText(
          ctx,
          `${quoteRefNumber} · Page ${pageNum} of ${totalPages}`,
          width - 40,
          82 + offsetPx,
          435,
          'right'
        );

        ctx.fillStyle = isLightCanvasPaper ? '#1F2937' : '#E2E8F0';
        ctx.font = '12.5px monospace';
        drawTruncatedText(
          ctx,
          `Date: ${new Date().toLocaleDateString('en-GB')}${
            rateListEffectiveDate ? ` · Rates W.E.F: ${rateListEffectiveDate}` : ''
          }`,
          width - 40,
          108 + offsetPx,
          435,
          'right'
        );

        ctx.strokeStyle = isLightCanvasPaper ? 'rgba(180, 130, 20, 0.65)' : '#F5B738';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(36, headerBottomY);
        ctx.lineTo(width - 36, headerBottomY);
        ctx.stroke();
      }

      // 100% Transparent Customer & Spec Summary Strip on every page (border only)
      ctx.strokeStyle = isLightCanvasPaper
        ? 'rgba(180, 130, 20, 0.4)'
        : 'rgba(212, 175, 55, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(36, customerStripY, width - 72, 38);

      ctx.fillStyle = isLightCanvasPaper ? '#111827' : '#E2E8F0';
      ctx.font = '600 13px sans-serif';
      drawTruncatedText(
        ctx,
        `Customer: ${customerName || 'Valued Client'}${customerPhone ? ` (${customerPhone})` : ''}`,
        50,
        customerStripY + 24,
        470,
        'left'
      );
      ctx.fillStyle = isLightCanvasPaper ? '#92400E' : '#FDE68A';
      ctx.font = 'bold 12.5px monospace';
      drawTruncatedText(
        ctx,
        `Color: ${normalizeOfficialColor(ctxColor)} · Gauge: ${formatGaugeLabel(ctxGauge)} · Frame: ${ctxFrameType}`,
        width - 50,
        customerStripY + 24,
        500,
        'right'
      );

      // Transparent Footer Bar with adaptive crisp text
      ctx.strokeStyle = isLightCanvasPaper
        ? 'rgba(180, 130, 20, 0.45)'
        : 'rgba(245, 183, 56, 0.45)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(36, footerTopY);
      ctx.lineTo(width - 36, footerTopY);
      ctx.stroke();

      if (pageNum === totalPages) {
        ctx.fillStyle = isLightCanvasPaper ? '#334155' : '#CBD5E1';
        ctx.font = '12px sans-serif';
        drawTruncatedText(
          ctx,
          `Terms & Conditions: ${layoutConfig.quotationFooterTerms || ''}`,
          40,
          a4PageHeight - 36,
          width - 310,
          'left'
        );
        ctx.fillStyle = isLightCanvasPaper ? '#92400E' : '#FDE68A';
        ctx.font = 'bold 12px sans-serif';
        drawTruncatedText(
          ctx,
          layoutConfig.quotationSignatureLabel || 'Authorized Signature',
          width - 40,
          a4PageHeight - 36,
          250,
          'right'
        );
      } else {
        ctx.fillStyle = isLightCanvasPaper ? '#334155' : '#CBD5E1';
        ctx.font = '12px sans-serif';
        drawTruncatedText(
          ctx,
          `Continued on Page ${pageNum + 1} of ${totalPages}...`,
          40,
          a4PageHeight - 36,
          620,
          'left'
        );
        ctx.fillStyle = isLightCanvasPaper ? '#92400E' : '#F5B738';
        ctx.font = 'bold 12px monospace';
        drawTruncatedText(
          ctx,
          `Page ${pageNum} of ${totalPages}`,
          width - 40,
          a4PageHeight - 36,
          200,
          'right'
        );
      }
    };

    const stitchCanvasesVertical = (pages: HTMLCanvasElement[]): HTMLCanvasElement => {
      if (pages.length === 1) return pages[0];
      const gap = 24;
      const totalH = pages.reduce((sum, c) => sum + c.height, 0) + gap * (pages.length - 1);
      const composite = document.createElement('canvas');
      composite.width = width;
      composite.height = totalH;
      const cCtx = composite.getContext('2d');
      if (cCtx) {
        cCtx.fillStyle = '#05070B';
        cCtx.fillRect(0, 0, width, totalH);
        let offsetY = 0;
        for (const pg of pages) {
          cCtx.drawImage(pg, 0, offsetY);
          offsetY += pg.height + gap;
        }
      }
      return composite;
    };

    // Non-Quotation Charts: CUTTING, LENGTH, GLASS (also cleanly A4 multi-page paginated)
    const lines: { left: string; mid?: string; right: string; highlight?: boolean }[] = [];
    let title = 'OFFICIAL CHART';

    if (chartType === 'CUTTING') {
      title = 'WORKSHOP CUTTING CHART & BAR OPTIMIZATION';
      Object.entries(sectionPiecesMap).forEach(([sec, pcs]) => {
        const packed = packSection(pcs, barLengthsFor(sec));
        lines.push({
          left: `SECTION: ${resolveSectionLabel(sec)} (${sec})`,
          right: `${packed.bins.length} Bar(s)`,
          highlight: true,
        });
        packed.bins.forEach((bar, bIdx) => {
          lines.push({
            left: `  BAR #${bIdx + 1} (${bar.lenFt} FT ${bar.isCustom ? 'OFFCUT' : 'BAR'})`,
            right: `Waste: ${formatDim(Math.max(0, bar.remainInches), measurementUnit)}`,
          });
          bar.pieces.forEach((p) => {
            lines.push({
              left: `    • ${p.source} — ${p.label}`,
              right: formatDim(p.length, measurementUnit),
            });
          });
        });
      });
    } else if (chartType === 'LENGTH') {
      title = 'STOCK BAR LENGTH CHART & ORDER TALLY';
      let grandBars = 0;
      let grandFt = 0;
      Object.entries(sectionPiecesMap).forEach(([sec, pcs]) => {
        const packed = packSection(pcs, barLengthsFor(sec));
        let tBars = 0;
        let tFt = 0;
        const bd = Object.entries(packed.tally)
          .sort((a, b) => Number(b[0]) - Number(a[0]))
          .map(([len, info]) => {
            tBars += info.count;
            tFt += Number(len) * info.count;
            return `${len}FT x ${info.count}`;
          })
          .join(' · ');
        grandBars += tBars;
        grandFt += tFt;
        lines.push({
          left: `${resolveSectionLabel(sec)} (${sec})`,
          mid: bd,
          right: `${tBars} Bars (${tFt} ft)`,
        });
      });
      lines.push({
        left: 'GRAND TOTAL STOCK BARS & FEET',
        right: `${grandBars} Bars · ${grandFt} Feet`,
        highlight: true,
      });
    } else {
      title = 'GLASS CUTTING SCHEDULE & TOTAL BILL';
      glassCuts.forEach((g) => {
        lines.push({
          left: `${g.frameLabel} (${
            g.glassGauge === 'DG' ? `DG Glass ${g.glassColor}` : `${g.glassGauge}mm ${g.glassColor}`
          })`,
          mid: `Cut: ${formatDim(g.gWpanel, measurementUnit)} x ${formatDim(g.gH, measurementUnit)} | Bill: ${g.billedWFt}x${g.billedHFt}ft`,
          right: `${g.pieces} Pcs · ${g.sqft.toFixed(2)} Sq.Ft`,
        });
      });
      activeQuote.glassLines.forEach((gl) => {
        lines.push({
          left: `${gl.description}`,
          mid: `${gl.sqft.toFixed(2)} Sq.Ft @ Rs ${gl.rate}/sq.ft`,
          right: `Rs ${Math.round(gl.total).toLocaleString()}`,
        });
      });
      lines.push({
        left: `GRAND TOTAL GLASS (${totalGlassPieces} Pcs · ${totalGlassSqFt.toFixed(2)} Sq.Ft)`,
        right: `Rs ${Math.round(activeQuote.glassTotal).toLocaleString()}`,
        highlight: true,
      });
    }

    const rowH = 38;
    const startY = customerStripY + 46;
    const rowsPerPage = Math.max(1, Math.floor((maxContentBottomY - startY) / rowH));
    const chunks: typeof lines[] = [];
    for (let i = 0; i < lines.length; i += rowsPerPage) {
      chunks.push(lines.slice(i, i + rowsPerPage));
    }
    if (chunks.length === 0) chunks.push([]);

    const totalPages = chunks.length;
    const pageCanvases: HTMLCanvasElement[] = [];

    for (let pIdx = 0; pIdx < totalPages; pIdx++) {
      const pgCanvas = document.createElement('canvas');
      pgCanvas.width = width;
      pgCanvas.height = a4PageHeight;
      const pCtx = pgCanvas.getContext('2d');
      if (!pCtx) continue;

      renderA4PageShell(pCtx, pIdx + 1, totalPages, title);

      let y = startY;
      chunks[pIdx].forEach((ln) => {
        pCtx.strokeStyle = ln.highlight
          ? isLightCanvasPaper
            ? 'rgba(180, 130, 20, 0.55)'
            : 'rgba(245, 183, 56, 0.5)'
          : isLightCanvasPaper
          ? 'rgba(17, 24, 39, 0.22)'
          : 'rgba(212, 175, 55, 0.25)';
        pCtx.lineWidth = 1;
        pCtx.strokeRect(36, y, width - 72, 34);

        pCtx.fillStyle = ln.highlight
          ? isLightCanvasPaper
            ? '#92400E'
            : '#F5B738'
          : isLightCanvasPaper
          ? '#111827'
          : '#F8FAFC';
        pCtx.font = ln.highlight ? 'bold 14.5px sans-serif' : '13.5px sans-serif';
        drawTruncatedText(pCtx, ln.left, 50, y + 22, ln.mid ? 375 : 720, 'left');

        if (ln.mid) {
          pCtx.fillStyle = isLightCanvasPaper ? '#92400E' : '#FDE68A';
          pCtx.font = '12.5px monospace';
          drawTruncatedText(pCtx, ln.mid, 438, y + 22, 390, 'left');
        }

        pCtx.fillStyle = ln.highlight
          ? isLightCanvasPaper
            ? '#92400E'
            : '#F5B738'
          : isLightCanvasPaper
          ? '#047857'
          : '#34D399';
        pCtx.font = ln.highlight ? 'bold 15px monospace' : 'bold 13.5px monospace';
        drawTruncatedText(pCtx, ln.right, width - 50, y + 22, 240, 'right');
        y += rowH;
      });

      pageCanvases.push(pgCanvas);
    }

    const canvas = stitchCanvasesVertical(pageCanvases);
    return { canvas, pageCanvases, title };
  };

  // High-Resolution Multi-Page A4 Canvas Builder for Saved History Quotation Item (includes ALL extraPieces & exact saved state)
  const buildHistoryExportCanvas = async (
    item: SavedQuotation
  ): Promise<{
    canvas: HTMLCanvasElement;
    pageCanvases: HTMLCanvasElement[];
    title: string;
  } | null> => {
    const safeParseArr = <T,>(json?: string): T[] => {
      if (!json || typeof json !== 'string') return [];
      try {
        const parsed = JSON.parse(json);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };
    const safeParseObj = <T extends Record<string, any>>(json?: string): T | null => {
      if (!json || typeof json !== 'string') return null;
      try {
        const parsed = JSON.parse(json);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch {
        return null;
      }
    };

    const parsedWindows = safeParseArr<WindowItem>(item.windowsJson);
    const parsedDgWindows = safeParseArr<DgWindowItem>(item.dgWindowsJson);
    const parsedDoors = safeParseArr<DoorItem>(item.doorsJson);
    const parsedFix = safeParseArr<FixFrameItem>(item.fixframesJson);
    const parsedOpenable = safeParseArr<OpenableWindowItem>(item.openableWindowsJson);
    const parsedSliding = safeParseArr<SlidingDoorItem>(item.slidingDoorsJson);
    const parsedExtras = safeParseArr<ExtraPiece>(
      item.extraPiecesJson && item.extraPiecesJson !== '[]'
        ? item.extraPiecesJson
        : item.projectExtrasJson
    );

    const parsedRates = safeParseObj<Record<string, Record<string, Record<string, number>>>>(
      item.customRatesJson
    );
    const parsedGlassRates = safeParseObj<Record<string, Record<string, number>>>(
      item.glassRatesJson
    );
    const parsedCustomSections = item.customSectionsJson
      ? safeParseArr<string>(item.customSectionsJson)
      : customSections;
    const parsedHiddenSections = item.hiddenSectionsJson
      ? safeParseArr<string>(item.hiddenSectionsJson)
      : hiddenSections;
    const parsedLh = safeParseObj<{
      customLetterheadBgUrl?: string;
      sheetConfig?: Partial<ClientAppLayoutControlConfig>;
    }>(item.letterheadConfigJson);

    const histLayoutConfig: ClientAppLayoutControlConfig = {
      ...layoutConfig,
      ...(parsedLh?.sheetConfig || {}),
    };
    const histBgUrl =
      parsedLh?.customLetterheadBgUrl && isValidImageSrc(parsedLh.customLetterheadBgUrl)
        ? parsedLh.customLetterheadBgUrl
        : safeLetterheadBgUrl;

    const histSnap: QuoteSnapshotParams = {
      windows: parsedWindows,
      dgWindows: parsedDgWindows,
      doors: parsedDoors,
      fixframes: parsedFix,
      openableWindows: parsedOpenable,
      slidingDoors: parsedSliding,
      projectExtras: parsedExtras,
      ctxGauge: item.gauge ? normalizeGauge(item.gauge) : ctxGauge,
      ctxGaugeMode: item.ctxGaugeMode || ctxGaugeMode,
      ctxColor: item.color ? normalizeOfficialColor(item.color) : ctxColor,
      ctxFrameType: item.frameType || ctxFrameType,
      ctxGlassMode: item.ctxGlassMode || ctxGlassMode,
      ctxGlassGauge: item.ctxGlassGauge || ctxGlassGauge,
      ctxGlassColor: item.ctxGlassColor || ctxGlassColor,
      glassFittingOption: item.glassFittingOption || glassFittingOption,
      measurementUnit: item.unit || measurementUnit,
      rates: parsedRates || rates,
      glassRates: parsedGlassRates || glassRates,
      customSections: parsedCustomSections,
      hiddenSections: parsedHiddenSections,
      hardwareRate:
        typeof item.hardwareRate === 'number' && !Number.isNaN(item.hardwareRate)
          ? item.hardwareRate
          : hardwareRate,
      markupPct:
        typeof item.discount === 'number' && !Number.isNaN(item.discount)
          ? item.discount
          : markupPct,
      transportRent:
        typeof item.transportRent === 'number' && !Number.isNaN(item.transportRent)
          ? item.transportRent
          : 0,
      labourCost:
        typeof item.labourCost === 'number' && !Number.isNaN(item.labourCost)
          ? item.labourCost
          : 0,
      layoutConfig: histLayoutConfig,
    };

    const histQuote = calculateQuotationFromSnapshot(histSnap, histSnap.ctxFrameType);
    const useSavedTotalsFallback =
      item.grandTotal > 0 &&
      !item.customRatesJson &&
      Math.abs(histQuote.grandTotal - item.grandTotal) > 2
        ? {
            alumTotal: item.alumTotal,
            hardwareTotal: item.hardwareTotal,
            glassTotal: item.glassTotal,
            transportRent: item.transportRent,
            labourCost: item.labourCost,
            grandTotal: item.grandTotal,
          }
        : undefined;

    return renderQuotationDocumentCanvases({
      snap: histSnap,
      quoteRes: histQuote,
      title: 'OFFICIAL QUOTATION',
      customerNameStr: item.customerName || item.label || 'Valued Client',
      customerPhoneStr: item.customerPhone || '',
      quoteRefStr: item.quoteNumber || quoteRefNumber,
      dateStr: item.timestamp,
      bgUrl: histBgUrl,
      savedTotalsFallback: useSavedTotalsFallback,
    });
  };

  const buildExportFilesForTarget = async (
    target:
      | { kind: 'CHART'; chartType: 'CUTTING' | 'LENGTH' | 'GLASS' | 'QUOTATION' }
      | { kind: 'HISTORY'; item: SavedQuotation }
  ): Promise<{
    title: string;
    pngFile: File;
    pngFiles: File[];
    pdfFile: File;
    pngUrl: string;
    pngUrls: string[];
    pdfUrl: string;
  } | null> => {
    const built =
      target.kind === 'HISTORY'
        ? await buildHistoryExportCanvas(target.item)
        : await buildChartExportCanvas(target.chartType);
    if (!built) return null;

    const { canvas, pageCanvases, title } = built;
    const baseSlug =
      target.kind === 'HISTORY'
        ? `Boss-Quotation-${(target.item.customerName || 'Client').replace(/\s+/g, '-')}-${target.item.id}`
        : `Boss-${target.chartType.toLowerCase()}-${Date.now()}`;

    const pdfBlob =
      pageCanvases && pageCanvases.length > 0
        ? canvasesToPdfBlob(pageCanvases)
        : canvasToPdfBlob(canvas);
    const pdfFile = new File([pdfBlob], `${baseSlug}.pdf`, { type: 'application/pdf' });

    const sourceCanvases = pageCanvases && pageCanvases.length > 0 ? pageCanvases : [canvas];
    const isQuotationTarget =
      target.kind === 'HISTORY' || (target.kind === 'CHART' && target.chartType === 'QUOTATION');
    const pngFiles: File[] = [];
    for (let idx = 0; idx < sourceCanvases.length; idx++) {
      const pgCanvas = sourceCanvases[idx];
      const pageFileName =
        sourceCanvases.length > 1
          ? isQuotationTarget
            ? `Quotation-Page-${idx + 1}.png`
            : `${baseSlug}-Page-${idx + 1}.png`
          : isQuotationTarget
          ? `Quotation-Page-1.png`
          : `${baseSlug}.png`;
      const pgBlob = await new Promise<Blob | null>((resolve) => {
        try {
          pgCanvas.toBlob((b) => resolve(b), 'image/png');
        } catch {
          resolve(null);
        }
      });
      if (pgBlob) {
        pngFiles.push(new File([pgBlob], pageFileName, { type: 'image/png' }));
      } else {
        try {
          pngFiles.push(dataUrlToFile(pgCanvas.toDataURL('image/png'), pageFileName));
        } catch {}
      }
    }

    if (pngFiles.length === 0) return null;
    const pngUrls = pngFiles.map((f) => URL.createObjectURL(f));

    return {
      title,
      pngFile: pngFiles[0],
      pngFiles,
      pdfFile,
      pngUrl: pngUrls[0],
      pngUrls,
      pdfUrl: URL.createObjectURL(pdfFile),
    };
  };

  useEffect(() => {
    let cancelled = false;
    setPreparedExportAssets((prev) => {
      prev?.pngUrls?.forEach((u) => URL.revokeObjectURL(u));
      if (prev?.pdfUrl) URL.revokeObjectURL(prev.pdfUrl);
      return null;
    });
    if (!shareModalTarget) {
      setIsPreparingExport(false);
      return;
    }
    setIsPreparingExport(true);
    buildExportFilesForTarget(shareModalTarget)
      .then((res) => {
        if (cancelled) {
          res?.pngUrls?.forEach((u) => URL.revokeObjectURL(u));
          if (res?.pdfUrl) URL.revokeObjectURL(res.pdfUrl);
          return;
        }
        setPreparedExportAssets(res);
      })
      .catch(() => {
        if (!cancelled) setPreparedExportAssets(null);
      })
      .finally(() => {
        if (!cancelled) setIsPreparingExport(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareModalTarget]);

  // Unified Export / Share Executor (uses pre-built per-page PNG files & PDF synchronously)
  const executeExportTarget = async (
    target:
      | { kind: 'CHART'; chartType: 'CUTTING' | 'LENGTH' | 'GLASS' | 'QUOTATION' }
      | { kind: 'HISTORY'; item: SavedQuotation },
    format: 'PNG' | 'PDF',
    action: 'SHARE' | 'DOWNLOAD',
    customToastMsg?: string
  ) => {
    setIsGeneratingExport(format);
    try {
      let filesToExport: File[] = preparedExportAssets
        ? format === 'PDF'
          ? [preparedExportAssets.pdfFile]
          : preparedExportAssets.pngFiles
        : [];
      let docTitle = preparedExportAssets?.title || 'Official Quotation';

      if (filesToExport.length === 0) {
        const freshlyBuilt = await buildExportFilesForTarget(target);
        if (!freshlyBuilt) {
          showSettingsToast('Unable to render document for export.');
          return;
        }
        docTitle = freshlyBuilt.title;
        filesToExport =
          format === 'PDF' ? [freshlyBuilt.pdfFile] : freshlyBuilt.pngFiles;
        freshlyBuilt.pngUrls.forEach((u) => URL.revokeObjectURL(u));
        URL.revokeObjectURL(freshlyBuilt.pdfUrl);
      }

      if (action === 'DOWNLOAD') {
        await downloadFilesSequentially(filesToExport, 420);
        showSettingsToast(
          customToastMsg ||
            (format === 'PDF'
              ? `✅ PDF Document mobile mein save ho gayi: ${filesToExport[0].name}`
              : filesToExport.length > 1
              ? `✅ ${filesToExport.length} separate A4 page images saved!`
              : `✅ Picture (PNG) save ho gayi: ${filesToExport[0].name}`)
        );
        setShareModalTarget(null);
      } else {
        const shareResult = await shareOrDownloadFiles({
          files: filesToExport,
          title: 'BOSS Quotation',
          text:
            target.kind === 'HISTORY'
              ? `${companyName} — Official Quotation for ${target.item.customerName || target.item.label} (Rs ${Math.round(
                  target.item.grandTotal
                ).toLocaleString()})`
              : `${companyName} — ${docTitle} for ${customerName || 'Valued Client'} (Net Total: Rs ${Math.round(
                  activeQuote.grandTotal
                ).toLocaleString()})`,
          alsoDownloadOnFallback: true,
        });
        if (shareResult === 'shared') {
          showSettingsToast(
            format === 'PDF'
              ? '✅ PDF Document shared!'
              : filesToExport.length > 1
              ? `✅ ${filesToExport.length} Quotation Page Images shared!`
              : '✅ Picture (PNG) shared!'
          );
          setShareModalTarget(null);
        } else if (shareResult === 'downloaded') {
          showSettingsToast(
            filesToExport.length > 1
              ? `${filesToExport.length} page images saved to Downloads — ready to attach in WhatsApp`
              : 'File saved to Downloads — ready to attach in WhatsApp'
          );
          setShareModalTarget(null);
        }
      }
    } finally {
      setIsGeneratingExport(null);
    }
  };

  // Chrome-Style Multi-Page A4 Print Preview Handler (Quotation, Glass, Cutting, Length & History)
  const handlePrintDocument = async (
    target:
      | { kind: 'CHART'; chartType: 'CUTTING' | 'LENGTH' | 'GLASS' | 'QUOTATION' }
      | { kind: 'HISTORY'; item: SavedQuotation }
  ) => {
    try {
      const built =
        target.kind === 'HISTORY'
          ? await buildHistoryExportCanvas(target.item)
          : await buildChartExportCanvas(target.chartType);
      if (!built) {
        showSettingsToast('Print page tayyar karne mein masla aaya.');
        return;
      }

      const { canvas, pageCanvases, title } = built;
      const previewImageUrl = canvas.toDataURL('image/png');
      const previewImageUrls = (pageCanvases && pageCanvases.length > 0 ? pageCanvases : [canvas]).map(
        (c) => c.toDataURL('image/png')
      );
      const pdfBlob =
        pageCanvases && pageCanvases.length > 0
          ? canvasesToPdfBlob(pageCanvases)
          : canvasToPdfBlob(canvas);
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const baseSlug =
        target.kind === 'HISTORY'
          ? `Boss-Quotation-${(target.item.customerName || 'Client').replace(/\s+/g, '-')}-${target.item.id}`
          : `Boss-${target.chartType.toLowerCase()}-${Date.now()}`;

      setPrintPreviewState((prev) => {
        if (prev?.pdfUrl) URL.revokeObjectURL(prev.pdfUrl);
        return {
          title,
          previewImageUrl,
          previewImageUrls,
          pdfUrl,
          fileName: `${baseSlug}.pdf`,
          pngFileName: `${baseSlug}.png`,
        };
      });
    } catch {
      showSettingsToast('Print page tayyar karne mein masla aaya — dobara koshish karein.');
    }
  };

  const isTabLocked = (tabId: BossTab): boolean => {
    const keyAliases: Record<string, string> = {
      WINDOWS: 'WINDOWS',
      WINDOW: 'WINDOWS',
      SLIDING_WINDOWS: 'WINDOWS',
      DG_WINDOWS: 'DG_WINDOWS',
      DGWINDOWS: 'DG_WINDOWS',
      DG_WINDOW: 'DG_WINDOWS',
      DGWINDOW: 'DG_WINDOWS',
      DOORS: 'DOORS',
      DOOR: 'DOORS',
      DOORS_FRAMES: 'DOORS',
      DOORS_AND_FRAMES: 'DOORS',
      SLIDING_DOORS: 'DOORS',
      EXTRA: 'EXTRA_PIECES',
      EXTRA_PIECES: 'EXTRA_PIECES',
      EXTRAS: 'EXTRA_PIECES',
      EXTRA_PIECE: 'EXTRA_PIECES',
      CUTTING: 'CUTTING',
      CUTTING_CHART: 'CUTTING',
      LENGTH: 'LENGTH',
      LENGTH_CHART: 'LENGTH',
      GLASS: 'GLASS',
      GLASS_CHART: 'GLASS',
      QUOTATION: 'QUOTATION',
      QUOTE: 'QUOTATION',
      HISTORY: 'HISTORY',
      SAVED_HISTORY: 'HISTORY',
      RATES: 'RATES',
      RATES_SETTINGS: 'RATES',
      SETTINGS: 'RATES',
    };
    const toLockBool = (val: unknown): boolean => {
      if (val === false || val === 0 || val === null || val === undefined) return false;
      if (typeof val === 'string') {
        const s = val.trim().toLowerCase();
        if (
          !s ||
          s === 'false' ||
          s === '0' ||
          s === 'no' ||
          s === 'off' ||
          s === 'unlocked' ||
          s === 'unlock' ||
          s === 'open'
        ) {
          return false;
        }
        return true;
      }
      return Boolean(val);
    };
    const normalizeMap = (src: unknown): Record<string, boolean> => {
      const out: Record<string, boolean> = {};
      if (!src || typeof src !== 'object') return out;
      Object.entries(src as Record<string, unknown>).forEach(([k, v]) => {
        const cleaned = String(k || '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '');
        const canon = keyAliases[cleaned] || cleaned;
        if (canon) out[canon] = toLockBool(v);
      });
      return out;
    };

    const normUserMap = normalizeMap(userLockedTabs);
    const normGlobalMap = normalizeMap(layoutConfig.lockedTabs || {});
    const reqCleaned = String(tabId || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const reqCanon = keyAliases[reqCleaned] || reqCleaned;

    // 1. Per-user locked_tabs strictly overrides Admin global layoutConfig.lockedTabs
    if (reqCanon in normUserMap) {
      return normUserMap[reqCanon];
    }

    // 2. Fallback to Admin global layoutConfig.lockedTabs (DG_WINDOWS defaults locked if unset)
    if (reqCanon === 'DG_WINDOWS') {
      return 'DG_WINDOWS' in normGlobalMap ? normGlobalMap.DG_WINDOWS : true;
    }
    return Boolean(normGlobalMap[reqCanon]);
  };

  const TABS: { id: BossTab; title: string; iconKey: string; isLocked?: boolean }[] = (
    [
      {
        id: 'WINDOWS' as BossTab,
        title: layoutConfig.tabCustomTitles.WINDOWS || 'Windows',
        iconKey: 'WINDOWS',
      },
      {
        id: 'DG_WINDOWS' as BossTab,
        title: layoutConfig.tabCustomTitles.DG_WINDOWS || 'DG.Windows',
        iconKey: 'DG_WINDOWS',
      },
      {
        id: 'DOORS' as BossTab,
        title: layoutConfig.tabCustomTitles.DOORS || 'Doors & Frames',
        iconKey: 'DOORS',
      },
      {
        id: 'EXTRA_PIECES' as BossTab,
        title: layoutConfig.tabCustomTitles.EXTRA_PIECES || 'Extra',
        iconKey: 'EXTRA',
      },
      { id: 'CUTTING' as BossTab, title: layoutConfig.tabCustomTitles.CUTTING || 'Cutting Chart', iconKey: 'CUTTING' },
      { id: 'LENGTH' as BossTab, title: layoutConfig.tabCustomTitles.LENGTH || 'Length Chart', iconKey: 'LENGTH' },
      { id: 'GLASS' as BossTab, title: layoutConfig.tabCustomTitles.GLASS || 'Glass Chart', iconKey: 'GLASS' },
      { id: 'QUOTATION' as BossTab, title: layoutConfig.tabCustomTitles.QUOTATION || 'Quotation', iconKey: 'QUOTATION' },
      {
        id: 'HISTORY' as BossTab,
        title: layoutConfig.tabCustomTitles.HISTORY || 'History',
        iconKey: 'HISTORY',
      },
      { id: 'RATES' as BossTab, title: layoutConfig.tabCustomTitles.RATES || 'Rates & Settings', iconKey: 'RATES' },
    ]
  )
    .map((t) => ({ ...t, isLocked: isTabLocked(t.id) }))
    .filter(
      (t) =>
        !(layoutConfig.deletedTabs || []).includes(t.id) &&
        layoutConfig.enabledTabs[t.id] !== false
    );

  const renderTabIcon = (iconKey: string) => {
    switch (iconKey) {
      case 'WINDOWS':
        return <LayoutGrid className="w-3.5 h-3.5 shrink-0" />;
      case 'DG_WINDOWS':
        return <LayoutGrid className="w-3.5 h-3.5 shrink-0" />;
      case 'DOORS':
        return <DoorOpen className="w-3.5 h-3.5 shrink-0" />;
      case 'EXTRA':
        return <Puzzle className="w-3.5 h-3.5 shrink-0" />;
      case 'CUTTING':
        return <Scissors className="w-3.5 h-3.5 shrink-0" />;
      case 'LENGTH':
        return <Ruler className="w-3.5 h-3.5 shrink-0" />;
      case 'GLASS':
        return <Layers className="w-3.5 h-3.5 shrink-0" />;
      case 'QUOTATION':
        return <FileText className="w-3.5 h-3.5 shrink-0" />;
      case 'HISTORY':
        return <History className="w-3.5 h-3.5 shrink-0" />;
      case 'RATES':
        return <Settings className="w-3.5 h-3.5 shrink-0" />;
      default:
        return <Sparkles className="w-3.5 h-3.5 shrink-0" />;
    }
  };

  const visibleBanners: AppOfferBanner[] = (() => {
    const list: AppOfferBanner[] = [];
    const seen = new Set<string>();
    const serverNow =
      (cloudAccessInfo?.serverNowMs && cloudAccessInfo.serverNowMs > 0
        ? cloudAccessInfo.serverNowMs
        : getEffectiveServerNowMs()) || Date.now();
    [activeOffer, ...(broadcasts || [])].forEach((b) => {
      if (!b || !b.id) return;
      if (b.id === 'pricing-meta-offer') return;
      if (seen.has(b.id)) return;
      seen.add(b.id);
      if (b.isActive === false || b.isVisible === false || b.showBanner === false) return;
      if (b.expiresAt && Number(b.expiresAt) > 0 && serverNow > Number(b.expiresAt)) return;
      if (dismissedBannerSignatures.includes(getBannerDismissKey(b))) return;
      list.push(b);
    });
    return list;
  })();

  return (
    <div className="space-y-2.5 sm:space-y-3 w-full max-w-full overflow-x-hidden">
      {/* =================================================================== */}
      {/* LIVE BROADCASTS, OFFERS & ANNOUNCEMENT BANNERS (SHOW/HIDE SYNCED)   */}
      {/* =================================================================== */}
      {visibleBanners.map((banner) => (
        <div
          key={getBannerDismissKey(banner)}
          className="p-3 rounded-xl bg-gradient-to-r from-amber-500/20 via-rose-500/20 to-amber-500/20 border border-amber-400 shadow-lg flex items-center justify-between gap-2 flex-wrap no-print"
        >
          <div className="flex items-center gap-2 min-w-0">
            {isValidImageSrc(banner.imageUrl) && !failedBannerKeys[getBannerDismissKey(banner)] ? (
              <div className="w-9 h-9 rounded-lg bg-[#0C0F14] border border-[#F5B738] p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src={banner.imageUrl}
                  onError={() =>
                    setFailedBannerKeys((prev) => ({
                      ...prev,
                      [getBannerDismissKey(banner)]: true,
                    }))
                  }
                  alt={banner.title}
                  className="w-full h-full object-contain rounded"
                />
              </div>
            ) : (
              <div className="w-8 h-8 rounded-lg bg-[#F5B738] text-black flex items-center justify-center font-black shrink-0">
                <Zap className="w-4 h-4 text-black" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-rose-600 text-white uppercase">
                  {banner.badgeText || 'OFFER'}
                </span>
                <span className="text-xs font-black text-white truncate">{banner.title}</span>
                {banner.discountPct && banner.discountPct > 0 && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-950/80 border border-amber-500/60 text-amber-300">
                    Save {banner.discountPct}% OFF!
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-300 truncate">{banner.message}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openProfileHub('PACKAGE')}
              className="px-2.5 py-1 rounded-lg bg-[#F5B738] text-black text-[11px] font-black cursor-pointer"
            >
              👑 View Subscription Packages
            </button>
            <button
              type="button"
              onClick={() =>
                setDismissedBannerSignatures((prev) =>
                  Array.from(new Set([...prev, getBannerDismissKey(banner)]))
                )
              }
              className="boss-flat-btn p-1 rounded bg-black/40 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}

      {/* =================================================================== */}
      {/* UNIFIED STICKY COMPACT MOBILE & DESKTOP HEADER BAR                  */}
      {/* =================================================================== */}
      <div className="sticky top-0 z-40 rounded-xl bg-[#0C0F14]/95 backdrop-blur border border-[#2B3441] px-2.5 py-2.5 sm:px-3.5 sm:py-3 space-y-2 shadow-lg no-print">
        {/* Row 1: Brand + Compact Action Pills (Done, Theme, Download/Install) */}
        <div className="flex items-center justify-between gap-2 min-h-[54px] sm:min-h-[60px] py-0.5">
          <div
            onClick={() => onSelectTab('WINDOWS')}
            className="flex items-center gap-2 sm:gap-2.5 min-w-0 cursor-pointer flex-1"
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full aspect-square bg-[#0C0F14] border-2 border-[#F5B738] p-0.5 flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
              <img
                src={safeMainLogoUrl}
                onError={() => setMainLogoImgFailed(true)}
                alt="Boss Aluminium Lion Emblem"
                className="w-full h-full object-cover rounded-full aspect-square"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-[13px] sm:text-base font-black text-[#F5B738] tracking-wide truncate leading-tight">
                {companyName || 'BOSS ALUMINIUM & GLASS'}
              </div>
              <div className="text-[10px] sm:text-xs text-amber-200/85 font-medium truncate leading-tight">
                {companyTagline || 'Aluminium & Glass Fabrication Works'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {layoutConfig.showDoneQuotationButton && (
              <button
                type="button"
                onClick={() => onSelectTab('QUOTATION')}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#F5B738] text-black hover:bg-amber-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title="View Official Quotation"
                aria-label="View Official Quotation"
              >
                <CheckCircle2 className="w-4 h-4" />
              </button>
            )}

            {layoutConfig.showThemeStudioButton && (
              <button
                type="button"
                onClick={onOpenThemeStudio}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#1C222B] border border-[#F5B738]/70 text-[#F5B738] hover:bg-[#F5B738] hover:text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title={`Theme Studio (${currentThemeName})`}
                aria-label={`Theme Studio (${currentThemeName})`}
              >
                <Palette className="w-4 h-4" />
              </button>
            )}

            {(!isInstalled ||
              Boolean(
                mobileDownloadConfig?.androidUrl ||
                  mobileDownloadConfig?.androidApkUrl ||
                  mobileDownloadConfig?.windowsUrl ||
                  mobileDownloadConfig?.iosUrl ||
                  mobileDownloadConfig?.iosDownloadUrl ||
                  mobileDownloadConfig?.iosAppUrl
              )) && (
              <button
                type="button"
                onClick={onTriggerInstall}
                onDoubleClick={onTriggerInstall}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#1C222B] border border-[#F5B738]/70 text-[#F5B738] hover:bg-[#F5B738] hover:text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title="Install Mobile App (Android / iOS / PC)"
                aria-label="Install Mobile App"
              >
                <Download className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Row 2: 4 Compact Master Context Pills in ONE 4-Column Horizontal Row on Mobile */}
        <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
          {layoutConfig.showMasterGaugeSelector && (
            <div
              className={`px-1 sm:px-2 py-0.5 rounded-full border text-center min-w-0 flex items-center justify-center ${
                ctxGaugeMode === 'OFF'
                  ? 'bg-rose-950/60 border-rose-500/70'
                  : 'bg-[#14181F] border-slate-700/80'
              }`}
            >
              <select
                value={ctxGaugeMode === 'OFF' ? 'OFF' : normalizeGauge(ctxGauge)}
                onChange={(e) => {
                  if (e.target.value === 'OFF') {
                    onSetCtxGauge(normalizeGauge(ctxGauge), 'OFF');
                  } else {
                    onSetCtxGauge(normalizeGauge(e.target.value), 'ON');
                  }
                }}
                className={`w-full bg-transparent text-[10px] sm:text-[11px] font-bold text-center focus:outline-none cursor-pointer truncate ${
                  ctxGaugeMode === 'OFF' ? 'text-rose-300' : 'text-white'
                }`}
              >
                {GAUGES.map((g) => (
                  <option key={g} value={g} className="bg-[#14181F] text-white">
                    {formatGaugeLabel(g)}
                  </option>
                ))}
                <option value="OFF" className="bg-[#14181F] text-rose-300">
                  Sep Gauge
                </option>
              </select>
            </div>
          )}

          {layoutConfig.showMasterColorSelector && (
            <div className="px-1 sm:px-2 py-0.5 rounded-full bg-[#14181F] border border-slate-700/80 text-center min-w-0 flex items-center justify-center">
              <select
                value={ctxColor}
                onChange={(e) => onSetCtxColor(e.target.value)}
                className="w-full bg-transparent text-[10px] sm:text-[11px] font-bold text-[#F5B738] text-center focus:outline-none cursor-pointer truncate"
              >
                {availableColors.map((c) => (
                  <option key={c} value={c} className="bg-[#14181F] text-white">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          {layoutConfig.showMasterFrameSelector && (
            <div
              className={`px-1 sm:px-2 py-0.5 rounded-full border text-center min-w-0 flex items-center justify-center ${
                ctxFrameType === 'OFF'
                  ? 'bg-rose-950/60 border-rose-500/70'
                  : 'bg-[#14181F] border-slate-700/80'
              }`}
            >
              <select
                value={ctxFrameType === 'F' || ctxFrameType === 'OFF' ? ctxFrameType : 'C'}
                onChange={(e) => onSetCtxFrameType(e.target.value)}
                className={`w-full bg-transparent text-[10px] sm:text-[11px] font-bold text-center focus:outline-none cursor-pointer truncate ${
                  ctxFrameType === 'OFF' ? 'text-rose-300' : 'text-sky-400'
                }`}
              >
                <option value="C" className="bg-[#14181F] text-white">
                  Frame C
                </option>
                <option value="F" className="bg-[#14181F] text-white">
                  Frame F
                </option>
                {ctxFrameType === 'OFF' && (
                  <option value="OFF" hidden className="bg-[#14181F] text-rose-300">
                    Sep Frame
                  </option>
                )}
              </select>
            </div>
          )}

          {layoutConfig.showMasterGlassSelector && (
            <div
              className={`px-1 sm:px-2 py-0.5 rounded-full border text-center min-w-0 flex items-center justify-center ${
                ctxGlassMode === 'OFF'
                  ? 'bg-rose-950/60 border-rose-500/70'
                  : 'bg-[#14181F] border-slate-700/80'
              }`}
            >
              <select
                value={ctxGlassMode === 'OFF' ? 'OFF' : `${ctxGlassGauge}|${ctxGlassColor}`}
                onChange={(e) => {
                  if (e.target.value === 'OFF') {
                    onSetCtxGlass(ctxGlassGauge, ctxGlassColor, 'OFF');
                  } else {
                    const [g, c] = e.target.value.split('|');
                    onSetCtxGlass(g, c, 'ON');
                  }
                }}
                className={`w-full bg-transparent text-[10px] sm:text-[11px] font-bold text-center focus:outline-none cursor-pointer truncate ${
                  ctxGlassMode === 'OFF' ? 'text-rose-300' : 'text-emerald-400'
                }`}
              >
                {Object.keys(glassRates || { '5': {}, '8': {} })
                  .filter((g) => g.toUpperCase() !== 'DG')
                  .flatMap((g) => {
                    const cols =
                      Object.keys(glassRates[g] || {}).length > 0
                        ? Object.keys(glassRates[g])
                        : g === '8'
                        ? glassColors8mm
                        : glassColors5mm;
                    return cols.map((gc) => (
                      <option key={`${g}|${gc}`} value={`${g}|${gc}`} className="bg-[#14181F] text-white">
                        {g}m {gc}
                      </option>
                    ));
                  })}
                <option value="OFF" className="bg-[#14181F] text-rose-300">
                  Sep Glass
                </option>
              </select>
            </div>
          )}
        </div>

        {/* Row 3: Client Utility Strip + Dedicated Full-Width Unit Switcher Row on Next Line */}
        <div className="flex flex-col gap-1.5 px-1.5 sm:px-2.5 py-1.5 rounded-lg bg-[#14181F] border border-[#2B3441] text-[10px]">
          <div className="flex items-center justify-between sm:justify-end gap-1 flex-wrap w-full">
            {/* Exact Role Badge (OWNER VIP / ADMIN / CLIENT) + Active Plan Badge */}
            {(() => {
              const effectiveNow =
                (cloudAccessInfo?.serverNowMs && cloudAccessInfo.serverNowMs > 0
                  ? cloudAccessInfo.serverNowMs
                  : getEffectiveServerNowMs()) || Date.now();
              const daysLeft = computeRemainingSubscriptionDays({
                expiresAt: cloudAccessInfo?.expiresAt,
                nowMs: effectiveNow,
              });
              const isOwnerAccount = Boolean(
                authSession &&
                  isOwnerIdentity({
                    email: authSession.email,
                    phone: authSession.phone,
                    cnic: authSession.cnic,
                    masterCfg: loadCachedMasterEngineConfig(),
                  })
              );
              const detectedRole: BossUserRole = isOwnerAccount
                ? 'OWNER'
                : cloudAccessInfo?.role || authSession?.userRole || 'CLIENT';
              const roleLabel =
                detectedRole === 'OWNER'
                  ? 'OWNER VIP'
                  : detectedRole === 'ADMIN'
                  ? 'ADMIN'
                  : 'CLIENT';
              const isVip = detectedRole === 'OWNER' || cloudAccessInfo?.status === 'FREE';
              const isPro = !isVip && cloudAccessInfo?.status === 'ACTIVE';
              const planBadgeText = isVip
                ? 'VIP'
                : isPro
                ? `PRO ${daysLeft}d`
                : `TRIAL ${daysLeft}d`;
              return (
                <>
                  <button
                    type="button"
                    onClick={() => openProfileHub('IDENTITY')}
                    className={`boss-flat-btn h-6 px-1.5 sm:px-2 rounded-full border text-[9px] font-black flex items-center gap-1 cursor-pointer shrink-0 ${
                      detectedRole === 'OWNER'
                        ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300'
                        : detectedRole === 'ADMIN'
                        ? 'bg-purple-500/20 border-purple-400/70 text-purple-300'
                        : 'bg-slate-700/50 border-slate-500/70 text-slate-200 hover:border-[#F5B738]'
                    }`}
                    title="Open Client Profile & Account Settings"
                  >
                    {detectedRole === 'OWNER' ? (
                      <Crown className="w-2.5 h-2.5 shrink-0" />
                    ) : (
                      <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                    )}
                    <span>{roleLabel}</span>
                  </button>
                  {detectedRole !== 'OWNER' && (
                    <button
                      type="button"
                      onClick={() => openProfileHub('PACKAGE')}
                      className={`boss-flat-btn h-6 px-1.5 sm:px-2 rounded-full border text-[9px] font-black flex items-center gap-1 cursor-pointer shrink-0 ${
                        isVip
                          ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                          : isPro
                          ? 'bg-amber-500/15 border-[#F5B738]/70 text-[#F5B738]'
                          : 'bg-sky-500/15 border-sky-500/60 text-sky-300'
                      }`}
                      title="Subscription Packages & Activation"
                    >
                      <Crown className="w-2.5 h-2.5 shrink-0" />
                      <span>{planBadgeText}</span>
                    </button>
                  )}
                </>
              );
            })()}

            {!isOnline && (
              <span
                className="h-6 px-1.5 sm:px-2 rounded-full bg-amber-500/20 border border-amber-500/70 text-amber-300 text-[9px] font-black flex items-center gap-1 shrink-0"
                title="Offline Mode — Calculator & Local Saved Data Active"
              >
                <WifiOff className="w-2.5 h-2.5 shrink-0" />
                <span>Offline</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowClearQuotationModal(true)}
              className="boss-flat-btn h-6 px-2 rounded-full bg-rose-500/15 border border-rose-500/50 text-rose-300 hover:bg-rose-500 hover:text-white flex items-center gap-1 cursor-pointer text-[9px] font-black shrink-0"
              title="Clear / New Quotation"
              aria-label="Clear / New Quotation"
            >
              <RotateCcw className="w-2.5 h-2.5 shrink-0" />
              <span className="hidden sm:inline">New Quote</span>
            </button>

            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={() => onSyncFromSupabase?.({ forceRates: true, silent: false, isManual: true })}
              className="boss-flat-btn h-6 px-2 rounded-full bg-sky-500/15 border border-sky-500/50 text-sky-300 hover:bg-sky-500 hover:text-black flex items-center gap-1 cursor-pointer text-[9px] font-black shrink-0"
              title="Sync / Check Updates from Admin Cloud"
              aria-label="Sync / Check Updates"
            >
              <RefreshCw className={`w-2.5 h-2.5 shrink-0 ${isSyncingCloud ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {isSyncingCloud ? 'Syncing...' : 'Sync / Check Updates'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => openProfileHub('IDENTITY')}
              className="boss-flat-btn w-6 h-6 rounded-full bg-amber-500/15 border border-[#F5B738]/60 text-[#F5B738] hover:bg-[#F5B738] hover:text-black flex items-center justify-center cursor-pointer"
              title="Client Profile & Account Settings"
              aria-label="Client Profile & Account Settings"
            >
              <User className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => openProfileHub('SUPPORT')}
              className="boss-flat-btn relative w-6 h-6 rounded-full bg-sky-500/15 border border-sky-500/50 text-sky-300 hover:bg-sky-500 hover:text-black flex items-center justify-center cursor-pointer"
              title="Support Team Request & Messages Box"
              aria-label="Support Team Request Box"
            >
              <MessageSquarePlus className="w-3 h-3" />
              {unreadAdminSupportCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-600 text-white text-[8px] font-black flex items-center justify-center leading-none border border-[#0C0F14]">
                  {unreadAdminSupportCount > 9 ? '9+' : unreadAdminSupportCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('RATES')}
              className="boss-flat-btn w-6 h-6 rounded-full bg-[#1C222B] border border-slate-700 text-[#F5B738] hover:border-[#F5B738] flex items-center justify-center cursor-pointer"
              title="Rates & Settings"
              aria-label="Rates & Settings"
            >
              <Settings className="w-3 h-3" />
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="boss-flat-btn w-6 h-6 rounded-full bg-rose-500/15 border border-rose-500/50 text-rose-300 hover:bg-rose-500 hover:text-white flex items-center justify-center cursor-pointer"
                title={`Logout (${authSession?.name || 'Account'})`}
                aria-label="Logout"
              >
                <LogOut className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1 w-full pt-1 border-t border-slate-800/80">
            {(
              [
                { id: 'INCH_SUTAR', label: 'Inch & Sutar' },
                { id: 'CM', label: 'Centimeter' },
                { id: 'MM', label: 'Millimeter' },
              ] as const
            ).map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onSetMeasurementUnit(u.id)}
                className={`boss-flat-btn h-5 py-0 px-1.5 rounded text-[9.5px] sm:text-[10px] font-extrabold leading-none whitespace-nowrap transition-colors cursor-pointer flex items-center justify-center ${
                  measurementUnit === u.id
                    ? 'bg-[#F5B738] text-black shadow-sm'
                    : 'bg-[#0C0F14] border border-slate-700 text-slate-200 hover:border-[#F5B738]'
                }`}
              >
                {u.label}
              </button>
            ))}
          </div>
        </div>

        {/* Row 4: Compact Horizontal Tab Strip */}
        <div className="w-full max-w-full flex items-center gap-1 overflow-x-auto pt-0.5 custom-scrollbar">
          {TABS.map((tab) => {
            const isSelected = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`px-2.5 py-1 rounded-full text-[10.5px] sm:text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ${
                  isSelected
                    ? 'bg-[#F5B738] text-black shadow-sm'
                    : 'text-slate-300 hover:bg-[#1C222B] hover:text-white'
                }`}
              >
                {renderTabIcon(tab.iconKey)}
                <span>{tab.title}</span>
                {tab.isLocked && (
                  <Lock
                    className={`w-3 h-3 shrink-0 ${
                      isSelected ? 'text-black' : 'text-amber-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {isTabLocked(currentTab) ? (
        <div className="p-6 sm:p-10 rounded-2xl bg-[#14181F] border border-amber-500/40 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/50 text-[#F5B738] flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-black text-[#F5B738]">
              {TABS.find((t) => t.id === currentTab)?.title ||
                layoutConfig.tabCustomTitles[currentTab] ||
                currentTab}{' '}
              Locked
            </h3>
            <p className="text-xs text-slate-300 max-w-md mx-auto">
              This module is currently locked from the Admin Panel. Once the Admin unlocks it, tap Sync to activate it.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSyncFromSupabase?.({ forceRates: false, silent: false, isManual: true })}
            disabled={isSyncingCloud}
            className="boss-flat-btn px-4 py-2 rounded-xl bg-[#F5B738] hover:bg-amber-400 text-black text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
            <span>{isSyncingCloud ? 'Syncing...' : 'Sync / Check Updates'}</span>
          </button>
        </div>
      ) : (
        <>
      {/* =================================================================== */}
      {/* TAB 1: SLIDING WINDOWS SCREEN                                       */}
      {/* =================================================================== */}
      {currentTab === 'WINDOWS' && (() => {
        const standardWindows = windows;
        const handleAddStandardWindow = () => {
          const ft = ctxFrameType === 'F' ? 'F' : 'C';
          const newWin: WindowItem = {
            id: `win-${Date.now()}`,
            width: 48,
            height: 60,
            qty: 1,
            frameType: ft,
            sectionGauge: ctxGaugeMode === 'ON' ? normalizeGauge(ctxGauge) : '1.6mm',
            glassGauge: ctxGlassMode === 'ON' ? ctxGlassGauge : '5',
            glassColor: ctxGlassMode === 'ON' ? ctxGlassColor : 'CLEAR',
            glassEnabled: true,
            m24Qty: windowFormula.m24Qty ?? 4,
            m24aQty: 0,
            d29HeightQty: windowFormula.d29HeightQty ?? 2,
            d29WidthQty: windowFormula.d29WidthQty ?? 2,
            extras: [],
            outerSection: ft === 'F' ? 'DC30F' : 'DC30C',
            panelCount: 2,
            lockType: 'LATCH',
          };
          onUpdateWindows([...windows, newWin]);
        };

        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-[#F5B738] truncate">
                  Sliding Windows ({standardWindows.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={handleAddStandardWindow}
                className="boss-flat-btn h-7 px-2.5 rounded-lg bg-[#F5B738] text-black hover:bg-amber-400 flex items-center justify-center gap-1 text-[11px] font-extrabold shrink-0 cursor-pointer shadow"
                title="Add Window"
                aria-label="Add Window"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Add Window</span>
              </button>
            </div>

            {standardWindows.length === 0 ? (
              <div className="p-6 sm:p-10 rounded-xl bg-[#14181F] border border-[#2B3441] text-center space-y-3">
                <p className="text-xs text-slate-400">
                  No windows added yet. Tap &quot;+ Add Window&quot; to start calculating.
                </p>
                <button
                  type="button"
                  onClick={handleAddStandardWindow}
                  className="boss-flat-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer shadow"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>+ Add Window</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {standardWindows.map((win, idx) => {
                  const isFrameLocked = ctxFrameType !== 'OFF';
                  const isLastWin = idx === standardWindows.length - 1;

                  return (
                    <div
                      key={win.id}
                      className="p-2.5 sm:p-3 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-extrabold text-[#F5B738] truncate">
                            Window #{idx + 1}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full border border-[#F5B738]/60 bg-[#0C0F14] text-[9.5px] font-mono font-bold text-[#F5B738] shrink-0">
                            {((win.width * win.height) / 144).toFixed(2)} sq.ft
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {isLastWin && (
                            <button
                              type="button"
                              onClick={handleAddStandardWindow}
                              className="boss-flat-btn w-6 h-6 rounded-full bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center shadow cursor-pointer"
                              title="Add next window"
                            >
                              <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateWindows(windows.filter((w) => w.id !== win.id))
                            }
                            className="boss-flat-btn text-rose-400 hover:text-rose-300 p-1 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Panels Selector (2 / 3 / 4 Palay) */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-400 font-semibold shrink-0">Panels:</span>
                        <div className="flex items-center gap-1.5">
                          {[2, 3, 4].map((count) => (
                            <button
                              key={count}
                              type="button"
                              onClick={() =>
                                onUpdateWindows(
                                  windows.map((w) =>
                                    w.id === win.id
                                      ? {
                                          ...w,
                                          panelCount: count,
                                          m24Qty:
                                            count === 3
                                              ? (windowFormula.m24Qty3 ?? 6)
                                              : count === 4
                                              ? (windowFormula.m24Qty4 ?? 8)
                                              : (windowFormula.m24Qty ?? 4),
                                          d29HeightQty:
                                            count === 3
                                              ? (windowFormula.d29HeightQty3 ?? 4)
                                              : count === 4
                                              ? (windowFormula.d29HeightQty4 ?? 4)
                                              : (windowFormula.d29HeightQty ?? 2),
                                          d29WidthQty:
                                            count === 3
                                              ? (windowFormula.d29WidthQty3 ?? 4)
                                              : count === 4
                                              ? (windowFormula.d29WidthQty4 ?? 4)
                                              : (windowFormula.d29WidthQty ?? 2),
                                        }
                                      : w
                                  )
                                )
                              }
                              className={`boss-flat-btn px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                win.panelCount === count
                                  ? 'bg-[#F5B738] text-black'
                                  : 'bg-[#0C0F14] text-slate-300 border border-slate-700'
                              }`}
                            >
                              {count} Palay
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Lock / Handle Selector */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-400 font-semibold shrink-0">
                          Lock / Handle:
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(['LATCH', 'PUSH_HANDLE'] as const).map((lk) => (
                            <button
                              key={lk}
                              type="button"
                              onClick={() =>
                                onUpdateWindows(
                                  windows.map((w) =>
                                    w.id === win.id ? { ...w, lockType: lk } : w
                                  )
                                )
                              }
                              className={`boss-flat-btn px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                win.lockType === lk
                                  ? lk === 'PUSH_HANDLE'
                                    ? 'bg-sky-500 text-black'
                                    : 'bg-[#F5B738] text-black'
                                  : 'bg-[#0C0F14] text-slate-300 border border-slate-700'
                              }`}
                            >
                              {lk === 'LATCH' ? 'Latch' : 'Push Handle'}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Width, Height, Qty Inputs — 3 Columns Side-by-Side on Mobile */}
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5 truncate">
                            Width ({unitLabel(measurementUnit)})
                          </label>
                          <DimensionInput
                            inches={win.width}
                            unit={measurementUnit}
                            onCommitInches={(parsed) =>
                              onUpdateWindows(
                                windows.map((w) =>
                                  w.id === win.id ? { ...w, width: parsed } : w
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5 truncate">
                            Height ({unitLabel(measurementUnit)})
                          </label>
                          <DimensionInput
                            inches={win.height}
                            unit={measurementUnit}
                            onCommitInches={(parsed) =>
                              onUpdateWindows(
                                windows.map((w) =>
                                  w.id === win.id ? { ...w, height: parsed } : w
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5">Qty</label>
                          <input
                            type="number"
                            value={win.qty}
                            onChange={(e) =>
                              onUpdateWindows(
                                windows.map((w) =>
                                  w.id === win.id
                                    ? { ...w, qty: Math.max(1, parseInt(e.target.value, 10) || 1) }
                                    : w
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                          />
                        </div>
                      </div>

                      {/* Section Pill + Glass Checkbox Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="px-2.5 py-1.5 rounded-full bg-[#0C0F14] border border-slate-700/80 flex items-center gap-1.5 min-w-0 flex-1">
                          <span className="text-[11px] text-slate-400 shrink-0">Section:</span>
                          <select
                            disabled={isFrameLocked}
                            value={isFrameLocked ? (ctxFrameType === 'F' ? 'F' : 'C') : win.frameType}
                            onChange={(e) => {
                              const val = e.target.value;
                              onUpdateWindows(
                                windows.map((w) =>
                                  w.id === win.id
                                    ? {
                                        ...w,
                                        frameType: val,
                                        outerSection: val === 'F' ? 'DC30F' : val === 'C' ? 'DC30C' : val,
                                      }
                                    : w
                                )
                              );
                            }}
                            className="flex-1 min-w-0 bg-transparent text-[11px] font-bold text-slate-200 disabled:text-slate-300 focus:outline-none cursor-pointer truncate"
                          >
                            <option value="C" className="bg-[#14181F] text-white">
                              Frame C (DC30C / DC26C)
                            </option>
                            <option value="F" className="bg-[#14181F] text-white">
                              Frame F (DC30F / DC26F)
                            </option>
                            <optgroup label="DG.SERIES" className="bg-[#14181F]">
                              {DEFAULT_SECTIONS.filter((s) => s.startsWith('DG') || s.startsWith('GSPR')).map(
                                (sec) => (
                                  <option key={sec} value={sec} className="bg-[#14181F] text-white">
                                    {sec} {SECTION_LABELS[sec] ? `· ${SECTION_LABELS[sec]}` : ''}
                                  </option>
                                )
                              )}
                            </optgroup>
                            <optgroup label="Standard & Custom" className="bg-[#14181F]">
                              {Array.from(new Set([...customSections, ...DEFAULT_SECTIONS.filter((s) => !s.startsWith('DG') && !s.startsWith('GSPR'))])).map(
                                (sec) => (
                                  <option key={sec} value={sec} className="bg-[#14181F] text-white">
                                    {sec} {SECTION_LABELS[sec] ? `· ${SECTION_LABELS[sec]}` : ''}
                                  </option>
                                )
                              )}
                            </optgroup>
                          </select>
                          <button
                            type="button"
                            onClick={() => onSetCtxFrameType(isFrameLocked ? 'OFF' : 'C')}
                            className={`boss-flat-btn p-0.5 rounded shrink-0 cursor-pointer ${
                              isFrameLocked ? 'text-slate-400 hover:text-[#F5B738]' : 'text-[#F5B738]'
                            }`}
                            title={
                              isFrameLocked
                                ? 'Main Frame Locked — Tap to Unlock Separate Frame'
                                : 'Separate Frame Unlocked — Tap to Lock'
                            }
                          >
                            {isFrameLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                          </button>
                        </div>

                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 shrink-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={win.glassEnabled}
                            onChange={(e) =>
                              onUpdateWindows(
                                windows.map((w) =>
                                  w.id === win.id ? { ...w, glassEnabled: e.target.checked } : w
                                )
                              )
                            }
                            className="w-4 h-4 rounded accent-[#F5B738] cursor-pointer"
                          />
                          <span>Glass</span>
                        </label>
                      </div>

                      {/* Per-Frame Gauge & Glass 3-Chip Strip */}
                      {renderFrameGaugeAndGlassControls({
                        sectionGauge: win.sectionGauge,
                        onChangeGauge: (g) =>
                          onUpdateWindows(
                            windows.map((w) =>
                              w.id === win.id ? { ...w, sectionGauge: g } : w
                            )
                          ),
                        glassEnabled: win.glassEnabled,
                        onChangeGlassEnabled: (en) =>
                          onUpdateWindows(
                            windows.map((w) =>
                              w.id === win.id ? { ...w, glassEnabled: en } : w
                            )
                          ),
                        glassGauge: win.glassGauge,
                        glassColor: win.glassColor,
                        onChangeGlassSpec: (g, col) =>
                          onUpdateWindows(
                            windows.map((w) =>
                              w.id === win.id
                                ? { ...w, glassGauge: g, glassColor: col }
                                : w
                            )
                          ),
                      })}

                      {/* Piece Steppers Row: M24 Pcs, M24A Pcs, D29 (H), D29 (W) */}
                      <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                        {[
                          {
                            label: 'M24 Pcs',
                            val: win.m24Qty,
                            set: (v: number) =>
                              onUpdateWindows(
                                windows.map((w) => (w.id === win.id ? { ...w, m24Qty: v } : w))
                              ),
                          },
                          {
                            label: 'M24A Pcs',
                            val: win.m24aQty,
                            set: (v: number) =>
                              onUpdateWindows(
                                windows.map((w) => (w.id === win.id ? { ...w, m24aQty: v } : w))
                              ),
                          },
                          {
                            label: 'D29 (H)',
                            val: win.d29HeightQty,
                            set: (v: number) =>
                              onUpdateWindows(
                                windows.map((w) =>
                                  w.id === win.id ? { ...w, d29HeightQty: v } : w
                                )
                              ),
                          },
                          {
                            label: 'D29 (W)',
                            val: win.d29WidthQty,
                            set: (v: number) =>
                              onUpdateWindows(
                                windows.map((w) =>
                                  w.id === win.id ? { ...w, d29WidthQty: v } : w
                                )
                              ),
                          },
                        ].map((cnt, cIdx) => (
                          <div
                            key={cIdx}
                            className="p-1 rounded-lg bg-[#0C0F14] border border-slate-800 text-center"
                          >
                            <div className="text-[9px] text-slate-400 truncate">{cnt.label}</div>
                            <div className="flex items-center justify-center gap-1.5 mt-0.5 font-mono text-[11px]">
                              <button
                                type="button"
                                onClick={() => cnt.set(Math.max(0, cnt.val - 1))}
                                className="boss-flat-btn text-[#F5B738] font-black px-1 cursor-pointer"
                              >
                                -
                              </button>
                              <span className="font-bold text-white tabular-nums">{cnt.val}</span>
                              <button
                                type="button"
                                onClick={() => cnt.set(cnt.val + 1)}
                                className="boss-flat-btn text-[#F5B738] font-black px-1 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {isLastWin && (
                        <button
                          type="button"
                          onClick={handleAddStandardWindow}
                          className="boss-flat-btn w-full py-1.5 rounded-lg bg-[#0C0F14] hover:bg-[#F5B738] border border-dashed border-[#F5B738]/60 text-[#F5B738] hover:text-black text-[11px] font-extrabold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Next Window</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* =================================================================== */}
      {/* TAB 1B: DG.WINDOWS SCREEN (ADMIN LOCK / UNLOCK CONTROLLED)          */}
      {/* =================================================================== */}
      {currentTab === 'DG_WINDOWS' && (() => {
        const handleAddDgWindow = () => {
          const ft = ctxFrameType === 'F' ? 'F' : 'C';
          const dgCols =
            Object.keys(glassRates['DG'] || {}).length > 0
              ? Object.keys(glassRates['DG'])
              : DEFAULT_GLASS_COLORS_DG;
          const newDw: DgWindowItem = {
            id: `dgwin-${Date.now()}`,
            width: 48,
            height: 60,
            qty: 1,
            frameType: ft,
            sectionGauge: ctxGaugeMode === 'ON' ? normalizeGauge(ctxGauge) : '1.6mm',
            glassGauge: 'DG',
            glassColor: dgCols[0] || 'CLEAR',
            glassEnabled: true,
            panelCount: 2,
            lockType: 'LATCH',
            dg23aHQty: 0,
            dg23aWQty: 0,
            dg24aHQty: 0,
            dg24aWQty: 0,
            extras: [],
          };
          onUpdateDgWindows([...dgWindows, newDw]);
        };

        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-[#F5B738] truncate">
                  DG.Windows ({dgWindows.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={handleAddDgWindow}
                className="boss-flat-btn w-7 h-7 rounded-lg bg-[#F5B738] text-black hover:bg-amber-400 flex items-center justify-center shrink-0 cursor-pointer shadow"
                title="Add DG.Window"
                aria-label="Add DG.Window"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            {dgWindows.length === 0 ? (
              <div className="p-6 sm:p-10 rounded-xl bg-[#14181F] border border-[#2B3441] text-center space-y-2.5">
                <div className="text-xs text-slate-400">
                  No DG.Windows added yet. Tap &quot;+&quot; above to start calculating.
                </div>
                <button
                  type="button"
                  onClick={handleAddDgWindow}
                  className="px-3.5 py-1.5 rounded-lg bg-[#F5B738] text-black text-[11px] font-extrabold hover:bg-amber-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First DG.Window</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {dgWindows.map((dw, idx) => {
                  const isFrameLocked = ctxFrameType !== 'OFF';
                  const activeFrame = isFrameLocked
                    ? ctxFrameType === 'F'
                      ? 'F'
                      : 'C'
                    : dw.frameType === 'F'
                    ? 'F'
                    : 'C';
                  const isLastDw = idx === dgWindows.length - 1;

                  return (
                    <div
                      key={dw.id}
                      className="p-2.5 sm:p-3 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-extrabold text-[#F5B738] truncate">
                            DG.Window #{idx + 1}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full border border-[#F5B738]/60 bg-[#0C0F14] text-[9.5px] font-mono font-bold text-[#F5B738] shrink-0">
                            {((dw.width * dw.height) / 144).toFixed(2)} sq.ft
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {isLastDw && (
                            <button
                              type="button"
                              onClick={handleAddDgWindow}
                              className="boss-flat-btn w-6 h-6 rounded-full bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center shadow cursor-pointer"
                              title="Add next DG.Window"
                            >
                              <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDgWindows(dgWindows.filter((item) => item.id !== dw.id))
                            }
                            className="boss-flat-btn text-rose-400 hover:text-rose-300 p-1 shrink-0 cursor-pointer"
                            title="Remove DG.Window"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Panels Selector (2 / 3 / 4 Palay) */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-400 font-semibold shrink-0">Panels:</span>
                        <div className="flex items-center gap-1.5">
                          {[2, 3, 4].map((count) => (
                            <button
                              key={count}
                              type="button"
                              onClick={() =>
                                onUpdateDgWindows(
                                  dgWindows.map((item) =>
                                    item.id === dw.id ? { ...item, panelCount: count } : item
                                  )
                                )
                              }
                              className={`boss-flat-btn px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                dw.panelCount === count
                                  ? 'bg-[#F5B738] text-black'
                                  : 'bg-[#0C0F14] text-slate-300 border border-slate-700'
                              }`}
                            >
                              {count} Palay
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Lock / Handle Selector */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-400 font-semibold shrink-0">
                          Lock / Handle:
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(['LATCH', 'PUSH_HANDLE'] as const).map((lk) => (
                            <button
                              key={lk}
                              type="button"
                              onClick={() =>
                                onUpdateDgWindows(
                                  dgWindows.map((item) =>
                                    item.id === dw.id ? { ...item, lockType: lk } : item
                                  )
                                )
                              }
                              className={`boss-flat-btn px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                dw.lockType === lk
                                  ? lk === 'PUSH_HANDLE'
                                    ? 'bg-sky-500 text-black'
                                    : 'bg-[#F5B738] text-black'
                                  : 'bg-[#0C0F14] text-slate-300 border border-slate-700'
                              }`}
                            >
                              {lk === 'LATCH' ? 'Latch' : 'Push Handle'}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Width, Height, Qty Inputs */}
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5 truncate">
                            Width ({unitLabel(measurementUnit)})
                          </label>
                          <DimensionInput
                            inches={dw.width}
                            unit={measurementUnit}
                            onCommitInches={(parsed) =>
                              onUpdateDgWindows(
                                dgWindows.map((item) =>
                                  item.id === dw.id ? { ...item, width: parsed } : item
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5 truncate">
                            Height ({unitLabel(measurementUnit)})
                          </label>
                          <DimensionInput
                            inches={dw.height}
                            unit={measurementUnit}
                            onCommitInches={(parsed) =>
                              onUpdateDgWindows(
                                dgWindows.map((item) =>
                                  item.id === dw.id ? { ...item, height: parsed } : item
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5">Qty</label>
                          <input
                            type="number"
                            value={dw.qty}
                            onChange={(e) =>
                              onUpdateDgWindows(
                                dgWindows.map((item) =>
                                  item.id === dw.id
                                    ? { ...item, qty: Math.max(1, parseInt(e.target.value, 10) || 1) }
                                    : item
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                          />
                        </div>
                      </div>

                      {/* Frame (C / F) + Glass Checkbox Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="px-2.5 py-1.5 rounded-full bg-[#0C0F14] border border-slate-700/80 flex items-center gap-1.5 min-w-0 flex-1">
                          <span className="text-[11px] text-slate-400 shrink-0">Frame:</span>
                          <select
                            disabled={isFrameLocked}
                            value={activeFrame}
                            onChange={(e) => {
                              const val = e.target.value === 'F' ? 'F' : 'C';
                              onUpdateDgWindows(
                                dgWindows.map((item) =>
                                  item.id === dw.id ? { ...item, frameType: val } : item
                                )
                              );
                            }}
                            className="flex-1 min-w-0 bg-transparent text-[11px] font-bold text-slate-200 disabled:text-slate-300 focus:outline-none cursor-pointer truncate"
                          >
                            <option value="C" className="bg-[#14181F] text-white">
                              Frame C
                            </option>
                            <option value="F" className="bg-[#14181F] text-white">
                              Frame F
                            </option>
                          </select>
                          <button
                            type="button"
                            onClick={() => onSetCtxFrameType(isFrameLocked ? 'OFF' : 'C')}
                            className={`boss-flat-btn p-0.5 rounded shrink-0 cursor-pointer ${
                              isFrameLocked ? 'text-slate-400 hover:text-[#F5B738]' : 'text-[#F5B738]'
                            }`}
                            title={
                              isFrameLocked
                                ? 'Main Frame Locked — Tap to Unlock Separate Frame'
                                : 'Separate Frame Unlocked — Tap to Lock'
                            }
                          >
                            {isFrameLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                          </button>
                        </div>

                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 shrink-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={dw.glassEnabled}
                            onChange={(e) =>
                              onUpdateDgWindows(
                                dgWindows.map((item) =>
                                  item.id === dw.id
                                    ? { ...item, glassEnabled: e.target.checked }
                                    : item
                                )
                              )
                            }
                            className="w-4 h-4 rounded accent-[#F5B738] cursor-pointer"
                          />
                          <span>Glass</span>
                        </label>
                      </div>

                      {/* Per-Frame Gauge & Glass 3-Chip Strip */}
                      {renderFrameGaugeAndGlassControls({
                        sectionGauge: dw.sectionGauge,
                        onChangeGauge: (g) =>
                          onUpdateDgWindows(
                            dgWindows.map((item) =>
                              item.id === dw.id ? { ...item, sectionGauge: g } : item
                            )
                          ),
                        glassEnabled: dw.glassEnabled,
                        onChangeGlassEnabled: (en) =>
                          onUpdateDgWindows(
                            dgWindows.map((item) =>
                              item.id === dw.id ? { ...item, glassEnabled: en } : item
                            )
                          ),
                        glassGauge: 'DG',
                        glassColor: dw.glassColor,
                        isDgMode: true,
                        onChangeGlassSpec: (_g, col) =>
                          onUpdateDgWindows(
                            dgWindows.map((item) =>
                              item.id === dw.id
                                ? { ...item, glassGauge: 'DG', glassColor: col }
                                : item
                            )
                          ),
                      })}

                      {/* Optional Piece Steppers (Start at 0): DG.23A H, DG.23A W, DG.24A H, DG.24A W */}
                      <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                        {[
                          {
                            label: 'DG.23A H',
                            val: dw.dg23aHQty || 0,
                            set: (v: number) =>
                              onUpdateDgWindows(
                                dgWindows.map((item) =>
                                  item.id === dw.id ? { ...item, dg23aHQty: v } : item
                                )
                              ),
                          },
                          {
                            label: 'DG.23A W',
                            val: dw.dg23aWQty || 0,
                            set: (v: number) =>
                              onUpdateDgWindows(
                                dgWindows.map((item) =>
                                  item.id === dw.id ? { ...item, dg23aWQty: v } : item
                                )
                              ),
                          },
                          {
                            label: 'DG.24A H',
                            val: dw.dg24aHQty || 0,
                            set: (v: number) =>
                              onUpdateDgWindows(
                                dgWindows.map((item) =>
                                  item.id === dw.id ? { ...item, dg24aHQty: v } : item
                                )
                              ),
                          },
                          {
                            label: 'DG.24A W',
                            val: dw.dg24aWQty || 0,
                            set: (v: number) =>
                              onUpdateDgWindows(
                                dgWindows.map((item) =>
                                  item.id === dw.id ? { ...item, dg24aWQty: v } : item
                                )
                              ),
                          },
                        ].map((cnt, cIdx) => (
                          <div
                            key={cIdx}
                            className="p-1 rounded-lg bg-[#0C0F14] border border-slate-800 text-center"
                          >
                            <div className="text-[9px] text-slate-400 truncate">{cnt.label}</div>
                            <div className="flex items-center justify-center gap-1.5 mt-0.5 font-mono text-[11px]">
                              <button
                                type="button"
                                onClick={() => cnt.set(Math.max(0, cnt.val - 1))}
                                className="boss-flat-btn text-[#F5B738] font-black px-1 cursor-pointer"
                              >
                                -
                              </button>
                              <span className="font-bold text-white tabular-nums">{cnt.val}</span>
                              <button
                                type="button"
                                onClick={() => cnt.set(cnt.val + 1)}
                                className="boss-flat-btn text-[#F5B738] font-black px-1 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {isLastDw && (
                        <button
                          type="button"
                          onClick={handleAddDgWindow}
                          className="boss-flat-btn w-full py-1.5 rounded-lg bg-[#0C0F14] hover:bg-[#F5B738] border border-dashed border-[#F5B738]/60 text-[#F5B738] hover:text-black text-[11px] font-extrabold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Next DG.Window</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* =================================================================== */}
      {/* TAB 2: DOORS & FRAMES SCREEN (4 UNDERLINE SUB-TABS)                 */}
      {/* =================================================================== */}
      {currentTab === 'DOORS' && (() => {
        const subMeta = {
          DOORS: { title: `Openable Doors (${doors.length})` },
          FIX: { title: `Fix Frames (${fixframes.length})` },
          OP_WIN: { title: `Openable Windows (${openableWindows.length})` },
          SLIDING: { title: `Sliding Doors (${slidingDoors.length})` },
        }[doorSubTab];

        const handleAddDoorTabItem = () => {
          if (doorSubTab === 'DOORS') {
            onUpdateDoors([
              ...doors,
              {
                id: `door-${Date.now()}`,
                width: 36,
                height: 84,
                qty: 1,
                outer: 'D54A',
                sectionGauge: ctxGauge,
                glassGauge: ctxGlassGauge,
                glassColor: ctxGlassColor,
                glassEnabled: true,
                d59Qty: 0,
                d59aQty: 0,
                d52Qty: 0,
                extras: [],
              },
            ]);
          } else if (doorSubTab === 'FIX') {
            onUpdateFixFrames([
              ...fixframes,
              {
                id: `fix-${Date.now()}`,
                width: 48,
                height: 48,
                qty: 1,
                outer: 'D54A',
                sectionGauge: ctxGauge,
                glassGauge: ctxGlassGauge,
                glassColor: ctxGlassColor,
                glassEnabled: true,
                d59Qty: 0,
                d59aQty: 0,
                d52Qty: 0,
                d59HeightQty: 0,
                d59WidthQty: 0,
                d59aHeightQty: 0,
                d59aWidthQty: 0,
                extras: [],
              },
            ]);
          } else if (doorSubTab === 'OP_WIN') {
            onUpdateOpenableWindows([
              ...openableWindows,
              {
                id: `opwin-${Date.now()}`,
                width: 36,
                height: 48,
                qty: 1,
                outer: 'D54A',
                sectionGauge: ctxGauge,
                glassGauge: ctxGlassGauge,
                glassColor: ctxGlassColor,
                glassEnabled: true,
                d59Qty: 0,
                d59aQty: 0,
                d52Qty: 0,
                extras: [],
              },
            ]);
          } else {
            onUpdateSlidingDoors([
              ...slidingDoors,
              {
                id: `sd-${Date.now()}`,
                width: 72,
                height: 84,
                qty: 1,
                outer: ctxFrameType === 'F' ? 'F' : 'NORMAL',
                m24Qty: 4,
                m24aQty: 0,
                d59Qty: 0,
                d59aQty: 0,
                d52Qty: 0,
                sectionGauge: ctxGauge,
                glassGauge: ctxGlassGauge,
                glassColor: ctxGlassColor,
                glassEnabled: true,
                extras: [],
                panelCount: 2,
                lockType: 'LATCH',
              },
            ]);
          }
        };

        return (
          <div className="space-y-2">
            {/* Underline Sub-Tab Strip */}
            <div className="flex items-center overflow-x-auto border-b border-[#2B3441] bg-[#14181F]/60 rounded-t-xl">
              {[
                { id: 'DOORS', label: 'Openable Doors' },
                { id: 'FIX', label: 'Fix Frames' },
                { id: 'OP_WIN', label: 'Openable Windows' },
                { id: 'SLIDING', label: 'Sliding Doors' },
              ].map((st) => {
                const isActive = doorSubTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setDoorSubTab(st.id as any)}
                    className={`boss-flat-btn px-2.5 py-2 text-[11px] font-bold whitespace-nowrap border-b-2 transition-colors cursor-pointer shrink-0 ${
                      isActive
                        ? 'border-[#F5B738] text-[#F5B738]'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>

            {/* Section Header Row: Title Left + Add Item Right */}
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-[#F5B738] truncate">
                {subMeta.title}
              </h3>

              <button
                type="button"
                onClick={handleAddDoorTabItem}
                className="boss-flat-btn h-7 px-2.5 rounded-lg bg-[#F5B738] text-black hover:bg-amber-400 flex items-center justify-center gap-1 text-[11px] font-extrabold shrink-0 cursor-pointer shadow"
                title="Add Item"
                aria-label="Add Item"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>
                  {doorSubTab === 'DOORS'
                    ? 'Add Door'
                    : doorSubTab === 'FIX'
                    ? 'Add Fix'
                    : doorSubTab === 'OP_WIN'
                    ? 'Add Open Win'
                    : 'Add Sliding'}
                </span>
              </button>
            </div>

            {/* Render items for active Door sub-tab */}
            {doorSubTab !== 'SLIDING' ? (
              (() => {
                const currentList =
                  doorSubTab === 'DOORS'
                    ? doors
                    : doorSubTab === 'FIX'
                    ? fixframes
                    : openableWindows;
                const updateFn =
                  doorSubTab === 'DOORS'
                    ? onUpdateDoors
                    : doorSubTab === 'FIX'
                    ? onUpdateFixFrames
                    : onUpdateOpenableWindows;
                const labelPrefix =
                  doorSubTab === 'DOORS'
                    ? 'Door'
                    : doorSubTab === 'FIX'
                    ? 'Fix Frame'
                    : 'Openable Window';
                const BASE_DOOR_FRAME_OPTIONS = [
                  'D54A',
                  'D51',
                  'D51A',
                  'D45',
                  'D45A',
                  'D42',
                  'D42F',
                  'D54F',
                  'D51F',
                  'D50',
                  'D50A',
                ];
                const EXCLUDED_DOOR_FRAME_CODES = new Set([
                  'D50B',
                  'D41',
                  'D41A',
                  'D41B',
                  'D41C',
                  'D46',
                  'D52',
                  'D59',
                  'D59A',
                  'CW50MULLION',
                  'CW50TRANSOM',
                  'TH70FRAME',
                ]);
                const isAllowedDoorOuterOption = (code: string): boolean => {
                  const norm = normalizeSectionCode(code);
                  if (!norm) return false;
                  if (EXCLUDED_DOOR_FRAME_CODES.has(norm)) return false;
                  if (
                    norm.startsWith('DG') ||
                    norm.startsWith('GSPR') ||
                    norm.startsWith('CW') ||
                    norm.startsWith('TH') ||
                    norm.startsWith('DC') ||
                    norm.startsWith('KT') ||
                    norm.startsWith('PIPE') ||
                    norm.startsWith('ANGLE') ||
                    norm.startsWith('ET') ||
                    norm.startsWith('EF') ||
                    norm.startsWith('AL') ||
                    norm.startsWith('AA') ||
                    norm.startsWith('M2') ||
                    norm.startsWith('M3') ||
                    norm.startsWith('SC') ||
                    norm.startsWith('D29') ||
                    norm.startsWith('D31') ||
                    norm.startsWith('D32') ||
                    norm === 'Z1' ||
                    norm === 'Z2'
                  ) {
                    return false;
                  }
                  return true;
                };
                const outerOptions = Array.from(
                  new Set([
                    ...BASE_DOOR_FRAME_OPTIONS,
                    ...customSections.filter(isAllowedDoorOuterOption),
                  ])
                );

                if (currentList.length === 0) {
                  return (
                    <div className="p-8 rounded-xl bg-[#14181F] border border-[#2B3441] text-center space-y-3">
                      <p className="text-xs text-slate-400">
                        No {labelPrefix.toLowerCase()}s added yet. Tap &quot;+ Add {labelPrefix}&quot; to start.
                      </p>
                      <button
                        type="button"
                        onClick={handleAddDoorTabItem}
                        className="boss-flat-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer shadow"
                      >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                        <span>+ Add {labelPrefix}</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {currentList.map((item, idx) => {
                      const isLastItem = idx === currentList.length - 1;
                      return (
                      <div
                        key={item.id}
                        className="p-2.5 sm:p-3 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#F5B738] truncate">
                            {labelPrefix} #{idx + 1}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-1.5 py-0.5 rounded-full border border-[#F5B738]/60 bg-[#0C0F14] text-[9.5px] font-mono font-bold text-[#F5B738]">
                              {((item.width * item.height) / 144).toFixed(2)} sq.ft
                            </span>
                            {isLastItem && (
                              <button
                                type="button"
                                onClick={handleAddDoorTabItem}
                                className="boss-flat-btn w-6 h-6 rounded-full bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center shadow cursor-pointer"
                                title={`Add next ${labelPrefix}`}
                              >
                                <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                updateFn(currentList.filter((i) => i.id !== item.id) as any)
                              }
                              className="boss-flat-btn text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Top Counters Strip: Fix Frame has 4 D59/D59A (Height & Width) counters & NO D52; Doors/Openables keep D59, D59A, D52 */}
                        {doorSubTab === 'FIX' ? (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 rounded-lg bg-[#0C0F14] border border-slate-800">
                            {(() => {
                              const fx = item as FixFrameItem;
                              return [
                                {
                                  label: 'D59 Height (Pcs)',
                                  val: fx.d59HeightQty ?? 0,
                                  set: (v: number) =>
                                    onUpdateFixFrames(
                                      fixframes.map((i) =>
                                        i.id === fx.id ? { ...i, d59HeightQty: v, d59Qty: 0, d52Qty: 0 } : i
                                      )
                                    ),
                                },
                                {
                                  label: 'D59 Width (Pcs)',
                                  val: fx.d59WidthQty !== undefined ? fx.d59WidthQty : fx.d59Qty || 0,
                                  set: (v: number) =>
                                    onUpdateFixFrames(
                                      fixframes.map((i) =>
                                        i.id === fx.id ? { ...i, d59WidthQty: v, d59Qty: 0, d52Qty: 0 } : i
                                      )
                                    ),
                                },
                                {
                                  label: 'D59A Height (Pcs)',
                                  val: fx.d59aHeightQty ?? 0,
                                  set: (v: number) =>
                                    onUpdateFixFrames(
                                      fixframes.map((i) =>
                                        i.id === fx.id ? { ...i, d59aHeightQty: v, d59aQty: 0, d52Qty: 0 } : i
                                      )
                                    ),
                                },
                                {
                                  label: 'D59A Width (Pcs)',
                                  val: fx.d59aWidthQty !== undefined ? fx.d59aWidthQty : fx.d59aQty || 0,
                                  set: (v: number) =>
                                    onUpdateFixFrames(
                                      fixframes.map((i) =>
                                        i.id === fx.id ? { ...i, d59aWidthQty: v, d59aQty: 0, d52Qty: 0 } : i
                                      )
                                    ),
                                },
                              ];
                            })().map((cnt, cIdx) => (
                              <div key={cIdx} className="text-center">
                                <div className="text-[9px] text-slate-400 truncate">{cnt.label}</div>
                                <div className="flex items-center justify-center gap-2 mt-0.5 font-mono text-xs">
                                  <button
                                    type="button"
                                    onClick={() => cnt.set(Math.max(0, cnt.val - 1))}
                                    className="boss-flat-btn text-[#F5B738] font-black px-1 cursor-pointer"
                                  >
                                    -
                                  </button>
                                  <span className="font-bold text-white tabular-nums">{cnt.val}</span>
                                  <button
                                    type="button"
                                    onClick={() => cnt.set(cnt.val + 1)}
                                    className="boss-flat-btn text-[#F5B738] font-black px-1 cursor-pointer"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-800">
                            <span className="text-[11px] font-semibold text-slate-300">
                              D52 (Pcs)
                            </span>
                            <div className="flex items-center justify-center gap-3 font-mono text-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  updateFn(
                                    currentList.map((i) =>
                                      i.id === item.id
                                        ? {
                                            ...i,
                                            d59Qty: 0,
                                            d59aQty: 0,
                                            d52Qty: Math.max(0, item.d52Qty - 1),
                                          }
                                        : i
                                    ) as any
                                  )
                                }
                                className="boss-flat-btn text-[#F5B738] font-black px-1.5 cursor-pointer"
                              >
                                -
                              </button>
                              <span className="font-bold text-white tabular-nums min-w-[16px] text-center">
                                {item.d52Qty}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateFn(
                                    currentList.map((i) =>
                                      i.id === item.id
                                        ? {
                                            ...i,
                                            d59Qty: 0,
                                            d59aQty: 0,
                                            d52Qty: item.d52Qty + 1,
                                          }
                                        : i
                                    ) as any
                                  )
                                }
                                className="boss-flat-btn text-[#F5B738] font-black px-1.5 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Width, Height, Qty — 3 Columns Side-by-Side */}
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5 truncate">
                              Width ({unitLabel(measurementUnit)})
                            </label>
                            <DimensionInput
                              inches={item.width}
                              unit={measurementUnit}
                              onCommitInches={(parsed) =>
                                updateFn(
                                  currentList.map((i) =>
                                    i.id === item.id ? { ...i, width: parsed } : i
                                  ) as any
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5 truncate">
                              Height ({unitLabel(measurementUnit)})
                            </label>
                            <DimensionInput
                              inches={item.height}
                              unit={measurementUnit}
                              onCommitInches={(parsed) =>
                                updateFn(
                                  currentList.map((i) =>
                                    i.id === item.id ? { ...i, height: parsed } : i
                                  ) as any
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">Qty</label>
                            <input
                              type="number"
                              value={item.qty}
                              onChange={(e) =>
                                updateFn(
                                  currentList.map((i) =>
                                    i.id === item.id
                                      ? { ...i, qty: Math.max(1, parseInt(e.target.value, 10) || 1) }
                                      : i
                                  ) as any
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                            />
                          </div>
                        </div>

                        {/* Outer Section Dropdown Left + Glass Checkbox Right */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <select
                              value={item.outer}
                              onChange={(e) =>
                                updateFn(
                                  currentList.map((i) =>
                                    i.id === item.id ? { ...i, outer: e.target.value } : i
                                  ) as any
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs text-slate-200 font-bold cursor-pointer focus:outline-none"
                            >
                              {outerOptions.map((o) => {
                                const resolvedLabel =
                                  ctxFrameType === 'F'
                                    ? `${o} → ${resolveOuterFrameSection(o)} (F)`
                                    : o;
                                return (
                                  <option key={o} value={o} className="bg-[#14181F] text-amber-300">
                                    {resolvedLabel}
                                  </option>
                                );
                              })}
                            </select>
                            {ctxFrameType === 'F' && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-500/50 text-[10px] font-bold text-sky-300 truncate">
                                F: {resolveOuterFrameSection(item.outer)}
                              </span>
                            )}
                          </div>

                          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.glassEnabled}
                              onChange={(e) =>
                                updateFn(
                                  currentList.map((i) =>
                                    i.id === item.id ? { ...i, glassEnabled: e.target.checked } : i
                                  ) as any
                                )
                              }
                              className="w-4 h-4 rounded accent-[#F5B738] cursor-pointer"
                            />
                            <span>Glass</span>
                          </label>
                        </div>

                        {/* Per-Frame Gauge & Glass 3-Chip Strip */}
                        {renderFrameGaugeAndGlassControls({
                          sectionGauge: item.sectionGauge,
                          onChangeGauge: (g) =>
                            updateFn(
                              currentList.map((i) =>
                                i.id === item.id ? { ...i, sectionGauge: g } : i
                              ) as any
                            ),
                          glassEnabled: item.glassEnabled,
                          onChangeGlassEnabled: (en) =>
                            updateFn(
                              currentList.map((i) =>
                                i.id === item.id ? { ...i, glassEnabled: en } : i
                              ) as any
                            ),
                          glassGauge: item.glassGauge,
                          glassColor: item.glassColor,
                          onChangeGlassSpec: (g, col) =>
                            updateFn(
                              currentList.map((i) =>
                                i.id === item.id
                                  ? { ...i, glassGauge: g, glassColor: col }
                                  : i
                              ) as any
                            ),
                        })}

                        {isLastItem && (
                          <button
                            type="button"
                            onClick={handleAddDoorTabItem}
                            className="boss-flat-btn w-full py-1.5 rounded-lg bg-[#0C0F14] hover:bg-[#F5B738] border border-dashed border-[#F5B738]/60 text-[#F5B738] hover:text-black text-[11px] font-extrabold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Next {labelPrefix}</span>
                          </button>
                        )}
                      </div>
                      );
                    })}
                  </div>
                );
              })()
            ) : slidingDoors.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#14181F] border border-[#2B3441] text-center space-y-3">
                <p className="text-xs text-slate-400">
                  No sliding doors added yet. Tap &quot;+ Add Sliding Door&quot; to start.
                </p>
                <button
                  type="button"
                  onClick={handleAddDoorTabItem}
                  className="boss-flat-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer shadow"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>+ Add Sliding Door</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {slidingDoors.map((sd, idx) => {
                  const isLastSd = idx === slidingDoors.length - 1;
                  const isFrameLocked = ctxFrameType !== 'OFF';
                  const effOuter = isFrameLocked
                    ? ctxFrameType === 'F'
                      ? 'F'
                      : ctxFrameType === 'C'
                      ? 'NORMAL'
                      : ctxFrameType
                    : sd.outer || 'NORMAL';

                  return (
                    <div
                      key={sd.id}
                      className="p-2.5 sm:p-3 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#F5B738] truncate">
                          Sliding Door #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-1.5 py-0.5 rounded-full border border-[#F5B738]/60 bg-[#0C0F14] text-[9.5px] font-mono font-bold text-[#F5B738]">
                            {((sd.width * sd.height) / 144).toFixed(2)} sq.ft
                          </span>
                          {isLastSd && (
                            <button
                              type="button"
                              onClick={handleAddDoorTabItem}
                              className="boss-flat-btn w-6 h-6 rounded-full bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center shadow cursor-pointer"
                              title="Add next sliding door"
                            >
                              <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSlidingDoors(slidingDoors.filter((i) => i.id !== sd.id))
                            }
                            className="boss-flat-btn text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* 1. Panels Selector: 2 / 3 / 4 Palay */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-400 font-semibold shrink-0">Panels:</span>
                        <div className="flex items-center gap-1.5">
                          {[2, 3, 4].map((count) => (
                            <button
                              key={count}
                              type="button"
                              onClick={() =>
                                onUpdateSlidingDoors(
                                  slidingDoors.map((i) =>
                                    i.id === sd.id
                                      ? {
                                          ...i,
                                          panelCount: count,
                                          m24Qty: count * 2,
                                          d29HeightQty:
                                            (i.d29HeightQty ?? 0) > 0
                                              ? count >= 3
                                                ? 4
                                                : 2
                                              : i.d29HeightQty ?? 0,
                                          d29WidthQty:
                                            (i.d29WidthQty ?? 0) > 0
                                              ? count >= 3
                                                ? 4
                                                : 2
                                              : i.d29WidthQty ?? 0,
                                        }
                                      : i
                                  )
                                )
                              }
                              className={`boss-flat-btn px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                (sd.panelCount || 2) === count
                                  ? 'bg-[#F5B738] text-black'
                                  : 'bg-[#0C0F14] text-slate-300 border border-slate-700'
                              }`}
                            >
                              {count} Palay
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 2. Lock / Handle Selector: Latch Lock vs Push Handle */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-400 font-semibold shrink-0">
                          Lock / Handle:
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(['LATCH', 'PUSH_HANDLE'] as const).map((lk) => (
                            <button
                              key={lk}
                              type="button"
                              onClick={() =>
                                onUpdateSlidingDoors(
                                  slidingDoors.map((i) =>
                                    i.id === sd.id ? { ...i, lockType: lk } : i
                                  )
                                )
                              }
                              className={`boss-flat-btn px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                (sd.lockType || 'LATCH') === lk
                                  ? lk === 'PUSH_HANDLE'
                                    ? 'bg-sky-500 text-black'
                                    : 'bg-[#F5B738] text-black'
                                  : 'bg-[#0C0F14] text-slate-300 border border-slate-700'
                              }`}
                            >
                              {lk === 'LATCH' ? 'Latch Lock' : 'Push Handle'}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 3. Piece Count Steppers Strip */}
                      <div className="grid grid-cols-4 gap-1.5 p-1.5 rounded-lg bg-[#0C0F14] border border-slate-800">
                        {[
                          {
                            label: 'M24 (Pcs)',
                            val: sd.m24Qty,
                            set: (v: number) =>
                              onUpdateSlidingDoors(
                                slidingDoors.map((i) =>
                                  i.id === sd.id ? { ...i, m24Qty: v } : i
                                )
                              ),
                          },
                          {
                            label: 'M24A (Pcs)',
                            val: sd.m24aQty,
                            set: (v: number) =>
                              onUpdateSlidingDoors(
                                slidingDoors.map((i) =>
                                  i.id === sd.id ? { ...i, m24aQty: v } : i
                                )
                              ),
                          },
                          {
                            label: 'D29 H',
                            val: sd.d29HeightQty ?? 0,
                            set: (v: number) =>
                              onUpdateSlidingDoors(
                                slidingDoors.map((i) =>
                                  i.id === sd.id ? { ...i, d29HeightQty: v } : i
                                )
                              ),
                          },
                          {
                            label: 'D29 W',
                            val: sd.d29WidthQty ?? 0,
                            set: (v: number) =>
                              onUpdateSlidingDoors(
                                slidingDoors.map((i) =>
                                  i.id === sd.id ? { ...i, d29WidthQty: v } : i
                                )
                              ),
                          },
                        ].map((cnt, cIdx) => (
                          <div key={cIdx} className="text-center">
                            <div className="text-[9px] text-slate-400 truncate">{cnt.label}</div>
                            <div className="flex items-center justify-center gap-1.5 mt-0.5 font-mono text-xs">
                              <button
                                type="button"
                                onClick={() => cnt.set(Math.max(0, cnt.val - 1))}
                                className="boss-flat-btn text-[#F5B738] font-black px-1 cursor-pointer"
                              >
                                -
                              </button>
                              <span className="font-bold text-white tabular-nums">{cnt.val}</span>
                              <button
                                type="button"
                                onClick={() => cnt.set(cnt.val + 1)}
                                className="boss-flat-btn text-[#F5B738] font-black px-1 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* 4. Width, Height, Qty — 3 Columns Side-by-Side */}
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5 truncate">
                            Width ({unitLabel(measurementUnit)})
                          </label>
                          <DimensionInput
                            inches={sd.width}
                            unit={measurementUnit}
                            onCommitInches={(p) =>
                              onUpdateSlidingDoors(
                                slidingDoors.map((i) =>
                                  i.id === sd.id ? { ...i, width: p } : i
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5 truncate">
                            Height ({unitLabel(measurementUnit)})
                          </label>
                          <DimensionInput
                            inches={sd.height}
                            unit={measurementUnit}
                            onCommitInches={(p) =>
                              onUpdateSlidingDoors(
                                slidingDoors.map((i) =>
                                  i.id === sd.id ? { ...i, height: p } : i
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5">Qty</label>
                          <input
                            type="number"
                            value={sd.qty}
                            onChange={(e) =>
                              onUpdateSlidingDoors(
                                slidingDoors.map((i) =>
                                  i.id === sd.id
                                    ? {
                                        ...i,
                                        qty: Math.max(1, parseInt(e.target.value, 10) || 1),
                                      }
                                    : i
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs sm:text-sm font-mono font-semibold text-white"
                          />
                        </div>
                      </div>

                      {/* 5. Outer Frame Pair Pill + Glass Checkbox Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="px-2.5 py-1.5 rounded-full bg-[#0C0F14] border border-slate-700/80 flex items-center gap-1.5 min-w-0 flex-1">
                          <select
                            disabled={isFrameLocked}
                            value={effOuter}
                            onChange={(e) =>
                              onUpdateSlidingDoors(
                                slidingDoors.map((i) =>
                                  i.id === sd.id ? { ...i, outer: e.target.value } : i
                                )
                              )
                            }
                            className="flex-1 min-w-0 bg-transparent text-[11px] font-bold text-slate-200 disabled:text-slate-300 focus:outline-none cursor-pointer truncate"
                          >
                            <option value="NORMAL" className="bg-[#14181F] text-white">
                              Normal (Frame C)
                            </option>
                            <option value="F" className="bg-[#14181F] text-white">
                              F-Series (M30F / M26F)
                            </option>
                            <option value="DC30C / DC26C" className="bg-[#14181F] text-white">
                              Pair: DC30C / DC26C
                            </option>
                            <option value="DC30F / DC26F" className="bg-[#14181F] text-white">
                              Pair: DC30F / DC26F
                            </option>
                            <optgroup label="DG.SERIES" className="bg-[#14181F]">
                              <option value="DG.26 / DG.23" className="bg-[#14181F] text-white">
                                Pair: DG.26 / DG.23
                              </option>
                              <option value="DG.26F / DG.23" className="bg-[#14181F] text-white">
                                Pair: DG.26F / DG.23
                              </option>
                              <option value="DG.26 / DG.23L" className="bg-[#14181F] text-white">
                                Pair: DG.26 / DG.23L
                              </option>
                              {DEFAULT_SECTIONS.filter((s) => s.startsWith('DG') || s.startsWith('GSPR')).map(
                                (sec) => (
                                  <option key={sec} value={sec} className="bg-[#14181F] text-white">
                                    {sec} {SECTION_LABELS[sec] ? `· ${SECTION_LABELS[sec]}` : ''}
                                  </option>
                                )
                              )}
                            </optgroup>
                            {customSections.length > 0 && (
                              <optgroup label="Custom Sections" className="bg-[#14181F]">
                                {customSections.map((sec) => (
                                  <option key={sec} value={sec} className="bg-[#14181F] text-white">
                                    {sec} {SECTION_LABELS[sec] ? `· ${SECTION_LABELS[sec]}` : ''}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                          <button
                            type="button"
                            onClick={() => onSetCtxFrameType(isFrameLocked ? 'OFF' : 'C')}
                            className={`boss-flat-btn p-0.5 rounded shrink-0 cursor-pointer ${
                              isFrameLocked ? 'text-slate-400 hover:text-[#F5B738]' : 'text-[#F5B738]'
                            }`}
                            title={
                              isFrameLocked
                                ? 'Main Frame ON — Tap to Unlock Separate Pair'
                                : 'Separate Pair Unlocked — Tap to Lock'
                            }
                          >
                            {isFrameLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                          </button>
                        </div>

                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 shrink-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sd.glassEnabled}
                            onChange={(e) =>
                              onUpdateSlidingDoors(
                                slidingDoors.map((i) =>
                                  i.id === sd.id ? { ...i, glassEnabled: e.target.checked } : i
                                )
                              )
                            }
                            className="w-4 h-4 rounded accent-[#F5B738] cursor-pointer"
                          />
                          <span>Glass</span>
                        </label>
                      </div>

                      {/* 6. Per-Frame Gauge & Glass 3-Chip Strip */}
                      {renderFrameGaugeAndGlassControls({
                        sectionGauge: sd.sectionGauge,
                        onChangeGauge: (g) =>
                          onUpdateSlidingDoors(
                            slidingDoors.map((i) =>
                              i.id === sd.id ? { ...i, sectionGauge: g } : i
                            )
                          ),
                        glassEnabled: sd.glassEnabled,
                        onChangeGlassEnabled: (en) =>
                          onUpdateSlidingDoors(
                            slidingDoors.map((i) =>
                              i.id === sd.id ? { ...i, glassEnabled: en } : i
                            )
                          ),
                        glassGauge: sd.glassGauge,
                        glassColor: sd.glassColor,
                        onChangeGlassSpec: (g, col) =>
                          onUpdateSlidingDoors(
                            slidingDoors.map((i) =>
                              i.id === sd.id
                                ? { ...i, glassGauge: g, glassColor: col }
                                : i
                            )
                          ),
                      })}

                      {isLastSd && (
                        <button
                          type="button"
                          onClick={handleAddDoorTabItem}
                          className="boss-flat-btn w-full py-1.5 rounded-lg bg-[#0C0F14] hover:bg-[#F5B738] border border-dashed border-[#F5B738]/60 text-[#F5B738] hover:text-black text-[11px] font-extrabold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Next Sliding Door</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* =================================================================== */}
      {/* TAB 3: EXTRA PIECES SCREEN                                          */}
      {/* =================================================================== */}
      {currentTab === 'EXTRA_PIECES' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          <div className="lg:col-span-5 p-3.5 sm:p-4 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-3 text-xs">
            <h3 className="text-sm font-extrabold text-[#F5B738]">
              Add Extra Aluminium Piece / Pipe
            </h3>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Section Code (e.g. D54A, M23, DG.23, PIPE12, ANGLE1)
              </label>
              <input
                type="text"
                value={extraSec}
                onChange={(e) => setExtraSec(e.target.value.toUpperCase())}
                className="w-full px-3 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 font-mono text-amber-300"
              />
              {extraSec.trim() && (() => {
                const effExtraGauge = pricingGaugeForSection(extraSec, extraGauge);
                const detectedRate = resolveSectionRate(rates, effExtraGauge, ctxColor, extraSec);
                const matchedLabel = resolveSectionLabel(extraSec);
                return (
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] px-2 py-1 rounded bg-[#0C0F14] border border-slate-800">
                    <span className="text-slate-400 truncate">
                      {matchedLabel !== extraSec.trim() ? matchedLabel : `Code: ${normalizeSectionCode(extraSec)}`}
                    </span>
                    <span
                      className={`font-mono font-bold shrink-0 ${
                        detectedRate > 0 ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      Rate: Rs {Math.round(detectedRate).toLocaleString()}/ft
                    </span>
                  </div>
                );
              })()}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-0.5 truncate">Length (Ft)</label>
                <input
                  type="number"
                  value={extraLenFt}
                  onChange={(e) => setExtraLenFt(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-0.5">Qty</label>
                <input
                  type="number"
                  value={extraQty}
                  onChange={(e) => setExtraQty(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-0.5">Gauge</label>
                <select
                  value={normalizeGauge(extraGauge)}
                  onChange={(e) => setExtraGauge(normalizeGauge(e.target.value))}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-white"
                >
                  {GAUGES.map((g) => (
                    <option key={g} value={g}>
                      {formatGaugeLabel(g)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-slate-400">Quick Ft:</span>
              {['8', '10', '12', '14', '16', '18', '20'].map((ft) => (
                <button
                  key={ft}
                  type="button"
                  onClick={() => setExtraLenFt(ft)}
                  className={`boss-flat-btn px-2 py-0.5 rounded text-[11px] font-mono ${
                    extraLenFt === ft
                      ? 'bg-[#F5B738] text-black font-bold'
                      : 'bg-[#0C0F14] border border-slate-700 text-slate-300'
                  }`}
                >
                  {ft}&apos;
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (!extraSec.trim()) return;
                onUpdateProjectExtras([
                  ...projectExtras,
                  {
                    id: `ex-${Date.now()}`,
                    section: extraSec.trim().toUpperCase(),
                    lengthFt: Math.max(0.5, parseFloat(extraLenFt) || 10),
                    qty: Math.max(1, parseInt(extraQty, 10) || 1),
                    gauge: extraGauge,
                  },
                ]);
              }}
              className="w-full py-2.5 rounded-xl bg-[#F5B738] text-black font-extrabold cursor-pointer"
            >
              + Add Extra Piece
            </button>
          </div>

          <div className="lg:col-span-7 p-3.5 sm:p-4 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2.5">
            <h3 className="text-sm font-extrabold text-white">
              Project Extra Pieces ({projectExtras.length})
            </h3>
            {projectExtras.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No extra pieces added yet.
              </div>
            ) : (
              projectExtras.map((ex, i) => {
                const isLastExtra = i === projectExtras.length - 1;
                const exRate = resolveSectionRate(
                  rates,
                  pricingGaugeForSection(ex.section, ex.gauge || ctxGauge),
                  ctxColor,
                  ex.section
                );
                return (
                <div
                  key={ex.id}
                  className="p-2.5 rounded-lg bg-[#0C0F14] border border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-bold text-[#F5B738] font-mono">{ex.section}</span> ·{' '}
                    <span className="text-white font-mono">
                      {ex.lengthFt} ft × {ex.qty} pcs = {((Number(ex.lengthFt) || 0) * (Number(ex.qty) || 0)).toFixed(1)} ft
                    </span>{' '}
                    <span className="text-slate-400">({formatGaugeLabel(ex.gauge)})</span>
                    {exRate > 0 && (
                      <span className="ml-1.5 text-[10.5px] font-mono text-emerald-400">
                        · Rs {Math.round(exRate)}/ft
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isLastExtra && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProjectExtras([
                            ...projectExtras,
                            {
                              id: `ex-${Date.now()}`,
                              section: extraSec.trim().toUpperCase() || ex.section,
                              lengthFt: Math.max(0.5, parseFloat(extraLenFt) || ex.lengthFt || 10),
                              qty: Math.max(1, parseInt(extraQty, 10) || 1),
                              gauge: extraGauge || ex.gauge,
                            },
                          ])
                        }
                        className="boss-flat-btn w-6 h-6 rounded-full bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center shadow cursor-pointer"
                        title="Add another extra piece"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProjectExtras(projectExtras.filter((_, idx) => idx !== i))
                      }
                      className="boss-flat-btn text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: CUTTING CHART SCREEN                                         */}
      {/* =================================================================== */}
      {currentTab === 'CUTTING' && (
        <div
          className="space-y-3 boss-printable-chart select-none boss-protected-content"
          onCopy={(e) => e.preventDefault()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="p-3 sm:p-3.5 rounded-xl bg-[#14181F] border border-[#2B3441] flex items-center justify-between gap-2 no-print">
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-extrabold text-[#F5B738] truncate">
                Cutting Chart - Easy Reading
              </h3>
              <p className="text-[10.5px] sm:text-xs text-slate-400 truncate">
                Stock bars &amp; Window/Door cut references
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handlePrintDocument({ kind: 'CHART', chartType: 'CUTTING' })}
                className="boss-flat-btn w-8 h-8 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center cursor-pointer"
                title="Print Cutting Chart"
                aria-label="Print Cutting Chart"
              >
                <Printer className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setShareModalTarget({ kind: 'CHART', chartType: 'CUTTING', mode: 'DOWNLOAD' })
                }
                className="boss-flat-btn w-8 h-8 rounded-lg bg-[#60A5FA] hover:bg-sky-400 text-black flex items-center justify-center cursor-pointer"
                title="Download (Pic or PDF)"
                aria-label="Download (Pic or PDF)"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setShareModalTarget({ kind: 'CHART', chartType: 'CUTTING', mode: 'SHARE' })
                }
                className="boss-flat-btn w-8 h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center transition-colors cursor-pointer"
                title="Share (Pic or PDF)"
                aria-label="Share (Pic or PDF)"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {hiddenSections.length > 0 && (
            <div className="p-2.5 sm:p-3 rounded-xl bg-amber-950/35 border border-amber-500/50 flex flex-wrap items-center justify-between gap-2 no-print">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-extrabold text-amber-300 flex items-center gap-1 shrink-0">
                  <EyeOff className="w-3.5 h-3.5" />
                  Hidden ({hiddenSections.length}):
                </span>
                {hiddenSections.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onToggleHideSection(sec)}
                    className="boss-flat-btn px-2 py-0.5 rounded-md bg-[#0C0F14] border border-amber-500/60 hover:bg-[#F5B738] hover:text-black text-amber-200 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    title={`Unhide ${sec}`}
                  >
                    <Eye className="w-3 h-3 shrink-0" />
                    <span>{sec}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onUnhideAllSections}
                className="boss-flat-btn px-2.5 py-1 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black text-[10.5px] font-black flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Unhide All</span>
              </button>
            </div>
          )}

          {Object.keys(sectionPiecesMap).length === 0 ? (
            <div className="p-10 rounded-xl bg-[#14181F] border border-[#2B3441] text-center text-xs text-slate-400">
              {hiddenSections.length > 0
                ? 'All sections are currently hidden. Click any section above or "Unhide All" to show them.'
                : 'Add windows or doors first to generate the cutting chart.'}
            </div>
          ) : (
            <div className="space-y-3">
              {Object.entries(sectionPiecesMap).map(([section, pieces]) => {
                const packed = packSection(pieces, barLengthsFor(section));
                return (
                  <div
                    key={section}
                    className="p-3 sm:p-4 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-extrabold text-[#F5B738] truncate">
                        {section} - {resolveSectionLabel(section)}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono text-slate-400">
                          {packed.bins.length} bar(s)
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleHideSection(section)}
                          className="boss-flat-btn text-slate-400 hover:text-amber-300 p-0.5 cursor-pointer"
                          title="Hide section from Cutting & Quotation"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {packed.bins.map((bar, bIdx) => (
                        <div
                          key={bIdx}
                          className="rounded-lg bg-[#0C0F14] border border-slate-800 overflow-hidden"
                        >
                          <div className="px-2.5 py-1.5 bg-[#12161E] border-b border-slate-800/80 flex items-center justify-between gap-2 text-[11px] font-mono">
                            <span className="font-extrabold text-slate-200 truncate">
                              {bar.isCustom
                                ? `${formatDim(Math.max(0, bar.pieces[0]?.length || bar.lenFt * 12), measurementUnit)} OFFCUT`
                                : `${bar.lenFt} FT BAR`}{' '}
                              - BAR #{bIdx + 1}
                            </span>
                            <span className="text-[#F5B738] font-bold shrink-0">
                              Waste: {formatDim(Math.max(0, bar.remainInches), measurementUnit)}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-px bg-slate-800/70">
                            {bar.pieces.map((p, pIdx) => (
                              <div
                                key={pIdx}
                                className="bg-[#0C0F14] px-2 py-2 flex items-center justify-between gap-1.5 min-w-0"
                              >
                                <div className="min-w-0">
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[9px] font-bold text-[#F5B738] truncate max-w-full">
                                    #{pIdx + 1} · {p.source.split('(')[0].trim()}
                                  </span>
                                  <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                    {p.label}
                                  </div>
                                </div>
                                <span className="text-xs sm:text-sm font-mono font-extrabold text-[#F5B738] tabular-nums shrink-0">
                                  {formatDim(p.length, measurementUnit)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: LENGTH CHART & STOCK TALLY SCREEN                            */}
      {/* =================================================================== */}
      {currentTab === 'LENGTH' && (
        <div
          className="space-y-3 boss-printable-chart select-none boss-protected-content"
          onCopy={(e) => e.preventDefault()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="p-3 sm:p-3.5 rounded-xl bg-[#14181F] border border-[#2B3441] flex items-center justify-between gap-2 no-print">
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-extrabold text-[#F5B738] truncate">
                Bar Length Chart &amp; Stock Tally
              </h3>
              <p className="text-[10.5px] sm:text-xs text-slate-400 truncate">
                Total stock bars &amp; offcuts required
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handlePrintDocument({ kind: 'CHART', chartType: 'LENGTH' })}
                className="boss-flat-btn w-8 h-8 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center cursor-pointer"
                title="Print Length Chart"
                aria-label="Print Length Chart"
              >
                <Printer className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setShareModalTarget({ kind: 'CHART', chartType: 'LENGTH', mode: 'DOWNLOAD' })
                }
                className="boss-flat-btn w-8 h-8 rounded-lg bg-[#60A5FA] hover:bg-sky-400 text-black flex items-center justify-center cursor-pointer"
                title="Download (Pic or PDF)"
                aria-label="Download (Pic or PDF)"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setShareModalTarget({ kind: 'CHART', chartType: 'LENGTH', mode: 'SHARE' })
                }
                className="boss-flat-btn w-8 h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center transition-colors cursor-pointer"
                title="Share (Pic or PDF)"
                aria-label="Share (Pic or PDF)"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {hiddenSections.length > 0 && (
            <div className="p-2.5 sm:p-3 rounded-xl bg-amber-950/35 border border-amber-500/50 flex flex-wrap items-center justify-between gap-2 no-print">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-extrabold text-amber-300 flex items-center gap-1 shrink-0">
                  <EyeOff className="w-3.5 h-3.5" />
                  Hidden ({hiddenSections.length}):
                </span>
                {hiddenSections.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onToggleHideSection(sec)}
                    className="boss-flat-btn px-2 py-0.5 rounded-md bg-[#0C0F14] border border-amber-500/60 hover:bg-[#F5B738] hover:text-black text-amber-200 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    title={`Unhide ${sec}`}
                  >
                    <Eye className="w-3 h-3 shrink-0" />
                    <span>{sec}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onUnhideAllSections}
                className="boss-flat-btn px-2.5 py-1 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black text-[10.5px] font-black flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Unhide All</span>
              </button>
            </div>
          )}

          <div className="p-3.5 sm:p-4 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2.5">
            <div className="text-xs font-extrabold text-[#F5B738] tracking-wide uppercase">
              TOTAL BARS SUMMARY
            </div>

            {Object.keys(sectionPiecesMap).length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                {hiddenSections.length > 0
                  ? 'All sections are currently hidden. Click any section above or "Unhide All" to show them.'
                  : 'Add windows or doors first to see total stock bars.'}
              </div>
            ) : (
              <>
                {/* Mobile Single-Row Pill List */}
                <div className="md:hidden space-y-1.5">
                  {Object.entries(sectionPiecesMap).map(([section, pieces]) => {
                    const packed = packSection(pieces, barLengthsFor(section));
                    const entries = Object.entries(packed.tally).sort(
                      (a, b) => Number(b[0]) - Number(a[0])
                    );
                    return (
                      <div
                        key={section}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#0C0F14] border border-slate-800"
                      >
                        <span className="text-xs font-bold text-slate-100 truncate min-w-0">
                          {section} - {resolveSectionLabel(section)}
                        </span>
                        <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                          {entries.map(([len, info]) => (
                            <span
                              key={len}
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold whitespace-nowrap ${
                                info.isCustom
                                  ? 'bg-[#14181F] border-slate-600 text-slate-200'
                                  : 'bg-amber-500/10 border-[#F5B738]/60 text-[#F5B738]'
                              }`}
                            >
                              {len}FT x {info.count}
                              {info.isCustom ? ' (offcut)' : ''}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block w-full max-w-full border border-slate-800 rounded-xl overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead className="bg-[#1C222B] text-slate-300">
                      <tr>
                        <th className="py-2 px-3">Section Profile</th>
                        <th className="py-2 px-3">Stock Length Breakdown</th>
                        <th className="py-2 px-3 text-center">Total Bars</th>
                        <th className="py-2 px-3 text-right">Total Feet</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 font-mono">
                      {Object.entries(sectionPiecesMap).map(([section, pieces]) => {
                        const packed = packSection(pieces, barLengthsFor(section));
                        let totalBars = 0;
                        let totalFt = 0;
                        const breakdown = Object.entries(packed.tally)
                          .sort((a, b) => Number(b[0]) - Number(a[0]))
                          .map(([len, info]) => {
                            totalBars += info.count;
                            totalFt += Number(len) * info.count;
                            return `${len}FT × ${info.count}${info.isCustom ? ' (offcut)' : ''}`;
                          })
                          .join(' · ');

                        return (
                          <tr key={section} className="hover:bg-slate-900/50">
                            <td className="py-2 px-3 font-bold text-[#F5B738]">
                              {section} - {resolveSectionLabel(section)}
                            </td>
                            <td className="py-2 px-3 text-amber-200">{breakdown}</td>
                            <td className="py-2 px-3 text-center text-white font-bold">
                              {totalBars}
                            </td>
                            <td className="py-2 px-3 text-right text-emerald-400 font-bold tabular-nums">
                              {totalFt} ft
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 6: GLASS CHART SCREEN (MOBILE KPI + TABLE + GRAND TOTAL)        */}
      {/* =================================================================== */}
      {currentTab === 'GLASS' && (() => {
        const actualCutGlassSqFt = glassCuts.reduce(
          (sum, g) => sum + (g.gWpanel * g.gH * g.pieces) / 144,
          0
        );
        return (
          <div
            className="space-y-3 boss-printable-chart select-none boss-protected-content"
            onCopy={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
          >
            {/* Header, 3 Actions, Glass Fitting Type & 3-Col KPI Strip */}
            <div className="p-3.5 sm:p-4 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-3 no-print">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#F5B738] truncate">
                    Glass Cutting &amp; Billed Chart
                  </h3>
                  <p className="text-[10.5px] sm:text-xs text-slate-400 truncate">
                    Billed size rounds UP to next 6-inch step
                  </p>
                </div>

                {/* 3 Compact Icon Smart Action Buttons: Print | PDF | Share */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePrintDocument({ kind: 'CHART', chartType: 'GLASS' })}
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center cursor-pointer"
                    title="Print Glass Chart"
                    aria-label="Print Glass Chart"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setShareModalTarget({ kind: 'CHART', chartType: 'GLASS', mode: 'DOWNLOAD' })
                    }
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-[#60A5FA] hover:bg-sky-400 text-black flex items-center justify-center cursor-pointer"
                    title="Download (Pic or PDF)"
                    aria-label="Download (Pic or PDF)"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setShareModalTarget({ kind: 'CHART', chartType: 'GLASS', mode: 'SHARE' })
                    }
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center cursor-pointer"
                    title="Share (Pic or PDF)"
                    aria-label="Share (Pic or PDF)"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Glass Fitting Type Selector */}
              <div className="p-2.5 rounded-xl bg-[#0C0F14] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#F5B738]">Glass Fitting Type</span>
                  <span className="text-[11px] text-slate-400">
                    {glassFittingOption === 'FIX_RUBBER'
                      ? 'Fix Rubber: Standard'
                      : 'U(PVC): -2 Sutar'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['FIX_RUBBER', 'U_PVC'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => onSetGlassFittingOption(opt)}
                      className={`boss-flat-btn py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        glassFittingOption === opt
                          ? 'bg-[#F5B738] text-black'
                          : 'bg-[#14181F] text-slate-300 border border-slate-700'
                      }`}
                    >
                      {opt === 'FIX_RUBBER' ? 'Fix Rubber (Same)' : 'U(PVC)'}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3-Column KPI Strip */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-[#0C0F14] border border-slate-800 text-center">
                  <div className="text-[10px] text-slate-400 truncate">Total Glass Sq.ft</div>
                  <div className="text-sm sm:text-base font-mono font-black text-[#F5B738] tabular-nums mt-0.5">
                    {totalGlassSqFt.toFixed(2)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#0C0F14] border border-slate-800 text-center">
                  <div className="text-[10px] text-slate-400 truncate">Total Pieces</div>
                  <div className="text-sm sm:text-base font-mono font-black text-sky-400 tabular-nums mt-0.5">
                    {totalGlassPieces}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#0C0F14] border border-slate-800 text-center">
                  <div className="text-[10px] text-slate-400 truncate">Frames with Glass</div>
                  <div className="text-sm sm:text-base font-mono font-black text-amber-300 tabular-nums mt-0.5">
                    {glassCuts.length}
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Responsive Table */}
            <div className="w-full max-w-full border border-slate-800 rounded-xl overflow-x-auto bg-[#14181F]">
              <table className="w-full min-w-[460px] text-left text-[11px] sm:text-xs">
                <thead className="bg-[#0C0F14] text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-2.5">Window / Frame</th>
                    <th className="py-2.5 px-2">Glass Type</th>
                    <th className="py-2.5 px-2">Cut Size (W×H)</th>
                    <th className="py-2.5 px-2">Billed (Ft)</th>
                    <th className="py-2.5 px-2 text-center">Pcs</th>
                    <th className="py-2.5 px-2.5 text-right">Sq.Ft</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono">
                  {glassCuts.map((g, i) => (
                    <tr key={i} className="hover:bg-slate-900/50">
                      <td className="py-2.5 px-2.5 font-sans">
                        <div className="font-bold text-white leading-tight">{g.frameLabel}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{g.frameDim}</div>
                      </td>
                      <td className="py-2.5 px-2 text-sky-400 font-bold font-sans whitespace-nowrap">
                        {g.glassGauge === 'DG' ? `DG Glass ${g.glassColor}` : `${g.glassGauge}mm ${g.glassColor}`}
                      </td>
                      <td className="py-2.5 px-2 font-bold text-[#F5B738] tabular-nums whitespace-nowrap">
                        {formatDim(g.gWpanel, measurementUnit)} ×{' '}
                        {formatDim(g.gH, measurementUnit)}
                      </td>
                      <td className="py-2.5 px-2 text-slate-300 tabular-nums whitespace-nowrap">
                        {g.billedWFt.toFixed(1)}&apos; × {g.billedHFt.toFixed(1)}&apos;
                      </td>
                      <td className="py-2.5 px-2 text-center text-white font-bold">{g.pieces}</td>
                      <td className="py-2.5 px-2.5 text-right font-bold text-emerald-400 tabular-nums">
                        {g.sqft.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-[#0C0F14] border-t border-slate-700 font-mono text-[11px]">
                  <tr>
                    <td colSpan={2} className="py-2.5 px-2.5 font-bold text-[#F5B738]">
                      TOTAL ({glassCuts.length} Frames)
                    </td>
                    <td colSpan={2} className="py-2.5 px-2 text-sky-400 font-semibold">
                      {actualCutGlassSqFt.toFixed(2)} sq.ft cut
                    </td>
                    <td className="py-2.5 px-2 text-center font-black text-[#F5B738] whitespace-nowrap">
                      {totalGlassPieces} Pcs
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-black text-emerald-400 tabular-nums whitespace-nowrap">
                      {totalGlassSqFt.toFixed(2)} Sq.Ft
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Grand Total Gold-Bordered Summary Card */}
            <div className="p-3.5 sm:p-4 rounded-xl bg-[#0C0F14] border border-[#F5B738]/70 space-y-2.5 text-xs font-mono">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-extrabold text-[#F5B738] font-sans uppercase tracking-wide">
                  GLASS CHART GRAND TOTAL SUMMARY
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-500/60 text-emerald-300 text-[10px] font-bold shrink-0">
                  {totalGlassPieces} Total Pcs
                </span>
              </div>

              {activeQuote.glassLines.map((gl, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800/80"
                >
                  <div>
                    <div className="text-slate-100 font-sans font-bold">{gl.description}</div>
                    <div className="text-[10px] text-slate-400">Rate: Rs. {gl.rate}/Sq.Ft</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sky-400 font-bold">
                      {gl.sqft.toFixed(2)} Sq.Ft
                    </div>
                    <div className="text-[#F5B738] font-bold">
                      Rs. {Math.round(gl.total).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}

              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Total Actual Cut Glass Area:</span>
                  <span className="text-sky-400 font-bold">
                    {actualCutGlassSqFt.toFixed(2)} Sq.Ft
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-100 font-bold">
                  <span>Total Billed Glass Area:</span>
                  <span className="text-emerald-400 font-black">
                    {totalGlassSqFt.toFixed(2)} Sq.Ft
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-[#14181F] border border-[#F5B738]/60 flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#F5B738] font-sans">
                  ESTIMATED TOTAL GLASS AMOUNT:
                </span>
                <span className="text-base sm:text-lg font-black text-[#F5B738] tabular-nums">
                  Rs. {Math.round(activeQuote.glassTotal).toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* =================================================================== */}
      {/* TAB 7: QUOTATION SCREEN (WITH BACKGROUND SETTINGS & SHARE PIC/PDF)  */}
      {/* =================================================================== */}
      {currentTab === 'QUOTATION' && (
        <div className="space-y-4">
          {/* Customer, Discount, Hardware, Labour, Transport (Compact Single-Line Grid) & Single-Line Icon Toolbar */}
          <div className="p-2 sm:p-3 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2 no-print">
            <div className="grid grid-cols-3 lg:grid-cols-6 gap-1.5">
              <div className="min-w-0">
                <label className="block text-[9px] sm:text-[9.5px] font-semibold text-slate-400 mb-0.5 truncate">
                  Customer Name
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => onSetCustomerInfo(e.target.value, customerPhone)}
                  placeholder="Customer Name"
                  className="w-full h-7 px-1.5 sm:px-2 rounded-lg bg-[#0C0F14] border border-slate-700 focus:border-[#F5B738] outline-none text-[10.5px] sm:text-[11px] text-white"
                />
              </div>

              <div className="min-w-0">
                <label className="block text-[9px] sm:text-[9.5px] font-semibold text-slate-400 mb-0.5 truncate">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => onSetCustomerInfo(customerName, e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full h-7 px-1.5 sm:px-2 rounded-lg bg-[#0C0F14] border border-slate-700 focus:border-[#F5B738] outline-none text-[10.5px] sm:text-[11px] font-mono text-white"
                />
              </div>

              <div className="min-w-0">
                <label className="block text-[9px] sm:text-[9.5px] font-bold text-emerald-400 mb-0.5 truncate">
                  Discount (%)
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={draftDiscountStr}
                    onChange={(e) => handleDiscountTextChange(e.target.value)}
                    placeholder="0"
                    title="Discount (%)"
                    aria-label="Discount (%)"
                    className="w-full h-7 pl-1.5 sm:pl-2 pr-4 sm:pr-5 rounded-lg bg-[#0C0F14] border border-emerald-500/70 focus:border-emerald-400 outline-none text-[10.5px] sm:text-[11px] font-mono font-bold text-emerald-300"
                  />
                  <span className="absolute right-1.5 text-[10px] font-bold text-emerald-400 pointer-events-none">
                    %
                  </span>
                </div>
              </div>

              <div className="min-w-0">
                <label className="block text-[9px] sm:text-[9.5px] font-semibold text-slate-400 mb-0.5 truncate">
                  Hardware (Rs)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftHardwareStr}
                  onChange={(e) => handleHardwareTextChange(e.target.value)}
                  placeholder="0"
                  title="Hardware Rate / Unit (Rs)"
                  aria-label="Hardware (Rs)"
                  className="w-full h-7 px-1.5 sm:px-2 rounded-lg bg-[#0C0F14] border border-slate-700 focus:border-[#F5B738] outline-none text-[10.5px] sm:text-[11px] font-mono text-white"
                />
              </div>

              <div className="min-w-0">
                <label className="block text-[9px] sm:text-[9.5px] font-semibold text-slate-400 mb-0.5 truncate">
                  Labour (Rs)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftLabourStr}
                  onChange={(e) => handleLabourTextChange(e.target.value)}
                  placeholder="0"
                  title="Labour Charges (Rs)"
                  aria-label="Labour (Rs)"
                  className="w-full h-7 px-1.5 sm:px-2 rounded-lg bg-[#0C0F14] border border-slate-700 focus:border-[#F5B738] outline-none text-[10.5px] sm:text-[11px] font-mono text-white"
                />
              </div>

              <div className="min-w-0">
                <label className="block text-[9px] sm:text-[9.5px] font-semibold text-slate-400 mb-0.5 truncate">
                  Transport (Rs)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftTransportStr}
                  onChange={(e) => handleTransportTextChange(e.target.value)}
                  placeholder="0"
                  title="Transport Rent (Rs)"
                  aria-label="Transport (Rs)"
                  className="w-full h-7 px-1.5 sm:px-2 rounded-lg bg-[#0C0F14] border border-slate-700 focus:border-[#F5B738] outline-none text-[10.5px] sm:text-[11px] font-mono text-white"
                />
              </div>
            </div>

            {/* Single-Line Compact Icon-Only Smart Action Toolbar */}
            <div className="flex items-center justify-between gap-1.5 flex-nowrap pt-0.5">
              <div className="flex items-center gap-1.5 flex-nowrap">
                <button
                  type="button"
                  onClick={() => handlePrintDocument({ kind: 'CHART', chartType: 'QUOTATION' })}
                  className="boss-flat-btn w-8 h-8 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center cursor-pointer shrink-0"
                  title="Print Quotation"
                  aria-label="Print Quotation"
                >
                  <Printer className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setShareModalTarget({ kind: 'CHART', chartType: 'QUOTATION', mode: 'DOWNLOAD' })
                  }
                  className="boss-flat-btn w-8 h-8 rounded-lg bg-[#60A5FA] hover:bg-sky-400 text-black flex items-center justify-center cursor-pointer shrink-0"
                  title="Download (Pic or PDF)"
                  aria-label="Download (Pic or PDF)"
                >
                  <Download className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setShareModalTarget({ kind: 'CHART', chartType: 'QUOTATION', mode: 'SHARE' })
                  }
                  className="boss-flat-btn w-8 h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  title="Share (Pic or PDF)"
                  aria-label="Share (Pic or PDF)"
                >
                  <Share2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const summaryParts: string[] = [
                      `${windows.length} Win`,
                      ...(dgWindows.length > 0 ? [`${dgWindows.length} DG.Win`] : []),
                      `${doors.length} Doors`,
                      `${fixframes.length} Fix`,
                      ...(openableWindows.length > 0 ? [`${openableWindows.length} Open`] : []),
                      ...(slidingDoors.length > 0 ? [`${slidingDoors.length} Slide`] : []),
                      ...(projectExtras.length > 0 ? [`${projectExtras.length} Extra`] : []),
                    ];
                    const summary = summaryParts.join(', ');
                    const glassTypeStr =
                      ctxGlassMode === 'ON'
                        ? ctxGlassGauge === 'DG'
                          ? `DG ${ctxGlassColor}`
                          : `${ctxGlassGauge}mm ${ctxGlassColor}`
                        : 'OFF';
                    const extrasJsonStr = JSON.stringify(projectExtras);
                    onSaveQuotationHistory({
                      id: Date.now(),
                      timestamp: new Date().toLocaleString('en-GB'),
                      label: `Quotation - ${customerName || 'Valued Client'}`,
                      customerName,
                      customerPhone,
                      gauge: normalizeGauge(ctxGauge),
                      ctxGaugeMode,
                      color: normalizeOfficialColor(ctxColor),
                      frameType: ctxFrameType,
                      glassType: glassTypeStr,
                      ctxGlassMode,
                      ctxGlassGauge,
                      ctxGlassColor,
                      glassFittingOption,
                      unit: measurementUnit,
                      discount: markupPct,
                      hardwareRate,
                      quoteNumber: quoteRefNumber,
                      grandTotal: activeQuote.grandTotal,
                      alumTotal: activeQuote.alumWithMarkup,
                      hardwareTotal: activeQuote.hardwareTotal,
                      glassTotal: activeQuote.glassTotal,
                      transportRent: activeQuote.transportRent,
                      labourCost: activeQuote.labourCost,
                      totalUnits: activeQuote.totalUnits,
                      itemsSummary: summary,
                      windowsJson: JSON.stringify(windows),
                      dgWindowsJson: JSON.stringify(dgWindows),
                      doorsJson: JSON.stringify(doors),
                      fixframesJson: JSON.stringify(fixframes),
                      openableWindowsJson: JSON.stringify(openableWindows),
                      slidingDoorsJson: JSON.stringify(slidingDoors),
                      projectExtrasJson: extrasJsonStr,
                      extraPiecesJson: extrasJsonStr,
                      customRatesJson: JSON.stringify(rates),
                      glassRatesJson: JSON.stringify(glassRates),
                      customSectionsJson: JSON.stringify(customSections),
                      hiddenSectionsJson: JSON.stringify(hiddenSections),
                      letterheadConfigJson: JSON.stringify({
                        customLetterheadBgUrl: isCustomLetterhead ? letterheadBgUrl : '',
                        sheetConfig: {
                          headerStyle: layoutConfig.headerStyle,
                          showLetterheadBackground: layoutConfig.showLetterheadBackground,
                          backgroundFitStyle: layoutConfig.backgroundFitStyle,
                          keepFullLetterheadProportions:
                            layoutConfig.keepFullLetterheadProportions,
                          topHeaderOffset: layoutConfig.topHeaderOffset,
                          backgroundDarkness: layoutConfig.backgroundDarkness,
                          contentRowSpacing: layoutConfig.contentRowSpacing,
                          letterheadBrightness: layoutConfig.letterheadBrightness,
                          letterheadOpacity: layoutConfig.letterheadOpacity,
                        },
                      }),
                    });
                  }}
                  className="boss-flat-btn w-8 h-8 rounded-lg bg-[#1C222B] border border-slate-700 hover:border-[#F5B738] text-[#F5B738] flex items-center justify-center cursor-pointer shrink-0"
                  title="Save History"
                  aria-label="Save History"
                >
                  <Bookmark className="w-4 h-4" />
                </button>

                {layoutConfig.showCompareCFButton && (
                  <button
                    type="button"
                    onClick={() => setShowCompareCF(!showCompareCF)}
                    className={`boss-flat-btn w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer shrink-0 ${
                      showCompareCF
                        ? 'bg-sky-500 border-sky-400 text-black'
                        : 'bg-[#1C222B] border-sky-500/60 text-sky-400 hover:bg-sky-500 hover:text-black'
                    }`}
                    title="Compare C vs F"
                    aria-label="Compare C vs F"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowBackgroundAdjustments((prev) => !prev)}
                  className={`boss-flat-btn w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    showBackgroundAdjustments
                      ? 'bg-[#F5B738] border-[#F5B738] text-black'
                      : 'bg-[#1C222B] border-[#F5B738]/60 text-[#F5B738] hover:bg-[#F5B738] hover:text-black'
                  }`}
                  title={
                    showBackgroundAdjustments
                      ? 'Hide Background & Sheet Adjustments'
                      : 'Background & Sheet Adjustments'
                  }
                  aria-label="Background & Sheet Adjustments"
                >
                  <Sliders className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowClearQuotationModal(true)}
                  className="boss-flat-btn h-8 px-2.5 rounded-lg bg-rose-500/15 border border-rose-500/60 text-rose-300 hover:bg-rose-500 hover:text-white flex items-center justify-center gap-1 text-[10.5px] font-black transition-colors cursor-pointer shrink-0"
                  title="Clear / New Quotation"
                  aria-label="Clear / New Quotation"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Clear / New</span>
                </button>
              </div>

              <div className="text-[11px] font-mono font-black text-[#F5B738] truncate shrink-0">
                Rs {Math.round(activeQuote.grandTotal).toLocaleString()}
              </div>
            </div>

            {hiddenSections.length > 0 && (
              <div className="p-2.5 sm:p-3 rounded-xl bg-amber-950/35 border border-amber-500/50 flex flex-wrap items-center justify-between gap-2 no-print">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-extrabold text-amber-300 flex items-center gap-1 shrink-0">
                    <EyeOff className="w-3.5 h-3.5" />
                    Hidden ({hiddenSections.length}):
                  </span>
                  {hiddenSections.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onToggleHideSection(sec)}
                      className="boss-flat-btn px-2 py-0.5 rounded-md bg-[#0C0F14] border border-amber-500/60 hover:bg-[#F5B738] hover:text-black text-amber-200 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      title={`Unhide ${sec}`}
                    >
                      <Eye className="w-3 h-3 shrink-0" />
                      <span>{sec}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onUnhideAllSections}
                  className="boss-flat-btn px-2.5 py-1 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black text-[10.5px] font-black flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Unhide All</span>
                </button>
              </div>
            )}

            {/* Background & Sheet Adjustments (Collapsible via button above) */}
            {showBackgroundAdjustments && (
            <div className="p-4 sm:p-5 rounded-2xl bg-[#0C1017] border border-[#F5B738]/60 space-y-4 text-xs shadow-xl no-print">
              {/* Header Title Row */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-[#F5B738]">
                    Background & Sheet Adjustments
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Settings are automatically saved as default
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        sheetFitPreset: 'BEST_FIT',
                        showLetterheadBackground: true,
                        headerStyle: 'USE_PIC_HEADER',
                        topHeaderOffset: 16,
                        backgroundDarkness: 0,
                        letterheadOpacity: 1,
                        watermarkOpacity: 100,
                        backgroundFitStyle: 'FILL',
                        keepFullLetterheadProportions: false,
                      })
                    }
                    className={`text-xs font-bold transition-colors cursor-pointer ${
                      (layoutConfig.sheetFitPreset || 'BEST_FIT') === 'BEST_FIT'
                        ? 'text-[#F5B738] underline underline-offset-4'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Best Fit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        sheetFitPreset: 'DIGITAL',
                        showLetterheadBackground: false,
                        headerStyle: 'DIGITAL_HEADER',
                        topHeaderOffset: 0,
                        backgroundDarkness: 0,
                      })
                    }
                    className={`text-xs font-bold transition-colors cursor-pointer ${
                      layoutConfig.sheetFitPreset === 'DIGITAL'
                        ? 'text-[#3B82F6] underline underline-offset-4'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Digital
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        showLetterheadBackground: !layoutConfig.showLetterheadBackground,
                      })
                    }
                    className={`boss-flat-btn w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                      layoutConfig.showLetterheadBackground
                        ? 'bg-[#F5B738]/20 border-[#F5B738] text-[#F5B738]'
                        : 'bg-[#141A24] border-slate-700 text-slate-400 hover:text-white'
                    }`}
                    title={layoutConfig.showLetterheadBackground ? 'Hide Picture Background' : 'Show Picture Background'}
                    aria-label="Toggle Picture Background Visibility"
                  >
                    {layoutConfig.showLetterheadBackground ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBackgroundAdjustments(false)}
                    className="boss-flat-btn w-7 h-7 rounded-lg bg-[#141A24] border border-slate-700 text-slate-300 hover:text-white hover:border-[#F5B738] flex items-center justify-center cursor-pointer"
                    title="Hide Background & Sheet Adjustments"
                    aria-label="Hide Background & Sheet Adjustments"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Compact Icon Smart Action Strip: Upload Background | Save Default | Reset Logo | Reset BG */}
              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#141A24] border border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-bold text-slate-300 truncate">
                    Sheet BG &amp; Actions
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-black shrink-0 ${
                      isCustomLetterhead
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    }`}
                  >
                    {isCustomLetterhead ? 'Custom' : 'Admin Default'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <label
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center cursor-pointer shadow-sm transition-all"
                    title="Upload Background"
                    aria-label="Upload Background"
                  >
                    <Camera className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        handleImageFileUpload(
                          e,
                          onUpdateLetterheadBgUrl,
                          'Quotation Letterhead Background'
                        )
                      }
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      if (onUpdateLayoutConfig) {
                        onUpdateLayoutConfig({ ...layoutConfig });
                      }
                      showSettingsToast('Background & Sheet Adjustments saved as permanent default!');
                    }}
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center cursor-pointer shadow-sm transition-all"
                    title="Save as Default"
                    aria-label="Save as Default"
                  >
                    <Save className="w-4 h-4" />
                  </button>

                  {layoutConfig.shopLogoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayoutConfig?.({
                          ...layoutConfig,
                          shopLogoUrl: '',
                        })
                      }
                      className="boss-flat-btn w-8 h-8 rounded-lg bg-[#0C0F14] border border-slate-700 text-amber-300 hover:border-[#F5B738] flex items-center justify-center cursor-pointer"
                      title="Reset Shop Logo"
                      aria-label="Reset Shop Logo"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onRestoreDefaultBrandingAssets();
                      showSettingsToast('Restored default Letterhead Background!');
                    }}
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-[#0C0F14] border border-slate-700 text-slate-300 hover:text-white hover:border-[#F5B738] flex items-center justify-center cursor-pointer"
                    title="Reset Default Letterhead"
                    aria-label="Reset Default Letterhead"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Row: Picture Background Toggle + Fill / Crop / Fit */}
              <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                <div
                  onClick={() =>
                    onUpdateLayoutConfig?.({
                      ...layoutConfig,
                      showLetterheadBackground: !layoutConfig.showLetterheadBackground,
                    })
                  }
                  className="flex items-center gap-2.5 cursor-pointer select-none"
                >
                  <div
                    className={`w-11 h-6 rounded-full flex items-center p-0.5 transition-colors ${
                      layoutConfig.showLetterheadBackground
                        ? 'bg-[#F5B738]'
                        : 'bg-slate-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-black shadow-md transform transition-transform ${
                        layoutConfig.showLetterheadBackground ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </div>
                  <span className="text-xs font-semibold text-white">Picture Background</span>
                </div>

                <div className="flex items-center gap-1.5 bg-[#141A24] p-1 rounded-xl border border-slate-800">
                  {(['FILL', 'CROP', 'FIT'] as const).map((mode) => {
                    const isSel = (layoutConfig.backgroundFitStyle || 'FILL') === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          onUpdateLayoutConfig?.({
                            ...layoutConfig,
                            backgroundFitStyle: mode,
                            keepFullLetterheadProportions: mode === 'FIT',
                          })
                        }
                        className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer ${
                          isSel
                            ? 'bg-[#1E2633] text-white border border-slate-600 shadow-sm'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {mode === 'FILL' ? 'Fill' : mode === 'CROP' ? 'Crop' : 'Fit'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row: Header Style */}
              <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                <span className="text-xs text-slate-300 font-semibold">Header Style:</span>
                <div className="flex items-center gap-1.5 bg-[#141A24] p-1 rounded-xl border border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        headerStyle: 'USE_PIC_HEADER',
                      })
                    }
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      (layoutConfig.headerStyle || 'USE_PIC_HEADER') === 'USE_PIC_HEADER'
                        ? 'bg-[#1E2633] text-white border border-slate-600 shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Use Pic Header
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        headerStyle: 'DIGITAL_HEADER',
                      })
                    }
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      layoutConfig.headerStyle === 'DIGITAL_HEADER'
                        ? 'bg-[#1E2633] text-white border border-slate-600 shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Digital Header
                  </button>
                </div>
              </div>

              {/* 4 Golden Sliders (Exact Match to Screenshot) */}
              <div className="space-y-3 pt-2">
                {/* 1. Top Header Offset */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-slate-300 font-medium">Top Header Offset:</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayoutConfig?.({
                            ...layoutConfig,
                            topHeaderOffset: Math.max(0, (layoutConfig.topHeaderOffset ?? 0) - 5),
                          })
                        }
                        className="boss-flat-btn w-6 h-6 rounded bg-[#141A24] border border-slate-700 hover:border-[#F5B738] text-slate-200 font-bold flex items-center justify-center cursor-pointer"
                        aria-label="Decrease Top Header Offset"
                      >
                        -
                      </button>
                      <span className="text-[#F5B738] font-mono font-bold min-w-[46px] text-center">
                        {layoutConfig.topHeaderOffset ?? 0} dp
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayoutConfig?.({
                            ...layoutConfig,
                            topHeaderOffset: Math.min(160, (layoutConfig.topHeaderOffset ?? 0) + 5),
                          })
                        }
                        className="boss-flat-btn w-6 h-6 rounded bg-[#141A24] border border-slate-700 hover:border-[#F5B738] text-slate-200 font-bold flex items-center justify-center cursor-pointer"
                        aria-label="Increase Top Header Offset"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={160}
                    step={1}
                    value={layoutConfig.topHeaderOffset ?? 0}
                    onChange={(e) => {
                      const nextVal = Math.max(0, Math.min(160, Number(e.target.value) || 0));
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        topHeaderOffset: nextVal,
                      });
                    }}
                    className="w-full accent-[#F5B738] bg-slate-800 h-2.5 rounded-lg cursor-pointer touch-pan-y"
                  />
                </div>

                {/* 2. Background Darkness (Contrast) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-slate-300 font-medium">
                      Background Darkness (Contrast):
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayoutConfig?.({
                            ...layoutConfig,
                            backgroundDarkness: Math.max(
                              0,
                              (layoutConfig.backgroundDarkness ?? 0) - 5
                            ),
                          })
                        }
                        className="boss-flat-btn w-6 h-6 rounded bg-[#141A24] border border-slate-700 hover:border-[#F5B738] text-slate-200 font-bold flex items-center justify-center cursor-pointer"
                        aria-label="Decrease Background Darkness"
                      >
                        -
                      </button>
                      <span className="text-[#F5B738] font-mono font-bold min-w-[42px] text-center">
                        {layoutConfig.backgroundDarkness ?? 0}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayoutConfig?.({
                            ...layoutConfig,
                            backgroundDarkness: Math.min(
                              85,
                              (layoutConfig.backgroundDarkness ?? 0) + 5
                            ),
                          })
                        }
                        className="boss-flat-btn w-6 h-6 rounded bg-[#141A24] border border-slate-700 hover:border-[#F5B738] text-slate-200 font-bold flex items-center justify-center cursor-pointer"
                        aria-label="Increase Background Darkness"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={85}
                    step={1}
                    value={layoutConfig.backgroundDarkness ?? 0}
                    onChange={(e) => {
                      const nextVal = Math.max(0, Math.min(85, Number(e.target.value) || 0));
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        backgroundDarkness: nextVal,
                      });
                    }}
                    className="w-full accent-[#F5B738] bg-slate-800 h-2.5 rounded-lg cursor-pointer touch-pan-y"
                  />
                </div>

                {/* 3. Picture / Watermark Opacity */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">
                      Picture / Watermark Opacity:
                    </span>
                    <span className="text-[#F5B738] font-mono font-bold">
                      {layoutConfig.watermarkOpacity ?? 95}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={1}
                    value={layoutConfig.watermarkOpacity ?? 95}
                    onChange={(e) =>
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        watermarkOpacity: parseInt(e.target.value, 10) || 95,
                        letterheadOpacity: (parseInt(e.target.value, 10) || 95) / 100,
                      })
                    }
                    className="w-full accent-[#F5B738] bg-slate-800 h-2 rounded-lg cursor-pointer"
                  />
                </div>

                {/* 3.5 Letterhead Brightness */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">
                      Letterhead Brightness:
                    </span>
                    <span className="text-[#F5B738] font-mono font-bold">
                      {Math.round((layoutConfig.letterheadBrightness ?? 1.15) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={200}
                    step={5}
                    value={Math.round((layoutConfig.letterheadBrightness ?? 1.15) * 100)}
                    onChange={(e) =>
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        letterheadBrightness: (parseInt(e.target.value, 10) || 115) / 100,
                      })
                    }
                    className="w-full accent-[#F5B738] bg-slate-800 h-2 rounded-lg cursor-pointer"
                  />
                </div>

                {/* 4. Inner Frame Margin */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">Inner Frame Margin:</span>
                    <span className="text-[#F5B738] font-mono font-bold">
                      {layoutConfig.innerFrameMargin ?? 14} dp
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={48}
                    step={1}
                    value={layoutConfig.innerFrameMargin ?? 14}
                    onChange={(e) =>
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        innerFrameMargin: parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-full accent-[#F5B738] bg-slate-800 h-2 rounded-lg cursor-pointer"
                  />
                </div>

                {/* 5. Header & Details Row Spacing (Full 0-150 px range, zero 12px cap) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-slate-300 font-medium">Header & Details Gap:</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayoutConfig?.({
                            ...layoutConfig,
                            contentRowSpacing: Math.max(
                              0,
                              (layoutConfig.contentRowSpacing ?? 10) - 5
                            ),
                          })
                        }
                        className="boss-flat-btn w-6 h-6 rounded bg-[#141A24] border border-slate-700 hover:border-[#F5B738] text-slate-200 font-bold flex items-center justify-center cursor-pointer"
                        aria-label="Decrease Header & Details Gap"
                      >
                        -
                      </button>
                      <span className="text-[#F5B738] font-mono font-bold min-w-[44px] text-center">
                        {layoutConfig.contentRowSpacing ?? 10} px
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayoutConfig?.({
                            ...layoutConfig,
                            contentRowSpacing: Math.min(
                              150,
                              (layoutConfig.contentRowSpacing ?? 10) + 5
                            ),
                          })
                        }
                        className="boss-flat-btn w-6 h-6 rounded bg-[#141A24] border border-slate-700 hover:border-[#F5B738] text-slate-200 font-bold flex items-center justify-center cursor-pointer"
                        aria-label="Increase Header & Details Gap"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    step={1}
                    value={layoutConfig.contentRowSpacing ?? 10}
                    onChange={(e) => {
                      const nextGap = Math.max(0, Math.min(150, Number(e.target.value) || 0));
                      onUpdateLayoutConfig?.({
                        ...layoutConfig,
                        contentRowSpacing: nextGap,
                      });
                    }}
                    className="w-full accent-[#F5B738] bg-slate-800 h-2.5 rounded-lg cursor-pointer touch-pan-y"
                  />
                </div>
              </div>

              {/* Keep Full Letterhead Proportions */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-300 font-medium">
                  Keep Full Letterhead Proportions:
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(layoutConfig.keepFullLetterheadProportions)}
                  onClick={() => {
                    const nextKeep = !Boolean(layoutConfig.keepFullLetterheadProportions);
                    onUpdateLayoutConfig?.({
                      ...layoutConfig,
                      keepFullLetterheadProportions: nextKeep,
                      backgroundFitStyle: nextKeep ? 'FIT' : 'FILL',
                    });
                  }}
                  className={`boss-flat-btn w-11 h-6 rounded-full flex items-center p-0.5 transition-colors cursor-pointer select-none ${
                    layoutConfig.keepFullLetterheadProportions ? 'bg-[#F5B738]' : 'bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-black shadow-md transform transition-transform ${
                      layoutConfig.keepFullLetterheadProportions ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Footer space cleaned up — Save & Reset controls are compact icon buttons above */}
            </div>
            )}
          </div>

          {/* C vs F Comparison Box */}
          {showCompareCF && (
            <div className="p-4 rounded-xl bg-[#14181F] border border-sky-500/60 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#0C0F14] border border-slate-800 space-y-1">
                <div className="font-bold text-[#F5B738]">FRAME C (DC30C / DC26C)</div>
                <div className="text-slate-300 font-mono">
                  Aluminium (After Discount): Rs {Math.round(quoteC.alumWithMarkup).toLocaleString()}
                </div>
                <div className="text-slate-300 font-mono">
                  Glass + Hardware: Rs {Math.round(quoteC.glassTotal + quoteC.hardwareTotal).toLocaleString()}
                </div>
                <div className="text-sm font-bold text-white font-mono pt-1">
                  Total Frame C: Rs {Math.round(quoteC.grandTotal).toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0C0F14] border border-slate-800 space-y-1">
                <div className="font-bold text-sky-400">FRAME F (DC30F / DC26F)</div>
                <div className="text-slate-300 font-mono">
                  Aluminium (After Discount): Rs {Math.round(quoteF.alumWithMarkup).toLocaleString()}
                </div>
                <div className="text-slate-300 font-mono">
                  Glass + Hardware: Rs {Math.round(quoteF.glassTotal + quoteF.hardwareTotal).toLocaleString()}
                </div>
                <div className="text-sm font-bold text-sky-300 font-mono pt-1">
                  Total Frame F: Rs {Math.round(quoteF.grandTotal).toLocaleString()}
                </div>
              </div>
            </div>
          )}

          {/* Mobile & Desktop Quotation Sheet Zoom Toolbar (Pinch or +/- to zoom) */}
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#14181F] border border-[#2B3441] text-[11px] no-print">
            <span className="text-slate-300 font-semibold truncate">
              Quotation Preview Zoom ({Math.round(quoteZoom * 100)}%)
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setQuoteZoom((z) => Math.max(0.7, Number((z - 0.25).toFixed(2))))}
                className="boss-flat-btn w-7 h-7 rounded-lg bg-[#0C0F14] border border-slate-700 hover:border-[#F5B738] text-slate-200 flex items-center justify-center cursor-pointer"
                title="Zoom Out Quotation"
                aria-label="Zoom Out Quotation"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setQuoteZoom(1)}
                className="boss-flat-btn px-2 h-7 rounded-lg bg-[#0C0F14] border border-slate-700 hover:border-[#F5B738] text-[#F5B738] font-mono font-bold text-[10px] cursor-pointer"
                title="Reset Zoom to Fit Screen"
              >
                Fit
              </button>
              <button
                type="button"
                onClick={() => setQuoteZoom((z) => Math.min(2.8, Number((z + 0.25).toFixed(2))))}
                className="boss-flat-btn w-7 h-7 rounded-lg bg-[#0C0F14] border border-slate-700 hover:border-[#F5B738] text-slate-200 flex items-center justify-center cursor-pointer"
                title="Zoom In Quotation"
                aria-label="Zoom In Quotation"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Official Printable Quotation Sheet - STRICTLY LOCKED ALWAYS TO AUTHENTIC A4 PORTRAIT (210mm x 297mm / 794x1123 scaled cleanly with mobile pinch & pan zoom) */}
          <div
            ref={a4WrapperRef}
            onTouchStart={(e) => {
              if (e.touches.length === 2) {
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                pinchStateRef.current = {
                  startDist: Math.hypot(dx, dy) || 1,
                  startZoom: quoteZoom,
                };
              }
            }}
            onTouchMove={(e) => {
              if (e.touches.length === 2 && pinchStateRef.current) {
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                const dist = Math.hypot(dx, dy);
                if (dist > 0) {
                  const next = pinchStateRef.current.startZoom * (dist / pinchStateRef.current.startDist);
                  setQuoteZoom(Math.min(2.8, Math.max(0.7, Number(next.toFixed(2)))));
                }
              }
            }}
            onTouchEnd={(e) => {
              if (e.touches.length < 2) {
                pinchStateRef.current = null;
              }
            }}
            onTouchCancel={() => {
              pinchStateRef.current = null;
            }}
            style={{
              touchAction: quoteZoom > 1 ? 'pan-x pan-y' : 'pan-y',
            }}
            className="w-full max-w-full py-2 sm:py-3 overflow-auto"
          >
            {(() => {
              const hasDomBgPic = Boolean(layoutConfig.showLetterheadBackground && safeLetterheadBgUrl);
              const isDigitalDomHeader =
                (layoutConfig.headerStyle || 'USE_PIC_HEADER') === 'DIGITAL_HEADER';
              const offsetH = Math.max(0, Math.min(160, layoutConfig.topHeaderOffset ?? 0));
              const rowGapPx = Math.max(0, Math.min(150, layoutConfig.contentRowSpacing ?? 10));

              const { summaryLines, pagesPlan } = buildQuotationLayoutPlan(hasDomBgPic);
              const totalDomPages = pagesPlan.length;
              const isLightDomPaper = letterheadImageIsLight;
              const domObjectFit: 'contain' | 'cover' | 'fill' =
                layoutConfig.keepFullLetterheadProportions === true ||
                layoutConfig.backgroundFitStyle === 'FIT'
                  ? 'contain'
                  : layoutConfig.backgroundFitStyle === 'CROP'
                  ? 'cover'
                  : 'fill';

              return (
                <div className="flex flex-col items-center gap-4 mx-auto">
                  {pagesPlan.map((blocks, pageIdx) => {
                    const isLastDomPage = pageIdx === totalDomPages - 1;
                    // Group contiguous ITEM_ROW and ALUM_ROW blocks into crisp aligned tables matching Canvas/Print 100%
                    const itemRowsOnPage = blocks
                      .filter((b): b is { kind: 'ITEM_ROW'; item: { col1: string; col2: string; col3: string } } => b.kind === 'ITEM_ROW')
                      .map((b) => b.item);
                    const hasItemsHeader = blocks.some((b) => b.kind === 'ITEMS_HEADER');
                    const alumRowsOnPage = blocks
                      .filter((b): b is { kind: 'ALUM_ROW'; row: AluminiumCostRow } => b.kind === 'ALUM_ROW')
                      .map((b) => b.row);
                    const hasAlumHeader = blocks.some((b) => b.kind === 'ALUM_HEADER');
                    const hasTotalsOnPage = blocks.some((b) => b.kind === 'TOTALS_CARD');

                    return (
                    <div
                      key={pageIdx}
                      data-boss-quote-page={pageIdx + 1}
                      className="boss-a4-scale-outer relative mx-auto shrink-0 overflow-hidden rounded-2xl shadow-2xl"
                      style={{
                        width: `${Math.round(794 * effectiveA4Scale)}px`,
                        height: `${Math.round(1123 * effectiveA4Scale)}px`,
                      }}
                    >
                      <div
                        id={pageIdx === 0 ? 'boss-official-a4-quotation-sheet' : undefined}
                        className={`boss-quote-sheet relative overflow-hidden rounded-2xl border-2 flex flex-col justify-between ${
                          isLightDomPaper
                            ? 'border-[#B45309]/80 text-[#0f172a]'
                            : 'border-[#F5B738] text-white'
                        }`}
                        style={{
                          width: '794px',
                          height: '1123px',
                          transform: `scale(${effectiveA4Scale})`,
                          transformOrigin: 'top left',
                          aspectRatio: '210 / 297',
                          padding: 0,
                          backgroundColor: hasDomBgPic
                            ? isLightDomPaper
                              ? '#FFFFFF'
                              : 'transparent'
                            : '#0B132B',
                        }}
                      >
                        {/* Full-Bleed Luxury Letterhead Frame with Brightness, Opacity, Fit Style & Proportions Toggle */}
                        {hasDomBgPic && (
                          <div
                            className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"
                            style={{
                              filter: `brightness(${layoutConfig.letterheadBrightness ?? 1.05})`,
                              opacity: Math.max(0, Math.min(1, layoutConfig.letterheadOpacity ?? 1)),
                            }}
                          >
                            <img
                              src={safeLetterheadBgUrl}
                              onError={() => {
                                if (
                                  !letterheadImgFailed &&
                                  letterheadBgUrl !== bossLetterheadCleanImg
                                ) {
                                  setLetterheadImgFailed(true);
                                } else {
                                  setBundledLetterheadImgFailed(true);
                                }
                              }}
                              alt="Official Letterhead Frame"
                              className="w-full h-full pointer-events-none"
                              style={{
                                objectFit: domObjectFit,
                                objectPosition: 'center center',
                              }}
                            />
                          </div>
                        )}

                        {/* Universal Background Darkness / Contrast Overlay (Works in BOTH Digital Header & Picture Background modes) */}
                        {(layoutConfig.backgroundDarkness ?? 0) > 0 && (
                          <div
                            className="pointer-events-none select-none absolute inset-0 z-[2] transition-opacity duration-150"
                            style={{
                              backgroundColor: '#020306',
                              opacity: Math.max(
                                0,
                                Math.min(0.85, (layoutConfig.backgroundDarkness ?? 0) / 100)
                              ),
                            }}
                          />
                        )}

                        <div
                          className="boss-quote-content relative z-10 flex-1 flex flex-col justify-between h-full min-h-0 bg-transparent"
                          style={{
                            paddingTop: `${14 + offsetH}px`,
                            paddingLeft: `${layoutConfig.innerFrameMargin ?? 16}px`,
                            paddingRight: `${layoutConfig.innerFrameMargin ?? 16}px`,
                            paddingBottom: '12px',
                            background: 'transparent',
                            backgroundColor: 'transparent',
                          }}
                        >
                          {/* Top Content Group */}
                          <div
                            className="w-full flex flex-col bg-transparent"
                            style={{ background: 'transparent', backgroundColor: 'transparent' }}
                          >
                            {/* Clean Fixed-Height Non-Overlapping Top Letterhead Banner (Rendered when DIGITAL_HEADER or no picture background) */}
                            {(isDigitalDomHeader || !hasDomBgPic) && (
                              <div
                                style={
                                  hasDomBgPic
                                    ? { background: 'transparent', backgroundColor: 'transparent' }
                                    : undefined
                                }
                                className={`boss-quote-surface rounded-xl px-3.5 py-2 border-b-2 grid grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)] items-center gap-3 min-h-[88px] ${
                                  hasDomBgPic
                                    ? isLightDomPaper
                                      ? 'bg-transparent border-[#B45309]/60 text-[#0f172a]'
                                      : 'bg-transparent border-[#F5B738]/70 text-white'
                                    : 'bg-[#0B101A]/95 border-[#F5B738]/75 text-white'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-14 h-14 rounded-full aspect-square bg-[#0C0F14] border-2 border-[#F5B738] p-0.5 flex items-center justify-center shadow-md shrink-0 overflow-hidden">
                                    <img
                                      src={activeShopLogoUrl}
                                      onError={() => setShopLogoImgFailed(true)}
                                      alt="Shop / Company Logo"
                                      className="w-full h-full object-cover rounded-full aspect-square"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <h2
                                      className={`text-lg font-black tracking-wide truncate ${
                                        isLightDomPaper ? 'text-[#92400E]' : 'text-[#F5B738]'
                                      }`}
                                    >
                                      {companyName || 'BOSS ALUMINIUM & GLASS'}
                                    </h2>
                                    <p
                                      className={`text-[11px] font-semibold truncate ${
                                        isLightDomPaper ? 'text-[#78350F]' : 'text-amber-100'
                                      }`}
                                    >
                                      {companyTagline}
                                    </p>
                                    <p
                                      className={`text-[10.5px] line-clamp-2 leading-snug ${
                                        isLightDomPaper ? 'text-slate-700' : 'text-slate-200'
                                      }`}
                                    >
                                      Phone: {companyPhone} · Factory: {companyAddress}
                                      {companyNtn?.trim() ? ` · NTN: ${companyNtn.trim()}` : ''}
                                    </p>
                                  </div>
                                </div>

                                <div className="text-right font-mono text-[11px] space-y-1 min-w-0">
                                  <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                    <span
                                      className={`font-black text-sm ${
                                        isLightDomPaper ? 'text-[#92400E]' : 'text-[#F5B738]'
                                      }`}
                                    >
                                      OFFICIAL QUOTATION
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded border font-bold text-[10px] ${
                                        isLightDomPaper
                                          ? 'bg-amber-100/80 border-[#B45309]/50 text-[#92400E]'
                                          : 'bg-slate-800/80 border-[#F5B738]/50 text-[#FDE68A]'
                                      }`}
                                    >
                                      Page {pageIdx + 1} of {totalDomPages}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                    {rateListEffectiveDate && (
                                      <span
                                        className={`px-2 py-0.5 rounded border font-bold text-[10px] ${
                                          isLightDomPaper
                                            ? 'bg-emerald-100/80 border-emerald-600/40 text-emerald-800'
                                            : 'bg-emerald-950/90 border-emerald-500/50 text-emerald-300'
                                        }`}
                                      >
                                        Rates W.E.F: {rateListEffectiveDate}
                                      </span>
                                    )}
                                    <span
                                      className={`px-2 py-0.5 rounded border font-semibold text-[10px] ${
                                        isLightDomPaper
                                          ? 'bg-white/70 border-slate-400/60 text-slate-800'
                                          : 'bg-[#0C1017]/80 border-amber-500/40 text-slate-200'
                                      }`}
                                    >
                                      Date: {new Date().toLocaleDateString('en-GB')}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded border font-black text-[10px] ${
                                        isLightDomPaper
                                          ? 'bg-amber-100/90 border-[#B45309]/40 text-[#92400E]'
                                          : 'bg-amber-500/20 border-amber-500/40 text-[#F5B738]'
                                      }`}
                                    >
                                      {quoteRefNumber}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Customer & Spec Details Bar — 100% transparent so letterhead shows clearly */}
                            <div
                              style={{
                                marginTop: `${rowGapPx}px`,
                                marginBottom: '7px',
                                background: 'transparent',
                                backgroundColor: 'transparent',
                              }}
                              className={`boss-quote-surface px-3 py-1 rounded-lg border flex items-center justify-between gap-2 text-[10.5px] bg-transparent ${
                                isLightDomPaper
                                  ? 'border-[#B45309]/40 text-[#0f172a]'
                                  : 'border-[#D4AF37]/35 text-white'
                              }`}
                            >
                              <div className="truncate bg-transparent" style={{ background: 'transparent', backgroundColor: 'transparent' }}>
                                <span className={isLightDomPaper ? 'text-slate-700' : 'text-slate-300'}>
                                  Customer:
                                </span>{' '}
                                <strong className={isLightDomPaper ? 'text-[#0f172a]' : 'text-white'}>
                                  {customerName || 'Valued Client'}
                                </strong>{' '}
                                {customerPhone && `(${customerPhone})`}
                              </div>
                              <div
                                style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                className={`boss-quote-accent font-mono font-semibold shrink-0 bg-transparent ${
                                  isLightDomPaper ? 'text-[#92400E]' : 'text-amber-300'
                                }`}
                              >
                                Color: {normalizeOfficialColor(ctxColor)} · Gauge:{' '}
                                {formatGaugeLabel(ctxGauge)} · Frame: {ctxFrameType}
                              </div>
                            </div>

                            {/* Section 1: Project Items & Measurements (matches Print/PNG/Share 100%, 0% fill) */}
                            {(hasItemsHeader || itemRowsOnPage.length > 0) && (
                              <div
                                style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                className={`boss-quote-surface w-full border rounded-lg overflow-hidden bg-transparent mb-[6px] ${
                                  isLightDomPaper
                                    ? 'border-[#111827]/25'
                                    : 'border-[#D4AF37]/30'
                                }`}
                              >
                                <table
                                  style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                  className="boss-quote-table w-full table-fixed border-collapse text-left text-[9.5px] bg-transparent"
                                >
                                  <colgroup>
                                    <col style={{ width: '35%' }} />
                                    <col style={{ width: '50%' }} />
                                    <col style={{ width: '15%' }} />
                                  </colgroup>
                                  {hasItemsHeader && (
                                    <thead
                                      style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                      className={`bg-transparent ${
                                        isLightDomPaper ? 'text-[#92400E]' : 'text-[#F5B738]'
                                      }`}
                                    >
                                      <tr
                                        className="h-[23px] bg-transparent"
                                        style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                      >
                                        <th
                                          colSpan={2}
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2.5 font-bold border-b bg-transparent ${
                                            isLightDomPaper ? 'border-[#111827]/20' : 'border-[#D4AF37]/25'
                                          }`}
                                        >
                                          PROJECT ITEMS &amp; MEASUREMENTS ({activeQuote.totalUnits} Units)
                                        </th>
                                        <th
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2.5 text-right font-mono font-bold border-b bg-transparent ${
                                            isLightDomPaper ? 'border-[#111827]/20' : 'border-[#D4AF37]/25'
                                          }`}
                                        >
                                          SPECIFICATIONS &amp; QTY
                                        </th>
                                      </tr>
                                    </thead>
                                  )}
                                  <tbody
                                    className="bg-transparent"
                                    style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                  >
                                    {itemRowsOnPage.map((it, idx) => (
                                      <tr
                                        key={idx}
                                        style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                        className={`h-[22px] bg-transparent border-b last:border-b-0 ${
                                          isLightDomPaper ? 'border-[#111827]/18' : 'border-[#D4AF37]/22'
                                        }`}
                                      >
                                        <td
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2.5 font-semibold truncate bg-transparent ${
                                            isLightDomPaper ? 'text-[#0f172a]' : 'text-slate-100'
                                          }`}
                                        >
                                          {it.col1}
                                        </td>
                                        <td
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2 font-mono truncate bg-transparent ${
                                            isLightDomPaper ? 'text-[#92400E]' : 'text-[#FDE68A]'
                                          }`}
                                        >
                                          {it.col2}
                                        </td>
                                        <td
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2.5 text-right font-mono font-bold bg-transparent ${
                                            isLightDomPaper ? 'text-[#047857]' : 'text-[#34D399]'
                                          }`}
                                        >
                                          {it.col3}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* Section 2: 100% Transparent Fixed-Width Aligned Aluminium Cost Breakdown Table */}
                            {(hasAlumHeader || alumRowsOnPage.length > 0) && (
                              <div
                                style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                className={`boss-quote-surface w-full border rounded-lg overflow-hidden bg-transparent mb-[6px] ${
                                  isLightDomPaper
                                    ? 'border-[#111827]/25'
                                    : 'border-[#D4AF37]/30'
                                }`}
                              >
                                <table
                                  style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                  className="boss-quote-table w-full table-fixed border-collapse text-left text-[10px] bg-transparent"
                                >
                                  <colgroup>
                                    <col style={{ width: '44%' }} />
                                    <col style={{ width: '10%' }} />
                                    <col style={{ width: '12%' }} />
                                    <col style={{ width: '16%' }} />
                                    <col style={{ width: '18%' }} />
                                  </colgroup>
                                  {hasAlumHeader && (
                                    <thead
                                      style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                      className={`bg-transparent ${
                                        isLightDomPaper ? 'text-[#92400E]' : 'text-amber-300'
                                      }`}
                                    >
                                      <tr
                                        className="h-[26px] bg-transparent"
                                        style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                      >
                                        <th
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2.5 border-b border-r bg-transparent ${
                                            isLightDomPaper ? 'border-[#111827]/20' : 'border-[#D4AF37]/25'
                                          }`}
                                        >
                                          Section / Item
                                        </th>
                                        <th
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2 text-center border-b border-r bg-transparent ${
                                            isLightDomPaper ? 'border-[#111827]/20' : 'border-[#D4AF37]/25'
                                          }`}
                                        >
                                          Bars
                                        </th>
                                        <th
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2 text-center border-b border-r bg-transparent ${
                                            isLightDomPaper ? 'border-[#111827]/20' : 'border-[#D4AF37]/25'
                                          }`}
                                        >
                                          Feet
                                        </th>
                                        <th
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2.5 text-right border-b border-r bg-transparent ${
                                            isLightDomPaper ? 'border-[#111827]/20' : 'border-[#D4AF37]/25'
                                          }`}
                                        >
                                          Rate/ft
                                        </th>
                                        <th
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2.5 text-right border-b bg-transparent ${
                                            isLightDomPaper ? 'border-[#111827]/20' : 'border-[#D4AF37]/25'
                                          }`}
                                        >
                                          Amount
                                        </th>
                                      </tr>
                                    </thead>
                                  )}
                                  <tbody
                                    className="font-mono bg-transparent"
                                    style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                  >
                                    {alumRowsOnPage.map((row, idx) => (
                                      <tr
                                        key={idx}
                                        style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                        className={`h-[24.5px] bg-transparent border-b last:border-b-0 ${
                                          isLightDomPaper
                                            ? 'border-[#111827]/20'
                                            : 'border-[#D4AF37]/25'
                                        }`}
                                      >
                                        <td
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2.5 font-sans font-semibold truncate border-r bg-transparent ${
                                            isLightDomPaper
                                              ? 'text-[#0f172a] border-[#111827]/20'
                                              : 'text-white border-[#D4AF37]/25'
                                          }`}
                                        >
                                          {resolveSectionLabel(row.section)}{' '}
                                          <span
                                            className={`font-mono font-normal ${
                                              isLightDomPaper ? 'text-slate-700' : 'text-slate-300'
                                            }`}
                                          >
                                            ({formatGaugeLabel(row.gauge)})
                                          </span>
                                        </td>
                                        <td
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2 text-center border-r bg-transparent ${
                                            isLightDomPaper
                                              ? 'text-[#0f172a] border-[#111827]/20'
                                              : 'text-slate-200 border-[#D4AF37]/25'
                                          }`}
                                        >
                                          {row.bars}
                                        </td>
                                        <td
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2 text-center border-r bg-transparent ${
                                            isLightDomPaper
                                              ? 'text-[#0f172a] border-[#111827]/20'
                                              : 'text-slate-200 border-[#D4AF37]/25'
                                          }`}
                                        >
                                          {row.totalFt}
                                        </td>
                                        <td
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`px-2.5 text-right tabular-nums border-r bg-transparent ${
                                            isLightDomPaper
                                              ? 'text-[#0f172a] border-[#111827]/20'
                                              : 'text-slate-200 border-[#D4AF37]/25'
                                          }`}
                                        >
                                          Rs {Math.round(row.ratePerFt).toLocaleString()}
                                        </td>
                                        <td
                                          style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                          className={`boss-quote-accent px-2.5 text-right font-bold tabular-nums bg-transparent ${
                                            isLightDomPaper ? 'text-[#92400E]' : 'text-[#F5B738]'
                                          }`}
                                        >
                                          Rs {Math.round(row.cost).toLocaleString()}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* Section 3: Summary Totals Card on the Final Page (0% background fill) */}
                            {hasTotalsOnPage && (
                              <div
                                style={{ background: 'transparent', backgroundColor: 'transparent' }}
                                className={`boss-quote-surface mt-1 px-3 py-2 rounded-xl border space-y-0.5 text-[10.5px] font-mono bg-transparent ${
                                  isLightDomPaper
                                    ? 'border-[#B45309]/45 text-[#0f172a]'
                                    : 'border-[#D4AF37]/35 text-white'
                                }`}
                              >
                                {summaryLines.map((sl, sIdx) =>
                                  sl.tone === 'grand' ? (
                                    <div
                                      key={sIdx}
                                      className={`boss-quote-accent border-t pt-1 mt-0.5 flex items-center justify-between text-sm font-black ${
                                        isLightDomPaper
                                          ? 'border-[#B45309]/60 text-[#92400E]'
                                          : 'border-[#F5B738]/60 text-[#F5B738]'
                                      }`}
                                    >
                                      <span>{sl.label}</span>
                                      <span className="tabular-nums">{sl.value}</span>
                                    </div>
                                  ) : (
                                    <div key={sIdx} className="flex justify-between leading-[18px]">
                                      <span
                                        className={
                                          sl.tone === 'green'
                                            ? isLightDomPaper
                                              ? 'text-emerald-700'
                                              : 'text-emerald-400'
                                            : sl.tone === 'amber'
                                            ? isLightDomPaper
                                              ? 'text-[#92400E] font-semibold'
                                              : 'text-amber-300 font-semibold'
                                            : isLightDomPaper
                                            ? 'text-slate-700'
                                            : 'text-slate-300'
                                        }
                                      >
                                        {sl.label}
                                      </span>
                                      <span
                                        className={`font-bold tabular-nums ${
                                          sl.tone === 'green'
                                            ? isLightDomPaper
                                              ? 'text-emerald-700'
                                              : 'text-emerald-400'
                                            : sl.tone === 'amber'
                                            ? isLightDomPaper
                                              ? 'text-[#92400E]'
                                              : 'text-[#F5B738]'
                                            : isLightDomPaper
                                            ? 'text-[#0f172a]'
                                            : 'text-white'
                                        }`}
                                      >
                                        {sl.value}
                                      </span>
                                    </div>
                                  )
                                )}
                              </div>
                            )}
                          </div>

                          {/* Page Footer pinned to bottom — includes 2 full blank lines spacing right above Terms & Conditions */}
                          <div
                            style={{ background: 'transparent', backgroundColor: 'transparent' }}
                            className={`boss-quote-surface mt-auto ${
                              isLastDomPage ? 'pt-[34px]' : 'pt-2'
                            } bg-transparent`}
                          >
                            <div
                              style={{ background: 'transparent', backgroundColor: 'transparent' }}
                              className={`boss-quote-surface pt-2 border-t flex items-end justify-between gap-4 text-[10px] px-1 py-0.5 rounded bg-transparent ${
                                isLightDomPaper
                                  ? 'border-[#B45309]/45 text-slate-800'
                                  : 'border-[#F5B738]/35 text-slate-300'
                              }`}
                            >
                              {isLastDomPage ? (
                                <>
                                  <div className="max-w-lg">
                                    <strong
                                      className={`boss-quote-accent ${
                                        isLightDomPaper ? 'text-[#92400E]' : 'text-[#F5B738]'
                                      }`}
                                    >
                                      Terms &amp; Conditions:
                                    </strong>{' '}
                                    {layoutConfig.quotationFooterTerms}
                                  </div>
                                  <div
                                    className={`boss-quote-accent text-right font-semibold border-t pt-1 shrink-0 ${
                                      isLightDomPaper
                                        ? 'text-[#92400E] border-[#B45309]/50'
                                        : 'text-amber-200 border-amber-400/50'
                                    }`}
                                  >
                                    {layoutConfig.quotationSignatureLabel}
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className={isLightDomPaper ? 'text-slate-700' : 'text-slate-300'}>
                                    Continued on Page {pageIdx + 2} of {totalDomPages}...
                                  </div>
                                  <div
                                    className={`boss-quote-accent font-mono font-bold ${
                                      isLightDomPaper ? 'text-[#92400E]' : 'text-[#F5B738]'
                                    }`}
                                  >
                                    Page {pageIdx + 1} of {totalDomPages}
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 8: HISTORY SCREEN                                               */}
      {/* =================================================================== */}
      {currentTab === 'HISTORY' && (
        <div className="space-y-3">
          <div className="space-y-2">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#F5B738]">
                Saved Quotations History
              </h3>
              <p className="text-xs text-slate-400">
                {savedQuotations.length} saved quotation{savedQuotations.length === 1 ? '' : 's'}
              </p>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#F5B738] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search by name, customer, phone..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#0C0F14] border border-slate-800 text-xs text-white focus:border-[#F5B738] outline-none"
              />
            </div>
          </div>

          {savedQuotations.length === 0 ? (
            <div className="p-10 sm:p-12 rounded-xl bg-[#14181F] border border-[#2B3441] text-center text-xs text-slate-400">
              No saved quotations in history yet. Click &quot;Save History&quot; on the Quotation tab.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {savedQuotations
                .filter(
                  (q) =>
                    !historySearch.trim() ||
                    q.label.toLowerCase().includes(historySearch.toLowerCase()) ||
                    q.customerName.toLowerCase().includes(historySearch.toLowerCase()) ||
                    (q.customerPhone || '').toLowerCase().includes(historySearch.toLowerCase())
                )
                .map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-extrabold text-[#F5B738] text-sm truncate">
                          {item.customerName || item.label}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {item.timestamp}
                        </div>
                      </div>
                      <div className="text-base font-mono font-black text-[#F5B738] shrink-0 tabular-nums">
                        Rs {Math.round(item.grandTotal).toLocaleString()}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-[10px] font-semibold text-sky-300">
                        {normalizeOfficialColor(item.color)} · {formatGaugeLabel(item.gauge)} · Frame {item.frameType}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-[10px] font-semibold text-slate-300">
                        {item.itemsSummary}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (item.quoteNumber) setQuoteRefNumber(item.quoteNumber);
                          onRestoreQuotation(item);
                        }}
                        className="boss-flat-btn w-8 h-8 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center cursor-pointer"
                        title="Open / Load Quotation"
                        aria-label="Open / Load Quotation"
                      >
                        <FolderOpen className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareModalTarget({ kind: 'HISTORY', item, mode: 'DOWNLOAD' })}
                        className="boss-flat-btn w-8 h-8 rounded-lg bg-[#60A5FA] hover:bg-sky-400 text-black flex items-center justify-center cursor-pointer"
                        title="Download (Pic or PDF)"
                        aria-label="Download (Pic or PDF)"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareModalTarget({ kind: 'HISTORY', item, mode: 'SHARE' })}
                        className="boss-flat-btn w-8 h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center cursor-pointer"
                        title="Share (Pic or PDF)"
                        aria-label="Share (Pic or PDF)"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintDocument({ kind: 'HISTORY', item })}
                        className="boss-flat-btn w-8 h-8 rounded-lg bg-[#0C0F14] border border-slate-700 hover:border-[#F5B738] text-slate-200 flex items-center justify-center cursor-pointer"
                        title="Print Page (A4)"
                        aria-label="Print Page (A4)"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteQuotationHistory(item.id)}
                        className="boss-flat-btn w-8 h-8 rounded-lg bg-[#0C0F14] border border-rose-500/60 text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer"
                        title="Delete saved quotation"
                        aria-label="Delete saved quotation"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 9: CLIENT APP LAYOUT SETTINGS & RATES SCREEN                    */}
      {/* (Client-only: Global Unit, Rates, Logo & BG, Hardware, Plans)       */}
      {/* =================================================================== */}
      {currentTab === 'RATES' && (
        <div className="space-y-3">
          {settingsNotice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-950 border border-emerald-500 text-emerald-200 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{settingsNotice}</span>
            </div>
          )}

          {/* Global Measurement Unit Card */}
          <div className="p-3 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#F5B738]">
              <Ruler className="w-4 h-4 shrink-0" />
              <span>Global Measurement Unit</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'INCH_SUTAR', label: 'Inch & Sutar' },
                  { id: 'CM', label: 'Centimeter' },
                  { id: 'MM', label: 'Millimeter' },
                ] as const
              ).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onSetMeasurementUnit(u.id)}
                  className={`boss-flat-btn py-2 px-2 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                    measurementUnit === u.id
                      ? 'bg-[#F5B738] text-black'
                      : 'bg-[#0C0F14] border border-slate-700 text-slate-200 hover:border-[#F5B738]'
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>

          {/* Horizontal Compact Sub-Tabs Pill Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setRatesSubTab('RATES')}
              className={`boss-flat-btn shrink-0 px-2.5 py-1.5 rounded-lg border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer ${
                ratesSubTab === 'RATES'
                  ? 'bg-[#F5B738] border-[#F5B738] text-black'
                  : 'bg-[#14181F] border-[#2B3441] text-slate-200 hover:border-[#F5B738]'
              }`}
            >
              <Calculator className="w-3 h-3 shrink-0" />
              <span>Rates</span>
            </button>

            <button
              type="button"
              onClick={() => setRatesSubTab('HARDWARE')}
              className={`boss-flat-btn shrink-0 px-2.5 py-1.5 rounded-lg border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer ${
                ratesSubTab === 'HARDWARE'
                  ? 'bg-[#F5B738] border-[#F5B738] text-black'
                  : 'bg-[#14181F] border-[#2B3441] text-slate-200 hover:border-[#F5B738]'
              }`}
            >
              <Wrench className="w-3 h-3 shrink-0" />
              <span>Hardware</span>
            </button>

            <button
              type="button"
              onClick={() => openProfileHub('PACKAGE')}
              className="boss-flat-btn relative shrink-0 px-2.5 py-1.5 rounded-lg border border-[#F5B738]/60 bg-amber-500/15 text-[#F5B738] hover:bg-[#F5B738] hover:text-black text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
            >
              <Award className="w-3 h-3 shrink-0" />
              <span>Profile &amp; Plans</span>
              {unreadAdminSupportCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[9px] font-black">
                  {unreadAdminSupportCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenThemeStudio}
              className="boss-flat-btn shrink-0 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#0C0F14] text-amber-300 hover:border-[#F5B738] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Palette className="w-3 h-3 shrink-0" />
              <span>Theme</span>
            </button>
          </div>

          {/* =============================================================== */}
          {/* SUB-TAB 1: ALUMINIUM & GLASS RATES (3-COL GRID & TABLE)         */}
          {/* =============================================================== */}
          {ratesSubTab === 'RATES' && (
            <div
              className="p-2.5 sm:p-3.5 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-2.5 text-xs select-none boss-protected-content"
              onCopy={(e) => e.preventDefault()}
              onContextMenu={(e) => e.preventDefault()}
            >
              {/* Header & View Switcher */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#F5B738]">
                    Rates Setup ({formatGaugeLabel(rateGaugeTab)} - {normalizeOfficialColor(rateColorTab)})
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[10px]">
                    {rateListEffectiveDate && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-[#F5B738]/40 text-[#F5B738] font-mono font-bold">
                        📅 Effective: {rateListEffectiveDate}
                      </span>
                    )}
                    {rateListSavedAt && (
                      <span className="text-emerald-400 font-mono font-bold">
                        ✓ Saved on Device ({new Date(rateListSavedAt).toLocaleDateString('en-GB')})
                      </span>
                    )}
                    {rateSource === 'USER_LOCAL' ? (
                      <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/50 text-amber-300 font-bold">
                        <span>Local Scan (Sent to Admin)</span>
                        {onSyncOfficialAdminRates && (
                          <button
                            type="button"
                            onClick={onSyncOfficialAdminRates}
                            className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-200 hover:bg-sky-500 hover:text-black cursor-pointer"
                            title="Replace local rates with latest Official Admin Rates"
                          >
                            Sync Admin
                          </button>
                        )}
                      </span>
                    ) : rateSource === 'ADMIN_CLOUD' ? (
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 text-sky-300 font-bold">
                        ☁️ Official Admin Rates
                      </span>
                    ) : null}
                    {cloudAccessInfo?.lastSyncedAt && (
                      <span className="text-sky-400 font-mono">
                        ☁️ Cloud ({cloudAccessInfo.status})
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center rounded-lg bg-[#0C0F14] border border-slate-800 p-0.5 gap-0.5">
                  <button
                    type="button"
                    onClick={() => setRateViewMode('GRID')}
                    className={`boss-flat-btn w-7 h-7 rounded flex items-center justify-center cursor-pointer ${
                      rateViewMode === 'GRID'
                        ? 'bg-[#F5B738] text-black'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    title="3-Col Grid View"
                    aria-label="3-Col Grid View"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRateViewMode('TABLE')}
                    className={`boss-flat-btn w-7 h-7 rounded flex items-center justify-center cursor-pointer ${
                      rateViewMode === 'TABLE'
                        ? 'bg-[#F5B738] text-black'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    title="3-Col Table View"
                    aria-label="3-Col Table View"
                  >
                    <Table2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Mandatory ITTEHAD ALUMINIUM Notice Banner above Scanner Card */}
              <div className="px-3 py-2 rounded-xl bg-amber-950/50 border border-[#F5B738]/60 text-[11px] font-bold text-amber-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#F5B738] shrink-0" />
                <span>{ITTEHAD_SCANNER_NOTICE}</span>
              </div>

              {/* Compact Smart Action Toolbar (Scan Photo/PDF | Sync Cloud | Import JSON | Save Device | Utilities) */}
              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <label
                    className="boss-flat-btn px-2.5 h-8 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                    title={rateScanLoading ? 'Scanning Rate Sheet...' : 'Scan ITTEHAD Rate Sheet (Photo / Screenshot / JPG / PDF)'}
                    aria-label="AI Scan Rate Sheet"
                  >
                    <Camera className={`w-4 h-4 ${rateScanLoading ? 'animate-pulse' : ''}`} />
                    <span>{rateScanLoading ? 'Scanning...' : 'Scan Photo / PDF'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf,.pdf"
                      multiple
                      disabled={rateScanLoading}
                      onChange={(e) => {
                        setShowRateUpdater(true);
                        handleClientScanRateImages(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={isSyncingCloud}
                    onClick={() => onSyncFromSupabase?.({ forceRates: true, silent: false, isManual: true })}
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-500/60 text-sky-300 hover:bg-sky-500 hover:text-black flex items-center justify-center cursor-pointer"
                    title={isSyncingCloud ? 'Syncing Updates...' : 'Sync / Check Updates'}
                    aria-label="Sync / Check Updates"
                  >
                    <Cloud className={`w-4 h-4 ${isSyncingCloud ? 'animate-pulse' : ''}`} />
                  </button>

                  <label
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-[#0C0F14] border border-[#F5B738]/60 text-[#F5B738] hover:bg-[#F5B738] hover:text-black flex items-center justify-center cursor-pointer"
                    title="Import JSON Rate List"
                    aria-label="Import JSON Rate List"
                  >
                    <Upload className="w-4 h-4" />
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          try {
                            const parsed = JSON.parse(String(reader.result || '{}'));
                            if (parsed.rates && onApplyRateListRows) {
                              const importedRows: {
                                sectionTitle: string;
                                sectionCode: string;
                                gauge: string;
                                color: string;
                                rate: number;
                              }[] = [];
                              Object.entries(parsed.rates).forEach(([g, colMap]: [string, any]) => {
                                Object.entries(colMap || {}).forEach(([col, secMap]: [string, any]) => {
                                  Object.entries(secMap || {}).forEach(([sec, val]: [string, any]) => {
                                    const num = Number(val);
                                    if (num > 0) {
                                      importedRows.push({
                                        sectionTitle: sec,
                                        sectionCode: sec,
                                        gauge: normalizeGauge(g),
                                        color: normalizeOfficialColor(col),
                                        rate: num,
                                      });
                                    }
                                  });
                                });
                              });
                              if (importedRows.length > 0) {
                                const effD = String(parsed.rateListEffectiveDate || parsed.effectiveDate || '').trim();
                                onApplyRateListRows(importedRows, effD || undefined);
                                onSaveRatesToDevice();
                                showSettingsToast(`Imported ${importedRows.length} rates & saved to device!`);
                                return;
                              }
                            }
                            const ok = onImportFullBackup(String(reader.result || ''));
                            if (ok) onSaveRatesToDevice();
                            showSettingsToast(ok ? 'Rate List imported & saved!' : 'Invalid Rate List JSON.');
                          } catch {
                            showSettingsToast('Invalid Rate List JSON file.');
                          }
                        };
                        reader.readAsText(f);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      onSaveRatesToDevice();
                      showSettingsToast('Saved on Device! Rate list is permanently locked in your browser/app.');
                    }}
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center cursor-pointer"
                    title="Save Rate List to Device"
                    aria-label="Save Rate List to Device"
                  >
                    <Save className="w-4 h-4" />
                  </button>
                </div>

                {/* Compact Secondary Rate Utilities Icon Strip */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowRateUpdater((prev) => !prev)}
                    className={`boss-flat-btn w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer ${
                      showRateUpdater
                        ? 'bg-sky-500 border-sky-400 text-black'
                        : 'bg-[#0C0F14] border-sky-500/50 text-sky-300'
                    }`}
                    title={showRateUpdater ? 'Hide Bulk % / Paste Updater' : 'Paste / Bulk % Rate Updater'}
                    aria-label="Paste / Bulk % Rate Updater"
                  >
                    <Percent className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onApplyRateListRows) {
                        const dgRows: {
                          sectionTitle: string;
                          sectionCode: string;
                          gauge: string;
                          color: string;
                          rate: number;
                        }[] = [];
                        DG_SERIES_SCANNED_RATES.forEach((item) => {
                          const sec = normalizeSectionCode(item.sec);
                          const g = normalizeGauge(item.gauge);
                          Object.entries(item.rates).forEach(([col, r]) => {
                            if (r > 0) {
                              dgRows.push({
                                sectionTitle: sec,
                                sectionCode: sec,
                                gauge: g,
                                color: normalizeOfficialColor(col),
                                rate: r,
                              });
                            }
                          });
                        });
                        onApplyRateListRows(dgRows, rateListEffectiveDate || '03-APRIL-2026');
                      }
                      showSettingsToast('Applied official DG.SERIES rates & saved to device!');
                    }}
                    className="boss-flat-btn w-7 h-7 rounded-lg bg-[#0C0F14] border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500 hover:text-black flex items-center justify-center cursor-pointer"
                    title="Auto-Apply DG.SERIES Rates"
                    aria-label="Auto-Apply DG.SERIES Rates"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onRestoreDefaultRates();
                      showSettingsToast('Restored factory default rates!');
                    }}
                    className="boss-flat-btn w-7 h-7 rounded-lg bg-[#0C0F14] border border-slate-700 text-slate-300 hover:border-[#F5B738] hover:text-[#F5B738] flex items-center justify-center cursor-pointer"
                    title="Restore Factory Defaults"
                    aria-label="Restore Factory Defaults"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmClearRates(true)}
                    className="boss-flat-btn w-7 h-7 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-300 hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer"
                    title="Clear All Rates to 0"
                    aria-label="Clear All Rates to 0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  {hiddenSections.length > 0 && (
                    <button
                      type="button"
                      onClick={onUnhideAllSections}
                      className="boss-flat-btn w-7 h-7 rounded-lg bg-amber-500/20 border border-[#F5B738] text-[#F5B738] flex items-center justify-center cursor-pointer"
                      title={`Unhide ${hiddenSections.length} Hidden Section(s)`}
                      aria-label="Unhide Hidden Sections"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Client New Rate List Updater Panel (Photo Scan / Paste Table / % Adjust / Export) */}
              {showRateUpdater && (
                <div className="p-3 rounded-xl bg-[#0C0F14] border border-sky-500/60 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                    <div>
                      <div className="text-xs font-bold text-sky-400">
                        Update New Rate List &amp; Save on Your Device
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Photo scan karein, rate list paste karein, ya % rate barhayein/kam karein.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob(
                          [
                            JSON.stringify(
                              {
                                rates,
                                glassRates,
                                availableColors,
                                customSections,
                                exportedAt: new Date().toISOString(),
                              },
                              null,
                              2
                            ),
                          ],
                          { type: 'application/json' }
                        );
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `boss_rate_list_${Date.now()}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        showSettingsToast('Rate List JSON exported!');
                      }}
                      className="boss-flat-btn px-2.5 py-1 rounded bg-[#14181F] border border-slate-700 text-amber-300 font-bold text-[10px] flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>Export JSON</span>
                    </button>
                  </div>

                  {/* Quick Market % Adjustment */}
                  <div className="p-2.5 rounded-lg bg-[#14181F] border border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-200 text-[11px]">
                      Quick % Rate Update:
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <select
                        value={rateBulkScope}
                        onChange={(e) => setRateBulkScope(e.target.value as 'CURRENT' | 'ALL')}
                        className="px-2 py-1 rounded bg-[#0C0F14] border border-slate-700 text-white text-[11px] font-semibold"
                      >
                        <option value="ALL">All Gauges &amp; Colors</option>
                        <option value="CURRENT">
                          Only {formatGaugeLabel(rateGaugeTab)} · {normalizeOfficialColor(rateColorTab)}
                        </option>
                      </select>
                      <input
                        type="number"
                        step="0.5"
                        value={rateBulkPct}
                        onChange={(e) => setRateBulkPct(e.target.value)}
                        placeholder="+5"
                        className="w-16 px-2 py-1 rounded bg-[#0C0F14] border border-slate-700 font-mono text-amber-300 font-bold text-[11px]"
                      />
                      <span className="text-slate-400 font-bold">%</span>
                      <button
                        type="button"
                        onClick={() => {
                          const pctVal = parseFloat(rateBulkPct);
                          if (!pctVal || Number.isNaN(pctVal)) return;
                          onBulkAdjustRatesPct?.(
                            pctVal,
                            rateBulkScope === 'CURRENT' ? normalizeGauge(rateGaugeTab) : 'ALL',
                            rateBulkScope === 'CURRENT' ? normalizeOfficialColor(rateColorTab) : 'ALL'
                          );
                          showSettingsToast(
                            `Updated ${rateBulkScope === 'CURRENT' ? `${formatGaugeLabel(rateGaugeTab)} ${normalizeOfficialColor(rateColorTab)}` : 'All'} rates by ${pctVal > 0 ? '+' : ''}${pctVal}% & saved!`
                          );
                        }}
                        className="boss-flat-btn px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-[11px] cursor-pointer"
                      >
                        Apply % &amp; Save
                      </button>
                    </div>
                  </div>

                  {/* Paste Rate Text + Preview */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <label className="block text-[10px] font-bold text-slate-300">
                        Paste Rates (<span className="font-mono text-amber-300">DC30C | 1.6mm | DULL | 980</span> ya <span className="font-mono text-amber-300">DC30C = 980</span>):
                      </label>
                      <textarea
                        rows={3}
                        value={ratePasteText}
                        onChange={(e) => setRatePasteText(e.target.value)}
                        placeholder={'DC30C | 1.6mm | DULL | 980\nDC26C | 1.6mm | DULL | 940\nD54A = 1120'}
                        className="w-full p-2 rounded-lg bg-[#14181F] border border-slate-700 font-mono text-[11px] text-white focus:border-sky-400 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const rows = parseClientRateListText(ratePasteText);
                          if (rows.length === 0) {
                            showSettingsToast('No valid rate rows found.');
                            return;
                          }
                          setRateScanRows(rows);
                          showSettingsToast(`Parsed ${rows.length} rates! Review and save.`);
                        }}
                        className="boss-flat-btn px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-black font-bold text-[11px] cursor-pointer"
                      >
                        Parse Pasted Rates
                      </button>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#14181F] border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-[#F5B738] text-[11px]">
                            Extracted Rows ({rateScanRows.length})
                          </span>
                          {rateScanEffectiveDate && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-[9px] font-mono font-bold truncate">
                              W.E.F: {rateScanEffectiveDate}
                            </span>
                          )}
                        </div>
                        {rateScanRows.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setRateScanRows([]);
                              setRateScanEffectiveDate('');
                            }}
                            className="boss-flat-btn text-[10px] text-rose-400 hover:underline"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      {rateScanRows.length === 0 ? (
                        <div className="text-[10px] text-slate-400 py-3 text-center">
                          ITTEHAD ALUMINIUM photo, screenshot ya PDF scan karein ya text paste karein.
                        </div>
                      ) : (
                        <>
                          <div className="max-h-36 overflow-y-auto space-y-1">
                            {rateScanRows.map((row, idx) => (
                              <div
                                key={`${row.sectionCode}-${row.gauge}-${row.color}-${idx}`}
                                className="flex items-center justify-between gap-1.5 px-2 py-1 rounded bg-[#0C0F14] border border-slate-800 text-[10px]"
                              >
                                <span className="font-mono font-bold text-[#F5B738] truncate">
                                  {row.sectionCode}
                                </span>
                                <span className="text-slate-400 font-mono">{formatGaugeLabel(row.gauge)}</span>
                                <span className="text-sky-300 truncate">{normalizeOfficialColor(row.color)}</span>
                                <input
                                  type="number"
                                  value={row.rate}
                                  onChange={(e) => {
                                    const next = [...rateScanRows];
                                    next[idx] = { ...next[idx], rate: parseFloat(e.target.value) || 0 };
                                    setRateScanRows(next);
                                  }}
                                  className="w-16 px-1 py-0.5 rounded bg-[#14181F] border border-slate-700 font-mono text-emerald-300 text-right font-bold"
                                />
                              </div>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (onApplyRateListRows) {
                                const res = onApplyRateListRows(
                                  rateScanRows,
                                  rateScanEffectiveDate || rateListEffectiveDate
                                );
                                onSaveRatesToDevice();
                                showSettingsToast(
                                  `Saved to Device! Updated ${res.updated} & added ${res.inserted} rates.`
                                );
                              }
                              setRateScanRows([]);
                            }}
                            className="boss-flat-btn w-full py-2 rounded-lg bg-emerald-500 text-black font-black text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Apply &amp; Save to Device</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {confirmClearRates && (
                <div className="p-3 rounded-xl bg-rose-950 border border-rose-500 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-white">
                    Confirm: Clear all rate list values to 0?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllRates();
                        setConfirmClearRates(false);
                      }}
                      className="boss-flat-btn px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                    >
                      Yes, Clear to 0
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearRates(false)}
                      className="boss-flat-btn px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Underline Switcher: Aluminium Rates (3 Cols) vs Glass Rates (3 Cols) */}
              <div className="grid grid-cols-2 border-b border-slate-800">
                <button
                  type="button"
                  onClick={() => setRateCategoryTab('ALUMINIUM')}
                  className={`boss-flat-btn py-2 text-xs font-extrabold border-b-2 transition-colors cursor-pointer ${
                    rateCategoryTab === 'ALUMINIUM'
                      ? 'border-[#F5B738] text-[#F5B738]'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Aluminium Rates (3 Cols)
                </button>
                <button
                  type="button"
                  onClick={() => setRateCategoryTab('GLASS')}
                  className={`boss-flat-btn py-2 text-xs font-extrabold border-b-2 transition-colors cursor-pointer ${
                    rateCategoryTab === 'GLASS'
                      ? 'border-[#F5B738] text-[#F5B738]'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Glass Rates (3 Cols)
                </button>
              </div>

              {/* =========================================================== */}
              {/* ALUMINIUM RATES (STRICT GAUGE ISOLATION & 5 OFFICIAL COLORS) */}
              {/* =========================================================== */}
              {rateCategoryTab === 'ALUMINIUM' && (
                <div className="space-y-3">
                  {/* Gauges & Colors Selector Box */}
                  <div className="p-2.5 rounded-xl bg-[#0C0F14] border border-slate-800 space-y-2.5">
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide flex items-center justify-between gap-2">
                        <span>Aluminium Gauges (Standardized &amp; Locked):</span>
                        <span className="text-[9px] text-amber-300/80 font-mono">1.2mm · 1.6mm · 2mm · 3mm · 6mm</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {GAUGES.map((g) => {
                          const normTab = normalizeGauge(rateGaugeTab);
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => setRateGaugeTab(g)}
                              className={`boss-flat-btn px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                normTab === g
                                  ? 'bg-[#F5B738] text-black'
                                  : 'bg-[#14181F] border border-slate-700 text-slate-300'
                              }`}
                            >
                              {formatGaugeLabel(g)}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5 border-t border-slate-800/80 pt-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                          Official 5 Aluminium Colors (Locked):
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-800/80 text-[9px] font-bold text-slate-300 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5 text-[#F5B738]" />
                          Locked
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {OFFICIAL_COLORS.map((col) => {
                          const isActiveCol = normalizeOfficialColor(rateColorTab) === col;
                          return (
                            <button
                              key={col}
                              type="button"
                              onClick={() => setRateColorTab(col)}
                              className={`boss-flat-btn px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${
                                isActiveCol
                                  ? 'bg-[#F5B738]/20 border-[#F5B738] text-[#F5B738] font-extrabold'
                                  : 'bg-[#14181F] border-slate-700 text-slate-300 font-semibold hover:border-slate-500'
                              }`}
                            >
                              {col}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Filter Bar (Add / Delete Section Locked per ITTEHAD Specification) */}
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={rateSearch}
                        onChange={(e) => setRateSearch(e.target.value)}
                        placeholder="Search Section (e.g. D54A, M23, DC26B)"
                        className="w-full pl-8 pr-2 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs text-white"
                      />
                    </div>
                    <span className="px-2 py-1.5 rounded-lg bg-[#0C0F14] border border-slate-800 text-[10px] font-bold text-slate-400 flex items-center gap-1 shrink-0">
                      <Lock className="w-3 h-3 text-[#F5B738]" />
                      <span className="hidden sm:inline">Add/Delete Locked</span>
                    </span>
                  </div>

                  {/* Strict Gauge-Isolated Sections List (Only positive entries for active Gauge + Color, zero blanks/0s) */}
                  {(() => {
                    const normGaugeTab = normalizeGauge(rateGaugeTab);
                    const normColorTab = normalizeOfficialColor(rateColorTab);
                    const activeColorMap = rates[normGaugeTab]?.[normColorTab] || {};
                    const dedupMap = new Map<string, { sec: string; rate: number }>();

                    Object.entries(activeColorMap).forEach(([rawSec, rawVal]) => {
                      const numVal = Number(rawVal);
                      if (!Number.isFinite(numVal) || numVal <= 0) return;
                      const normSec = normalizeSectionCode(rawSec);
                      if (!normSec) return;
                      if (deletedSecs.some((d) => isSectionCodeMatch(d, normSec))) return;
                      if (!dedupMap.has(normSec)) {
                        dedupMap.set(normSec, { sec: normSec, rate: Math.round(numVal) });
                      }
                    });

                    const filteredEntries = Array.from(dedupMap.values())
                      .sort((a, b) => {
                        const isDGA = a.sec.startsWith('DG') || a.sec.startsWith('GSPR');
                        const isDGB = b.sec.startsWith('DG') || b.sec.startsWith('GSPR');
                        if (isDGA && !isDGB) return -1;
                        if (!isDGA && isDGB) return 1;
                        return a.sec.localeCompare(b.sec);
                      })
                      .filter(({ sec }) => {
                        if (!rateSearch.trim()) return true;
                        const qLower = rateSearch.trim().toLowerCase();
                        const qNorm = normalizeSectionCode(rateSearch);
                        return (
                          sec.toLowerCase().includes(qLower) ||
                          (qNorm ? sec.includes(qNorm) : false) ||
                          resolveSectionLabel(sec).toLowerCase().includes(qLower)
                        );
                      });

                    if (filteredEntries.length === 0) {
                      return (
                        <div className="p-6 rounded-xl bg-[#0C0F14] border border-slate-800 text-center space-y-1.5">
                          <div className="text-xs font-bold text-[#F5B738]">
                            {formatGaugeLabel(normGaugeTab)} ({normColorTab}) mein abhi koi scanned section nahi hai
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Sirf is gauge ke positive ITTEHAD rates yahan dikhte hain (blank ya 0 rates cross-gauge nahi aate). Upar &quot;Scan Photo / PDF&quot; se sheet scan karein ya 1.2mm / 1.6mm / 2mm select karein.
                          </div>
                        </div>
                      );
                    }

                    if (rateViewMode === 'TABLE') {
                      return (
                        <div className="overflow-x-auto max-h-[420px] overflow-y-auto rounded-xl border border-slate-800">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-[#0C0F14] text-[10px] text-slate-400 uppercase sticky top-0">
                              <tr className="border-b border-slate-800">
                                <th className="py-2 px-2.5">Section</th>
                                <th className="py-2 px-2">Rate (Rs/ft)</th>
                                <th className="py-2 px-2 text-right">Hide</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                              {filteredEntries.map(({ sec, rate: val }) => {
                                const isHidden = hiddenSections.some((h) => isSectionCodeMatch(h, sec));
                                const barLen = sec.endsWith('F') ? 19 : 18;
                                return (
                                  <tr
                                    key={sec}
                                    className={isHidden ? 'bg-[#0C0F14]/40 opacity-60' : 'bg-[#0C0F14]'}
                                  >
                                    <td className="py-1.5 px-2.5">
                                      <div className="font-mono font-extrabold text-[#F5B738]">{sec}</div>
                                      <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
                                        {resolveSectionLabel(sec)}
                                      </div>
                                    </td>
                                    <td className="py-1.5 px-2">
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="number"
                                          value={val}
                                          onChange={(e) =>
                                            onUpdateSectionRate(
                                              normGaugeTab,
                                              normColorTab,
                                              sec,
                                              parseFloat(e.target.value) || 0
                                            )
                                          }
                                          className="w-20 px-2 py-1 rounded bg-[#14181F] border border-slate-700 font-mono font-bold text-white text-xs"
                                        />
                                        <span className="text-[10px] font-mono text-emerald-400 whitespace-nowrap">
                                          {barLen}ft: Rs {Math.round(val * barLen).toLocaleString()}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-1.5 px-2 text-right">
                                      <button
                                        type="button"
                                        onClick={() => onToggleHideSection(sec)}
                                        className="boss-flat-btn p-1 rounded bg-[#14181F] border border-slate-700 text-slate-300"
                                        title={isHidden ? 'Unhide' : 'Hide'}
                                      >
                                        {isHidden ? (
                                          <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                                        ) : (
                                          <Eye className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-1.5 max-h-[420px] overflow-y-auto pr-0.5">
                        {filteredEntries.map(({ sec, rate: val }) => {
                          const isHidden = hiddenSections.some((h) => isSectionCodeMatch(h, sec));
                          const barLen = sec.endsWith('F') ? 19 : 18;
                          return (
                            <div
                              key={sec}
                              className={`p-2 rounded-xl border space-y-1 ${
                                isHidden
                                  ? 'bg-[#0C0F14]/50 border-rose-900/50 opacity-60'
                                  : 'bg-[#0C0F14] border-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-extrabold text-[#F5B738] font-mono truncate">
                                  {sec}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onToggleHideSection(sec)}
                                  className="boss-flat-btn p-0.5 text-slate-400 hover:text-white cursor-pointer shrink-0"
                                  title={isHidden ? 'Unhide Section' : 'Hide Section'}
                                >
                                  {isHidden ? (
                                    <EyeOff className="w-3 h-3 text-amber-400" />
                                  ) : (
                                    <Eye className="w-3 h-3" />
                                  )}
                                </button>
                              </div>

                              <div className="text-[9px] text-slate-400 truncate">
                                {resolveSectionLabel(sec)}
                              </div>

                              <div className="text-[10px] font-mono font-bold text-emerald-400 truncate">
                                {barLen}ft: Rs {Math.round(val * barLen).toLocaleString()}
                              </div>

                              <div className="flex items-center gap-1 bg-[#14181F] px-1.5 py-1 rounded-lg border border-slate-700">
                                <span className="text-[9px] text-slate-400 shrink-0">Rs/ft:</span>
                                <input
                                  type="number"
                                  value={val}
                                  onChange={(e) =>
                                    onUpdateSectionRate(
                                      normGaugeTab,
                                      normColorTab,
                                      sec,
                                      parseFloat(e.target.value) || 0
                                    )
                                  }
                                  className="w-full min-w-0 bg-transparent text-xs font-mono font-bold text-white text-right focus:outline-none"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* =========================================================== */}
              {/* GLASS RATES (3-COL GRID OR 3-COL TABLE)                     */}
              {/* =========================================================== */}
              {rateCategoryTab === 'GLASS' && (
                <div className="space-y-3">
                  {/* Glass Gauges & Colors Add/Delete Card */}
                  <div className="p-2.5 rounded-xl bg-[#0C0F14] border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <span className="text-xs font-extrabold text-[#F5B738]">
                        Glass Gauges &amp; Colors (Add / Delete)
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setShowAddGlassGaugeForm((v) => !v)}
                          className="boss-flat-btn px-2 py-1 rounded-lg bg-[#F5B738] text-black font-extrabold text-[10px] cursor-pointer"
                        >
                          + Glass Gauge
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAddGlassColorForm((v) => !v)}
                          className="boss-flat-btn px-2 py-1 rounded-lg bg-emerald-500 text-black font-extrabold text-[10px] cursor-pointer"
                        >
                          + Glass Color
                        </button>
                        <button
                          type="button"
                          onClick={() => setRateMultiDeleteMode((v) => !v)}
                          className={`boss-flat-btn px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            rateMultiDeleteMode
                              ? 'bg-rose-600 border-rose-500 text-white'
                              : 'bg-[#14181F] border-rose-500/60 text-rose-400'
                          }`}
                        >
                          Multi-Del
                        </button>
                      </div>
                    </div>

                    {/* Inline Add Glass Gauge Form */}
                    {showAddGlassGaugeForm && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newGlassGaugeInput}
                          onChange={(e) => setNewGlassGaugeInput(e.target.value.replace(/[^0-9.]/g, ''))}
                          placeholder="Gauge mm (e.g. 10, 12)"
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#14181F] border border-slate-700 font-mono text-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const g = newGlassGaugeInput.trim();
                            if (!g) return;
                            onAddGlassGauge(g);
                            setAddGlassTargetGauge(g);
                            setShowAddGlassGaugeForm(false);
                            showSettingsToast(`Added ${g}mm Glass Gauge!`);
                          }}
                          className="boss-flat-btn px-3 py-1.5 rounded-lg bg-[#F5B738] text-black font-bold text-xs shrink-0"
                        >
                          Add Gauge
                        </button>
                      </div>
                    )}

                    {/* Inline Add Glass Color Form */}
                    {showAddGlassColorForm && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <select
                          value={addGlassTargetGauge}
                          onChange={(e) => setAddGlassTargetGauge(e.target.value)}
                          className="px-2 py-1.5 rounded-lg bg-[#14181F] border border-slate-700 text-amber-300 font-mono text-xs"
                        >
                          {Object.keys(glassRates).map((gm) => (
                            <option key={gm} value={gm}>
                              {gm === 'DG' ? 'DG Glass' : `${gm}mm`}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={addGlassTargetGauge === '8' ? newGlass8Color : newGlass5Color}
                          onChange={(e) =>
                            addGlassTargetGauge === '8'
                              ? setNewGlass8Color(e.target.value.toUpperCase())
                              : setNewGlass5Color(e.target.value.toUpperCase())
                          }
                          placeholder="Color (e.g. GREEN, BRONZE)"
                          className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs"
                        />
                        <input
                          type="number"
                          value={addGlassTargetGauge === '8' ? newGlass8Rate : newGlass5Rate}
                          onChange={(e) =>
                            addGlassTargetGauge === '8'
                              ? setNewGlass8Rate(e.target.value)
                              : setNewGlass5Rate(e.target.value)
                          }
                          placeholder="Rate"
                          className="w-16 px-2 py-1.5 rounded-lg bg-[#14181F] border border-slate-700 font-mono text-amber-300 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const rawCol =
                              addGlassTargetGauge === '8' ? newGlass8Color : newGlass5Color;
                            const rawRate =
                              addGlassTargetGauge === '8' ? newGlass8Rate : newGlass5Rate;
                            const col = rawCol.trim().toUpperCase();
                            if (!col) return;
                            onAddGlassColor(
                              addGlassTargetGauge,
                              col,
                              parseFloat(rawRate) || 220
                            );
                            if (addGlassTargetGauge === '8') setNewGlass8Color('');
                            else setNewGlass5Color('');
                            setShowAddGlassColorForm(false);
                            showSettingsToast(
                              `Added "${col}" to ${
                                addGlassTargetGauge === 'DG' ? 'DG' : `${addGlassTargetGauge}mm`
                              } Glass!`
                            );
                          }}
                          className="boss-flat-btn px-3 py-1.5 rounded-lg bg-emerald-500 text-black font-bold text-xs shrink-0"
                        >
                          Add Color
                        </button>
                      </div>
                    )}

                    {/* Glass Gauges Pills Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] text-slate-400 font-bold">Glass Gauges:</span>
                        {Object.keys(glassRates).map((gm) => (
                          <span
                            key={gm}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#14181F] border border-amber-500/50 text-amber-300 font-bold text-[11px]"
                          >
                            <span>{gm === 'DG' ? 'DG Glass' : `${gm}mm Glass`}</span>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteGlassGauge(gm);
                                showSettingsToast(
                                  `Removed ${gm === 'DG' ? 'DG' : `${gm}mm`} Glass Gauge`
                                );
                              }}
                              className="boss-flat-btn text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                              title={`Delete ${gm === 'DG' ? 'DG' : `${gm}mm`} Glass Gauge`}
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onRestoreDefaultRates();
                          showSettingsToast('Restored Default Glass Rates!');
                        }}
                        className="boss-flat-btn px-2.5 py-1 rounded-lg bg-[#14181F] border border-slate-700 text-slate-300 text-[10px] font-bold"
                      >
                        Restore Defaults
                      </button>
                    </div>
                  </div>

                  {/* Per Glass Gauge 3-Col Cards or Table */}
                  {Object.entries(glassRates).map(([gm, colorMap]) => (
                    <div
                      key={gm}
                      className="p-2.5 rounded-xl bg-[#0C0F14] border border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-[#F5B738]">
                          {gm === 'DG' ? 'DG Glass' : `${gm}mm Glass`} Rates (Rs. / Sq.Ft)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAddGlassTargetGauge(gm);
                              setShowAddGlassColorForm(true);
                            }}
                            className="boss-flat-btn px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500/60 text-emerald-300 text-[10px] font-bold cursor-pointer"
                          >
                            + {gm === 'DG' ? 'DG' : `${gm}mm`} Color
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteGlassGauge(gm);
                              showSettingsToast(
                                `Deleted ${gm === 'DG' ? 'DG' : `${gm}mm`} Glass Gauge`
                              );
                            }}
                            className="boss-flat-btn px-2 py-0.5 rounded bg-rose-950 border border-rose-500/60 text-rose-300 text-[10px] font-bold cursor-pointer"
                          >
                            Del {gm === 'DG' ? 'DG' : `${gm}mm`}
                          </button>
                        </div>
                      </div>

                      {rateViewMode === 'TABLE' ? (
                        <div className="overflow-x-auto rounded-lg border border-slate-800">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-[#14181F] text-[10px] text-slate-400 uppercase">
                              <tr className="border-b border-slate-800">
                                <th className="py-1.5 px-2.5">Glass Color</th>
                                <th className="py-1.5 px-2">Rate (Rs/Sq.Ft)</th>
                                <th className="py-1.5 px-2 text-right">Del</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                              {Object.entries(colorMap || {}).map(([col, rateVal]) => (
                                <tr key={`${gm}-${col}`}>
                                  <td className="py-1.5 px-2.5 font-bold text-amber-300">
                                    {gm === 'DG' ? `DG ${col}` : `${gm}mm ${col}`}
                                  </td>
                                  <td className="py-1.5 px-2">
                                    <input
                                      type="number"
                                      value={rateVal}
                                      onChange={(e) =>
                                        onUpdateGlassRate(
                                          gm,
                                          col,
                                          parseFloat(e.target.value) || 0
                                        )
                                      }
                                      className="w-24 px-2 py-1 rounded bg-[#14181F] border border-slate-700 font-mono font-bold text-white"
                                    />
                                  </td>
                                  <td className="py-1.5 px-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDeleteGlassColor(gm, col);
                                        showSettingsToast(
                                          `Deleted "${col}" from ${
                                            gm === 'DG' ? 'DG' : `${gm}mm`
                                          } Glass`
                                        );
                                      }}
                                      className="boss-flat-btn p-1 rounded bg-rose-950 text-rose-300"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-1.5">
                          {Object.entries(colorMap || {}).map(([col, rateVal]) => (
                            <div
                              key={`${gm}-${col}`}
                              className={`p-2 rounded-xl border space-y-1 ${
                                rateMultiDeleteMode
                                  ? 'bg-rose-950/20 border-rose-500/60'
                                  : 'bg-[#14181F] border-slate-800'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-1">
                                <span className="text-[11px] font-extrabold text-[#F5B738] leading-tight truncate">
                                  {gm === 'DG' ? `DG ${col}` : `${gm}mm ${col}`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteGlassColor(gm, col);
                                    showSettingsToast(
                                      `Deleted "${col}" from ${
                                        gm === 'DG' ? 'DG' : `${gm}mm`
                                      } Glass`
                                    );
                                  }}
                                  className="boss-flat-btn p-0.5 text-rose-400 hover:text-rose-300 shrink-0 cursor-pointer"
                                  title={`Delete ${col} from ${gm === 'DG' ? 'DG' : `${gm}mm`} Glass`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                              <div className="text-[9px] text-slate-400">Per Sq.Ft</div>
                              <div className="flex items-center gap-1 bg-[#0C0F14] px-1.5 py-1 rounded-lg border border-slate-700">
                                <span className="text-[9px] text-slate-400 shrink-0">Rs:</span>
                                <input
                                  type="number"
                                  value={rateVal}
                                  onChange={(e) =>
                                    onUpdateGlassRate(gm, col, parseFloat(e.target.value) || 0)
                                  }
                                  className="w-full min-w-0 bg-transparent text-xs font-mono font-bold text-white text-right focus:outline-none"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* SUB-TAB 2: HARDWARE, DISCOUNT (%) & QUOTATION DEFAULTS          */}
          {/* =============================================================== */}
          {ratesSubTab === 'HARDWARE' && (
            <div className="p-3 sm:p-4 rounded-xl bg-[#14181F] border border-[#2B3441] space-y-3.5 text-xs">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#F5B738] shrink-0" />
                <h3 className="text-sm font-extrabold text-[#F5B738]">
                  Hardware, Discount (%) &amp; Quotation Defaults
                </h3>
              </div>

              {/* Auto-Include Hardware Toggle */}
              <div className="p-3 rounded-xl bg-[#0C0F14] border border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-white text-xs">Auto-Include Hardware in Bill</div>
                  <div className="text-[10px] text-slate-400">
                    Automatically calculate locks, rollers &amp; screws
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLayoutConfig({
                      ...layoutConfig,
                      showHardwareRow: !layoutConfig.showHardwareRow,
                    })
                  }
                  className={`boss-flat-btn relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                    layoutConfig.showHardwareRow ? 'bg-[#F5B738]' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                      layoutConfig.showHardwareRow ? 'left-5' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* Hardware, Discount, Labour, Transport & NTN Number Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">
                    Hardware / Unit (Rs)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={draftHardwareStr}
                    onChange={(e) => handleHardwareTextChange(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-lg bg-[#0C0F14] border border-slate-700 focus:border-[#F5B738] outline-none font-mono font-bold text-white text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-amber-300 font-bold mb-1">
                    NTN Number (Bill / PDF)
                  </label>
                  <input
                    type="text"
                    value={companyNtn}
                    onChange={(e) =>
                      onUpdateCompanyInfo({
                        name: companyName,
                        tagline: companyTagline,
                        address: companyAddress,
                        phone: companyPhone,
                        ntn: e.target.value,
                      })
                    }
                    placeholder="e.g. 1234567-8"
                    className="w-full px-3 py-2 rounded-lg bg-[#0C0F14] border border-slate-700 focus:border-[#F5B738] outline-none font-mono font-bold text-white text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-emerald-400 font-bold mb-1">
                    Discount (%)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={draftDiscountStr}
                    onChange={(e) => handleDiscountTextChange(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-lg bg-[#0C0F14] border border-emerald-500/60 focus:border-emerald-400 outline-none font-mono font-bold text-emerald-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">
                    Labour Charges (Rs)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={draftLabourStr}
                    onChange={(e) => handleLabourTextChange(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-lg bg-[#0C0F14] border border-slate-700 focus:border-[#F5B738] outline-none font-mono font-bold text-white text-xs"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-[10px] text-slate-400 mb-1">
                    Transport Rent (Rs)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={draftTransportStr}
                    onChange={(e) => handleTransportTextChange(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-lg bg-[#0C0F14] border border-slate-700 focus:border-[#F5B738] outline-none font-mono font-bold text-white text-xs"
                  />
                </div>
              </div>

              {/* Glass Fitting & Master Locks */}
              <div className="p-2.5 rounded-xl bg-[#0C0F14] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-300">Glass Fitting Type:</span>
                  <div className="flex items-center gap-1">
                    {(['FIX_RUBBER', 'U_PVC'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onSetGlassFittingOption(opt)}
                        className={`boss-flat-btn px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                          glassFittingOption === opt
                            ? 'bg-[#F5B738] text-black'
                            : 'bg-[#14181F] border border-slate-700 text-slate-300'
                        }`}
                      >
                        {opt === 'FIX_RUBBER' ? 'Fix Rubber' : 'U(PVC) (-2 Sutar)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-300">Master Gauge Lock:</span>
                  <button
                    type="button"
                    onClick={() =>
                      onSetCtxGauge(ctxGauge, ctxGaugeMode === 'ON' ? 'OFF' : 'ON')
                    }
                    className={`boss-flat-btn px-2.5 py-1 rounded text-[10px] font-black cursor-pointer ${
                      ctxGaugeMode === 'ON'
                        ? 'bg-emerald-500 text-black'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {ctxGaugeMode === 'ON'
                      ? `ON (${formatGaugeLabel(ctxGauge)} Locked)`
                      : 'OFF (Separate Unlocked)'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-300">Master Glass Lock:</span>
                  <button
                    type="button"
                    onClick={() =>
                      onSetCtxGlass(
                        ctxGlassGauge,
                        ctxGlassColor,
                        ctxGlassMode === 'ON' ? 'OFF' : 'ON'
                      )
                    }
                    className={`boss-flat-btn px-2.5 py-1 rounded text-[10px] font-black cursor-pointer ${
                      ctxGlassMode === 'ON'
                        ? 'bg-emerald-500 text-black'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {ctxGlassMode === 'ON'
                      ? `ON (${ctxGlassGauge}mm ${ctxGlassColor})`
                      : 'OFF (Separate Unlocked)'}
                  </button>
                </div>
              </div>

              {/* Quotation Terms & Conditions */}
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Quotation Terms &amp; Conditions (Printed on PDF)
                </label>
                <textarea
                  rows={3}
                  value={layoutConfig.quotationFooterTerms || ''}
                  onChange={(e) =>
                    onUpdateLayoutConfig({
                      ...layoutConfig,
                      quotationFooterTerms: e.target.value,
                    })
                  }
                  className="w-full p-2.5 rounded-lg bg-[#0C0F14] border border-slate-700 text-xs text-white focus:border-[#F5B738] outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-400">Backup &amp; Restore:</span>
                  <button
                    type="button"
                    onClick={onExportFullBackup}
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-[#0C0F14] border border-slate-700 text-[#F5B738] hover:border-[#F5B738] flex items-center justify-center cursor-pointer"
                    title="Backup JSON"
                    aria-label="Backup JSON"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <label
                    className="boss-flat-btn w-8 h-8 rounded-lg bg-[#0C0F14] border border-slate-700 text-emerald-400 hover:border-emerald-400 flex items-center justify-center cursor-pointer"
                    title="Restore JSON"
                    aria-label="Restore JSON"
                  >
                    <Upload className="w-4 h-4" />
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          const ok = onImportFullBackup(String(reader.result || ''));
                          showSettingsToast(ok ? 'Full backup restored!' : 'Invalid backup JSON.');
                        };
                        reader.readAsText(f);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSaveRatesToDevice();
                    onUpdateLayoutConfig(layoutConfig);
                    showSettingsToast('Saved All Rates, Hardware, Gauges & Defaults to Device!');
                  }}
                  className="boss-flat-btn w-8 h-8 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black flex items-center justify-center cursor-pointer"
                  title="Save All Rates, Hardware, Gauges & Defaults"
                  aria-label="Save All Rates, Hardware, Gauges & Defaults"
                >
                  <Save className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

        </div>
      )}
        </>
      )}

      {/* Add Section Pair Modal (2 in 1: 2H+1W & 1W) */}
      {showAddPairModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#14181F] border border-[#F5B738] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F5B738]">
                Add Frame Section Pair (2 in 1: 2H+1W & 1W)
              </h3>
              <button
                onClick={() => setShowAddPairModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="text-slate-400">
              Section 1 counts as 2 Heights + 1 Top Width. Section 2 counts as 1 Bottom Track Width (like DC30C / DC26C).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={pairSec1}
                onChange={(e) => setPairSec1(e.target.value.toUpperCase())}
                placeholder="Sec 1 (e.g. DC30C)"
                className="px-3 py-2 rounded bg-[#0C0F14] border border-slate-700 font-mono text-white"
              />
              <input
                type="number"
                value={pairRate1}
                onChange={(e) => setPairRate1(e.target.value)}
                placeholder="Sec 1 Rate/ft"
                className="px-3 py-2 rounded bg-[#0C0F14] border border-slate-700 font-mono text-white"
              />
              <input
                type="text"
                value={pairSec2}
                onChange={(e) => setPairSec2(e.target.value.toUpperCase())}
                placeholder="Sec 2 (e.g. DC26C)"
                className="px-3 py-2 rounded bg-[#0C0F14] border border-slate-700 font-mono text-white"
              />
              <input
                type="number"
                value={pairRate2}
                onChange={(e) => setPairRate2(e.target.value)}
                placeholder="Sec 2 Rate/ft"
                className="px-3 py-2 rounded bg-[#0C0F14] border border-slate-700 font-mono text-white"
              />
            </div>
            <button
              onClick={() => {
                if (!pairSec1.trim()) return;
                onAddCustomSectionPair(
                  pairSec1.trim(),
                  parseFloat(pairRate1) || 0,
                  pairSec2.trim(),
                  parseFloat(pairRate2) || 0
                );
                setShowAddPairModal(false);
                setPairSec1('');
                setPairSec2('');
              }}
              className="w-full py-2.5 rounded-lg bg-[#F5B738] text-black font-bold"
            >
              Save Section Pair
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* CONSOLIDATED 5-TAB CLIENT PROFILE & ACCOUNT SETTINGS HUB MODAL      */}
      {/* =================================================================== */}
      {profileHubTab && (
        <ClientProfileHubModal
          initialTab={profileHubTab}
          onClose={() => {
            setProfileHubTab(null);
            setProfilePreselectedPkg(null);
          }}
          authSession={authSession}
          onUpdateAuthSession={onUpdateAuthSession}
          clientDeviceId={clientDeviceId}
          cloudAccessInfo={cloudAccessInfo}
          isSyncingCloud={isSyncingCloud}
          onSyncFromSupabase={onSyncFromSupabase}
          packages={packages}
          bankAccounts={bankAccounts}
          activeOffer={activeOffer}
          preselectedPackage={profilePreselectedPkg}
          companyName={companyName}
          companyTagline={companyTagline}
          companyAddress={companyAddress}
          companyPhone={companyPhone}
          companyNtn={companyNtn}
          onUpdateCompanyInfo={onUpdateCompanyInfo}
          layoutConfig={layoutConfig}
          onUpdateLayoutConfig={onUpdateLayoutConfig}
          mainLogoUrl={safeMainLogoUrl}
          letterheadBgUrl={safeLetterheadBgUrl}
          isCustomLetterhead={isCustomLetterhead}
          onUpdateLetterheadBgUrl={onUpdateLetterheadBgUrl}
          onRestoreDefaultBrandingAssets={onRestoreDefaultBrandingAssets}
          onSyncUserProfileToCloud={onSyncUserProfileToCloud}
          supportRequests={supportRequests}
          isSubmittingSupportRequest={isSubmittingSupportRequest}
          onSubmitSupportRequest={onSubmitSupportRequest}
          onRefreshSupportRequests={onRefreshSupportRequests}
          onDeleteSupportRequest={onDeleteSupportRequest}
          onClearAllSupportRequests={onClearAllSupportRequests}
          unreadAdminSupportCount={unreadAdminSupportCount}
          onMarkSupportMessagesRead={onMarkSupportMessagesRead}
          onLogout={onLogout}
          onAccountDeletedLogout={onAccountDeletedLogout}
        />
      )}

      {/* =================================================================== */}
      {/* MODAL: 2-OPTION SHARE / DOWNLOAD CHOOSER (PICTURE PNG vs PDF)       */}
      {/* =================================================================== */}
      {shareModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 overflow-y-auto no-print">
          <div
            className={`bg-[#0C1017] border-2 rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl ${
              shareModalTarget.mode === 'DOWNLOAD' ? 'border-sky-400/80' : 'border-emerald-500/80'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl text-black flex items-center justify-center shrink-0 ${
                    shareModalTarget.mode === 'DOWNLOAD' ? 'bg-[#60A5FA]' : 'bg-emerald-500'
                  }`}
                >
                  {shareModalTarget.mode === 'DOWNLOAD' ? (
                    <Download className="w-4 h-4" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3
                    className={`text-sm font-black truncate ${
                      shareModalTarget.mode === 'DOWNLOAD' ? 'text-sky-400' : 'text-emerald-400'
                    }`}
                  >
                    {shareModalTarget.mode === 'DOWNLOAD' ? 'Download Options' : 'Share Options'}
                  </h3>
                  <p className="text-[10.5px] text-slate-400 truncate">
                    {isPreparingExport
                      ? 'Preparing Picture & PDF...'
                      : shareModalTarget.mode === 'DOWNLOAD'
                      ? 'Mobile mein Picture (PNG) ya PDF save karein'
                      : 'Picture ya PDF select kar ke WhatsApp/App par share karein'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShareModalTarget(null)}
                className="boss-flat-btn w-7 h-7 rounded-lg bg-slate-800/80 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Close share dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={isGeneratingExport !== null || isPreparingExport}
                onClick={() =>
                  executeExportTarget(shareModalTarget, 'PNG', shareModalTarget.mode)
                }
                className="boss-flat-btn w-full p-3 rounded-xl bg-[#14181F] border-2 border-emerald-500/70 hover:bg-emerald-500 hover:text-black text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-60 group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-emerald-500/20 group-hover:bg-black/20 text-emerald-400 group-hover:text-black flex items-center justify-center shrink-0">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white group-hover:text-black">
                      {shareModalTarget.mode === 'DOWNLOAD'
                        ? 'Download Picture (PNG)'
                        : 'Share as Picture (PNG)'}
                    </div>
                    <div className="text-[10px] text-slate-400 group-hover:text-black/80">
                      {isPreparingExport
                        ? 'Preparing Picture...'
                        : isGeneratingExport === 'PNG'
                        ? 'Opening Share...'
                        : shareModalTarget.mode === 'DOWNLOAD'
                        ? 'HD Image mobile gallery / Downloads mein save karein'
                        : 'WhatsApp / Android Share Sheet par Picture bhejein'}
                    </div>
                  </div>
                </div>
                {shareModalTarget.mode === 'DOWNLOAD' ? (
                  <Download className="w-4 h-4 shrink-0" />
                ) : (
                  <Share2 className="w-4 h-4 shrink-0" />
                )}
              </button>

              <button
                type="button"
                disabled={isGeneratingExport !== null || isPreparingExport}
                onClick={() =>
                  executeExportTarget(shareModalTarget, 'PDF', shareModalTarget.mode)
                }
                className="boss-flat-btn w-full p-3 rounded-xl bg-[#14181F] border-2 border-[#F5B738]/70 hover:bg-[#F5B738] hover:text-black text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-60 group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-amber-500/20 group-hover:bg-black/20 text-[#F5B738] group-hover:text-black flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white group-hover:text-black">
                      {shareModalTarget.mode === 'DOWNLOAD'
                        ? 'Download PDF Document'
                        : 'Share as PDF'}
                    </div>
                    <div className="text-[10px] text-slate-400 group-hover:text-black/80">
                      {isPreparingExport
                        ? 'Preparing PDF...'
                        : isGeneratingExport === 'PDF'
                        ? 'Opening Share...'
                        : shareModalTarget.mode === 'DOWNLOAD'
                        ? 'A4 Official PDF mobile mein save karein'
                        : 'WhatsApp / Android Share Sheet par PDF bhejein'}
                    </div>
                  </div>
                </div>
                {shareModalTarget.mode === 'DOWNLOAD' ? (
                  <Download className="w-4 h-4 shrink-0" />
                ) : (
                  <Share2 className="w-4 h-4 shrink-0" />
                )}
              </button>

            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: CHROME-STYLE 2-COLUMN SPLIT PRINT PREVIEW & SYSTEM PRINT     */}
      {/* =================================================================== */}
      {printPreviewState && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-0 sm:p-3 no-print">
          <div className="bg-[#202124] border border-slate-700/80 sm:rounded-2xl w-full max-w-6xl h-full sm:h-[90vh] flex flex-col md:flex-row overflow-hidden shadow-2xl">
            {/* LEFT COLUMN (~70%): Crisp Multi-Page A4 Paper Preview Area */}
            <div className="w-full md:w-[68%] lg:w-[70%] flex-1 md:flex-none bg-[#323639] flex flex-col items-center p-3 sm:p-6 overflow-y-auto relative min-h-[42vh] gap-4">
              <div className="w-full flex items-center justify-between gap-2 md:hidden shrink-0">
                <span className="text-[11px] font-bold text-slate-300 truncate">
                  {printPreviewState.title}
                </span>
                <span className="px-2 py-0.5 rounded bg-black/40 text-[10px] font-semibold text-slate-200 shrink-0">
                  A4 · {printPreviewState.previewImageUrls.length} sheet
                  {printPreviewState.previewImageUrls.length > 1 ? 's' : ''}
                </span>
              </div>

              {printPreviewState.previewImageUrls.length > 0 ? (
                printPreviewState.previewImageUrls.map((pageImgUrl, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5 w-full shrink-0">
                    <div className="bg-[#0D1118] rounded shadow-[0_14px_45px_rgba(0,0,0,0.65)] ring-1 ring-white/15 p-1.5 sm:p-2 max-w-full max-h-[62vh] md:max-h-[76vh] aspect-[210/297] flex items-center justify-center overflow-hidden">
                      <img
                        src={pageImgUrl}
                        alt={`A4 Print Preview Page ${idx + 1}`}
                        className="w-full h-full object-contain rounded-sm"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-medium text-slate-300 bg-[#202124]/90 px-3 py-0.5 rounded-full border border-slate-700/70">
                      <span>
                        Page {idx + 1} of {printPreviewState.previewImageUrls.length}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span>A4 Portrait</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center text-xs text-slate-400 px-4 my-auto">
                  A4 Preview PDF ready hai — Print / Save PDF par click karein.
                </div>
              )}
            </div>

            {/* RIGHT COLUMN (~30%): Chrome Print Settings & Actions Sidebar */}
            <div className="w-full md:w-[32%] lg:w-[30%] bg-[#202124] border-t md:border-t-0 md:border-l border-slate-700/80 flex flex-col justify-between shrink-0">
              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
                <div className="flex items-start justify-between gap-3 border-b border-slate-700/80 pb-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Printer className="w-4 h-4 text-[#8AB4F8] shrink-0" />
                      <h3 className="text-base font-bold text-white tracking-tight">Print</h3>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">
                      {printPreviewState.previewImageUrls.length} sheet
                      {printPreviewState.previewImageUrls.length > 1 ? 's' : ''} of paper ·{' '}
                      {printPreviewState.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (printPreviewState.pdfUrl) URL.revokeObjectURL(printPreviewState.pdfUrl);
                      setPrintPreviewState(null);
                    }}
                    className="boss-flat-btn w-8 h-8 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
                    aria-label="Close print preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Chrome-style Settings Summary Rows */}
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="text-slate-400 font-medium">Destination</span>
                    <div className="col-span-2 px-2.5 py-2 rounded-lg bg-[#292A2D] border border-slate-700 text-slate-100 font-semibold truncate">
                      {Capacitor.isNativePlatform()
                        ? 'Android System Printer'
                        : 'System Printer / Save as PDF'}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="text-slate-400 font-medium">Pages</span>
                    <div className="col-span-2 px-2.5 py-2 rounded-lg bg-[#292A2D] border border-slate-700 text-slate-100 font-medium">
                      All ({printPreviewState.previewImageUrls.length}{' '}
                      {printPreviewState.previewImageUrls.length > 1 ? 'pages' : 'page'})
                    </div>
                  </div>
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="text-slate-400 font-medium">Paper size</span>
                    <div className="col-span-2 px-2.5 py-2 rounded-lg bg-[#292A2D] border border-slate-700 text-slate-100 font-medium">
                      A4 (210 × 297 mm)
                    </div>
                  </div>
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="text-slate-400 font-medium">Layout</span>
                    <div className="col-span-2 px-2.5 py-2 rounded-lg bg-[#292A2D] border border-slate-700 text-slate-100 font-medium">
                      Portrait · A4 Multi-Page Fit
                    </div>
                  </div>
                </div>

                {/* Offline Save Options */}
                <div className="pt-2 border-t border-slate-700/80 space-y-2">
                  <a
                    href={printPreviewState.pdfUrl}
                    download={printPreviewState.fileName}
                    onClick={() =>
                      showSettingsToast(
                        '✅ Print-Ready A4 PDF saved! Ab kisi bhi printer app se print karein.'
                      )
                    }
                    className="boss-flat-btn w-full py-2.5 px-3 rounded-lg bg-[#292A2D] hover:bg-[#35373B] border border-slate-600/80 text-[#8AB4F8] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Save Print-Ready A4 PDF</span>
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      const urls =
                        printPreviewState.previewImageUrls.length > 0
                          ? printPreviewState.previewImageUrls
                          : [printPreviewState.previewImageUrl];
                      const filesToSave = urls.map((dataUrl, idx) =>
                        dataUrlToFile(
                          dataUrl,
                          urls.length > 1
                            ? `Quotation-Page-${idx + 1}.png`
                            : printPreviewState.pngFileName
                        )
                      );
                      await downloadFilesSequentially(filesToSave, 420);
                      showSettingsToast(
                        urls.length > 1
                          ? `✅ ${urls.length} separate A4 page images saved!`
                          : `✅ Picture (PNG) save ho gayi!`
                      );
                    }}
                    className="boss-flat-btn w-full py-2 px-3 rounded-lg bg-[#292A2D] hover:bg-[#35373B] border border-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {printPreviewState.previewImageUrls.length > 1
                        ? `Save Pictures (${printPreviewState.previewImageUrls.length} Pages PNG)`
                        : 'Save Picture (PNG)'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Bottom Chrome Action Bar */}
              <div className="p-4 border-t border-slate-700/80 bg-[#202124] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (printPreviewState.pdfUrl) URL.revokeObjectURL(printPreviewState.pdfUrl);
                    setPrintPreviewState(null);
                  }}
                  className="boss-flat-btn px-4 py-2 rounded-lg border border-slate-600 hover:bg-slate-800 text-[#8AB4F8] font-semibold text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const result = await triggerNativeOrIframePrint(
                      printPreviewState.previewImageUrls,
                      printPreviewState.title
                    );
                    if (result === 'fallback_needed') {
                      showSettingsToast(
                        'Printer app ke liye "Save Print-Ready A4 PDF" par tap karein!'
                      );
                    }
                  }}
                  className="boss-flat-btn px-5 py-2 rounded-lg bg-[#1A73E8] hover:bg-[#1B66C9] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: CLEAR / NEW QUOTATION CONFIRMATION                           */}
      {/* =================================================================== */}
      {showClearQuotationModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 overflow-y-auto no-print">
          <div className="bg-[#0C1017] border-2 border-rose-500/80 rounded-2xl max-w-md w-full p-4 sm:p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-400 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-white truncate">
                    Clear / New Quotation?
                  </h3>
                  <p className="text-[10.5px] text-slate-400 truncate">
                    Nayi quotation start karne ki confirmation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowClearQuotationModal(false)}
                className="boss-flat-btn w-7 h-7 rounded-lg bg-slate-800/80 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#14181F] border border-slate-800 text-xs text-slate-200 space-y-1.5 leading-relaxed">
              <p>
                Is action se aap ke maujooda project ke tamam items clear ho jayenge:
              </p>
              <ul className="list-disc pl-4 text-[11px] text-slate-300 space-y-0.5">
                <li>Windows ({windows.length}) aur DG Windows ({dgWindows.length})</li>
                <li>Doors, Fix, Openable &amp; Sliding ({doors.length + fixframes.length + openableWindows.length + slidingDoors.length})</li>
                <li>Extra Pieces ({projectExtras.length}) aur Client Name / Phone</li>
              </ul>
              <p className="text-[10.5px] text-emerald-300 font-semibold pt-1">
                ✓ Aap ke Rates, Formulas, Saved History aur Admin Letterhead bilkul mehfooz rahenge.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClearQuotationModal(false)}
                className="boss-flat-btn px-4 py-2 rounded-xl bg-[#14181F] border border-slate-700 text-slate-200 hover:border-slate-500 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearQuotation}
                className="boss-flat-btn px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Yes, Clear &amp; Start New</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {settingsNotice && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] sm:max-w-md px-3.5 py-2.5 rounded-xl bg-emerald-950/95 border border-emerald-400 text-emerald-100 text-xs font-bold flex items-center gap-2 shadow-2xl backdrop-blur-md no-print">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{settingsNotice}</span>
        </div>
      )}
    </div>
  );
};
