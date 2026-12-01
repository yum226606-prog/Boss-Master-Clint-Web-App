import { useState, useEffect, useCallback } from 'react';

export type PWAInstallOutcome =
  | 'installed'
  | 'dismissed'
  | 'ios-manual'
  | 'manual';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __isAppInstalled?: boolean;
  }
}

export function isRunningInStandaloneWindow(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? window.__deferredInstallPrompt || null : null
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isRunningInStandaloneWindow());

  const isIOS =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  useEffect(() => {
    const syncStandaloneState = () => {
      if (isRunningInStandaloneWindow() || window.__isAppInstalled) {
        setIsInstalled(true);
      }
    };

    const syncGlobalPrompt = () => {
      if (window.__deferredInstallPrompt) {
        setDeferredPrompt(window.__deferredInstallPrompt);
      }
    };

    syncStandaloneState();
    syncGlobalPrompt();

    const beforeInstallHandler = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__deferredInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const promptReadyHandler = () => {
      syncGlobalPrompt();
    };

    const appInstalledHandler = () => {
      window.__deferredInstallPrompt = null;
      window.__isAppInstalled = true;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleDisplayModeChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        window.__isAppInstalled = true;
        setIsInstalled(true);
      }
    };

    window.addEventListener('beforeinstallprompt', beforeInstallHandler);
    window.addEventListener('boss-pwa-prompt-ready', promptReadyHandler);
    window.addEventListener('appinstalled', appInstalledHandler);
    window.addEventListener('boss-pwa-installed', appInstalledHandler);
    if (mediaQuery && typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleDisplayModeChange);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', beforeInstallHandler);
      window.removeEventListener('boss-pwa-prompt-ready', promptReadyHandler);
      window.removeEventListener('appinstalled', appInstalledHandler);
      window.removeEventListener('boss-pwa-installed', appInstalledHandler);
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleDisplayModeChange);
      }
    };
  }, []);

  const install = useCallback(async (): Promise<PWAInstallOutcome> => {
    const promptEvent =
      deferredPrompt ||
      (typeof window !== 'undefined' ? window.__deferredInstallPrompt || null : null);

    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        window.__deferredInstallPrompt = null;
        setDeferredPrompt(null);
        if (outcome === 'accepted') {
          window.__isAppInstalled = true;
          setIsInstalled(true);
          return 'installed';
        }
        return 'dismissed';
      } catch {
        window.__deferredInstallPrompt = null;
        setDeferredPrompt(null);
      }
    }

    if (isIOS) {
      return 'ios-manual';
    }

    return 'manual';
  }, [deferredPrompt, isIOS]);

  return {
    isInstalled,
    isInstallable: Boolean(deferredPrompt),
    hasDeferredPrompt: Boolean(deferredPrompt),
    isIOS,
    install,
  };
}
