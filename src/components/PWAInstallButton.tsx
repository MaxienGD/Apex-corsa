import React, { useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <div className="flex items-center justify-between gap-2 rounded border border-orange-400/40 bg-orange-500/10 px-3 py-2 sm:col-span-3">
        <div className="min-w-0 leading-tight">
          <div className="text-[10px] uppercase tracking-wider text-orange-300">Install App</div>
          <div className="text-xs font-semibold text-white truncate">Play Apex Corsa fullscreen from your home screen</div>
        </div>
        <button
          type="button"
          onClick={() => void install()}
          className="h-7 px-3 rounded bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-[11px] uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          Install
        </button>
      </div>
    );
  }

  if (isIOS) {
    return (
      <>
        <div className="flex items-center justify-between gap-2 rounded border border-white/15 bg-white/[0.03] px-3 py-2 sm:col-span-3">
          <div className="min-w-0 leading-tight">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Install App</div>
            <div className="text-xs font-semibold text-white truncate">Add Apex Corsa to your iPhone or iPad</div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="h-7 px-2.5 rounded border border-white/20 bg-white/[0.08] hover:bg-white/[0.16] text-[11px] font-display font-bold uppercase tracking-wider text-white flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            iOS Guide
          </button>
        </div>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 pointer-events-auto">
            <div className="w-full max-w-sm rounded-lg border border-white/15 bg-[#0f141e] p-5 shadow-2xl text-slate-100">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="font-display italic font-bold text-base uppercase tracking-wider text-white">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="w-7 h-7 rounded border border-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                1. Tap the <strong className="text-white">Share</strong> button in Safari&apos;s toolbar.<br />
                2. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.<br />
                3. Launch <strong className="text-white">Apex Corsa</strong> from your home screen.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full h-8 rounded bg-white text-slate-950 font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
