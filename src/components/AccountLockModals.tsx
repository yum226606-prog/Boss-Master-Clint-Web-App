import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Lock,
  LogOut,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import bossLionLogoImg from '../assets/images/boss_lion_logo_1791741005749.jpg';
import {
  AppOfferBanner,
  BankAccountConfig,
  SubscriptionPackageConfig,
} from '../types/bossModels';
import {
  ClientAuthSession,
  resolvePackageOrderSpecs,
  sanitizeImageUrl,
  upsertClientSubscriptionOrder,
} from '../utils/adminApiConfig';
import {
  callSupabaseProxy,
  uploadImageToUserUploadsBucket,
} from '../utils/supabaseClientConfig';

// =========================================================================
// 1. NON-DISMISSIBLE ACCOUNT BLOCKED LOCK MODAL (RED SECURITY GATE)
// =========================================================================
interface AccountBlockedLockModalProps {
  authSession: ClientAuthSession;
  clientDeviceId: string;
  blockReason: string;
  isSyncing: boolean;
  onRefreshStatus: () => void;
  onLogout: () => void;
}

export const AccountBlockedLockModal: React.FC<AccountBlockedLockModalProps> = ({
  authSession,
  clientDeviceId,
  blockReason,
  isSyncing,
  onRefreshStatus,
  onLogout,
}) => {
  useEffect(() => {
    const blockEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', blockEscape, true);
    return () => window.removeEventListener('keydown', blockEscape, true);
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-[#080306]/95 backdrop-blur-md flex items-center justify-center p-3 overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl bg-[#11080B] border-2 border-rose-500 shadow-2xl p-5 space-y-4">
        <div className="flex items-center gap-3 border-b border-rose-500/30 pb-3">
          <div className="w-11 h-11 rounded-xl bg-rose-600/20 border border-rose-500 text-rose-400 flex items-center justify-center shrink-0">
            <AlertOctagon className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-black text-rose-400 tracking-wide">
              ACCOUNT BLOCKED BY ADMIN
            </h2>
            <p className="text-[11px] text-rose-200/80 truncate">
              {authSession.name} · {authSession.phone || authSession.email}
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/60 space-y-1 text-xs">
          <div className="text-[10px] font-bold uppercase text-rose-300">Block Reason</div>
          <div className="text-sm font-bold text-white">
            {blockReason || 'Suspended by Master Admin'}
          </div>
        </div>

        <p className="text-[11.5px] text-slate-300 leading-relaxed">
          Aapka account Master Admin Panel se lock kar diya gaya hai. Account bahal (unblock) karwane ke liye support team se rabta karein aur check status dabain.
        </p>

        <div className="space-y-2">
          <button
            type="button"
            onClick={onRefreshStatus}
            disabled={isSyncing}
            className="boss-flat-btn w-full py-2.5 rounded-xl bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Checking Admin Cloud...' : 'Check Status Again'}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`https://wa.me/923105524225?text=${encodeURIComponent(
                `Assalam-o-Alaikum Admin, mera account blocked show ho raha hai.\nName: ${authSession.name}\nPhone: ${authSession.phone}\nEmail: ${authSession.email || ''}\nReason: ${blockReason}`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="boss-flat-btn py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>WhatsApp Support</span>
            </a>

            <button
              type="button"
              onClick={onLogout}
              className="boss-flat-btn py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 2. NON-DISMISSIBLE EXPIRED TRIAL / SUBSCRIPTION UPGRADE & TID MODAL
// =========================================================================
interface SubscriptionExpiredLockModalProps {
  authSession: ClientAuthSession;
  clientDeviceId: string;
  packages: SubscriptionPackageConfig[];
  bankAccounts: BankAccountConfig[];
  activeOffer?: AppOfferBanner | null;
  expiresAt: number | null;
  isSyncing: boolean;
  onRefreshCloudStatus: () => Promise<boolean>;
  onRefreshPackagesOnOpen?: () => Promise<boolean> | void;
  onLogout: () => void;
  mainLogoUrl?: string;
}

export const SubscriptionExpiredLockModal: React.FC<SubscriptionExpiredLockModalProps> = ({
  authSession,
  clientDeviceId,
  packages,
  bankAccounts,
  activeOffer,
  expiresAt,
  isSyncing,
  onRefreshCloudStatus,
  onRefreshPackagesOnOpen,
  onLogout,
  mainLogoUrl,
}) => {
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
    visiblePackages[0] || null
  );
  const [selectedBank, setSelectedBank] = useState<string>(
    bankAccounts[0]?.bankName || 'Easypaisa Wallet'
  );
  const [amountInput, setAmountInput] = useState<string>(() =>
    String(visiblePackages[0]?.priceRs ?? visiblePackages[0]?.price ?? 3000)
  );
  const [tidInput, setTidInput] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptBase64, setReceiptBase64] = useState('');
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [receiptImgFailed, setReceiptImgFailed] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<any>(null);

  const safeLogoSrc = !logoImgFailed
    ? sanitizeImageUrl(mainLogoUrl, bossLionLogoImg)
    : bossLionLogoImg;
  const safeReceiptSrc = !receiptImgFailed ? sanitizeImageUrl(receiptUrl) : '';

  useEffect(() => {
    setLogoImgFailed(false);
  }, [mainLogoUrl]);

  useEffect(() => {
    setReceiptImgFailed(false);
  }, [receiptUrl]);

  useEffect(() => {
    if (visiblePackages.length === 0) {
      setSelectedPkg(null);
      return;
    }
    if (!selectedPkg) {
      setSelectedPkg(visiblePackages[0]);
      setAmountInput(String(visiblePackages[0].priceRs ?? visiblePackages[0].price ?? 3000));
    } else {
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
      const nextPrice = updatedMatch.priceRs ?? updatedMatch.price ?? 3000;
      const prevPrice = selectedPkg.priceRs ?? selectedPkg.price ?? 3000;
      if (
        nextPrice !== prevPrice ||
        (updatedMatch.originalPriceRs ?? 0) !== (selectedPkg.originalPriceRs ?? 0) ||
        (updatedMatch.discountPct ?? 0) !== (selectedPkg.discountPct ?? 0) ||
        updatedMatch.name !== selectedPkg.name
      ) {
        setSelectedPkg(updatedMatch);
        setAmountInput(String(nextPrice));
      }
    }
  }, [visiblePackages, selectedPkg]);

  useEffect(() => {
    const activeBanks = bankAccounts.filter((b) => b.isActive !== false);
    if (activeBanks.length > 0 && !activeBanks.some((b) => b.bankName === selectedBank)) {
      setSelectedBank(activeBanks[0].bankName);
    }
  }, [bankAccounts, selectedBank]);

  useEffect(() => {
    const blockEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', blockEscape, true);
    return () => window.removeEventListener('keydown', blockEscape, true);
  }, []);

  const checkOrder = async () => {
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
            amount: subRow.amount,
            bankName: subRow.payment_method,
            receiptUrl: subRow.receipt_url,
          });
        }
        if (isApproved) {
          await onRefreshCloudStatus();
          return;
        }
      }
    } catch {
      // ignore direct check error
    }
  };

  useEffect(() => {
    checkOrder();
    onRefreshPackagesOnOpen?.();
  }, [clientDeviceId]);

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingReceipt(true);
    setOrderNotice(null);
    try {
      const uploaded = await uploadImageToUserUploadsBucket({
        fileOrDataUrl: file,
        folder: 'receipts',
        deviceId: clientDeviceId,
        tag: 'payment_receipt',
      });
      setReceiptUrl(uploaded.url);
      setReceiptBase64(uploaded.base64DataUrl);
    } catch {
      setOrderNotice('Receipt screenshot upload nahi ho saka, dobara try karein.');
    } finally {
      setIsUploadingReceipt(false);
    }
  };

  const handleSubmitTid = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTid = tidInput.trim().toUpperCase();
    if (!cleanTid) {
      setOrderNotice('Bank receipt ki Transaction ID (TID) darj karein.');
      return;
    }
    const pkg = selectedPkg || visiblePackages[0];
    const pkgSpecs = resolvePackageOrderSpecs(pkg, amountInput);
    const bankObj = bankAccounts.find((b) => b.bankName === selectedBank) || bankAccounts[0];

    setIsSubmitting(true);
    setOrderNotice(null);
    try {
      const sbSubRes = await upsertClientSubscriptionOrder({
        deviceId: clientDeviceId,
        userId: authSession.userId || clientDeviceId,
        userName: authSession.name || 'Client',
        phone: authSession.phone || '',
        email: authSession.email || '',
        cnic: authSession.cnic || '',
        packageId: pkgSpecs.packageId,
        packageName: pkgSpecs.packageName,
        subscriptionTier: pkgSpecs.subscriptionTier,
        amount: pkgSpecs.amount,
        durationDays: pkgSpecs.durationDays,
        paymentMethod: selectedBank,
        bankAccountId: bankObj?.id,
        bankName: bankObj?.bankName || selectedBank,
        accountTitle: bankObj?.accountTitle,
        accountNumber: bankObj?.accountNumber,
        lastPaymentTid: cleanTid,
        receiptUrl,
        receiptBase64,
      });

      if (!sbSubRes.ok) {
        setOrderNotice(sbSubRes.error || 'Supabase par payment details save nahi ho sakin.');
        return;
      }

      const submittedOrder = {
        tid: cleanTid,
        status: 'PENDING',
        amount: pkgSpecs.amount,
        bankName: selectedBank,
        packageName: pkgSpecs.packageName,
        receiptUrl,
      };
      setActiveOrder(submittedOrder);
      setOrderNotice(
        '✅ Payment TID aur Receipt Supabase par Admin Panel ko send ho chuki hai! Verify hote hi App unlock ho jaye gi.'
      );
    } catch (err: any) {
      setOrderNotice(err?.message || 'Payment submit karte waqt error aaya.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto overflow-x-hidden">
      <div className="w-full max-w-3xl rounded-2xl bg-slate-900 border-2 border-[#F5B738] shadow-[0_25px_70px_-15px_rgba(0,0,0,0.95)] p-4 sm:p-5 space-y-4 my-3">
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between gap-2.5 border-b border-slate-700/80 pb-3 flex-wrap">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-500 to-yellow-600 border-2 border-white/25 shadow-lg p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={safeLogoSrc}
                onError={() => setLogoImgFailed(true)}
                alt="Boss Aluminium"
                className="w-full h-full object-contain rounded-full"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <h2 className="text-sm sm:text-base font-black text-[#F5B738] leading-snug break-words">
                  Trial / Subscription Expired — Plan Activate Karein
                </h2>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-200 leading-snug break-words mt-0.5">
                {authSession.name} ({authSession.phone || authSession.email})
                {expiresAt ? ` · Expired: ${new Date(expiresAt).toLocaleDateString('en-GB')}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRefreshCloudStatus}
              disabled={isSyncing}
              className="boss-flat-btn px-2.5 py-1.5 rounded-lg bg-emerald-600/25 border border-emerald-400/60 text-emerald-200 hover:bg-emerald-500 hover:text-black text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sync Status</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="boss-flat-btn px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white hover:bg-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Active Discount Offer & Packages */}
        <div className="space-y-3 max-h-[68vh] overflow-y-auto pr-1">
          {activeOffer &&
            activeOffer.isActive !== false &&
            activeOffer.isVisible !== false &&
            activeOffer.showBanner !== false && (
              <div className="p-3 rounded-xl bg-gradient-to-r from-amber-500/25 via-rose-500/25 to-amber-500/25 border border-amber-400/80 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 text-white font-black uppercase shadow">
                    {activeOffer.badgeText || 'SPECIAL OFFER'}
                  </span>
                  <span className="text-xs font-black text-white">{activeOffer.title}</span>
                  {activeOffer.discountPct && activeOffer.discountPct > 0 && (
                    <span className="text-[10.5px] font-black text-white bg-gradient-to-r from-amber-500 to-yellow-600 px-2 py-0.5 rounded shadow">
                      Save {activeOffer.discountPct}% OFF
                    </span>
                  )}
                </div>
                {activeOffer.message && (
                  <p className="text-[11px] text-slate-100">{activeOffer.message}</p>
                )}
              </div>
            )}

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
              const price = pkg.priceRs ?? pkg.price ?? 0;
              const origPrice = pkg.originalPriceRs ?? price;
              const discPct =
                pkg.discountPct && pkg.discountPct > 0
                  ? pkg.discountPct
                  : origPrice > price
                  ? Math.round(((origPrice - price) / origPrice) * 100)
                  : 0;
              const hasDiscount = discPct > 0 || origPrice > price;
              const selected = selectedPkg?.id === pkg.id;
              return (
                <button
                  key={pkg.id || idx}
                  type="button"
                  onClick={() => {
                    setSelectedPkg(pkg);
                    setAmountInput(String(price));
                  }}
                  className={`text-left p-3.5 rounded-2xl bg-slate-800/95 ${theme.cardTint} border-2 transition-all cursor-pointer space-y-2 shadow-lg ${
                    selected ? theme.borderSelected : theme.borderDefault
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-full bg-gradient-to-br ${theme.gradient} text-white flex items-center justify-center shrink-0 shadow-md ring-2 ring-white/25`}
                      >
                        <PkgIcon className="w-5 h-5 text-white" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-black text-white leading-tight break-words">
                          {pkg.name}
                        </div>
                        <div className="text-[10.5px] text-slate-300 font-medium mt-0.5">
                          {pkg.durationLabel || `${pkg.durationMonths} Month(s)`}
                        </div>
                      </div>
                    </div>
                    {(pkg.badge || pkg.badgeText) && (
                      <span
                        className={`text-[9.5px] px-2 py-0.5 rounded-full bg-gradient-to-r ${theme.gradient} text-white font-black uppercase shrink-0 shadow`}
                      >
                        {pkg.badge || pkg.badgeText}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5 flex-wrap pt-0.5">
                    <span className={`text-lg font-black ${hasDiscount ? 'text-emerald-400' : 'text-[#F5B738]'}`}>
                      Rs. {price.toLocaleString()}
                    </span>
                    {hasDiscount && (
                      <>
                        <span className="text-[11px] line-through text-slate-400">
                          Rs. {origPrice.toLocaleString()}
                        </span>
                        <span
                          className={`text-[9.5px] px-1.5 py-0.5 rounded-full bg-gradient-to-r ${theme.gradient} text-white font-black shadow`}
                        >
                          {discPct}% OFF
                        </span>
                      </>
                    )}
                  </div>
                  {selected && (
                    <div className="inline-flex items-center gap-1 text-[10px] font-black text-white bg-emerald-600/90 px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3 h-3 text-white" />
                      <span>Selected Plan</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Bank Accounts */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {bankAccounts
              .filter((b) => b.isActive !== false)
              .map((acc, i) => (
                <div
                  key={acc.id || i}
                  className="p-2.5 rounded-xl bg-slate-800/95 border border-slate-700 space-y-1 text-[11px]"
                >
                  <div className="font-bold text-[#F5B738] truncate">{acc.bankName}</div>
                  <div className="text-slate-200 truncate">{acc.accountTitle}</div>
                  <div className="flex items-center justify-between gap-1 bg-slate-900 px-2 py-1 rounded border border-slate-700 font-mono">
                    <span className="text-emerald-400 font-bold truncate text-[10.5px]">
                      {acc.accountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(acc.accountNumber);
                        setCopiedId(acc.id || String(i));
                        setTimeout(() => setCopiedId(null), 2000);
                      }}
                      className="px-2 py-0.5 rounded bg-[#F5B738] text-black text-[10px] font-black shrink-0 cursor-pointer"
                    >
                      {copiedId === (acc.id || String(i)) ? 'Copied' : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
              ))}
          </div>

          {activeOrder && (
            <div className="p-3 rounded-xl bg-slate-800 border border-[#F5B738]/70 text-xs flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                {activeOrder.status === 'PENDING' ? (
                  <Clock className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <span className="text-slate-100">
                  Order TID <strong className="font-mono text-[#F5B738]">{activeOrder.tid}</strong> ·{' '}
                  <strong>{activeOrder.status}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={checkOrder}
                className="px-2.5 py-1 rounded bg-slate-900 border border-slate-600 text-[11px] font-bold text-white cursor-pointer"
              >
                Check Order
              </button>
            </div>
          )}

          {orderNotice && (
            <div className="p-2.5 rounded-xl bg-slate-800 border border-[#F5B738]/70 text-xs text-amber-200">
              {orderNotice}
            </div>
          )}

          {/* TID + Amount + Receipt Screenshot Form */}
          <form
            onSubmit={handleSubmitTid}
            className="p-3.5 rounded-xl bg-slate-800/95 border border-[#F5B738]/60 space-y-2.5 text-xs"
          >
            <div className="font-black text-[#F5B738] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>Payment TID, Amount &amp; Raseed Screenshot Submit Karein</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={selectedBank}
                onChange={(e) => setSelectedBank(e.target.value)}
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
                placeholder="Enter TID (e.g. 42819038291)"
                className="px-3 py-2 rounded-lg bg-[#0C1017] border-2 border-[#F5B738]/70 text-[#F5B738] font-mono font-bold text-xs outline-none uppercase"
                required
              />
            </div>

            {/* Transaction Receipt Screenshot Upload */}
            <label className="cursor-pointer rounded-xl bg-[#0C1017] border border-dashed border-slate-700 hover:border-[#F5B738] p-2.5 flex items-center justify-between gap-2">
              <input
                type="file"
                accept="image/*"
                onChange={handleReceiptUpload}
                className="hidden"
              />
              {receiptUrl ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  {safeReceiptSrc ? (
                    <img
                      src={safeReceiptSrc}
                      onError={() => setReceiptImgFailed(true)}
                      alt="Payment Receipt"
                      className="w-10 h-10 object-cover rounded-lg border border-emerald-500/60 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg border border-emerald-500/60 bg-emerald-950/50 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    </div>
                  )}
                  <span className="text-[11px] font-bold text-emerald-400 truncate">
                    ✓ Transaction Screenshot Attached (Tap to change)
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
                      ? 'Uploading Receipt Screenshot...'
                      : 'Upload Payment Screenshot / Raseed (Recommended)'}
                  </span>
                </div>
              )}
              <Upload className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </label>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <a
                href={`https://wa.me/923105524225?text=${encodeURIComponent(
                  `Assalam-o-Alaikum Admin, I sent Rs. ${amountInput} payment for ${selectedPkg?.name || 'Plan'}. Name: ${authSession.name}, Phone: ${authSession.phone}, TID: ${tidInput}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-lg bg-emerald-600/20 border border-emerald-500/50 text-emerald-300 font-bold text-xs flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Send Receipt on WhatsApp</span>
              </a>

              <button
                type="submit"
                disabled={isSubmitting || isUploadingReceipt || !tidInput.trim()}
                className="boss-flat-btn px-4 py-2 rounded-lg bg-[#F5B738] hover:bg-amber-400 text-black font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit TID &amp; Activate</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
