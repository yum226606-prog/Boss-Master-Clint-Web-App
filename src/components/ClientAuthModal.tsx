import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import bossLionLogoImg from '../assets/images/boss_lion_logo_1791741005749.jpg';
import {
  callSupabaseProxy,
  fetchSupabaseServerTimeMs,
  getEffectiveServerNowMs,
  supabase,
  uploadImageToUserUploadsBucket,
} from '../utils/supabaseClientConfig';
import {
  BiometricBinding,
  BossUserRole,
  buildPakPhoneOrFilterClauses,
  clearBiometricBinding,
  ClientAuthSession,
  compressImageToDataUrl,
  computeExpiredTrialCarryForward,
  enrollBiometricPasskey,
  enrollSecurityPinBinding,
  evaluateClientAccessState,
  extractAuthCallbackFromUrl,
  fetchDuplicateCheckRows,
  fetchMasterEngineConfigFromSupabase,
  findExistingAccountComboMatch,
  formatPakCnic,
  formatPakPhone,
  generateActiveSessionToken,
  generateSafeUUID,
  getClientPublicIpAddress,
  getDeviceModelName,
  getOrCreateClientDeviceId,
  getOrCreateDeviceMacFingerprint,
  getPakPhoneVariants,
  hashPasswordSha256,
  isManualLoggedOut,
  isOwnerIdentity,
  isValidImageSrc,
  loadBiometricBinding,
  loadCachedMasterEngineConfig,
  loadStoredGpsLocation,
  normalizeCnicDigits,
  normalizePhoneDigits,
  parseTimestampMs,
  performCleanSupabaseAndStorageSignOut,
  queryUsersAndClientUsersByOrFilter,
  requestMandatoryGpsLocation,
  resolveUserRole,
  sanitizeImageUrl,
  saveActiveSessionToken,
  saveAuthSession,
  saveBiometricBinding,
  sendSupabaseEmailOtp,
  setManualLoggedOut,
  sortRowsByLatestTimestamp,
  StoredGpsLocation,
  stripPhoneWhitespaceAndDashes,
  syncEmailOtpVerifiedStatus,
  syncGpsToSupabaseUser,
  syncUserPasswordAndOtpToCloud,
  getTrialDurationMs,
  verifyBiometricPasskey,
  verifySupabaseEmailOtp,
} from '../utils/adminApiConfig';

function isRowDeviceResetOrEmpty(row: any): boolean {
  if (!row || typeof row !== 'object') return false;
  const d = String(row.device_id ?? row.deviceId ?? '').trim();
  return !d || d.toLowerCase() === 'null' || d.toLowerCase() === 'undefined' || d.startsWith('RESET_');
}

function buildRowPatchFilter(row: any, fallbackFilter = ''): string {
  if (!row || typeof row !== 'object') return fallbackFilter;
  const rid = String(row.id || '').trim();
  if (rid) return `id=eq.${encodeURIComponent(rid)}`;
  const rdev = String(row.device_id || '').trim();
  if (rdev) return `device_id=eq.${encodeURIComponent(rdev)}`;
  const remail = String(row.email || '').trim().toLowerCase();
  if (remail && remail.includes('@')) return `email=ilike.${encodeURIComponent(remail)}`;
  const rphone = String(row.phone || '').trim();
  if (rphone) return `phone=eq.${encodeURIComponent(rphone)}`;
  return fallbackFilter;
}

function validateCnicPhotoFile(file: File): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const failMsg = 'Please upload a valid, non-blank CNIC photo (min 200x200px).';
    const isImageMime =
      !file.type || file.type.toLowerCase().startsWith('image/');
    if (!isImageMime || file.size < 1024) {
      resolve({ ok: false, error: failMsg });
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => resolve({ ok: false, error: failMsg });
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        resolve({ ok: false, error: failMsg });
        return;
      }
      const img = new Image();
      img.onerror = () => resolve({ ok: false, error: failMsg });
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width || 0;
          const h = img.naturalHeight || img.height || 0;
          if (w < 200 || h < 200) {
            resolve({
              ok: false,
              error: 'Photo bohot chhoti hai (< 200px). Baraye meharbani wazeh CNIC photo select karein.',
            });
            return;
          }
          // Flexible check: allow zoomed-out CNIC, tilted angles, hands/table in frame; only reject completely blank/solid images
          const sampleW = 64;
          const sampleH = 64;
          const canvas = document.createElement('canvas');
          canvas.width = sampleW;
          canvas.height = sampleH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ ok: true });
            return;
          }
          ctx.drawImage(img, 0, 0, sampleW, sampleH);
          const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
          const count = sampleW * sampleH;
          const lum = new Float32Array(count);
          let sum = 0;
          let minL = 255;
          let maxL = 0;
          for (let i = 0; i < count; i++) {
            const idx = i * 4;
            const y =
              0.299 * data[idx] +
              0.587 * data[idx + 1] +
              0.114 * data[idx + 2];
            lum[i] = y;
            sum += y;
            if (y < minL) minL = y;
            if (y > maxL) maxL = y;
          }
          const mean = sum / count;
          let sqDiff = 0;
          for (let i = 0; i < count; i++) {
            const d = lum[i] - mean;
            sqDiff += d * d;
          }
          const stddev = Math.sqrt(sqDiff / count);
          if (maxL - minL < 12 || stddev < 4) {
            resolve({
              ok: false,
              error: 'Yeh photo bilkul blank / khali lag rahi hai. Dobara CNIC photo upload karein.',
            });
            return;
          }
          resolve({ ok: true });
        } catch {
          resolve({ ok: false, error: failMsg });
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

const PENDING_REG_DRAFT_KEY = 'boss_pending_reg_draft_v1';

function generateSixDigitOtp(): string {
  try {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return String(100000 + (buf[0] % 900000));
    }
  } catch {
    // fallback below
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

function maskEmailForDisplay(email: string): string {
  const clean = email.trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 1) return clean;
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx);
  if (local.length <= 2) return `${local[0]}***${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}${domain}`;
}

const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

interface ClientAuthModalProps {
  clientDeviceId: string;
  onAuthenticated: (session: ClientAuthSession) => void;
  externalNotice?: string | null;
  mainLogoUrl?: string;
}

export const ClientAuthModal: React.FC<ClientAuthModalProps> = ({
  clientDeviceId,
  onAuthenticated,
  externalNotice,
  mainLogoUrl,
}) => {
  const [activeTab, setActiveTab] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(externalNotice || null);
  const [showSwitchToRegisterHint, setShowSwitchToRegisterHint] = useState(false);
  const [showSwitchToLoginHint, setShowSwitchToLoginHint] = useState(false);

  // Login State
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isBiometricLoggingIn, setIsBiometricLoggingIn] = useState(false);
  const [biometricBinding, setBiometricBinding] = useState<BiometricBinding | null>(() => {
    const loaded = loadBiometricBinding();
    if (loaded && (loaded.mode === 'DEVICE_KEY' || loaded.credentialId?.startsWith('DEVBIO-'))) {
      clearBiometricBinding();
      return null;
    }
    return loaded;
  });
  const [headerLogoFailed, setHeaderLogoFailed] = useState(false);
  const [pinModalState, setPinModalState] = useState<{
    mode: 'SETUP' | 'VERIFY';
    pin: string;
    confirmPin: string;
    error: string | null;
    identifier: string;
    userName: string;
    deviceId: string;
    email: string;
    phone: string;
    cnic: string;
  } | null>(null);

  useEffect(() => {
    setHeaderLogoFailed(false);
  }, [mainLogoUrl]);

  // Google OAuth State
  const [isGoogleAuthenticating, setIsGoogleAuthenticating] = useState(false);
  const processedGoogleUserIdRef = useRef<string | null>(null);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<any | null>(null);
  const [googleProfileStep, setGoogleProfileStep] = useState<{
    supaUser: any;
    email: string;
    name: string;
    activeDeviceId: string;
    macAddress: string;
    deviceModel: string;
    publicIp: string;
    masterCfg: Record<string, any>;
    gps: StoredGpsLocation | null;
    serverNowMs: number;
    existingMatch?: {
      matchedUser: any;
      matchedClientUser: any;
      matchedSub: any;
      matchedUac: any;
    } | null;
    priorTrialCarryForward?: {
      matchedRows: any[];
      isSelfDeletedMatch: boolean;
      matchedLabels: string[];
    } | null;
  } | null>(null);
  const [gpName, setGpName] = useState('');
  const [gpPhone, setGpPhone] = useState('');
  const [gpCompany, setGpCompany] = useState('');
  const [gpCnic, setGpCnic] = useState('');
  const [gpAddress, setGpAddress] = useState('');
  const [gpCnicFront, setGpCnicFront] = useState('');
  const [gpCnicBack, setGpCnicBack] = useState('');
  const [isCompressingGpPhoto, setIsCompressingGpPhoto] = useState<'FRONT' | 'BACK' | null>(null);
  const [isSavingGoogleProfile, setIsSavingGoogleProfile] = useState(false);

  // Mandatory GPS Location State for New Account Creation
  const [liveGps, setLiveGps] = useState<StoredGpsLocation | null>(() => loadStoredGpsLocation());
  const [gpsStatus, setGpsStatus] = useState<'IDLE' | 'CHECKING' | 'READY' | 'ERROR'>(() =>
    loadStoredGpsLocation() ? 'READY' : 'IDLE'
  );
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string>('');

  // Create Account State
  const [regName, setRegName] = useState('');
  const [regCompany, setRegCompany] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regCnic, setRegCnic] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordHash, setRegPasswordHash] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [cnicFrontPhoto, setCnicFrontPhoto] = useState('');
  const [cnicBackPhoto, setCnicBackPhoto] = useState('');
  const [selfiePhoto, setSelfiePhoto] = useState('');
  const [shopPhoto, setShopPhoto] = useState('');
  const [isCompressingPhoto, setIsCompressingPhoto] = useState<
    'FRONT' | 'BACK' | 'SELFIE' | 'SHOP' | null
  >(null);

  // Email OTP Step State (NEVER render/display OTP code on screen)
  const [regStep, setRegStep] = useState<'FORM' | 'OTP'>('FORM');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingAndCreating, setIsVerifyingAndCreating] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [resendCooldownSec, setResendCooldownSec] = useState<number>(0);
  const [otpPriorTrialCarryForward, setOtpPriorTrialCarryForward] = useState<{
    matchedRows: any[];
    isSelfDeletedMatch: boolean;
    matchedLabels: string[];
  } | null>(null);

  // Forgot Password / Admin Force Password Reset Modal State
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const [fpForceResetMode, setFpForceResetMode] = useState(false);
  const [fpStep, setFpStep] = useState<'IDENTIFY' | 'OTP' | 'NEW_PASSWORD'>('IDENTIFY');
  const [fpIdentifier, setFpIdentifier] = useState('');
  const [fpOtpInput, setFpOtpInput] = useState('');
  const [fpNewPassword, setFpNewPassword] = useState('');
  const [fpConfirmPassword, setFpConfirmPassword] = useState('');
  const [showFpNewPassword, setShowFpNewPassword] = useState(false);
  const [showFpConfirmPassword, setShowFpConfirmPassword] = useState(false);
  const [fpError, setFpError] = useState<string | null>(null);
  const [fpInfo, setFpInfo] = useState<string | null>(null);
  const [isFpLoading, setIsFpLoading] = useState(false);
  const [fpResendCooldownSec, setFpResendCooldownSec] = useState<number>(0);
  const [fpMatchedAccount, setFpMatchedAccount] = useState<{
    matchedUser: any | null;
    matchedClientUser: any | null;
    email: string;
    phone: string;
    name: string;
    deviceId: string;
    userFilter: string;
    clientUserFilter: string;
  } | null>(null);
  const isForgotPasswordInProgressRef = useRef(false);

  useEffect(() => {
    isForgotPasswordInProgressRef.current = showForgotPasswordModal;
  }, [showForgotPasswordModal]);

  useEffect(() => {
    if (fpResendCooldownSec <= 0) return;
    const t = setInterval(() => {
      setFpResendCooldownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [fpResendCooldownSec]);

  const ensureMandatoryGpsForNewAccount = async (
    showErrorBanner = true
  ): Promise<StoredGpsLocation | null> => {
    setGpsStatus('CHECKING');
    const res = await requestMandatoryGpsLocation();
    if (res.ok && res.gps) {
      setLiveGps(res.gps);
      setGpsStatus('READY');
      setGpsStatusMsg(res.message);
      return res.gps;
    }
    setLiveGps(null);
    setGpsStatus('ERROR');
    setGpsStatusMsg(res.message);
    if (showErrorBanner) {
      setErrorMsg(res.message);
    }
    return null;
  };

  useEffect(() => {
    if (activeTab === 'REGISTER') {
      ensureMandatoryGpsForNewAccount(false);
    }
  }, [activeTab]);

  useEffect(() => {
    if (externalNotice) {
      setInfoMsg(externalNotice);
    }
  }, [externalNotice]);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const t = setInterval(() => {
      setResendCooldownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldownSec]);

  // Prevent Escape key from dismissing startup auth modal (closes Forgot Password sub-modal if open)
  useEffect(() => {
    const blockEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (isForgotPasswordInProgressRef.current) {
          setShowForgotPasswordModal(false);
        }
      }
    };
    window.addEventListener('keydown', blockEscape, true);
    return () => window.removeEventListener('keydown', blockEscape, true);
  }, []);

  // Shared helper: Log user directly into an existing matched record (NO new account, NO new free trial, trial_used = true)
  const loginIntoMatchedExistingRecord = async (params: {
    matchedUser: any | null;
    matchedClientUser?: any | null;
    matchedSub: any | null;
    matchedUac: any | null;
    usersList: any[];
    clientUsersList?: any[];
    subsList: any[];
    masterCfg: Record<string, any>;
    publicIp: string;
    macAddress: string;
    deviceModel: string;
    gps: ReturnType<typeof loadStoredGpsLocation>;
    serverNowMs: number;
    fallbackName?: string;
    fallbackEmail?: string;
    fallbackPhone?: string;
    fallbackCnic?: string;
    fallbackAddress?: string;
  }): Promise<boolean> => {
    const {
      matchedUser,
      matchedClientUser = null,
      matchedSub,
      matchedUac,
      usersList,
      clientUsersList = [],
      subsList,
      masterCfg,
      publicIp,
      macAddress,
      deviceModel,
      gps,
      serverNowMs,
      fallbackName = 'Valued Client',
      fallbackEmail = '',
      fallbackPhone = '',
      fallbackCnic = '',
      fallbackAddress = '',
    } = params;

    const now = serverNowMs > 0 ? serverNowMs : getEffectiveServerNowMs() || Date.now();
    const nowIso = new Date(now).toISOString();
    const activeDeviceId = clientDeviceId || getOrCreateClientDeviceId();

    const resolvedEmail = String(
      matchedUser?.email ||
        matchedClientUser?.email ||
        matchedSub?.email ||
        matchedUac?.email ||
        fallbackEmail
    )
      .trim()
      .toLowerCase();
    const resolvedPhone = String(
      matchedUser?.phone ||
        matchedClientUser?.phone ||
        matchedSub?.phone ||
        matchedUac?.phone ||
        fallbackPhone
    ).trim();
    const resolvedCnic = String(
      matchedUser?.cnic ||
        matchedClientUser?.cnic ||
        matchedSub?.cnic ||
        matchedUac?.cnic ||
        fallbackCnic
    ).trim();
    const resolvedName = String(
      matchedUser?.name ||
        matchedClientUser?.name ||
        matchedSub?.user_name ||
        matchedUac?.name ||
        fallbackName
    ).trim();

    const resolvedRole: BossUserRole = resolveUserRole({
      email: resolvedEmail,
      phone: resolvedPhone,
      cnic: resolvedCnic,
      matchedUser,
      matchedClientUser,
      matchedSub,
      matchedUac,
      masterCfg,
    });
    const isOwner = resolvedRole === 'OWNER';

    const devCandidates = [
      matchedUser?.device_id,
      matchedClientUser?.device_id,
      matchedSub?.device_id,
      matchedUac?.device_id,
      matchedUac?.deviceId,
    ]
      .map((d) => String(d || '').trim())
      .filter((d) => Boolean(d) && d.toLowerCase() !== 'null' && d.toLowerCase() !== 'undefined');
    const resetDevId = devCandidates.find((d) => d.startsWith('RESET_')) || '';
    const existingMatchedRows = [matchedUser, matchedClientUser, matchedSub, matchedUac].filter(Boolean);
    const isUnboundOrReset =
      Boolean(resetDevId) ||
      devCandidates.length === 0 ||
      existingMatchedRows.some(isRowDeviceResetOrEmpty);
    const cloudDevId = resetDevId || devCandidates[0] || '';
    const effectiveDeviceId = isOwner
      ? cloudDevId && !cloudDevId.startsWith('RESET_')
        ? cloudDevId
        : activeDeviceId
      : isUnboundOrReset
      ? activeDeviceId
      : cloudDevId;

    const latestForceLogoutTs = Math.max(
      parseTimestampMs(matchedUser?.force_logout_at),
      parseTimestampMs(matchedUser?.forced_logout_at),
      parseTimestampMs(matchedClientUser?.force_logout_at),
      parseTimestampMs(matchedClientUser?.forced_logout_at),
      parseTimestampMs(matchedSub?.force_logout_at),
      parseTimestampMs(matchedSub?.forced_logout_at),
      parseTimestampMs(matchedUac?.force_logout_at),
      parseTimestampMs(matchedUac?.forced_logout_at)
    );
    const safeLoginNow = Math.max(now, latestForceLogoutTs > 0 ? latestForceLogoutTs + 1000 : 0);

    const sessionToken = generateActiveSessionToken();

    const preEval = evaluateClientAccessState({
      session: {
        verified: true,
        deviceId: effectiveDeviceId,
        userId: String(matchedUser?.id || matchedClientUser?.id || effectiveDeviceId),
        name: resolvedName,
        phone: resolvedPhone,
        email: resolvedEmail,
        cnic: resolvedCnic,
        shopAddress: String(
          matchedUser?.shop_address ||
            matchedClientUser?.shop_address ||
            matchedUac?.shop_address ||
            fallbackAddress
        ),
        loggedInAt: safeLoginNow,
        activeSessionToken: sessionToken,
        userRole: resolvedRole,
      },
      clientDeviceId: effectiveDeviceId,
      clientIpAddress: publicIp,
      clientMacAddress: macAddress,
      usersList,
      clientUsersList,
      subsList,
      masterCfg,
      serverNowMs: now,
    });

    if (!isOwner && preEval.status === 'BLOCKED') {
      await performCleanSupabaseAndStorageSignOut(true).catch(() => {});
      setErrorMsg(`Account Blocked: ${preEval.reason || 'Suspended by Master Admin'}`);
      setInfoMsg(null);
      return false;
    }
    if (!isOwner && preEval.accountRemovedByAdmin) {
      await performCleanSupabaseAndStorageSignOut(true).catch(() => {});
      setErrorMsg(preEval.accountRemovedReason || 'Your account was removed by Admin. Please register again.');
      setInfoMsg(null);
      setShowSwitchToRegisterHint(true);
      return false;
    }

    const ownerVipFields = isOwner
      ? {
          is_activated: true,
          is_lifetime: true,
          is_blocked: false,
          block_reason: '',
          account_status: 'ACTIVE',
          status: 'ACTIVE',
          subscription_tier: 'LIFETIME_VIP',
          package_name: 'Lifetime Free VIP Package',
        }
      : {};

    const fallbackIdentityFilter = resolvedEmail
      ? `email=ilike.${encodeURIComponent(resolvedEmail)}`
      : resolvedPhone
      ? `phone=eq.${encodeURIComponent(resolvedPhone)}`
      : '';

    const userFilter = buildRowPatchFilter(matchedUser, fallbackIdentityFilter);
    const clientUserFilter = buildRowPatchFilter(matchedClientUser, fallbackIdentityFilter || userFilter);
    const subFilter = buildRowPatchFilter(matchedSub, fallbackIdentityFilter || userFilter);

    const shouldRebindDevice = Boolean(isUnboundOrReset && (!isOwner || resetDevId || !cloudDevId));

    // Mark trial_used = true, refresh telemetry, bind current device_id if reset/empty, & save active_session_token
    const networkTelemetry = {
      ...(publicIp ? { ip_address: publicIp, last_ip: publicIp } : {}),
      mac_address: macAddress,
    };

    const telemetryPatch: Record<string, any> = {
      trial_used: true,
      is_registered: true,
      is_online: true,
      active_session_token: sessionToken,
      force_logout_at: null,
      forced_logout_at: null,
      last_seen: nowIso,
      last_cloud_sync: now,
      ...networkTelemetry,
      device_model: deviceModel,
      fingerprint_enabled: true,
      ...ownerVipFields,
      ...(shouldRebindDevice ? { device_id: effectiveDeviceId, user_id: effectiveDeviceId } : {}),
      ...(gps
        ? { latitude: gps.latitude, longitude: gps.longitude, location_url: gps.locationUrl }
        : {}),
    };

    const subPatch: Record<string, any> = {
      trial_used: true,
      ...networkTelemetry,
      ...ownerVipFields,
      ...(shouldRebindDevice ? { device_id: effectiveDeviceId } : {}),
      updated_at: nowIso,
      last_updated: now,
    };

    saveActiveSessionToken(sessionToken);
    setManualLoggedOut(false);

    await Promise.all([
      userFilter
        ? callSupabaseProxy({
            table: 'users',
            method: 'PATCH',
            query: userFilter,
            payload: telemetryPatch,
            timeoutMs: 7000,
          })
        : Promise.resolve(null),
      clientUserFilter
        ? callSupabaseProxy({
            table: 'client_users',
            method: 'PATCH',
            query: clientUserFilter,
            payload: {
              active_session_token: sessionToken,
              force_logout_at: null,
              forced_logout_at: null,
              is_online: true,
              last_seen: nowIso,
              ...networkTelemetry,
              device_model: deviceModel,
              fingerprint_enabled: true,
              ...(shouldRebindDevice ? { device_id: effectiveDeviceId } : {}),
            },
            timeoutMs: 7000,
          })
        : Promise.resolve(null),
      subFilter
        ? callSupabaseProxy({
            table: 'subscriptions',
            method: 'PATCH',
            query: subFilter,
            payload: subPatch,
            timeoutMs: 7000,
          })
        : Promise.resolve(null),
    ]).catch(() => {});

    const trialStart =
      [
        matchedSub?.trial_start_ms,
        matchedSub?.trial_start_time,
        matchedUser?.trial_start,
        matchedUser?.trial_start_time,
        matchedClientUser?.trial_start,
        matchedClientUser?.trial_start_time,
        matchedUser?.registered_at_epoch_ms,
        matchedUser?.created_at,
        matchedSub?.created_at,
        matchedUac?.trial_start_time,
      ]
        .map(parseTimestampMs)
        .find((t) => t > 0) || now;

    const cloudExpiry = isOwner
      ? 0
      : Math.max(
          0,
          ...[
            matchedSub?.activated_until_ms,
            matchedSub?.activated_until,
            matchedSub?.subscription_expiry,
            matchedSub?.expiry_date,
            matchedSub?.expires_at,
            matchedSub?.trial_expires_at,
            matchedUser?.activated_until_ms,
            matchedUser?.activated_until,
            matchedUser?.subscription_expiry,
            matchedUser?.expiry_date,
            matchedUser?.expires_at,
            matchedUser?.trial_end,
            matchedClientUser?.activated_until_ms,
            matchedClientUser?.activated_until,
            matchedClientUser?.subscription_expiry,
            matchedClientUser?.expiry_date,
            matchedClientUser?.expires_at,
            matchedUac?.subscription_expiry,
            matchedUac?.expiry_date,
            matchedUac?.subscriptionExpiresAt,
            matchedUac?.activatedUntil,
            matchedUac?.activated_until,
          ].map(parseTimestampMs)
        );

    const session: ClientAuthSession = {
      verified: true,
      deviceId: effectiveDeviceId,
      userId: String(
        matchedUser?.id ||
          matchedClientUser?.id ||
          matchedUser?.user_id ||
          matchedClientUser?.user_id ||
          effectiveDeviceId
      ),
      name: resolvedName,
      phone: resolvedPhone,
      email: resolvedEmail,
      cnic: resolvedCnic,
      shopAddress: String(
        matchedUser?.shop_address ||
          matchedClientUser?.shop_address ||
          matchedUac?.shop_address ||
          fallbackAddress
      ),
      companyName: String(
        matchedUser?.company_name ||
          matchedClientUser?.company_name ||
          (isOwner ? 'BOSS ALUMINIUM & GLASS' : '')
      ),
      selfieUrl: sanitizeImageUrl(matchedUser?.selfie_url),
      shopPhotoUrl: sanitizeImageUrl(matchedUser?.shop_photo_url),
      cnicFrontUrl: sanitizeImageUrl(
        matchedUser?.cnic_front_url ||
          matchedUser?.cnic_front ||
          matchedClientUser?.cnic_front_url ||
          matchedClientUser?.cnic_front ||
          matchedSub?.cnic_front_url ||
          matchedSub?.cnic_front ||
          ''
      ),
      cnicBackUrl: sanitizeImageUrl(
        matchedUser?.cnic_back_url ||
          matchedUser?.cnic_back ||
          matchedClientUser?.cnic_back_url ||
          matchedClientUser?.cnic_back ||
          matchedSub?.cnic_back_url ||
          matchedSub?.cnic_back ||
          ''
      ),
      loggedInAt: safeLoginNow,
      trialStartTime: trialStart,
      trialExpiresAt: isOwner
        ? 0
        : preEval.isExpired && preEval.expiresAt
        ? preEval.expiresAt
        : cloudExpiry > 0
        ? Math.max(cloudExpiry, trialStart + getTrialDurationMs(masterCfg))
        : trialStart + getTrialDurationMs(masterCfg),
      activeSessionToken: sessionToken,
      userRole: resolvedRole,
      ...(isOwner
        ? {
            isLifetimeFree: true,
            isActivated: true,
            packagePlan: 'LIFETIME_VIP',
            isBlocked: false,
          }
        : {}),
    };

    try {
      localStorage.removeItem(PENDING_REG_DRAFT_KEY);
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    saveAuthSession(session);
    onAuthenticated(session);
    return true;
  };

  // =========================================================================
  // RULE 1: HANDLE RETURN FROM GOOGLE OAUTH (AUTO-VERIFIED ACCOUNT / LOGIN)
  // =========================================================================
  const finalizeGoogleOAuthUser = async (supaUser: any, forceRetry = false) => {
    const gEmail = String(supaUser?.email || '').trim().toLowerCase();
    if (!gEmail) return;
    if (!forceRetry && processedGoogleUserIdRef.current === `${supaUser.id || gEmail}`) return;
    processedGoogleUserIdRef.current = `${supaUser.id || gEmail}`;

    const gName =
      String(
        supaUser?.user_metadata?.full_name ||
          supaUser?.user_metadata?.name ||
          gEmail.split('@')[0] ||
          'Valued Client'
      ).trim() || 'Valued Client';

    setIsGoogleAuthenticating(true);
    setErrorMsg(null);
    setInfoMsg(`Google Account (${gEmail}) verify ho raha hai...`);

    try {
      const activeDeviceId = clientDeviceId || getOrCreateClientDeviceId();
      const macAddress = getOrCreateDeviceMacFingerprint();
      const deviceModel = getDeviceModelName();

      // Fast lightweight duplicate/existence projection (never pulls heavy base64 CNIC photos)
      const [usersDupRes, clientUsersDupRes, subsDupRes, masterCfg, publicIp, serverNowMs] =
        await Promise.all([
          fetchDuplicateCheckRows('users', 8000),
          fetchDuplicateCheckRows('client_users', 8000),
          fetchDuplicateCheckRows('subscriptions', 8000),
          fetchMasterEngineConfigFromSupabase(),
          getClientPublicIpAddress(),
          fetchSupabaseServerTimeMs(),
        ]);

      if (!usersDupRes.ok && !clientUsersDupRes.ok) {
        setErrorMsg(
          `Database connection error (${usersDupRes.error || clientUsersDupRes.error || 'Supabase unreachable'}). Internet check karein.`
        );
        setInfoMsg(null);
        return;
      }

      const usersList = usersDupRes.rows;
      const clientUsersList = clientUsersDupRes.rows;
      const subsList = subsDupRes.rows;
      const uacList = Array.isArray(masterCfg?.userAccessControl)
        ? masterCfg.userAccessControl
        : Object.values(masterCfg?.userAccessControl || {});

      const isOwner = isOwnerIdentity({ email: gEmail, masterCfg });

      // 1) Check if this Google email already belongs to an existing account (Login — GPS optional)
      const emailMatch = findExistingAccountComboMatch({
        email: gEmail,
        usersList,
        clientUsersList,
        subsList,
        uacList,
        identityOnly: true,
      });

      if (
        emailMatch.matchedUser ||
        emailMatch.matchedClientUser ||
        emailMatch.matchedSub ||
        emailMatch.matchedUac
      ) {
        // Fetch targeted full rows for the matched user before logging in
        const [fullU, fullCu, fullSub] = await Promise.all([
          callSupabaseProxy({
            table: 'users',
            method: 'GET',
            query: `email=ilike.${encodeURIComponent(gEmail)}&select=*&limit=5`,
            timeoutMs: 7000,
          }),
          callSupabaseProxy({
            table: 'client_users',
            method: 'GET',
            query: `email=ilike.${encodeURIComponent(gEmail)}&select=*&limit=5`,
            timeoutMs: 7000,
          }),
          callSupabaseProxy({
            table: 'subscriptions',
            method: 'GET',
            query: `email=ilike.${encodeURIComponent(gEmail)}&select=*&limit=5`,
            timeoutMs: 7000,
          }),
        ]);
        const fullMatchedUser =
          (Array.isArray(fullU.data) && fullU.data[0]) || emailMatch.matchedUser;
        const fullMatchedClientUser =
          (Array.isArray(fullCu.data) && fullCu.data[0]) || emailMatch.matchedClientUser;
        const fullMatchedSub =
          (Array.isArray(fullSub.data) && fullSub.data[0]) || emailMatch.matchedSub;

        setPendingGoogleUser(null);

        const existingPhoneDigits = normalizePhoneDigits(
          String(
            fullMatchedUser?.phone ||
              fullMatchedClientUser?.phone ||
              fullMatchedSub?.phone ||
              ''
          )
        );
        const existingCnicDigits = normalizeCnicDigits(
          String(
            fullMatchedUser?.cnic ||
              fullMatchedClientUser?.cnic ||
              fullMatchedSub?.cnic ||
              ''
          )
        );
        const existingFront = String(
          fullMatchedUser?.cnic_front_url ||
            fullMatchedUser?.cnic_front ||
            fullMatchedClientUser?.cnic_front_url ||
            fullMatchedClientUser?.cnic_front ||
            fullMatchedSub?.cnic_front_url ||
            fullMatchedSub?.cnic_front ||
            ''
        ).trim();
        const existingBack = String(
          fullMatchedUser?.cnic_back_url ||
            fullMatchedUser?.cnic_back ||
            fullMatchedClientUser?.cnic_back_url ||
            fullMatchedClientUser?.cnic_back ||
            fullMatchedSub?.cnic_back_url ||
            fullMatchedSub?.cnic_back ||
            ''
        ).trim();

        const matchedAllRows = [fullMatchedUser, fullMatchedClientUser, fullMatchedSub].filter(Boolean);
        const isMatchedSelfDeleted =
          !isOwner &&
          matchedAllRows.some(
            (r: any) =>
              r?.is_self_deleted === true ||
              String(r?.is_self_deleted || '').toLowerCase() === 'true' ||
              String(r?.account_status || r?.status || '').trim().toUpperCase() === 'SELF_DELETED'
          );
        const isMatchedAdminDeleted =
          !isOwner &&
          matchedAllRows.some(
            (r: any) =>
              r?.is_deleted === true ||
              String(r?.is_deleted || '').toLowerCase() === 'true' ||
              ['DELETED', 'REMOVED'].includes(String(r?.account_status || r?.status || '').trim().toUpperCase())
          );

        if (isMatchedAdminDeleted) {
          // Admin deleted this account — allow fresh Google signup WITHOUT a new free trial
          const resolvedGpsAddress = loadStoredGpsLocation()?.address || '';
          setGpName(gName);
          setGpPhone('');
          setGpCompany(`${gName} Aluminium & Glass`);
          setGpCnic('');
          setGpAddress(resolvedGpsAddress);
          setGpCnicFront('');
          setGpCnicBack('');
          setInfoMsg('Pichhla account Admin ki janib se remove hua tha — dubara register karein (Trial carry-forward).');
          setErrorMsg(null);
          setGoogleProfileStep({
            supaUser,
            email: gEmail,
            name: gName,
            activeDeviceId,
            macAddress,
            deviceModel,
            publicIp,
            masterCfg,
            gps: loadStoredGpsLocation(),
            serverNowMs,
            existingMatch: null,
            priorTrialCarryForward: {
              matchedRows: matchedAllRows,
              isSelfDeletedMatch: false,
              matchedLabels: ['EMAIL'],
            },
          });
          return;
        }

        if (
          !isOwner &&
          (existingPhoneDigits.length < 10 ||
            existingCnicDigits.length !== 13 ||
            !isValidImageSrc(existingFront) ||
            !isValidImageSrc(existingBack))
        ) {
          const existingBlocked =
            String(fullMatchedUser?.account_status || fullMatchedUser?.status || '')
              .trim()
              .toUpperCase() === 'BLOCKED' || Boolean(fullMatchedUser?.is_blocked);
          if (existingBlocked) {
            await performCleanSupabaseAndStorageSignOut(true).catch(() => {});
            setErrorMsg(
              `Account Blocked: ${fullMatchedUser?.block_reason || 'Suspended by Master Admin'}`
            );
            setInfoMsg(null);
            return;
          }

          const prefillName = String(
            fullMatchedUser?.name || fullMatchedClientUser?.name || gName
          ).trim();
          const prefillCompany = String(
            fullMatchedUser?.company_name ||
              fullMatchedClientUser?.company_name ||
              `${prefillName} Aluminium & Glass`
          ).trim();
          const prefillPhone = String(
            fullMatchedUser?.phone ||
              fullMatchedClientUser?.phone ||
              fullMatchedSub?.phone ||
              ''
          ).trim();
          const prefillCnic = String(
            fullMatchedUser?.cnic ||
              fullMatchedClientUser?.cnic ||
              fullMatchedSub?.cnic ||
              ''
          ).trim();
          const prefillAddr = String(
            fullMatchedUser?.shop_address || fullMatchedClientUser?.shop_address || ''
          ).trim();

          setGpName(prefillName);
          setGpPhone(prefillPhone);
          setGpCompany(prefillCompany);
          setGpCnic(prefillCnic);
          setGpAddress(prefillAddr);
          setGpCnicFront(sanitizeImageUrl(existingFront));
          setGpCnicBack(sanitizeImageUrl(existingBack));
          setInfoMsg(null);
          setErrorMsg(null);
          setGoogleProfileStep({
            supaUser,
            email: gEmail,
            name: prefillName,
            activeDeviceId,
            macAddress,
            deviceModel,
            publicIp,
            masterCfg,
            gps: loadStoredGpsLocation(),
            serverNowMs,
            existingMatch: {
              matchedUser: fullMatchedUser,
              matchedClientUser: fullMatchedClientUser,
              matchedSub: fullMatchedSub,
              matchedUac: emailMatch.matchedUac,
            },
            priorTrialCarryForward: isMatchedSelfDeleted
              ? {
                  matchedRows: matchedAllRows,
                  isSelfDeletedMatch: true,
                  matchedLabels: ['SELF_DELETED'],
                }
              : null,
          });
          return;
        }

        if (isMatchedSelfDeleted) {
          // Carry forward expired trial status cleanly when a SELF_DELETED user re-enters via Google Sign-In
          const nowCarry = serverNowMs > 0 ? serverNowMs : getEffectiveServerNowMs() || Date.now();
          const carry = computeExpiredTrialCarryForward(
            matchedAllRows,
            getTrialDurationMs(masterCfg),
            nowCarry
          );
          const carryPatch = {
            is_self_deleted: false,
            is_deleted: false,
            trial_used: true,
            account_status: 'EXPIRED',
            status: 'EXPIRED',
            is_activated: false,
            is_lifetime: false,
            trial_start: carry.trialStartIso,
            trial_start_time: carry.trialStartTime,
            trial_end: carry.trialEndIso,
            activated_until: carry.trialExpiresAt,
            activated_until_ms: carry.trialExpiresAt,
            subscription_expiry: carry.trialExpiresAt,
          };
          const uF = buildRowPatchFilter(fullMatchedUser, `email=ilike.${encodeURIComponent(gEmail)}`);
          const cuF = buildRowPatchFilter(fullMatchedClientUser, `email=ilike.${encodeURIComponent(gEmail)}`);
          const sF = buildRowPatchFilter(fullMatchedSub, `email=ilike.${encodeURIComponent(gEmail)}`);
          await Promise.all([
            fullMatchedUser
              ? callSupabaseProxy({ table: 'users', method: 'PATCH', query: uF, payload: carryPatch, timeoutMs: 7000 }).catch(() => null)
              : Promise.resolve(null),
            fullMatchedClientUser
              ? callSupabaseProxy({ table: 'client_users', method: 'PATCH', query: cuF, payload: carryPatch, timeoutMs: 7000 }).catch(() => null)
              : Promise.resolve(null),
            fullMatchedSub
              ? callSupabaseProxy({ table: 'subscriptions', method: 'PATCH', query: sF, payload: carryPatch, timeoutMs: 7000 }).catch(() => null)
              : Promise.resolve(null),
          ]);
          if (fullMatchedUser) Object.assign(fullMatchedUser, carryPatch);
          if (fullMatchedClientUser) Object.assign(fullMatchedClientUser, carryPatch);
          if (fullMatchedSub) Object.assign(fullMatchedSub, carryPatch);
        }

        await loginIntoMatchedExistingRecord({
          matchedUser: fullMatchedUser,
          matchedClientUser: fullMatchedClientUser,
          matchedSub: fullMatchedSub,
          matchedUac: emailMatch.matchedUac,
          usersList: fullMatchedUser ? [fullMatchedUser] : usersList,
          clientUsersList: fullMatchedClientUser ? [fullMatchedClientUser] : clientUsersList,
          subsList: fullMatchedSub ? [fullMatchedSub] : subsList,
          masterCfg,
          publicIp,
          macAddress,
          deviceModel,
          gps: loadStoredGpsLocation(),
          serverNowMs,
          fallbackName: gName,
          fallbackEmail: gEmail,
        });
        return;
      }

      // 2) For new Google signup: detect existing / SELF_DELETED records by Device ID, MAC, or Email to carry forward expired trial (NO repeat Free Trial)
      const deviceComboMatch = findExistingAccountComboMatch({
        email: gEmail,
        deviceId: activeDeviceId,
        ipAddress: publicIp,
        macAddress,
        usersList,
        clientUsersList,
        subsList,
        uacList,
        identityOnly: isOwner,
      });

      const hasDevicePriorMatch = Boolean(
        !isOwner &&
          !deviceComboMatch.allowMultiAccount &&
          (deviceComboMatch.matchedUser ||
            deviceComboMatch.matchedClientUser ||
            deviceComboMatch.matchedSub ||
            deviceComboMatch.matchedUac ||
            deviceComboMatch.hasPriorTrialOrAccount)
      );

      // 3) Auto-detect GPS location non-blockingly for new Google account
      let gps = loadStoredGpsLocation();
      if (!isOwner) {
        const gpsRes = await requestMandatoryGpsLocation();
        if (gpsRes.gps) {
          gps = gpsRes.gps;
          setLiveGps(gps);
          setGpsStatus('READY');
          setGpsStatusMsg(gpsRes.message);
        }
      }
      setPendingGoogleUser(null);

      // Non-Owner Google user MUST complete Shop Name, Mobile Number, CNIC & CNIC Front/Back photos first
      if (!isOwner) {
        const resolvedGpsAddress = gps?.address || gps?.city || '';
        setGpName(gName);
        setGpPhone('');
        setGpCompany(`${gName} Aluminium & Glass`);
        setGpCnic('');
        setGpAddress(resolvedGpsAddress);
        setGpCnicFront('');
        setGpCnicBack('');
        setInfoMsg(
          hasDevicePriorMatch
            ? 'Is device/ID par pehle se trial record maujood hai — profile complete karein (Free Trial carry-forward hoga).'
            : null
        );
        setErrorMsg(null);
        setGoogleProfileStep({
          supaUser,
          email: gEmail,
          name: gName,
          activeDeviceId,
          macAddress,
          deviceModel,
          publicIp,
          masterCfg,
          gps,
          serverNowMs,
          existingMatch: null,
          priorTrialCarryForward: hasDevicePriorMatch
            ? {
                matchedRows: deviceComboMatch.matchedRows,
                isSelfDeletedMatch: deviceComboMatch.isSelfDeletedMatch,
                matchedLabels: deviceComboMatch.matchedTrialAbuseFields,
              }
            : null,
        });
        return;
      }

      const now = serverNowMs > 0 ? serverNowMs : getEffectiveServerNowMs() || Date.now();
      const nowIso = new Date(now).toISOString();
      const sessionToken = generateActiveSessionToken();
      setManualLoggedOut(false);
      saveActiveSessionToken(sessionToken);
      const userRole = resolveUserRole({ email: gEmail, masterCfg });
      const recordUuid = generateSafeUUID();
      const resolvedGpsAddress = gps?.address || gps?.city || '';

      // Owner VIP Google login: Auto-create / sign-in Verified LIFETIME_VIP account
      const expiry = 0;
      const newUserPayload: Record<string, any> = {
        id: recordUuid,
        device_id: activeDeviceId,
        user_id: activeDeviceId,
        name: gName,
        company_name: `${gName} Aluminium & Glass`,
        phone: '',
        email: gEmail,
        cnic: '',
        shop_address: resolvedGpsAddress,
        ip_address: publicIp || '',
        last_ip: publicIp || '',
        mac_address: macAddress,
        device_model: deviceModel,
        fingerprint_enabled: true,
        active_session_token: sessionToken,
        is_online: true,
        last_seen: nowIso,
        is_registered: true,
        trial_used: true,
        account_status: 'ACTIVE',
        status: 'ACTIVE',
        is_activated: true,
        is_lifetime: true,
        is_blocked: false,
        block_reason: '',
        subscription_tier: 'LIFETIME_VIP',
        package_name: 'Lifetime Free VIP Package',
        trial_start: nowIso,
        trial_start_time: now,
        activated_until: expiry,
        activated_until_ms: expiry,
        subscription_expiry: expiry,
        last_cloud_sync: now,
        created_at: nowIso,
        ...(gps
          ? {
              latitude: gps.latitude,
              longitude: gps.longitude,
              location_url: gps.locationUrl,
              ...(gps.city ? { gps_city: gps.city } : {}),
              ...(gps.address ? { gps_address: gps.address } : {}),
            }
          : {}),
      };

      const newSubPayload = {
        device_id: activeDeviceId,
        user_name: gName,
        email: gEmail,
        phone: '',
        cnic: '',
        ...(publicIp ? { ip_address: publicIp, last_ip: publicIp } : {}),
        mac_address: macAddress,
        trial_used: true,
        status: 'ACTIVE',
        is_activated: true,
        is_lifetime: true,
        is_blocked: false,
        subscription_tier: 'LIFETIME_VIP',
        package_name: 'Lifetime Free VIP Package',
        activated_until: expiry,
        activated_until_ms: expiry,
        last_updated: now,
        updated_at: nowIso,
        created_at: nowIso,
      };

      // Strict Database Insert (both users AND client_users MUST succeed — zero silent offline fallback)
      const [uRes, cuRes] = await Promise.all([
        callSupabaseProxy({
          table: 'users',
          method: 'POST',
          upsert: true,
          payload: newUserPayload,
          timeoutMs: 12000,
        }),
        callSupabaseProxy({
          table: 'client_users',
          method: 'POST',
          upsert: true,
          payload: {
            id: recordUuid,
            device_id: activeDeviceId,
            name: gName,
            email: gEmail,
            phone: '',
            cnic: '',
            shop_address: resolvedGpsAddress,
            role: userRole,
            ...(publicIp ? { ip_address: publicIp, last_ip: publicIp } : {}),
            mac_address: macAddress,
            device_model: deviceModel,
            fingerprint_enabled: true,
            active_session_token: sessionToken,
            is_online: true,
            last_seen: nowIso,
            created_at: nowIso,
          },
          timeoutMs: 10000,
        }),
        callSupabaseProxy({
          table: 'subscriptions',
          method: 'POST',
          upsert: true,
          payload: newSubPayload,
          timeoutMs: 10000,
        }),
      ]);

      if (!uRes.ok || !cuRes.ok) {
        const errs: string[] = [];
        if (!uRes.ok) errs.push(`users: ${uRes.error || `HTTP ${uRes.status}`}`);
        if (!cuRes.ok) errs.push(`client_users: ${cuRes.error || `HTTP ${cuRes.status}`}`);
        setErrorMsg(`Database save error — profile create nahi hua (${errs.join(' | ')}).`);
        setInfoMsg(null);
        return;
      }

      setManualLoggedOut(false);
      saveActiveSessionToken(sessionToken);

      const session: ClientAuthSession = {
        verified: true,
        deviceId: activeDeviceId,
        userId: activeDeviceId,
        name: gName,
        phone: '',
        email: gEmail,
        cnic: '',
        shopAddress: resolvedGpsAddress,
        companyName: `${gName} Aluminium & Glass`,
        loggedInAt: now,
        trialStartTime: now,
        trialExpiresAt: expiry,
        activeSessionToken: sessionToken,
        userRole,
        isLifetimeFree: true,
        isActivated: true,
        packagePlan: 'LIFETIME_VIP',
        isBlocked: false,
      };

      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
      saveAuthSession(session);
      onAuthenticated(session);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google verification ke dauran cloud network error aaya.');
      setInfoMsg(null);
    } finally {
      setIsGoogleAuthenticating(false);
    }
  };

  const handleGpPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    side: 'FRONT' | 'BACK'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setIsCompressingGpPhoto(side);
    try {
      const validation = await validateCnicPhotoFile(file);
      if (!validation.ok) {
        setErrorMsg(validation.error || 'Please upload a clear CNIC ID Card photo');
        return;
      }
      const uploaded = await uploadImageToUserUploadsBucket({
        fileOrDataUrl: file,
        folder: 'cnic',
        deviceId: googleProfileStep?.activeDeviceId || clientDeviceId,
        tag: `google_cnic_${side.toLowerCase()}`,
      });
      const finalVal =
        uploaded.url ||
        uploaded.base64DataUrl ||
        (await compressImageToDataUrl(file, 800, 0.58, 72 * 1024));
      if (side === 'FRONT') setGpCnicFront(finalVal);
      else setGpCnicBack(finalVal);
    } catch {
      setErrorMsg('Please upload a clear CNIC ID Card photo');
    } finally {
      setIsCompressingGpPhoto(null);
    }
  };

  const handleCompleteGoogleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleProfileStep) return;
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanName = gpName.trim() || googleProfileStep.name;
    const cleanCompany = gpCompany.trim();
    const phoneDigits = normalizePhoneDigits(gpPhone);
    const cleanPhone = formatPakPhone(gpPhone);
    const cnicDigits = normalizeCnicDigits(gpCnic);
    const cleanCnic = formatPakCnic(gpCnic);
    const cleanAddress = gpAddress.trim();
    const gEmail = googleProfileStep.email;

    if (cleanName.length < 2) {
      setErrorMsg('Apna mukammal naam darj karein.');
      return;
    }
    if (!cleanCompany || cleanCompany.length < 2) {
      setErrorMsg('Apni Shop / Company ka naam darj karein.');
      return;
    }
    if (phoneDigits.length < 10) {
      setErrorMsg('Sahi Pakistani Mobile Number darj karein (maslan 0300-1234567).');
      return;
    }
    if (cnicDigits.length !== 13) {
      setErrorMsg('13 digits ka sahi CNIC Number darj karein (maslan 37405-1234567-1).');
      return;
    }
    if (!gpCnicFront || !gpCnicBack) {
      setErrorMsg('CNIC ki Front aur Back dono tasveerein upload karna lazmi hai.');
      return;
    }

    setIsSavingGoogleProfile(true);
    try {
      const activeDeviceId = googleProfileStep.activeDeviceId || getOrCreateClientDeviceId();
      const [usersDupRes, clientUsersDupRes, subsDupRes, masterCfg, publicIp, serverNowMs] =
        await Promise.all([
          fetchDuplicateCheckRows('users', 8000),
          fetchDuplicateCheckRows('client_users', 8000),
          fetchDuplicateCheckRows('subscriptions', 8000),
          fetchMasterEngineConfigFromSupabase(),
          getClientPublicIpAddress(),
          fetchSupabaseServerTimeMs(),
        ]);

      if (!usersDupRes.ok && !clientUsersDupRes.ok) {
        setErrorMsg(
          `Database connection error (${usersDupRes.error || clientUsersDupRes.error || 'Supabase unreachable'}). Profile save nahi hua.`
        );
        return;
      }

      const effectiveMasterCfg =
        Object.keys(masterCfg || {}).length > 0 ? masterCfg : googleProfileStep.masterCfg;
      const uacList = Array.isArray(effectiveMasterCfg?.userAccessControl)
        ? effectiveMasterCfg.userAccessControl
        : Object.values(effectiveMasterCfg?.userAccessControl || {});

      const existingOwnDev = String(
        googleProfileStep.existingMatch?.matchedUser?.device_id ||
          googleProfileStep.existingMatch?.matchedClientUser?.device_id ||
          googleProfileStep.existingMatch?.matchedSub?.device_id ||
          ''
      ).trim();

      const excludeSelfRows = (rows: any[]) =>
        rows.filter((r: any) => {
          const rEmail = String(r?.email || '').trim().toLowerCase();
          const rDev = String(r?.device_id || '').trim();
          if (rEmail && rEmail === gEmail) return false;
          if (existingOwnDev && rDev && rDev === existingOwnDev) return false;
          return true;
        });

      const otherUsers = excludeSelfRows(usersDupRes.rows);
      const otherClientUsers = excludeSelfRows(clientUsersDupRes.rows);
      const otherSubs = excludeSelfRows(subsDupRes.rows);
      const otherUac = excludeSelfRows(uacList);

      // Check Phone, CNIC, Email, Device ID & Hardware MAC across other users (carry forward expired trial on match — NO repeat free trial)
      const dupMatch = findExistingAccountComboMatch({
        email: gEmail,
        phone: cleanPhone,
        cnic: cleanCnic,
        deviceId: googleProfileStep.existingMatch ? undefined : activeDeviceId,
        ipAddress: googleProfileStep.existingMatch ? undefined : publicIp,
        macAddress: googleProfileStep.existingMatch ? undefined : googleProfileStep.macAddress,
        usersList: otherUsers,
        clientUsersList: otherClientUsers,
        subsList: otherSubs,
        uacList: otherUac,
        identityOnly: false,
      });

      const priorMatchRows = [
        ...(googleProfileStep.priorTrialCarryForward?.matchedRows || []),
        ...(dupMatch.matchedRows || []),
      ];
      const shouldCarryForwardExpiredTrial = Boolean(
        !dupMatch.allowMultiAccount &&
          (priorMatchRows.length > 0 ||
            dupMatch.hasPriorTrialOrAccount ||
            Boolean(googleProfileStep.priorTrialCarryForward))
      );

      // Capture GPS location non-blockingly if not yet stored
      let gps = googleProfileStep.gps || liveGps || loadStoredGpsLocation();
      if (!gps) {
        const gpsRes = await requestMandatoryGpsLocation();
        if (gpsRes.gps) {
          gps = gpsRes.gps;
          setLiveGps(gps);
          setGpsStatus('READY');
          setGpsStatusMsg(gpsRes.message);
        }
      }

      const now =
        serverNowMs > 0
          ? serverNowMs
          : googleProfileStep.serverNowMs > 0
          ? googleProfileStep.serverNowMs
          : getEffectiveServerNowMs() || Date.now();
      const nowIso = new Date(now).toISOString();
      const resolvedAddress = cleanAddress || gps?.address || gps?.city || '';
      const expiredCarry = shouldCarryForwardExpiredTrial
        ? computeExpiredTrialCarryForward(priorMatchRows, getTrialDurationMs(effectiveMasterCfg), now)
        : null;

      // Case 1: Returning incomplete Google user — patch existing record & sign in preserving (or carrying forward expired) trial
      if (googleProfileStep.existingMatch) {
        const { matchedUser, matchedClientUser, matchedSub, matchedUac } =
          googleProfileStep.existingMatch;

        const targetEmail = String(
          matchedUser?.email || matchedClientUser?.email || gEmail
        ).trim();
        const targetDev = String(
          matchedUser?.device_id || matchedClientUser?.device_id || ''
        ).trim();
        const isExistingReset =
          !targetDev ||
          targetDev.toLowerCase() === 'null' ||
          targetDev.startsWith('RESET_') ||
          isRowDeviceResetOrEmpty(matchedUser) ||
          isRowDeviceResetOrEmpty(matchedClientUser) ||
          isRowDeviceResetOrEmpty(matchedSub);
        const finalBoundDeviceId = isExistingReset ? activeDeviceId : targetDev;
        const userPatchQuery = buildRowPatchFilter(
          matchedUser,
          `email=ilike.${encodeURIComponent(targetEmail)}`
        );
        const clientPatchQuery = buildRowPatchFilter(
          matchedClientUser,
          `email=ilike.${encodeURIComponent(targetEmail)}`
        );
        const subPatchQuery = buildRowPatchFilter(
          matchedSub,
          `email=ilike.${encodeURIComponent(targetEmail)}`
        );

        setManualLoggedOut(false);
        const resolvedStepIp = publicIp || googleProfileStep.publicIp || '';
        const resolvedStepMac = googleProfileStep.macAddress || getOrCreateDeviceMacFingerprint();
        const stepNetTelemetry = {
          ...(resolvedStepIp ? { ip_address: resolvedStepIp, last_ip: resolvedStepIp } : {}),
          mac_address: resolvedStepMac,
        };
        const carryFields = expiredCarry
          ? {
              is_self_deleted: false,
              is_deleted: false,
              trial_used: true,
              account_status: 'EXPIRED',
              status: 'EXPIRED',
              is_activated: false,
              is_lifetime: false,
              trial_start: expiredCarry.trialStartIso,
              trial_start_time: expiredCarry.trialStartTime,
              trial_end: expiredCarry.trialEndIso,
              activated_until: expiredCarry.trialExpiresAt,
              activated_until_ms: expiredCarry.trialExpiresAt,
              subscription_expiry: expiredCarry.trialExpiresAt,
            }
          : {};

        const [uPatchRes, cuPatchRes] = await Promise.all([
          matchedUser
            ? callSupabaseProxy({
                table: 'users',
                method: 'PATCH',
                query: userPatchQuery,
                payload: {
                  device_id: finalBoundDeviceId,
                  user_id: finalBoundDeviceId,
                  name: cleanName,
                  company_name: cleanCompany,
                  phone: cleanPhone,
                  cnic: cleanCnic,
                  shop_address: resolvedAddress,
                  cnic_front: gpCnicFront,
                  cnic_back: gpCnicBack,
                  cnic_front_url: gpCnicFront,
                  cnic_back_url: gpCnicBack,
                  otp_verified: true,
                  email_verified: true,
                  ...stepNetTelemetry,
                  ...carryFields,
                  device_model: googleProfileStep.deviceModel,
                  fingerprint_enabled: true,
                  ...(gps
                    ? {
                        latitude: gps.latitude,
                        longitude: gps.longitude,
                        location_url: gps.locationUrl,
                        ...(gps.city ? { gps_city: gps.city } : {}),
                        ...(gps.address ? { gps_address: gps.address } : {}),
                      }
                    : {}),
                  last_cloud_sync: now,
                  last_seen: nowIso,
                },
                timeoutMs: 12000,
              })
            : callSupabaseProxy({
                table: 'users',
                method: 'POST',
                upsert: true,
                payload: {
                  id: generateSafeUUID(),
                  device_id: finalBoundDeviceId,
                  user_id: finalBoundDeviceId,
                  name: cleanName,
                  company_name: cleanCompany,
                  phone: cleanPhone,
                  email: gEmail,
                  cnic: cleanCnic,
                  shop_address: resolvedAddress,
                  cnic_front: gpCnicFront,
                  cnic_back: gpCnicBack,
                  cnic_front_url: gpCnicFront,
                  cnic_back_url: gpCnicBack,
                  otp_verified: true,
                  email_verified: true,
                  ...stepNetTelemetry,
                  ...carryFields,
                  device_model: googleProfileStep.deviceModel,
                  fingerprint_enabled: true,
                  trial_used: true,
                  is_registered: true,
                  created_at: nowIso,
                },
                timeoutMs: 12000,
              }),
          callSupabaseProxy({
            table: 'client_users',
            method: matchedClientUser ? 'PATCH' : 'POST',
            ...(matchedClientUser
              ? { query: clientPatchQuery }
              : { upsert: true }),
            payload: {
              ...(matchedClientUser ? {} : { id: generateSafeUUID(), email: gEmail, created_at: nowIso }),
              device_id: finalBoundDeviceId,
              name: cleanName,
              company_name: cleanCompany,
              phone: cleanPhone,
              cnic: cleanCnic,
              shop_address: resolvedAddress,
              cnic_front: gpCnicFront,
              cnic_back: gpCnicBack,
              cnic_front_url: gpCnicFront,
              cnic_back_url: gpCnicBack,
              otp_verified: true,
              email_verified: true,
              ...stepNetTelemetry,
              ...carryFields,
              device_model: googleProfileStep.deviceModel,
              fingerprint_enabled: true,
              last_seen: nowIso,
            },
            timeoutMs: 10000,
          }),
          matchedSub
            ? callSupabaseProxy({
                table: 'subscriptions',
                method: 'PATCH',
                query: subPatchQuery,
                payload: {
                  device_id: finalBoundDeviceId,
                  user_name: cleanName,
                  phone: cleanPhone,
                  cnic: cleanCnic,
                  cnic_front: gpCnicFront,
                  cnic_back: gpCnicBack,
                  cnic_front_url: gpCnicFront,
                  cnic_back_url: gpCnicBack,
                  ...stepNetTelemetry,
                  ...carryFields,
                  updated_at: nowIso,
                  last_updated: now,
                },
                timeoutMs: 8000,
              })
            : Promise.resolve({ ok: true }),
        ]);

        if (!uPatchRes.ok && !cuPatchRes.ok) {
          setErrorMsg(
            `Database save error — profile update nahi hua (${uPatchRes.error || cuPatchRes.error || 'Network error'}).`
          );
          return;
        }

        const updatedMatchedUser = {
          ...(matchedUser || {}),
          device_id: finalBoundDeviceId,
          user_id: finalBoundDeviceId,
          name: cleanName,
          company_name: cleanCompany,
          phone: cleanPhone,
          email: gEmail,
          cnic: cleanCnic,
          shop_address: resolvedAddress,
          cnic_front: gpCnicFront,
          cnic_back: gpCnicBack,
          cnic_front_url: gpCnicFront,
          cnic_back_url: gpCnicBack,
          ...carryFields,
        };
        const updatedMatchedClient = {
          ...(matchedClientUser || {}),
          device_id: finalBoundDeviceId,
          name: cleanName,
          company_name: cleanCompany,
          phone: cleanPhone,
          email: gEmail,
          cnic: cleanCnic,
          shop_address: resolvedAddress,
          cnic_front: gpCnicFront,
          cnic_back: gpCnicBack,
          cnic_front_url: gpCnicFront,
          cnic_back_url: gpCnicBack,
          ...carryFields,
        };
        const updatedMatchedSub = matchedSub ? { ...matchedSub, ...carryFields } : matchedSub;

        setGoogleProfileStep(null);
        await loginIntoMatchedExistingRecord({
          matchedUser: updatedMatchedUser,
          matchedClientUser: updatedMatchedClient,
          matchedSub: updatedMatchedSub,
          matchedUac,
          usersList: [updatedMatchedUser],
          clientUsersList: [updatedMatchedClient],
          subsList: updatedMatchedSub ? [updatedMatchedSub] : subsDupRes.rows,
          masterCfg: effectiveMasterCfg,
          publicIp: publicIp || googleProfileStep.publicIp,
          macAddress: googleProfileStep.macAddress,
          deviceModel: googleProfileStep.deviceModel,
          gps,
          serverNowMs: now,
          fallbackName: cleanName,
          fallbackEmail: gEmail,
          fallbackPhone: cleanPhone,
          fallbackCnic: cleanCnic,
          fallbackAddress: resolvedAddress,
        });
        return;
      }

      // Case 2: Google user signup — carry forward expired trial if Phone/CNIC/Email/Device/MAC/SELF_DELETED matched!
      const sessionToken = generateActiveSessionToken();
      setManualLoggedOut(false);
      saveActiveSessionToken(sessionToken);
      const userRole = resolveUserRole({
        email: gEmail,
        phone: cleanPhone,
        cnic: cleanCnic,
        masterCfg: effectiveMasterCfg,
      });
      const effectiveTrialStart = expiredCarry ? expiredCarry.trialStartTime : now;
      const effectiveTrialStartIso = expiredCarry ? expiredCarry.trialStartIso : nowIso;
      const expiry = expiredCarry
        ? expiredCarry.trialExpiresAt
        : now + getTrialDurationMs(effectiveMasterCfg);
      const effectiveStatus = expiredCarry ? 'EXPIRED' : 'TRIAL';

      const reuseMatchedUser =
        [...usersDupRes.rows, ...priorMatchRows].find(
          (r: any) =>
            r &&
            (String(r.email || '').trim().toLowerCase() === gEmail ||
              (r.is_self_deleted === true && String(r.device_id || '').trim() === activeDeviceId))
        ) || null;
      const reuseMatchedClientUser =
        [...clientUsersDupRes.rows, ...priorMatchRows].find(
          (r: any) =>
            r &&
            (String(r.email || '').trim().toLowerCase() === gEmail ||
              (r.is_self_deleted === true && String(r.device_id || '').trim() === activeDeviceId))
        ) || null;
      const reuseMatchedSub =
        [...subsDupRes.rows, ...priorMatchRows].find(
          (r: any) =>
            r &&
            (String(r.email || '').trim().toLowerCase() === gEmail ||
              (r.is_self_deleted === true && String(r.device_id || '').trim() === activeDeviceId))
        ) || null;

      const recordUuid = String(reuseMatchedUser?.id || reuseMatchedClientUser?.id || '').trim() || generateSafeUUID();

      const newUserPayload: Record<string, any> = {
        id: recordUuid,
        device_id: activeDeviceId,
        user_id: activeDeviceId,
        name: cleanName,
        company_name: cleanCompany,
        phone: cleanPhone,
        email: gEmail,
        cnic: cleanCnic,
        shop_address: resolvedAddress,
        cnic_front: gpCnicFront,
        cnic_back: gpCnicBack,
        cnic_front_url: gpCnicFront,
        cnic_back_url: gpCnicBack,
        otp_verified: true,
        email_verified: true,
        ip_address: publicIp || googleProfileStep.publicIp || '',
        last_ip: publicIp || googleProfileStep.publicIp || '',
        mac_address: googleProfileStep.macAddress,
        device_model: googleProfileStep.deviceModel,
        fingerprint_enabled: true,
        active_session_token: sessionToken,
        is_online: true,
        last_seen: nowIso,
        is_registered: true,
        is_self_deleted: false,
        is_deleted: false,
        trial_used: true,
        account_status: effectiveStatus,
        status: effectiveStatus,
        is_activated: false,
        is_lifetime: false,
        is_blocked: false,
        block_reason: '',
        subscription_tier: 'TRIAL',
        trial_start: effectiveTrialStartIso,
        trial_end: new Date(expiry).toISOString(),
        trial_start_time: effectiveTrialStart,
        activated_until: expiry,
        activated_until_ms: expiry,
        subscription_expiry: expiry,
        last_cloud_sync: now,
        created_at: nowIso,
        ...(gps
          ? {
              latitude: gps.latitude,
              longitude: gps.longitude,
              location_url: gps.locationUrl,
              ...(gps.city ? { gps_city: gps.city } : {}),
              ...(gps.address ? { gps_address: gps.address } : {}),
            }
          : {}),
      };

      const resolvedNewGoogleIp = publicIp || googleProfileStep.publicIp || '';
      const newGoogleNetTelemetry = {
        ...(resolvedNewGoogleIp
          ? { ip_address: resolvedNewGoogleIp, last_ip: resolvedNewGoogleIp }
          : {}),
        mac_address: googleProfileStep.macAddress,
      };

      const newSubPayload = {
        device_id: activeDeviceId,
        user_name: cleanName,
        email: gEmail,
        phone: cleanPhone,
        cnic: cleanCnic,
        cnic_front: gpCnicFront,
        cnic_back: gpCnicBack,
        cnic_front_url: gpCnicFront,
        cnic_back_url: gpCnicBack,
        ...newGoogleNetTelemetry,
        is_self_deleted: false,
        trial_used: true,
        status: effectiveStatus,
        account_status: effectiveStatus,
        is_activated: false,
        is_lifetime: false,
        is_blocked: false,
        subscription_tier: 'TRIAL',
        activated_until: expiry,
        activated_until_ms: expiry,
        subscription_expiry: expiry,
        last_updated: now,
        updated_at: nowIso,
        created_at: nowIso,
      };

      const [uRes, cuRes, subRes] = await Promise.all([
        reuseMatchedUser
          ? callSupabaseProxy({
              table: 'users',
              method: 'PATCH',
              query: buildRowPatchFilter(reuseMatchedUser, `email=ilike.${encodeURIComponent(gEmail)}`),
              payload: newUserPayload,
              timeoutMs: 14000,
            })
          : callSupabaseProxy({
              table: 'users',
              method: 'POST',
              upsert: true,
              payload: newUserPayload,
              timeoutMs: 14000,
            }),
        reuseMatchedClientUser
          ? callSupabaseProxy({
              table: 'client_users',
              method: 'PATCH',
              query: buildRowPatchFilter(reuseMatchedClientUser, `email=ilike.${encodeURIComponent(gEmail)}`),
              payload: {
                device_id: activeDeviceId,
                name: cleanName,
                email: gEmail,
                phone: cleanPhone,
                cnic: cleanCnic,
                shop_address: resolvedAddress,
                company_name: cleanCompany,
                cnic_front: gpCnicFront,
                cnic_back: gpCnicBack,
                cnic_front_url: gpCnicFront,
                cnic_back_url: gpCnicBack,
                otp_verified: true,
                email_verified: true,
                role: userRole,
                ...newGoogleNetTelemetry,
                is_self_deleted: false,
                trial_used: true,
                account_status: effectiveStatus,
                status: effectiveStatus,
                trial_start_time: effectiveTrialStart,
                activated_until: expiry,
                activated_until_ms: expiry,
                device_model: googleProfileStep.deviceModel,
                fingerprint_enabled: true,
                active_session_token: sessionToken,
                is_online: true,
                last_seen: nowIso,
              },
              timeoutMs: 10000,
            })
          : callSupabaseProxy({
              table: 'client_users',
              method: 'POST',
              upsert: true,
              payload: {
                id: recordUuid,
                device_id: activeDeviceId,
                name: cleanName,
                email: gEmail,
                phone: cleanPhone,
                cnic: cleanCnic,
                shop_address: resolvedAddress,
                company_name: cleanCompany,
                cnic_front: gpCnicFront,
                cnic_back: gpCnicBack,
                cnic_front_url: gpCnicFront,
                cnic_back_url: gpCnicBack,
                otp_verified: true,
                email_verified: true,
                role: userRole,
                ...newGoogleNetTelemetry,
                is_self_deleted: false,
                trial_used: true,
                account_status: effectiveStatus,
                status: effectiveStatus,
                trial_start_time: effectiveTrialStart,
                activated_until: expiry,
                activated_until_ms: expiry,
                device_model: googleProfileStep.deviceModel,
                fingerprint_enabled: true,
                active_session_token: sessionToken,
                is_online: true,
                last_seen: nowIso,
                created_at: nowIso,
              },
              timeoutMs: 10000,
            }),
        reuseMatchedSub
          ? callSupabaseProxy({
              table: 'subscriptions',
              method: 'PATCH',
              query: buildRowPatchFilter(reuseMatchedSub, `email=ilike.${encodeURIComponent(gEmail)}`),
              payload: newSubPayload,
              timeoutMs: 10000,
            })
          : callSupabaseProxy({
              table: 'subscriptions',
              method: 'POST',
              upsert: true,
              payload: newSubPayload,
              timeoutMs: 10000,
            }),
      ]);

      if (!uRes.ok || !cuRes.ok) {
        const errs: string[] = [];
        if (!uRes.ok) errs.push(`users: ${uRes.error || `HTTP ${uRes.status}`}`);
        if (!cuRes.ok) errs.push(`client_users: ${cuRes.error || `HTTP ${cuRes.status}`}`);
        setErrorMsg(`Database save error — profile create nahi hua (${errs.join(' | ')}).`);
        return;
      }

      if (!subRes.ok) {
        await callSupabaseProxy({
          table: 'subscriptions',
          method: 'POST',
          upsert: true,
          payload: {
            device_id: activeDeviceId,
            user_name: cleanName,
            email: gEmail,
            phone: cleanPhone,
            cnic: cleanCnic,
            cnic_front: gpCnicFront,
            cnic_back: gpCnicBack,
            cnic_front_url: gpCnicFront,
            cnic_back_url: gpCnicBack,
            ...newGoogleNetTelemetry,
            is_self_deleted: false,
            trial_used: true,
            status: effectiveStatus,
            account_status: effectiveStatus,
            is_activated: false,
            is_lifetime: false,
            subscription_tier: 'TRIAL',
            activated_until: expiry,
            activated_until_ms: expiry,
            updated_at: nowIso,
          },
          timeoutMs: 8000,
        });
      }

      setManualLoggedOut(false);
      saveActiveSessionToken(sessionToken);

      const session: ClientAuthSession = {
        verified: true,
        deviceId: activeDeviceId,
        userId: recordUuid,
        name: cleanName,
        phone: cleanPhone,
        email: gEmail,
        cnic: cleanCnic,
        shopAddress: resolvedAddress,
        companyName: cleanCompany,
        cnicFrontUrl: sanitizeImageUrl(gpCnicFront),
        cnicBackUrl: sanitizeImageUrl(gpCnicBack),
        loggedInAt: now,
        trialStartTime: effectiveTrialStart,
        trialExpiresAt: expiry,
        activeSessionToken: sessionToken,
        userRole,
      };

      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
      setInfoMsg('Verification OK! App open ho rahi hai...');
      setGoogleProfileStep(null);
      saveAuthSession(session);
      onAuthenticated(session);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Profile save karte waqt network error aaya. Dobara try karein.');
    } finally {
      setIsSavingGoogleProfile(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    const isGoogleAuthUser = (u: any) => {
      if (!u?.email) return false;
      const provider = String(u?.app_metadata?.provider || '').toLowerCase();
      const identities = Array.isArray(u?.identities) ? u.identities : [];
      return (
        provider === 'google' ||
        identities.some((id: any) => String(id?.provider || '').toLowerCase() === 'google')
      );
    };

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted || isManualLoggedOut()) return;
        const u = data?.session?.user;
        if (u && isGoogleAuthUser(u)) {
          finalizeGoogleOAuthUser(u);
        }
      })
      .catch(() => {});

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted || isForgotPasswordInProgressRef.current || isManualLoggedOut()) return;
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
        if (isGoogleAuthUser(session.user)) {
          finalizeGoogleOAuthUser(session.user);
        }
      }
    });

    const handleNativeOAuthCallbackUrl = async (rawUrl: string) => {
      if (!mounted || !rawUrl) return;
      const isCallback =
        rawUrl.startsWith('com.bossaluminium.app://') ||
        rawUrl.includes('code=') ||
        rawUrl.includes('access_token=');
      if (!isCallback) return;

      setManualLoggedOut(false);
      Browser.close().catch(() => {});
      setIsGoogleAuthenticating(true);
      setErrorMsg(null);
      setInfoMsg('Google Account verify ho raha hai...');

      try {
        const parsed = new URL(rawUrl.replace('#', '?'));
        const code = parsed.searchParams.get('code');
        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            setErrorMsg(error.message || 'Google Sign-In complete nahi ho saka.');
            setInfoMsg(null);
            setIsGoogleAuthenticating(false);
            return;
          }
          if (data?.session?.user) {
            await finalizeGoogleOAuthUser(data.session.user, true);
            return;
          }
        }

        const hashSplit = rawUrl.split('#')[1] || '';
        const hashParams = new URLSearchParams(hashSplit);
        const accessToken = hashParams.get('access_token') || parsed.searchParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token') || parsed.searchParams.get('refresh_token') || '';
        if (accessToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) {
            setErrorMsg(error.message || 'Google session verify nahi ho saka.');
            setInfoMsg(null);
            setIsGoogleAuthenticating(false);
            return;
          }
          if (data?.session?.user) {
            await finalizeGoogleOAuthUser(data.session.user, true);
            return;
          }
        }

        const { data: fallbackSession } = await supabase.auth.getSession();
        if (fallbackSession?.session?.user && isGoogleAuthUser(fallbackSession.session.user)) {
          await finalizeGoogleOAuthUser(fallbackSession.session.user, true);
          return;
        }
        setIsGoogleAuthenticating(false);
      } catch (err: any) {
        setErrorMsg(err?.message || 'Google Sign-In return verify karte waqt error aaya.');
        setInfoMsg(null);
        setIsGoogleAuthenticating(false);
      }
    };

    let appUrlHandle: { remove: () => Promise<void> } | null = null;
    let browserFinishHandle: { remove: () => Promise<void> } | null = null;

    if (Capacitor.isNativePlatform()) {
      CapApp.getLaunchUrl()
        .then((res) => {
          if (res?.url) {
            handleNativeOAuthCallbackUrl(res.url);
          }
        })
        .catch(() => {});

      CapApp.addListener('appUrlOpen', (event) => {
        if (event?.url) {
          handleNativeOAuthCallbackUrl(event.url);
        }
      })
        .then((h) => {
          appUrlHandle = h;
        })
        .catch(() => {});

      Browser.addListener('browserFinished', () => {
        setTimeout(async () => {
          if (!mounted) return;
          const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
          if (!data?.session?.user) {
            setIsGoogleAuthenticating(false);
          }
        }, 1200);
      })
        .then((h) => {
          browserFinishHandle = h;
        })
        .catch(() => {});
    }

    return () => {
      mounted = false;
      authSub?.subscription?.unsubscribe();
      appUrlHandle?.remove().catch(() => {});
      browserFinishHandle?.remove().catch(() => {});
    };
  }, []);

  // Restore pending registration draft if returning from a confirmation email link redirect
  useEffect(() => {
    try {
      const callback = extractAuthCallbackFromUrl();
      const rawDraft = localStorage.getItem(PENDING_REG_DRAFT_KEY);
      if (rawDraft) {
        const d = JSON.parse(rawDraft);
        if (d && d.email) {
          setRegName(d.name || '');
          setRegCompany(d.companyName || '');
          setRegPhone(d.phone || '');
          setRegEmail(d.email || '');
          setRegCnic(d.cnic || '');
          setRegAddress(d.shopAddress || '');
          setRegPasswordHash(d.passwordHash || '');
          setCnicFrontPhoto(d.cnicFrontPhoto || '');
          setCnicBackPhoto(d.cnicBackPhoto || '');
          setSelfiePhoto(d.selfiePhoto || '');
          setShopPhoto(d.shopPhoto || '');
          setActiveTab('REGISTER');
          setRegStep('OTP');
          if (callback) {
            const tokenStr = callback.accessToken
              ? `access_token=${encodeURIComponent(callback.accessToken)}`
              : `token_hash=${encodeURIComponent(callback.tokenHash)}&type=${encodeURIComponent(callback.type)}`;
            setOtpInput(tokenStr);
            setInfoMsg('Email link verify ho gaya! Ab "Verify Email OTP & Create Account" par click karein.');
            if (typeof window !== 'undefined' && window.history?.replaceState) {
              window.history.replaceState({}, document.title, window.location.pathname);
            }
          }
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setShowSwitchToRegisterHint(false);
    setShowSwitchToLoginHint(false);
    setManualLoggedOut(false);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg('Internet band hai (Offline). Pehli baar Google Login ke liye Internet ON karein.');
      return;
    }
    setIsGoogleAuthenticating(true);
    try {
      const isNative = Capacitor.isNativePlatform();
      if (isNative) {
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: 'com.bossaluminium.app://login-callback',
            skipBrowserRedirect: true,
            queryParams: { prompt: 'select_account' },
          },
        });
        if (error || !data?.url) {
          setErrorMsg(error?.message || 'Google Sign-In start nahi ho saka.');
          setIsGoogleAuthenticating(false);
          return;
        }
        await Browser.open({ url: data.url, presentationStyle: 'popover' });
      } else {
        const redirectTo =
          typeof window !== 'undefined' ? window.location.origin : undefined;
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
            queryParams: { prompt: 'select_account' },
          },
        });
        if (error) {
          setErrorMsg(error.message || 'Google Sign-In start nahi ho saka.');
          setIsGoogleAuthenticating(false);
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google OAuth connect nahi ho saka.');
      setIsGoogleAuthenticating(false);
    }
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    side: 'FRONT' | 'BACK' | 'SELFIE' | 'SHOP'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setIsCompressingPhoto(side);
    try {
      if (side === 'FRONT' || side === 'BACK') {
        const validation = await validateCnicPhotoFile(file);
        if (!validation.ok) {
          setErrorMsg(validation.error || 'Please upload a clear CNIC ID Card photo');
          return;
        }
      }
      const folder =
        side === 'SELFIE' ? 'selfies' : side === 'SHOP' ? 'shops' : 'cnic';
      const uploaded = await uploadImageToUserUploadsBucket({
        fileOrDataUrl: file,
        folder,
        deviceId: clientDeviceId,
        tag: side.toLowerCase(),
      });
      const finalVal =
        uploaded.url ||
        uploaded.base64DataUrl ||
        (side === 'SELFIE' || side === 'SHOP'
          ? await compressImageToDataUrl(file, 800, 0.65, 120 * 1024)
          : await compressImageToDataUrl(file, 800, 0.58, 72 * 1024));
      if (side === 'FRONT') setCnicFrontPhoto(finalVal);
      else if (side === 'BACK') setCnicBackPhoto(finalVal);
      else if (side === 'SELFIE') setSelfiePhoto(finalVal);
      else setShopPhoto(finalVal);
    } catch {
      setErrorMsg(
        side === 'FRONT' || side === 'BACK'
          ? 'Please upload a clear CNIC ID Card photo'
          : 'Image load nahi ho saki, dobara try karein.'
      );
    } finally {
      setIsCompressingPhoto(null);
    }
  };

  // =========================================================================
  // RULE 2 & 3: UNIVERSAL LOGIN (Email / Phone / CNIC + Password / Fingerprint)
  // =========================================================================
  const performUniversalLogin = async (opts: {
    identifier: string;
    password: string;
    skipPasswordCheck?: boolean;
    enrollBiometric?: boolean;
    bindOnlyStayOnLogin?: boolean;
    afterForcePasswordReset?: boolean;
  }): Promise<boolean> => {
    const rawId = opts.identifier.trim();
    const lowerId = rawId.toLowerCase();
    const isEmailInput = lowerId.includes('@');
    const strippedInput = isEmailInput ? lowerId : stripPhoneWhitespaceAndDashes(lowerId);
    const allDigits = isEmailInput ? '' : normalizeCnicDigits(strippedInput);
    const isStrictCnic =
      !isEmailInput &&
      !strippedInput.startsWith('+') &&
      (allDigits.length === 13 || /^\d{5}-\d{7}-\d$/.test(rawId));
    const phoneDigits = !isEmailInput && !isStrictCnic ? normalizePhoneDigits(strippedInput) : '';
    const cnicDigits = !isEmailInput && isStrictCnic ? allDigits : '';

    if (!rawId || (!isEmailInput && phoneDigits.length < 7 && cnicDigits.length < 13)) {
      setErrorMsg('Apna registered Mobile Number, Email ya CNIC darj karein.');
      return false;
    }

    const formattedPhone = phoneDigits.length >= 7 ? formatPakPhone(strippedInput) : '';
    const formattedCnic = cnicDigits.length === 13 ? formatPakCnic(cnicDigits) : rawId;

    // Targeted OR search across BOTH users and client_users (case-insensitive email, all Pakistani phone variants, formatted/raw CNIC)
    const orFilters: string[] = [];
    const fallbackEqFilters: string[] = [];
    const subPhoneFilters: string[] = [];
    if (isEmailInput) {
      const emailFilter = `email.ilike.${encodeURIComponent(lowerId)}`;
      orFilters.push(emailFilter);
      fallbackEqFilters.push(emailFilter);
    } else if (isStrictCnic) {
      const cnicEq1 = `cnic.eq.${encodeURIComponent(formattedCnic)}`;
      const cnicEq2 = `cnic.eq.${encodeURIComponent(cnicDigits)}`;
      orFilters.push(
        cnicEq1,
        cnicEq2,
        `cnic.ilike.${encodeURIComponent(
          `*${cnicDigits.slice(0, 5)}*${cnicDigits.slice(5, 12)}*${cnicDigits.slice(12)}`
        )}`
      );
      fallbackEqFilters.push(cnicEq1, cnicEq2);
    } else {
      const phoneEqClauses = buildPakPhoneOrFilterClauses(strippedInput, false);
      const phoneAllClauses = buildPakPhoneOrFilterClauses(strippedInput, true);
      orFilters.push(...phoneAllClauses);
      fallbackEqFilters.push(...phoneEqClauses);
      subPhoneFilters.push(...phoneEqClauses);
    }

    const uniqueSubPhoneFilters = Array.from(new Set(subPhoneFilters));
    const subOrQuery =
      uniqueSubPhoneFilters.length > 0
        ? `or=(${uniqueSubPhoneFilters.join(',')})&select=*&limit=10`
        : null;

    const [multiTableRes, initialSubRes, masterCfg, publicIp, serverNowMs] = await Promise.all([
      queryUsersAndClientUsersByOrFilter({
        primaryClauses: orFilters,
        fallbackEqClauses: fallbackEqFilters,
        limit: 10,
        timeoutMs: 8000,
      }),
      subOrQuery
        ? callSupabaseProxy({
            table: 'subscriptions',
            method: 'GET',
            query: subOrQuery,
            timeoutMs: 8000,
          })
        : Promise.resolve({ ok: true, status: 200, data: [] as any[] }),
      fetchMasterEngineConfigFromSupabase(),
      getClientPublicIpAddress(),
      fetchSupabaseServerTimeMs(),
    ]);
    const directUserRes = multiTableRes.usersRes;
    const clientUsersRes = multiTableRes.clientUsersRes;

    let directSubRes = initialSubRes;
    const firstMatchedUser = Array.isArray(directUserRes.data) ? directUserRes.data[0] : null;
    const firstMatchedClient = Array.isArray(clientUsersRes.data) ? clientUsersRes.data[0] : null;
    const resolvedSubDev = String(
      firstMatchedUser?.device_id || firstMatchedClient?.device_id || ''
    ).trim();
    const resolvedSubPhone = String(
      firstMatchedUser?.phone || firstMatchedClient?.phone || ''
    ).trim();
    if (
      (!Array.isArray(directSubRes.data) || directSubRes.data.length === 0) &&
      (resolvedSubDev || resolvedSubPhone)
    ) {
      const subFallbackFilters: string[] = [];
      if (resolvedSubDev && !resolvedSubDev.startsWith('RESET_')) {
        subFallbackFilters.push(`device_id.eq.${encodeURIComponent(resolvedSubDev)}`);
      }
      if (resolvedSubPhone) {
        subFallbackFilters.push(...buildPakPhoneOrFilterClauses(resolvedSubPhone, false));
      }
      if (subFallbackFilters.length > 0) {
        directSubRes = await callSupabaseProxy({
          table: 'subscriptions',
          method: 'GET',
          query: `or=(${Array.from(new Set(subFallbackFilters)).join(',')})&select=*&limit=10`,
          timeoutMs: 7000,
        });
      }
    }

    const phoneVariantSet =
      !isEmailInput && !isStrictCnic
        ? new Set(getPakPhoneVariants(strippedInput).map((v) => v.toLowerCase()))
        : null;

    const matchesIdentity = (rec: any) => {
      if (!rec || typeof rec !== 'object') return false;
      const rPhone = normalizePhoneDigits(rec.phone || '');
      const rEmail = String(rec.email || '').trim().toLowerCase();
      const rCnic = normalizeCnicDigits(rec.cnic || '');
      if (isEmailInput && rEmail && rEmail === lowerId) return true;
      if (phoneDigits.length >= 10 && rPhone && rPhone === phoneDigits) return true;
      if (cnicDigits.length === 13 && rCnic && rCnic === cnicDigits) return true;
      if (phoneVariantSet && phoneVariantSet.has(String(rec.phone || '').trim().toLowerCase())) {
        return true;
      }
      return false;
    };

    const directUsers = sortRowsByLatestTimestamp(
      Array.isArray(directUserRes.data) ? directUserRes.data : []
    );
    const clientUsersList = sortRowsByLatestTimestamp(
      Array.isArray(clientUsersRes.data) ? clientUsersRes.data : []
    );
    const directSubs = sortRowsByLatestTimestamp(
      Array.isArray(directSubRes.data) ? directSubRes.data : []
    );
    const usersList = directUsers;
    const subsList = directSubs;
    const uacList = Array.isArray(masterCfg?.userAccessControl)
      ? masterCfg.userAccessControl
      : Object.values(masterCfg?.userAccessControl || {});

    const matchedUser = directUsers.find(matchesIdentity) || null;
    const matchedClientUser = clientUsersList.find(matchesIdentity) || null;
    const matchedSub = directSubs.find(matchesIdentity) || null;
    const matchedUac: any = uacList.find(matchesIdentity) || null;

    const resolvedRole: BossUserRole = resolveUserRole({
      email:
        matchedUser?.email ||
        matchedClientUser?.email ||
        matchedUac?.email ||
        matchedSub?.email ||
        (isEmailInput ? rawId.toLowerCase() : ''),
      phone:
        matchedUser?.phone ||
        matchedClientUser?.phone ||
        matchedUac?.phone ||
        matchedSub?.phone ||
        (!isEmailInput && phoneDigits.length >= 10 ? formattedPhone : ''),
      cnic:
        matchedUser?.cnic ||
        matchedClientUser?.cnic ||
        matchedUac?.cnic ||
        matchedSub?.cnic ||
        (cnicDigits.length >= 13 ? formattedCnic : ''),
      matchedUser,
      matchedClientUser,
      matchedSub,
      matchedUac,
      masterCfg,
    });
    const isOwner = resolvedRole === 'OWNER';

    if (!matchedUser && !matchedClientUser && !matchedUac && !matchedSub && !isOwner) {
      setErrorMsg('Account nahi mila, pehle Create Account karein.');
      setShowSwitchToRegisterHint(true);
      return false;
    }

    const activeDeviceId = clientDeviceId || getOrCreateClientDeviceId();
    const macAddress = getOrCreateDeviceMacFingerprint();
    const deviceModel = getDeviceModelName();
    const gps = loadStoredGpsLocation();
    const now = serverNowMs > 0 ? serverNowMs : getEffectiveServerNowMs() || Date.now();
    const nowIso = new Date(now).toISOString();

    const targetEmailCheck = String(
      matchedUser?.email ||
        matchedClientUser?.email ||
        matchedUac?.email ||
        matchedSub?.email ||
        (isEmailInput ? rawId.toLowerCase() : isOwner ? 'ssaboor2t@gmail.com' : '')
    );
    const targetPhoneCheck = String(
      matchedUser?.phone ||
        matchedClientUser?.phone ||
        matchedUac?.phone ||
        matchedSub?.phone ||
        (!isEmailInput && phoneDigits.length >= 10 ? formattedPhone : '')
    );
    const targetCnicCheck = String(
      matchedUser?.cnic ||
        matchedClientUser?.cnic ||
        matchedUac?.cnic ||
        matchedSub?.cnic ||
        (cnicDigits.length >= 10 ? formattedCnic : '')
    );

    const sessionToken = generateActiveSessionToken();

    const preBlockCheck = evaluateClientAccessState({
      session: {
        verified: true,
        deviceId: matchedUser?.device_id || matchedClientUser?.device_id || activeDeviceId,
        name: String(
          matchedUser?.name ||
            matchedClientUser?.name ||
            matchedUac?.name ||
            (isOwner ? 'Syed Saboor Nawab (Owner)' : 'Client')
        ),
        phone: targetPhoneCheck,
        email: targetEmailCheck,
        cnic: targetCnicCheck,
        shopAddress: String(matchedUser?.shop_address || matchedClientUser?.shop_address || ''),
        loggedInAt: now,
        activeSessionToken: sessionToken,
        userRole: resolvedRole,
      },
      clientDeviceId: matchedUser?.device_id || matchedClientUser?.device_id || activeDeviceId,
      clientIpAddress: publicIp,
      clientMacAddress: macAddress,
      usersList,
      clientUsersList,
      subsList,
      masterCfg,
      serverNowMs: now,
    });

    if (!isOwner && preBlockCheck.status === 'BLOCKED') {
      setErrorMsg(`Account Blocked: ${preBlockCheck.reason || 'Suspended by Master Admin'}`);
      return false;
    }
    if (!isOwner && preBlockCheck.accountRemovedByAdmin) {
      setErrorMsg(preBlockCheck.accountRemovedReason || 'Your account was removed by Admin. Please register again.');
      setShowSwitchToRegisterHint(true);
      return false;
    }
    if (!isOwner && preBlockCheck.isSelfDeleted) {
      setErrorMsg(
        'Aapka account delete ho chuka hai. Dobara shamil hone ke liye "Create Account" tab se register karein (purana trial carry-forward hoga).'
      );
      setShowSwitchToRegisterHint(true);
      return false;
    }

    // Mandatory Admin Reset Check: bypass old password / 4455 and route directly to Email OTP + New Password
    const isTruthyResetFlag = (v: any) =>
      v === true || String(v ?? '').trim().toLowerCase() === 'true';
    const requiresForcePasswordReset =
      !opts.afterForcePasswordReset &&
      !isOwner &&
      (isTruthyResetFlag(matchedUser?.force_password_reset) ||
        isTruthyResetFlag(matchedClientUser?.force_password_reset) ||
        isTruthyResetFlag(matchedSub?.force_password_reset));

    if (requiresForcePasswordReset) {
      const accountEmail = targetEmailCheck.trim().toLowerCase();
      if (!accountEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accountEmail)) {
        setErrorMsg(
          'Admin ne aapka Password Reset kiya hai, lekin is account par valid Email registered nahi hai. Boss Admin se rabta karein.'
        );
        return false;
      }

      const accountPhone = targetPhoneCheck.trim();
      const accountName = String(
        matchedUser?.name || matchedClientUser?.name || matchedSub?.user_name || 'Valued Client'
      ).trim();
      const accountDeviceId = String(
        matchedUser?.device_id || matchedClientUser?.device_id || activeDeviceId || ''
      ).trim();

      const fpUFilter = buildRowPatchFilter(
        matchedUser,
        `email=ilike.${encodeURIComponent(accountEmail)}`
      );
      const fpCuFilter = buildRowPatchFilter(
        matchedClientUser,
        `email=ilike.${encodeURIComponent(accountEmail)}`
      );

      const fallbackOtp = generateSixDigitOtp();
      const nowMs = Date.now();
      const expiresAtMs = nowMs + 10 * 60 * 1000;
      const nowIsoReset = new Date(nowMs).toISOString();
      const expiresAtIso = new Date(expiresAtMs).toISOString();
      const resetSessionToken = `RESET_OTP:${fallbackOtp}:${expiresAtMs}`;

      const [sbOtp] = await Promise.all([
        sendSupabaseEmailOtp(accountEmail, {
          name: accountName,
          phone: accountPhone,
          device_id: accountDeviceId,
        }),
        callSupabaseProxy({
          table: 'otp_codes',
          method: 'POST',
          upsert: false,
          payload: {
            email: accountEmail,
            phone: accountPhone,
            device_id: accountDeviceId,
            otp_code: fallbackOtp,
            code: fallbackOtp,
            purpose: 'PASSWORD_RESET',
            status: 'PENDING',
            expires_at: expiresAtIso,
            created_at: nowIsoReset,
          },
          timeoutMs: 6000,
        }).catch(() => ({ ok: false })),
        matchedUser
          ? callSupabaseProxy({
              table: 'users',
              method: 'PATCH',
              query: fpUFilter,
              payload: {
                active_session_token: resetSessionToken,
                otp_code: fallbackOtp,
                email_otp: fallbackOtp,
              },
              timeoutMs: 6000,
            }).catch(() => ({ ok: false }))
          : Promise.resolve({ ok: false }),
        matchedClientUser
          ? callSupabaseProxy({
              table: 'client_users',
              method: 'PATCH',
              query: fpCuFilter,
              payload: {
                active_session_token: resetSessionToken,
                otp_code: fallbackOtp,
                email_otp: fallbackOtp,
              },
              timeoutMs: 6000,
            }).catch(() => ({ ok: false }))
          : Promise.resolve({ ok: false }),
        callSupabaseProxy({
          table: 'subscriptions',
          method: 'PATCH',
          query: accountDeviceId && !accountDeviceId.startsWith('RESET_')
            ? `device_id=eq.${encodeURIComponent(accountDeviceId)}`
            : `email=ilike.${encodeURIComponent(accountEmail)}`,
          payload: {
            otp_code: fallbackOtp,
            email_otp: fallbackOtp,
          },
          timeoutMs: 6000,
        }).catch(() => ({ ok: false })),
      ]);

      setFpForceResetMode(true);
      setFpIdentifier(accountEmail || rawId);
      setFpMatchedAccount({
        matchedUser,
        matchedClientUser,
        email: accountEmail,
        phone: accountPhone,
        name: accountName,
        deviceId: accountDeviceId,
        userFilter: fpUFilter,
        clientUserFilter: fpCuFilter,
      });
      setFpOtpInput('');
      setFpNewPassword('');
      setFpConfirmPassword('');
      setShowFpNewPassword(false);
      setShowFpConfirmPassword(false);
      setFpError(null);
      const maskedEmail = maskEmailForDisplay(accountEmail);
      setFpInfo(
        sbOtp.ok
          ? `Admin ne aapka Device / Password Reset kiya hai. Aapke registered Email (${maskedEmail}) par 6-digit OTP bhej diya gaya hai — OTP verify karke apna naya Password set karein.`
          : `Admin ne aapka Device / Password Reset kiya hai. Email delivery busy (${sbOtp.error || 'rate limit'}) — 60s baad Resend karein ya Admin Panel se (${maskedEmail}) ka OTP darj karein.`
      );
      setFpResendCooldownSec(60);
      setFpStep('OTP');
      setShowForgotPasswordModal(true);
      return false;
    }

    // Password verification (when account has a password_hash or plain password stored)
    const storedHash = String(
      matchedUser?.password_hash || matchedClientUser?.password_hash || ''
    ).trim();
    const storedPlain = String(
      matchedUser?.plain_password ||
        matchedUser?.password ||
        matchedClientUser?.plain_password ||
        matchedClientUser?.password ||
        ''
    ).trim();
    if (!opts.skipPasswordCheck) {
      if (storedHash) {
        if (!opts.password.trim()) {
          setErrorMsg('Apna Account Password darj karein.');
          return false;
        }
        const enteredHash = await hashPasswordSha256(opts.password);
        if (enteredHash !== storedHash) {
          setErrorMsg('Password ghalat hai. Apna sahih Password darj karein.');
          return false;
        }
      } else if (storedPlain) {
        if (!opts.password.trim()) {
          setErrorMsg('Apna Account Password darj karein.');
          return false;
        }
        if (opts.password !== storedPlain) {
          setErrorMsg('Password ghalat hai. Apna sahih Password darj karein.');
          return false;
        }
      }
    }

    const enforceLock =
      !isOwner &&
      (masterCfg?.layoutConfig?.enforceDeviceHardwareLock !== undefined
        ? Boolean(masterCfg.layoutConfig.enforceDeviceHardwareLock)
        : true);

    const loginDevCandidates = [
      matchedUser?.device_id,
      matchedClientUser?.device_id,
      matchedSub?.device_id,
      matchedUac?.device_id,
      matchedUac?.deviceId,
    ]
      .map((d) => String(d || '').trim())
      .filter((d) => Boolean(d) && d.toLowerCase() !== 'null' && d.toLowerCase() !== 'undefined');

    const resetDeviceId = loginDevCandidates.find((d) => d.startsWith('RESET_')) || '';
    const existingMatchedLoginRows = [matchedUser, matchedClientUser, matchedSub, matchedUac].filter(Boolean);
    const isDeviceResetOrUnbound =
      Boolean(resetDeviceId) ||
      loginDevCandidates.length === 0 ||
      existingMatchedLoginRows.some(isRowDeviceResetOrEmpty);
    const cloudDeviceId = resetDeviceId || loginDevCandidates[0] || '';

    const latestForceLogoutTs = Math.max(
      parseTimestampMs(matchedUser?.force_logout_at),
      parseTimestampMs(matchedUser?.forced_logout_at),
      parseTimestampMs(matchedClientUser?.force_logout_at),
      parseTimestampMs(matchedClientUser?.forced_logout_at),
      parseTimestampMs(matchedSub?.force_logout_at),
      parseTimestampMs(matchedSub?.forced_logout_at),
      parseTimestampMs(matchedUac?.force_logout_at),
      parseTimestampMs(matchedUac?.forced_logout_at)
    );
    const safeLoginNow = Math.max(now, latestForceLogoutTs > 0 ? latestForceLogoutTs + 1000 : 0);

    // Optional new password save if legacy account had none
    const newPasswordHashToSave =
      !storedHash && opts.password.trim().length >= 6
        ? await hashPasswordSha256(opts.password)
        : undefined;

    const ownerVipFields = isOwner
      ? {
          is_activated: true,
          is_lifetime: true,
          is_blocked: false,
          block_reason: '',
          account_status: 'ACTIVE',
          status: 'ACTIVE',
          subscription_tier: 'LIFETIME_VIP',
          package_name: 'Lifetime Free VIP Package',
        }
      : {};

    const loginNetTelemetry = {
      ...(publicIp ? { ip_address: publicIp, last_ip: publicIp } : {}),
      mac_address: macAddress,
    };

    const commonTelemetryPayload: Record<string, any> = {
      trial_used: true,
      is_registered: true,
      is_online: true,
      active_session_token: sessionToken,
      force_logout_at: null,
      forced_logout_at: null,
      last_seen: nowIso,
      last_cloud_sync: now,
      ...loginNetTelemetry,
      device_model: deviceModel,
      fingerprint_enabled: true,
      ...ownerVipFields,
      ...(newPasswordHashToSave
        ? {
            password_hash: newPasswordHashToSave,
            password: opts.password,
            plain_password: opts.password,
          }
        : {}),
      ...(gps
        ? {
            latitude: gps.latitude,
            longitude: gps.longitude,
            location_url: gps.locationUrl,
            ...(gps.city ? { gps_city: gps.city } : {}),
            ...(gps.address ? { gps_address: gps.address } : {}),
          }
        : {}),
    };

    const fallbackLoginFilter = targetEmailCheck
      ? `email=ilike.${encodeURIComponent(targetEmailCheck)}`
      : targetPhoneCheck
      ? `phone=eq.${encodeURIComponent(targetPhoneCheck)}`
      : formattedPhone
      ? `phone=eq.${encodeURIComponent(formattedPhone)}`
      : '';

    const loginUserFilter = buildRowPatchFilter(matchedUser, fallbackLoginFilter);
    const loginClientFilter = buildRowPatchFilter(matchedClientUser, fallbackLoginFilter || loginUserFilter);
    const loginSubFilter = buildRowPatchFilter(matchedSub, fallbackLoginFilter || loginUserFilter);

    setManualLoggedOut(false);
    saveActiveSessionToken(sessionToken);

    if (!matchedUser && isOwner) {
      const ownerName = String(
        matchedUac?.name || matchedSub?.user_name || 'Syed Saboor Nawab (Owner)'
      );
      await Promise.all([
        callSupabaseProxy({
          table: 'users',
          method: 'POST',
          upsert: true,
          payload: {
            device_id: activeDeviceId,
            user_id: activeDeviceId,
            name: ownerName,
            company_name: 'BOSS ALUMINIUM & GLASS',
            email: targetEmailCheck,
            phone: targetPhoneCheck,
            cnic: targetCnicCheck,
            shop_address: String(matchedUac?.shop_address || 'Boss Aluminium & Glass HQ'),
            ...commonTelemetryPayload,
            created_at: nowIso,
          },
          timeoutMs: 10000,
        }),
        callSupabaseProxy({
          table: 'client_users',
          method: 'POST',
          upsert: true,
          payload: {
            device_id: activeDeviceId,
            name: ownerName,
            email: targetEmailCheck,
            phone: targetPhoneCheck,
            cnic: targetCnicCheck,
            role: 'OWNER',
            ...loginNetTelemetry,
            device_model: deviceModel,
            fingerprint_enabled: true,
            active_session_token: sessionToken,
            is_online: true,
            last_seen: nowIso,
            created_at: nowIso,
          },
          timeoutMs: 8000,
        }).catch(() => ({ ok: false })),
        callSupabaseProxy({
          table: 'subscriptions',
          method: 'POST',
          upsert: true,
          payload: {
            device_id: activeDeviceId,
            user_name: ownerName,
            email: targetEmailCheck,
            phone: targetPhoneCheck,
            cnic: targetCnicCheck,
            ...loginNetTelemetry,
            ...ownerVipFields,
            last_updated: now,
            updated_at: nowIso,
            created_at: nowIso,
          },
          timeoutMs: 8000,
        }),
      ]).catch(() => {});
    } else if (isDeviceResetOrUnbound) {
      // Admin triggered Device Reset (RESET_... / null / empty): smoothly allow login & bind activeDeviceId across all 3 tables
      await Promise.all([
        matchedUser && loginUserFilter
          ? callSupabaseProxy({
              table: 'users',
              method: 'PATCH',
              query: loginUserFilter,
              payload: {
                device_id: activeDeviceId,
                user_id: activeDeviceId,
                ...commonTelemetryPayload,
              },
              timeoutMs: 7000,
            }).catch(() => null)
          : !matchedUser && (matchedClientUser || matchedSub)
          ? callSupabaseProxy({
              table: 'users',
              method: 'POST',
              upsert: true,
              payload: {
                device_id: activeDeviceId,
                user_id: activeDeviceId,
                name: String(
                  matchedClientUser?.name || matchedSub?.user_name || matchedUac?.name || 'Valued Client'
                ),
                company_name: String(matchedClientUser?.company_name || ''),
                email: targetEmailCheck,
                phone: targetPhoneCheck,
                cnic: targetCnicCheck,
                shop_address: String(matchedClientUser?.shop_address || ''),
                ...(storedHash ? { password_hash: storedHash } : {}),
                ...(storedPlain ? { password: storedPlain, plain_password: storedPlain } : {}),
                otp_verified: Boolean(matchedClientUser?.otp_verified ?? true),
                email_verified: Boolean(matchedClientUser?.email_verified ?? true),
                force_password_reset: false,
                ...commonTelemetryPayload,
                created_at: matchedClientUser?.created_at || matchedSub?.created_at || nowIso,
              },
              timeoutMs: 8000,
            }).catch(() => null)
          : Promise.resolve(null),
        loginClientFilter
          ? callSupabaseProxy({
              table: 'client_users',
              method: 'PATCH',
              query: loginClientFilter,
              payload: {
                device_id: activeDeviceId,
                active_session_token: sessionToken,
                force_logout_at: null,
                forced_logout_at: null,
                is_online: true,
                last_seen: nowIso,
                ...loginNetTelemetry,
                device_model: deviceModel,
                fingerprint_enabled: true,
              },
              timeoutMs: 7000,
            }).catch(() => null)
          : Promise.resolve(null),
        loginSubFilter
          ? callSupabaseProxy({
              table: 'subscriptions',
              method: 'PATCH',
              query: loginSubFilter,
              payload: {
                device_id: activeDeviceId,
                ...loginNetTelemetry,
                ...ownerVipFields,
                last_updated: now,
                updated_at: nowIso,
              },
              timeoutMs: 7000,
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
    } else if (enforceLock && cloudDeviceId && cloudDeviceId !== activeDeviceId) {
      setErrorMsg(
        'Yeh account kisi aur device par registered hai. Admin se Device Reset karwayein.'
      );
      return false;
    } else {
      const targetUserSyncDevId = cloudDeviceId || activeDeviceId;
      await Promise.all([
        matchedUser && loginUserFilter
          ? callSupabaseProxy({
              table: 'users',
              method: 'PATCH',
              query: loginUserFilter,
              payload: {
                ...(!cloudDeviceId ? { device_id: activeDeviceId, user_id: activeDeviceId } : {}),
                ...commonTelemetryPayload,
              },
              timeoutMs: 6000,
            }).catch(() => {})
          : !matchedUser && (matchedClientUser || matchedSub)
          ? callSupabaseProxy({
              table: 'users',
              method: 'POST',
              upsert: true,
              payload: {
                device_id: targetUserSyncDevId,
                user_id: targetUserSyncDevId,
                name: String(
                  matchedClientUser?.name || matchedSub?.user_name || matchedUac?.name || 'Valued Client'
                ),
                company_name: String(matchedClientUser?.company_name || ''),
                email: targetEmailCheck,
                phone: targetPhoneCheck,
                cnic: targetCnicCheck,
                shop_address: String(matchedClientUser?.shop_address || ''),
                ...(storedHash ? { password_hash: storedHash } : {}),
                ...(storedPlain ? { password: storedPlain, plain_password: storedPlain } : {}),
                otp_verified: Boolean(matchedClientUser?.otp_verified ?? true),
                email_verified: Boolean(matchedClientUser?.email_verified ?? true),
                force_password_reset: false,
                ...commonTelemetryPayload,
                created_at: matchedClientUser?.created_at || matchedSub?.created_at || nowIso,
              },
              timeoutMs: 8000,
            }).catch(() => null)
          : Promise.resolve(null),
        loginClientFilter
          ? callSupabaseProxy({
              table: 'client_users',
              method: 'PATCH',
              query: loginClientFilter,
              payload: {
                active_session_token: sessionToken,
                force_logout_at: null,
                forced_logout_at: null,
                is_online: true,
                last_seen: nowIso,
                ...loginNetTelemetry,
                device_model: deviceModel,
                fingerprint_enabled: true,
                ...(!cloudDeviceId ? { device_id: activeDeviceId } : {}),
              },
              timeoutMs: 6000,
            }).catch(() => {})
          : Promise.resolve(null),
        loginSubFilter
          ? callSupabaseProxy({
              table: 'subscriptions',
              method: 'PATCH',
              query: loginSubFilter,
              payload: {
                ...loginNetTelemetry,
                ...(!cloudDeviceId ? { device_id: activeDeviceId } : {}),
                last_updated: now,
                updated_at: nowIso,
              },
              timeoutMs: 6000,
            }).catch(() => {})
          : Promise.resolve(null),
      ]);
    }

    saveActiveSessionToken(sessionToken);
    setManualLoggedOut(false);

    const trialStart =
      [
        matchedSub?.trial_start_ms,
        matchedSub?.trial_start_time,
        matchedUser?.trial_start,
        matchedUser?.trial_start_time,
        matchedClientUser?.trial_start,
        matchedClientUser?.trial_start_time,
        matchedUac?.trial_start_time,
      ]
        .map(parseTimestampMs)
        .find((t) => t > 0) || now;

    const cloudExpiry = isOwner
      ? 0
      : Math.max(
          0,
          ...[
            matchedSub?.activated_until_ms,
            matchedSub?.activated_until,
            matchedSub?.subscription_expiry,
            matchedSub?.expiry_date,
            matchedSub?.expires_at,
            matchedUser?.activated_until_ms,
            matchedUser?.activated_until,
            matchedUser?.subscription_expiry,
            matchedUser?.expiry_date,
            matchedUser?.expires_at,
            matchedClientUser?.activated_until_ms,
            matchedClientUser?.activated_until,
            matchedClientUser?.subscription_expiry,
            matchedClientUser?.expiry_date,
            matchedClientUser?.expires_at,
            matchedUac?.subscription_expiry,
            matchedUac?.expiry_date,
            matchedUac?.subscriptionExpiresAt,
            matchedUac?.activatedUntil,
            matchedUac?.activated_until,
          ].map(parseTimestampMs)
        );

    const sessionDeviceId = isOwner
      ? cloudDeviceId && !cloudDeviceId.startsWith('RESET_')
        ? cloudDeviceId
        : activeDeviceId
      : isDeviceResetOrUnbound
      ? activeDeviceId
      : cloudDeviceId;
    const session: ClientAuthSession = {
      verified: true,
      deviceId: sessionDeviceId,
      userId: String(
        matchedUser?.id ||
          matchedClientUser?.id ||
          matchedUser?.user_id ||
          matchedClientUser?.user_id ||
          sessionDeviceId
      ),
      name: String(
        matchedUser?.name ||
          matchedClientUser?.name ||
          matchedUac?.name ||
          matchedSub?.user_name ||
          (isOwner ? 'Syed Saboor Nawab (Owner)' : 'Valued Client')
      ),
      phone: targetPhoneCheck,
      email: targetEmailCheck,
      cnic: targetCnicCheck,
      shopAddress: String(
        matchedUser?.shop_address ||
          matchedClientUser?.shop_address ||
          matchedUac?.shopAddress ||
          ''
      ),
      companyName: String(
        matchedUser?.company_name ||
          matchedClientUser?.company_name ||
          (isOwner ? 'BOSS ALUMINIUM & GLASS' : '')
      ),
      selfieUrl: sanitizeImageUrl(matchedUser?.selfie_url),
      shopPhotoUrl: sanitizeImageUrl(matchedUser?.shop_photo_url),
      cnicFrontUrl: sanitizeImageUrl(
        matchedUser?.cnic_front_url ||
          matchedUser?.cnic_front ||
          matchedClientUser?.cnic_front_url ||
          matchedClientUser?.cnic_front ||
          matchedSub?.cnic_front_url ||
          matchedSub?.cnic_front ||
          ''
      ),
      cnicBackUrl: sanitizeImageUrl(
        matchedUser?.cnic_back_url ||
          matchedUser?.cnic_back ||
          matchedClientUser?.cnic_back_url ||
          matchedClientUser?.cnic_back ||
          matchedSub?.cnic_back_url ||
          matchedSub?.cnic_back ||
          ''
      ),
      loggedInAt: safeLoginNow,
      trialStartTime: trialStart,
      trialExpiresAt: isOwner
        ? 0
        : preBlockCheck.isExpired && preBlockCheck.expiresAt
        ? preBlockCheck.expiresAt
        : cloudExpiry > 0
        ? Math.max(cloudExpiry, trialStart + getTrialDurationMs(masterCfg))
        : trialStart + getTrialDurationMs(masterCfg),
      activeSessionToken: sessionToken,
      userRole: resolvedRole,
      ...(isOwner
        ? {
            isLifetimeFree: true,
            isActivated: true,
            packagePlan: 'LIFETIME_VIP',
            isBlocked: false,
          }
        : {}),
    };

    if (opts.enrollBiometric && opts.bindOnlyStayOnLogin) {
      const bioRes = await enrollBiometricPasskey({
        deviceId: session.deviceId,
        identifier: session.email || session.phone || session.cnic || rawId,
        userName: session.name,
      });
      if (bioRes.ok && bioRes.credentialId) {
        const nextBinding: BiometricBinding = {
          deviceId: session.deviceId,
          identifier: session.email || session.phone || session.cnic || rawId,
          userName: session.name,
          email: session.email,
          phone: session.phone,
          cnic: session.cnic,
          credentialId: bioRes.credentialId,
          mode: 'WEBAUTHN',
          enrolledAt: now,
        };
        saveBiometricBinding(nextBinding);
        setBiometricBinding(nextBinding);
        setInfoMsg(
          '✅ Hardware Biometric Fingerprint / Windows Hello / FaceID enable ho gaya! Ab "Login with Fingerprint" real sensor prompt ke sath kaam karay ga.'
        );
        return true;
      }
      if (bioRes.requiresPin) {
        setPinModalState({
          mode: 'SETUP',
          pin: '',
          confirmPin: '',
          error: bioRes.error || null,
          identifier: session.email || session.phone || session.cnic || rawId,
          userName: session.name,
          deviceId: session.deviceId,
          email: session.email,
          phone: session.phone,
          cnic: session.cnic,
        });
        return true;
      }
      setErrorMsg(bioRes.error || 'Fingerprint / Biometric prompt cancel ho gaya.');
      return false;
    }

    saveAuthSession(session);
    if (gps) {
      syncGpsToSupabaseUser(session.deviceId, gps);
    }
    onAuthenticated(session);
    return true;
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowSwitchToRegisterHint(false);
    setShowSwitchToLoginHint(false);
    setManualLoggedOut(false);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg('Internet band hai (Offline). Account login karne ke liye internet ON karein; login ke baad app offline bhi chale gi.');
      return;
    }

    setIsLoggingIn(true);
    try {
      await performUniversalLogin({
        identifier: loginIdentifier,
        password: loginPassword,
        skipPasswordCheck: false,
      });
    } catch {
      setErrorMsg('Cloud server se rabta nahi ho saka. Internet connection check karein.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleEnableBiometricOnLoginScreen = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setShowSwitchToRegisterHint(false);
    setShowSwitchToLoginHint(false);

    if (!loginIdentifier.trim()) {
      setErrorMsg(
        'Biometric / Fingerprint enable karne ke liye pehle apna Email, Mobile Number ya CNIC aur Password darj karein.'
      );
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg('Biometric account verify karne ke liye internet ON karein.');
      return;
    }

    setIsBiometricLoggingIn(true);
    try {
      await performUniversalLogin({
        identifier: loginIdentifier,
        password: loginPassword,
        skipPasswordCheck: false,
        enrollBiometric: true,
        bindOnlyStayOnLogin: true,
      });
    } catch {
      setErrorMsg('Biometric enable karte waqt cloud connection error aaya.');
    } finally {
      setIsBiometricLoggingIn(false);
    }
  };

  const handleFingerprintLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setShowSwitchToRegisterHint(false);
    setShowSwitchToLoginHint(false);
    setManualLoggedOut(false);

    const saved = loadBiometricBinding();
    const enteredId = loginIdentifier.trim();

    if (!saved || !saved.credentialId) {
      setErrorMsg(
        'Is device par Fingerprint / Security PIN abhi bind nahi hai. Apna Email/Phone aur Password darj kar ke "Enable Fingerprint / Biometric" dabayein.'
      );
      return;
    }

    if (saved.mode === 'DEVICE_KEY' || saved.credentialId.startsWith('DEVBIO-')) {
      clearBiometricBinding();
      setBiometricBinding(null);
      setErrorMsg(
        'Security policy update: Bina verification direct login band kar diya gaya hai. Password darj kar ke Fingerprint ya 4-digit Security PIN dobara enable karein.'
      );
      return;
    }

    if (saved.mode === 'PIN' || saved.credentialId.startsWith('PIN-')) {
      setPinModalState({
        mode: 'VERIFY',
        pin: '',
        confirmPin: '',
        error: null,
        identifier: enteredId || saved.identifier,
        userName: saved.userName,
        deviceId: saved.deviceId,
        email: saved.email || '',
        phone: saved.phone || '',
        cnic: saved.cnic || '',
      });
      return;
    }

    setIsBiometricLoggingIn(true);
    try {
      const bioVerify = await verifyBiometricPasskey(saved.credentialId);
      if (!bioVerify.ok) {
        if (bioVerify.requiresPinSetup) {
          clearBiometricBinding();
          setBiometricBinding(null);
        }
        setErrorMsg(
          bioVerify.error ||
            'Fingerprint / Biometric verification fail ya cancel ho gayi. Bina verification login allowed nahi.'
        );
        return;
      }

      await performUniversalLogin({
        identifier: enteredId || saved.identifier,
        password: loginPassword,
        skipPasswordCheck: !enteredId || enteredId.toLowerCase() === saved.identifier.toLowerCase(),
        enrollBiometric: false,
      });
    } catch {
      setErrorMsg('Fingerprint login verify karte waqt network error aaya.');
    } finally {
      setIsBiometricLoggingIn(false);
    }
  };

  const handlePinModalSubmit = async () => {
    if (!pinModalState) return;
    if (pinModalState.mode === 'SETUP') {
      const cleanPin = pinModalState.pin.trim();
      const cleanConfirm = pinModalState.confirmPin.trim();
      if (!/^\d{4}$/.test(cleanPin)) {
        setPinModalState((prev) =>
          prev ? { ...prev, error: 'Meharbani kar ke 4 digits (0-9) ka Security PIN darj karein.' } : null
        );
        return;
      }
      if (cleanPin !== cleanConfirm) {
        setPinModalState((prev) =>
          prev ? { ...prev, error: 'Dono PIN codes match nahi kar rahe.' } : null
        );
        return;
      }
      const res = await enrollSecurityPinBinding({
        deviceId: pinModalState.deviceId,
        identifier: pinModalState.identifier,
        userName: pinModalState.userName,
        email: pinModalState.email,
        phone: pinModalState.phone,
        cnic: pinModalState.cnic,
        pin: cleanPin,
      });
      if (!res.ok || !res.binding) {
        setPinModalState((prev) =>
          prev ? { ...prev, error: res.error || 'Security PIN save nahi ho saka.' } : null
        );
        return;
      }
      setBiometricBinding(res.binding);
      setPinModalState(null);
      setErrorMsg(null);
      setInfoMsg(
        '✅ 4-Digit Security PIN set ho gaya! Ab "Login with Fingerprint / Security PIN" par tap kar ke PIN verify karein.'
      );
      return;
    }

    const verifyRes = await verifyBiometricPasskey(biometricBinding?.credentialId, {
      pin: pinModalState.pin,
    });
    if (!verifyRes.ok) {
      if (verifyRes.requiresPinSetup) {
        clearBiometricBinding();
        setBiometricBinding(null);
        setPinModalState(null);
        setErrorMsg(verifyRes.error || 'Security PIN dobara set karein.');
        return;
      }
      setPinModalState((prev) =>
        prev ? { ...prev, error: verifyRes.error || 'Ghalat 4-digit PIN.' } : null
      );
      return;
    }

    const targetId = pinModalState.identifier;
    setPinModalState(null);
    setIsBiometricLoggingIn(true);
    try {
      await performUniversalLogin({
        identifier: targetId,
        password: loginPassword,
        skipPasswordCheck: true,
        enrollBiometric: false,
      });
    } catch {
      setErrorMsg('Security PIN login verify karte waqt network error aaya.');
    } finally {
      setIsBiometricLoggingIn(false);
    }
  };

  // =========================================================================
  // FORGOT PASSWORD FLOW: ACCOUNT LOOKUP -> 6-DIGIT EMAIL OTP -> NEW PASSWORD
  // =========================================================================
  const openForgotPasswordModal = () => {
    setFpForceResetMode(false);
    setFpError(null);
    setFpInfo(null);
    setFpStep('IDENTIFY');
    setFpIdentifier(loginIdentifier.trim());
    setFpOtpInput('');
    setFpNewPassword('');
    setFpConfirmPassword('');
    setShowFpNewPassword(false);
    setShowFpConfirmPassword(false);
    setFpMatchedAccount(null);
    setFpResendCooldownSec(0);
    setShowForgotPasswordModal(true);
  };

  const handleForgotPasswordSendOtp = async (e?: React.FormEvent, isResend = false) => {
    if (e) e.preventDefault();
    setFpError(null);
    setFpInfo(null);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setFpError('Internet band hai (Offline). Password reset karne ke liye Internet ON karein.');
      return;
    }

    const rawId = (isResend && fpMatchedAccount?.email ? fpMatchedAccount.email : fpIdentifier).trim();
    const lowerId = rawId.toLowerCase();
    const isEmailInput = lowerId.includes('@');
    const strippedInput = isEmailInput ? lowerId : stripPhoneWhitespaceAndDashes(lowerId);
    const allDigits = isEmailInput ? '' : normalizeCnicDigits(strippedInput);
    const isStrictCnic =
      !isEmailInput &&
      !strippedInput.startsWith('+') &&
      (allDigits.length === 13 || /^\d{5}-\d{7}-\d$/.test(rawId));
    const phoneDigits = !isEmailInput && !isStrictCnic ? normalizePhoneDigits(strippedInput) : '';
    const cnicDigits = !isEmailInput && isStrictCnic ? allDigits : '';

    if (!rawId || (!isEmailInput && phoneDigits.length < 10 && cnicDigits.length < 13)) {
      setFpError('Apna registered Email address ya Mobile Number (e.g. 0300-1234567) darj karein.');
      return;
    }
    if (isEmailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lowerId)) {
      setFpError('Sahih Email Address darj karein.');
      return;
    }

    setIsFpLoading(true);
    try {
      const formattedPhone = phoneDigits.length >= 10 ? formatPakPhone(strippedInput) : '';
      const formattedCnic = cnicDigits.length === 13 ? formatPakCnic(cnicDigits) : rawId;

      const orFilters: string[] = [];
      const fallbackEqFilters: string[] = [];
      if (isEmailInput) {
        const emailClause = `email.ilike.${encodeURIComponent(lowerId)}`;
        orFilters.push(emailClause);
        fallbackEqFilters.push(emailClause);
      } else if (isStrictCnic) {
        const c1 = `cnic.eq.${encodeURIComponent(formattedCnic)}`;
        const c2 = `cnic.eq.${encodeURIComponent(cnicDigits)}`;
        orFilters.push(
          c1,
          c2,
          `cnic.ilike.${encodeURIComponent(
            `*${cnicDigits.slice(0, 5)}*${cnicDigits.slice(5, 12)}*${cnicDigits.slice(12)}`
          )}`
        );
        fallbackEqFilters.push(c1, c2);
      } else {
        orFilters.push(...buildPakPhoneOrFilterClauses(strippedInput, true));
        fallbackEqFilters.push(...buildPakPhoneOrFilterClauses(strippedInput, false));
      }

      const { usersRes, clientUsersRes } = await queryUsersAndClientUsersByOrFilter({
        primaryClauses: orFilters,
        fallbackEqClauses: fallbackEqFilters,
        limit: 10,
        timeoutMs: 8000,
      });

      if (!usersRes.ok && !clientUsersRes.ok) {
        setFpError(
          `Database connection error (${usersRes.error || clientUsersRes.error || 'Supabase unreachable'}). Internet check karein.`
        );
        return;
      }

      const usersRows = Array.isArray(usersRes.data) ? usersRes.data : [];
      const clientUsersRows = Array.isArray(clientUsersRes.data) ? clientUsersRes.data : [];

      const fpPhoneVariantSet =
        !isEmailInput && !isStrictCnic
          ? new Set(getPakPhoneVariants(strippedInput).map((v) => v.toLowerCase()))
          : null;

      const matchesRec = (rec: any) => {
        if (!rec || typeof rec !== 'object') return false;
        const rEmail = String(rec.email || '').trim().toLowerCase();
        const rPhone = normalizePhoneDigits(rec.phone || '');
        const rCnic = normalizeCnicDigits(rec.cnic || '');
        if (isEmailInput && rEmail && rEmail === lowerId) return true;
        if (phoneDigits.length >= 10 && rPhone && rPhone === phoneDigits) return true;
        if (cnicDigits.length === 13 && rCnic && rCnic === cnicDigits) return true;
        if (fpPhoneVariantSet && fpPhoneVariantSet.has(String(rec.phone || '').trim().toLowerCase())) {
          return true;
        }
        return false;
      };

      const matchedUser = usersRows.find(matchesRec) || null;
      const matchedClientUser = clientUsersRows.find(matchesRec) || null;

      if (!matchedUser && !matchedClientUser) {
        setFpError('Account not found — is Email ya Mobile Number par koi account registered nahi hai.');
        return;
      }

      const accountEmail = String(
        matchedUser?.email ||
          matchedClientUser?.email ||
          (isEmailInput ? rawId.toLowerCase() : '')
      )
        .trim()
        .toLowerCase();

      if (!accountEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accountEmail)) {
        setFpError(
          'Account mila hai lekin iske saath koi valid Email address registered nahi hai. Admin Help (WhatsApp) se rabta karein.'
        );
        return;
      }

      const accountPhone = String(
        matchedUser?.phone || matchedClientUser?.phone || (!isEmailInput ? formattedPhone : '')
      ).trim();
      const accountName = String(
        matchedUser?.name || matchedClientUser?.name || 'Valued Client'
      ).trim();
      const accountDeviceId = String(
        matchedUser?.device_id || matchedClientUser?.device_id || clientDeviceId || ''
      ).trim();

      const userFilter = matchedUser?.id
        ? `id=eq.${encodeURIComponent(String(matchedUser.id))}`
        : matchedUser?.device_id
        ? `device_id=eq.${encodeURIComponent(String(matchedUser.device_id))}`
        : `email=ilike.${encodeURIComponent(accountEmail)}`;

      const clientUserFilter = matchedClientUser?.id
        ? `id=eq.${encodeURIComponent(String(matchedClientUser.id))}`
        : matchedClientUser?.device_id
        ? `device_id=eq.${encodeURIComponent(String(matchedClientUser.device_id))}`
        : accountDeviceId
        ? `device_id=eq.${encodeURIComponent(accountDeviceId)}`
        : `email=ilike.${encodeURIComponent(accountEmail)}`;

      const fallbackOtp = generateSixDigitOtp();
      const nowMs = Date.now();
      const expiresAtMs = nowMs + 10 * 60 * 1000;
      const nowIso = new Date(nowMs).toISOString();
      const expiresAtIso = new Date(expiresAtMs).toISOString();
      const resetSessionToken = `RESET_OTP:${fallbackOtp}:${expiresAtMs}`;

      // Dispatch Supabase 6-digit Email OTP + sync fallback OTP to otp_codes & users/client_users/subscriptions for Admin Panel
      const [sbOtp, otpTableRes, uTokenRes, cuTokenRes] = await Promise.all([
        sendSupabaseEmailOtp(accountEmail, {
          name: accountName,
          phone: accountPhone,
          device_id: accountDeviceId,
        }),
        callSupabaseProxy({
          table: 'otp_codes',
          method: 'POST',
          upsert: false,
          payload: {
            email: accountEmail,
            phone: accountPhone,
            device_id: accountDeviceId,
            otp_code: fallbackOtp,
            code: fallbackOtp,
            purpose: 'PASSWORD_RESET',
            status: 'PENDING',
            expires_at: expiresAtIso,
            created_at: nowIso,
          },
          timeoutMs: 6000,
        }).catch(() => ({ ok: false })),
        matchedUser
          ? callSupabaseProxy({
              table: 'users',
              method: 'PATCH',
              query: userFilter,
              payload: {
                active_session_token: resetSessionToken,
                otp_code: fallbackOtp,
                email_otp: fallbackOtp,
              },
              timeoutMs: 6000,
            }).catch(() => ({ ok: false }))
          : Promise.resolve({ ok: false }),
        matchedClientUser
          ? callSupabaseProxy({
              table: 'client_users',
              method: 'PATCH',
              query: clientUserFilter,
              payload: {
                active_session_token: resetSessionToken,
                otp_code: fallbackOtp,
                email_otp: fallbackOtp,
              },
              timeoutMs: 6000,
            }).catch(() => ({ ok: false }))
          : Promise.resolve({ ok: false }),
        callSupabaseProxy({
          table: 'subscriptions',
          method: 'PATCH',
          query: accountDeviceId
            ? `device_id=eq.${encodeURIComponent(accountDeviceId)}`
            : `email=ilike.${encodeURIComponent(accountEmail)}`,
          payload: {
            otp_code: fallbackOtp,
            email_otp: fallbackOtp,
          },
          timeoutMs: 6000,
        }).catch(() => ({ ok: false })),
      ]);

      const fallbackSaved = Boolean(otpTableRes.ok || uTokenRes.ok || cuTokenRes.ok);

      if (!sbOtp.ok && !fallbackSaved) {
        if (sbOtp.status === 429 || /rate|seconds|limit/i.test(sbOtp.error || '')) {
          setFpError(
            'Email OTP bhejne mein thora waqfa darkar hai — 60 seconds baad dobara try karein.'
          );
          return;
        }
        setFpError(sbOtp.error || 'Email par OTP code nahi bheja ja saka. Dobara try karein.');
        return;
      }

      setFpMatchedAccount({
        matchedUser,
        matchedClientUser,
        email: accountEmail,
        phone: accountPhone,
        name: accountName,
        deviceId: accountDeviceId,
        userFilter,
        clientUserFilter,
      });

      const displayTarget = isEmailInput ? accountEmail : maskEmailForDisplay(accountEmail);
      if (sbOtp.ok) {
        setFpInfo(
          isResend
            ? `Naya 6-digit OTP code (${displayTarget}) par bhej diya gaya hai. Inbox ya Spam folder check karein.`
            : `6-digit OTP code aapke registered Email (${displayTarget}) par bhej diya gaya hai. Inbox ya Spam folder check karein.`
        );
      } else {
        setFpInfo(
          `Email delivery temporary busy (${sbOtp.error || 'rate limit'}) — 60s baad Resend OTP karein ya Boss Admin se (${displayTarget}) ka Reset OTP code hasil karke darj karein.`
        );
      }

      setFpOtpInput('');
      setFpResendCooldownSec(60);
      setFpStep('OTP');
    } catch (err: any) {
      setFpError(err?.message || 'Account verify karte waqt network error aaya.');
    } finally {
      setIsFpLoading(false);
    }
  };

  const handleForgotPasswordVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFpError(null);
    setFpInfo(null);

    if (!fpMatchedAccount) {
      setFpError('Account session expire ho gaya hai. Dobara Email/Phone darj karein.');
      setFpStep('IDENTIFY');
      return;
    }

    const entered = fpOtpInput.trim();
    const isUrlOrToken =
      entered.includes('access_token=') ||
      entered.includes('token_hash=') ||
      entered.includes('token=');
    const cleanCode = isUrlOrToken ? entered : entered.replace(/\s+/g, '');

    if (cleanCode.length < 6) {
      setFpError('Email ya Admin se mila 6-digit OTP code darj karein.');
      return;
    }

    setIsFpLoading(true);
    try {
      // 1) Primary: Verify strict 6-digit Email OTP via Supabase Auth
      const verified = await verifySupabaseEmailOtp(fpMatchedAccount.email, cleanCode);
      if (verified.ok) {
        await syncEmailOtpVerifiedStatus({
          deviceId: fpMatchedAccount.deviceId,
          email: fpMatchedAccount.email,
          phone: fpMatchedAccount.phone,
        }).catch(() => {});
        setFpInfo('Email OTP verify ho gaya! Ab apna naya Password set karein.');
        setFpStep('NEW_PASSWORD');
        return;
      }

      // 2) Fallback: Verify against Supabase otp_codes / users.active_session_token / client_users.active_session_token
      const digitsOnly = cleanCode.replace(/[^0-9]/g, '');
      let fallbackMatched = false;

      if (digitsOnly.length === 6) {
        const [uCheck, cuCheck, otpRowsRes] = await Promise.all([
          fpMatchedAccount.matchedUser
            ? callSupabaseProxy({
                table: 'users',
                method: 'GET',
                query: `${fpMatchedAccount.userFilter}&select=id,active_session_token,otp_code,email_otp&limit=1`,
                timeoutMs: 6000,
              }).catch(() => ({ ok: false, data: null }))
            : Promise.resolve({ ok: false, data: null }),
          fpMatchedAccount.matchedClientUser
            ? callSupabaseProxy({
                table: 'client_users',
                method: 'GET',
                query: `${fpMatchedAccount.clientUserFilter}&select=id,active_session_token,otp_code,email_otp&limit=1`,
                timeoutMs: 6000,
              }).catch(() => ({ ok: false, data: null }))
            : Promise.resolve({ ok: false, data: null }),
          callSupabaseProxy({
            table: 'otp_codes',
            method: 'GET',
            query: `email=ilike.${encodeURIComponent(fpMatchedAccount.email)}&order=created_at.desc&limit=3`,
            timeoutMs: 6000,
          }).catch(() => ({ ok: false, data: null })),
        ]);

        const nowCheckMs = Date.now();
        const checkResetToken = (tokenVal: any) => {
          const s = String(tokenVal || '').trim();
          if (!s.startsWith('RESET_OTP:')) return false;
          const parts = s.split(':');
          const storedCode = parts[1] || '';
          const expMs = Number(parts[2] || 0);
          return storedCode === digitsOnly && (!expMs || nowCheckMs <= expMs);
        };

        const uRow = Array.isArray(uCheck.data) ? uCheck.data[0] : null;
        const cuRow = Array.isArray(cuCheck.data) ? cuCheck.data[0] : null;
        if (
          checkResetToken(uRow?.active_session_token) ||
          checkResetToken(cuRow?.active_session_token) ||
          String(uRow?.otp_code || '').trim() === digitsOnly ||
          String(uRow?.email_otp || '').trim() === digitsOnly ||
          String(cuRow?.otp_code || '').trim() === digitsOnly ||
          String(cuRow?.email_otp || '').trim() === digitsOnly
        ) {
          fallbackMatched = true;
        }

        if (!fallbackMatched && Array.isArray(otpRowsRes.data)) {
          fallbackMatched = otpRowsRes.data.some((row: any) => {
            const rowCode = String(row?.otp_code || row?.code || '').trim();
            const rowStatus = String(row?.status || '').toUpperCase();
            const expMs = row?.expires_at ? Date.parse(row.expires_at) : 0;
            const notExpired = !Number.isFinite(expMs) || expMs <= 0 || nowCheckMs <= expMs;
            return rowCode === digitsOnly && rowStatus !== 'USED' && notExpired;
          });
        }
      }

      if (fallbackMatched) {
        await syncEmailOtpVerifiedStatus({
          deviceId: fpMatchedAccount.deviceId,
          email: fpMatchedAccount.email,
          phone: fpMatchedAccount.phone,
        }).catch(() => {});
        setFpInfo('OTP verify ho gaya! Ab apna naya Password set karein.');
        setFpStep('NEW_PASSWORD');
        return;
      }

      setFpError(
        verified.error || 'OTP code ghalat ya expire ho chuka hai. Dobara check karein.'
      );
    } catch (err: any) {
      setFpError(err?.message || 'OTP verify karte waqt network error aaya.');
    } finally {
      setIsFpLoading(false);
    }
  };

  const handleForgotPasswordSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFpError(null);
    setFpInfo(null);

    if (!fpMatchedAccount) {
      setFpError('Account session expire ho gaya hai. Dobara shuru karein.');
      setFpStep('IDENTIFY');
      return;
    }
    if (fpNewPassword.trim().length < 6) {
      setFpError('Kam az kam 6 characters ka naya Password darj karein.');
      return;
    }
    if (fpNewPassword !== fpConfirmPassword) {
      setFpError('New Password aur Confirm Password aapas mein match nahi kar rahe.');
      return;
    }

    setIsFpLoading(true);
    try {
      const newHash = await hashPasswordSha256(fpNewPassword);
      const uRec = fpMatchedAccount.matchedUser;
      const cuRec = fpMatchedAccount.matchedClientUser;

      const buildPatchPayload = (): Record<string, any> => ({
        password_hash: newHash,
        password: fpNewPassword,
        plain_password: fpNewPassword,
        force_password_reset: false,
        otp_verified: true,
        email_verified: true,
        ...(fpForceResetMode ? {} : { active_session_token: '' }),
      });

      const [uPatchRes, cuPatchRes] = await Promise.all([
        uRec
          ? callSupabaseProxy({
              table: 'users',
              method: 'PATCH',
              query: fpMatchedAccount.userFilter,
              payload: buildPatchPayload(),
              timeoutMs: 9000,
            })
          : callSupabaseProxy({
              table: 'users',
              method: 'PATCH',
              query: `email=ilike.${encodeURIComponent(fpMatchedAccount.email)}`,
              payload: buildPatchPayload(),
              timeoutMs: 7000,
            }).catch(() => ({ ok: true, status: 200, error: undefined })),
        cuRec
          ? callSupabaseProxy({
              table: 'client_users',
              method: 'PATCH',
              query: fpMatchedAccount.clientUserFilter,
              payload: buildPatchPayload(),
              timeoutMs: 9000,
            })
          : callSupabaseProxy({
              table: 'client_users',
              method: 'PATCH',
              query: `email=ilike.${encodeURIComponent(fpMatchedAccount.email)}`,
              payload: buildPatchPayload(),
              timeoutMs: 7000,
            }).catch(() => ({ ok: true, status: 200, error: undefined })),
        syncUserPasswordAndOtpToCloud({
          deviceId: fpMatchedAccount.deviceId,
          email: fpMatchedAccount.email,
          phone: fpMatchedAccount.phone,
          passwordHash: newHash,
          plainPassword: fpNewPassword,
          otpVerified: true,
          emailVerified: true,
          forcePasswordReset: false,
          preserveActiveSessionToken: fpForceResetMode,
        }),
      ]);

      // Mark any pending otp_codes row for this email as USED (non-blocking)
      callSupabaseProxy({
        table: 'otp_codes',
        method: 'PATCH',
        query: `email=ilike.${encodeURIComponent(fpMatchedAccount.email)}&purpose=eq.PASSWORD_RESET`,
        payload: { status: 'USED' },
        timeoutMs: 5000,
      }).catch(() => {});

      const primaryOk = (uRec ? uPatchRes.ok : true) && (cuRec ? cuPatchRes.ok : true);
      if (!primaryOk) {
        const errs: string[] = [];
        if (uRec && !uPatchRes.ok) errs.push(`users: ${uPatchRes.error || `HTTP ${uPatchRes.status}`}`);
        if (cuRec && !cuPatchRes.ok) {
          errs.push(`client_users: ${cuPatchRes.error || `HTTP ${cuPatchRes.status}`}`);
        }
        setFpError(`Password cloud par save nahi ho saka (${errs.join(' | ')}). Dobara try karein.`);
        return;
      }

      // Sync local pending registration draft passwordHash if matching email exists
      try {
        const rawDraft = localStorage.getItem(PENDING_REG_DRAFT_KEY);
        if (rawDraft) {
          const parsedDraft = JSON.parse(rawDraft);
          if (
            parsedDraft &&
            String(parsedDraft.email || '').trim().toLowerCase() === fpMatchedAccount.email
          ) {
            parsedDraft.passwordHash = newHash;
            localStorage.setItem(PENDING_REG_DRAFT_KEY, JSON.stringify(parsedDraft));
          }
        }
      } catch {
        // ignore storage errors
      }

      // Sign out temporary Supabase OTP auth session locally so Google OAuth listener never hijacks Login
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});

      const targetLoginId = fpMatchedAccount.email || fpMatchedAccount.phone || fpIdentifier.trim();
      const wasForceReset = fpForceResetMode;
      const savedPlainPwd = fpNewPassword;

      setLoginIdentifier(targetLoginId);
      setLoginPassword(wasForceReset ? savedPlainPwd : '');
      setShowForgotPasswordModal(false);
      setFpForceResetMode(false);
      setErrorMsg(null);

      if (wasForceReset) {
        const autoLoginOk = await performUniversalLogin({
          identifier: targetLoginId,
          password: savedPlainPwd,
          skipPasswordCheck: true,
          afterForcePasswordReset: true,
        });
        if (!autoLoginOk) {
          setInfoMsg(
            'Naya Password kamyabi se save ho gaya hai! Ab apne Email/Phone aur naye Password se Login karein.'
          );
        }
        return;
      }

      setInfoMsg(
        'Naya Password kamyabi se save ho gaya hai! Ab apne Email/Phone aur naye Password se Login karein.'
      );
    } catch (err: any) {
      setFpError(err?.message || 'Password save karte waqt network error aaya.');
    } finally {
      setIsFpLoading(false);
    }
  };

  // =========================================================================
  // DISPATCH EMAIL OTP VIA STRICT supabase.auth.signInWithOtp
  // =========================================================================
  const dispatchEmailOtp = async (params: {
    cleanName: string;
    cleanPhone: string;
    cleanEmail: string;
  }) => {
    const { cleanName, cleanPhone, cleanEmail } = params;
    const sbOtp = await sendSupabaseEmailOtp(cleanEmail, {
      name: cleanName,
      phone: cleanPhone,
      device_id: clientDeviceId,
    });

    if (!sbOtp.ok) {
      if (sbOtp.status === 429 || /rate|seconds|limit/i.test(sbOtp.error || '')) {
        throw new Error(
          'Email OTP bhejne mein thora waqfa darkar hai — 60 seconds baad dobara try karein.'
        );
      }
      throw new Error(
        sbOtp.error || 'Email par OTP send nahi ho saka. Apna email address verify karein.'
      );
    }

    setResendCooldownSec(60);
  };

  // =========================================================================
  // REGISTER STEP 1: VALIDATE, PASSWORD HASH, DUPLICATE CHECK & SEND OTP
  // =========================================================================
  const handleSendOtpStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowSwitchToRegisterHint(false);
    setShowSwitchToLoginHint(false);

    const cleanName = regName.trim();
    const cleanPhone = formatPakPhone(regPhone);
    const phoneDigits = normalizePhoneDigits(cleanPhone);
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanCnic = formatPakCnic(regCnic);
    const cnicDigits = normalizeCnicDigits(cleanCnic);
    const cleanAddress = regAddress.trim();
    const cleanPassword = regPassword;

    if (cleanName.length < 3) {
      setErrorMsg('Poora naam (Full Name) darj karein.');
      return;
    }
    if (phoneDigits.length < 10) {
      setErrorMsg('Sahih Mobile Number darj karein (e.g. 0300-1234567).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Sahih Email Address darj karein — OTP is email par bheja jaye ga.');
      return;
    }
    if (cnicDigits.length !== 13) {
      setErrorMsg('13 digits CNIC number darj karein (e.g. 37405-1234567-1).');
      return;
    }
    if (cleanAddress.length < 4) {
      setErrorMsg('Shop / Factory Address darj karein.');
      return;
    }
    if (cleanPassword.trim().length < 6) {
      setErrorMsg('Kam az kam 6 characters ka Account Password darj karein.');
      return;
    }
    if (!cnicFrontPhoto || !cnicBackPhoto) {
      setErrorMsg('Please upload a clear CNIC ID Card photo');
      return;
    }

    setIsSendingOtp(true);
    try {
      const activeDeviceId = clientDeviceId || getOrCreateClientDeviceId();
      const macAddress = getOrCreateDeviceMacFingerprint();
      const deviceModel = getDeviceModelName();

      const [usersDupRes, clientUsersDupRes, subsDupRes, masterCfg, publicIp, gpsRes, serverNowMs] =
        await Promise.all([
          fetchDuplicateCheckRows('users', 8000),
          fetchDuplicateCheckRows('client_users', 8000),
          fetchDuplicateCheckRows('subscriptions', 8000),
          fetchMasterEngineConfigFromSupabase(),
          getClientPublicIpAddress(),
          requestMandatoryGpsLocation(),
          fetchSupabaseServerTimeMs(),
        ]);

      if (!usersDupRes.ok && !clientUsersDupRes.ok) {
        setErrorMsg(
          `Database connection error (${usersDupRes.error || clientUsersDupRes.error || 'Supabase unreachable'}). Internet check karein.`
        );
        return;
      }

      const gps = gpsRes.ok ? gpsRes.gps : loadStoredGpsLocation();
      if (gpsRes.ok && gpsRes.gps) {
        setLiveGps(gpsRes.gps);
        setGpsStatus('READY');
        setGpsStatusMsg(gpsRes.message);
      }

      const usersList = usersDupRes.rows;
      const clientUsersList = clientUsersDupRes.rows;
      const subsList = subsDupRes.rows;
      const uacList = Array.isArray(masterCfg?.userAccessControl)
        ? masterCfg.userAccessControl
        : Object.values(masterCfg?.userAccessControl || {});

      const isOwner = isOwnerIdentity({
        email: cleanEmail,
        phone: cleanPhone,
        cnic: cleanCnic,
        masterCfg,
      });

      // Strict Duplicate Check across users & client_users (CNIC, Phone, Email, Device ID)
      const comboMatch = findExistingAccountComboMatch({
        email: cleanEmail,
        phone: cleanPhone,
        cnic: cleanCnic,
        deviceId: activeDeviceId,
        ipAddress: publicIp,
        macAddress,
        usersList,
        clientUsersList,
        subsList,
        uacList,
        identityOnly: isOwner,
      });

      const hasDuplicateMatch = Boolean(
        comboMatch.matchedUser ||
          comboMatch.matchedClientUser ||
          comboMatch.matchedSub ||
          comboMatch.matchedUac
      );

      if (hasDuplicateMatch) {
        if (isOwner) {
          // Load full owner rows before logging in
          const [fullU, fullCu, fullSub] = await Promise.all([
            callSupabaseProxy({
              table: 'users',
              method: 'GET',
              query: `email=ilike.${encodeURIComponent(cleanEmail)}&select=*&limit=5`,
              timeoutMs: 7000,
            }),
            callSupabaseProxy({
              table: 'client_users',
              method: 'GET',
              query: `email=ilike.${encodeURIComponent(cleanEmail)}&select=*&limit=5`,
              timeoutMs: 7000,
            }),
            callSupabaseProxy({
              table: 'subscriptions',
              method: 'GET',
              query: `email=ilike.${encodeURIComponent(cleanEmail)}&select=*&limit=5`,
              timeoutMs: 7000,
            }),
          ]);
          const fullMatchedUser =
            (Array.isArray(fullU.data) && fullU.data[0]) || comboMatch.matchedUser;
          const fullMatchedClientUser =
            (Array.isArray(fullCu.data) && fullCu.data[0]) || comboMatch.matchedClientUser;
          const fullMatchedSub =
            (Array.isArray(fullSub.data) && fullSub.data[0]) || comboMatch.matchedSub;

          await loginIntoMatchedExistingRecord({
            matchedUser: fullMatchedUser,
            matchedClientUser: fullMatchedClientUser,
            matchedSub: fullMatchedSub,
            matchedUac: comboMatch.matchedUac,
            usersList: fullMatchedUser ? [fullMatchedUser] : usersList,
            clientUsersList: fullMatchedClientUser ? [fullMatchedClientUser] : clientUsersList,
            subsList: fullMatchedSub ? [fullMatchedSub] : subsList,
            masterCfg,
            publicIp,
            macAddress,
            deviceModel,
            gps,
            serverNowMs,
            fallbackName: cleanName,
            fallbackEmail: cleanEmail,
            fallbackPhone: cleanPhone,
            fallbackCnic: cleanCnic,
            fallbackAddress: cleanAddress,
          });
          return;
        }
        if (!comboMatch.allowMultiAccount) {
          setOtpPriorTrialCarryForward({
            matchedRows: comboMatch.matchedRows,
            isSelfDeletedMatch: comboMatch.isSelfDeletedMatch,
            matchedLabels: comboMatch.matchedTrialAbuseFields,
          });
        } else {
          setOtpPriorTrialCarryForward(null);
        }
      } else {
        setOtpPriorTrialCarryForward(null);
      }

      // Non-blocking GPS location status check (proceed smoothly even if GPS lock delays)
      if (!isOwner && gpsRes.gps) {
        setLiveGps(gpsRes.gps);
        setGpsStatus('READY');
        setGpsStatusMsg(gpsRes.message);
      }

      const passwordHash = await hashPasswordSha256(cleanPassword);
      setRegPasswordHash(passwordHash);
      setOtpInput('');

      await dispatchEmailOtp({
        cleanName,
        cleanPhone,
        cleanEmail,
      });

      try {
        localStorage.setItem(
          PENDING_REG_DRAFT_KEY,
          JSON.stringify({
            name: cleanName,
            companyName: regCompany.trim(),
            phone: cleanPhone,
            email: cleanEmail,
            cnic: cleanCnic,
            shopAddress: cleanAddress,
            passwordHash,
            cnicFrontPhoto,
            cnicBackPhoto,
            selfiePhoto,
            shopPhoto,
          })
        );
      } catch {
        // ignore quota error
      }

      setInfoMsg(
        hasDuplicateMatch && !comboMatch.allowMultiAccount
          ? `6-digit OTP code aapke Email (${cleanEmail}) par bhej diya gaya hai. Note: Is Phone/CNIC/Email/Device par pehle se trial record maujood hai, is liye purana trial status carry-forward ho ga.`
          : `6-digit OTP code aapke Email (${cleanEmail}) par bhej diya gaya hai. Apna Inbox ya Spam folder check karein.`
      );
      setRegStep('OTP');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Email par OTP bhejne mein masla aaya. Dobara try karein.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldownSec > 0 || isSendingOtp) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSendingOtp(true);
    try {
      await dispatchEmailOtp({
        cleanName: regName.trim(),
        cleanPhone: formatPakPhone(regPhone),
        cleanEmail: regEmail.trim().toLowerCase(),
      });
      setInfoMsg(`Naya OTP code (${regEmail.trim().toLowerCase()}) par bhej diya gaya hai!`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'OTP resend nahi ho saka. Thori der baad try karein.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  // =========================================================================
  // REGISTER STEP 2: STRICT supabase.auth.verifyOtp & SAVE TO SUPABASE
  // =========================================================================
  const handleVerifyOtpAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const entered = otpInput.trim();
    const isUrlOrToken =
      entered.includes('access_token=') ||
      entered.includes('token_hash=') ||
      entered.includes('token=');
    const cleanDigitsOrCode = isUrlOrToken ? entered : entered.replace(/\s+/g, '');
    if (cleanDigitsOrCode.length < 6) {
      setErrorMsg('Email mein aaya 6-digit OTP code (ya confirmation link) darj karein.');
      return;
    }

    const cleanName = regName.trim();
    const cleanPhone = formatPakPhone(regPhone);
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanCnic = formatPakCnic(regCnic);
    const cleanAddress = regAddress.trim();

    setIsVerifyingAndCreating(true);
    try {
      // Strict Supabase Auth verifyOtp — profile is NEVER saved without verified OTP
      const verified = await verifySupabaseEmailOtp(cleanEmail, cleanDigitsOrCode);
      if (!verified.ok) {
        setErrorMsg(
          verified.error || 'OTP code ghalat ya expire ho chuka hai. Dobara check karein.'
        );
        return;
      }

      const activeDeviceId = clientDeviceId || getOrCreateClientDeviceId();
      syncEmailOtpVerifiedStatus({
        deviceId: activeDeviceId,
        email: cleanEmail,
        phone: cleanPhone,
      }).catch(() => {});
      const macAddress = getOrCreateDeviceMacFingerprint();
      const deviceModel = getDeviceModelName();

      const [usersDupRes, clientUsersDupRes, subsDupRes, masterCfg, gpsRes, publicIp, serverNowMs] =
        await Promise.all([
          fetchDuplicateCheckRows('users', 8000),
          fetchDuplicateCheckRows('client_users', 8000),
          fetchDuplicateCheckRows('subscriptions', 8000),
          fetchMasterEngineConfigFromSupabase(),
          requestMandatoryGpsLocation(),
          getClientPublicIpAddress(),
          fetchSupabaseServerTimeMs(),
        ]);

      if (!usersDupRes.ok && !clientUsersDupRes.ok) {
        setErrorMsg(
          `Database connection error (${usersDupRes.error || clientUsersDupRes.error || 'Supabase unreachable'}). Profile save nahi hua.`
        );
        return;
      }

      const gps = gpsRes.ok ? gpsRes.gps : loadStoredGpsLocation();
      if (gpsRes.ok && gpsRes.gps) {
        setLiveGps(gpsRes.gps);
        setGpsStatus('READY');
        setGpsStatusMsg(gpsRes.message);
      }

      const usersList = usersDupRes.rows;
      const clientUsersList = clientUsersDupRes.rows;
      const subsList = subsDupRes.rows;
      const uacList = Array.isArray(masterCfg?.userAccessControl)
        ? masterCfg.userAccessControl
        : Object.values(masterCfg?.userAccessControl || {});

      const effectiveMasterCfg =
        Object.keys(masterCfg || {}).length ? masterCfg : loadCachedMasterEngineConfig();
      const isOwner = isOwnerIdentity({
        email: cleanEmail,
        phone: cleanPhone,
        cnic: cleanCnic,
        masterCfg: effectiveMasterCfg,
      });

      // Final Duplicate Check BEFORE creating any account/trial
      const comboMatch = findExistingAccountComboMatch({
        email: cleanEmail,
        phone: cleanPhone,
        cnic: cleanCnic,
        deviceId: activeDeviceId,
        ipAddress: publicIp,
        macAddress,
        usersList,
        clientUsersList,
        subsList,
        uacList,
        identityOnly: isOwner,
      });

      const hasDuplicateMatch = Boolean(
        comboMatch.matchedUser ||
          comboMatch.matchedClientUser ||
          comboMatch.matchedSub ||
          comboMatch.matchedUac
      );

      let carriedExpiredTrial: ReturnType<typeof computeExpiredTrialCarryForward> | null = null;
      const combinedPriorRows = [
        ...(comboMatch.matchedRows || []),
        ...(otpPriorTrialCarryForward?.matchedRows || []),
      ];

      if (hasDuplicateMatch && isOwner) {
        const [fullU, fullCu, fullSub] = await Promise.all([
          callSupabaseProxy({
            table: 'users',
            method: 'GET',
            query: `email=ilike.${encodeURIComponent(cleanEmail)}&select=*&limit=5`,
            timeoutMs: 7000,
          }),
          callSupabaseProxy({
            table: 'client_users',
            method: 'GET',
            query: `email=ilike.${encodeURIComponent(cleanEmail)}&select=*&limit=5`,
            timeoutMs: 7000,
          }),
          callSupabaseProxy({
            table: 'subscriptions',
            method: 'GET',
            query: `email=ilike.${encodeURIComponent(cleanEmail)}&select=*&limit=5`,
            timeoutMs: 7000,
          }),
        ]);
        const fullMatchedUser =
          (Array.isArray(fullU.data) && fullU.data[0]) || comboMatch.matchedUser;
        const fullMatchedClientUser =
          (Array.isArray(fullCu.data) && fullCu.data[0]) || comboMatch.matchedClientUser;
        const fullMatchedSub =
          (Array.isArray(fullSub.data) && fullSub.data[0]) || comboMatch.matchedSub;

        await loginIntoMatchedExistingRecord({
          matchedUser: fullMatchedUser,
          matchedClientUser: fullMatchedClientUser,
          matchedSub: fullMatchedSub,
          matchedUac: comboMatch.matchedUac,
          usersList: fullMatchedUser ? [fullMatchedUser] : usersList,
          clientUsersList: fullMatchedClientUser ? [fullMatchedClientUser] : clientUsersList,
          subsList: fullMatchedSub ? [fullMatchedSub] : subsList,
          masterCfg: effectiveMasterCfg,
          publicIp,
          macAddress,
          deviceModel,
          gps,
          serverNowMs,
          fallbackName: cleanName,
          fallbackEmail: cleanEmail,
          fallbackPhone: cleanPhone,
          fallbackCnic: cleanCnic,
          fallbackAddress: cleanAddress,
        });
        return;
      }

      const trialStartNow = serverNowMs > 0 ? serverNowMs : getEffectiveServerNowMs() || Date.now();
      if (
        !isOwner &&
        !comboMatch.allowMultiAccount &&
        (hasDuplicateMatch || combinedPriorRows.length > 0 || comboMatch.hasPriorTrialOrAccount)
      ) {
        carriedExpiredTrial = computeExpiredTrialCarryForward(
          combinedPriorRows,
          getTrialDurationMs(effectiveMasterCfg),
          trialStartNow
        );
      }

      // Non-blocking GPS: proceed cleanly with real coordinates whenever captured
      const effectivePlainPassword = regPassword.trim();
      const verifiedOtpDigits = /^\d{6}$/.test(cleanDigitsOrCode) ? cleanDigitsOrCode : '';

      const trialStart = carriedExpiredTrial ? carriedExpiredTrial.trialStartTime : trialStartNow;
      const trialStartIso = new Date(trialStart).toISOString();
      const expiry = isOwner
        ? 0
        : carriedExpiredTrial
        ? carriedExpiredTrial.trialExpiresAt
        : trialStartNow + getTrialDurationMs(effectiveMasterCfg);
      const expiryIso = new Date(isOwner ? trialStart : expiry).toISOString();
      const accountStatusValue = isOwner ? 'ACTIVE' : carriedExpiredTrial ? 'EXPIRED' : 'TRIAL';
      const effectivePasswordHash =
        regPasswordHash || (effectivePlainPassword ? await hashPasswordSha256(regPassword) : '');
      const cleanCompany = regCompany.trim() || `${cleanName} Aluminium & Glass`;
      const sessionToken = generateActiveSessionToken();
      setManualLoggedOut(false);
      saveActiveSessionToken(sessionToken);
      const userRole = resolveUserRole({
        email: cleanEmail,
        phone: cleanPhone,
        cnic: cleanCnic,
        masterCfg: effectiveMasterCfg,
      });

      const existingSameUser =
        [comboMatch.matchedUser, ...usersList].find(
          (r: any) =>
            r &&
            (String(r.email || '').trim().toLowerCase() === cleanEmail ||
              (r.is_self_deleted === true && String(r.device_id || '').trim() === activeDeviceId))
        ) || null;
      const existingSameClient =
        [comboMatch.matchedClientUser, ...clientUsersList].find(
          (r: any) =>
            r &&
            (String(r.email || '').trim().toLowerCase() === cleanEmail ||
              (r.is_self_deleted === true && String(r.device_id || '').trim() === activeDeviceId))
        ) || null;
      const existingSameSub =
        [comboMatch.matchedSub, ...subsList].find(
          (r: any) =>
            r &&
            (String(r.email || '').trim().toLowerCase() === cleanEmail ||
              (r.is_self_deleted === true && String(r.device_id || '').trim() === activeDeviceId))
        ) || null;

      const recordUuid =
        String(existingSameUser?.id || existingSameClient?.id || '').trim() || generateSafeUUID();

      const userPayload: Record<string, any> = {
        id: recordUuid,
        device_id: activeDeviceId,
        user_id: activeDeviceId,
        name: cleanName,
        company_name: cleanCompany,
        phone: cleanPhone,
        email: cleanEmail,
        cnic: cleanCnic,
        shop_address: cleanAddress || gps?.address || gps?.city || '',
        cnic_front: cnicFrontPhoto,
        cnic_back: cnicBackPhoto,
        cnic_front_url: cnicFrontPhoto,
        cnic_back_url: cnicBackPhoto,
        otp_verified: true,
        email_verified: true,
        ...(selfiePhoto ? { selfie_url: selfiePhoto } : {}),
        ...(shopPhoto ? { shop_photo_url: shopPhoto } : {}),
        password_hash: effectivePasswordHash,
        ...(effectivePlainPassword
          ? { password: regPassword, plain_password: regPassword }
          : {}),
        ...(verifiedOtpDigits
          ? { otp_code: verifiedOtpDigits, email_otp: verifiedOtpDigits }
          : {}),
        ip_address: publicIp || '',
        last_ip: publicIp || '',
        mac_address: macAddress,
        device_model: deviceModel,
        fingerprint_enabled: true,
        active_session_token: sessionToken,
        is_online: true,
        last_seen: new Date(trialStartNow).toISOString(),
        is_registered: true,
        is_self_deleted: false,
        is_deleted: false,
        trial_used: true,
        account_status: accountStatusValue,
        status: accountStatusValue,
        is_activated: isOwner,
        is_lifetime: isOwner,
        is_blocked: false,
        block_reason: '',
        subscription_tier: isOwner ? 'LIFETIME_VIP' : 'TRIAL',
        ...(isOwner ? { package_name: 'Lifetime Free VIP Package' } : {}),
        trial_start: trialStartIso,
        ...(isOwner ? {} : { trial_end: expiryIso }),
        trial_start_time: trialStart,
        activated_until: expiry,
        activated_until_ms: expiry,
        subscription_expiry: expiry,
        last_cloud_sync: trialStartNow,
        created_at: trialStartIso,
        ...(gps
          ? {
              latitude: gps.latitude,
              longitude: gps.longitude,
              location_url: gps.locationUrl,
              ...(gps.city ? { gps_city: gps.city } : {}),
              ...(gps.address ? { gps_address: gps.address } : {}),
            }
          : {}),
      };

      const signupNetTelemetry = {
        ...(publicIp ? { ip_address: publicIp, last_ip: publicIp } : {}),
        mac_address: macAddress,
      };

      const subscriptionPayload = {
        device_id: activeDeviceId,
        user_name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        cnic: cleanCnic,
        cnic_front: cnicFrontPhoto,
        cnic_back: cnicBackPhoto,
        cnic_front_url: cnicFrontPhoto,
        cnic_back_url: cnicBackPhoto,
        ...signupNetTelemetry,
        password_hash: effectivePasswordHash,
        ...(effectivePlainPassword
          ? { password: regPassword, plain_password: regPassword }
          : {}),
        ...(verifiedOtpDigits
          ? { otp_code: verifiedOtpDigits, email_otp: verifiedOtpDigits }
          : {}),
        is_self_deleted: false,
        trial_used: true,
        status: accountStatusValue,
        account_status: accountStatusValue,
        is_activated: isOwner,
        is_lifetime: isOwner,
        is_blocked: false,
        subscription_tier: isOwner ? 'LIFETIME_VIP' : 'TRIAL',
        ...(isOwner ? { package_name: 'Lifetime Free VIP Package' } : {}),
        activated_until: expiry,
        activated_until_ms: expiry,
        subscription_expiry: expiry,
        last_updated: trialStartNow,
        updated_at: new Date(trialStartNow).toISOString(),
        created_at: trialStartIso,
      };

      // Strict Database Insert / Reactivation Patch
      const [uRes, cuRes, subRes] = await Promise.all([
        existingSameUser
          ? callSupabaseProxy({
              table: 'users',
              method: 'PATCH',
              query: buildRowPatchFilter(existingSameUser, `email=ilike.${encodeURIComponent(cleanEmail)}`),
              payload: userPayload,
              timeoutMs: 14000,
            })
          : callSupabaseProxy({
              table: 'users',
              method: 'POST',
              upsert: true,
              payload: userPayload,
              timeoutMs: 14000,
            }),
        existingSameClient
          ? callSupabaseProxy({
              table: 'client_users',
              method: 'PATCH',
              query: buildRowPatchFilter(existingSameClient, `email=ilike.${encodeURIComponent(cleanEmail)}`),
              payload: {
                device_id: activeDeviceId,
                name: cleanName,
                email: cleanEmail,
                phone: cleanPhone,
                cnic: cleanCnic,
                shop_address: cleanAddress || gps?.address || gps?.city || '',
                company_name: cleanCompany,
                cnic_front: cnicFrontPhoto,
                cnic_back: cnicBackPhoto,
                cnic_front_url: cnicFrontPhoto,
                cnic_back_url: cnicBackPhoto,
                otp_verified: true,
                email_verified: true,
                role: userRole,
                ...signupNetTelemetry,
                is_self_deleted: false,
                trial_used: true,
                account_status: accountStatusValue,
                status: accountStatusValue,
                trial_start_time: trialStart,
                activated_until: expiry,
                activated_until_ms: expiry,
                device_model: deviceModel,
                fingerprint_enabled: true,
                password_hash: effectivePasswordHash,
                ...(effectivePlainPassword
                  ? { password: regPassword, plain_password: regPassword }
                  : {}),
                ...(verifiedOtpDigits
                  ? { otp_code: verifiedOtpDigits, email_otp: verifiedOtpDigits }
                  : {}),
                active_session_token: sessionToken,
                is_online: true,
                last_seen: new Date(trialStartNow).toISOString(),
              },
              timeoutMs: 10000,
            })
          : callSupabaseProxy({
              table: 'client_users',
              method: 'POST',
              upsert: true,
              payload: {
                id: recordUuid,
                device_id: activeDeviceId,
                name: cleanName,
                email: cleanEmail,
                phone: cleanPhone,
                cnic: cleanCnic,
                shop_address: cleanAddress || gps?.address || gps?.city || '',
                company_name: cleanCompany,
                cnic_front: cnicFrontPhoto,
                cnic_back: cnicBackPhoto,
                cnic_front_url: cnicFrontPhoto,
                cnic_back_url: cnicBackPhoto,
                otp_verified: true,
                email_verified: true,
                role: userRole,
                ...signupNetTelemetry,
                is_self_deleted: false,
                trial_used: true,
                account_status: accountStatusValue,
                status: accountStatusValue,
                trial_start_time: trialStart,
                activated_until: expiry,
                activated_until_ms: expiry,
                device_model: deviceModel,
                fingerprint_enabled: true,
                password_hash: effectivePasswordHash,
                ...(effectivePlainPassword
                  ? { password: regPassword, plain_password: regPassword }
                  : {}),
                ...(verifiedOtpDigits
                  ? { otp_code: verifiedOtpDigits, email_otp: verifiedOtpDigits }
                  : {}),
                active_session_token: sessionToken,
                is_online: true,
                last_seen: new Date(trialStartNow).toISOString(),
                created_at: trialStartIso,
              },
              timeoutMs: 10000,
            }),
        existingSameSub
          ? callSupabaseProxy({
              table: 'subscriptions',
              method: 'PATCH',
              query: buildRowPatchFilter(existingSameSub, `email=ilike.${encodeURIComponent(cleanEmail)}`),
              payload: subscriptionPayload,
              timeoutMs: 10000,
            })
          : callSupabaseProxy({
              table: 'subscriptions',
              method: 'POST',
              upsert: true,
              payload: subscriptionPayload,
              timeoutMs: 10000,
            }),
      ]);

      if (!uRes.ok || !cuRes.ok) {
        const errs: string[] = [];
        if (!uRes.ok) errs.push(`users: ${uRes.error || `HTTP ${uRes.status}`}`);
        if (!cuRes.ok) errs.push(`client_users: ${cuRes.error || `HTTP ${cuRes.status}`}`);
        setErrorMsg(
          `Database save error — profile create nahi hua (${errs.join(' | ')}).`
        );
        return;
      }

      if (!subRes.ok) {
        await callSupabaseProxy({
          table: 'subscriptions',
          method: 'POST',
          upsert: true,
          payload: {
            device_id: activeDeviceId,
            user_name: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            cnic: cleanCnic,
            cnic_front: cnicFrontPhoto,
            cnic_back: cnicBackPhoto,
            cnic_front_url: cnicFrontPhoto,
            cnic_back_url: cnicBackPhoto,
            ...signupNetTelemetry,
            is_self_deleted: false,
            trial_used: true,
            status: accountStatusValue,
            account_status: accountStatusValue,
            is_activated: isOwner,
            is_lifetime: isOwner,
            subscription_tier: isOwner ? 'LIFETIME_VIP' : 'TRIAL',
            activated_until: expiry,
            activated_until_ms: expiry,
            updated_at: new Date(trialStartNow).toISOString(),
          },
          timeoutMs: 8000,
        });
      }

      setManualLoggedOut(false);
      saveActiveSessionToken(sessionToken);

      const session: ClientAuthSession = {
        verified: true,
        deviceId: activeDeviceId,
        userId: recordUuid,
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        cnic: cleanCnic,
        shopAddress: cleanAddress || gps?.address || gps?.city || '',
        companyName: cleanCompany,
        selfieUrl: sanitizeImageUrl(selfiePhoto),
        shopPhotoUrl: sanitizeImageUrl(shopPhoto),
        cnicFrontUrl: sanitizeImageUrl(cnicFrontPhoto),
        cnicBackUrl: sanitizeImageUrl(cnicBackPhoto),
        loggedInAt: trialStartNow,
        trialStartTime: trialStart,
        trialExpiresAt: expiry,
        activeSessionToken: sessionToken,
        userRole,
        ...(isOwner
          ? {
              isLifetimeFree: true,
              isActivated: true,
              packagePlan: 'LIFETIME_VIP',
              isBlocked: false,
            }
          : {}),
      };

      setOtpPriorTrialCarryForward(null);
      try {
        localStorage.removeItem(PENDING_REG_DRAFT_KEY);
      } catch {
        // ignore
      }
      saveAuthSession(session);
      onAuthenticated(session);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Registration complete karte waqt network error aaya.');
    } finally {
      setIsVerifyingAndCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#05070B]/95 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto overflow-x-hidden"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#0C1017] border-2 border-[#F5B738] shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header (Locked Brand & Non-Dismissible Gate) */}
        <div className="px-4 py-3.5 bg-gradient-to-r from-[#121822] via-[#171E2B] to-[#121822] border-b border-[#F5B738]/40 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0C0F14] border-2 border-[#F5B738] p-1 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={!headerLogoFailed && isValidImageSrc(mainLogoUrl) ? mainLogoUrl! : bossLionLogoImg}
                onError={() => setHeaderLogoFailed(true)}
                alt="Boss Aluminium & Glass"
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-[#F5B738] tracking-wide truncate">
                BOSS ALUMINIUM &amp; GLASS
              </h1>
              <p className="text-[10.5px] text-slate-300 truncate">
                Client Verification &amp; Cloud Account Gate
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-[#F5B738]/50 text-[#F5B738] text-[9.5px] font-bold shrink-0">
            Verified Gate
          </span>
        </div>

        {/* 2 Clean Tabs: Login vs Create Account (hidden while completing mandatory Google Shop & CNIC Profile) */}
        {!googleProfileStep && (
          <div className="grid grid-cols-2 gap-1.5 p-2.5 bg-[#090C12] border-b border-slate-800">
            <button
              type="button"
              onClick={() => {
                setActiveTab('LOGIN');
                setErrorMsg(null);
                setShowSwitchToRegisterHint(false);
                setShowSwitchToLoginHint(false);
              }}
              className={`boss-flat-btn py-2 px-2 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'LOGIN'
                  ? 'bg-[#F5B738] text-black shadow-md'
                  : 'bg-[#14181F] text-slate-300 border border-slate-800 hover:border-[#F5B738]/50'
              }`}
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Login (Pehle Se Account Hai)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('REGISTER');
                setErrorMsg(null);
                setShowSwitchToRegisterHint(false);
                setShowSwitchToLoginHint(false);
              }}
              className={`boss-flat-btn py-2 px-2 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'REGISTER'
                  ? 'bg-[#F5B738] text-black shadow-md'
                  : 'bg-[#14181F] text-slate-300 border border-slate-800 hover:border-[#F5B738]/50'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Create Account (Naya Account)</span>
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-4 sm:p-5 space-y-3.5 max-h-[78vh] overflow-y-auto">
          {infoMsg && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-[#F5B738]/50 text-amber-200 text-[11px] flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-[#F5B738] shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/80 text-rose-200 text-[11.5px] space-y-2">
              <div className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {pendingGoogleUser && (
                <button
                  type="button"
                  onClick={() => finalizeGoogleOAuthUser(pendingGoogleUser, true)}
                  disabled={isGoogleAuthenticating}
                  className="boss-flat-btn px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-black text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Enable GPS Location &amp; Complete Google Signup</span>
                </button>
              )}
              {showSwitchToRegisterHint && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('REGISTER');
                    setErrorMsg(null);
                    setShowSwitchToRegisterHint(false);
                  }}
                  className="boss-flat-btn px-3 py-1 rounded-lg bg-[#F5B738] text-black font-black text-[11px] cursor-pointer"
                >
                  Create Account par jayein →
                </button>
              )}
              {showSwitchToLoginHint && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('LOGIN');
                    setLoginIdentifier(formatPakPhone(regPhone) || regEmail.trim());
                    setErrorMsg(null);
                    setShowSwitchToLoginHint(false);
                  }}
                  className="boss-flat-btn px-3 py-1 rounded-lg bg-[#F5B738] text-black font-black text-[11px] cursor-pointer"
                >
                  Login Tab par jayein →
                </button>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* MANDATORY GOOGLE SIGN-IN COMPLETION: SHOP & CNIC PROFILE POPUP  */}
          {/* =============================================================== */}
          {googleProfileStep && (
            <form onSubmit={handleCompleteGoogleProfileSubmit} className="space-y-3">
              <div className="p-3 rounded-xl bg-emerald-950/35 border border-emerald-500/50 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-black text-[#F5B738] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Complete Your Shop &amp; CNIC Profile</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-[9.5px] font-bold">
                    Google Verified ✓
                  </span>
                </div>
                <p className="text-[10.5px] text-slate-300 leading-snug">
                  <strong className="text-white">{googleProfileStep.email}</strong> verify ho chuka hai. App use karne se pehle apna Mobile Number (bina SMS OTP ke), Shop Name, aur CNIC verification mukammal karein.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                    Full Name <span className="text-[#F5B738]">*</span>
                  </label>
                  <input
                    type="text"
                    value={gpName}
                    onChange={(e) => setGpName(e.target.value)}
                    placeholder="Muhammad Kashif"
                    className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                    Mobile Number (No SMS OTP) <span className="text-[#F5B738]">*</span>
                  </label>
                  <input
                    type="tel"
                    value={gpPhone}
                    onChange={(e) => setGpPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs font-mono focus:border-[#F5B738] outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                    Shop / Company Name <span className="text-[#F5B738]">*</span>
                  </label>
                  <input
                    type="text"
                    value={gpCompany}
                    onChange={(e) => setGpCompany(e.target.value)}
                    placeholder="e.g. Bismillah Aluminium & Glass"
                    className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                    CNIC Number (13 Digits) <span className="text-[#F5B738]">*</span>
                  </label>
                  <input
                    type="text"
                    value={gpCnic}
                    onChange={(e) => setGpCnic(e.target.value)}
                    placeholder="37405-1234567-1"
                    className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs font-mono focus:border-[#F5B738] outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                  Shop / Factory Address
                </label>
                <input
                  type="text"
                  value={gpAddress}
                  onChange={(e) => setGpAddress(e.target.value)}
                  placeholder="Main Aluminium Market, City"
                  className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="cursor-pointer rounded-xl bg-[#14181F] border border-dashed border-slate-700 hover:border-[#F5B738] p-2.5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[92px] overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleGpPhotoUpload(e, 'FRONT')}
                    className="hidden"
                  />
                  {isValidImageSrc(gpCnicFront) ? (
                    <>
                      <img
                        src={gpCnicFront}
                        onError={() => setGpCnicFront('')}
                        alt="CNIC Front"
                        className="w-full h-14 object-cover rounded-lg border border-emerald-500/60"
                      />
                      <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> CNIC Front Ready
                      </span>
                    </>
                  ) : (
                    <>
                      {isCompressingGpPhoto === 'FRONT' ? (
                        <RefreshCw className="w-5 h-5 text-[#F5B738] animate-spin" />
                      ) : (
                        <Camera className="w-5 h-5 text-[#F5B738]" />
                      )}
                      <span className="text-[10.5px] font-bold text-white">CNIC Front Photo *</span>
                      <span className="text-[9.5px] text-slate-400 flex items-center gap-1">
                        <Upload className="w-3 h-3" /> Camera / Gallery (&lt;80KB)
                      </span>
                    </>
                  )}
                </label>

                <label className="cursor-pointer rounded-xl bg-[#14181F] border border-dashed border-slate-700 hover:border-[#F5B738] p-2.5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[92px] overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleGpPhotoUpload(e, 'BACK')}
                    className="hidden"
                  />
                  {isValidImageSrc(gpCnicBack) ? (
                    <>
                      <img
                        src={gpCnicBack}
                        onError={() => setGpCnicBack('')}
                        alt="CNIC Back"
                        className="w-full h-14 object-cover rounded-lg border border-emerald-500/60"
                      />
                      <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> CNIC Back Ready
                      </span>
                    </>
                  ) : (
                    <>
                      {isCompressingGpPhoto === 'BACK' ? (
                        <RefreshCw className="w-5 h-5 text-[#F5B738] animate-spin" />
                      ) : (
                        <Camera className="w-5 h-5 text-[#F5B738]" />
                      )}
                      <span className="text-[10.5px] font-bold text-white">CNIC Back Photo *</span>
                      <span className="text-[9.5px] text-slate-400 flex items-center gap-1">
                        <Upload className="w-3 h-3" /> Camera / Gallery (&lt;80KB)
                      </span>
                    </>
                  )}
                </label>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSavingGoogleProfile}
                  onClick={async () => {
                    setGoogleProfileStep(null);
                    setErrorMsg(null);
                    setInfoMsg(null);
                    processedGoogleUserIdRef.current = null;
                    await performCleanSupabaseAndStorageSignOut(true).catch(() => {});
                  }}
                  className="boss-flat-btn px-3 py-2.5 rounded-xl bg-[#14181F] border border-slate-700 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>

                <button
                  type="submit"
                  disabled={isSavingGoogleProfile || isCompressingGpPhoto !== null}
                  className="boss-flat-btn flex-1 py-2.5 px-3 rounded-xl bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSavingGoogleProfile ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying CNIC &amp; Saving Profile...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Save Shop &amp; CNIC Profile &amp; Enter App</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* =============================================================== */}
          {/* TAB A: LOGIN (UNIVERSAL EMAIL/PHONE/CNIC + PASSWORD + BIOMETRIC) */}
          {/* =============================================================== */}
          {!googleProfileStep && activeTab === 'LOGIN' && (
            <form onSubmit={handleLoginSubmit} className="space-y-3">
              {/* Continue with Google Button */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isGoogleAuthenticating || isLoggingIn || isBiometricLoggingIn}
                className="boss-flat-btn w-full py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-2.5 shadow-sm cursor-pointer disabled:opacity-60"
              >
                {isGoogleAuthenticating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-slate-700" />
                    <span>Connecting Google Account...</span>
                  </>
                ) : (
                  <>
                    <GoogleGIcon className="w-4 h-4 shrink-0" />
                    <span>Continue with Google (Direct Auto-Verified Login)</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2 text-[10px] text-slate-500">
                <div className="flex-1 h-px bg-slate-800" />
                <span>YA EMAIL / MOBILE / CNIC SE LOGIN KAREIN</span>
                <div className="flex-1 h-px bg-slate-800" />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Email / Mobile Number / CNIC <span className="text-[#F5B738]">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#F5B738] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="email@gmail.com / 0300-1234567 / 37405-..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#14181F] border border-slate-700 text-white text-xs font-mono focus:border-[#F5B738] outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Account Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#F5B738] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Apna password darj karein"
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <div className="flex items-center justify-end mt-1.5">
                  <button
                    type="button"
                    onClick={openForgotPasswordModal}
                    disabled={isLoggingIn || isBiometricLoggingIn || isGoogleAuthenticating}
                    className="text-[11px] font-bold text-[#F5B738] hover:text-amber-300 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Forgot Password?
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="submit"
                  disabled={isLoggingIn || isBiometricLoggingIn || isGoogleAuthenticating}
                  className="boss-flat-btn w-full py-2.5 px-3 rounded-xl bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isLoggingIn ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>Login &amp; Restore</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleFingerprintLogin}
                  disabled={isLoggingIn || isBiometricLoggingIn || isGoogleAuthenticating}
                  className="boss-flat-btn w-full py-2.5 px-3 rounded-xl bg-[#14181F] border border-[#F5B738]/70 hover:bg-[#F5B738]/15 text-[#F5B738] font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isBiometricLoggingIn ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <Fingerprint className="w-4 h-4 shrink-0" />
                      <span>
                        {biometricBinding?.mode === 'PIN'
                          ? 'Unlock with Security PIN'
                          : 'Login with Fingerprint'}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {pinModalState && (
                <div className="p-3 rounded-xl bg-[#111722] border-2 border-[#F5B738]/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#F5B738] flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5" />
                      {pinModalState.mode === 'SETUP'
                        ? 'Set 4-Digit Security PIN'
                        : 'Verify 4-Digit Security PIN'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPinModalState(null)}
                      className="text-[10px] font-bold text-slate-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <p className="text-[10.5px] text-slate-300 leading-snug">
                    {pinModalState.mode === 'SETUP'
                      ? 'WebView / Device par hardware Biometric sensor available nahi hai. Apna 4-hindso (4-digit) ka Security PIN set karein.'
                      : `Apna account (${pinModalState.identifier}) unlock karne ke liye 4-digit Security PIN darj karein.`}
                  </p>
                  {pinModalState.error && (
                    <div className="p-2 rounded-lg bg-rose-950/70 border border-rose-500/70 text-[10.5px] text-rose-200 font-semibold">
                      {pinModalState.error}
                    </div>
                  )}
                  <div className={pinModalState.mode === 'SETUP' ? 'grid grid-cols-2 gap-2' : ''}>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={pinModalState.pin}
                      onChange={(e) =>
                        setPinModalState((prev) =>
                          prev
                            ? {
                                ...prev,
                                pin: e.target.value.replace(/[^0-9]/g, '').slice(0, 4),
                                error: null,
                              }
                            : null
                        )
                      }
                      placeholder="4-Digit PIN"
                      className="w-full py-2 px-3 rounded-lg bg-[#0B0F16] border border-slate-700 text-center font-mono text-sm font-black tracking-[0.35em] text-[#F5B738] focus:border-[#F5B738] outline-none"
                    />
                    {pinModalState.mode === 'SETUP' && (
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={pinModalState.confirmPin}
                        onChange={(e) =>
                          setPinModalState((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  confirmPin: e.target.value.replace(/[^0-9]/g, '').slice(0, 4),
                                  error: null,
                                }
                              : null
                          )
                        }
                        placeholder="Confirm PIN"
                        className="w-full py-2 px-3 rounded-lg bg-[#0B0F16] border border-slate-700 text-center font-mono text-sm font-black tracking-[0.35em] text-[#F5B738] focus:border-[#F5B738] outline-none"
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handlePinModalSubmit}
                    className="boss-flat-btn w-full py-2 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs cursor-pointer"
                  >
                    {pinModalState.mode === 'SETUP'
                      ? 'Save 4-Digit Security PIN'
                      : 'Verify PIN & Login'}
                  </button>
                </div>
              )}

              {!biometricBinding?.credentialId ||
              biometricBinding.mode === 'DEVICE_KEY' ||
              biometricBinding.credentialId.startsWith('DEVBIO-') ? (
                <button
                  type="button"
                  onClick={handleEnableBiometricOnLoginScreen}
                  disabled={isLoggingIn || isBiometricLoggingIn || isGoogleAuthenticating}
                  className="boss-flat-btn w-full py-2 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Fingerprint className="w-3.5 h-3.5 shrink-0" />
                  <span>Enable Fingerprint / Biometric (Sensor or 4-Digit PIN)</span>
                </button>
              ) : (
                <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[10.5px] text-emerald-300 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate">
                    <Fingerprint className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                    <span className="truncate">
                      Linked ({biometricBinding.mode === 'PIN' ? '4-Digit Security PIN' : 'Hardware Biometric'}):{' '}
                      <strong>{biometricBinding.userName}</strong> ({biometricBinding.identifier})
                    </span>
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10.5px] text-slate-400">
                <span className="flex items-center gap-1 text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Boss Cloud Encrypted Security</span>
                </span>
                <a
                  href={`https://wa.me/923105524225?text=${encodeURIComponent(
                    `Assalam-o-Alaikum Boss Admin, mujhe account login / password reset mein help chahiye.${loginIdentifier ? ` Account: ${loginIdentifier}` : ''}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-400 hover:underline font-bold"
                >
                  Admin Help (WhatsApp)
                </a>
              </div>
            </form>
          )}

          {/* =============================================================== */}
          {/* TAB B: CREATE ACCOUNT (GOOGLE + PASSWORD + CNIC + EMAIL OTP)    */}
          {/* =============================================================== */}
          {!googleProfileStep && activeTab === 'REGISTER' && regStep === 'FORM' && (
            <form onSubmit={handleSendOtpStep} className="space-y-3">
              {/* Continue with Google Button */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isGoogleAuthenticating || isSendingOtp}
                className="boss-flat-btn w-full py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-2.5 shadow-sm cursor-pointer disabled:opacity-60"
              >
                {isGoogleAuthenticating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-slate-700" />
                    <span>Creating Auto-Verified Account...</span>
                  </>
                ) : (
                  <>
                    <GoogleGIcon className="w-4 h-4 shrink-0" />
                    <span>Continue with Google (Instant Verified ID)</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2 text-[10px] text-slate-500">
                <div className="flex-1 h-px bg-slate-800" />
                <span>YA FORM BHAR KAR ACCOUNT BANAYEIN</span>
                <div className="flex-1 h-px bg-slate-800" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                    Full Name <span className="text-[#F5B738]">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g. Tariq Mehmood"
                      className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                    Mobile Number <span className="text-[#F5B738]">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="0300-1234567"
                      className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white font-mono text-xs focus:border-[#F5B738] outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                    Email Address (OTP yahan aaye ga) <span className="text-[#F5B738]">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="name@email.com"
                      className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                    CNIC Number <span className="text-[#F5B738]">*</span>
                  </label>
                  <div className="relative">
                    <CreditCard className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={regCnic}
                      onChange={(e) => setRegCnic(formatPakCnic(e.target.value))}
                      placeholder="37405-1234567-1"
                      maxLength={15}
                      className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white font-mono text-xs focus:border-[#F5B738] outline-none"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                    Shop / Factory Address <span className="text-[#F5B738]">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      placeholder="Main Aluminium Market, City"
                      className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                    Set Account Password <span className="text-[#F5B738]">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      minLength={6}
                      className="w-full pl-8 pr-9 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5 cursor-pointer"
                      aria-label="Toggle registration password"
                    >
                      {showRegPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-300 mb-1">
                  Company / Shop Name
                </label>
                <input
                  type="text"
                  value={regCompany}
                  onChange={(e) => setRegCompany(e.target.value)}
                  placeholder="e.g. Bismillah Aluminium & Glass"
                  className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                />
              </div>

              {/* CNIC Front & Back + Selfie & Shop Photo Uploads */}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="cursor-pointer rounded-xl bg-[#14181F] border border-dashed border-slate-700 hover:border-[#F5B738] p-2.5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[92px] overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoUpload(e, 'FRONT')}
                    className="hidden"
                  />
                  {isValidImageSrc(cnicFrontPhoto) ? (
                    <>
                      <img
                        src={cnicFrontPhoto}
                        onError={() => setCnicFrontPhoto('')}
                        alt="CNIC Front"
                        className="w-full h-14 object-cover rounded-lg border border-emerald-500/60"
                      />
                      <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> CNIC Front Ready
                      </span>
                    </>
                  ) : (
                    <>
                      {isCompressingPhoto === 'FRONT' ? (
                        <RefreshCw className="w-5 h-5 text-[#F5B738] animate-spin" />
                      ) : (
                        <Camera className="w-5 h-5 text-[#F5B738]" />
                      )}
                      <span className="text-[10.5px] font-bold text-white">CNIC Front Photo *</span>
                      <span className="text-[9.5px] text-slate-400 flex items-center gap-1">
                        <Upload className="w-3 h-3" /> Camera / Gallery
                      </span>
                    </>
                  )}
                </label>

                <label className="cursor-pointer rounded-xl bg-[#14181F] border border-dashed border-slate-700 hover:border-[#F5B738] p-2.5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[92px] overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoUpload(e, 'BACK')}
                    className="hidden"
                  />
                  {isValidImageSrc(cnicBackPhoto) ? (
                    <>
                      <img
                        src={cnicBackPhoto}
                        onError={() => setCnicBackPhoto('')}
                        alt="CNIC Back"
                        className="w-full h-14 object-cover rounded-lg border border-emerald-500/60"
                      />
                      <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> CNIC Back Ready
                      </span>
                    </>
                  ) : (
                    <>
                      {isCompressingPhoto === 'BACK' ? (
                        <RefreshCw className="w-5 h-5 text-[#F5B738] animate-spin" />
                      ) : (
                        <Camera className="w-5 h-5 text-[#F5B738]" />
                      )}
                      <span className="text-[10.5px] font-bold text-white">CNIC Back Photo *</span>
                      <span className="text-[9.5px] text-slate-400 flex items-center gap-1">
                        <Upload className="w-3 h-3" /> Camera / Gallery
                      </span>
                    </>
                  )}
                </label>

                <label className="cursor-pointer rounded-xl bg-[#14181F] border border-dashed border-slate-700 hover:border-[#F5B738] p-2.5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[84px] overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    onChange={(e) => handlePhotoUpload(e, 'SELFIE')}
                    className="hidden"
                  />
                  {isValidImageSrc(selfiePhoto) ? (
                    <>
                      <img
                        src={selfiePhoto}
                        onError={() => setSelfiePhoto('')}
                        alt="Selfie Photo"
                        className="w-full h-14 object-cover rounded-lg border border-emerald-500/60"
                      />
                      <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Selfie Ready
                      </span>
                    </>
                  ) : (
                    <>
                      {isCompressingPhoto === 'SELFIE' ? (
                        <RefreshCw className="w-4 h-4 text-sky-400 animate-spin" />
                      ) : (
                        <Camera className="w-4 h-4 text-sky-400" />
                      )}
                      <span className="text-[10px] font-bold text-slate-200">Selfie Photo (Optional)</span>
                    </>
                  )}
                </label>

                <label className="cursor-pointer rounded-xl bg-[#14181F] border border-dashed border-slate-700 hover:border-[#F5B738] p-2.5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[84px] overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => handlePhotoUpload(e, 'SHOP')}
                    className="hidden"
                  />
                  {isValidImageSrc(shopPhoto) ? (
                    <>
                      <img
                        src={shopPhoto}
                        onError={() => setShopPhoto('')}
                        alt="Shop Photo"
                        className="w-full h-14 object-cover rounded-lg border border-emerald-500/60"
                      />
                      <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Shop Photo Ready
                      </span>
                    </>
                  ) : (
                    <>
                      {isCompressingPhoto === 'SHOP' ? (
                        <RefreshCw className="w-4 h-4 text-amber-400 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4 text-amber-400" />
                      )}
                      <span className="text-[10px] font-bold text-slate-200">Shop / Factory Photo</span>
                    </>
                  )}
                </label>
              </div>

              {/* Mandatory GPS Location Requirement Indicator */}
              <div
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-[11px] ${
                  gpsStatus === 'READY' && liveGps
                    ? 'bg-emerald-950/35 border-emerald-500/60 text-emerald-200'
                    : 'bg-amber-950/35 border-amber-500/70 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin
                    className={`w-4 h-4 shrink-0 ${
                      gpsStatus === 'READY' && liveGps ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="font-bold truncate">
                      {gpsStatus === 'READY' && liveGps
                        ? `GPS Location Active (${liveGps.latitude}, ${liveGps.longitude})`
                        : gpsStatus === 'CHECKING'
                        ? 'Checking GPS Location...'
                        : 'GPS Location Required (Must Be ON)'}
                    </div>
                    <div className="text-[10px] opacity-85 truncate">
                      {gpsStatus === 'READY' && liveGps
                        ? 'Account create karte waqt aapki location save hogi'
                        : gpsStatusMsg || 'Account banane ke liye Mobile/Browser Location ON karein'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => ensureMandatoryGpsForNewAccount(true)}
                  disabled={gpsStatus === 'CHECKING'}
                  className={`boss-flat-btn px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 cursor-pointer ${
                    gpsStatus === 'READY' && liveGps
                      ? 'bg-emerald-500/20 border border-emerald-500/60 text-emerald-200 hover:bg-emerald-500 hover:text-black'
                      : 'bg-[#F5B738] text-black hover:bg-amber-400'
                  }`}
                >
                  {gpsStatus === 'CHECKING' ? 'Checking...' : gpsStatus === 'READY' ? 'Refresh GPS' : 'Turn On GPS'}
                </button>
              </div>

              <button
                type="submit"
                disabled={isSendingOtp || isCompressingPhoto !== null || isGoogleAuthenticating}
                className="boss-flat-btn w-full py-2.5 rounded-xl bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isSendingOtp ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Sending OTP to Email...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>Send Email OTP &amp; Continue</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* =============================================================== */}
          {/* TAB B STEP 2: EMAIL OTP VERIFICATION (NO ON-SCREEN OTP)         */}
          {/* =============================================================== */}
          {!googleProfileStep && activeTab === 'REGISTER' && regStep === 'OTP' && (
            <form onSubmit={handleVerifyOtpAndRegister} className="space-y-3.5">
              <div className="p-3 rounded-xl bg-[#14181F] border border-[#F5B738]/40 space-y-1 text-xs">
                <div className="font-bold text-[#F5B738] flex items-center gap-1.5">
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>Email OTP Verification ({regEmail.trim()})</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">
                  Aapke email address par 6-digit verification code bheja gaya hai. Apna <strong>Inbox ya Spam folder</strong> check karke code neechay darj karein.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-slate-300">
                    Enter 6-Digit Email OTP Code <span className="text-[#F5B738]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldownSec > 0 || isSendingOtp}
                    className="text-[10.5px] font-bold text-[#F5B738] hover:underline disabled:text-slate-500 cursor-pointer"
                  >
                    {resendCooldownSec > 0 ? `Resend in ${resendCooldownSec}s` : 'Resend Email OTP'}
                  </button>
                </div>
                <input
                  type="text"
                  value={otpInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (
                      val.includes('http') ||
                      val.includes('access_token=') ||
                      val.includes('token_hash=') ||
                      val.includes('token=')
                    ) {
                      setOtpInput(val);
                    } else {
                      setOtpInput(val.replace(/[^0-9]/g, '').slice(0, 8));
                    }
                  }}
                  placeholder="Enter 6-Digit Email OTP Code"
                  className={`w-full py-2.5 px-3 rounded-xl bg-[#14181F] border-2 border-[#F5B738]/70 text-center font-mono font-black text-[#F5B738] focus:border-[#F5B738] outline-none ${
                    otpInput.length > 10
                      ? 'text-xs tracking-normal'
                      : 'text-lg tracking-[0.35em]'
                  }`}
                  required
                />
                <p className="mt-1.5 text-[10px] text-slate-400 leading-snug">
                  Apne Email Inbox ya Spam folder mein aaya hua <strong className="text-slate-200">6-digit numeric OTP code</strong> yahan darj karein.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRegStep('FORM');
                    setErrorMsg(null);
                  }}
                  className="boss-flat-btn px-3 py-2.5 rounded-xl bg-[#14181F] border border-slate-700 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>

                <button
                  type="submit"
                  disabled={isVerifyingAndCreating || otpInput.length < 6}
                  className="boss-flat-btn flex-1 py-2.5 rounded-xl bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isVerifyingAndCreating ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Saving Account to Admin Cloud...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verify Email OTP &amp; Create Account</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* FORGOT PASSWORD MODAL OVERLAY                                       */}
      {/* =================================================================== */}
      {showForgotPasswordModal && (
        <div
          className="fixed inset-0 z-[60] bg-[#05070B]/85 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0C1017] border-2 border-[#F5B738] shadow-2xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 py-3 bg-gradient-to-r from-[#121822] via-[#171E2B] to-[#121822] border-b border-[#F5B738]/40 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#F5B738]/15 border border-[#F5B738]/50 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4 text-[#F5B738]" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-black text-[#F5B738] truncate">
                    {fpForceResetMode ? 'Verify Email & Set New Password' : 'Reset Account Password'}
                  </h2>
                  <p className="text-[10px] text-slate-300 truncate">
                    {fpForceResetMode
                      ? fpStep === 'OTP'
                        ? 'Step 1 of 2: 6-Digit Email OTP Verification'
                        : 'Step 2 of 2: Set New Password & Login'
                      : fpStep === 'IDENTIFY'
                      ? 'Step 1 of 3: Account Lookup (Email / Phone)'
                      : fpStep === 'OTP'
                      ? 'Step 2 of 3: 6-Digit Email OTP Verification'
                      : 'Step 3 of 3: Set New Password'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowForgotPasswordModal(false);
                  setFpForceResetMode(false);
                }}
                disabled={isFpLoading}
                className="p-1.5 rounded-lg bg-[#14181F] border border-slate-700 text-slate-300 hover:text-white hover:border-[#F5B738]/60 cursor-pointer disabled:opacity-50"
                aria-label="Close Forgot Password modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 space-y-3">
              {fpInfo && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-[#F5B738]/50 text-amber-200 text-[11px] flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-[#F5B738] shrink-0 mt-0.5" />
                  <span>{fpInfo}</span>
                </div>
              )}

              {fpError && (
                <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/80 text-rose-200 text-[11px] flex items-start gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{fpError}</span>
                </div>
              )}

              {/* STEP 1: IDENTIFY ACCOUNT */}
              {fpStep === 'IDENTIFY' && (
                <form onSubmit={(e) => handleForgotPasswordSendOtp(e, false)} className="space-y-3">
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Apna registered <strong className="text-[#F5B738]">Email Address</strong> ya{' '}
                    <strong className="text-[#F5B738]">Mobile Number</strong> darj karein. Account verify karne ke baad aapke registered email par 6-digit OTP bheja jaye ga.
                  </p>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Registered Email / Mobile Number <span className="text-[#F5B738]">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#F5B738] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={fpIdentifier}
                        onChange={(e) => setFpIdentifier(e.target.value)}
                        placeholder="email@gmail.com ya 0300-1234567"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#14181F] border border-slate-700 text-white text-xs font-mono focus:border-[#F5B738] outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowForgotPasswordModal(false)}
                      disabled={isFpLoading}
                      className="boss-flat-btn px-3 py-2.5 rounded-xl bg-[#14181F] border border-slate-700 text-slate-300 hover:text-white text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isFpLoading}
                      className="boss-flat-btn flex-1 py-2.5 px-3 rounded-xl bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isFpLoading ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Checking &amp; Sending OTP...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-4 h-4" />
                          <span>Find Account &amp; Send OTP</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: 6-DIGIT EMAIL OTP VERIFICATION */}
              {fpStep === 'OTP' && (
                <form onSubmit={handleForgotPasswordVerifyOtp} className="space-y-3">
                  <div className="p-2.5 rounded-xl bg-[#14181F] border border-[#F5B738]/40 text-[11px] space-y-1">
                    <div className="font-bold text-[#F5B738] flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        OTP Sent ({maskEmailForDisplay(fpMatchedAccount?.email || '')})
                      </span>
                    </div>
                    <p className="text-slate-300 leading-snug">
                      Email Inbox/Spam (ya Admin Panel) se 6-digit OTP code darj karke verify karein.
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-slate-300">
                        6-Digit OTP Code <span className="text-[#F5B738]">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleForgotPasswordSendOtp(undefined, true)}
                        disabled={fpResendCooldownSec > 0 || isFpLoading}
                        className="text-[10.5px] font-bold text-[#F5B738] hover:underline disabled:text-slate-500 cursor-pointer"
                      >
                        {fpResendCooldownSec > 0
                          ? `Resend in ${fpResendCooldownSec}s`
                          : 'Resend Email OTP'}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={fpOtpInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (
                          val.includes('http') ||
                          val.includes('access_token=') ||
                          val.includes('token_hash=') ||
                          val.includes('token=')
                        ) {
                          setFpOtpInput(val);
                        } else {
                          setFpOtpInput(val.replace(/[^0-9]/g, '').slice(0, 8));
                        }
                      }}
                      placeholder="Enter 6-Digit OTP Code"
                      className={`w-full py-2.5 px-3 rounded-xl bg-[#14181F] border-2 border-[#F5B738]/70 text-center font-mono font-black text-[#F5B738] focus:border-[#F5B738] outline-none ${
                        fpOtpInput.length > 10
                          ? 'text-xs tracking-normal'
                          : 'text-lg tracking-[0.35em]'
                      }`}
                      required
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (fpForceResetMode) {
                          setShowForgotPasswordModal(false);
                          setFpForceResetMode(false);
                        } else {
                          setFpStep('IDENTIFY');
                        }
                        setFpError(null);
                        setFpInfo(null);
                      }}
                      disabled={isFpLoading}
                      className="boss-flat-btn px-3 py-2.5 rounded-xl bg-[#14181F] border border-slate-700 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{fpForceResetMode ? 'Cancel' : 'Back'}</span>
                    </button>
                    <button
                      type="submit"
                      disabled={isFpLoading || fpOtpInput.trim().length < 6}
                      className="boss-flat-btn flex-1 py-2.5 px-3 rounded-xl bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isFpLoading ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Verifying OTP...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>Verify 6-Digit OTP</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: NEW PASSWORD & CONFIRM PASSWORD */}
              {fpStep === 'NEW_PASSWORD' && (
                <form onSubmit={handleForgotPasswordSaveNewPassword} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      New Password (min 6 chars) <span className="text-[#F5B738]">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#F5B738] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showFpNewPassword ? 'text' : 'password'}
                        value={fpNewPassword}
                        onChange={(e) => setFpNewPassword(e.target.value)}
                        placeholder="Kam az kam 6 characters"
                        minLength={6}
                        className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowFpNewPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 cursor-pointer"
                        aria-label="Toggle new password visibility"
                      >
                        {showFpNewPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Confirm Password <span className="text-[#F5B738]">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#F5B738] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showFpConfirmPassword ? 'text' : 'password'}
                        value={fpConfirmPassword}
                        onChange={(e) => setFpConfirmPassword(e.target.value)}
                        placeholder="Dobara naya password darj karein"
                        minLength={6}
                        className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowFpConfirmPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 cursor-pointer"
                        aria-label="Toggle confirm password visibility"
                      >
                        {showFpConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isFpLoading}
                    className="boss-flat-btn w-full py-2.5 px-3 rounded-xl bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isFpLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Saving New Password...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {fpForceResetMode
                            ? 'Save New Password & Login'
                            : 'Save New Password & Return to Login'}
                        </span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
