import { AlertTriangle, RotateCcw, ShieldCheck } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ModalDialog } from "@/components/ModalDialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { HeaderPrivacyMode } from "@/core/dicom/types";
import { useAppStore } from "@/stores/appStore";

export function PrivacyModal() {
  const { t } = useTranslation();
  const open = useAppStore((s) => s.privacyDialogOpen);
  const setOpen = useAppStore((s) => s.setPrivacyDialogOpen);
  const settings = useAppStore((s) => s.settings);
  const setHeaderPrivacyMode = useAppStore((s) => s.setHeaderPrivacyMode);
  const setIncludeSex = useAppStore((s) => s.setIncludeSex);
  const setIncludeAge = useAppStore((s) => s.setIncludeAge);
  const resetPrivacyDefaults = useAppStore((s) => s.resetPrivacyDefaults);

  const sexId = useId();
  const ageId = useId();

  const modes: Array<{ id: HeaderPrivacyMode; title: string; desc: string }> = [
    {
      id: "strict",
      title: t("privacy.strictTitle"),
      desc: t("privacy.strictDesc"),
    },
    {
      id: "keep_technical",
      title: t("privacy.technicalTitle"),
      desc: t("privacy.technicalDesc"),
    },
  ];

  return (
    <ModalDialog
      open={open}
      onClose={() => setOpen(false)}
      title={t("privacy.title")}
      subtitle={t("privacy.subtitle")}
      size="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={() => void resetPrivacyDefaults()}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t("privacy.resetDefaults")}
          </Button>
          <Button onClick={() => setOpen(false)}>{t("privacy.done")}</Button>
        </>
      }
    >
      <div className="space-y-5">
        <section>
          <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("privacy.headerSectionTitle")}
          </h2>
          <div
            className="space-y-2.5"
            role="radiogroup"
            aria-label={t("privacy.headerSectionTitle")}
          >
            {modes.map((m) => {
              const active = settings.headerPrivacyMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => void setHeaderPrivacyMode(m.id)}
                  className={`flex w-full cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                    active
                      ? "border-[var(--brand-primary)] bg-[var(--brand-soft)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <ShieldCheck
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      active ? "text-[var(--brand-primary)]" : "text-[var(--text-muted)]"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {m.title}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {m.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("privacy.filenameSectionTitle")}
          </h2>
          <p className="mb-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            {t("privacy.filenameDesc")}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex items-center justify-between rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] py-2 pl-4 pr-3 text-xs font-medium text-[var(--text-primary)]">
              <label htmlFor={sexId} className="cursor-pointer">
                {t("controls.sex")}
              </label>
              <Switch
                id={sexId}
                checked={settings.includeSex}
                onCheckedChange={(v) => void setIncludeSex(v)}
              />
            </div>
            <div className="flex items-center justify-between rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] py-2 pl-4 pr-3 text-xs font-medium text-[var(--text-primary)]">
              <label htmlFor={ageId} className="cursor-pointer">
                {t("controls.age")}
              </label>
              <Switch
                id={ageId}
                checked={settings.includeAge}
                onCheckedChange={(v) => void setIncludeAge(v)}
              />
            </div>
          </div>
          <p className="mt-2.5 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {t("privacy.excludedSummary")}
          </p>
        </section>

        <section className="rounded-2xl border border-[var(--status-warning)]/35 bg-[var(--status-warning-bg)] p-3.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-xs font-semibold text-[var(--status-warning)]">
                {t("privacy.limitationsTitle")}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {t("privacy.limitationsBody")}
              </p>
            </div>
          </div>
        </section>
      </div>
    </ModalDialog>
  );
}
