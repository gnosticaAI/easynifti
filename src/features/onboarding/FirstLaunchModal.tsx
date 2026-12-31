import { ModalDialog } from "@/components/ModalDialog";
import { Button } from "@/components/ui/button";
import { PRODUCT_NAME } from "@/core/config";
import type { AppLanguage } from "@/core/dicom/types";
import { useAppStore } from "@/stores/appStore";
import { Check } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

export function FirstLaunchModal() {
  const { t, i18n } = useTranslation();
  const settings = useAppStore((s) => s.settings);
  const settingsLoaded = useAppStore((s) => s.settingsLoaded);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const [choice, setChoice] = useState<AppLanguage>("en");

  const open = settingsLoaded && !settings.onboardingCompleted;

  const handleSelect = (lang: AppLanguage) => {
    setChoice(lang);
    void i18n.changeLanguage(lang);
  };

  const handleContinue = () => {
    void completeOnboarding(choice);
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {}}
      dismissible={false}
      title={t("onboarding.title")}
      size="sm"
    >
      <div className="flex flex-col items-center text-center">
        <div className="mb-1 text-2xl font-bold tracking-tight text-[var(--brand-primary)]">
          {PRODUCT_NAME}
        </div>
        <p className="mb-6 text-xs leading-relaxed text-[var(--text-secondary)]">
          {t("onboarding.subtitle")}
        </p>

        <fieldset className="grid w-full grid-cols-2 gap-3 border-0 p-0">
          <legend className="visually-hidden">Language</legend>
          {(
            [
              { code: "en", label: "English", sub: "Default" },
              { code: "tr", label: "Türkçe", sub: "Turkish" },
            ] as const
          ).map((item) => {
            const active = choice === item.code;
            return (
              <button
                key={item.code}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelect(item.code)}
                className={`relative flex cursor-pointer flex-col items-start rounded-2xl border p-4 text-left transition-colors ${
                  active
                    ? "border-[var(--brand-primary)] bg-[var(--brand-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]"
                }`}
              >
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {item.label}
                </span>
                <span className="mt-0.5 text-xs text-[var(--text-muted)]">{item.sub}</span>
                {active && (
                  <span className="absolute top-3 right-3 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </fieldset>

        <Button autoFocus size="lg" onClick={handleContinue} className="mt-6 w-full">
          {t("onboarding.continue")}
        </Button>
      </div>
    </ModalDialog>
  );
}
