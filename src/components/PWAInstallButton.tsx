import React, { useState } from 'react';
import { Download, ExternalLink, MonitorSmartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const isInIframe =
    typeof window !== 'undefined' && window.self !== window.top;
  const currentUrl =
    typeof window !== 'undefined' ? window.location.origin + '/' : '/';

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'header'
      ? 'inline-flex items-center gap-1.5 px-3 py-2 bg-sky-700/70 hover:bg-sky-700 text-white border border-sky-400/40 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-sky-200 text-sky-800 text-xs font-medium rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      <button type="button" onClick={() => void handleAction()} className={buttonClasses}>
        {isInstallable ? (
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <MonitorSmartphone className="w-3.5 h-3.5" aria-hidden="true" />
        )}
        <span>{isInstallable ? 'Install App' : isIOS ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 text-left"
        >
          <div className="bg-white border border-sky-200 rounded-xl max-w-lg w-full p-6 space-y-5 shadow-xl text-slate-900">
            <div className="flex items-start justify-between gap-4 border-b border-sky-100 pb-4">
              <div>
                <h2
                  id="pwa-install-guide-title"
                  className="font-display text-lg font-semibold text-slate-900"
                >
                  Install Bestower Private School Portal
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Put Bestower directly on your Android phone or Windows PC like a normal app.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {isInIframe && (
              <div className="bg-sky-50 border border-sky-300 rounded-lg p-4 space-y-3">
                <p className="text-xs sm:text-sm font-semibold text-sky-950">
                  Step 1: Open outside the preview box first
                </p>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Your browser cannot install an app while it is inside this preview window. Click the button below to open it in its own full browser tab, then click <strong>Install App</strong> again!
                </p>
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-sky-600 text-white text-xs font-semibold rounded-lg hover:bg-sky-700 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open in Full Browser Tab to Install</span>
                </a>
              </div>
            )}

            {isIOS ? (
              <div className="space-y-2 text-sm text-slate-700 leading-relaxed">
                <p className="font-semibold text-slate-900">Install on iPhone or iPad (Safari)</p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm">
                  <li>Open this portal directly in Safari (outside preview frames).</li>
                  <li>
                    Tap the <strong>Share</strong> button in the Safari toolbar.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                  <p className="font-semibold text-slate-900">
                    Step 2: Install on Android Phone or Windows PC (Free)
                  </p>
                  <p>
                    In the full Chrome or Microsoft Edge tab, click <strong>Install App</strong> in the top bar (or open your browser menu <strong>⋮ → Install Bestower Private School Portal / Add to Home screen</strong>).
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                  <p className="font-semibold text-slate-900">
                    Optional: Google Play Store &amp; Microsoft Store
                  </p>
                  <p>
                    To list it inside the Play Store or Microsoft Store, first publish this project to a public host (such as Firebase Hosting or Netlify) so crawlers are not blocked by the preview check, then enter that public URL on <strong>PWABuilder.com</strong>.
                  </p>
                  <div className="pt-1">
                    <a
                      href="/manifest.webmanifest"
                      download="manifest.webmanifest"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 underline underline-offset-4"
                    >
                      Download manifest.webmanifest
                    </a>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 bg-sky-600 text-white text-xs font-medium rounded-lg hover:bg-sky-700 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
