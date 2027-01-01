import { listenForDroppedPaths, openExternalUrl } from "@/adapters/filesystem/bridge";
import gnosticaLogoAnimated from "@/assets/gnostica-logo-animated.svg";
import gnosticaLogo from "@/assets/gnostica-logo.svg";
import gnosticaSymbolAnimated from "@/assets/gnostica-symbol-animated.svg";
import { Button } from "@/components/ui/button";
import { APP_VERSION, PRODUCT_NAME, WEBSITE_URL } from "@/core/config";
import { FooterActionBar } from "@/features/conversion/FooterActionBar";
import { HelpModal } from "@/features/help/HelpModal";
import { DropZone } from "@/features/import/DropZone";
import { LegalDocsModal } from "@/features/legal/LegalDocsModal";
import { MetadataModal } from "@/features/metadata/MetadataModal";
import { FirstLaunchModal } from "@/features/onboarding/FirstLaunchModal";
import { PrivacyModal } from "@/features/privacy/PrivacyModal";
import { ControlsBar } from "@/features/series/ControlsBar";
import { SeriesTable } from "@/features/series/SeriesTable";
import { SettingsModal } from "@/features/settings/SettingsModal";
import { NiftiViewerModal } from "@/features/viewer/NiftiViewerModal";
import { useAppStore } from "@/stores/appStore";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Pause,
  RotateCcw,
  Settings,
  WifiOff,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

export function App() {
  const { t, i18n } = useTranslation();
  const settings = useAppStore((s) => s.settings);
  const series = useAppStore((s) => s.series);
  const isConverting = useAppStore((s) => s.isConverting);
  const isPaused = useAppStore((s) => s.isPaused);
  const headerToast = useAppStore((s) => s.headerToast);
  const dismissHeaderToast = useAppStore((s) => s.dismissHeaderToast);
  const startConversion = useAppStore((s) => s.startConversion);
  const initSettings = useAppStore((s) => s.initSettings);
  const importFromPaths = useAppStore((s) => s.importFromPaths);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const setHelpOpen = useAppStore((s) => s.setHelpOpen);
  const openLegalDoc = useAppStore((s) => s.openLegalDoc);

  const [toastHovered, setToastHovered] = useState(false);

  useEffect(() => {
    void initSettings();
  }, [initSettings]);

  useEffect(() => {
    void i18n.changeLanguage(settings.language);
    document.documentElement.lang = settings.language;
    document.title = PRODUCT_NAME;
  }, [settings.language, i18n]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const resolved =
        settings.theme === "system" ? (media.matches ? "dark" : "light") : settings.theme;
      document.documentElement.dataset.theme = resolved;
    };
    applyTheme();
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [settings.theme]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listenForDroppedPaths((paths) => {
      void importFromPaths(paths);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [importFromPaths]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isConverting) {
        e.preventDefault();
        e.returnValue = t("footer.activeConversionWarning");
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isConverting, t]);

  // Auto-dismiss centered header completion toast after 3 seconds (paused on hover)
  useEffect(() => {
    if (!headerToast || toastHovered) return;
    const timer = window.setTimeout(() => {
      dismissHeaderToast();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [headerToast, toastHovered, dismissHeaderToast]);

  return (
    <div className="flex h-full flex-col bg-[var(--surface-bg)] text-[var(--text-primary)]">
      {/* Header with pixel-matched animated icon->logo hover reveal + centered pill toast */}
      <header className="relative flex shrink-0 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] px-6 py-3">
        <div className="group flex cursor-default items-center gap-2.5 select-none">
          {/* Both SVGs have viewBox height 739; exact same h-7 (28px) locks the G icon 1:1 */}
          <div className="relative flex h-7 w-[28.22px] items-center overflow-hidden transition-[width] duration-300 ease-out group-hover:w-[156px]">
            <img
              src={gnosticaSymbolAnimated}
              alt="Gnostica AI"
              className="gnostica-brand-logo absolute left-0 top-0 h-7 w-auto max-w-none transition-opacity duration-200 group-hover:opacity-0"
            />
            <img
              src={gnosticaLogoAnimated}
              alt="Gnostica AI"
              className="gnostica-brand-logo absolute left-0 top-0 h-7 w-auto max-w-none opacity-0 transition-opacity duration-250 group-hover:opacity-100"
            />
          </div>
          <span
            className="h-4 w-px bg-[var(--border-strong)] transition-transform duration-300 group-hover:-translate-x-1"
            aria-hidden="true"
          />
          <h1 className="text-sm font-bold tracking-tight text-[var(--text-primary)] transition-transform duration-300 ease-out group-hover:-translate-x-1.5">
            {PRODUCT_NAME}
          </h1>
        </div>

        {/* Centered floating rounded-full toast in Header (ZERO layout shift) */}
        {isConverting && isPaused && (
          <output
            aria-live="polite"
            className="pointer-events-auto absolute left-1/2 top-1/2 z-20 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border border-[var(--brand-primary)]/40 bg-[var(--brand-soft)] px-3.5 py-1 text-xs font-medium text-[var(--brand-ink)] shadow-sm"
          >
            <Pause className="h-3.5 w-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>{t("footer.pausedNotice")}</span>
          </output>
        )}

        {!isConverting && headerToast && (
          <output
            aria-live="polite"
            onMouseEnter={() => setToastHovered(true)}
            onMouseLeave={() => setToastHovered(false)}
            className={`pointer-events-auto absolute left-1/2 top-1/2 z-20 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border py-1 pl-3.5 pr-2 text-xs font-medium shadow-md transition-opacity ${
              headerToast.variant === "warning"
                ? "border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] text-[var(--status-warning)]"
                : "border-[var(--brand-primary)]/40 bg-[var(--brand-soft)] text-[var(--brand-ink)]"
            }`}
          >
            {headerToast.variant === "warning" ? (
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
            )}
            <span className="whitespace-nowrap">
              {headerToast.summary.cancelled > 0
                ? t("footer.batchCancelled", {
                    succeeded: headerToast.summary.succeeded,
                    cancelled: headerToast.summary.cancelled,
                    failed: headerToast.summary.failed,
                  })
                : t("footer.batchSummary", {
                    succeeded: headerToast.summary.succeeded,
                    failed: headerToast.summary.failed,
                    skipped: headerToast.summary.skipped,
                  })}
            </span>
            {headerToast.summary.failed > 0 && (
              <button
                type="button"
                onClick={() => {
                  dismissHeaderToast();
                  void startConversion(true);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:underline"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                {t("footer.retryFailed", { count: headerToast.summary.failed })}
              </button>
            )}
            <button
              type="button"
              onClick={dismissHeaderToast}
              aria-label={t("common.close")}
              className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full hover:bg-black/10"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </output>
        )}

        <div className="flex items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
            <WifiOff className="h-3 w-3 text-[var(--brand-primary)]" aria-hidden="true" />
            {t("app.offlineBadge")}
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setHelpOpen(true)}
            aria-label={t("help.title")}
            title={t("help.title")}
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSettingsOpen(true)}
            aria-label={t("settings.title")}
            title={t("settings.title")}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </header>

      {/* Main single-screen workspace */}
      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-3 px-6 py-4">
        <DropZone />

        {series.length > 0 && (
          <>
            <ControlsBar />
            <SeriesTable />
            <FooterActionBar />
          </>
        )}
      </main>

      {/* Footer: Left = Alert icon + Research use only + Privacy/Security/License menu | Right = Product - Version - Powered by clickable Gnostica logo */}
      <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-6 py-2 text-[11px] text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
            <AlertTriangle
              className="h-3.5 w-3.5 text-[var(--status-warning)]"
              aria-hidden="true"
            />
            {t("app.researchUseOnly")}
          </span>
          <span aria-hidden="true" className="text-[var(--border-strong)]">
            |
          </span>
          <nav aria-label={t("legal.modalTitle")} className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => openLegalDoc("privacy")}
              className="cursor-pointer font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--brand-primary)] hover:underline"
            >
              {t("legal.privacyTab")}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => openLegalDoc("security")}
              className="cursor-pointer font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--brand-primary)] hover:underline"
            >
              {t("legal.securityTab")}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => openLegalDoc("license")}
              className="cursor-pointer font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--brand-primary)] hover:underline"
            >
              {t("legal.licenseTab")}
            </button>
          </nav>
        </div>

        <span className="inline-flex items-center gap-2">
          <span className="font-semibold text-[var(--text-secondary)]">{PRODUCT_NAME}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">v{APP_VERSION}</span>
          <span aria-hidden="true">·</span>
          <span>{t("app.poweredBy")}</span>
          <button
            type="button"
            onClick={() => void openExternalUrl(WEBSITE_URL)}
            aria-label="Visit Gnostica AI"
            className="inline-flex cursor-pointer items-center rounded-full px-1 py-0.5 transition-opacity hover:opacity-80"
          >
            <img
              src={gnosticaLogo}
              alt="Gnostica AI"
              className="gnostica-brand-logo h-3.5 w-auto"
            />
          </button>
        </span>
      </footer>

      {/* Native <dialog> Modals */}
      <FirstLaunchModal />
      <MetadataModal />
      <PrivacyModal />
      <NiftiViewerModal />
      <SettingsModal />
      <HelpModal />
      <LegalDocsModal />
    </div>
  );
}
