import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Copy,
  CreditCard,
  Crown,
  Eye,
  EyeOff,
  FileText,
  Fingerprint,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageSquarePlus,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Upload,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import {
  AppOfferBanner,
  BankAccountConfig,
  ClientAppLayoutControlConfig,
  ClientSupportRequest,
  SubscriptionPackageConfig,
} from '../types/bossModels';
import bossLionLogoImg from '../assets/images/boss_lion_logo_1791741005749.jpg';
import {
  BiometricBinding,
  clearBiometricBinding,
  ClientAuthSession,
  computeRemainingSubscriptionDays,
  deleteClientAccountInSupabase,
  enrollBiometricPasskey,
  enrollSecurityPinBinding,
  hashPasswordSha256,
  hasUserPasswordSet,
  isOwnerIdentity,
  isValidImageSrc,
  loadActiveSessionToken,
  loadBiometricBinding,
  loadCachedMasterEngineConfig,
  resolvePackageOrderSpecs,
  sanitizeImageUrl,
  saveAuthSession,
  saveBiometricBinding,
  sendSupabaseEmailOtp,
  syncEmailOtpVerifiedStatus,
  syncUserPasswordAndOtpToCloud,
  upsertClientSubscriptionOrder,
  verifySupabaseEmailOtp,
} from '../utils/adminApiConfig';
import {
  callSupabaseProxy,
  compressFileToJpegDataUrl,
  getEffectiveServerNowMs,
  uploadImageToUserUploadsBucket,
} from '../utils/supabaseClientConfig';

export type ProfileHubTab = 'PACKAGE' | 'SHOP' | 'IDENTITY' | 'SECURITY' | 'SUPPORT';

interface ClientProfileHubModalProps {
  initialTab: ProfileHubTab;
  onClose: () => void;
  authSession: ClientAuthSession | null;
  onUpdateAuthSession?: (session: ClientAuthSession) => void;
  clientDeviceId: string;
  cloudAccessInfo?: {
    status: 'ACTIVE' | 'TRIAL' | 'BLOCKED' | 'FREE';
    tier: string;
    role?: string;
    expiresAt: number | null;
    serverNowMs?: number;
    reason: string;
    lastSyncedAt: number | null;
  };
  isSyncingCloud?: boolean;
  onSyncFromSupabase?: (options?: {
    forceRates?: boolean;
    silent?: boolean;
    isManual?: boolean;
  }) => Promise<boolean>;
  // Package & Payments
  packages: SubscriptionPackageConfig[];
  bankAccounts: BankAccountConfig[];
  activeOffer?: AppOfferBanner | null;
  preselectedPackage?: SubscriptionPackageConfig | null;
  // Shop Branding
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
    ntn?: string;
  }) => void;
  layoutConfig: ClientAppLayoutControlConfig;
  onUpdateLayoutConfig: (cfg: ClientAppLayoutControlConfig) => void;
  mainLogoUrl: string;
  letterheadBgUrl: string;
  isCustomLetterhead?: boolean;
  onUpdateLetterheadBgUrl: (url: string) => void;
  onRestoreDefaultBrandingAssets?: () => void;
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
  // Support & Messages
  supportRequests: ClientSupportRequest[];
  isSubmittingSupportRequest: boolean;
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
  unreadAdminSupportCount?: number;
  onMarkSupportMessagesRead?: () => void;
  // Logout / Account Deletion
  onLogout?: () => void;
  onAccountDeletedLogout: () => void;
}

function generateSixDigitOtp(): string {
  try {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  } catch {
    return String(Math.floor(100000 + Math.random() * 900000));
  }
}

function extractSupportScreenshotUrl(msg: string): { cleanText: string; screenshotUrl: string | null } {
  const match = msg.match(/\[Screenshot:\s*(https?:\/\/[^\]\s]+)\]/i);
  if (!match) return { cleanText: msg, screenshotUrl: null };
  return {
    cleanText: msg.replace(match[0], '').trim(),
    screenshotUrl: match[1],
  };
}

export const ClientProfileHubModal: React.FC<ClientProfileHubModalProps> = ({
  initialTab,
  onClose,
  authSession,
  onUpdateAuthSession,
  clientDeviceId,
  cloudAccessInfo,
  isSyncingCloud = false,
  onSyncFromSupabase,
  packages,
  bankAccounts,
  activeOffer,
  preselectedPackage = null,
  companyName,
  companyTagline,
  companyAddress,
  companyPhone,
  companyNtn,
  onUpdateCompanyInfo,
  layoutConfig,
  onUpdateLayoutConfig,
  mainLogoUrl,
  letterheadBgUrl,
  isCustomLetterhead = false,
  onUpdateLetterheadBgUrl,
  onRestoreDefaultBrandingAssets,
  onSyncUserProfileToCloud,
  supportRequests,
  isSubmittingSupportRequest,
  onSubmitSupportRequest,
  onRefreshSupportRequests,
  onDeleteSupportRequest,
  onClearAllSupportRequests,
  unreadAdminSupportCount = 0,
  onMarkSupportMessagesRead,
  onLogout,
  onAccountDeletedLogout,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileHubTab>(initialTab);
  const [hubToast, setHubToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setHubToast(msg);
    setTimeout(() => setHubToast(null), 3600);
  };

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // -------------------------------------------------------------------------
  // TAB 1: PACKAGE & PAYMENT ORDER STATE
  // -------------------------------------------------------------------------
  const visiblePackages = React.useMemo(
    () =>
      (packages || []).filter(
        (p: any) =>
          p &&
          p.hidden !== true &&
          p.isHidden !== true &&
          p.isActive !== false &&
          p.is_active !== false &&
          p.enabled !== false &&
          p.visible !== false
      ),
    [packages]
  );

  const [selectedPkg, setSelectedPkg] = useState<SubscriptionPackageConfig | null>(
    preselectedPackage || visiblePackages[0] || null
  );
  const [bankName, setBankName] = useState<string>(
    bankAccounts.find((b) => b.isActive !== false)?.bankName || 'Easypaisa Wallet'
  );
  const [amountInput, setAmountInput] = useState<string>(() =>
    String(
      (preselectedPackage || visiblePackages[0])?.priceRs ??
        (preselectedPackage || visiblePackages[0])?.price ??
        3000
    )
  );
  const [tidInput, setTidInput] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptBase64, setReceiptBase64] = useState('');
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [clientNameInput, setClientNameInput] = useState(authSession?.name || companyName || '');
  const [clientPhoneInput, setClientPhoneInput] = useState(authSession?.phone || companyPhone || '');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [activeOrder, setActiveOrder] = useState<any>(null);
  const [isCheckingOrder, setIsCheckingOrder] = useState(false);
  const [copiedBankId, setCopiedBankId] = useState<string | null>(null);

  useEffect(() => {
    if (visiblePackages.length === 0) return;
    if (preselectedPackage) {
      const liveMatch =
        visiblePackages.find(
          (p) =>
            (preselectedPackage.id && p.id === preselectedPackage.id) ||
            (preselectedPackage.planCode && p.planCode === preselectedPackage.planCode)
        ) || preselectedPackage;
      setSelectedPkg(liveMatch);
      setAmountInput(String(liveMatch.priceRs ?? liveMatch.price ?? 3000));
      return;
    }
    if (!selectedPkg) {
      setSelectedPkg(visiblePackages[0]);
      setAmountInput(String(visiblePackages[0].priceRs ?? visiblePackages[0].price ?? 3000));
      return;
    }
    const updatedMatch = visiblePackages.find(
      (p) =>
        (selectedPkg.id && p.id === selectedPkg.id) ||
        (selectedPkg.planCode && p.planCode === selectedPkg.planCode)
    );
    if (!updatedMatch) {
      setSelectedPkg(visiblePackages[0]);
      setAmountInput(String(visiblePackages[0].priceRs ?? visiblePackages[0].price ?? 3000));
      return;
    }
    const prevPrice = selectedPkg.priceRs ?? selectedPkg.price ?? 0;
    const nextPrice = updatedMatch.priceRs ?? updatedMatch.price ?? 0;
    if (
      nextPrice !== prevPrice ||
      (updatedMatch.originalPriceRs ?? 0) !== (selectedPkg.originalPriceRs ?? 0) ||
      (updatedMatch.discountPct ?? 0) !== (selectedPkg.discountPct ?? 0) ||
      updatedMatch.name !== selectedPkg.name
    ) {
      setSelectedPkg(updatedMatch);
      setAmountInput(String(nextPrice));
    }
  }, [preselectedPackage, visiblePackages, selectedPkg]);

  const checkOrderStatus = async () => {
    if (!clientDeviceId) return;
    setIsCheckingOrder(true);
    try {
      const sbRes = await callSupabaseProxy({
        table: 'subscriptions',
        method: 'GET',
        query: `device_id=eq.${encodeURIComponent(clientDeviceId)}&select=*&limit=1`,
        timeoutMs: 7000,
      });
      const subRow = Array.isArray(sbRes.data) ? sbRes.data[0] : null;
      if (subRow && (subRow.last_payment_tid || subRow.status)) {
        const st = String(subRow.status || 'PENDING').toUpperCase();
        const isApproved =
          Boolean(subRow.is_activated) ||
          st === 'ACTIVE' ||
          st === 'APPROVED' ||
          st === 'APPROVED_AUTO' ||
          st === 'APPROVED_MANUAL';
        if (subRow.last_payment_tid || isApproved) {
          setActiveOrder({
            tid: subRow.last_payment_tid || 'CLOUD-SUB',
            status: isApproved ? 'APPROVED_MANUAL' : st,
            packageName: subRow.package_name || 'Subscription Plan',
            amount: subRow.amount,
            bankName: subRow.payment_method,
            receiptUrl: subRow.receipt_url,
          });
        }
        if (isApproved) {
          onSyncFromSupabase?.({ forceRates: false, silent: true });
        }
      }
    } catch {
      // ignore offline error
    } finally {
      setIsCheckingOrder(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'PACKAGE') {
      checkOrderStatus();
      onSyncFromSupabase?.({ forceRates: false, silent: true });
    }
  }, [activeTab]);

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingReceipt(true);
    try {
      const uploaded = await uploadImageToUserUploadsBucket({
        fileOrDataUrl: file,
        folder: 'receipts',
        deviceId: clientDeviceId,
        tag: 'payment_receipt',
      });
      setReceiptUrl(uploaded.url);
      setReceiptBase64(uploaded.base64DataUrl);
      showToast('✅ Payment receipt compressed & attached!');
    } catch {
      showToast('Receipt image load nahi ho saki. Dobara try karein.');
    } finally {
      setIsUploadingReceipt(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTid = tidInput.trim().toUpperCase();
    if (!cleanTid) {
      showToast('Transaction ID (TID) darj karein.');
      return;
    }
    const pkg = selectedPkg || visiblePackages[0] || packages[0];
    if (!pkg) return;
    const pkgSpecs = resolvePackageOrderSpecs(pkg, amountInput);
    const bankObj = bankAccounts.find((b) => b.bankName === bankName) || bankAccounts[0];
    setIsSubmittingOrder(true);
    try {
      const res = await upsertClientSubscriptionOrder({
        deviceId: clientDeviceId,
        userId: authSession?.userId || clientDeviceId,
        userName: clientNameInput.trim() || authSession?.name || 'Client',
        phone: clientPhoneInput.trim() || authSession?.phone || '',
        email: authSession?.email || '',
        cnic: authSession?.cnic || '',
        packageId: pkgSpecs.packageId,
        packageName: pkgSpecs.packageName,
        subscriptionTier: pkgSpecs.subscriptionTier,
        amount: pkgSpecs.amount,
        durationDays: pkgSpecs.durationDays,
        paymentMethod: bankName,
        bankAccountId: bankObj?.id,
        bankName: bankObj?.bankName || bankName,
        accountTitle: bankObj?.accountTitle,
        accountNumber: bankObj?.accountNumber,
        lastPaymentTid: cleanTid,
        receiptUrl,
        receiptBase64,
      });
      if (!res.ok) {
        showToast(res.error || 'Payment details cloud par save nahi ho sakin.');
        return;
      }
      setActiveOrder({
        tid: cleanTid,
        status: 'PENDING',
        packageName: pkgSpecs.packageName,
        amount: pkgSpecs.amount,
        bankName,
        receiptUrl,
      });
      showToast('✅ Payment TID aur Receipt Admin Panel ko send ho chuki hai!');
    } catch (err: any) {
      showToast(err?.message || 'Payment submit karte waqt error aaya.');
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  // -------------------------------------------------------------------------
  // TAB 2 & TAB 3: SHOP BRANDING + IDENTITY VERIFICATION PHOTOS
  // -------------------------------------------------------------------------
  const [cloudUserRecord, setCloudUserRecord] = useState<{
    cnicFrontUrl?: string;
    cnicBackUrl?: string;
    selfieUrl?: string;
    shopPhotoUrl?: string;
  }>({
    cnicFrontUrl: authSession?.cnicFrontUrl || '',
    cnicBackUrl: authSession?.cnicBackUrl || '',
    selfieUrl: authSession?.selfieUrl || '',
    shopPhotoUrl: authSession?.shopPhotoUrl || '',
  });
  const [isLoadingIdentity, setIsLoadingIdentity] = useState(false);
  const [isSavingShop, setIsSavingShop] = useState(false);
  const [isUploadingShopImg, setIsUploadingShopImg] = useState<
    'LOGO' | 'LETTERHEAD' | 'SHOP_PHOTO' | 'SELFIE' | 'CNIC_FRONT' | 'CNIC_BACK' | null
  >(null);

  useEffect(() => {
    if (activeTab !== 'IDENTITY' && activeTab !== 'SHOP') return;
    if (!clientDeviceId && !authSession?.email) return;
    let mounted = true;
    setIsLoadingIdentity(true);
    const q =
      clientDeviceId && !clientDeviceId.startsWith('RESET_')
        ? `device_id=eq.${encodeURIComponent(clientDeviceId)}&select=*&limit=1`
        : `email=ilike.${encodeURIComponent(authSession?.email || '')}&select=*&limit=1`;
    callSupabaseProxy({
      table: 'users',
      method: 'GET',
      query: q,
      timeoutMs: 7000,
    })
      .then((res) => {
        if (!mounted) return;
        const row = Array.isArray(res.data) ? res.data[0] : null;
        if (row) {
          setCloudUserRecord({
            cnicFrontUrl: String(
              row.cnic_front_url || authSession?.cnicFrontUrl || ''
            ).trim(),
            cnicBackUrl: String(
              row.cnic_back_url || authSession?.cnicBackUrl || ''
            ).trim(),
            selfieUrl: String(row.selfie_url || authSession?.selfieUrl || '').trim(),
            shopPhotoUrl: String(row.shop_photo_url || authSession?.shopPhotoUrl || '').trim(),
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setIsLoadingIdentity(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeTab, clientDeviceId, authSession?.email]);

  const handleSaveShopToCloud = async () => {
    setIsSavingShop(true);
    try {
      await Promise.resolve(
        onSyncUserProfileToCloud?.({
          companyName,
          companyAddress,
          companyPhone,
          companyNtn,
          tagline: companyTagline,
          shopPhotoUrl: cloudUserRecord.shopPhotoUrl || authSession?.shopPhotoUrl,
        })
      );
      showToast('✅ Shop Details aur Branding Admin Cloud par sync ho gayi hain!');
    } catch {
      showToast('Shop details local save ho gayi hain; cloud sync dobara try karein.');
    } finally {
      setIsSavingShop(false);
    }
  };

  // -------------------------------------------------------------------------
  // TAB 4: SECURITY (BIOMETRIC, PASSWORD RESET, ACCOUNT DELETE)
  // -------------------------------------------------------------------------
  const [biometricBinding, setBiometricBinding] = useState<BiometricBinding | null>(() =>
    loadBiometricBinding()
  );
  const [isUpdatingBio, setIsUpdatingBio] = useState(false);

  const [pwMode, setPwMode] = useState<'CURRENT_PW' | 'EMAIL_OTP'>('CURRENT_PW');
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [pwOtpInput, setPwOtpInput] = useState('');
  const [pwOtpSent, setPwOtpSent] = useState(false);
  const [pwOtpCooldown, setPwOtpCooldown] = useState(0);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPwPlain, setShowPwPlain] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [pwNotice, setPwNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [cloudHasPassword, setCloudHasPassword] = useState(false);
  const [cloudPasswordChecked, setCloudPasswordChecked] = useState(false);

  const localHasPassword = hasUserPasswordSet(authSession);
  const hasExistingPassword = cloudPasswordChecked
    ? cloudHasPassword || localHasPassword
    : localHasPassword;

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmWord, setDeleteConfirmWord] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  useEffect(() => {
    if (activeTab !== 'SECURITY') return;
    let mounted = true;
    const email = String(authSession?.email || '').trim().toLowerCase();
    const filter =
      clientDeviceId && !clientDeviceId.startsWith('RESET_')
        ? `device_id=eq.${encodeURIComponent(clientDeviceId)}`
        : email
        ? `email=ilike.${encodeURIComponent(email)}`
        : '';
    if (!filter) {
      setCloudPasswordChecked(true);
      return;
    }

    const fetchRowPw = async () => {
      let res = await callSupabaseProxy({
        table: 'users',
        method: 'GET',
        query: `${filter}&select=password_hash,password&limit=1`,
        timeoutMs: 6000,
      });
      if (!res.ok && res.status === 400) {
        res = await callSupabaseProxy({
          table: 'users',
          method: 'GET',
          query: `${filter}&select=password_hash&limit=1`,
          timeoutMs: 6000,
        });
      }
      return Array.isArray(res.data) ? res.data[0] : null;
    };

    fetchRowPw()
      .then((uRow) => {
        if (!mounted) return;
        const found = hasUserPasswordSet(uRow);
        setCloudHasPassword(found);
        setCloudPasswordChecked(true);
        if (found && authSession && !localHasPassword) {
          const pwHash = String(uRow?.password_hash || '').trim();
          const pwPlain = String(uRow?.password || '').trim();
          const syncedSess: ClientAuthSession = {
            ...authSession,
            hasPassword: true,
            ...(pwHash ? { password_hash: pwHash } : {}),
            ...(pwPlain ? { password: pwPlain } : {}),
          };
          saveAuthSession(syncedSess);
          onUpdateAuthSession?.(syncedSess);
        }
      })
      .catch(() => {
        if (mounted) setCloudPasswordChecked(true);
      });

    return () => {
      mounted = false;
    };
  }, [activeTab, clientDeviceId, authSession?.email]);

  useEffect(() => {
    if (pwOtpCooldown <= 0) return;
    const t = setInterval(() => {
      setPwOtpCooldown((p) => (p > 0 ? p - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [pwOtpCooldown]);

  const [showPinSetupBox, setShowPinSetupBox] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [pinNotice, setPinNotice] = useState<string | null>(null);

  const handleEnableBiometric = async () => {
    if (!authSession) return;
    setIsUpdatingBio(true);
    setPinNotice(null);
    try {
      const res = await enrollBiometricPasskey({
        deviceId: clientDeviceId,
        identifier: authSession.email || authSession.phone || authSession.name,
        userName: authSession.name,
      });
      if (!res.ok || !res.credentialId) {
        if (res.requiresPin) {
          setShowPinSetupBox(true);
          setPinNotice(
            res.error ||
              'Is device/WebView mein hardware Fingerprint available nahi. Neeche apna 4-digit Security PIN set karein.'
          );
        } else {
          showToast(res.error || 'Biometric verification cancel ho gaya.');
        }
        return;
      }
      setShowPinSetupBox(false);
      const nextBinding: BiometricBinding = {
        deviceId: clientDeviceId,
        identifier: authSession.email || authSession.phone || authSession.name,
        userName: authSession.name,
        email: authSession.email || '',
        phone: authSession.phone || '',
        cnic: authSession.cnic || '',
        credentialId: res.credentialId,
        mode: 'WEBAUTHN',
        enrolledAt: Date.now(),
      };
      saveBiometricBinding(nextBinding);
      setBiometricBinding(nextBinding);
      const devFilter = `device_id=eq.${encodeURIComponent(clientDeviceId)}`;
      await callSupabaseProxy({
        table: 'users',
        method: 'PATCH',
        query: devFilter,
        payload: { fingerprint_enabled: true },
        timeoutMs: 6000,
      }).catch(() => null);
      showToast('✅ Hardware Biometric Fingerprint Login enable ho gaya!');
    } finally {
      setIsUpdatingBio(false);
    }
  };

  const handleSaveSecurityPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authSession) return;
    setPinNotice(null);
    const cleanPin = pinInput.trim();
    const cleanConfirm = pinConfirmInput.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setPinNotice('Sirf 4-hindso (4 digits) ka Security PIN darj karein (e.g. 2580).');
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setPinNotice('Dono 4-digit Security PIN match nahi ho rahe.');
      return;
    }
    setIsUpdatingBio(true);
    try {
      const res = await enrollSecurityPinBinding({
        deviceId: clientDeviceId,
        identifier: authSession.email || authSession.phone || authSession.name,
        userName: authSession.name,
        email: authSession.email || '',
        phone: authSession.phone || '',
        cnic: authSession.cnic || '',
        pin: cleanPin,
      });
      if (!res.ok || !res.binding) {
        setPinNotice(res.error || 'Security PIN save nahi ho saka.');
        return;
      }
      setBiometricBinding(res.binding);
      setShowPinSetupBox(false);
      setPinInput('');
      setPinConfirmInput('');
      const devFilter = `device_id=eq.${encodeURIComponent(clientDeviceId)}`;
      await callSupabaseProxy({
        table: 'users',
        method: 'PATCH',
        query: devFilter,
        payload: { fingerprint_enabled: true },
        timeoutMs: 6000,
      }).catch(() => null);
      showToast('✅ 4-Digit Security PIN Lock enable ho gaya!');
    } finally {
      setIsUpdatingBio(false);
    }
  };

  const handleDisableBiometric = async () => {
    setIsUpdatingBio(true);
    try {
      clearBiometricBinding();
      setBiometricBinding(null);
      const devFilter = `device_id=eq.${encodeURIComponent(clientDeviceId)}`;
      await callSupabaseProxy({
        table: 'users',
        method: 'PATCH',
        query: devFilter,
        payload: { fingerprint_enabled: false },
        timeoutMs: 6000,
      }).catch(() => null);
      showToast('Biometric Fingerprint Lock disable kar diya gaya hai.');
    } finally {
      setIsUpdatingBio(false);
    }
  };

  const handleSendPasswordResetOtp = async () => {
    const email = String(authSession?.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setPwNotice({ type: 'err', text: 'Aapke account ke saath valid Email registered nahi hai.' });
      return;
    }
    setIsSavingPassword(true);
    setPwNotice(null);
    try {
      const fallbackOtp = generateSixDigitOtp();
      const nowMs = Date.now();
      const expIso = new Date(nowMs + 10 * 60 * 1000).toISOString();

      const [sbOtp, otpRowRes] = await Promise.all([
        sendSupabaseEmailOtp(email, {
          name: authSession?.name || 'Client',
          phone: authSession?.phone || '',
          device_id: clientDeviceId,
        }),
        callSupabaseProxy({
          table: 'otp_codes',
          method: 'POST',
          upsert: false,
          payload: {
            email,
            phone: authSession?.phone || '',
            device_id: clientDeviceId,
            otp_code: fallbackOtp,
            purpose: 'PASSWORD_RESET',
            status: 'PENDING',
            expires_at: expIso,
            created_at: new Date(nowMs).toISOString(),
          },
          timeoutMs: 6000,
        }).catch(() => ({ ok: false })),
        syncUserPasswordAndOtpToCloud({
          deviceId: clientDeviceId,
          email,
          phone: authSession?.phone,
          otpCode: fallbackOtp,
          preserveActiveSessionToken: true,
        }),
      ]);

      if (!sbOtp.ok && !otpRowRes.ok) {
        setPwNotice({
          type: 'err',
          text: sbOtp.error || 'Email OTP bhejne mein waqfa hai, 60s baad try karein.',
        });
        return;
      }
      setPwOtpSent(true);
      setPwOtpCooldown(60);
      setPwNotice({
        type: 'ok',
        text: `6-digit OTP code aapke email (${email}) par bhej diya gaya hai.`,
      });
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwNotice(null);
    if (newPasswordInput.trim().length < 6) {
      setPwNotice({ type: 'err', text: 'Kam az kam 6 characters ka naya Password darj karein.' });
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPwNotice({ type: 'err', text: 'New Password aur Confirm Password match nahi kar rahe.' });
      return;
    }

    const email = String(authSession?.email || '').trim().toLowerCase();
    const isCreatingFirstPassword = !hasExistingPassword;
    setIsSavingPassword(true);
    try {
      if (!isCreatingFirstPassword) {
        if (pwMode === 'CURRENT_PW') {
          if (!currentPasswordInput.trim()) {
            setPwNotice({ type: 'err', text: 'Pehle apna mojooda (Current) Password darj karein.' });
            return;
          }
          const checkQuery =
            clientDeviceId && !clientDeviceId.startsWith('RESET_')
              ? `device_id=eq.${encodeURIComponent(clientDeviceId)}&select=password_hash&limit=1`
              : `email=ilike.${encodeURIComponent(email)}&select=password_hash&limit=1`;
          const uRes = await callSupabaseProxy({
            table: 'users',
            method: 'GET',
            query: checkQuery,
            timeoutMs: 7000,
          });
          const uRow = Array.isArray(uRes.data) ? uRes.data[0] : null;
          const storedHash = String(uRow?.password_hash || '').trim();
          if (storedHash) {
            const enteredHash = await hashPasswordSha256(currentPasswordInput);
            if (enteredHash !== storedHash) {
              setPwNotice({ type: 'err', text: 'Mojooda Password ghalat hai. Ya Email OTP mode istemal karein.' });
              return;
            }
          }
        } else {
          const cleanOtp = pwOtpInput.replace(/\s+/g, '');
          if (cleanOtp.length < 6) {
            setPwNotice({ type: 'err', text: '6-digit Email OTP code darj karein.' });
            return;
          }
          const verified = await verifySupabaseEmailOtp(email, cleanOtp);
          let otpMatched = verified.ok;
          if (!otpMatched && /^\d{6}$/.test(cleanOtp)) {
            const [uCheck, otpRowsRes] = await Promise.all([
              callSupabaseProxy({
                table: 'users',
                method: 'GET',
                query: `device_id=eq.${encodeURIComponent(clientDeviceId)}&select=otp_code,active_session_token&limit=1`,
                timeoutMs: 6000,
              }),
              callSupabaseProxy({
                table: 'otp_codes',
                method: 'GET',
                query: `email=ilike.${encodeURIComponent(email)}&order=created_at.desc&limit=3`,
                timeoutMs: 6000,
              }),
            ]);
            const extractOtpDigits = (val: any) => {
              const s = String(val || '').trim();
              if (s.startsWith('RESET_OTP:')) return s.split(':')[1] || '';
              return s;
            };
            const uRow = Array.isArray(uCheck.data) ? uCheck.data[0] : null;
            if (
              [uRow?.otp_code, uRow?.active_session_token].some(
                (v) => extractOtpDigits(v) === cleanOtp
              )
            ) {
              otpMatched = true;
            }
            if (!otpMatched && Array.isArray(otpRowsRes.data)) {
              otpMatched = otpRowsRes.data.some(
                (r: any) =>
                  String(r?.otp_code || '').trim() === cleanOtp &&
                  String(r?.status || '').toUpperCase() !== 'USED'
              );
            }
          }
          if (!otpMatched) {
            setPwNotice({ type: 'err', text: 'Email OTP code ghalat ya expire ho chuka hai.' });
            return;
          }
          await syncEmailOtpVerifiedStatus({
            deviceId: clientDeviceId,
            email,
            phone: authSession?.phone,
          }).catch(() => {});
        }
      }

      const currentSessionToken =
        authSession?.activeSessionToken || loadActiveSessionToken() || '';
      const newHash = await hashPasswordSha256(newPasswordInput);
      await syncUserPasswordAndOtpToCloud({
        deviceId: clientDeviceId,
        email,
        phone: authSession?.phone,
        passwordHash: newHash,
        plainPassword: newPasswordInput,
        preserveActiveSessionToken: true,
        ...(currentSessionToken ? { activeSessionToken: currentSessionToken } : {}),
        ...(!isCreatingFirstPassword && pwMode === 'EMAIL_OTP'
          ? { otpVerified: true, emailVerified: true }
          : {}),
      });

      if (authSession) {
        const updatedSess: ClientAuthSession = {
          ...authSession,
          hasPassword: true,
          password: newPasswordInput,
          password_hash: newHash,
        };
        saveAuthSession(updatedSess);
        onUpdateAuthSession?.(updatedSess);
      }
      setCloudHasPassword(true);
      setCloudPasswordChecked(true);
      setCurrentPasswordInput('');
      setPwOtpInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setPwNotice({
        type: 'ok',
        text: isCreatingFirstPassword
          ? '✅ Naya Password create aur Cloud par save ho gaya! Ab aap Password se bhi login kar sakte hain.'
          : '✅ Naya Password kamyabi se update aur Cloud par sync ho gaya!',
      });
    } catch (err: any) {
      setPwNotice({ type: 'err', text: err?.message || 'Password update karne mein error aaya.' });
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmWord.trim().toUpperCase() !== 'DELETE') return;
    setIsDeletingAccount(true);
    try {
      const res = await deleteClientAccountInSupabase({
        deviceId: clientDeviceId,
        email: authSession?.email,
        phone: authSession?.phone,
      });
      if (!res.ok) {
        showToast(res.error || 'Account delete nahi ho saka. Dobara try karein.');
        return;
      }
      onAccountDeletedLogout();
    } finally {
      setIsDeletingAccount(false);
    }
  };

  // -------------------------------------------------------------------------
  // TAB 5: SUPPORT & MESSAGES STATE
  // -------------------------------------------------------------------------
  const [reqType, setReqType] = useState('Rate List / Section Request');
  const [reqName, setReqName] = useState(authSession?.name || companyName || '');
  const [reqPhone, setReqPhone] = useState(authSession?.phone || companyPhone || '');
  const [reqEmail, setReqEmail] = useState(authSession?.email || '');
  const [reqMessage, setReqMessage] = useState('');
  const [supportScreenshotUrl, setSupportScreenshotUrl] = useState('');
  const [isUploadingSupportSs, setIsUploadingSupportSs] = useState(false);
  const [supportStatusMsg, setSupportStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isRefreshingSupport, setIsRefreshingSupport] = useState(false);

  useEffect(() => {
    if (activeTab === 'SUPPORT') {
      onMarkSupportMessagesRead?.();
    }
  }, [activeTab]);

  const handleSupportScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingSupportSs(true);
    try {
      const uploaded = await uploadImageToUserUploadsBucket({
        fileOrDataUrl: file,
        folder: 'receipts',
        deviceId: clientDeviceId,
        tag: 'support_ss',
      });
      setSupportScreenshotUrl(uploaded.url);
      showToast('✅ Screenshot compressed & attached!');
    } catch {
      showToast('Screenshot attach nahi ho saka.');
    } finally {
      setIsUploadingSupportSs(false);
    }
  };

  const handleSendSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqMessage.trim() || !onSubmitSupportRequest) return;
    setSupportStatusMsg(null);
    const fullMessage =
      supportScreenshotUrl && /^https?:\/\//i.test(supportScreenshotUrl)
        ? `${reqMessage.trim()}\n[Screenshot: ${supportScreenshotUrl}]`
        : reqMessage.trim();
    const res = await onSubmitSupportRequest({
      userName: reqName.trim() || companyName || 'Client',
      userPhone: reqPhone.trim() || companyPhone || '',
      userEmail: reqEmail.trim(),
      requestType: reqType,
      message: fullMessage,
    });
    const isOk = typeof res === 'boolean' ? res : Boolean(res?.ok);
    if (isOk) {
      setReqMessage('');
      setSupportScreenshotUrl('');
      setSupportStatusMsg({
        type: 'ok',
        text: '✅ Message Support Team ko send aur Supabase par save ho gaya hai!',
      });
    } else {
      setSupportStatusMsg({
        type: 'err',
        text:
          (typeof res === 'object' && res?.error) ||
          'Request sending error: Message send nahi ho saka.',
      });
    }
  };

  // Subscription status calculations
  const isOwnerAccount = Boolean(
    authSession &&
      isOwnerIdentity({
        email: authSession.email,
        phone: authSession.phone,
        cnic: authSession.cnic,
        masterCfg: loadCachedMasterEngineConfig(),
      })
  );
  const effectiveNow =
    (cloudAccessInfo?.serverNowMs && cloudAccessInfo.serverNowMs > 0
      ? cloudAccessInfo.serverNowMs
      : getEffectiveServerNowMs()) || Date.now();
  const daysRemaining =
    computeRemainingSubscriptionDays({
      expiresAt: cloudAccessInfo?.expiresAt,
      nowMs: effectiveNow,
    }) ?? 0;
  const planStatusLabel = isOwnerAccount
    ? 'LIFETIME VIP (OWNER)'
    : cloudAccessInfo?.status === 'FREE'
    ? 'FREE VIP ACTIVE'
    : cloudAccessInfo?.status === 'BLOCKED'
    ? 'BLOCKED'
    : daysRemaining <= 0
    ? cloudAccessInfo?.status === 'ACTIVE'
      ? 'PRO EXPIRED (0 DAYS)'
      : 'TRIAL EXPIRED (0 DAYS)'
    : cloudAccessInfo?.status === 'ACTIVE'
    ? 'PRO ACTIVE'
    : 'FREE TRIAL ACTIVE';

  const [brokenImgFlags, setBrokenImgFlags] = useState<Record<string, boolean>>({});
  const markImgBroken = (key: string) =>
    setBrokenImgFlags((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

  const activeShopLogo = !brokenImgFlags.logo
    ? sanitizeImageUrl(
        layoutConfig.shopLogoUrl && layoutConfig.shopLogoUrl.trim().length > 0
          ? layoutConfig.shopLogoUrl
          : mainLogoUrl,
        bossLionLogoImg
      )
    : bossLionLogoImg;

  const safeLetterheadPreviewSrc = !brokenImgFlags.letterhead
    ? sanitizeImageUrl(letterheadBgUrl)
    : '';
  const safeShopPhotoSrc = !brokenImgFlags.shopPhoto
    ? sanitizeImageUrl(cloudUserRecord.shopPhotoUrl)
    : '';
  const safeCnicFrontSrc = !brokenImgFlags.cnicFront
    ? sanitizeImageUrl(cloudUserRecord.cnicFrontUrl)
    : '';
  const safeCnicBackSrc = !brokenImgFlags.cnicBack
    ? sanitizeImageUrl(cloudUserRecord.cnicBackUrl)
    : '';
  const safeSelfieSrc = !brokenImgFlags.selfie
    ? sanitizeImageUrl(cloudUserRecord.selfieUrl)
    : '';
  const safeReceiptPreviewSrc = !brokenImgFlags.receipt
    ? sanitizeImageUrl(receiptUrl)
    : '';
  const safeSupportSsSrc = !brokenImgFlags.supportSs
    ? sanitizeImageUrl(supportScreenshotUrl)
    : '';

  useEffect(() => {
    setBrokenImgFlags((prev) => ({
      ...prev,
      logo: false,
      letterhead: false,
      shopPhoto: false,
      cnicFront: false,
      cnicBack: false,
      selfie: false,
      receipt: false,
      supportSs: false,
    }));
  }, [
    layoutConfig.shopLogoUrl,
    mainLogoUrl,
    letterheadBgUrl,
    cloudUserRecord.shopPhotoUrl,
    cloudUserRecord.cnicFrontUrl,
    cloudUserRecord.cnicBackUrl,
    cloudUserRecord.selfieUrl,
    receiptUrl,
    supportScreenshotUrl,
  ]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto no-print">
      <div className="w-full max-w-4xl rounded-2xl bg-slate-900 border-2 border-[#F5B738] shadow-[0_25px_70px_-15px_rgba(0,0,0,0.95)] overflow-hidden my-2 flex flex-col max-h-[92vh]">
        {/* Modal Header (Strictly NO Device ID / IP / MAC / UUID shown) */}
        <div className="px-4 py-3 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 border-b border-[#F5B738]/40 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full aspect-square bg-[#0C0F14] border-2 border-[#F5B738] p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={activeShopLogo}
                onError={() => markImgBroken('logo')}
                alt="Shop Logo"
                className="w-full h-full object-cover rounded-full aspect-square"
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-[#F5B738] leading-snug break-words">
                Client Profile &amp; Account Settings
              </h2>
              <p className="text-[10.5px] text-slate-300 leading-snug break-words">
                {authSession?.name || companyName || 'Valued Client'} · {planStatusLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onSyncFromSupabase && (
              <button
                type="button"
                disabled={isSyncingCloud}
                onClick={() => onSyncFromSupabase({ forceRates: true, silent: false, isManual: true })}
                className="boss-flat-btn px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/50 text-sky-300 hover:bg-sky-500 hover:text-black text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Sync Cloud</span>
              </button>
            )}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="boss-flat-btn px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/50 text-rose-300 hover:bg-rose-600 hover:text-white text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                title="Logout"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="boss-flat-btn w-8 h-8 rounded-lg bg-slate-800/80 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              aria-label="Close settings hub"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 5 Consolidated Tabs Bar */}
        <div className="flex items-center gap-1.5 px-3 py-2 bg-[#090C12] border-b border-slate-800 overflow-x-auto no-scrollbar shrink-0">
          {(
            [
              { id: 'PACKAGE', label: 'Package & Plan', icon: Award },
              { id: 'SHOP', label: 'Shop Details', icon: Store },
              { id: 'IDENTITY', label: 'ID & Account', icon: UserCheck },
              { id: 'SECURITY', label: 'Biometric & Password', icon: ShieldCheck },
              { id: 'SUPPORT', label: 'Support & Replies', icon: MessageSquarePlus },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const isSel = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`boss-flat-btn shrink-0 px-3 py-1.5 rounded-lg border text-[11px] font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
                  isSel
                    ? 'bg-[#F5B738] border-[#F5B738] text-black'
                    : 'bg-[#14181F] border-slate-800 text-slate-300 hover:border-[#F5B738]/60 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
                {t.id === 'SUPPORT' && unreadAdminSupportCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[9px] font-black">
                    {unreadAdminSupportCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Toast Feedback */}
        {hubToast && (
          <div className="mx-3 mt-2.5 px-3 py-2 rounded-xl bg-emerald-950/90 border border-emerald-500 text-emerald-200 text-xs font-bold flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{hubToast}</span>
          </div>
        )}

        {/* Modal Scrollable Content */}
        <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {/* =============================================================== */}
          {/* TAB 1: PACKAGE & SUBSCRIPTION                                   */}
          {/* =============================================================== */}
          {activeTab === 'PACKAGE' && (
            <div className="space-y-4">
              {/* Current Package Summary Card */}
              <div className="p-3.5 rounded-xl bg-gradient-to-r from-[#141A24] to-[#0E131D] border border-[#F5B738]/60 flex items-center justify-between gap-3 flex-wrap">
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase text-amber-300 tracking-wider">
                    Current Subscription Status
                  </div>
                  <div className="text-sm sm:text-base font-black text-white flex items-center gap-2 flex-wrap">
                    <span>
                      {isOwnerAccount
                        ? 'Lifetime Free VIP Package'
                        : activeOrder?.packageName || cloudAccessInfo?.tier || 'Free Trial Plan'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        isOwnerAccount || cloudAccessInfo?.status === 'FREE'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/60'
                          : cloudAccessInfo?.status === 'ACTIVE'
                          ? 'bg-amber-500/20 text-[#F5B738] border border-[#F5B738]/60'
                          : 'bg-sky-500/20 text-sky-300 border border-sky-500/60'
                      }`}
                    >
                      {planStatusLabel}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {isOwnerAccount
                      ? 'Unlimited Lifetime Access Active'
                      : cloudAccessInfo?.expiresAt
                      ? `${daysRemaining} din baqi hain · Expiry: ${new Date(
                          cloudAccessInfo.expiresAt
                        ).toLocaleDateString('en-GB')}`
                      : 'Cloud trial status active'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={checkOrderStatus}
                  disabled={isCheckingOrder}
                  className="boss-flat-btn px-3 py-1.5 rounded-lg bg-[#1C222B] border border-slate-700 text-amber-300 hover:border-[#F5B738] font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingOrder ? 'animate-spin' : ''}`} />
                  <span>{isCheckingOrder ? 'Checking...' : 'Check Order Status'}</span>
                </button>
              </div>

              {/* Active Offer Banner */}
              {activeOffer &&
                activeOffer.isActive !== false &&
                activeOffer.isVisible !== false &&
                activeOffer.showBanner !== false && (
                  <div className="p-3 rounded-xl bg-gradient-to-r from-amber-500/20 via-rose-500/20 to-amber-500/20 border border-amber-500/60 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-600 text-white font-black uppercase">
                        {activeOffer.badgeText || 'OFFER'}
                      </span>
                      <span className="text-xs font-black text-white">{activeOffer.title}</span>
                      {activeOffer.discountPct && activeOffer.discountPct > 0 && (
                        <span className="text-[10.5px] font-black text-amber-300 bg-amber-950/70 px-2 py-0.5 rounded border border-amber-500/40">
                          {activeOffer.discountPct}% OFF
                        </span>
                      )}
                    </div>
                    {activeOffer.message && (
                      <p className="text-[11px] text-slate-200">{activeOffer.message}</p>
                    )}
                  </div>
                )}

              {/* Packages Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {visiblePackages.map((pkg, idx) => {
                  const PKG_THEMES = [
                    {
                      gradient: 'from-amber-500 to-yellow-600',
                      cardTint: 'bg-gradient-to-br from-amber-500/15 via-slate-800/95 to-slate-900',
                      borderDefault: 'border-amber-500/45 hover:border-amber-400/80',
                      borderSelected: 'border-amber-400 ring-2 ring-amber-400/60',
                      Icon: Crown,
                    },
                    {
                      gradient: 'from-emerald-500 to-teal-600',
                      cardTint: 'bg-gradient-to-br from-emerald-500/15 via-slate-800/95 to-slate-900',
                      borderDefault: 'border-emerald-500/45 hover:border-emerald-400/80',
                      borderSelected: 'border-emerald-400 ring-2 ring-emerald-400/60',
                      Icon: ShieldCheck,
                    },
                    {
                      gradient: 'from-blue-600 to-indigo-700',
                      cardTint: 'bg-gradient-to-br from-blue-600/15 via-slate-800/95 to-slate-900',
                      borderDefault: 'border-blue-500/45 hover:border-blue-400/80',
                      borderSelected: 'border-blue-400 ring-2 ring-blue-400/60',
                      Icon: Zap,
                    },
                    {
                      gradient: 'from-purple-600 to-pink-600',
                      cardTint: 'bg-gradient-to-br from-purple-600/15 via-slate-800/95 to-slate-900',
                      borderDefault: 'border-purple-500/45 hover:border-purple-400/80',
                      borderSelected: 'border-purple-400 ring-2 ring-purple-400/60',
                      Icon: Sparkles,
                    },
                  ];
                  const theme = PKG_THEMES[idx % PKG_THEMES.length];
                  const PkgIcon = theme.Icon;
                  const curPrice = pkg.priceRs ?? pkg.price ?? 0;
                  const origPrice = pkg.originalPriceRs ?? curPrice;
                  const discPct =
                    pkg.discountPct && pkg.discountPct > 0
                      ? pkg.discountPct
                      : origPrice > curPrice
                      ? Math.round(((origPrice - curPrice) / origPrice) * 100)
                      : 0;
                  const hasDiscount = discPct > 0 || origPrice > curPrice;
                  const isChosen = selectedPkg?.id === pkg.id;
                  return (
                    <div
                      key={pkg.id || idx}
                      className={`p-3.5 rounded-2xl bg-slate-800/95 ${theme.cardTint} border-2 shadow-lg flex flex-col justify-between space-y-3 transition-all ${
                        isChosen ? theme.borderSelected : theme.borderDefault
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <div
                              className={`w-10 h-10 rounded-full bg-gradient-to-br ${theme.gradient} text-white flex items-center justify-center shrink-0 shadow-md ring-2 ring-white/25`}
                            >
                              <PkgIcon className="w-5 h-5 text-white" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-black text-white text-xs sm:text-sm leading-tight break-words">
                                {pkg.name}
                              </div>
                              <span className="text-[10px] text-slate-300 font-mono uppercase">
                                {pkg.planCode}
                              </span>
                            </div>
                          </div>
                          {(pkg.badge || pkg.badgeText) && (
                            <span
                              className={`text-[10px] px-2.5 py-0.5 rounded-full bg-gradient-to-r ${theme.gradient} text-white font-black shrink-0 shadow`}
                            >
                              {pkg.badge || pkg.badgeText}
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span
                            className={`text-xl font-black ${
                              hasDiscount ? 'text-emerald-400' : 'text-[#F5B738]'
                            }`}
                          >
                            Rs. {curPrice.toLocaleString()}
                          </span>
                          {hasDiscount && (
                            <>
                              <span className="text-xs line-through text-slate-400">
                                Rs. {origPrice.toLocaleString()}
                              </span>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full bg-gradient-to-r ${theme.gradient} text-white font-black shadow`}
                              >
                                {discPct}% OFF
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-300 font-medium">
                          Duration: {pkg.durationLabel || `${pkg.durationMonths} Month(s)`}
                        </div>
                        <ul className="space-y-1 pt-2 border-t border-slate-700/80 text-[11px] text-slate-200">
                          {(pkg.features || []).map((f, fi) => (
                            <li key={fi} className="flex items-start gap-1.5">
                              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{f}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPkg(pkg);
                          setAmountInput(String(curPrice));
                          const el = document.getElementById('hub-tid-box');
                          el?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className={`boss-flat-btn w-full py-2.5 rounded-xl font-black text-xs cursor-pointer shadow ${
                          isChosen
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white'
                            : `bg-gradient-to-r ${theme.gradient} text-white hover:brightness-110`
                        }`}
                      >
                        {isChosen ? '✓ Plan Selected' : `Select Plan (Rs. ${curPrice.toLocaleString()})`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Official Bank Accounts */}
              {bankAccounts.filter((a) => a.isActive !== false).length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#141A24] border border-slate-800 space-y-2.5">
                  <div className="text-xs font-bold text-[#F5B738] uppercase">
                    Official Bank &amp; Wallet Accounts
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {bankAccounts
                      .filter((a) => a.isActive !== false)
                      .map((acc, i) => (
                        <div
                          key={acc.id || i}
                          className="p-2.5 rounded-xl bg-[#0C1017] border border-slate-700/80 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-amber-400 truncate">{acc.bankName}</span>
                            <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                              {acc.accountType || 'BANK'}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-300 truncate">
                            Title: <strong className="text-white">{acc.accountTitle}</strong>
                          </div>
                          <div className="flex items-center justify-between gap-1 bg-[#141A24] px-2 py-1 rounded border border-slate-800 font-mono">
                            <span className="text-emerald-400 font-bold text-[10.5px] truncate">
                              {acc.accountNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(acc.accountNumber);
                                setCopiedBankId(acc.id || String(i));
                                showToast(`Copied ${acc.bankName} Number!`);
                                setTimeout(() => setCopiedBankId(null), 2000);
                              }}
                              className="px-2 py-0.5 rounded bg-amber-500 text-black text-[10px] font-black shrink-0 cursor-pointer"
                            >
                              {copiedBankId === (acc.id || String(i)) ? 'Copied' : <Copy className="w-3 h-3" />}
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Active Order Alert */}
              {activeOrder && (
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 flex-wrap ${
                    activeOrder.status === 'APPROVED_MANUAL' || activeOrder.status === 'APPROVED_AUTO'
                      ? 'bg-emerald-950/40 border-emerald-500 text-emerald-200'
                      : 'bg-amber-950/30 border-amber-500/60 text-amber-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    {activeOrder.status === 'PENDING' ? (
                      <Clock className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span>
                      Order TID <strong className="font-mono text-[#F5B738]">{activeOrder.tid}</strong> ·{' '}
                      {activeOrder.status}
                    </span>
                  </div>
                </div>
              )}

              {/* TID + Receipt Submission Form */}
              <form
                id="hub-tid-box"
                onSubmit={handleSubmitOrder}
                className="p-3.5 rounded-xl bg-[#101726] border border-[#F5B738]/60 space-y-3"
              >
                <div className="font-black text-[#F5B738] flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4" />
                  <span>Submit Payment TID &amp; Raseed Screenshot</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <select
                    value={selectedPkg?.id || (visiblePackages[0]?.id ?? '')}
                    onChange={(e) => {
                      const ch = visiblePackages.find((p) => p.id === e.target.value);
                      if (ch) {
                        setSelectedPkg(ch);
                        setAmountInput(String(ch.priceRs ?? ch.price ?? 3000));
                      }
                    }}
                    className="px-3 py-2 rounded-lg bg-[#0C1017] border border-slate-700 text-white text-xs outline-none"
                  >
                    {visiblePackages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — Rs. {(p.priceRs ?? p.price ?? 0).toLocaleString()}
                      </option>
                    ))}
                  </select>

                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-[#0C1017] border border-slate-700 text-white text-xs outline-none"
                  >
                    {bankAccounts
                      .filter((b) => b.isActive !== false)
                      .map((b) => (
                        <option key={b.id} value={b.bankName}>
                          {b.bankName} ({b.accountNumber})
                        </option>
                      ))}
                  </select>

                  <div
                    className="relative flex items-center rounded-lg bg-[#0C1017] border border-slate-700/80 opacity-95 cursor-not-allowed"
                    title="Locked package price — select a package above to change"
                  >
                    <input
                      type="text"
                      readOnly
                      tabIndex={-1}
                      aria-readonly="true"
                      value={`Rs. ${Number(
                        selectedPkg?.priceRs ?? selectedPkg?.price ?? amountInput ?? 0
                      ).toLocaleString()}`}
                      placeholder="Amount (Rs.)"
                      className="w-full px-3 py-2 pr-8 rounded-lg bg-transparent text-emerald-300 font-mono font-bold text-xs outline-none cursor-not-allowed select-none pointer-events-none"
                      required
                    />
                    <Lock className="w-3.5 h-3.5 text-emerald-400/80 absolute right-2.5 pointer-events-none shrink-0" />
                  </div>

                  <input
                    type="text"
                    value={tidInput}
                    onChange={(e) => setTidInput(e.target.value)}
                    placeholder="Enter TID (e.g. 42819038)"
                    className="px-3 py-2 rounded-lg bg-[#0C1017] border-2 border-[#F5B738]/70 text-[#F5B738] font-mono font-bold text-xs outline-none uppercase"
                    required
                  />
                </div>

                <label className="cursor-pointer rounded-xl bg-[#0C1017] border border-dashed border-slate-700 hover:border-[#F5B738] p-2.5 flex items-center justify-between gap-2">
                  <input type="file" accept="image/*" onChange={handleReceiptUpload} className="hidden" />
                  {receiptUrl ? (
                    <div className="flex items-center gap-2.5 min-w-0">
                      {safeReceiptPreviewSrc ? (
                        <img
                          src={safeReceiptPreviewSrc}
                          onError={() => markImgBroken('receipt')}
                          alt="Receipt"
                          className="w-10 h-10 object-cover rounded-lg border border-emerald-500/60 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg border border-emerald-500/60 bg-emerald-950/50 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        </div>
                      )}
                      <span className="text-[11px] font-bold text-emerald-400 truncate">
                        ✓ Receipt Screenshot Ready (Tap to change)
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-slate-300">
                      {isUploadingReceipt ? (
                        <RefreshCw className="w-4 h-4 text-[#F5B738] animate-spin shrink-0" />
                      ) : (
                        <Camera className="w-4 h-4 text-[#F5B738] shrink-0" />
                      )}
                      <span className="text-[11px] font-semibold">
                        {isUploadingReceipt
                          ? 'Compressing & Uploading Receipt...'
                          : 'Upload Payment Screenshot / Raseed (<120KB Auto-Compressed)'}
                      </span>
                    </div>
                  )}
                  <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={clientNameInput}
                    onChange={(e) => setClientNameInput(e.target.value)}
                    placeholder="Your Name / Shop Name"
                    className="px-3 py-2 rounded-lg bg-[#0C1017] border border-slate-700 text-white text-xs outline-none"
                  />
                  <input
                    type="text"
                    value={clientPhoneInput}
                    onChange={(e) => setClientPhoneInput(e.target.value)}
                    placeholder="WhatsApp Number (0300-1234567)"
                    className="px-3 py-2 rounded-lg bg-[#0C1017] border border-slate-700 text-white font-mono text-xs outline-none"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <a
                    href={`https://wa.me/923105524225?text=${encodeURIComponent(
                      `Assalam-o-Alaikum Admin, I sent Rs. ${amountInput} for ${selectedPkg?.name || 'Plan'}. Name: ${clientNameInput}, Phone: ${clientPhoneInput}, TID: ${tidInput}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 rounded-lg bg-emerald-600/20 border border-emerald-500/50 text-emerald-300 font-bold text-xs flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>WhatsApp Receipt</span>
                  </a>

                  <button
                    type="submit"
                    disabled={isSubmittingOrder || isUploadingReceipt || !tidInput.trim()}
                    className="boss-flat-btn px-4 py-2 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>{isSubmittingOrder ? 'Submitting...' : 'Submit Payment TID & Receipt'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: SHOP DETAILS & BRANDING                                  */}
          {/* =============================================================== */}
          {activeTab === 'SHOP' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                    Shop / Company Name
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) =>
                      onUpdateCompanyInfo({
                        name: e.target.value,
                        tagline: companyTagline,
                        address: companyAddress,
                        phone: companyPhone,
                        ntn: companyNtn,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white font-bold text-xs focus:border-[#F5B738] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                    Tagline / Subtitle
                  </label>
                  <input
                    type="text"
                    value={companyTagline}
                    onChange={(e) =>
                      onUpdateCompanyInfo({
                        name: companyName,
                        tagline: e.target.value,
                        address: companyAddress,
                        phone: companyPhone,
                        ntn: companyNtn,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                    Company Phone (Shown on Quotation)
                  </label>
                  <input
                    type="text"
                    value={companyPhone}
                    onChange={(e) =>
                      onUpdateCompanyInfo({
                        name: companyName,
                        tagline: companyTagline,
                        address: companyAddress,
                        phone: e.target.value,
                        ntn: companyNtn,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white font-mono text-xs focus:border-[#F5B738] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                    NTN Number (Optional — Shown on Quotation)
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
                    className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white font-mono text-xs focus:border-[#F5B738] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                  Shop / Office Address (Shown on Quotation)
                </label>
                <input
                  type="text"
                  value={companyAddress}
                  onChange={(e) =>
                    onUpdateCompanyInfo({
                      name: companyName,
                      tagline: companyTagline,
                      address: e.target.value,
                      phone: companyPhone,
                      ntn: companyNtn,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white text-xs focus:border-[#F5B738] outline-none"
                />
              </div>

              {/* Branding & Shop Photo Uploads (< 120KB auto-compressed) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Shop Logo */}
                <div className="p-3 rounded-xl bg-[#14181F] border border-slate-800 space-y-2">
                  <div className="text-[11px] font-bold text-[#F5B738]">Shop Logo</div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-12 h-12 rounded-full aspect-square bg-[#0C0F14] border-2 border-[#F5B738] p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                      <img
                        src={activeShopLogo}
                        onError={() => markImgBroken('logo')}
                        alt="Shop Logo"
                        className="w-full h-full object-cover rounded-full aspect-square"
                      />
                    </div>
                    <label className="boss-flat-btn flex-1 py-2 px-2.5 rounded-lg bg-[#0C1017] border border-slate-700 hover:border-[#F5B738] text-center font-bold cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setIsUploadingShopImg('LOGO');
                          try {
                            const url = await compressFileToJpegDataUrl(f, 800, 0.65, 120 * 1024);
                            onUpdateLayoutConfig({ ...layoutConfig, shopLogoUrl: url });
                            showToast('✅ Shop Logo compressed (<120KB) & updated!');
                          } finally {
                            setIsUploadingShopImg(null);
                          }
                        }}
                      />
                      {isUploadingShopImg === 'LOGO' ? 'Compressing...' : 'Change Logo'}
                    </label>
                  </div>
                  {layoutConfig.shopLogoUrl && (
                    <button
                      type="button"
                      onClick={() => onUpdateLayoutConfig({ ...layoutConfig, shopLogoUrl: '' })}
                      className="text-[10px] text-slate-400 hover:text-white underline cursor-pointer"
                    >
                      Reset to Default Icon
                    </button>
                  )}
                </div>

                {/* Quotation Letterhead Background */}
                <div className="p-3 rounded-xl bg-[#14181F] border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] font-bold text-[#F5B738] truncate">
                        Letterhead BG
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                          isCustomLetterhead
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {isCustomLetterhead ? 'Custom' : 'Admin Default'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayoutConfig({
                          ...layoutConfig,
                          showLetterheadBackground: !layoutConfig.showLetterheadBackground,
                        })
                      }
                      className={`px-2 py-0.5 rounded text-[9.5px] font-black cursor-pointer shrink-0 ${
                        layoutConfig.showLetterheadBackground
                          ? 'bg-emerald-500 text-black'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {layoutConfig.showLetterheadBackground ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-11 h-[62px] rounded-md overflow-hidden border border-[#F5B738]/50 bg-[#0C1017] shrink-0 flex items-center justify-center">
                      {safeLetterheadPreviewSrc ? (
                        <img
                          src={safeLetterheadPreviewSrc}
                          onError={() => markImgBroken('letterhead')}
                          alt="Letterhead"
                          className="w-full h-full object-fill"
                        />
                      ) : (
                        <FileText className="w-5 h-5 text-slate-600" />
                      )}
                    </div>
                    <label className="boss-flat-btn flex-1 py-2 px-2.5 rounded-lg bg-[#0C1017] border border-slate-700 hover:border-[#F5B738] text-center font-bold cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setIsUploadingShopImg('LETTERHEAD');
                          try {
                            const url = await compressFileToJpegDataUrl(f, 800, 0.65, 120 * 1024);
                            onUpdateLetterheadBgUrl(url);
                            onUpdateLayoutConfig({
                              ...layoutConfig,
                              showLetterheadBackground: true,
                              backgroundFitStyle: 'FILL',
                            });
                            showToast('✅ Custom Letterhead BG compressed (<120KB) & updated!');
                          } finally {
                            setIsUploadingShopImg(null);
                          }
                        }}
                      />
                      {isUploadingShopImg === 'LETTERHEAD' ? 'Compressing...' : 'Upload BG'}
                    </label>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400">
                    <span>Opacity</span>
                    <input
                      type="range"
                      min={0.12}
                      max={1}
                      step={0.03}
                      value={
                        layoutConfig.watermarkOpacity != null
                          ? layoutConfig.watermarkOpacity / 100
                          : layoutConfig.letterheadOpacity ?? 0.95
                      }
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0.95;
                        onUpdateLayoutConfig({
                          ...layoutConfig,
                          letterheadOpacity: val,
                          watermarkOpacity: Math.round(val * 100),
                        });
                      }}
                      className="accent-[#F5B738] flex-1"
                    />
                    {onRestoreDefaultBrandingAssets && (
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreDefaultBrandingAssets();
                          showToast('✅ Admin Default Letterhead (100% Full-Page) restore ho gaya!');
                        }}
                        className="text-amber-300 hover:text-white underline cursor-pointer font-bold"
                      >
                        Reset Default
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400">
                    <span>Brightness</span>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={layoutConfig.letterheadBrightness ?? 1.15}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 1.15;
                        onUpdateLayoutConfig({
                          ...layoutConfig,
                          letterheadBrightness: val,
                        });
                      }}
                      className="accent-[#F5B738] flex-1"
                    />
                    <span className="font-mono text-amber-300 font-bold w-9 text-right">
                      {Math.round((layoutConfig.letterheadBrightness ?? 1.15) * 100)}%
                    </span>
                  </div>
                </div>

                {/* Shop Photo (Cloud Synced) */}
                <div className="p-3 rounded-xl bg-[#14181F] border border-slate-800 space-y-2">
                  <div className="text-[11px] font-bold text-[#F5B738]">Shop Photo</div>
                  <div className="flex items-center gap-2.5">
                    {safeShopPhotoSrc ? (
                      <img
                        src={safeShopPhotoSrc}
                        onError={() => markImgBroken('shopPhoto')}
                        alt="Shop"
                        className="w-12 h-12 rounded-lg object-cover border border-emerald-500/60 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-[#0C1017] border border-slate-800 flex items-center justify-center shrink-0">
                        <ImageIcon className="w-5 h-5 text-slate-600" />
                      </div>
                    )}
                    <label className="boss-flat-btn flex-1 py-2 px-2.5 rounded-lg bg-[#0C1017] border border-slate-700 hover:border-[#F5B738] text-center font-bold cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setIsUploadingShopImg('SHOP_PHOTO');
                          try {
                            const up = await uploadImageToUserUploadsBucket({
                              fileOrDataUrl: f,
                              folder: 'shops',
                              deviceId: clientDeviceId,
                              tag: 'shop',
                            });
                            setCloudUserRecord((prev) => ({ ...prev, shopPhotoUrl: up.url }));
                            await Promise.resolve(
                              onSyncUserProfileToCloud?.({ shopPhotoUrl: up.url, companyName })
                            );
                            showToast('✅ Shop Photo compressed & Admin Cloud par save ho gayi!');
                          } finally {
                            setIsUploadingShopImg(null);
                          }
                        }}
                      />
                      {isUploadingShopImg === 'SHOP_PHOTO'
                        ? 'Uploading...'
                        : cloudUserRecord.shopPhotoUrl
                        ? 'Update Photo'
                        : 'Upload Photo'}
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isSavingShop}
                  onClick={handleSaveShopToCloud}
                  className="boss-flat-btn px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Cloud className="w-4 h-4" />
                  <span>{isSavingShop ? 'Saving to Cloud...' : 'Save & Sync Shop Details'}</span>
                </button>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: ID & ACCOUNT DETAILS (STRICT PRIVACY HIDE)               */}
          {/* =============================================================== */}
          {activeTab === 'IDENTITY' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#14181F] border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Full Name</div>
                  <div className="text-sm font-black text-white mt-0.5">
                    {authSession?.name || 'Not Set'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#14181F] border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Email Address</div>
                  <div className="text-sm font-bold text-sky-300 mt-0.5 truncate">
                    {authSession?.email || 'Not Set'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#14181F] border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Mobile Number</div>
                  <div className="text-sm font-mono font-bold text-emerald-300 mt-0.5">
                    {authSession?.phone || 'Not Set'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#14181F] border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">CNIC Number</div>
                  <div className="text-sm font-mono font-bold text-[#F5B738] mt-0.5">
                    {authSession?.cnic || 'Not Verified Yet'}
                  </div>
                </div>
              </div>

              {/* CNIC Front / Back & Owner Selfie Status */}
              <div className="p-3.5 rounded-xl bg-[#14181F] border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[#F5B738] flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>Identity Verification Documents &amp; Selfie</span>
                  </div>
                  {isLoadingIdentity && (
                    <RefreshCw className="w-3.5 h-3.5 text-slate-400 animate-spin" />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* CNIC Front */}
                  <div className="p-2.5 rounded-xl bg-[#0C1017] border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-bold text-slate-300">CNIC Front</span>
                      <span
                        className={`font-bold ${
                          cloudUserRecord.cnicFrontUrl ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {cloudUserRecord.cnicFrontUrl ? '✓ Uploaded' : 'Pending'}
                      </span>
                    </div>
                    {safeCnicFrontSrc ? (
                      <img
                        src={safeCnicFrontSrc}
                        onError={() => markImgBroken('cnicFront')}
                        alt="CNIC Front"
                        className="w-full h-24 object-cover rounded-lg border border-emerald-500/40"
                      />
                    ) : (
                      <div className="w-full h-24 rounded-lg bg-[#14181F] flex items-center justify-center text-[10px] text-slate-500">
                        No Preview
                      </div>
                    )}
                    <label className="boss-flat-btn block w-full py-1.5 rounded-lg bg-[#14181F] border border-slate-700 hover:border-[#F5B738] text-center text-[10.5px] font-bold cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setIsUploadingShopImg('CNIC_FRONT');
                          try {
                            const up = await uploadImageToUserUploadsBucket({
                              fileOrDataUrl: f,
                              folder: 'cnic',
                              deviceId: clientDeviceId,
                              tag: 'cnic_front',
                            });
                            const finalUrl = up.url || up.base64DataUrl;
                            if (finalUrl) {
                              setCloudUserRecord((prev) => ({ ...prev, cnicFrontUrl: finalUrl }));
                              await Promise.resolve(
                                onSyncUserProfileToCloud?.({ cnicFrontUrl: finalUrl, companyName })
                              );
                              showToast('✅ CNIC Front compressed (<75KB) & Cloud par save ho gaya!');
                            }
                          } catch {
                            showToast('CNIC Front upload nahi ho saka. Dobara try karein.');
                          } finally {
                            setIsUploadingShopImg(null);
                          }
                        }}
                      />
                      {isUploadingShopImg === 'CNIC_FRONT'
                        ? 'Uploading Front...'
                        : cloudUserRecord.cnicFrontUrl
                        ? 'Update CNIC Front'
                        : 'Upload CNIC Front'}
                    </label>
                  </div>

                  {/* CNIC Back */}
                  <div className="p-2.5 rounded-xl bg-[#0C1017] border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-bold text-slate-300">CNIC Back</span>
                      <span
                        className={`font-bold ${
                          cloudUserRecord.cnicBackUrl ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {cloudUserRecord.cnicBackUrl ? '✓ Uploaded' : 'Pending'}
                      </span>
                    </div>
                    {safeCnicBackSrc ? (
                      <img
                        src={safeCnicBackSrc}
                        onError={() => markImgBroken('cnicBack')}
                        alt="CNIC Back"
                        className="w-full h-24 object-cover rounded-lg border border-emerald-500/40"
                      />
                    ) : (
                      <div className="w-full h-24 rounded-lg bg-[#14181F] flex items-center justify-center text-[10px] text-slate-500">
                        No Preview
                      </div>
                    )}
                    <label className="boss-flat-btn block w-full py-1.5 rounded-lg bg-[#14181F] border border-slate-700 hover:border-[#F5B738] text-center text-[10.5px] font-bold cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setIsUploadingShopImg('CNIC_BACK');
                          try {
                            const up = await uploadImageToUserUploadsBucket({
                              fileOrDataUrl: f,
                              folder: 'cnic',
                              deviceId: clientDeviceId,
                              tag: 'cnic_back',
                            });
                            const finalUrl = up.url || up.base64DataUrl;
                            if (finalUrl) {
                              setCloudUserRecord((prev) => ({ ...prev, cnicBackUrl: finalUrl }));
                              await Promise.resolve(
                                onSyncUserProfileToCloud?.({ cnicBackUrl: finalUrl, companyName })
                              );
                              showToast('✅ CNIC Back compressed (<75KB) & Cloud par save ho gaya!');
                            }
                          } catch {
                            showToast('CNIC Back upload nahi ho saka. Dobara try karein.');
                          } finally {
                            setIsUploadingShopImg(null);
                          }
                        }}
                      />
                      {isUploadingShopImg === 'CNIC_BACK'
                        ? 'Uploading Back...'
                        : cloudUserRecord.cnicBackUrl
                        ? 'Update CNIC Back'
                        : 'Upload CNIC Back'}
                    </label>
                  </div>

                  {/* Owner Selfie */}
                  <div className="p-2.5 rounded-xl bg-[#0C1017] border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-bold text-slate-300">Owner Selfie</span>
                      <span
                        className={`font-bold ${
                          cloudUserRecord.selfieUrl ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {cloudUserRecord.selfieUrl ? '✓ Verified' : 'Optional'}
                      </span>
                    </div>
                    {safeSelfieSrc ? (
                      <img
                        src={safeSelfieSrc}
                        onError={() => markImgBroken('selfie')}
                        alt="Owner Selfie"
                        className="w-full h-24 object-cover rounded-lg border border-sky-500/40"
                      />
                    ) : (
                      <div className="w-full h-24 rounded-lg bg-[#14181F] flex items-center justify-center text-[10px] text-slate-500">
                        Not Uploaded
                      </div>
                    )}
                    <label className="boss-flat-btn block w-full py-1.5 rounded-lg bg-[#14181F] border border-slate-700 hover:border-[#F5B738] text-center text-[10.5px] font-bold cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setIsUploadingShopImg('SELFIE');
                          try {
                            const up = await uploadImageToUserUploadsBucket({
                              fileOrDataUrl: f,
                              folder: 'selfies',
                              deviceId: clientDeviceId,
                              tag: 'selfie',
                            });
                            setCloudUserRecord((prev) => ({ ...prev, selfieUrl: up.url }));
                            await Promise.resolve(
                              onSyncUserProfileToCloud?.({ selfieUrl: up.url, companyName })
                            );
                            showToast('✅ Selfie compressed & Admin Cloud par sync ho gayi!');
                          } finally {
                            setIsUploadingShopImg(null);
                          }
                        }}
                      />
                      {isUploadingShopImg === 'SELFIE'
                        ? 'Uploading Selfie...'
                        : cloudUserRecord.selfieUrl
                        ? 'Update Owner Selfie'
                        : 'Upload Owner Selfie'}
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4: SECURITY (BIOMETRIC, PASSWORD CHANGE/RESET, DELETE)      */}
          {/* =============================================================== */}
          {activeTab === 'SECURITY' && (
            <div className="space-y-4">
              {/* Biometric Fingerprint / Security PIN Section (Never displays raw credentialId or deviceId) */}
              <div className="p-3.5 rounded-xl bg-[#14181F] border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Fingerprint className="w-5 h-5 text-[#F5B738] shrink-0" />
                    <div>
                      <div className="font-black text-white text-xs">
                        Biometric Fingerprint / Security PIN Lock
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        Status:{' '}
                        <strong
                          className={
                            biometricBinding?.credentialId &&
                            biometricBinding.mode !== 'DEVICE_KEY' &&
                            !biometricBinding.credentialId.startsWith('DEVBIO-')
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                          }
                        >
                          {biometricBinding?.credentialId
                            ? biometricBinding.mode === 'DEVICE_KEY' ||
                              biometricBinding.credentialId.startsWith('DEVBIO-')
                              ? 'Upgrade Required (Set Fingerprint or 4-Digit PIN)'
                              : biometricBinding.mode === 'PIN'
                              ? 'Enabled ✓ (4-Digit Security PIN)'
                              : 'Enabled ✓ (Hardware Biometric)'
                            : 'Not Enabled'}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={isUpdatingBio}
                      onClick={handleEnableBiometric}
                      className="boss-flat-btn px-3 py-1.5 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black font-black text-[11px] cursor-pointer disabled:opacity-60"
                    >
                      {biometricBinding?.mode === 'WEBAUTHN'
                        ? 'Refresh Fingerprint'
                        : 'Enable Fingerprint / Biometric'}
                    </button>
                    <button
                      type="button"
                      disabled={isUpdatingBio}
                      onClick={() => {
                        setShowPinSetupBox((prev) => !prev);
                        setPinNotice(null);
                      }}
                      className="boss-flat-btn px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[#F5B738] border border-[#F5B738]/40 font-bold text-[11px] cursor-pointer disabled:opacity-60"
                    >
                      {biometricBinding?.mode === 'PIN' ? 'Change 4-Digit PIN' : 'Set 4-Digit PIN'}
                    </button>
                    {biometricBinding?.credentialId && (
                      <button
                        type="button"
                        disabled={isUpdatingBio}
                        onClick={handleDisableBiometric}
                        className="boss-flat-btn px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] cursor-pointer disabled:opacity-60"
                      >
                        Disable
                      </button>
                    )}
                  </div>
                </div>

                {showPinSetupBox && (
                  <form
                    onSubmit={handleSaveSecurityPin}
                    className="p-3 rounded-lg bg-[#0C1017] border border-[#F5B738]/50 space-y-2.5"
                  >
                    <div className="text-[11px] font-bold text-[#F5B738]">
                      4-Digit Security PIN Setup (WebView / Fallback Lock)
                    </div>
                    {pinNotice && (
                      <div className="p-2 rounded bg-amber-950/60 border border-amber-500/60 text-[10.5px] text-amber-200">
                        {pinNotice}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                        placeholder="4-Digit PIN (e.g. 2580)"
                        className="px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white font-mono text-xs tracking-widest outline-none"
                        required
                      />
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={pinConfirmInput}
                        onChange={(e) =>
                          setPinConfirmInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))
                        }
                        placeholder="Confirm 4-Digit PIN"
                        className="px-3 py-2 rounded-lg bg-[#14181F] border border-slate-700 text-white font-mono text-xs tracking-widest outline-none"
                        required
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowPinSetupBox(false);
                          setPinNotice(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 font-bold text-[11px] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isUpdatingBio || pinInput.length !== 4 || pinConfirmInput.length !== 4}
                        className="boss-flat-btn px-3.5 py-1.5 rounded-lg bg-[#F5B738] text-black font-black text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        Save 4-Digit PIN
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Password Create / Change / Reset Section */}
              <form
                onSubmit={handleUpdatePassword}
                className="p-3.5 rounded-xl bg-[#14181F] border border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-black text-[#F5B738] flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4" />
                    <span>
                      {hasExistingPassword
                        ? 'Change or Reset Account Password'
                        : 'Create Password'}
                    </span>
                  </div>
                  {hasExistingPassword && (
                    <div className="flex items-center gap-1 bg-[#0C1017] p-0.5 rounded-lg border border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setPwMode('CURRENT_PW');
                          setPwNotice(null);
                        }}
                        className={`px-2.5 py-1 rounded text-[10.5px] font-bold cursor-pointer ${
                          pwMode === 'CURRENT_PW' ? 'bg-[#F5B738] text-black' : 'text-slate-300'
                        }`}
                      >
                        Current Password
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPwMode('EMAIL_OTP');
                          setPwNotice(null);
                        }}
                        className={`px-2.5 py-1 rounded text-[10.5px] font-bold cursor-pointer ${
                          pwMode === 'EMAIL_OTP' ? 'bg-[#F5B738] text-black' : 'text-slate-300'
                        }`}
                      >
                        6-Digit Email OTP
                      </button>
                    </div>
                  )}
                </div>

                {!hasExistingPassword && (
                  <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/40 text-[11px] text-amber-200 leading-relaxed">
                    Aap Google / Gmail se logged in hain aur abhi tak password set nahi hai — neeche apna naya Password create karein (Old Password ki zaroorat nahi).
                  </div>
                )}

                {pwNotice && (
                  <div
                    className={`p-2.5 rounded-lg border text-[11px] font-semibold ${
                      pwNotice.type === 'ok'
                        ? 'bg-emerald-950/60 border-emerald-500 text-emerald-200'
                        : 'bg-rose-950/60 border-rose-500 text-rose-200'
                    }`}
                  >
                    {pwNotice.text}
                  </div>
                )}

                {hasExistingPassword &&
                  (pwMode === 'CURRENT_PW' ? (
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                        Current Password
                      </label>
                      <input
                        type={showPwPlain ? 'text' : 'password'}
                        value={currentPasswordInput}
                        onChange={(e) => setCurrentPasswordInput(e.target.value)}
                        placeholder="Mojooda password darj karein"
                        className="w-full px-3 py-2 rounded-lg bg-[#0C1017] border border-slate-700 text-white text-xs outline-none"
                      />
                    </div>
                  ) : (
                    <div className="flex items-end gap-2 flex-wrap">
                      <div className="flex-1 min-w-[180px]">
                        <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                          6-Digit Email OTP ({authSession?.email || 'Registered Email'})
                        </label>
                        <input
                          type="text"
                          value={pwOtpInput}
                          onChange={(e) => setPwOtpInput(e.target.value)}
                          placeholder="6-digit OTP code"
                          className="w-full px-3 py-2 rounded-lg bg-[#0C1017] border border-slate-700 text-[#F5B738] font-mono font-bold text-xs outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isSavingPassword || pwOtpCooldown > 0}
                        onClick={handleSendPasswordResetOtp}
                        className="boss-flat-btn px-3 py-2 rounded-lg bg-sky-500/20 border border-sky-500/60 text-sky-300 hover:bg-sky-500 hover:text-black font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>
                          {pwOtpCooldown > 0
                            ? `Resend (${pwOtpCooldown}s)`
                            : pwOtpSent
                            ? 'Resend OTP'
                            : 'Send Email OTP'}
                        </span>
                      </button>
                    </div>
                  ))}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                      New Password (min 6 chars)
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-[#F5B738] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPwPlain ? 'text' : 'password'}
                        value={newPasswordInput}
                        onChange={(e) => setNewPasswordInput(e.target.value)}
                        placeholder="Naya password"
                        className="w-full pl-8 pr-9 py-2 rounded-lg bg-[#0C1017] border border-slate-700 text-white text-xs outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwPlain((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        {showPwPlain ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                      Confirm Password
                    </label>
                    <input
                      type={showPwPlain ? 'text' : 'password'}
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      placeholder="Confirm password"
                      className="w-full px-3 py-2 rounded-lg bg-[#0C1017] border border-slate-700 text-white text-xs outline-none"
                      required
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingPassword}
                    className="boss-flat-btn px-4 py-2 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs cursor-pointer disabled:opacity-60"
                  >
                    {isSavingPassword
                      ? 'Saving Password...'
                      : hasExistingPassword
                      ? 'Save New Password'
                      : 'Create Password'}
                  </button>
                </div>
              </form>

              {/* Danger Zone: Delete My Account */}
              <div className="p-3.5 rounded-xl bg-rose-950/25 border border-rose-500/60 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
                    <div>
                      <div className="font-black text-rose-300 text-xs">Delete My Account</div>
                      <div className="text-[10.5px] text-rose-200/75">
                        Aapka local session aur app access deactivate ho jaye ga (Admin record mehfooz rahe ga).
                      </div>
                    </div>
                  </div>
                  {!showDeleteConfirm && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteConfirm(true);
                        setDeleteConfirmWord('');
                      }}
                      className="boss-flat-btn px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] cursor-pointer"
                    >
                      Delete My Account
                    </button>
                  )}
                </div>

                {showDeleteConfirm && (
                  <div className="p-3 rounded-lg bg-[#11080B] border border-rose-500/80 space-y-2.5">
                    <div className="flex items-start gap-2 text-[11px] text-rose-200">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>
                        Confirm karne ke liye neeche <strong className="font-mono text-white">DELETE</strong>{' '}
                        likhein aur Permanent Delete dabayein:
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <input
                        type="text"
                        value={deleteConfirmWord}
                        onChange={(e) => setDeleteConfirmWord(e.target.value)}
                        placeholder="Type DELETE"
                        className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg bg-[#0C1017] border border-rose-500/60 text-white font-mono text-xs outline-none uppercase"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(false)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-bold text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={
                          isDeletingAccount || deleteConfirmWord.trim().toUpperCase() !== 'DELETE'
                        }
                        onClick={handleConfirmDeleteAccount}
                        className="boss-flat-btn px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-xs cursor-pointer disabled:opacity-50"
                      >
                        {isDeletingAccount ? 'Deleting...' : 'Confirm Permanent Delete'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 5: SUPPORT & ADMIN MESSAGES                                 */}
          {/* =============================================================== */}
          {activeTab === 'SUPPORT' && (
            <div className="space-y-4">
              <form
                onSubmit={handleSendSupport}
                className="p-3.5 rounded-xl bg-[#14181F] border border-sky-500/50 space-y-2.5"
              >
                {supportStatusMsg && (
                  <div
                    className={`p-2.5 rounded-xl border text-[11px] flex items-center gap-2 ${
                      supportStatusMsg.type === 'ok'
                        ? 'bg-emerald-950/70 border-emerald-500 text-emerald-200'
                        : 'bg-rose-950/70 border-rose-500 text-rose-200'
                    }`}
                  >
                    {supportStatusMsg.type === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <span>{supportStatusMsg.text}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5 font-semibold">
                      Request Category
                    </label>
                    <select
                      value={reqType}
                      onChange={(e) => setReqType(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C1017] border border-slate-700 text-white text-xs outline-none"
                    >
                      <option value="Rate List / Section Request">Rate List / Section Request</option>
                      <option value="Account Activation / TID Help">Account Activation / TID Help</option>
                      <option value="Formula / Cutting Chart Help">Formula / Cutting Chart Help</option>
                      <option value="Custom Section / Formula Help">Custom Section / Formula Help</option>
                      <option value="Technical Support / Bug">Technical Support / Bug</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5 font-semibold">
                      Your Name / Shop Name
                    </label>
                    <input
                      type="text"
                      value={reqName}
                      onChange={(e) => setReqName(e.target.value)}
                      placeholder="Shop / Name"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C1017] border border-slate-700 text-white text-xs outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5 font-semibold">
                      WhatsApp / Mobile Number
                    </label>
                    <input
                      type="text"
                      value={reqPhone}
                      onChange={(e) => setReqPhone(e.target.value)}
                      placeholder="0300-1234567"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C1017] border border-slate-700 text-white font-mono text-xs outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5 font-semibold">
                      Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={reqEmail}
                      onChange={(e) => setReqEmail(e.target.value)}
                      placeholder="client@email.com"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0C1017] border border-slate-700 text-white text-xs outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5 font-semibold">
                    Message / Issue Details <span className="text-sky-400">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reqMessage}
                    onChange={(e) => setReqMessage(e.target.value)}
                    placeholder="Apni request ya masla yahan likhein..."
                    className="w-full p-2.5 rounded-lg bg-[#0C1017] border border-slate-700 text-white text-xs outline-none"
                  />
                </div>

                {/* Optional Support Screenshot Upload */}
                <label className="cursor-pointer rounded-xl bg-[#0C1017] border border-dashed border-slate-700 hover:border-sky-400 p-2 flex items-center justify-between gap-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSupportScreenshotUpload}
                    className="hidden"
                  />
                  {supportScreenshotUrl ? (
                    <div className="flex items-center gap-2 min-w-0">
                      {safeSupportSsSrc ? (
                        <img
                          src={safeSupportSsSrc}
                          onError={() => markImgBroken('supportSs')}
                          alt="Support Screenshot"
                          className="w-9 h-9 rounded object-cover border border-emerald-500/60 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded border border-emerald-500/60 bg-emerald-950/50 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        </div>
                      )}
                      <span className="text-[11px] font-bold text-emerald-400 truncate">
                        ✓ Screenshot Attached (Tap to change)
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-slate-300">
                      <Camera className="w-4 h-4 text-sky-400 shrink-0" />
                      <span className="text-[11px]">
                        {isUploadingSupportSs
                          ? 'Uploading Screenshot...'
                          : 'Attach Screenshot (Optional, <120KB)'}
                      </span>
                    </div>
                  )}
                  <Upload className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </label>

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <a
                    href={`https://wa.me/923105524225?text=${encodeURIComponent(
                      `Assalam-o-Alaikum Support Team,\nType: ${reqType}\nName: ${reqName || companyName}\nPhone: ${reqPhone}\nMessage: ${reqMessage}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-[11px] font-bold flex items-center gap-1"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>WhatsApp Support</span>
                  </a>

                  <button
                    type="submit"
                    disabled={isSubmittingSupportRequest || isUploadingSupportSs || !reqMessage.trim()}
                    className="boss-flat-btn px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-black font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSubmittingSupportRequest ? 'Sending...' : 'Send Support Request'}</span>
                  </button>
                </div>
              </form>

              {/* Submitted Messages & Admin Replies */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-slate-300">
                    Messages &amp; Admin Replies ({supportRequests.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isRefreshingSupport}
                      onClick={() => {
                        onMarkSupportMessagesRead?.();
                        if (onRefreshSupportRequests) {
                          setIsRefreshingSupport(true);
                          Promise.resolve(onRefreshSupportRequests()).finally(() =>
                            setIsRefreshingSupport(false)
                          );
                        }
                      }}
                      className="boss-flat-btn px-2.5 py-1 rounded bg-sky-500/15 border border-sky-500/50 text-sky-300 hover:bg-sky-500 hover:text-black text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${isRefreshingSupport ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                    {supportRequests.length > 0 && onClearAllSupportRequests && (
                      <button
                        type="button"
                        onClick={() => onClearAllSupportRequests()}
                        className="boss-flat-btn px-2.5 py-1 rounded bg-rose-950/70 border border-rose-500/60 text-rose-300 hover:bg-rose-600 hover:text-white text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear All</span>
                      </button>
                    )}
                  </div>
                </div>

                {supportRequests.length === 0 ? (
                  <div className="py-4 text-center text-slate-500 bg-[#14181F] rounded-xl border border-slate-800">
                    Abhi tak koi support message ya admin reply maujood nahi.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                    {supportRequests.map((req) => {
                      const isAdminMsg = req.sender === 'ADMIN';
                      const parsed = extractSupportScreenshotUrl(req.message || '');
                      return (
                        <div
                          key={req.id}
                          className={`p-3 rounded-xl border text-[11px] space-y-1.5 ${
                            isAdminMsg
                              ? 'bg-emerald-950/25 border-emerald-500/60'
                              : 'bg-[#14181F] border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {isAdminMsg && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-black text-[9px] font-black uppercase shrink-0">
                                  {req.isBroadcast ? 'ADMIN BROADCAST' : 'ADMIN MESSAGE'}
                                </span>
                              )}
                              <span className="font-bold text-sky-300 truncate">
                                {req.requestType}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {!isAdminMsg && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                                    req.adminReply || req.isResolved
                                      ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                                      : 'bg-amber-500/20 text-amber-300'
                                  }`}
                                >
                                  {req.adminReply || req.isResolved ? 'Resolved / Replied' : 'Pending'}
                                </span>
                              )}
                              {onDeleteSupportRequest && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteSupportRequest(req.id)}
                                  className="boss-flat-btn p-1 rounded bg-rose-950/70 border border-rose-500/40 text-rose-300 hover:bg-rose-600 hover:text-white cursor-pointer"
                                  title="Clear message"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="text-slate-100 whitespace-pre-wrap break-words">
                            {parsed.cleanText}
                          </div>

                          {parsed.screenshotUrl &&
                            isValidImageSrc(parsed.screenshotUrl) &&
                            !brokenImgFlags[`req_${req.id}`] && (
                              <a
                                href={parsed.screenshotUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-block"
                              >
                                <img
                                  src={parsed.screenshotUrl}
                                  onError={() => markImgBroken(`req_${req.id}`)}
                                  alt="Attached Screenshot"
                                  className="max-h-28 rounded-lg border border-slate-700"
                                />
                              </a>
                            )}

                          {req.adminReply && (
                            <div className="p-2 rounded-lg bg-emerald-950/50 border border-emerald-500/50 space-y-0.5">
                              <div className="flex items-center justify-between gap-2 text-[9.5px] font-black text-emerald-300">
                                <span>ADMIN REPLY</span>
                                {req.repliedAt && (
                                  <span className="font-mono text-emerald-200/70">
                                    {new Date(req.repliedAt).toLocaleString('en-GB')}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-emerald-100 whitespace-pre-wrap break-words">
                                {req.adminReply}
                              </div>
                            </div>
                          )}

                          <div className="text-[9.5px] text-slate-500 font-mono">
                            {new Date(req.createdAt).toLocaleString('en-GB')}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
