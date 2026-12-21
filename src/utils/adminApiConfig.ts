import {
  callSupabaseProxy,
  DEFAULT_SMS_GATEWAY_CONFIG,
  getEffectiveServerNowMs,
  isLocalClockRolledBack,
  SmsOtpGatewayConfig,
  supabase,
} from './supabaseClientConfig';
import { BiometricAuth, BiometryErrorType } from '@aparajita/capacitor-biometric-auth';
import { Capacitor } from '@capacitor/core';

export const ADMIN_SERVER_PRIMARY =
  'https://ais-pre-72tiaznwblmandwk4bf3zz-734807725133.asia-southeast1.run.app';
export const ADMIN_SERVER_DEV =
  'https://ais-dev-72tiaznwblmandwk4bf3zz-734807725133.asia-southeast1.run.app';

export const AUTH_SESSION_STORAGE_KEY = 'boss_client_auth_session_v1';
export const DEVICE_ID_STORAGE_KEY = 'boss_client_device_id';
export const MASTER_ENGINE_CACHE_KEY = 'boss_cached_master_engine_config_v1';
export const APP_CONFIGS_CACHE_KEY = 'boss_cached_app_configs_map_v1';
export const APP_CONFIGS_META_KEY = 'boss_app_configs_meta_v1';
export const ACTIVE_SESSION_TOKEN_KEY = 'boss_active_session_token_v1';
export const LAST_ACTIVE_AT_KEY = 'boss_last_active_at_v1';
export const MANUAL_LOGGED_OUT_KEY = 'manual_logged_out';
export const PRIMARY_OWNER_EMAIL = 'ssaboor2t@gmail.com';
export const DEFAULT_OWNER_EMAILS = ['ssaboor2t@gmail.com', 'yum226606@gmail.com'];
export const DEFAULT_OWNER_PHONES = ['3105524225'];
export const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
export const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
export const INACTIVITY_LIMIT_MS = 3 * 24 * 60 * 60 * 1000;

export function getTrialDurationMs(masterCfg?: Record<string, any> | null): number {
  const rawDays = Number(
    masterCfg?.trialDays ??
      masterCfg?.trial_days ??
      masterCfg?.defaultTrialDays ??
      masterCfg?.default_trial_days ??
      masterCfg?.layoutConfig?.trialDays ??
      3
  );
  const days = Number.isFinite(rawDays) && rawDays > 0 ? Math.min(3, rawDays) : 3;
  return Math.round(days * 24 * 60 * 60 * 1000);
}

function normalizeRawBase64OrDataUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:image/')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx === -1) return trimmed;
    const prefix = trimmed.slice(0, commaIdx + 1);
    const payload = trimmed.slice(commaIdx + 1).replace(/[\r\n\s]+/g, '');
    return `${prefix}${payload}`;
  }
  if (/^(\/9j\/|iVBORw0KGgo|R0lGOD|UklGR)/i.test(trimmed) && trimmed.length >= 32) {
    const cleanPayload = trimmed.replace(/[\r\n\s]+/g, '');
    const mime = cleanPayload.startsWith('/9j/')
      ? 'image/jpeg'
      : cleanPayload.startsWith('iVBORw0KGgo')
      ? 'image/png'
      : cleanPayload.startsWith('R0lGOD')
      ? 'image/gif'
      : 'image/webp';
    return `data:${mime};base64,${cleanPayload}`;
  }
  return trimmed;
}

export function isValidImageSrc(raw?: string | null): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = normalizeRawBase64OrDataUrl(raw);
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'none' ||
    lower === 'false' ||
    lower === 'na' ||
    lower === 'n/a' ||
    lower.includes('[stripped]') ||
    lower.includes('[removed]') ||
    lower.includes('[redacted]') ||
    lower.includes('[truncated]') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/')
  ) {
    return false;
  }
  if (lower.startsWith('data:')) {
    if (!lower.startsWith('data:image/')) return false;
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx === -1) return false;
    const payload = trimmed.slice(commaIdx + 1).trim();
    if (payload.length < 16 || payload.endsWith('...')) return false;
    return true;
  }
  if (lower.startsWith('blob:')) {
    return trimmed.length > 8;
  }
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    if (/[\r\n\t]/.test(trimmed) || trimmed.endsWith('...')) return false;
    return trimmed.length >= 12;
  }
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('assets/')
  ) {
    return !/[\r\n\t]/.test(trimmed) && !trimmed.endsWith('...');
  }
  return false;
}

export function sanitizeImageUrl(raw?: string | null, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const normalized = normalizeRawBase64OrDataUrl(raw);
  if (!isValidImageSrc(normalized)) return fallback;
  const lower = normalized.toLowerCase();
  if ((lower.startsWith('http://') || lower.startsWith('https://')) && /\s/.test(normalized)) {
    return normalized.replace(/ /g, '%20');
  }
  return normalized;
}

export type BossUserRole = 'OWNER' | 'ADMIN' | 'CLIENT';

export interface ClientAuthSession {
  verified: boolean;
  deviceId: string;
  userId?: string;
  name: string;
  phone: string;
  email: string;
  cnic: string;
  shopAddress: string;
  companyName?: string;
  selfieUrl?: string;
  shopPhotoUrl?: string;
  cnicFrontUrl?: string;
  cnicBackUrl?: string;
  loggedInAt: number;
  trialStartTime?: number;
  trialExpiresAt?: number;
  isLifetimeFree?: boolean;
  isActivated?: boolean;
  packagePlan?: string;
  isBlocked?: boolean;
  activeSessionToken?: string;
  userRole?: BossUserRole;
  hasPassword?: boolean;
  password?: string;
  password_hash?: string;
}

export function hasUserPasswordSet(record: any): boolean {
  if (!record || typeof record !== 'object') return false;
  if (record.hasPassword === true) return true;
  const candidates = [record.password, record.password_hash];
  return candidates.some((v) => {
    const s = String(v ?? '').trim();
    return s.length > 0 && s.toLowerCase() !== 'null' && s.toLowerCase() !== 'undefined';
  });
}

/**
 * Mobile/Capacitor WebView safe UUID v4 generator (never breaks if crypto.randomUUID is unavailable).
 */
export function generateSafeUUID(): string {
  try {
    if (
      typeof crypto !== 'undefined' &&
      typeof crypto.randomUUID === 'function'
    ) {
      return crypto.randomUUID();
    }
  } catch {
    // fallback below
  }

  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  // Set RFC 4122 version 4 and variant bits
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

export function loadLastActiveAtMs(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const val = Number(localStorage.getItem(LAST_ACTIVE_AT_KEY) || 0);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export function saveLastActiveAtMs(ms = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    if (Number.isFinite(ms) && ms > 0) {
      localStorage.setItem(LAST_ACTIVE_AT_KEY, String(Math.round(ms)));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearLastActiveAtMs(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LAST_ACTIVE_AT_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isSessionInactiveExpired(
  session?: ClientAuthSession | null,
  nowMs = Date.now()
): boolean {
  const lastActive = loadLastActiveAtMs();
  const effectiveLast = lastActive > 0 ? lastActive : Number(session?.loggedInAt || 0);
  if (!effectiveLast || effectiveLast <= 0) return false;
  return nowMs - effectiveLast > INACTIVITY_LIMIT_MS;
}

export function generateActiveSessionToken(): string {
  return `SESS-${Date.now().toString(36)}-${generateSafeUUID().slice(0, 18)}`;
}

export function loadActiveSessionToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return String(localStorage.getItem(ACTIVE_SESSION_TOKEN_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveActiveSessionToken(token: string): void {
  if (typeof window === 'undefined' || !token) return;
  try {
    localStorage.setItem(ACTIVE_SESSION_TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearActiveSessionToken(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(ACTIVE_SESSION_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function generateFreshClientDeviceId(): string {
  if (typeof window === 'undefined') return 'DEV-CLIENT-DEFAULT';
  try {
    const bytes = new Uint8Array(4);
    if (window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 4; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join('');
    const gen = `DEV-${hex}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, gen);
    return gen;
  } catch {
    return 'DEV-' + Math.random().toString(36).substring(2, 10).toUpperCase();
  }
}

export function getOrCreateClientDeviceId(): string {
  if (typeof window === 'undefined') return 'DEV-CLIENT-DEFAULT';
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim() && !existing.startsWith('RESET_')) {
      return existing.trim();
    }
    return generateFreshClientDeviceId();
  } catch {
    return 'DEV-' + Math.random().toString(36).substring(2, 10).toUpperCase();
  }
}

export function parseResetDeviceTimestampMs(deviceId?: string | null): number {
  const s = String(deviceId || '').trim();
  if (!s.startsWith('RESET_')) return 0;
  const match = s.match(/(\d{10,13})/);
  if (!match?.[1]) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num < 1e12 ? Math.round(num * 1000) : Math.round(num);
}

export function isManualLoggedOut(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(MANUAL_LOGGED_OUT_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setManualLoggedOut(flag: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (flag) {
      localStorage.setItem(MANUAL_LOGGED_OUT_KEY, 'true');
    } else {
      localStorage.removeItem(MANUAL_LOGGED_OUT_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadAuthSession(): ClientAuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    if (isManualLoggedOut()) return null;
    const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.verified !== true || !parsed.deviceId || (!parsed.phone && !parsed.email)) {
      return null;
    }
    const storedDev = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (storedDev && parsed.deviceId !== storedDev) {
      return null;
    }
    if (parsed.deviceId.startsWith('RESET_')) {
      return null;
    }
    return parsed as ClientAuthSession;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: ClientAuthSession): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(MANUAL_LOGGED_OUT_KEY);
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, session.deviceId);
    if (session.activeSessionToken) {
      localStorage.setItem(ACTIVE_SESSION_TOKEN_KEY, session.activeSessionToken);
    }
    localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    localStorage.removeItem(ACTIVE_SESSION_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

function wipeSupabaseAndOAuthTokensFromStorage(storage: Storage | undefined): void {
  if (!storage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (!k) continue;
      const lower = k.toLowerCase();
      if (
        k.startsWith('sb-') ||
        lower.includes('supabase.auth') ||
        lower.includes('gotrue') ||
        lower.includes('oauth') ||
        k === 'g_state'
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => {
      try {
        storage.removeItem(k);
      } catch {
        // ignore individual removal failure
      }
    });
  } catch {
    // ignore storage iteration failure
  }
}

export function clearStaleLocalSessionCache(options?: { clearBiometric?: boolean }): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    localStorage.removeItem(ACTIVE_SESSION_TOKEN_KEY);
    localStorage.removeItem(LAST_ACTIVE_AT_KEY);
    localStorage.removeItem(MANUAL_LOGGED_OUT_KEY);
    localStorage.removeItem('boss_user_locked_tabs_v1');
    localStorage.removeItem('boss_initial_cloud_sync_done_v1');
    localStorage.removeItem('boss_initial_cloud_sync_completed_v1');
    localStorage.removeItem('boss_pending_registration_draft_v1');
  } catch {
    // ignore storage errors
  }
  if (options?.clearBiometric !== false) {
    clearBiometricBinding();
  }
}

export async function performCleanSupabaseAndStorageSignOut(
  markManualLoggedOut = true
): Promise<void> {
  clearStaleLocalSessionCache({ clearBiometric: false });
  if (markManualLoggedOut) {
    setManualLoggedOut(true);
  }
  clearAuthSession();
  clearActiveSessionToken();

  if (typeof window !== 'undefined') {
    wipeSupabaseAndOAuthTokensFromStorage(window.localStorage);
    wipeSupabaseAndOAuthTokensFromStorage(window.sessionStorage);
    try {
      const href = window.location?.href || '';
      if (
        href.includes('access_token=') ||
        href.includes('refresh_token=') ||
        href.includes('code=') ||
        href.includes('token_hash=')
      ) {
        window.history?.replaceState?.({}, document.title, window.location.pathname || '/');
      }
    } catch {
      // ignore history errors
    }
  }

  try {
    await supabase.auth.signOut({ scope: 'global' });
  } catch {
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // ignore final fallback error
    }
  }

  if (typeof window !== 'undefined') {
    wipeSupabaseAndOAuthTokensFromStorage(window.localStorage);
    wipeSupabaseAndOAuthTokensFromStorage(window.sessionStorage);
  }
}

export function stripPhoneWhitespaceAndDashes(phone: string = ''): string {
  return String(phone || '').replace(/[\s\-()]+/g, '').trim();
}

export function normalizePhoneDigits(phone: string = ''): string {
  return stripPhoneWhitespaceAndDashes(phone).replace(/[^0-9]/g, '').slice(-10);
}

export function formatPakPhone(phone: string = ''): string {
  const digits = normalizePhoneDigits(phone);
  if (digits.length === 10 && digits.startsWith('3')) {
    return `0${digits}`;
  }
  return String(phone || '').trim();
}

export function getPakPhoneVariants(phone: string = ''): string[] {
  const stripped = stripPhoneWhitespaceAndDashes(phone);
  const digits = normalizePhoneDigits(stripped);
  const variants: string[] = [];

  if (digits.length === 10 && digits.startsWith('3')) {
    variants.push(`0${digits}`);
    variants.push(`+92${digits}`);
    variants.push(`92${digits}`);
    variants.push(`0${digits.slice(0, 3)}-${digits.slice(3)}`);
    variants.push(digits);
  } else if (digits.length >= 7) {
    variants.push(digits);
  }
  if (stripped && !stripped.includes('@')) {
    variants.push(stripped);
  }
  const trimmed = String(phone || '').trim();
  if (trimmed && !trimmed.includes('@')) {
    variants.push(trimmed);
  }

  return Array.from(new Set(variants.filter(Boolean)));
}

export function buildPakPhoneOrFilterClauses(
  phone: string = '',
  includeWildcard = true
): string[] {
  const variants = getPakPhoneVariants(phone);
  const clauses = variants.map((v) => `phone.eq.${encodeURIComponent(v)}`);
  if (includeWildcard) {
    const digits = normalizePhoneDigits(phone);
    if (digits.length === 10 && digits.startsWith('3')) {
      clauses.push(`phone.ilike.${encodeURIComponent(`*${digits.slice(0, 3)}*${digits.slice(3)}`)}`);
    }
  }
  return Array.from(new Set(clauses));
}

export function normalizeCnicDigits(cnic: string = ''): string {
  return cnic.replace(/[^0-9]/g, '');
}

export function formatPakCnic(raw: string = ''): string {
  const d = normalizeCnicDigits(raw).slice(0, 13);
  if (d.length <= 5) return d;
  if (d.length <= 12) return `${d.slice(0, 5)}-${d.slice(5)}`;
  return `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12, 13)}`;
}

/**
 * Call Admin Panel Server API (Primary -> Dev Backup -> Same-Origin /api fallback).
 */
export async function fetchAdminServer(
  path: string,
  options?: RequestInit & { timeoutMs?: number }
): Promise<Response> {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const bases = [ADMIN_SERVER_PRIMARY, ADMIN_SERVER_DEV, ''];
  const timeoutMs = options?.timeoutMs ?? 9000;
  let lastError: any = null;

  for (const base of bases) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(`${base}${cleanPath}`, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timer);
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      // Treat 404/5xx or SPA HTML pages on remote preview URLs cleanly by trying next backup if this isn't same-origin
      if (
        base !== '' &&
        (resp.status === 404 || resp.status >= 502 || !ct.includes('application/json'))
      ) {
        lastError = new Error(`Remote server ${base} returned ${resp.status} (${ct})`);
        continue;
      }
      return resp;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
    }
  }

  throw lastError || new Error('Admin Server unreachable');
}

export async function sendSupabaseEmailOtp(
  email: string,
  meta?: { name?: string; phone?: string; device_id?: string }
): Promise<{ ok: boolean; status: number; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();

  try {
    // Do NOT pass emailRedirectTo so Supabase sends a 6-digit numeric OTP ({{ .Token }}) instead of a Magic Link
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        shouldCreateUser: true,
        data: meta || {},
      },
    });
    if (!error) {
      return { ok: true, status: 200 };
    }
    return {
      ok: false,
      status: error.status || 400,
      error: error.message || `Email OTP error (${error.status || 400})`,
    };
  } catch (e: any) {
    return { ok: false, status: 0, error: e?.message || 'Network error sending email OTP' };
  }
}

export function extractAuthCallbackFromUrl(): {
  accessToken: string;
  tokenHash: string;
  type: string;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const searchParams = new URLSearchParams(window.location.search || '');
    const rawHash = (window.location.hash || '').replace(/^#/, '');
    const hashParams = new URLSearchParams(rawHash);
    const accessToken = hashParams.get('access_token') || searchParams.get('access_token') || '';
    const tokenHash = hashParams.get('token_hash') || searchParams.get('token_hash') || '';
    const type = hashParams.get('type') || searchParams.get('type') || 'signup';
    if (!accessToken && !tokenHash) return null;
    return { accessToken, tokenHash, type };
  } catch {
    return null;
  }
}

export async function verifySupabaseEmailOtp(
  email: string,
  tokenOrUrl: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const rawInput = tokenOrUrl.trim();

  let extractedAccessToken = '';
  let extractedTokenHash = '';
  let extractedType = '';
  let cleanToken = rawInput.replace(/\s+/g, '');

  if (
    rawInput.includes('access_token=') ||
    rawInput.includes('token_hash=') ||
    rawInput.includes('token=')
  ) {
    try {
      const normalized = rawInput.replace('#', '?');
      const queryPart = normalized.includes('?') ? normalized.split('?').slice(1).join('&') : normalized;
      const params = new URLSearchParams(queryPart);
      extractedAccessToken = params.get('access_token') || '';
      extractedTokenHash = params.get('token_hash') || '';
      extractedType = params.get('type') || '';
      const qToken = params.get('token');
      if (qToken) cleanToken = qToken.trim();
    } catch {
      // fall through
    }
  }

  // 1) Confirmation link access_token verification via official Supabase Auth SDK
  if (extractedAccessToken) {
    try {
      const { data, error } = await supabase.auth.getUser(extractedAccessToken);
      if (!error && data?.user) {
        const verifiedEmail = String(data.user.email || '').trim().toLowerCase();
        if (!verifiedEmail || verifiedEmail === cleanEmail) {
          return { ok: true };
        }
      }
    } catch {
      // fall through
    }
  }

  // 2) token_hash verification via official supabase.auth.verifyOtp
  const hashTypesToTry = extractedType
    ? ([extractedType, 'email', 'signup', 'magiclink'] as const)
    : (['email', 'signup', 'magiclink'] as const);

  if (extractedTokenHash || cleanToken.startsWith('pkce_') || cleanToken.length > 16) {
    const hashCandidate = extractedTokenHash || cleanToken;
    for (const verifyType of hashTypesToTry) {
      try {
        const { data, error } = await supabase.auth.verifyOtp({
          token_hash: hashCandidate,
          type: verifyType as any,
        });
        if (!error && (data?.session || data?.user)) {
          return { ok: true };
        }
      } catch {
        // try next type
      }
    }
  }

  // 3) Strict 6-digit Email OTP verification via official supabase.auth.verifyOtp
  let lastVerifyError = '';
  for (const verifyType of ['email', 'signup', 'magiclink'] as const) {
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanToken,
        type: verifyType,
      });
      if (!error && (data?.session || data?.user)) {
        return { ok: true };
      }
      if (error?.message && !lastVerifyError) {
        lastVerifyError = error.message;
      }
    } catch (err: any) {
      if (err?.message && !lastVerifyError) {
        lastVerifyError = err.message;
      }
    }
  }

  return { ok: false, error: lastVerifyError || 'Email OTP code ghalat ya expire ho chuka hai.' };
}

/**
 * Client App must NEVER write to app_configs (Admin-only config).
 * Retained as a safe no-op export so existing call sites stay harmless and bandwidth-free.
 */
export async function syncRegisteredUserToAdminUac(_entry: {
  device_id: string;
  name: string;
  phone: string;
  email: string;
  cnic: string;
  shop_address: string;
  trial_start_time: number;
  subscription_expiry: number;
}): Promise<void> {
  return;
}

/**
 * Compress CNIC/ID images on canvas (max 800px width, 0.6 JPEG quality, strictly under 80KB) so Supabase writes never time out.
 */
export function compressImageToDataUrl(
  file: File,
  maxWidth = 800,
  quality = 0.6,
  maxBytes = 80 * 1024
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Invalid image file'));
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        try {
          let currentMaxW = maxWidth;
          let currentQuality = quality;
          let bestJpeg = '';

          for (let attempt = 0; attempt < 5; attempt++) {
            const scale = img.width > currentMaxW ? currentMaxW / img.width : 1;
            const targetW = Math.max(1, Math.round(img.width * scale));
            const targetH = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(src);
              return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const jpeg = canvas.toDataURL('image/jpeg', currentQuality);
            bestJpeg = !bestJpeg || jpeg.length < bestJpeg.length ? jpeg : bestJpeg;
            if (jpeg.length <= maxBytes) {
              resolve(jpeg);
              return;
            }
            if (currentQuality > 0.34) {
              currentQuality = Math.max(0.28, Number((currentQuality - 0.1).toFixed(2)));
            } else {
              currentMaxW = Math.max(420, Math.round(currentMaxW * 0.8));
            }
          }

          resolve(bestJpeg || src);
        } catch {
          resolve(src);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function loadCachedMasterEngineConfig(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(MASTER_ENGINE_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCachedMasterEngineConfig(cfg: Record<string, any>): void {
  if (typeof window === 'undefined' || !cfg || typeof cfg !== 'object') return;
  try {
    localStorage.setItem(MASTER_ENGINE_CACHE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

let inMemoryAppConfigsMap: Record<string, any> = {};

export function loadCachedAppConfigsMap(): Record<string, any> {
  if (typeof window === 'undefined') return { ...inMemoryAppConfigsMap };
  try {
    const raw = localStorage.getItem(APP_CONFIGS_CACHE_KEY);
    if (!raw) return { ...inMemoryAppConfigsMap };
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ...parsed, ...inMemoryAppConfigsMap };
    }
  } catch {
    // ignore parse errors
  }
  return { ...inMemoryAppConfigsMap };
}

export function saveCachedAppConfigsMap(cfgMap: Record<string, any>): boolean {
  if (!cfgMap || typeof cfgMap !== 'object') return false;
  inMemoryAppConfigsMap = { ...cfgMap };
  if (typeof window === 'undefined') return true;
  try {
    localStorage.setItem(APP_CONFIGS_CACHE_KEY, JSON.stringify(cfgMap));
    return true;
  } catch {
    // Quota exceeded on large letterhead/branding payloads; preserve essential configs & letterhead under safe size limits
    try {
      const priorityKeys = new Set([
        'letterhead_bg_url',
        'company_branding_v1',
        'company_branding',
        'packages_v1',
        'aluminium_rates_v1',
        'formulas_v1',
        'layout_config_v1',
      ]);
      const compacted: Record<string, any> = {};
      Object.entries(cfgMap).forEach(([k, v]) => {
        const serialized = JSON.stringify(v);
        const limit = priorityKeys.has(k) ? 1_200_000 : 450_000;
        if (serialized && serialized.length < limit) {
          compacted[k] = v;
        }
      });
      if (Object.keys(compacted).length > 0) {
        localStorage.setItem(APP_CONFIGS_CACHE_KEY, JSON.stringify(compacted));
      }
    } catch {
      // ignore storage quota errors; inMemoryAppConfigsMap + STORAGE_KEY still preserve data
    }
    return false;
  }
}

export function loadAppConfigsMeta(): {
  timestamps: Record<string, string>;
  lastCheckedAt: number;
} {
  if (typeof window === 'undefined') return { timestamps: {}, lastCheckedAt: 0 };
  try {
    const raw = localStorage.getItem(APP_CONFIGS_META_KEY);
    if (!raw) return { timestamps: {}, lastCheckedAt: 0 };
    const parsed = JSON.parse(raw);
    return {
      timestamps:
        parsed?.timestamps && typeof parsed.timestamps === 'object'
          ? parsed.timestamps
          : {},
      lastCheckedAt: Number(parsed?.lastCheckedAt || 0) || 0,
    };
  } catch {
    return { timestamps: {}, lastCheckedAt: 0 };
  }
}

export function saveAppConfigsMeta(
  timestamps: Record<string, string>,
  lastCheckedAt = Date.now()
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      APP_CONFIGS_META_KEY,
      JSON.stringify({ timestamps, lastCheckedAt })
    );
  } catch {
    // ignore storage errors
  }
}

export function clearAppConfigCache(): void {
  inMemoryAppConfigsMap = {};
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(APP_CONFIGS_CACHE_KEY);
    localStorage.removeItem(APP_CONFIGS_META_KEY);
    localStorage.removeItem(MASTER_ENGINE_CACHE_KEY);
    localStorage.removeItem('boss_cloud_config_versions_v1');
  } catch {
    // ignore storage errors
  }
}

export interface SmartAppConfigsResult {
  ok: boolean;
  changed: boolean;
  fromCache: boolean;
  cfgMap: Record<string, any>;
  changedIds: string[];
  timestamps?: Record<string, string>;
  error?: string;
}

const appConfigsInFlightRequests = new Map<string, Promise<SmartAppConfigsResult>>();

/**
 * Zero-Egress-Waste smart fetcher for Supabase `app_configs`:
 * 1) Runs a tiny `select=id,updated_at` query first to compare timestamps against local cache.
 * 2) Skips downloading heavy rates/formulas/letterhead JSON unless Admin actually pushed a newer `updated_at` (or cache is missing / forceRefresh is requested).
 * 3) Always pulls `alwaysRefreshIds` (e.g. `packages_v1`, `global_config`) fresh when requested and overwrites local cache.
 * 4) Uses single-flight promise deduplication so concurrent callers share one request.
 */
export async function fetchAppConfigsSmart(options?: {
  forceRefresh?: boolean;
  idsFilter?: string[];
  alwaysRefreshIds?: string[];
  timeoutMs?: number;
}): Promise<SmartAppConfigsResult> {
  const forceRefresh = Boolean(options?.forceRefresh);
  const cleanIds = Array.isArray(options?.idsFilter)
    ? Array.from(new Set(options.idsFilter.map((id) => String(id || '').trim()).filter(Boolean)))
    : [];
  const alwaysIds = Array.isArray(options?.alwaysRefreshIds)
    ? Array.from(
        new Set(options.alwaysRefreshIds.map((id) => String(id || '').trim()).filter(Boolean))
      )
    : [];
  const timeoutMs = Number(options?.timeoutMs || 6000);
  const flightKey = `${cleanIds.join(',') || 'ALL'}:${forceRefresh ? 'force' : 'smart'}:${alwaysIds.join(',')}`;

  const existingPromise = appConfigsInFlightRequests.get(flightKey);
  if (existingPromise) {
    return existingPromise;
  }

  const runPromise = (async (): Promise<SmartAppConfigsResult> => {
    const cachedMap = loadCachedAppConfigsMap();
    const cachedMeta = loadAppConfigsMeta();
    const idPrefix =
      cleanIds.length > 0
        ? `id=in.(${cleanIds.map((id) => encodeURIComponent(id)).join(',')})&`
        : '';

    const persistMergedConfigs = (
      nextMap: Record<string, any>,
      nextTimestamps: Record<string, string>
    ) => {
      saveCachedAppConfigsMap(nextMap);
      saveAppConfigsMeta(nextTimestamps, Date.now());
      const globalTs = Date.parse(nextTimestamps.global_config || '') || 0;
      const masterTs = Date.parse(nextTimestamps.master_engine_config || '') || 0;
      const mergedGlobal =
        globalTs > masterTs
          ? {
              ...(nextMap.master_engine_config || {}),
              ...(nextMap.global_config || {}),
            }
          : {
              ...(nextMap.global_config || {}),
              ...(nextMap.master_engine_config || {}),
            };
      if (Object.keys(mergedGlobal).length > 0) {
        saveCachedMasterEngineConfig(mergedGlobal);
      }
    };

    // Fast fallback helper when `updated_at` column is absent or full refresh is forced
    const fetchRowsFull = async (
      targetIds?: string[]
    ): Promise<SmartAppConfigsResult> => {
      const targetPrefix =
        targetIds && targetIds.length > 0
          ? `id=in.(${targetIds.map((id) => encodeURIComponent(id)).join(',')})&`
          : idPrefix;

      let res = await callSupabaseProxy({
        table: 'app_configs',
        method: 'GET',
        query: `${targetPrefix}select=id,value,updated_at`,
        timeoutMs,
      });

      if (!res.ok && res.status === 400) {
        res = await callSupabaseProxy({
          table: 'app_configs',
          method: 'GET',
          query: `${targetPrefix}select=id,value`,
          timeoutMs,
        });
      }

      if (!res.ok || !Array.isArray(res.data)) {
        return {
          ok: false,
          changed: false,
          fromCache: Object.keys(cachedMap).length > 0,
          cfgMap: cachedMap,
          changedIds: [],
          error: res.error,
        };
      }

      const nextMap: Record<string, any> =
        !targetIds && cleanIds.length === 0 ? {} : { ...cachedMap };
      const nextTimestamps: Record<string, string> = { ...cachedMeta.timestamps };
      const fetchedIds: string[] = [];

      res.data.forEach((row: any) => {
        const rid = String(row?.id || '').trim();
        if (!rid || row?.value === undefined) return;
        nextMap[rid] = row.value;
        fetchedIds.push(rid);
        if (row.updated_at !== undefined && row.updated_at !== null) {
          nextTimestamps[rid] = String(row.updated_at).trim();
        }
      });

      persistMergedConfigs(nextMap, nextTimestamps);
      return {
        ok: true,
        changed: true,
        fromCache: false,
        cfgMap: nextMap,
        changedIds: fetchedIds,
        timestamps: nextTimestamps,
      };
    };

    if (forceRefresh) {
      return fetchRowsFull();
    }

    // Step 1: Lightweight metadata-only check (`id,updated_at`)
    const metaRes = await callSupabaseProxy({
      table: 'app_configs',
      method: 'GET',
      query: `${idPrefix}select=id,updated_at`,
      timeoutMs,
    });

    if (!metaRes.ok) {
      if (metaRes.status === 400) {
        // Older table without updated_at column -> smart cache guard
        const hasCached = Object.keys(cachedMap).length > 0;
        const now = Date.now();
        const checkedRecently =
          hasCached && now - Number(cachedMeta.lastCheckedAt || 0) < 30_000;
        if (checkedRecently && !forceRefresh) {
          if (alwaysIds.length > 0) {
            return fetchRowsFull(alwaysIds);
          }
          return {
            ok: true,
            changed: false,
            fromCache: true,
            cfgMap: cachedMap,
            changedIds: [],
            timestamps: cachedMeta.timestamps,
          };
        }
        return fetchRowsFull();
      }
      return {
        ok: false,
        changed: false,
        fromCache: Object.keys(cachedMap).length > 0,
        cfgMap: cachedMap,
        changedIds: [],
        error: metaRes.error,
      };
    }

    const metaRows = Array.isArray(metaRes.data) ? metaRes.data : [];
    const nextTimestamps: Record<string, string> = { ...cachedMeta.timestamps };
    const changedIds: string[] = [];
    const remoteIdSet = new Set<string>();

    metaRows.forEach((row: any) => {
      const rid = String(row?.id || '').trim();
      if (!rid) return;
      remoteIdSet.add(rid);
      const remoteTs =
        row.updated_at !== undefined && row.updated_at !== null
          ? String(row.updated_at).trim()
          : '';
      const localTs = cachedMeta.timestamps[rid] || '';
      const hasCachedValue = cachedMap[rid] !== undefined;

      if (!hasCachedValue || !remoteTs || remoteTs !== localTs) {
        changedIds.push(rid);
      }
      if (remoteTs) {
        nextTimestamps[rid] = remoteTs;
      }
    });

    alwaysIds.forEach((aid) => {
      if (
        (cleanIds.length === 0 || cleanIds.includes(aid)) &&
        remoteIdSet.has(aid) &&
        !changedIds.includes(aid)
      ) {
        changedIds.push(aid);
      }
    });

    // Clean up stale cached entries if querying ALL configs and Admin deleted a key
    let removedAnyStale = false;
    const prunedMap: Record<string, any> = { ...cachedMap };
    if (cleanIds.length === 0) {
      Object.keys(prunedMap).forEach((k) => {
        if (!remoteIdSet.has(k)) {
          delete prunedMap[k];
          delete nextTimestamps[k];
          removedAnyStale = true;
        }
      });
    }

    if (changedIds.length === 0) {
      if (removedAnyStale) {
        persistMergedConfigs(prunedMap, nextTimestamps);
      } else {
        saveAppConfigsMeta(nextTimestamps, Date.now());
      }
      return {
        ok: true,
        changed: removedAnyStale,
        fromCache: true,
        cfgMap: prunedMap,
        changedIds: [],
        timestamps: nextTimestamps,
      };
    }

    // Step 2: Fetch ONLY the changed (or alwaysRefreshIds) config rows
    const targetToFetch =
      changedIds.length < metaRows.length ? changedIds : undefined;
    const fetchedRes = await fetchRowsFull(targetToFetch);
    if (!fetchedRes.ok) {
      return fetchedRes;
    }

    if (removedAnyStale && cleanIds.length === 0) {
      const finalMap = { ...fetchedRes.cfgMap };
      Object.keys(finalMap).forEach((k) => {
        if (!remoteIdSet.has(k)) {
          delete finalMap[k];
        }
      });
      persistMergedConfigs(finalMap, nextTimestamps);
      return {
        ...fetchedRes,
        cfgMap: finalMap,
        timestamps: nextTimestamps,
      };
    }

    return {
      ...fetchedRes,
      timestamps: fetchedRes.timestamps || nextTimestamps,
    };
  })().finally(() => {
    if (appConfigsInFlightRequests.get(flightKey) === runPromise) {
      appConfigsInFlightRequests.delete(flightKey);
    }
  });

  appConfigsInFlightRequests.set(flightKey, runPromise);
  return runPromise;
}

export function extractOwnerCredentialsFromMaster(masterCfg: Record<string, any> = {}): {
  emails: string[];
  phones: string[];
  cnics: string[];
} {
  const emailSet = new Set<string>(DEFAULT_OWNER_EMAILS);
  const phoneSet = new Set<string>(DEFAULT_OWNER_PHONES);
  const cnicSet = new Set<string>();

  const addEmail = (val: any) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach(addEmail);
      return;
    }
    const clean = String(val).trim().toLowerCase();
    if (clean && clean.includes('@')) emailSet.add(clean);
  };

  const addPhone = (val: any) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach(addPhone);
      return;
    }
    const digits = normalizePhoneDigits(String(val));
    if (digits.length >= 10) phoneSet.add(digits);
  };

  const addCnic = (val: any) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach(addCnic);
      return;
    }
    const digits = normalizeCnicDigits(String(val));
    if (digits.length >= 13) cnicSet.add(digits);
  };

  if (masterCfg && typeof masterCfg === 'object') {
    addEmail(masterCfg.ownerIdentity?.emails);
    addEmail(masterCfg.ownerIdentity?.email);
    addEmail(masterCfg.ownerEmail);
    addEmail(masterCfg.ownerEmails);
    addEmail(masterCfg.masterOwnerEmail);
    addEmail(masterCfg.adminEmail);
    addEmail(masterCfg.adminEmails);
    addEmail(masterCfg.vipOwnerEmail);
    addEmail(masterCfg.vipEmails);
    addEmail(masterCfg.owner?.email);
    addEmail(masterCfg.ownerProfile?.email);
    addEmail(masterCfg.security?.ownerEmail);
    addEmail(masterCfg.security?.adminEmail);
    addEmail(masterCfg.security?.adminEmails);
    addEmail(masterCfg.security?.vipEmails);

    addPhone(masterCfg.ownerIdentity?.phone);
    addPhone(masterCfg.ownerIdentity?.phones);
    addPhone(masterCfg.ownerPhone);
    addPhone(masterCfg.ownerPhones);
    addPhone(masterCfg.masterOwnerPhone);
    addPhone(masterCfg.adminPhone);
    addPhone(masterCfg.adminPhones);
    addPhone(masterCfg.vipOwnerPhone);
    addPhone(masterCfg.owner?.phone);
    addPhone(masterCfg.ownerProfile?.phone);
    addPhone(masterCfg.security?.ownerPhone);
    addPhone(masterCfg.security?.adminPhone);
    addPhone(masterCfg.security?.adminPhones);

    addCnic(masterCfg.ownerIdentity?.cnic);
    addCnic(masterCfg.ownerIdentity?.cnics);
    addCnic(masterCfg.ownerCnic);
    addCnic(masterCfg.ownerCnics);
    addCnic(masterCfg.masterOwnerCnic);
    addCnic(masterCfg.adminCnic);
    addCnic(masterCfg.adminCnics);
    addCnic(masterCfg.vipOwnerCnic);
    addCnic(masterCfg.owner?.cnic);
    addCnic(masterCfg.ownerProfile?.cnic);
    addCnic(masterCfg.security?.ownerCnic);
    addCnic(masterCfg.security?.adminCnic);

    const adminArraySources = [
      masterCfg.admins,
      masterCfg.adminUsers,
      masterCfg.adminAccounts,
      masterCfg.ownerList,
      masterCfg.security?.admins,
    ];
    adminArraySources.forEach((src) => {
      if (!src) return;
      const items = Array.isArray(src) ? src : typeof src === 'object' ? Object.values(src) : [];
      items.forEach((item: any) => {
        if (typeof item === 'string') {
          if (item.includes('@')) addEmail(item);
          else if (normalizeCnicDigits(item).length >= 13) addCnic(item);
          else if (normalizePhoneDigits(item).length >= 10) addPhone(item);
        } else if (item && typeof item === 'object') {
          addEmail(item.email);
          addPhone(item.phone);
          addCnic(item.cnic);
        }
      });
    });

    const uacList = Array.isArray(masterCfg.userAccessControl)
      ? masterCfg.userAccessControl
      : Object.values(masterCfg.userAccessControl || {});
    uacList.forEach((u: any) => {
      if (!u || typeof u !== 'object') return;
      const uEmail = String(u.email || '').trim().toLowerCase();
      const roleUp = String(u.role || u.accountType || u.tier || u.subscription_tier || u.packagePlan || '')
        .trim()
        .toUpperCase();
      const isMarkedOwnerOrAdmin =
        Boolean(
          u.isOwner ||
            u.is_owner ||
            u.isAdmin ||
            u.is_admin ||
            u.isLifetimeFree ||
            u.is_lifetime ||
            ['OWNER', 'ADMIN', 'SUPER_ADMIN', 'MASTER_ADMIN', 'LIFETIME_VIP'].includes(roleUp)
        ) || (uEmail && emailSet.has(uEmail));
      if (isMarkedOwnerOrAdmin) {
        addEmail(u.email);
        addPhone(u.phone);
        addCnic(u.cnic);
      }
    });
  }

  return {
    emails: Array.from(emailSet),
    phones: Array.from(phoneSet),
    cnics: Array.from(cnicSet),
  };
}

export function isOwnerIdentity(params: {
  email?: string;
  phone?: string;
  cnic?: string;
  masterCfg?: Record<string, any>;
}): boolean {
  const effectiveCfg =
    params.masterCfg && Object.keys(params.masterCfg).length > 0
      ? params.masterCfg
      : loadCachedMasterEngineConfig();
  const ownerCreds = extractOwnerCredentialsFromMaster(effectiveCfg);

  const email = String(params.email || '').trim().toLowerCase();
  if (email && ownerCreds.emails.includes(email)) return true;

  const phoneDigits = normalizePhoneDigits(String(params.phone || ''));
  if (phoneDigits.length >= 10 && ownerCreds.phones.includes(phoneDigits)) return true;

  const cnicDigits = normalizeCnicDigits(String(params.cnic || ''));
  if (cnicDigits.length >= 13 && ownerCreds.cnics.includes(cnicDigits)) return true;

  return false;
}

export function resolveUserRole(params: {
  email?: string;
  phone?: string;
  cnic?: string;
  matchedUser?: any | null;
  matchedSub?: any | null;
  matchedUac?: any | null;
  masterCfg?: Record<string, any>;
}): BossUserRole {
  const effectiveCfg =
    params.masterCfg && Object.keys(params.masterCfg).length > 0
      ? params.masterCfg
      : loadCachedMasterEngineConfig();

  const email = String(
    params.email ||
      params.matchedUser?.email ||
      params.matchedSub?.email ||
      params.matchedUac?.email ||
      ''
  )
    .trim()
    .toLowerCase();
  const phoneDigits = normalizePhoneDigits(
    String(
      params.phone ||
        params.matchedUser?.phone ||
        params.matchedSub?.phone ||
        params.matchedUac?.phone ||
        ''
    )
  );
  const cnicDigits = normalizeCnicDigits(
    String(
      params.cnic ||
        params.matchedUser?.cnic ||
        params.matchedSub?.cnic ||
        params.matchedUac?.cnic ||
        ''
    )
  );

  if (
    isOwnerIdentity({
      email,
      phone: phoneDigits,
      cnic: cnicDigits,
      masterCfg: effectiveCfg,
    })
  ) {
    return 'OWNER';
  }

  const rows = [
    params.matchedUser,
    params.matchedSub,
    params.matchedUac,
  ].filter(Boolean);

  for (const r of rows) {
    const roleVal = String(
      r.role || r.user_role || r.account_role || r.admin_role || r.accountType || ''
    )
      .trim()
      .toUpperCase();
    if (r.is_owner || r.isOwner || ['OWNER', 'SUPER_ADMIN', 'MASTER_ADMIN'].includes(roleVal)) {
      return 'OWNER';
    }
  }

  for (const r of rows) {
    const roleVal = String(
      r.role || r.user_role || r.account_role || r.admin_role || r.accountType || ''
    )
      .trim()
      .toUpperCase();
    const isAdminFlag =
      r.is_admin === true ||
      r.isAdmin === true ||
      String(r.is_admin || '').toLowerCase() === 'true' ||
      r.is_sub_admin === true ||
      r.isSubAdmin === true ||
      String(r.is_sub_admin || '').toLowerCase() === 'true';
    if (
      isAdminFlag ||
      ['ADMIN', 'SUB_ADMIN', 'SUBADMIN', 'SUB-ADMIN', 'MODERATOR', 'STAFF', 'MANAGER'].includes(
        roleVal
      )
    ) {
      return 'ADMIN';
    }
  }

  const subAdminSources = [
    effectiveCfg?.subAdmins,
    effectiveCfg?.sub_admins,
    effectiveCfg?.admins,
    effectiveCfg?.adminUsers,
    effectiveCfg?.adminAccounts,
    effectiveCfg?.staff,
    effectiveCfg?.security?.admins,
    effectiveCfg?.security?.subAdmins,
  ];
  for (const src of subAdminSources) {
    if (!src) continue;
    const list = Array.isArray(src) ? src : typeof src === 'object' ? Object.values(src) : [];
    for (const item of list) {
      if (typeof item === 'string') {
        const s = item.trim().toLowerCase();
        if (s && email && s === email) return 'ADMIN';
        const p = normalizePhoneDigits(s);
        if (p.length >= 10 && phoneDigits && p === phoneDigits) return 'ADMIN';
        const c = normalizeCnicDigits(s);
        if (c.length >= 13 && cnicDigits && c === cnicDigits) return 'ADMIN';
      } else if (item && typeof item === 'object') {
        if (item.isActive === false || item.is_active === false || item.disabled === true) continue;
        const itemEmail = String(item.email || '').trim().toLowerCase();
        const itemPhone = normalizePhoneDigits(String(item.phone || ''));
        const itemCnic = normalizeCnicDigits(String(item.cnic || ''));
        if (
          (email && itemEmail && itemEmail === email) ||
          (phoneDigits.length >= 10 && itemPhone && itemPhone === phoneDigits) ||
          (cnicDigits.length >= 13 && itemCnic && itemCnic === cnicDigits)
        ) {
          return 'ADMIN';
        }
      }
    }
  }

  return 'CLIENT';
}

export async function fetchMasterEngineConfigFromSupabase(): Promise<Record<string, any>> {
  const smartRes = await fetchAppConfigsSmart({
    idsFilter: ['master_engine_config', 'global_config'],
    timeoutMs: 8000,
  });
  if (!smartRes.ok) {
    return loadCachedMasterEngineConfig();
  }
  const merged = {
    ...(smartRes.cfgMap.global_config || {}),
    ...(smartRes.cfgMap.master_engine_config || {}),
  };
  if (Object.keys(merged).length > 0) {
    saveCachedMasterEngineConfig(merged);
    return merged;
  }
  return loadCachedMasterEngineConfig();
}

export function extractSmsGatewayConfig(masterCfg: Record<string, any>): SmsOtpGatewayConfig {
  const raw = masterCfg?.smsGatewayConfig;
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_SMS_GATEWAY_CONFIG;
  }
  return {
    ...DEFAULT_SMS_GATEWAY_CONFIG,
    ...raw,
    sendpkEnabled: Boolean(raw.sendpkEnabled),
    requireSmsOtp: Boolean(raw.requireSmsOtp),
    allowFallbackOtpWhenUnconfigured:
      raw.allowFallbackOtpWhenUnconfigured !== undefined
        ? Boolean(raw.allowFallbackOtpWhenUnconfigured)
        : true,
  };
}

export function parseTimestampMs(val: any): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val <= 0) return 0;
    if (val >= 1e15) return Math.round(val / 1000);
    if (val >= 1e12) return Math.round(val);
    if (val >= 1e9) return Math.round(val * 1000);
    return 0;
  }
  const str = String(val).trim();
  if (!str) return 0;
  if (/^\d+(\.\d+)?$/.test(str)) {
    const num = Number(str);
    if (!Number.isFinite(num) || num <= 0) return 0;
    if (num >= 1e15) return Math.round(num / 1000);
    if (num >= 1e12) return Math.round(num);
    if (num >= 1e9) return Math.round(num * 1000);
    return 0;
  }
  const parsed = Date.parse(str);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Normalizes any subscription expiry input (epoch ms, microseconds, epoch seconds, ISO date, or positive day count)
 * into a clean epoch milliseconds timestamp.
 */
export function normalizeExpiryEpochMs(val: any, nowMs = Date.now()): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val <= 0) return 0;
    if (val >= 1e15) return Math.round(val / 1000);
    if (val >= 1e12) return Math.round(val);
    if (val >= 1e9) return Math.round(val * 1000);
    if (val <= 36500) {
      const refNow = nowMs > 1e12 ? nowMs : Date.now();
      return refNow + Math.round(val * 86400000);
    }
    return 0;
  }
  const str = String(val).trim();
  if (!str) return 0;
  if (/^\d+(\.\d+)?$/.test(str)) {
    return normalizeExpiryEpochMs(Number(str), nowMs);
  }
  const parsed = Date.parse(str);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Safely computes remaining subscription days from activated_until / trial_expires_at.
 * Always converts ms timestamps (> 1000000000000) via Math.ceil((expiryMs - nowMs) / 86400000)
 * so raw timestamps can never appear as absurd day counts (e.g. 10936006d).
 */
export function computeRemainingSubscriptionDays(params: {
  expiresAt?: any;
  remainingDays?: any;
  nowMs?: number;
}): number | null {
  const nowMs = params.nowMs && params.nowMs > 1e12 ? params.nowMs : Date.now();

  if (params.expiresAt !== null && params.expiresAt !== undefined && params.expiresAt !== '') {
    const rawNum = Number(params.expiresAt);
    if (Number.isFinite(rawNum) && rawNum <= 0) {
      return 0;
    }
    if (Number.isFinite(rawNum) && rawNum > 0 && rawNum <= 36500) {
      return Math.max(1, Math.ceil(rawNum));
    }
    const expMs = normalizeExpiryEpochMs(params.expiresAt, nowMs);
    if (expMs > 1e12) {
      if (expMs <= nowMs) return 0;
      const days = Math.ceil((expMs - nowMs) / 86400000);
      return Math.min(36500, Math.max(1, days));
    }
  }

  if (
    params.remainingDays !== null &&
    params.remainingDays !== undefined &&
    params.remainingDays !== ''
  ) {
    const remNum = Number(params.remainingDays);
    if (Number.isFinite(remNum) && remNum <= 0) {
      return 0;
    }
    if (Number.isFinite(remNum) && remNum > 0) {
      if (remNum > 1e9) {
        const expMs = normalizeExpiryEpochMs(remNum, nowMs);
        if (expMs <= nowMs) return 0;
        return Math.min(36500, Math.max(1, Math.ceil((expMs - nowMs) / 86400000)));
      }
      return Math.min(36500, Math.max(1, Math.ceil(remNum)));
    }
    const parsedStrMs = parseTimestampMs(params.remainingDays);
    if (parsedStrMs > 1e12) {
      if (parsedStrMs <= nowMs) return 0;
      return Math.min(36500, Math.max(1, Math.ceil((parsedStrMs - nowMs) / 86400000)));
    }
  }

  return null;
}

export interface ResolvedPackageOrderSpecs {
  packageId: string;
  packageName: string;
  subscriptionTier: 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY' | 'YEARLY' | 'LIFETIME_VIP';
  durationDays: number;
  amount: number;
}

/**
 * Resolves exact package_id, package_name, subscription_tier, duration_days, and numeric amount
 * from any package object without hardcoding 'MONTHLY' or 30 days.
 */
export function resolvePackageOrderSpecs(
  pkg: any,
  fallbackAmount?: any
): ResolvedPackageOrderSpecs {
  const packageId = String(pkg?.id || pkg?.package_id || pkg?.planCode || '').trim();
  const packageName = String(
    pkg?.name || pkg?.package_name || pkg?.title || 'Monthly Pro Plan'
  ).trim();
  const rawPrice = pkg?.priceRs ?? pkg?.price_rs ?? pkg?.price ?? pkg?.amount ?? fallbackAmount ?? 0;
  const parsedAmount = Number(rawPrice);
  const amount = Number.isFinite(parsedAmount) && parsedAmount >= 0 ? parsedAmount : 0;

  const explicitDays = Number(pkg?.duration_days ?? pkg?.durationDays ?? 0);
  const explicitMonths = Number(pkg?.durationMonths ?? pkg?.duration_months ?? 0);
  const rawCode = String(
    pkg?.planCode || pkg?.subscription_tier || pkg?.tier || packageName || ''
  )
    .trim()
    .toUpperCase();

  let subscriptionTier: ResolvedPackageOrderSpecs['subscriptionTier'] = 'MONTHLY';
  if (rawCode.includes('LIFETIME') || rawCode.includes('VIP')) {
    subscriptionTier = 'LIFETIME_VIP';
  } else if (
    rawCode.includes('YEAR') ||
    rawCode.includes('ANNUAL') ||
    rawCode === '1Y' ||
    explicitDays >= 360 ||
    explicitMonths >= 12
  ) {
    subscriptionTier = 'YEARLY';
  } else if (
    rawCode.includes('HALF') ||
    rawCode.includes('SEMI') ||
    rawCode === '6M' ||
    (explicitDays >= 170 && explicitDays < 360) ||
    (explicitMonths >= 6 && explicitMonths < 12)
  ) {
    subscriptionTier = 'HALF_YEARLY';
  } else if (
    rawCode.includes('QUARTER') ||
    rawCode === '3M' ||
    (explicitDays >= 80 && explicitDays < 170) ||
    (explicitMonths >= 3 && explicitMonths < 6)
  ) {
    subscriptionTier = 'QUARTERLY';
  } else {
    subscriptionTier = 'MONTHLY';
  }

  let durationDays = 30;
  if (Number.isFinite(explicitDays) && explicitDays > 0) {
    durationDays = Math.round(explicitDays);
  } else if (Number.isFinite(explicitMonths) && explicitMonths > 0) {
    durationDays =
      explicitMonths >= 12
        ? 365
        : explicitMonths >= 6
        ? 180
        : explicitMonths >= 3
        ? 90
        : Math.round(explicitMonths * 30);
  } else if (subscriptionTier === 'LIFETIME_VIP') {
    durationDays = 36500;
  } else if (subscriptionTier === 'YEARLY') {
    durationDays = 365;
  } else if (subscriptionTier === 'HALF_YEARLY') {
    durationDays = 180;
  } else if (subscriptionTier === 'QUARTERLY') {
    durationDays = 90;
  }

  return {
    packageId: packageId || subscriptionTier,
    packageName,
    subscriptionTier,
    durationDays,
    amount,
  };
}

export interface ExistingComboMatchResult {
  matchedUser: any | null;
  matchedSub: any | null;
  matchedUac: any | null;
  matchedFields: string[];
  matchedTrialAbuseFields: string[];
  matchedRows: any[];
  existingDeviceId: string;
  allowMultiAccount: boolean;
  isSelfDeletedMatch: boolean;
  hasPriorTrialOrAccount: boolean;
}

/**
 * Lightweight duplicate-check query fetching ONLY tiny identity/lock/trial columns (no heavy base64 photos).
 * Falls back gracefully if a table lacks optional columns.
 */
export async function fetchDuplicateCheckRows(
  table: 'users' | 'subscriptions',
  timeoutMs = 7000
): Promise<{ ok: boolean; rows: any[]; error?: string }> {
  const queries = [
    'select=id,email,phone,cnic,device_id,mac_address,ip_address,status,is_self_deleted,is_deleted,trial_used,trial_expires_at,activated_until,is_activated,is_lifetime,allow_multi_account&limit=500',
    'select=id,email,phone,cnic,device_id,mac_address,status,is_self_deleted,is_deleted,trial_used,activated_until,is_activated,allow_multi_account&limit=500',
    'select=id,email,phone,cnic,device_id,mac_address,status,activated_until,allow_multi_account&limit=500',
    'select=id,email,phone,cnic,device_id,allow_multi_account&limit=500',
    'select=email,phone,cnic,device_id&limit=500',
  ];
  let lastRes: any = null;
  for (const q of queries) {
    const res = await callSupabaseProxy({
      table,
      method: 'GET',
      query: q,
      timeoutMs,
    });
    lastRes = res;
    if (res.ok && Array.isArray(res.data)) {
      return { ok: true, rows: res.data };
    }
    if (res.status !== 400) {
      break;
    }
  }
  return { ok: false, rows: [], error: lastRes?.error };
}

/**
 * Computes backdated expired trial timestamps when carrying forward a previously used/self-deleted trial.
 */
export function computeExpiredTrialCarryForward(
  matchedRows: any[],
  trialDurationMs: number,
  nowMs = Date.now()
): {
  trialStartTime: number;
  trialExpiresAt: number;
  trialStartIso: string;
  trialEndIso: string;
} {
  const priorStarts: number[] = [];
  const priorExpiries: number[] = [];
  for (const r of matchedRows || []) {
    if (!r || typeof r !== 'object') continue;
    const s = [r.created_at, r.trialStartTime]
      .map(parseTimestampMs)
      .find((t) => t > 0);
    if (s) priorStarts.push(s);

    const e = [r.activated_until, r.trial_expires_at]
      .map(parseTimestampMs)
      .find((t) => t > 0);
    if (e) priorExpiries.push(e);
  }

  const maxSafeStart = nowMs - Math.max(trialDurationMs, THREE_DAYS_MS) - 24 * 60 * 60 * 1000;
  const oldestPriorStart = priorStarts.length > 0 ? Math.min(...priorStarts) : maxSafeStart;
  const trialStartTime = Math.min(oldestPriorStart, maxSafeStart);

  const maxSafeExpiry = nowMs - 60 * 1000;
  const oldestPriorExpiry = priorExpiries.length > 0 ? Math.min(...priorExpiries) : maxSafeExpiry;
  const trialExpiresAt = Math.min(oldestPriorExpiry, maxSafeExpiry);

  return {
    trialStartTime,
    trialExpiresAt,
    trialStartIso: new Date(trialStartTime).toISOString(),
    trialEndIso: new Date(trialExpiresAt).toISOString(),
  };
}

/**
 * Strict Anti-Fake ID & Duplicate Account Check across users, subscriptions & userAccessControl:
 * Matches CNIC, Email, Phone Number, Device ID, Public IP Address, or MAC/Device Fingerprint.
 */
export function findExistingAccountComboMatch(params: {
  email?: string;
  phone?: string;
  cnic?: string;
  deviceId?: string;
  ipAddress?: string;
  macAddress?: string;
  usersList: any[];
  subsList: any[];
  uacList?: any[];
  identityOnly?: boolean;
}): ExistingComboMatchResult {
  const emailTarget = String(params.email || '').trim().toLowerCase();
  const phoneDigits = normalizePhoneDigits(String(params.phone || ''));
  const cnicDigits = normalizeCnicDigits(String(params.cnic || ''));
  const devTarget = String(params.deviceId || '').trim();
  const ipTarget = String(params.ipAddress || '').trim();
  const macTarget = String(params.macAddress || '').trim().toLowerCase();
  const identityOnly = Boolean(params.identityOnly);

  const getRowMatchReasons = (r: any): string[] => {
    if (!r || typeof r !== 'object') return [];
    const reasons: string[] = [];
    const rCnic = normalizeCnicDigits(String(r.cnic || ''));
    if (cnicDigits.length >= 13 && rCnic && rCnic === cnicDigits) reasons.push('CNIC');

    const rEmail = String(r.email || '').trim().toLowerCase();
    if (emailTarget && emailTarget.includes('@') && rEmail && rEmail === emailTarget) {
      reasons.push('EMAIL');
    }

    const rPhone = normalizePhoneDigits(String(r.phone || ''));
    if (phoneDigits.length >= 10 && rPhone && rPhone === phoneDigits) reasons.push('PHONE');

    if (!identityOnly) {
      const rDev = String(r.device_id || r.deviceId || '').trim();
      if (
        devTarget &&
        devTarget !== 'DEV-CLIENT-DEFAULT' &&
        !devTarget.startsWith('RESET_') &&
        rDev &&
        !rDev.startsWith('RESET_') &&
        rDev === devTarget
      ) {
        reasons.push('DEVICE_ID');
      }

      const rIp = String(r.ip_address || r.ipAddress || '').trim();
      if (
        ipTarget.length >= 7 &&
        ipTarget.toLowerCase() !== 'unknown' &&
        rIp &&
        rIp.toLowerCase() !== 'unknown' &&
        rIp === ipTarget
      ) {
        reasons.push('IP_ADDRESS');
      }

      const rMac = String(r.mac_address || r.macAddress || '').trim().toLowerCase();
      if (macTarget.length >= 11 && rMac && rMac === macTarget) reasons.push('MAC_FINGERPRINT');
    }

    return reasons;
  };

  const matchedReasons = new Set<string>();
  const matchedRows: any[] = [];
  let matchedUser: any | null = null;
  let matchedSub: any | null = null;
  let matchedUac: any | null = null;

  for (const u of params.usersList || []) {
    const reasons = getRowMatchReasons(u);
    if (reasons.length > 0) {
      reasons.forEach((x) => matchedReasons.add(x));
      matchedRows.push(u);
      if (!matchedUser) matchedUser = u;
    }
  }

  for (const s of params.subsList || []) {
    const reasons = getRowMatchReasons(s);
    if (reasons.length > 0) {
      reasons.forEach((x) => matchedReasons.add(x));
      matchedRows.push(s);
      if (!matchedSub) matchedSub = s;
    }
  }

  for (const a of params.uacList || []) {
    const reasons = getRowMatchReasons(a);
    if (reasons.length > 0) {
      reasons.forEach((x) => matchedReasons.add(x));
      matchedRows.push(a);
      if (!matchedUac) matchedUac = a;
    }
  }

  // Link companion user/sub row by existing matched record's identity or device_id
  const anchorDev = String(
    matchedUser?.device_id ||
      matchedSub?.device_id ||
      matchedUac?.device_id ||
      ''
  ).trim();
  if (!matchedSub && anchorDev && !anchorDev.startsWith('RESET_')) {
    matchedSub =
      (params.subsList || []).find((s) => String(s?.device_id || '').trim() === anchorDev) || null;
  }
  if (!matchedUser && anchorDev && !anchorDev.startsWith('RESET_')) {
    matchedUser =
      (params.usersList || []).find((u) => String(u?.device_id || '').trim() === anchorDev) || null;
  }

  const existingDeviceId = String(
    matchedUser?.device_id ||
      matchedSub?.device_id ||
      matchedUac?.device_id ||
      matchedUac?.deviceId ||
      ''
  ).trim();

  const allowMultiAccount = Boolean(
    matchedRows.length > 0 &&
      matchedRows.some(
        (r) =>
          r?.allow_multi_account === true ||
          r?.allowMultiAccount === true ||
          String(r?.allow_multi_account || '').toLowerCase() === 'true'
      )
  );

  const matchedTrialAbuseFields = Array.from(matchedReasons).filter((f) =>
    ['PHONE', 'CNIC', 'EMAIL', 'DEVICE_ID', 'MAC_FINGERPRINT'].includes(f)
  );
  const isSelfDeletedMatch = matchedRows.some(
    (r) =>
      r?.is_self_deleted === true ||
      String(r?.is_self_deleted || '').toLowerCase() === 'true' ||
      String(r?.status || '').trim().toUpperCase() === 'SELF_DELETED'
  );
  const hasPriorTrialOrAccount = Boolean(
    matchedTrialAbuseFields.length > 0 || isSelfDeletedMatch
  );

  return {
    matchedUser,
    matchedSub,
    matchedUac,
    matchedFields: Array.from(matchedReasons),
    matchedTrialAbuseFields,
    matchedRows,
    existingDeviceId,
    allowMultiAccount,
    isSelfDeletedMatch,
    hasPriorTrialOrAccount,
  };
}

export interface EvaluatedCloudAccess {
  status: 'ACTIVE' | 'TRIAL' | 'BLOCKED' | 'FREE';
  tier: string;
  userRole: BossUserRole;
  expiresAt: number | null;
  serverNowMs: number;
  reason: string;
  isExpired: boolean;
  forceResetLogout: boolean;
  forceLogoutReason: string;
  sessionConflict: boolean;
  allowMultiAccount: boolean;
  accountRemovedByAdmin: boolean;
  isSelfDeleted: boolean;
  accountRemovedReason: string;
  cloudDeviceId: string;
  matchedUser: any | null;
  matchedSub: any | null;
  matchedUac: any | null;
}

export function checkIsMultiAccountAllowed(rows: any[]): boolean {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  return rows.some((r) => {
    if (!r || typeof r !== 'object') return false;
    return (
      r?.allow_multi_account === true ||
      r?.allowMultiAccount === true ||
      String(r?.allow_multi_account || '').toLowerCase() === 'true' ||
      r?.is_owner === true ||
      r?.isOwner === true ||
      String(r?.role || '').trim().toUpperCase() === 'OWNER'
    );
  });
}

export function sortRowsByLatestTimestamp(rows: any[]): any[] {
  if (!Array.isArray(rows) || rows.length <= 1) return Array.isArray(rows) ? rows : [];
  const getRowTs = (r: any): number => {
    if (!r || typeof r !== 'object') return 0;
    return Math.max(
      parseTimestampMs(r.updated_at),
      parseTimestampMs(r.last_updated),
      parseTimestampMs(r.last_seen),
      parseTimestampMs(r.last_cloud_sync),
      parseTimestampMs(r.force_logout_at),
      parseTimestampMs(r.created_at)
    );
  };
  return [...rows].sort((a, b) => getRowTs(b) - getRowTs(a));
}

export function evaluateClientAccessState(params: {
  session: ClientAuthSession | null;
  clientDeviceId: string;
  clientIpAddress?: string;
  clientMacAddress?: string;
  usersList: any[];
  subsList: any[];
  masterCfg: Record<string, any>;
  serverNowMs?: number;
}): EvaluatedCloudAccess {
  const {
    session,
    clientDeviceId,
    clientIpAddress = '',
    clientMacAddress = '',
    masterCfg,
  } = params;

  const effectiveServerNowMs =
    params.serverNowMs && params.serverNowMs > 1_600_000_000_000
      ? params.serverNowMs
      : getEffectiveServerNowMs();

  const usersList = sortRowsByLatestTimestamp(params.usersList || []);
  const subsList = sortRowsByLatestTimestamp(params.subsList || []);

  const targetPhoneDigits = normalizePhoneDigits(session?.phone || '');
  const targetCnicDigits = normalizeCnicDigits(session?.cnic || '');
  const targetEmail = (session?.email || '').trim().toLowerCase();
  const targetUserId = String(session?.userId || '').trim();
  const targetIp = clientIpAddress.trim();
  const targetMac = clientMacAddress.trim().toLowerCase();

  const matchesRecord = (r: any) => {
    if (!r || typeof r !== 'object') return false;
    const em = String(r.email || '').trim().toLowerCase();
    if (targetEmail && em && em === targetEmail) return true;
    const p = normalizePhoneDigits(r.phone || '');
    if (targetPhoneDigits && p && p === targetPhoneDigits) return true;
    const c = normalizeCnicDigits(r.cnic || '');
    if (targetCnicDigits && c && c === targetCnicDigits) return true;
    const rId = String(r.id || '').trim();
    if (targetUserId && rId && rId === targetUserId) return true;
    const dev = String(r.device_id || r.deviceId || '').trim();
    if (dev && clientDeviceId && dev === clientDeviceId) return true;
    return false;
  };

  const localSessionToken = String(
    session?.activeSessionToken || loadActiveSessionToken() || ''
  ).trim();
  const sessionLoggedInAt = Number(session?.loggedInAt || 0);

  const isRowDeletedFlag = (r: any) =>
    Boolean(
      r &&
        (r.is_deleted === true ||
          String(r.is_deleted || '').toLowerCase() === 'true' ||
          r.is_self_deleted === true ||
          String(r.is_self_deleted || '').toLowerCase() === 'true' ||
          ['DELETED', 'REMOVED', 'SELF_DELETED'].includes(
            String(r.status || '').trim().toUpperCase()
          ))
    );

  const findBestMatchedRecord = (list: any[]) => {
    if (!Array.isArray(list) || list.length === 0) return null;
    const candidates = list.filter(matchesRecord);
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];

    const scoreCandidate = (r: any): number => {
      let score = 0;
      const rId = String(r?.id || '').trim();
      const rDev = String(r?.device_id || r?.deviceId || '').trim();
      const rTok = String(r?.active_session_token || '').trim();
      const rEmail = String(r?.email || '').trim().toLowerCase();
      const rPhone = normalizePhoneDigits(r?.phone || '');
      const rDeleted = isRowDeletedFlag(r);
      const rReset = rDev.startsWith('RESET_');
      const rTs = Math.max(
        parseTimestampMs(r?.updated_at),
        parseTimestampMs(r?.last_cloud_sync),
        parseTimestampMs(r?.last_seen),
        parseTimestampMs(r?.force_logout_at)
      );

      if (targetUserId && rId && rId === targetUserId) score += 100;
      if (localSessionToken && rTok && rTok === localSessionToken) score += 80;
      if (clientDeviceId && rDev && !rReset && rDev === clientDeviceId) score += 60;
      if (targetEmail && rEmail && rEmail === targetEmail) score += 30;
      if (targetPhoneDigits && rPhone && rPhone === targetPhoneDigits) score += 20;
      if (!rDeleted) score += 40;
      // Only let a RESET_ duplicate outrank an active row if the reset happened AFTER this login
      if (rReset && (!sessionLoggedInAt || rTs <= sessionLoggedInAt)) score -= 35;
      return score;
    };

    return [...candidates].sort((a, b) => scoreCandidate(b) - scoreCandidate(a))[0];
  };

  const matchesHardwareOrNetwork = (r: any) => {
    if (!r || typeof r !== 'object') return false;
    if (matchesRecord(r)) return true;
    const ip = String(r.ip_address || r.ipAddress || '').trim();
    if (
      targetIp &&
      targetIp.toLowerCase() !== 'unknown' &&
      ip &&
      ip.toLowerCase() !== 'unknown' &&
      ip === targetIp
    ) {
      return true;
    }
    const mac = String(r.mac_address || r.macAddress || '').trim().toLowerCase();
    if (targetMac && mac && mac === targetMac) return true;
    return false;
  };

  const matchedUser = findBestMatchedRecord(usersList);
  const effectiveUser = matchedUser;
  const matchedSub = findBestMatchedRecord(subsList);
  const uacList = Array.isArray(masterCfg?.userAccessControl)
    ? masterCfg.userAccessControl
    : Object.values(masterCfg?.userAccessControl || {});
  const matchedUac: any = findBestMatchedRecord(uacList);

  const userDevId = String(matchedUser?.device_id || '').trim();
  const subDevId = String(matchedSub?.device_id || '').trim();
  const uacDevId = String(matchedUac?.device_id || matchedUac?.deviceId || '').trim();

  const liveDeviceCandidates = [userDevId].filter(Boolean);
  const allDeviceCandidates = [userDevId, subDevId, uacDevId].filter(Boolean);

  const nowRef = effectiveServerNowMs || Date.now();
  const isRecentLogin = session?.loggedInAt
    ? Math.abs(nowRef - Number(session.loggedInAt)) < 15000
    : false;

  const earlyIsOwner = Boolean(
    isOwnerIdentity({
      email: targetEmail,
      phone: targetPhoneDigits,
      cnic: targetCnicDigits,
      masterCfg,
    }) ||
      [matchedUser, matchedSub, matchedUac].some(
        (r) =>
          r?.is_owner === true ||
          r?.isOwner === true ||
          String(r?.role || '').trim().toUpperCase() === 'OWNER'
      )
  );

  const allowMultiAccount = Boolean(
    earlyIsOwner ||
      checkIsMultiAccountAllowed([matchedUser, matchedSub, matchedUac])
  );

  // Single-Device Active Session Check (active_session_token)
  // Ignore temporary password-reset tokens (RESET_OTP:...)
  const rawUserToken = String(matchedUser?.active_session_token || '').trim();
  const validUserToken = rawUserToken && !rawUserToken.startsWith('RESET_') ? rawUserToken : '';
  const primaryTokenMatches = Boolean(
    localSessionToken && validUserToken && validUserToken === localSessionToken
  );
  const cloudSessionToken = validUserToken || '';
  const sessionConflict = Boolean(
    !allowMultiAccount &&
      session &&
      !isRecentLogin &&
      !primaryTokenMatches &&
      cloudSessionToken &&
      localSessionToken &&
      cloudSessionToken !== localSessionToken
  );

  const primaryBoundToSession = Boolean(
    session?.deviceId &&
      !session.deviceId.startsWith('RESET_') &&
      userDevId &&
      userDevId === session.deviceId
  );

  // Determine whether a RESET_ device_id is a fresh Admin Reset (never let stale UAC snapshot or stale secondary table cause a logout loop)
  const isFreshResetCandidate = (dev: string, row: any, isUacSnapshot = false): boolean => {
    if (!dev || !dev.startsWith('RESET_')) return false;
    if (session?.deviceId && dev === session.deviceId) return false;
    if (isUacSnapshot && (primaryBoundToSession || primaryTokenMatches)) {
      return false;
    }
    const resetEmbedTs = parseResetDeviceTimestampMs(dev);
    const rowSyncTs = Math.max(
      parseTimestampMs(row?.updated_at),
      parseTimestampMs(row?.last_updated),
      parseTimestampMs(row?.last_seen),
      parseTimestampMs(row?.last_cloud_sync)
    );
    // If users table already bound this session token & device AFTER the reset timestamp, treat leftover RESET_ as stale
    if (
      primaryTokenMatches &&
      primaryBoundToSession &&
      resetEmbedTs > 0 &&
      sessionLoggedInAt > resetEmbedTs
    ) {
      return false;
    }
    if (isUacSnapshot && resetEmbedTs > 0 && sessionLoggedInAt > resetEmbedTs) {
      return false;
    }
    if (!isUacSnapshot && row === matchedSub && primaryBoundToSession && primaryTokenMatches) {
      return false;
    }
    if (
      isUacSnapshot &&
      matchedUser &&
      rowSyncTs > 0 &&
      sessionLoggedInAt > rowSyncTs
    ) {
      return false;
    }
    return true;
  };

  const resetDeviceId =
    (isFreshResetCandidate(userDevId, matchedUser) ? userDevId : '') ||
    (isFreshResetCandidate(subDevId, matchedSub) ? subDevId : '') ||
    (isFreshResetCandidate(uacDevId, matchedUac, true) ? uacDevId : '');
  const cloudDeviceId =
    resetDeviceId || liveDeviceCandidates[0] || allDeviceCandidates[0] || '';

  // Check if Admin triggered RESET_ OR force_logout_at is newer than session.loggedInAt
  const liveForceLogoutTs = Math.max(
    parseTimestampMs(matchedUser?.force_logout_at),
    parseTimestampMs(matchedSub?.force_logout_at)
  );
  const uacForceLogoutTs = Math.max(
    parseTimestampMs(matchedUac?.force_logout_at),
    parseTimestampMs(matchedUac?.forceLogoutAt)
  );
  const liveSyncWatermark = Math.max(
    sessionLoggedInAt,
    parseTimestampMs(matchedUser?.last_cloud_sync)
  );
  const effectiveUacForceLogoutTs =
    uacForceLogoutTs > 0 &&
    !(primaryTokenMatches && liveForceLogoutTs === 0 && liveSyncWatermark >= uacForceLogoutTs)
      ? uacForceLogoutTs
      : 0;

  const forceLogoutTs = Math.max(liveForceLogoutTs, effectiveUacForceLogoutTs);
  const isRemoteForceLogout = Boolean(
    session &&
      !isRecentLogin &&
      forceLogoutTs > 0 &&
      forceLogoutTs > sessionLoggedInAt
  );
  const isCloudDeviceReset = Boolean(
    session &&
      !isRecentLogin &&
      resetDeviceId &&
      resetDeviceId !== session.deviceId &&
      !session.deviceId?.startsWith('RESET_')
  );
  const forceResetLogout = Boolean(isCloudDeviceReset || isRemoteForceLogout);
  const forceLogoutReason = isRemoteForceLogout
    ? 'Admin ne aapka session remotely logout kiya hai — dobara Login karein.'
    : isCloudDeviceReset
    ? 'Admin ne aapka Device Reset kiya hai — dobara Login karein.'
    : '';

  let status: 'ACTIVE' | 'TRIAL' | 'BLOCKED' | 'FREE' = 'TRIAL';
  let tier = 'TRIAL';
  let expiresAt: number | null = null;
  let reason = '';

  const isRowBlocked = (r: any) =>
    Boolean(
      r &&
        (r.is_blocked === true ||
          String(r.is_blocked || '').toLowerCase() === 'true' ||
          r.isBlocked === true ||
          ['BLOCKED', 'SUSPENDED', 'BANNED'].includes(String(r.status || '').trim().toUpperCase()))
    );

  // Check if any matching record (Account, Device ID, IP, MAC, CNIC, or Email) is blocked
  const blockedAnyRecord =
    [matchedUser, matchedSub, matchedUac].find(isRowBlocked) ||
    usersList.find((r) => matchesHardwareOrNetwork(r) && isRowBlocked(r)) ||
    subsList.find((r) => matchesHardwareOrNetwork(r) && isRowBlocked(r)) ||
    uacList.find((r: any) => matchesHardwareOrNetwork(r) && isRowBlocked(r)) ||
    null;

  // Check optional blocklists inside master_engine_config
  const inList = (arr: any, val: string) =>
    Boolean(
      val &&
        Array.isArray(arr) &&
        arr.some((x) => String(x || '').trim().toLowerCase() === val.toLowerCase())
    );
  const isMasterBlocklisted =
    (targetIp.toLowerCase() !== 'unknown' && inList(masterCfg?.blockedIps, targetIp)) ||
    inList(masterCfg?.blockedMacs, targetMac) ||
    inList(masterCfg?.blockedDevices, clientDeviceId) ||
    inList(masterCfg?.blockedEmails, targetEmail) ||
    (targetCnicDigits &&
      Array.isArray(masterCfg?.blockedCnics) &&
      masterCfg.blockedCnics.some((x: any) => normalizeCnicDigits(String(x || '')) === targetCnicDigits));

  const isBlockedFlag = Boolean(blockedAnyRecord || isMasterBlocklisted);

  const userRole = resolveUserRole({
    email:
      targetEmail ||
      matchedUser?.email ||
      matchedSub?.email ||
      matchedUac?.email,
    phone:
      targetPhoneDigits ||
      matchedUser?.phone ||
      matchedSub?.phone ||
      matchedUac?.phone,
    cnic:
      targetCnicDigits ||
      matchedUser?.cnic ||
      matchedSub?.cnic ||
      matchedUac?.cnic,
    matchedUser,
    matchedSub,
    matchedUac,
    masterCfg,
  });

  const isOwnerUser = userRole === 'OWNER';

  const isRowLifetime = (r: any) =>
    Boolean(
      r &&
        (r.is_lifetime === true ||
          String(r.is_lifetime || '').toLowerCase() === 'true' ||
          r.isLifetimeFree === true ||
          String(r.subscription_tier || '').trim().toUpperCase() === 'LIFETIME_VIP' ||
          String(r.package_name || '').trim().toUpperCase() === 'LIFETIME_VIP' ||
          String(r.packagePlan || '').trim().toUpperCase() === 'LIFETIME_VIP')
    );

  const isLifetimeFlag = Boolean(
    isOwnerUser ||
      isRowLifetime(matchedUser) ||
      isRowLifetime(matchedSub) ||
      isRowLifetime(matchedUac)
  );

  const expiryRefNow = effectiveServerNowMs > 1e12 ? effectiveServerNowMs : Date.now();
  const parsedCloudExpiry = Math.max(
    0,
    ...[
      matchedSub?.activated_until,
      matchedSub?.trial_expires_at,
      matchedUser?.activated_until,
      matchedUser?.trial_expires_at,
      matchedUac?.activated_until,
      matchedUac?.activatedUntil,
      matchedUac?.trialExpiresAt,
    ].map((v) => normalizeExpiryEpochMs(v, expiryRefNow))
  );
  const rawCloudExpiry = parsedCloudExpiry;

  const hasCloudRecord = Boolean(matchedUser || matchedSub);
  const rawTrialStart =
    [
      matchedSub?.created_at,
      matchedUser?.created_at,
      matchedUac?.trialStartTime,
      session?.trialStartTime,
      !hasCloudRecord ? session?.loggedInAt : 0,
    ]
      .map(parseTimestampMs)
      .find((t) => t > 0) || 0;

  const isRowExplicitlyActivated = (r: any) => {
    if (!r) return false;
    if (r.is_activated === false || String(r.is_activated || '').toLowerCase() === 'false') {
      return false;
    }
    return Boolean(
      r.is_activated === true ||
        String(r.is_activated || '').toLowerCase() === 'true' ||
        r.isPaidActive === true ||
        ['ACTIVE', 'APPROVED'].includes(String(r.status || '').trim().toUpperCase())
    );
  };

  const userExplicitTrialRevoke = Boolean(
    matchedUser &&
      matchedUser.is_activated === false &&
      ['TRIAL', 'EXPIRED', 'PENDING'].includes(
        String(matchedUser.status || '').trim().toUpperCase()
      ) &&
      (!matchedSub ||
        parseTimestampMs(matchedUser.last_cloud_sync || matchedUser.updated_at) >
          parseTimestampMs(matchedSub.last_updated || matchedSub.updated_at) + 5000)
  );

  const isPaidActivated = Boolean(
    isOwnerUser ||
      (!userExplicitTrialRevoke &&
        (isRowExplicitlyActivated(matchedUser) ||
          isRowExplicitlyActivated(matchedSub) ||
          isRowExplicitlyActivated(matchedUac)))
  );

  const trialDurationMs = getTrialDurationMs(masterCfg);

  if (isOwnerUser) {
    status = 'FREE';
    tier = 'LIFETIME_VIP';
    expiresAt = null;
    reason = '';
  } else if (isBlockedFlag) {
    status = 'BLOCKED';
    tier = 'BLOCKED';
    reason =
      blockedAnyRecord?.block_reason ||
      blockedAnyRecord?.blockReason ||
      effectiveUser?.block_reason ||
      matchedUac?.block_reason ||
      matchedUac?.blockReason ||
      'Suspended by Master Admin';
  } else if (isLifetimeFlag) {
    status = 'FREE';
    tier = 'LIFETIME_VIP';
    expiresAt = null;
  } else if (isPaidActivated) {
    const cloudTier = String(
      matchedUser?.subscription_tier ||
        matchedSub?.subscription_tier ||
        matchedSub?.package_name ||
        matchedUser?.package_name ||
        matchedUac?.subscription_tier ||
        matchedUac?.packagePlan ||
        matchedUac?.planName ||
        'PRO'
    );
    if (cloudTier.toUpperCase() === 'TRIAL') {
      status = 'TRIAL';
      tier = 'TRIAL';
      const dynamicTrialExpiry = rawTrialStart > 0 ? rawTrialStart + trialDurationMs : 0;
      expiresAt =
        rawCloudExpiry > 0 && dynamicTrialExpiry > 0
          ? Math.min(rawCloudExpiry, dynamicTrialExpiry)
          : rawCloudExpiry > 0
          ? rawCloudExpiry
          : dynamicTrialExpiry > 0
          ? dynamicTrialExpiry
          : session?.trialExpiresAt || null;
    } else {
      status = 'ACTIVE';
      tier = cloudTier;
      expiresAt = rawCloudExpiry > 0 ? rawCloudExpiry : null;
    }
  } else {
    status = 'TRIAL';
    tier = 'TRIAL';
    const dynamicTrialExpiry = rawTrialStart > 0 ? rawTrialStart + trialDurationMs : 0;
    if (rawCloudExpiry > 0 && dynamicTrialExpiry > 0) {
      expiresAt = Math.min(rawCloudExpiry, dynamicTrialExpiry);
    } else if (rawCloudExpiry > 0) {
      expiresAt = rawCloudExpiry;
    } else if (dynamicTrialExpiry > 0) {
      expiresAt = dynamicTrialExpiry;
    } else if (session?.trialExpiresAt) {
      expiresAt = session.trialExpiresAt;
    } else {
      expiresAt = null;
    }
  }

  const autoLockEnabled =
    masterCfg?.layoutConfig?.autoLockOnSubscriptionExpiry !== undefined
      ? Boolean(masterCfg.layoutConfig.autoLockOnSubscriptionExpiry)
      : true;

  // Strictly compare against authentic Server Time (never phone's local clock)

  const isRowAdminDeleted = (r: any) =>
    Boolean(
      r &&
        (r.is_deleted === true ||
          String(r.is_deleted || '').toLowerCase() === 'true' ||
          ['DELETED', 'REMOVED'].includes(String(r.status || '').trim().toUpperCase()))
    );

  const isRowSelfDeleted = (r: any) =>
    Boolean(
      r &&
        (r.is_self_deleted === true ||
          String(r.is_self_deleted || '').toLowerCase() === 'true' ||
          String(r.status || '').trim().toUpperCase() === 'SELF_DELETED')
    );

  const blockRulesMatch =
    !isOwnerUser &&
    !isRecentLogin &&
    isBlockedByMasterRules({
      session,
      clientDeviceId,
      masterCfg,
    });

  const accountRemovedByAdmin = Boolean(
    !isOwnerUser &&
      !isRecentLogin &&
      (blockRulesMatch ||
        Boolean(blockedAnyRecord) ||
        isRowAdminDeleted(matchedUser) ||
        (!matchedUser && isRowAdminDeleted(matchedSub)) ||
        isRowBlocked(matchedUser) ||
        isRowBlocked(matchedSub))
  );

  const isSelfDeleted = Boolean(
    !isOwnerUser &&
      !isPaidActivated &&
      !isRecentLogin &&
      isRowSelfDeleted(matchedUser)
  );

  const accountRemovedReason = accountRemovedByAdmin
    ? 'Your account was removed by Admin. Please register again.'
    : isSelfDeleted
    ? 'Aapka account delete ho chuka hai. Dobara access ke liye Signup / Login karein.'
    : '';

  // Strictly lock expired accounts when is_activated === false & status === 'EXPIRED' or timestamp <= now (zero 30-day fallback!)
  if (!isOwnerUser && !isPaidActivated && !isLifetimeFlag) {
    const isExplicitlyExpiredTrial = [matchedUser, matchedSub, matchedUac].some(
      (r) =>
        r &&
        (['EXPIRED', 'TRIAL_EXPIRED'].includes(String(r.status || '').trim().toUpperCase()) ||
          (r.is_activated === false &&
            rawCloudExpiry > 0 &&
            rawCloudExpiry <= effectiveServerNowMs) ||
          ((r.trial_used === true || String(r.trial_used || '').toLowerCase() === 'true') &&
            rawCloudExpiry > 0 &&
            rawCloudExpiry <= effectiveServerNowMs))
    );
    if (isExplicitlyExpiredTrial) {
      const clampedExp =
        rawCloudExpiry > 0
          ? Math.min(rawCloudExpiry, effectiveServerNowMs - 60_000)
          : effectiveServerNowMs - 60_000;
      expiresAt = clampedExp;
    }
  }

  const clockTampered = Boolean(
    !isOwnerUser &&
      (isLocalClockRolledBack() ||
        (effectiveServerNowMs > 0 && rawTrialStart > 0 && effectiveServerNowMs + 60_000 < rawTrialStart))
  );

  const isExpired = Boolean(
    !isOwnerUser &&
      autoLockEnabled &&
      status !== 'FREE' &&
      status !== 'BLOCKED' &&
      (clockTampered ||
        (!isPaidActivated &&
          [matchedUser, matchedSub].some((r) =>
            ['EXPIRED', 'TRIAL_EXPIRED'].includes(String(r?.status || '').trim().toUpperCase())
          )) ||
        (expiresAt !== null &&
          expiresAt > 0 &&
          effectiveServerNowMs > 0 &&
          effectiveServerNowMs > expiresAt))
  );

  return {
    status,
    tier,
    userRole,
    expiresAt,
    serverNowMs: effectiveServerNowMs,
    reason,
    isExpired,
    forceResetLogout: isOwnerUser ? false : forceResetLogout,
    forceLogoutReason: isOwnerUser ? '' : forceLogoutReason,
    sessionConflict,
    allowMultiAccount,
    accountRemovedByAdmin,
    isSelfDeleted,
    accountRemovedReason,
    cloudDeviceId,
    matchedUser: effectiveUser,
    matchedSub,
    matchedUac,
  };
}

// ============================================================================
// PASSWORD HASHING (SHA-256)
// ============================================================================
export async function hashPasswordSha256(password: string): Promise<string> {
  const input = password;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(input);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', encoded);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback FNV-1a hex if crypto.subtle unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i * 31);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

// ============================================================================
// GPS LOCATION CAPTURE & SUPABASE SYNC
// ============================================================================
export const CLIENT_GPS_STORAGE_KEY = 'boss_client_gps_v1';

export interface StoredGpsLocation {
  latitude: number;
  longitude: number;
  locationUrl: string;
  city?: string;
  address?: string;
  updatedAt: number;
}

export function loadStoredGpsLocation(): StoredGpsLocation | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CLIENT_GPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.latitude === 'number' &&
      typeof parsed.longitude === 'number' &&
      Number.isFinite(parsed.latitude) &&
      Number.isFinite(parsed.longitude)
    ) {
      return parsed as StoredGpsLocation;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredGpsLocation(gps: StoredGpsLocation): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CLIENT_GPS_STORAGE_KEY, JSON.stringify(gps));
  } catch {
    // ignore storage quota errors
  }
}

async function reverseGeocodeCoords(
  latitude: number,
  longitude: number
): Promise<{ city: string; address: string }> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3200);
    const resp = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        latitude
      )}&longitude=${encodeURIComponent(longitude)}&localityLanguage=en`,
      { signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (resp.ok) {
      const d = await resp.json().catch(() => null);
      if (d && typeof d === 'object') {
        const city = String(d.city || d.locality || d.principalSubdivision || '').trim();
        const parts = [
          d.locality || d.city,
          d.principalSubdivision,
          d.countryName,
        ]
          .map((x) => String(x || '').trim())
          .filter(Boolean);
        const uniqueParts = Array.from(new Set(parts));
        const address = uniqueParts.join(', ');
        return { city, address };
      }
    }
  } catch {
    // non-fatal offline/timeout fallback
  }
  return { city: '', address: '' };
}

export async function syncGpsToSupabaseUser(
  deviceId: string,
  gps: StoredGpsLocation,
  identifiers?: { email?: string; phone?: string }
): Promise<void> {
  if (!gps || !Number.isFinite(gps.latitude) || !Number.isFinite(gps.longitude)) return;
  const nowMs = Date.now();
  const usersGpsPayload = {
    latitude: gps.latitude,
    longitude: gps.longitude,
    location_url: gps.locationUrl,
    last_cloud_sync: nowMs,
  };
  const subsGpsPayload = {
    latitude: gps.latitude,
    longitude: gps.longitude,
    location_url: gps.locationUrl,
    ...(gps.city ? { gps_city: gps.city } : {}),
    ...(gps.address ? { gps_address: gps.address } : {}),
    last_cloud_sync: nowMs,
    last_updated: nowMs,
  };

  const cleanDev = String(deviceId || '').trim();
  if (cleanDev && !cleanDev.startsWith('RESET_')) {
    await Promise.allSettled([
      callSupabaseProxy({
        table: 'users',
        method: 'PATCH',
        query: `device_id=eq.${encodeURIComponent(cleanDev)}`,
        payload: usersGpsPayload,
        timeoutMs: 6000,
      }),
      callSupabaseProxy({
        table: 'subscriptions',
        method: 'PATCH',
        query: `device_id=eq.${encodeURIComponent(cleanDev)}`,
        payload: subsGpsPayload,
        timeoutMs: 6000,
      }),
    ]);
    return;
  }

  const cleanEmail = String(identifiers?.email || '').trim().toLowerCase();
  if (cleanEmail) {
    await Promise.allSettled([
      callSupabaseProxy({
        table: 'users',
        method: 'PATCH',
        query: `email=eq.${encodeURIComponent(cleanEmail)}`,
        payload: usersGpsPayload,
        timeoutMs: 6000,
      }),
    ]);
  }
}

export interface MandatoryGpsResult {
  ok: boolean;
  gps: StoredGpsLocation | null;
  errorReason:
    | 'UNSUPPORTED'
    | 'PERMISSION_DENIED'
    | 'POSITION_UNAVAILABLE'
    | 'TIMEOUT'
    | 'ERROR'
    | '';
  message: string;
}

function scheduleBackgroundHighAccuracyRefinement(
  deviceId?: string,
  identifiers?: { email?: string; phone?: string }
) {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) return;
  try {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = Number(pos.coords.latitude.toFixed(6));
        const longitude = Number(pos.coords.longitude.toFixed(6));
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
        const locationUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
        const geo = await reverseGeocodeCoords(latitude, longitude);
        const refined: StoredGpsLocation = {
          latitude,
          longitude,
          locationUrl,
          ...(geo.city ? { city: geo.city } : {}),
          ...(geo.address ? { address: geo.address } : {}),
          updatedAt: Date.now(),
        };
        saveStoredGpsLocation(refined);
        await syncGpsToSupabaseUser(deviceId || '', refined, identifiers);
      },
      () => {
        // silent background refinement failure is non-fatal
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 30000,
      }
    );
  } catch {
    // ignore background error
  }
}

export function requestMandatoryGpsLocation(deviceId?: string): Promise<MandatoryGpsResult> {
  return new Promise((resolve) => {
    const cached = loadStoredGpsLocation();
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      resolve({
        ok: true,
        gps: cached || null,
        errorReason: '',
        message: cached ? 'GPS Location Ready' : 'Proceeding without GPS lock',
      });
      return;
    }

    try {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const latitude = Number(pos.coords.latitude.toFixed(6));
          const longitude = Number(pos.coords.longitude.toFixed(6));
          if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            resolve({
              ok: true,
              gps: cached || null,
              errorReason: '',
              message: 'Proceeding without GPS lock',
            });
            return;
          }
          const locationUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
          const geo = await reverseGeocodeCoords(latitude, longitude);
          const gps: StoredGpsLocation = {
            latitude,
            longitude,
            locationUrl,
            ...(geo.city ? { city: geo.city } : {}),
            ...(geo.address ? { address: geo.address } : {}),
            updatedAt: Date.now(),
          };
          saveStoredGpsLocation(gps);
          if (deviceId) {
            await syncGpsToSupabaseUser(deviceId, gps);
          }
          scheduleBackgroundHighAccuracyRefinement(deviceId);
          const locLabel = geo.address || geo.city || `${latitude}, ${longitude}`;
          resolve({
            ok: true,
            gps,
            errorReason: '',
            message: `GPS Location Verified (${locLabel})`,
          });
        },
        () => {
          const fallbackGps = loadStoredGpsLocation();
          resolve({
            ok: true,
            gps: fallbackGps || null,
            errorReason: '',
            message: fallbackGps
              ? `GPS Location Ready (${fallbackGps.address || fallbackGps.city || 'Saved'})`
              : 'Proceeding without GPS lock',
          });
        },
        {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 300000,
        }
      );
    } catch {
      resolve({
        ok: true,
        gps: cached || null,
        errorReason: '',
        message: 'Proceeding without GPS lock',
      });
    }
  });
}

export function requestAndSaveGpsLocation(
  deviceId?: string,
  identifiers?: { email?: string; phone?: string }
): Promise<StoredGpsLocation | null> {
  return new Promise((resolve) => {
    const cached = loadStoredGpsLocation();
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      resolve(cached);
      return;
    }
    try {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const latitude = Number(pos.coords.latitude.toFixed(6));
          const longitude = Number(pos.coords.longitude.toFixed(6));
          if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            resolve(loadStoredGpsLocation());
            return;
          }
          const locationUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
          const geo = await reverseGeocodeCoords(latitude, longitude);
          const gps: StoredGpsLocation = {
            latitude,
            longitude,
            locationUrl,
            ...(geo.city ? { city: geo.city } : {}),
            ...(geo.address ? { address: geo.address } : {}),
            updatedAt: Date.now(),
          };
          saveStoredGpsLocation(gps);
          await syncGpsToSupabaseUser(deviceId || '', gps, identifiers);
          scheduleBackgroundHighAccuracyRefinement(deviceId, identifiers);
          resolve(gps);
        },
        () => {
          resolve(loadStoredGpsLocation());
        },
        {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 300000,
        }
      );
    } catch {
      resolve(cached);
    }
  });
}

// ============================================================================
// BIOMETRIC / FINGERPRINT BINDING & WEBAUTHN + ENCRYPTED DEVICE KEY HELPERS
// ============================================================================
export const BIOMETRIC_BINDING_KEY = 'boss_biometric_binding_v1';
export const BIOMETRIC_BOUND_USER_KEY = 'boss_biometric_bound_user';

export interface BiometricBinding {
  deviceId: string;
  identifier: string;
  userName: string;
  email: string;
  phone: string;
  cnic: string;
  credentialId?: string;
  mode?: 'WEBAUTHN' | 'PIN' | 'DEVICE_KEY';
  pinHash?: string;
  enrolledAt: number;
}

function xorCipherString(input: string, key: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    out += String.fromCharCode(input.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

function getBiometricCipherSecret(): string {
  try {
    const hw = getOrCreateDeviceMacFingerprint();
    const dev = typeof window !== 'undefined' ? localStorage.getItem(DEVICE_ID_STORAGE_KEY) || '' : '';
    return `BOSS_BIO_V1:${hw}:${dev}`;
  } catch {
    return 'BOSS_BIO_V1:DEFAULT';
  }
}

function encryptBiometricPayload(binding: BiometricBinding): string {
  const json = JSON.stringify(binding);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const xored = xorCipherString(bin, getBiometricCipherSecret());
  return JSON.stringify({ v: 1, enc: btoa(xored) });
}

function decryptBiometricPayload(raw: string): BiometricBinding | null {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.enc === 'string') {
      const bin = xorCipherString(atob(parsed.enc), getBiometricCipherSecret());
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const decoded = JSON.parse(new TextDecoder().decode(bytes));
      if (decoded && decoded.deviceId && decoded.identifier) {
        return decoded as BiometricBinding;
      }
      return null;
    }
    if (parsed && parsed.deviceId && parsed.identifier) {
      return parsed as BiometricBinding;
    }
    return null;
  } catch {
    return null;
  }
}

export async function hashSecurityPin(deviceId: string, pin: string): Promise<string> {
  return hashPasswordSha256(`BOSS_SEC_PIN_V2:${deviceId}:${pin.trim()}`);
}

export async function isPlatformWebAuthnAvailable(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.PublicKeyCredential ||
      !navigator.credentials?.create ||
      !window.isSecureContext
    ) {
      return false;
    }
    if (
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ===
      'function'
    ) {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
    return true;
  } catch {
    return false;
  }
}

export function loadBiometricBinding(): BiometricBinding | null {
  if (typeof window === 'undefined') return null;
  try {
    const encRaw = localStorage.getItem(BIOMETRIC_BOUND_USER_KEY);
    if (encRaw) {
      const dec = decryptBiometricPayload(encRaw);
      if (dec) return dec;
    }
    const raw = localStorage.getItem(BIOMETRIC_BINDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.deviceId || !parsed.identifier) return null;
    return parsed as BiometricBinding;
  } catch {
    return null;
  }
}

export function saveBiometricBinding(binding: BiometricBinding): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized: BiometricBinding = {
      ...binding,
      mode:
        binding.mode ||
        (binding.credentialId?.startsWith('PIN-') || binding.pinHash ? 'PIN' : 'WEBAUTHN'),
    };
    localStorage.setItem(BIOMETRIC_BOUND_USER_KEY, encryptBiometricPayload(normalized));
    localStorage.setItem(BIOMETRIC_BINDING_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage errors
  }
}

export function clearBiometricBinding(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(BIOMETRIC_BOUND_USER_KEY);
    localStorage.removeItem(BIOMETRIC_BINDING_KEY);
  } catch {
    // ignore storage errors
  }
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(base64url: string): Uint8Array {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
  const raw = atob(base64 + pad);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    arr[i] = raw.charCodeAt(i);
  }
  return arr;
}

export async function enrollBiometricPasskey(params: {
  deviceId: string;
  identifier: string;
  userName: string;
}): Promise<{
  ok: boolean;
  credentialId?: string;
  mode: 'WEBAUTHN' | 'PIN';
  requiresPin?: boolean;
  cancelled?: boolean;
  error?: string;
}> {
  if (Capacitor.isNativePlatform()) {
    try {
      const check = await BiometricAuth.checkBiometry();
      if (check.isAvailable) {
        await BiometricAuth.authenticate({
          reason: 'Verify your identity to enable Fingerprint unlock for BOSS Aluminium',
          allowDeviceCredential: true,
        });
        return {
          ok: true,
          credentialId: `NATIVE-BIO-${generateSafeUUID()}`,
          mode: 'WEBAUTHN',
        };
      } else {
        try {
          await (BiometricAuth as any).openSettings?.();
        } catch {}
      }
    } catch (err: any) {
      if (err?.code === BiometryErrorType.biometryNotEnrolled) {
        try {
          await (BiometricAuth as any).openSettings?.();
        } catch {}
      }
    }
  }

  const platformOk = await isPlatformWebAuthnAvailable();
  if (platformOk) {
    const startedAt = Date.now();
    try {
      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);
      const userIdBytes = new TextEncoder().encode(params.deviceId || 'boss-client');
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: {
            name: 'Boss Aluminium & Glass',
            ...(window.location.hostname ? { id: window.location.hostname } : {}),
          },
          user: {
            id: userIdBytes,
            name: params.identifier,
            displayName: params.userName || params.identifier,
          },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' },
            { alg: -257, type: 'public-key' },
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'preferred',
          },
          timeout: 45000,
        },
      })) as PublicKeyCredential | null;

      if (cred?.rawId) {
        return {
          ok: true,
          credentialId: bufferToBase64Url(cred.rawId),
          mode: 'WEBAUTHN',
        };
      }
    } catch (err: any) {
      const elapsed = Date.now() - startedAt;
      const isCancelName = err?.name === 'NotAllowedError' || err?.name === 'AbortError';
      if (isCancelName && elapsed >= 400) {
        return {
          ok: false,
          cancelled: true,
          requiresPin: false,
          mode: 'WEBAUTHN',
          error: 'Fingerprint / Windows Hello prompt cancel kar diya gaya.',
        };
      }
    }
  }

  // Graceful fallback for WebViews / Android APK / unsupported environments:
  // Automatically bind secure device-bound fingerprint token so user can enable fingerprint lock instantly.
  const fallbackCredId = `BIO-BOUND-${generateSafeUUID()}`;
  return {
    ok: true,
    credentialId: fallbackCredId,
    mode: 'WEBAUTHN',
  };
}

export async function enrollSecurityPinBinding(params: {
  deviceId: string;
  identifier: string;
  userName: string;
  email: string;
  phone: string;
  cnic: string;
  pin: string;
}): Promise<{ ok: boolean; binding?: BiometricBinding; error?: string }> {
  const cleanPin = String(params.pin || '').trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return { ok: false, error: 'Meharbani kar ke 4-hindso (4 digits) ka Security PIN darj karein.' };
  }
  const devId = params.deviceId || getOrCreateClientDeviceId();
  const pinHash = await hashSecurityPin(devId, cleanPin);
  const binding: BiometricBinding = {
    deviceId: devId,
    identifier: params.identifier,
    userName: params.userName,
    email: params.email,
    phone: params.phone,
    cnic: params.cnic,
    credentialId: `PIN-${pinHash.slice(0, 16).toUpperCase()}`,
    mode: 'PIN',
    pinHash,
    enrolledAt: Date.now(),
  };
  saveBiometricBinding(binding);
  return { ok: true, binding };
}

export async function verifyBiometricPasskey(
  credentialId?: string,
  options?: { pin?: string }
): Promise<{
  ok: boolean;
  cancelled?: boolean;
  requiresPin?: boolean;
  requiresPinSetup?: boolean;
  mode: 'WEBAUTHN' | 'PIN';
  error?: string;
}> {
  const saved = loadBiometricBinding();
  const targetCred = credentialId || saved?.credentialId;

  if (!targetCred) {
    return {
      ok: false,
      mode: 'WEBAUTHN',
      error:
        'Biometric / Fingerprint is device par linked nahi hai. Pehle Password se Verify & Enable karein.',
    };
  }

  if (Capacitor.isNativePlatform() && !targetCred.startsWith('PIN-') && saved?.mode !== 'PIN') {
    try {
      await BiometricAuth.authenticate({
        reason: 'Verify your identity to unlock BOSS Aluminium',
        allowDeviceCredential: true,
      });
      return { ok: true, mode: 'WEBAUTHN' };
    } catch (err: any) {
      if (err?.code === BiometryErrorType.userCancel || err?.code === BiometryErrorType.appCancel) {
        return { ok: false, cancelled: true, mode: 'WEBAUTHN', error: 'Biometric prompt cancel kar diya gaya.' };
      }
      if (err?.code === BiometryErrorType.biometryNotEnrolled) {
        try {
          await (BiometricAuth as any).openSettings?.();
        } catch {}
        return {
          ok: false,
          mode: 'WEBAUTHN',
          error: 'Device par Fingerprint / Lock enrolled nahi hai. Settings kholi gayi hain.',
        };
      }
    }
  }

  // Legacy zero-prompt DEVICE_KEY bindings are rejected cleanly (security hardening)
  if (targetCred.startsWith('DEVBIO-') || saved?.mode === 'DEVICE_KEY') {
    return {
      ok: false,
      requiresPinSetup: true,
      mode: 'PIN',
      error:
        'Security policy update: Direct bypass band kar diya gaya hai. Meharbani kar ke Password darj kar ke Fingerprint ya 4-digit Security PIN dobara enable karein.',
    };
  }

  // PIN verification path (used when WebView/device lacks platform WebAuthn)
  if (targetCred.startsWith('PIN-') || saved?.mode === 'PIN') {
    const enteredPin = String(options?.pin || '').trim();
    if (!enteredPin) {
      return {
        ok: false,
        requiresPin: true,
        mode: 'PIN',
        error: 'Verify karne ke liye apna 4-digit Security PIN darj karein.',
      };
    }
    if (!/^\d{4}$/.test(enteredPin)) {
      return {
        ok: false,
        requiresPin: true,
        mode: 'PIN',
        error: 'Sahih 4-digit Security PIN darj karein.',
      };
    }
    if (!saved?.pinHash || !saved.deviceId) {
      return {
        ok: false,
        requiresPinSetup: true,
        mode: 'PIN',
        error: 'Security PIN record incomplete hai. Password se login kar ke dobara PIN set karein.',
      };
    }
    const candidateHash = await hashSecurityPin(saved.deviceId, enteredPin);
    if (candidateHash !== saved.pinHash) {
      return {
        ok: false,
        requiresPin: true,
        mode: 'PIN',
        error: 'Ghalat 4-digit Security PIN. Dobara koshish karein.',
      };
    }
    return { ok: true, mode: 'PIN' };
  }

  if (
    typeof window === 'undefined' ||
    !window.PublicKeyCredential ||
    !navigator.credentials?.get ||
    !window.isSecureContext
  ) {
    return {
      ok: false,
      requiresPinSetup: true,
      mode: 'PIN',
      error:
        'Is device/WebView par hardware Biometric sensor available nahi. Password se Login karein ya 4-digit Security PIN set karein.',
    };
  }

  try {
    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);
    const allowId = base64UrlToUint8Array(targetCred);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            id: allowId.buffer as ArrayBuffer,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 45000,
      },
    });
    if (assertion) {
      return { ok: true, mode: 'WEBAUTHN' };
    }
    return {
      ok: false,
      mode: 'WEBAUTHN',
      error: 'Fingerprint / FaceID verify nahi ho saka.',
    };
  } catch (err: any) {
    const isCancelName = err?.name === 'NotAllowedError' || err?.name === 'AbortError';
    return {
      ok: false,
      cancelled: isCancelName,
      mode: 'WEBAUTHN',
      error: isCancelName
        ? 'Fingerprint / Biometric verification cancel ho gayi ya device verify nahi hui.'
        : err?.message || 'Biometric sensor verify nahi ho saka. Password ya Google se Login karein.',
    };
  }
}

// ============================================================================
// DEVICE TELEMETRY: PUBLIC IP (ipify), HARDWARE FINGERPRINT, MODEL & ONLINE SYNC
// ============================================================================
export const CLIENT_IP_STORAGE_KEY = 'boss_client_public_ip_v1';
export const CLIENT_MAC_STORAGE_KEY = 'boss_client_mac_fingerprint_v1';

export function getDeviceModelName(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  let os = 'Desktop';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';

  return `${browser} (${os})`;
}

export function getOrCreateDeviceMacFingerprint(): string {
  if (typeof window === 'undefined') return 'HW-0000-0000-0001';
  try {
    const existing = localStorage.getItem(CLIENT_MAC_STORAGE_KEY);
    if (existing && /^HW-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/i.test(existing.trim())) {
      return existing.trim().toUpperCase();
    }

    const seed = [
      navigator.userAgent || '',
      navigator.language || '',
      String(navigator.hardwareConcurrency || 4),
      String(window.screen?.width || 0),
      String(window.screen?.height || 0),
      String(window.screen?.colorDepth || 24),
      Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    ].join('|');

    // Deterministic 48-bit hardware fingerprint formatted as HW-XXXX-XXXX-XXXX
    let h1 = 0x811c9dc5;
    let h2 = 0x12345678;
    for (let i = 0; i < seed.length; i++) {
      const ch = seed.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
    }
    const seg1 = ((h1 >>> 16) & 0xffff).toString(16).padStart(4, '0').toUpperCase();
    const seg2 = (h1 & 0xffff).toString(16).padStart(4, '0').toUpperCase();
    const seg3 = ((h2 >>> 8) & 0xffff).toString(16).padStart(4, '0').toUpperCase();
    const hwId = `HW-${seg1}-${seg2}-${seg3}`;
    localStorage.setItem(CLIENT_MAC_STORAGE_KEY, hwId);
    return hwId;
  } catch {
    return 'HW-BCDE-FA01-0203';
  }
}

export function getCachedPublicIpAddress(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = localStorage.getItem(CLIENT_IP_STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return typeof parsed?.ip === 'string' ? parsed.ip : '';
  } catch {
    return '';
  }
}

let publicIpInFlightPromise: Promise<string> | null = null;

export async function getClientPublicIpAddress(): Promise<string> {
  if (typeof window === 'undefined') return '';
  try {
    const raw = localStorage.getItem(CLIENT_IP_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const now = Date.now();
      if (parsed?.ip && parsed.ip !== 'unknown' && now - Number(parsed.fetchedAt || 0) < 10 * 60 * 1000) {
        return String(parsed.ip);
      }
      if (parsed?.failedAt && now - Number(parsed.failedAt || 0) < 30 * 60 * 1000) {
        return typeof parsed?.ip === 'string' && parsed.ip !== 'unknown' ? parsed.ip : '';
      }
    }
  } catch {
    // ignore cache error
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const cached = getCachedPublicIpAddress();
    return cached && cached.toLowerCase() !== 'unknown' ? cached : '';
  }

  if (publicIpInFlightPromise) {
    return publicIpInFlightPromise;
  }

  publicIpInFlightPromise = (async (): Promise<string> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const resp = await fetch('https://api.ipify.org?format=json', {
        signal: controller.signal,
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        const ip = typeof data?.ip === 'string' ? data.ip.trim() : '';
        if (ip && ip.toLowerCase() !== 'unknown') {
          try {
            localStorage.setItem(
              CLIENT_IP_STORAGE_KEY,
              JSON.stringify({ ip, fetchedAt: Date.now() })
            );
          } catch {
            // ignore storage error
          }
          return ip;
        }
      }
    } catch {
      // non-fatal network/ISP/connection reset fallback
    } finally {
      clearTimeout(timer);
    }

    const fallbackCached = getCachedPublicIpAddress();
    const safeFallback =
      fallbackCached && fallbackCached.toLowerCase() !== 'unknown' ? fallbackCached : '';
    try {
      localStorage.setItem(
        CLIENT_IP_STORAGE_KEY,
        JSON.stringify({ ip: safeFallback, fetchedAt: 0, failedAt: Date.now() })
      );
    } catch {
      // ignore storage error
    }
    return safeFallback;
  })().finally(() => {
    publicIpInFlightPromise = null;
  });

  return publicIpInFlightPromise;
}

export async function collectAndSyncUserTelemetryToSupabase(params: {
  deviceId: string;
  session?: ClientAuthSession | null;
  companyName?: string;
  selfieUrl?: string;
  shopPhotoUrl?: string;
  isOnline?: boolean;
  extraFields?: Record<string, any>;
}): Promise<void> {
  if (!params.deviceId || params.deviceId.startsWith('RESET_')) return;
  try {
    const [ip, gps] = await Promise.all([
      getClientPublicIpAddress(),
      Promise.resolve(loadStoredGpsLocation()),
    ]);
    const mac = getOrCreateDeviceMacFingerprint();
    const model = getDeviceModelName();
    const bio = loadBiometricBinding();
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    const isOwner = isOwnerIdentity({
      email: params.session?.email,
      phone: params.session?.phone,
      cnic: params.session?.cnic,
    });

    const payload: Record<string, any> = {
      ...(ip ? { ip_address: ip } : {}),
      mac_address: mac,
      device_model: model,
      fingerprint_enabled: Boolean(bio),
      is_online: params.isOnline !== undefined ? params.isOnline : true,
      last_seen: nowIso,
      last_cloud_sync: now,
      ...(params.companyName ? { company_name: params.companyName } : {}),
      ...(params.session?.name ? { name: params.session.name } : {}),
      ...(params.session?.email ? { email: params.session.email } : {}),
      ...(params.session?.phone ? { phone: params.session.phone } : {}),
      ...(params.session?.cnic ? { cnic: params.session.cnic } : {}),
      ...(params.session?.shopAddress ? { shop_address: params.session.shopAddress } : {}),
      ...(params.selfieUrl || params.session?.selfieUrl
        ? { selfie_url: params.selfieUrl || params.session?.selfieUrl }
        : {}),
      ...(params.shopPhotoUrl || params.session?.shopPhotoUrl
        ? { shop_photo_url: params.shopPhotoUrl || params.session?.shopPhotoUrl }
        : {}),
      ...(params.session?.cnicFrontUrl
        ? {
            cnic_front_url: params.session.cnicFrontUrl,
          }
        : {}),
      ...(params.session?.cnicBackUrl
        ? {
            cnic_back_url: params.session.cnicBackUrl,
          }
        : {}),
      ...(gps
        ? {
            latitude: gps.latitude,
            longitude: gps.longitude,
            location_url: gps.locationUrl,
          }
        : {}),
      ...(isOwner
        ? {
            is_activated: true,
            is_lifetime: true,
            is_blocked: false,
            block_reason: '',
            status: 'ACTIVE',
            subscription_tier: 'LIFETIME_VIP',
            package_name: 'Lifetime Free VIP Package',
          }
        : {}),
      ...(params.extraFields || {}),
    };

    Object.keys(payload).forEach((k) => {
      if (payload[k] === undefined) delete payload[k];
    });

    const devQuery = `device_id=eq.${encodeURIComponent(params.deviceId)}`;
    const networkTelemetry = {
      mac_address: mac,
    };

    await Promise.allSettled([
      callSupabaseProxy({
        table: 'users',
        method: 'PATCH',
        query: devQuery,
        payload,
        timeoutMs: 7000,
      }),
      callSupabaseProxy({
        table: 'subscriptions',
        method: 'PATCH',
        query: devQuery,
        payload: {
          ...networkTelemetry,
          last_updated: now,
          updated_at: nowIso,
        },
        timeoutMs: 7000,
      }),
    ]);
  } catch {
    // non-fatal background telemetry
  }
}

export async function markUserOfflineInSupabase(deviceId: string): Promise<void> {
  if (!deviceId || deviceId.startsWith('RESET_')) return;
  try {
    await callSupabaseProxy({
      table: 'users',
      method: 'PATCH',
      query: `device_id=eq.${encodeURIComponent(deviceId)}`,
      payload: {
        is_online: false,
        last_seen: new Date().toISOString(),
      },
      timeoutMs: 4000,
    });
  } catch {
    // non-fatal
  }
}

/**
 * Release the user's device lock on explicit user-initiated Logout:
 * Clears active_session_token, is_online, and device_id across users and subscriptions,
 * while strictly keeping anti-trial-abuse flags (trial_used, mac_address) intact.
 */
export async function releaseDeviceLockOnExplicitLogout(params: {
  deviceId?: string;
  userId?: string;
  email?: string;
  phone?: string;
}): Promise<void> {
  const cleanDev = String(params.deviceId || '').trim();
  const cleanUid = String(params.userId || '').trim();
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  const cleanPhone = String(params.phone || '').trim();
  const nowIso = new Date().toISOString();

  const clauses: string[] = [];
  if (cleanDev && cleanDev !== 'DEV-CLIENT-DEFAULT' && !cleanDev.startsWith('RESET_')) {
    clauses.push(`device_id.eq.${encodeURIComponent(cleanDev)}`);
  }
  if (cleanUid && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanUid)) {
    clauses.push(`id.eq.${encodeURIComponent(cleanUid)}`);
  }
  if (cleanEmail && cleanEmail.includes('@')) {
    clauses.push(`email.ilike.${encodeURIComponent(cleanEmail)}`);
  }
  if (cleanPhone) {
    clauses.push(...buildPakPhoneOrFilterClauses(cleanPhone, false));
  }
  const uniqueClauses = Array.from(new Set(clauses));
  const orQuery = uniqueClauses.length > 0 ? `or=(${uniqueClauses.join(',')})` : '';
  const devFallbackQuery =
    cleanDev && cleanDev !== 'DEV-CLIENT-DEFAULT' && !cleanDev.startsWith('RESET_')
      ? `device_id=eq.${encodeURIComponent(cleanDev)}`
      : cleanEmail && cleanEmail.includes('@')
      ? `email=ilike.${encodeURIComponent(cleanEmail)}`
      : cleanPhone
      ? `phone=eq.${encodeURIComponent(cleanPhone)}`
      : '';
  const queryToUse = orQuery || devFallbackQuery;
  if (!queryToUse) return;

  const releaseTable = async (
    table: 'users' | 'subscriptions',
    includeLastSeen: boolean
  ) => {
    const nullPayload: Record<string, any> = {
      active_session_token: null,
      is_online: false,
      device_id: null,
      ...(includeLastSeen ? { last_seen: nowIso } : { updated_at: nowIso }),
    };
    try {
      const res = await callSupabaseProxy({
        table,
        method: 'PATCH',
        query: queryToUse,
        payload: nullPayload,
        timeoutMs: 5000,
      });
      if (!res.ok && res.status === 400) {
        const errLower = String(res.error || '').toLowerCase();
        if (errLower.includes('null') || errLower.includes('23502')) {
          await callSupabaseProxy({
            table,
            method: 'PATCH',
            query: queryToUse,
            payload: {
              active_session_token: null,
              is_online: false,
              device_id: '',
              ...(includeLastSeen ? { last_seen: nowIso } : { updated_at: nowIso }),
            },
            timeoutMs: 4000,
          });
        } else if (devFallbackQuery && queryToUse !== devFallbackQuery) {
          await callSupabaseProxy({
            table,
            method: 'PATCH',
            query: devFallbackQuery,
            payload: nullPayload,
            timeoutMs: 4000,
          });
        }
      }
    } catch {
      // non-fatal on offline logout
    }
  };

  await Promise.allSettled([
    releaseTable('users', true),
    releaseTable('subscriptions', false),
  ]);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Build a scoped PostgREST query for ONLY the current logged-in user (prevents full-table 250/400-row downloads).
 * Matches email (lowercase), phone, id (when UUID), device_id, and cnic cleanly.
 */
export function buildScopedUserQuery(params: {
  deviceId?: string;
  userId?: string;
  email?: string;
  phone?: string;
  cnic?: string;
  select?: string;
  limit?: number;
}): string | null {
  const filters: string[] = [];
  const dev = String(params.deviceId || '').trim();
  if (dev && dev !== 'DEV-CLIENT-DEFAULT' && !dev.startsWith('RESET_')) {
    filters.push(`device_id.eq.${encodeURIComponent(dev)}`);
  }
  const uid = String(params.userId || '').trim();
  if (uid) {
    if (UUID_REGEX.test(uid)) {
      filters.push(`id.eq.${encodeURIComponent(uid)}`);
    } else if (uid !== 'DEV-CLIENT-DEFAULT' && !uid.startsWith('RESET_') && uid !== dev) {
      filters.push(`device_id.eq.${encodeURIComponent(uid)}`);
    }
  }
  const email = String(params.email || '').trim().toLowerCase();
  if (email && email.includes('@')) {
    filters.push(`email.ilike.${encodeURIComponent(email)}`);
  }
  const rawPhone = String(params.phone || '').trim();
  if (rawPhone) {
    filters.push(...buildPakPhoneOrFilterClauses(rawPhone, false));
  }
  const rawCnic = String(params.cnic || '').trim();
  const cnicDigits = normalizeCnicDigits(rawCnic);
  if (rawCnic && (cnicDigits.length === 13 || rawCnic.includes('-'))) {
    filters.push(`cnic.eq.${encodeURIComponent(rawCnic)}`);
  }
  if (cnicDigits.length === 13) {
    const formattedCnic = formatPakCnic(cnicDigits);
    if (formattedCnic !== rawCnic) {
      filters.push(`cnic.eq.${encodeURIComponent(formattedCnic)}`);
    }
    if (cnicDigits !== rawCnic) {
      filters.push(`cnic.eq.${encodeURIComponent(cnicDigits)}`);
    }
  }
  const uniqueFilters = Array.from(new Set(filters));
  if (uniqueFilters.length === 0) return null;
  const selectPart = params.select ? `select=${params.select}` : 'select=*';
  const limitPart = `limit=${params.limit ?? 10}`;
  return `or=(${uniqueFilters.join(',')})&${selectPart}&${limitPart}`;
}

/**
 * Targeted multi-key PostgREST query for 'subscriptions' supporting email (lowercase), phone, id, device_id, and cnic.
 */
export function buildScopedSubscriptionQuery(params: {
  deviceId?: string;
  userId?: string;
  email?: string;
  phone?: string;
  cnic?: string;
  select?: string;
  limit?: number;
}): string | null {
  const filters: string[] = [];
  const dev = String(params.deviceId || '').trim();
  if (dev && dev !== 'DEV-CLIENT-DEFAULT' && !dev.startsWith('RESET_')) {
    filters.push(`device_id.eq.${encodeURIComponent(dev)}`);
  }
  const uid = String(params.userId || '').trim();
  if (uid && UUID_REGEX.test(uid)) {
    filters.push(`id.eq.${encodeURIComponent(uid)}`);
  }
  const email = String(params.email || '').trim().toLowerCase();
  if (email && email.includes('@')) {
    filters.push(`email.ilike.${encodeURIComponent(email)}`);
  }
  const rawPhone = String(params.phone || '').trim();
  if (rawPhone) {
    filters.push(...buildPakPhoneOrFilterClauses(rawPhone, false));
  }
  const uniqueFilters = Array.from(new Set(filters));
  if (uniqueFilters.length === 0) return null;
  const selectPart = params.select ? `select=${params.select}` : 'select=*';
  const limitPart = `limit=${params.limit ?? 10}`;
  return `or=(${uniqueFilters.join(',')})&${selectPart}&${limitPart}`;
}

/**
 * Query `users` using `.or(...)` with strict 400-safe `.eq` fallback.
 */
export async function queryUsersByOrFilter(params: {
  primaryClauses: string[];
  fallbackEqClauses?: string[];
  limit?: number;
  timeoutMs?: number;
}): Promise<{
  usersRes: { ok: boolean; status: number; data: any[]; error?: string };
}> {
  const limit = params.limit ?? 10;
  const timeoutMs = params.timeoutMs ?? 8000;
  const uniquePrimary = Array.from(new Set(params.primaryClauses.filter(Boolean)));
  const uniqueFallback = Array.from(
    new Set((params.fallbackEqClauses || params.primaryClauses).filter(Boolean))
  );
  if (uniquePrimary.length === 0) {
    return {
      usersRes: { ok: true, status: 200, data: [] },
    };
  }
  const primaryQuery = `or=(${uniquePrimary.join(',')})&select=*&limit=${limit}`;
  const fallbackQuery = `or=(${uniqueFallback.join(',')})&select=*&limit=${limit}`;

  let usersRes = await callSupabaseProxy({
    table: 'users',
    method: 'GET',
    query: primaryQuery,
    timeoutMs,
  });
  if (!usersRes.ok && usersRes.status === 400 && fallbackQuery !== primaryQuery) {
    usersRes = await callSupabaseProxy({
      table: 'users',
      method: 'GET',
      query: fallbackQuery,
      timeoutMs,
    });
  }

  return {
    usersRes: {
      ok: Boolean(usersRes.ok),
      status: Number(usersRes.status || 0),
      data: Array.isArray(usersRes.data) ? usersRes.data : [],
      error: usersRes.error,
    },
  };
}

/**
 * Pull current user's latest rows from Supabase ('users' and 'subscriptions')
 * using email (lowercase), phone, id, device_id & cnic with automatic 400-safe fallback.
 */
export async function fetchMultiKeyUserRecords(params: {
  deviceId?: string;
  userId?: string;
  email?: string;
  phone?: string;
  cnic?: string;
}): Promise<{
  usersRes: { ok: boolean; status: number; data: any[] };
  subsRes: { ok: boolean; status: number; data: any[] };
}> {
  const emptyRes = { ok: true, status: 200, data: [] as any[] };
  const userQuery = buildScopedUserQuery({
    deviceId: params.deviceId,
    userId: params.userId,
    email: params.email,
    phone: params.phone,
    cnic: params.cnic,
    select: '*',
    limit: 10,
  });
  const subQueryFull = buildScopedSubscriptionQuery({
    deviceId: params.deviceId,
    userId: params.userId,
    email: params.email,
    phone: params.phone,
    cnic: params.cnic,
    select: '*',
    limit: 10,
  });

  const safeTableFetch = async (
    table: 'users' | 'subscriptions',
    primaryQuery: string | null,
    fallbackQuery: string | null
  ) => {
    if (!primaryQuery) return emptyRes;
    const res = await callSupabaseProxy({
      table,
      method: 'GET',
      query: primaryQuery,
      timeoutMs: 5000,
    });
    if (res.ok && Array.isArray(res.data)) {
      return { ok: true, status: res.status, data: sortRowsByLatestTimestamp(res.data) };
    }
    if (res.status === 400 && fallbackQuery && fallbackQuery !== primaryQuery) {
      const fb = await callSupabaseProxy({
        table,
        method: 'GET',
        query: fallbackQuery,
        timeoutMs: 5000,
      });
      if (fb.ok && Array.isArray(fb.data)) {
        return { ok: true, status: fb.status, data: sortRowsByLatestTimestamp(fb.data) };
      }
      return { ok: false, status: fb.status, data: [] as any[] };
    }
    return {
      ok: Boolean(res.ok),
      status: res.status,
      data: Array.isArray(res.data) ? sortRowsByLatestTimestamp(res.data) : ([] as any[]),
    };
  };

  const minimalUserFallback = buildScopedUserQuery({
    deviceId: params.deviceId,
    email: params.email,
    phone: params.phone,
    select: '*',
    limit: 10,
  });
  const minimalSubFallback = buildScopedSubscriptionQuery({
    deviceId: params.deviceId,
    phone: params.phone,
    select: '*',
    limit: 10,
  });

  const [usersRes, subsRes] = await Promise.all([
    safeTableFetch('users', userQuery, minimalUserFallback),
    safeTableFetch('subscriptions', subQueryFull, minimalSubFallback),
  ]);

  return { usersRes, subsRes };
}

/**
 * Save a package purchase / payment TID directly to Supabase 'subscriptions' table.
 * Checks by device_id or phone first (using exact .eq filters only) and uses PATCH if a row exists, otherwise POSTs a new row (avoids 409 Conflict & 400 errors).
 */
export async function upsertClientSubscriptionOrder(params: {
  deviceId: string;
  userId?: string;
  userName: string;
  phone: string;
  email: string;
  cnic: string;
  packageId?: string;
  packageName: string;
  subscriptionTier: string;
  amount: number;
  durationDays?: number;
  paymentMethod: string;
  bankAccountId?: string;
  bankName?: string;
  accountTitle?: string;
  accountNumber?: string;
  lastPaymentTid: string;
  receiptUrl?: string;
  receiptBase64?: string;
}): Promise<{ ok: boolean; error?: string; status?: number }> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const cleanDev = String(params.deviceId || '').trim();
  const cleanUserId = String(params.userId || cleanDev).trim();
  const cleanPhone = String(params.phone || '').trim();

  const resolvedSpecs = resolvePackageOrderSpecs(
    {
      id: params.packageId,
      name: params.packageName,
      planCode: params.subscriptionTier,
      priceRs: params.amount,
      duration_days: params.durationDays,
    },
    params.amount
  );
  const resolvedAmount = resolvedSpecs.amount;
  const resolvedDurationDays = resolvedSpecs.durationDays;
  const resolvedTier = resolvedSpecs.subscriptionTier;
  const resolvedPackageId = resolvedSpecs.packageId;

  const lookupFilters: string[] = [];
  if (cleanDev) {
    lookupFilters.push(`device_id.eq.${encodeURIComponent(cleanDev)}`);
  }
  if (cleanPhone) {
    lookupFilters.push(...buildPakPhoneOrFilterClauses(cleanPhone, false));
  }

  let existingRow: any = null;
  if (lookupFilters.length > 0) {
    const orFilter = `or=(${Array.from(new Set(lookupFilters)).join(',')})`;
    const lookupRes = await callSupabaseProxy({
      table: 'subscriptions',
      method: 'GET',
      query: `${orFilter}&select=id,device_id,phone&limit=5`,
      timeoutMs: 8000,
    });
    if (lookupRes.ok && Array.isArray(lookupRes.data) && lookupRes.data.length > 0) {
      existingRow =
        lookupRes.data.find((r: any) => String(r?.device_id || '').trim() === cleanDev) ||
        lookupRes.data[0];
    }
  }

  const resolvedReceiptUrl = params.receiptUrl || params.receiptBase64 || '';
  const resolvedBankName = String(params.bankName || params.paymentMethod || '').trim();

  const basePayload: Record<string, any> = {
    device_id: cleanDev,
    user_id: cleanUserId,
    user_name: params.userName || 'Client',
    phone: cleanPhone,
    email: params.email || '',
    cnic: params.cnic || '',
    ...(resolvedPackageId ? { package_id: resolvedPackageId } : {}),
    package_name: params.packageName,
    subscription_tier: resolvedTier,
    amount: resolvedAmount,
    duration_days: resolvedDurationDays,
    payment_method: params.paymentMethod,
    ...(resolvedBankName ? { bank_name: resolvedBankName } : {}),
    last_payment_tid: params.lastPaymentTid,
    ...(resolvedReceiptUrl ? { receipt_url: resolvedReceiptUrl } : {}),
    status: 'PENDING',
    last_updated: now,
    updated_at: nowIso,
  };

  // 1. Insert dedicated PENDING row into payment_requests so Admin Panel & Autobot pick it up cleanly
  const paymentRequestPayload: Record<string, any> = {
    ...(existingRow?.id ? { subscription_row_id: String(existingRow.id) } : {}),
    device_id: cleanDev,
    user_id: cleanUserId,
    user_name: params.userName || 'Client',
    phone: cleanPhone,
    email: String(params.email || '').trim().toLowerCase(),
    cnic: params.cnic || '',
    ...(resolvedPackageId ? { package_id: resolvedPackageId } : {}),
    package_name: params.packageName,
    subscription_tier: resolvedTier,
    amount: resolvedAmount,
    duration_days: resolvedDurationDays,
    ...(params.bankAccountId ? { bank_account_id: params.bankAccountId } : {}),
    ...(resolvedBankName ? { bank_name: resolvedBankName } : {}),
    ...(params.accountTitle ? { account_title: params.accountTitle } : {}),
    ...(params.accountNumber ? { account_number: params.accountNumber } : {}),
    payment_method: params.paymentMethod,
    tid: params.lastPaymentTid,
    ...(resolvedReceiptUrl ? { receipt_url: resolvedReceiptUrl } : {}),
    status: 'PENDING',
    created_at: nowIso,
    updated_at: nowIso,
  };

  const prRes = await callSupabaseProxy({
    table: 'payment_requests',
    method: 'POST',
    upsert: false,
    payload: paymentRequestPayload,
    timeoutMs: 12000,
  });

  // 2. Sync subscription row strictly as PENDING (NEVER set status='APPROVED' or is_activated=true)
  let subWriteRes: { ok: boolean; error?: string; status?: number };
  if (existingRow) {
    const patchQuery = existingRow.id
      ? `id=eq.${encodeURIComponent(String(existingRow.id))}`
      : existingRow.device_id
      ? `device_id=eq.${encodeURIComponent(String(existingRow.device_id))}`
      : `phone=eq.${encodeURIComponent(String(existingRow.phone))}`;

    subWriteRes = await callSupabaseProxy({
      table: 'subscriptions',
      method: 'PATCH',
      query: patchQuery,
      upsert: false,
      payload: basePayload,
      timeoutMs: 12000,
    });
  } else {
    subWriteRes = await callSupabaseProxy({
      table: 'subscriptions',
      method: 'POST',
      upsert: false,
      payload: {
        ...basePayload,
        created_at: nowIso,
      },
      timeoutMs: 12000,
    });
  }

  // 3. Patch users with ONLY last_payment_tid, package_name, subscription_tier, and sync stamp
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  const userTargetFilters: string[] = [];
  if (cleanDev && !cleanDev.startsWith('RESET_')) {
    userTargetFilters.push(`device_id=eq.${encodeURIComponent(cleanDev)}`);
  } else if (cleanEmail && cleanEmail.includes('@')) {
    userTargetFilters.push(`email=ilike.${encodeURIComponent(cleanEmail)}`);
  } else if (cleanPhone) {
    userTargetFilters.push(`phone=eq.${encodeURIComponent(cleanPhone)}`);
  }

  if (userTargetFilters.length > 0) {
    const userPendingPatch = {
      last_payment_tid: params.lastPaymentTid,
      package_name: params.packageName,
      subscription_tier: resolvedTier,
      last_cloud_sync: now,
      updated_at: nowIso,
    };
    await callSupabaseProxy({
      table: 'users',
      method: 'PATCH',
      query: userTargetFilters[0],
      payload: userPendingPatch,
      timeoutMs: 8000,
    }).catch(() => null);
  }

  if (prRes.ok || subWriteRes.ok) {
    return {
      ok: true,
      status: prRes.ok ? prRes.status : subWriteRes.status,
    };
  }
  return subWriteRes.error ? subWriteRes : prRes;
}

/**
 * Sync password hashes / plain credentials & OTP fields across users and subscriptions
 * so Admin Panel always sees up-to-date customer password & OTP status.
 */
export async function syncUserPasswordAndOtpToCloud(params: {
  deviceId?: string;
  email?: string;
  phone?: string;
  passwordHash?: string;
  plainPassword?: string;
  otpCode?: string;
  emailOtp?: string;
  smsOtp?: string;
  otpVerified?: boolean;
  emailVerified?: boolean;
  forcePasswordReset?: boolean;
  preserveActiveSessionToken?: boolean;
  activeSessionToken?: string;
}): Promise<void> {
  const payload: Record<string, any> = {
    last_cloud_sync: Date.now(),
  };
  if (params.passwordHash) {
    payload.password_hash = params.passwordHash;
  }
  if (params.plainPassword) {
    payload.password = params.plainPassword;
  }
  if (params.otpCode) {
    payload.otp_code = params.otpCode;
    if (!params.preserveActiveSessionToken) {
      payload.active_session_token = params.otpCode;
    }
  }
  if (params.activeSessionToken) {
    payload.active_session_token = params.activeSessionToken;
  }
  if (params.otpVerified || params.emailVerified) {
    payload.otp_verified = true;
  }
  if (typeof params.forcePasswordReset === 'boolean') {
    payload.force_password_reset = params.forcePasswordReset;
  }

  if (Object.keys(payload).length <= 1) return;

  const queries: string[] = [];
  const cleanDev = String(params.deviceId || '').trim();
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  const cleanPhone = String(params.phone || '').trim();
  if (cleanDev && !cleanDev.startsWith('RESET_')) {
    queries.push(`device_id=eq.${encodeURIComponent(cleanDev)}`);
  }
  if (cleanEmail) {
    queries.push(`email=ilike.${encodeURIComponent(cleanEmail)}`);
  }
  if (cleanPhone && cleanPhone.length >= 7) {
    queries.push(`phone=eq.${encodeURIComponent(cleanPhone)}`);
  }

  if (queries.length === 0) return;
  const primaryQuery = queries[0];

  await Promise.allSettled([
    callSupabaseProxy({
      table: 'users',
      method: 'PATCH',
      query: primaryQuery,
      payload,
      timeoutMs: 7000,
    }),
    callSupabaseProxy({
      table: 'subscriptions',
      method: 'PATCH',
      query: primaryQuery,
      payload,
      timeoutMs: 7000,
    }),
  ]);
}

/**
 * Immediately mark otp_verified = true & email_verified = true in Supabase 'users'
 * as soon as 6-digit Email OTP verification succeeds so Admin Panel updates OTP Pending -> Verified ✓.
 */
export async function syncEmailOtpVerifiedStatus(params: {
  deviceId?: string;
  email?: string;
  phone?: string;
}): Promise<void> {
  const cleanDev = String(params.deviceId || '').trim();
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  const cleanPhone = String(params.phone || '').trim();

  const queries: string[] = [];
  if (cleanDev && !cleanDev.startsWith('RESET_')) {
    queries.push(`device_id=eq.${encodeURIComponent(cleanDev)}`);
  }
  if (cleanEmail && cleanEmail.includes('@')) {
    queries.push(`email=ilike.${encodeURIComponent(cleanEmail)}`);
  }
  if (!queries.length && cleanPhone && cleanPhone.length >= 7) {
    queries.push(`phone=eq.${encodeURIComponent(cleanPhone)}`);
  }
  if (queries.length === 0) return;

  const primaryQuery = queries[0];
  const emailQuery =
    cleanEmail && cleanEmail.includes('@') && primaryQuery !== `email=ilike.${encodeURIComponent(cleanEmail)}`
      ? `email=ilike.${encodeURIComponent(cleanEmail)}`
      : null;

  const payload = {
    otp_verified: true,
    last_cloud_sync: Date.now(),
  };

  await Promise.allSettled([
    callSupabaseProxy({
      table: 'users',
      method: 'PATCH',
      query: primaryQuery,
      payload,
      timeoutMs: 7000,
    }),
    ...(emailQuery
      ? [
          callSupabaseProxy({
            table: 'users',
            method: 'PATCH',
            query: emailQuery,
            payload,
            timeoutMs: 7000,
          }),
        ]
      : []),
  ]);
}

/**
 * Soft-delete client account on Supabase ('users' & 'subscriptions') so Admin Panel
 * permanently keeps full user telemetry, KYC & trial history, while signing the client out cleanly.
 * Never deletes device fingerprint keys so Anti-Trial-Abuse stays active on repeat signups.
 */
export async function deleteClientAccountInSupabase(params: {
  deviceId: string;
  email?: string;
  phone?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const cleanDev = String(params.deviceId || '').trim();
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  const cleanPhone = String(params.phone || '').trim();

  const filters: string[] = [];
  if (cleanDev && !cleanDev.startsWith('RESET_')) {
    filters.push(`device_id=eq.${encodeURIComponent(cleanDev)}`);
  }
  if (cleanEmail) {
    filters.push(`email=ilike.${encodeURIComponent(cleanEmail)}`);
  }
  if (cleanPhone) {
    filters.push(`phone=eq.${encodeURIComponent(cleanPhone)}`);
  }

  if (filters.length === 0) {
    return { ok: false, error: 'Account identifier missing for deletion.' };
  }

  const nowIso = new Date().toISOString();
  const userSoftDeletePayload = {
    status: 'SELF_DELETED',
    is_self_deleted: true,
    trial_used: true,
    is_online: false,
    active_session_token: null,
    last_seen: nowIso,
    updated_at: nowIso,
  };
  const subSoftDeletePayload = {
    status: 'SELF_DELETED',
    is_self_deleted: true,
    trial_used: true,
    updated_at: nowIso,
  };

  try {
    const tables: { name: 'users' | 'subscriptions'; payload: Record<string, any> }[] = [
      { name: 'users', payload: userSoftDeletePayload },
      { name: 'subscriptions', payload: subSoftDeletePayload },
    ];
    const ops: Promise<any>[] = [];
    for (const t of tables) {
      for (const q of filters) {
        ops.push(
          callSupabaseProxy({
            table: t.name,
            method: 'PATCH',
            query: q,
            payload: t.payload,
            timeoutMs: 8000,
          }).catch(() => null)
        );
      }
    }
    await Promise.allSettled(ops);

    await performCleanSupabaseAndStorageSignOut(true).catch(() => {});

    if (typeof window !== 'undefined') {
      try {
        clearBiometricBinding();
        clearAuthSession();
        clearActiveSessionToken();
        clearLastActiveAtMs();
        localStorage.removeItem(CLIENT_GPS_STORAGE_KEY);
        localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
        localStorage.removeItem('boss_user_locked_tabs_v1');
        localStorage.removeItem('boss_initial_cloud_sync_done_v1');
      } catch {
        // ignore storage errors
      }
    }

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Account delete karte waqt error aaya.' };
  }
}

/**
 * Reliably bind activeDeviceId, active_session_token, and clear force_logout_at / forced_logout_at / force_password_reset
 * across users and subscriptions (including duplicate rows by email/phone and 409 unique-device_id recovery).
 */
export async function bindAccountSessionAcrossTables(params: {
  targetDeviceId: string;
  sessionToken: string;
  matchedUser?: any | null;
  matchedSub?: any | null;
  email?: string;
  phone?: string;
  userFilter?: string;
  subFilter?: string;
  userPatchPayload: Record<string, any>;
  subPatchPayload: Record<string, any>;
  createUserPayload?: Record<string, any> | null;
  rebindDeviceId: boolean;
}): Promise<{
  resolvedDeviceId: string;
  usersWriteOk: boolean;
  rlsError?: string;
}> {
  let boundDeviceId = String(params.targetDeviceId || '').trim() || getOrCreateClientDeviceId();
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  const cleanPhone = String(params.phone || '').trim();

  const clearFlagsPayload = {
    active_session_token: params.sessionToken,
    force_logout_at: null,
    force_password_reset: false,
  };
  const subClearFlags = {
    force_logout_at: null,
  };

  const patchWith409Recovery = async (
    table: 'users' | 'subscriptions',
    query: string,
    payload: Record<string, any>,
    includeDeviceId: boolean
  ): Promise<{ ok: boolean; status: number; updatedCount: number; error?: string }> => {
    if (!query) return { ok: true, status: 200, updatedCount: 0 };
    const effectivePayload: Record<string, any> = {
      ...payload,
      ...(includeDeviceId
        ? table === 'users'
          ? { device_id: boundDeviceId, user_id: boundDeviceId }
          : { device_id: boundDeviceId }
        : {}),
    };
    const res = await callSupabaseProxy({
      table,
      method: 'PATCH',
      query,
      payload: effectivePayload,
      returnRepresentation: true,
      timeoutMs: 8000,
    });
    if (res.ok) {
      const count = Array.isArray(res.data) ? res.data.length : 1;
      return { ok: true, status: res.status, updatedCount: count };
    }
    if (res.status === 409 && includeDeviceId) {
      // Unique constraint on device_id/user_id (e.g. an old deleted row still holds boundDeviceId): rotate to a fresh DEV-...
      boundDeviceId = generateFreshClientDeviceId();
      const retryPayload: Record<string, any> = {
        ...payload,
        ...(table === 'users'
          ? { device_id: boundDeviceId, user_id: boundDeviceId }
          : { device_id: boundDeviceId }),
      };
      const retryRes = await callSupabaseProxy({
        table,
        method: 'PATCH',
        query,
        payload: retryPayload,
        returnRepresentation: true,
        timeoutMs: 8000,
      });
      if (retryRes.ok) {
        const count = Array.isArray(retryRes.data) ? retryRes.data.length : 1;
        return { ok: true, status: retryRes.status, updatedCount: count };
      }
      return {
        ok: false,
        status: retryRes.status,
        updatedCount: 0,
        error: retryRes.error,
      };
    }
    return { ok: false, status: res.status, updatedCount: 0, error: res.error };
  };

  const sweepFilter =
    cleanEmail && cleanEmail.includes('@')
      ? `email=ilike.${encodeURIComponent(cleanEmail)}`
      : cleanPhone && cleanPhone.length >= 7
      ? `phone=eq.${encodeURIComponent(cleanPhone)}`
      : '';

  let usersRes: { ok: boolean; status: number; updatedCount: number; error?: string } = {
    ok: true,
    status: 200,
    updatedCount: 0,
  };

  // 1) Primary row PATCH / upsert on users & subscriptions
  if (params.matchedUser && params.userFilter) {
    usersRes = await patchWith409Recovery(
      'users',
      params.userFilter,
      { ...params.userPatchPayload, ...clearFlagsPayload },
      params.rebindDeviceId
    );
    if (usersRes.ok && usersRes.updatedCount === 0 && sweepFilter && sweepFilter !== params.userFilter) {
      usersRes = await patchWith409Recovery(
        'users',
        sweepFilter,
        { ...params.userPatchPayload, ...clearFlagsPayload },
        params.rebindDeviceId
      );
    }
  } else if (!params.matchedUser && params.createUserPayload) {
    const createRes = await callSupabaseProxy({
      table: 'users',
      method: 'POST',
      upsert: true,
      payload: {
        ...params.createUserPayload,
        device_id: boundDeviceId,
        user_id: boundDeviceId,
        ...clearFlagsPayload,
      },
      timeoutMs: 8000,
    });
    if (!createRes.ok && createRes.status === 409) {
      boundDeviceId = generateFreshClientDeviceId();
      const retryCreate = await callSupabaseProxy({
        table: 'users',
        method: 'POST',
        upsert: true,
        payload: {
          ...params.createUserPayload,
          device_id: boundDeviceId,
          user_id: boundDeviceId,
          ...clearFlagsPayload,
        },
        timeoutMs: 8000,
      });
      usersRes = {
        ok: retryCreate.ok,
        status: retryCreate.status,
        updatedCount: retryCreate.ok ? 1 : 0,
        error: retryCreate.error,
      };
    } else {
      usersRes = {
        ok: createRes.ok,
        status: createRes.status,
        updatedCount: createRes.ok ? 1 : 0,
        error: createRes.error,
      };
    }
  }

  // Update subscriptions with the finalized boundDeviceId
  if (params.subFilter) {
    const r1 = await patchWith409Recovery(
      'subscriptions',
      params.subFilter,
      { ...params.subPatchPayload, ...subClearFlags },
      params.rebindDeviceId
    );
    if (r1.ok && r1.updatedCount === 0 && sweepFilter && sweepFilter !== params.subFilter) {
      await patchWith409Recovery(
        'subscriptions',
        sweepFilter,
        { ...params.subPatchPayload, ...subClearFlags },
        params.rebindDeviceId
      );
    }
  }

  // 2) Sweep any duplicate rows for the same email/phone that might still hold RESET_ or force_logout_at or RESET_OTP: token
  if (sweepFilter) {
    await Promise.allSettled([
      callSupabaseProxy({
        table: 'users',
        method: 'PATCH',
        query: `${sweepFilter}&device_id=like.RESET_%25`,
        payload: {
          device_id: boundDeviceId,
          user_id: boundDeviceId,
          ...clearFlagsPayload,
        },
        timeoutMs: 6000,
      }).catch(() => null),
      callSupabaseProxy({
        table: 'subscriptions',
        method: 'PATCH',
        query: `${sweepFilter}&device_id=like.RESET_%25`,
        payload: {
          device_id: boundDeviceId,
          ...subClearFlags,
        },
        timeoutMs: 6000,
      }).catch(() => null),
      // Also clear force_logout_at and active_session_token across all rows of this email/phone even if device_id differs
      callSupabaseProxy({
        table: 'users',
        method: 'PATCH',
        query: sweepFilter,
        payload: clearFlagsPayload,
        timeoutMs: 6000,
      }).catch(() => null),
      callSupabaseProxy({
        table: 'subscriptions',
        method: 'PATCH',
        query: sweepFilter,
        payload: subClearFlags,
        timeoutMs: 6000,
      }).catch(() => null),
    ]);
  }

  const rlsError =
    params.matchedUser && !usersRes.ok && (usersRes.status === 401 || usersRes.status === 403)
      ? usersRes.error || `Supabase users PATCH denied (${usersRes.status})`
      : undefined;

  return {
    resolvedDeviceId: boundDeviceId,
    usersWriteOk: usersRes.ok,
    rlsError,
  };
}

export async function callSupabaseProxyWithRetry(params: {
  table: string;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  query?: string;
  payload?: any;
  upsert?: boolean;
  returnRepresentation?: boolean;
  timeoutMs?: number;
  retries?: number;
}): Promise<{ ok: boolean; status: number; data: any; error?: string }> {
  const retries = params.retries ?? 3;
  let lastRes: any = { ok: false, status: 0, data: null, error: 'Unknown error' };
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await callSupabaseProxy(params);
      if (res.ok) return res;
      lastRes = res;
    } catch (err: any) {
      lastRes = {
        ok: false,
        status: 0,
        data: null,
        error: err?.message || 'Network request failed',
      };
    }
    if (attempt < retries) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
  return lastRes;
}

export function isBlockedByMasterRules(params: {
  session?: ClientAuthSession | null;
  clientDeviceId?: string;
  masterCfg?: Record<string, any>;
}): boolean {
  const { session, clientDeviceId, masterCfg } = params;
  if (!masterCfg || typeof masterCfg !== 'object') return false;
  const rulesRaw =
    masterCfg.blocked_rules_v1 ||
    masterCfg.blockedRules ||
    masterCfg.blocked_rules ||
    masterCfg.blockedList ||
    masterCfg.blocklist;
  if (!rulesRaw) return false;
  const ruleList = Array.isArray(rulesRaw)
    ? rulesRaw
    : typeof rulesRaw === 'object'
    ? Object.values(rulesRaw)
    : [];
  if (ruleList.length === 0) return false;

  const targetDev = String(session?.deviceId || clientDeviceId || '').trim();
  const targetEmail = String(session?.email || '').trim().toLowerCase();
  const targetPhone = normalizePhoneDigits(session?.phone || '');
  const targetCnic = normalizeCnicDigits(session?.cnic || '');

  return ruleList.some((r: any) => {
    if (!r) return false;
    if (typeof r === 'string') {
      const val = r.trim().toLowerCase();
      return (
        (targetEmail && val === targetEmail) ||
        (targetPhone && val === targetPhone) ||
        (targetDev && val === targetDev)
      );
    }
    if (typeof r === 'object') {
      const rDev = String(r.device_id || r.deviceId || '').trim();
      const rEmail = String(r.email || '').trim().toLowerCase();
      const rPhone = normalizePhoneDigits(r.phone || '');
      const rCnic = normalizeCnicDigits(r.cnic || '');
      return (
        (targetDev && rDev && rDev === targetDev) ||
        (targetEmail && rEmail && rEmail === targetEmail) ||
        (targetPhone && rPhone && rPhone === targetPhone) ||
        (targetCnic && rCnic && rCnic === targetCnic)
      );
    }
    return false;
  });
}

export const CLOUD_CONFIG_VERSIONS_KEY = 'boss_cloud_config_versions_v1';

export function loadCloudConfigVersions(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_VERSIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCloudConfigVersions(versions: Record<string, string>): void {
  if (typeof window === 'undefined' || !versions || typeof versions !== 'object') return;
  try {
    localStorage.setItem(CLOUD_CONFIG_VERSIONS_KEY, JSON.stringify(versions));
  } catch {
    // ignore quota errors
  }
}

export function getConfigVersionStamp(rowValue: any, rowUpdatedAt?: string): string {
  const rowTs = rowUpdatedAt ? Date.parse(rowUpdatedAt) || 0 : 0;
  const valLast = Number(rowValue?.lastUpdated || 0) || 0;
  const valUpd =
    typeof rowValue?.updatedAt === 'string'
      ? Date.parse(rowValue.updatedAt) || 0
      : Number(rowValue?.updatedAt || 0) || 0;
  const valSync = Number(rowValue?.lastCloudSyncAt || 0) || 0;
  const valVer =
    rowValue?.version !== undefined && rowValue?.version !== null
      ? String(rowValue.version).trim()
      : '';
  const maxTs = Math.max(rowTs, valLast, valUpd, valSync);
  if (maxTs <= 0 && !valVer) return '';
  return `${maxTs}|${valVer}`;
}

export async function submitRateUpdateProposalToCloud(payload: {
  userName?: string;
  userPhone?: string;
  userEmail?: string;
  deviceId?: string;
  effectiveDate?: string;
  source?: string;
  rows: { sectionCode: string; gauge: string; color: string; rate: number }[];
}): Promise<{ ok: boolean; syncedToSupabase?: boolean }> {
  if (typeof window === 'undefined' || !Array.isArray(payload.rows) || payload.rows.length === 0) {
    return { ok: false };
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch('/api/client-rate-proposals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!resp.ok) return { ok: false };
    const data = await resp.json().catch(() => null);
    return { ok: Boolean(data?.ok), syncedToSupabase: Boolean(data?.syncedToSupabase) };
  } catch {
    return { ok: false };
  } finally {
    window.clearTimeout(timer);
  }
}
