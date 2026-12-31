import { CheckCircle2, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  checkForAppUpdates,
  openExternalUrl,
  type UpdateCheckResponse,
} from "@/adapters/filesystem/bridge";
import gnosticaLogoAnimated from "@/assets/gnostica-logo-animated.svg";
import { ModalDialog } from "@/components/ModalDialog";
import { Button } from "@/components/ui/button";
import {
  APP_VERSION,
  BRAND_TAGLINE,
  CONTACT_EMAIL,
  REPO_URL,
  WEBSITE_URL,
  withSource,
} from "@/core/config";
import type { AppLanguage, ThemePreference } from "@/core/dicom/types";
import { useAppStore } from "@/stores/appStore";

const CREDITS = [
  { name: "dcm2niix (@niivue/dcm2niix)", license: "BSD-2-Clause" },
  { name: "NiiVue (@niivue/niivue)", license: "BSD-2-Clause" },
  { name: "dicom-parser", license: "MIT" },
  { name: "Tauri 2", license: "MIT / Apache-2.0" },
  { name: "React, Vite, Tailwind CSS, shadcn/ui, Zustand, i18next, fflate, Lucide", license: "MIT / ISC" },
];

export function SettingsModal() {
  const { t } = useTranslation();
  const open = useAppStore((s) => s.settingsOpen);
  const setOpen = useAppStore((s) => s.setSettingsOpen);
  const settings = useAppStore((s) => s.settings);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const setTheme = useAppStore((s) => s.setTheme);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResponse | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateError(null);
    setUpdateResult(null);
    try {
      const res = await checkForAppUpdates();
      setUpdateResult(res);
    } catch {
      setUpdateError(t("settings.updateOfflineError"));
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => setOpen(false)}
      title={t("settings.title")}
      size="md"
      footer={
        <div className="flex w-full justify-end">
          <Button onClick={() => setOpen(false)}>{t("settings.close")}</Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Language & Appearance */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              {t("settings.language")}
            </span>
            <div
              role="radiogroup"
              aria-label={t("settings.language")}
              className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5"
            >
              {(
                [
                  { id: "en", label: "English" },
                  { id: "tr", label: "Türkçe" },
                ] as Array<{ id: AppLanguage; label: string }>
              ).map((opt) => {
                const active = settings.language === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => void setLanguage(opt.id)}
                    className={`cursor-pointer rounded-full py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[var(--brand-primary)] text-[var(--brand-on-primary)] shadow-xs"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              {t("settings.theme")}
            </span>
            <div
              role="radiogroup"
              aria-label={t("settings.theme")}
              className="grid grid-cols-3 gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5"
            >
              {(
                [
                  { id: "light", label: t("settings.themeLight") },
                  { id: "dark", label: t("settings.themeDark") },
                  { id: "system", label: t("settings.themeSystem") },
                ] as Array<{ id: ThemePreference; label: string }>
              ).map((opt) => {
                const active = settings.theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => void setTheme(opt.id)}
                    className={`cursor-pointer rounded-full py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[var(--brand-primary)] text-[var(--brand-on-primary)] shadow-xs"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Manual Update Check */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t("settings.updatesTitle")}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {t("settings.updatesDesc")}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={checkingUpdate}
              onClick={() => void handleCheckUpdates()}
              className="shrink-0"
            >
              {checkingUpdate ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {checkingUpdate ? t("settings.checking") : t("settings.checkUpdates")}
            </Button>
          </div>

          {updateError && (
            <p role="status" className="mt-3 text-xs font-medium text-[var(--status-warning)]">
              {updateError}
            </p>
          )}

          {updateResult && (
            <div role="status" className="mt-3 rounded-xl bg-[var(--surface-card)] p-3 text-xs">
              {updateResult.hasUpdate ? (
                <div className="space-y-2">
                  <p className="font-semibold text-[var(--brand-primary)]">
                    {t("settings.updateAvailable", {
                      latest: updateResult.latestVersion,
                      current: updateResult.currentVersion,
                    })}
                  </p>
                  {updateResult.releaseNotes && (
                    <p className="max-h-24 overflow-y-auto whitespace-pre-wrap text-[11px] text-[var(--text-secondary)]">
                      {updateResult.releaseNotes}
                    </p>
                  )}
                  <Button
                    size="sm"
                    onClick={() => void openExternalUrl(withSource(updateResult.releaseUrl))}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("settings.downloadUpdate")}
                  </Button>
                </div>
              ) : (
                <p className="inline-flex items-center gap-1.5 font-medium text-[var(--brand-primary)]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("settings.upToDate", { version: updateResult.currentVersion })}
                </p>
              )}
            </div>
          )}
        </section>

        {/* About, Links & Privacy Statement */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("settings.aboutTitle")}
          </h2>

          <dl className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 text-xs">
            <div>
              <dt className="text-[var(--text-muted)]">{t("settings.version")}</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">
                v{APP_VERSION}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{t("settings.license")}</dt>
              <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">Apache-2.0</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{t("settings.website")}</dt>
              <dd className="mt-0.5">
                <button
                  type="button"
                  onClick={() => void openExternalUrl(WEBSITE_URL)}
                  className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--brand-primary)] hover:underline"
                >
                  gnostica.ai
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </button>
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{t("settings.contact")}</dt>
              <dd className="mt-0.5">
                <button
                  type="button"
                  onClick={() => void openExternalUrl(`mailto:${CONTACT_EMAIL}`)}
                  className="cursor-pointer font-medium text-[var(--brand-primary)] hover:underline"
                >
                  {CONTACT_EMAIL}
                </button>
              </dd>
            </div>
            <div className="col-span-2 pt-1">
              <dt className="text-[var(--text-muted)]">{t("settings.sourceCode")}</dt>
              <dd className="mt-0.5">
                <button
                  type="button"
                  onClick={() => void openExternalUrl(REPO_URL)}
                  className="inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] font-medium text-[var(--brand-primary)] hover:underline"
                >
                  github.com/gnosticaAI/easynifti
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </button>
              </dd>
            </div>
          </dl>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {t("settings.privacyStatement")}
          </p>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            {t("settings.researchStatement")}
          </p>
        </section>

        {/* Third-party credits */}
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("settings.creditsTitle")}
          </h2>
          <ul className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] text-xs">
            {CREDITS.map((c) => (
              <li key={c.name} className="flex items-center justify-between gap-2 px-3.5 py-2">
                <span className="font-medium text-[var(--text-primary)]">{c.name}</span>
                <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                  {c.license}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Centered Gnostica Animated Logo + Tagline at bottom */}
        <div className="flex flex-col items-center justify-center border-t border-[var(--border-subtle)] pt-5 pb-1 text-center">
          <img
            src={gnosticaLogoAnimated}
            alt="Gnostica AI"
            className="gnostica-brand-logo h-9 w-auto"
          />
          <p className="mt-2 text-xs font-medium tracking-wide text-[var(--text-secondary)]">
            {BRAND_TAGLINE}
          </p>
        </div>
      </div>
    </ModalDialog>
  );
}
