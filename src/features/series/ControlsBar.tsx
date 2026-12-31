import { ShieldCheck } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { OutputFormat } from "@/core/dicom/types";
import { useAppStore } from "@/stores/appStore";

export function ControlsBar() {
  const { t } = useTranslation();
  const settings = useAppStore((s) => s.settings);
  const isConverting = useAppStore((s) => s.isConverting);
  const setIncludeSex = useAppStore((s) => s.setIncludeSex);
  const setIncludeAge = useAppStore((s) => s.setIncludeAge);
  const setOutputFormat = useAppStore((s) => s.setOutputFormat);
  const setPrivacyDialogOpen = useAppStore((s) => s.setPrivacyDialogOpen);

  const sexId = useId();
  const ageId = useId();
  const formats: OutputFormat[] = ["nii.gz", "nii"];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2.5">
      {/* Filename demographic switches + global batch privacy */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {t("controls.includeInFilenames")}
        </span>

        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 py-1 pl-3 pr-1.5">
          <label
            htmlFor={sexId}
            className="cursor-pointer text-xs font-medium text-[var(--text-primary)]"
          >
            {t("controls.sex")}
          </label>
          <Switch
            id={sexId}
            checked={settings.includeSex}
            disabled={isConverting}
            onCheckedChange={(v) => void setIncludeSex(v)}
          />
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 py-1 pl-3 pr-1.5">
          <label
            htmlFor={ageId}
            className="cursor-pointer text-xs font-medium text-[var(--text-primary)]"
          >
            {t("controls.age")}
          </label>
          <Switch
            id={ageId}
            checked={settings.includeAge}
            disabled={isConverting}
            onCheckedChange={(v) => void setIncludeAge(v)}
          />
        </div>

        <span
          className="hidden h-4 w-px bg-[var(--border-subtle)] sm:inline-block"
          aria-hidden="true"
        />

        <Button
          variant="secondary"
          size="sm"
          disabled={isConverting}
          onClick={() => setPrivacyDialogOpen(true)}
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>{t("controls.privacyButton")}:</span>
          <span className="font-bold text-[var(--brand-primary)]">
            {settings.headerPrivacyMode === "strict"
              ? t("controls.privacyStrict")
              : t("controls.privacyTechnical")}
          </span>
        </Button>
      </div>

      {/* Output format segmented pill control (active = brand teal bg + crisp white text) */}
      <div className="flex items-center gap-2">
        <span className="sr-only">{t("controls.outputFormat")}</span>
        <div
          role="radiogroup"
          aria-label={t("controls.outputFormat")}
          className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5"
        >
          {formats.map((fmt) => {
            const active = settings.outputFormat === fmt;
            return (
              <button
                key={fmt}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={isConverting}
                onClick={() => void setOutputFormat(fmt)}
                className={`min-h-7 cursor-pointer rounded-full px-3.5 py-1 font-mono text-xs font-semibold transition-colors disabled:opacity-50 ${
                  active
                    ? "bg-[var(--brand-primary)] text-[var(--brand-on-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                .{fmt}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
