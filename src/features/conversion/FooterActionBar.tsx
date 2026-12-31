import { ExternalLink, FolderOutput, Pause, Play, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isTauriRuntime, openOutputFolder } from "@/adapters/filesystem/bridge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppStore } from "@/stores/appStore";

export function FooterActionBar() {
  const { t } = useTranslation();
  const series = useAppStore((s) => s.series);
  const outputDir = useAppStore((s) => s.outputDir);
  const outputDirError = useAppStore((s) => s.outputDirError);
  const outputFolderFlashNonce = useAppStore((s) => s.outputFolderFlashNonce);
  const isConverting = useAppStore((s) => s.isConverting);
  const isPaused = useAppStore((s) => s.isPaused);

  const browseOutputFolder = useAppStore((s) => s.browseOutputFolder);
  const startConversion = useAppStore((s) => s.startConversion);
  const pauseConversion = useAppStore((s) => s.pauseConversion);
  const resumeConversion = useAppStore((s) => s.resumeConversion);
  const cancelConversion = useAppStore((s) => s.cancelConversion);

  const selectedConvertibleCount = series.filter((s) => s.convertible && s.selected).length;

  const handleBrowseOutput = () => {
    if (isTauriRuntime()) {
      void browseOutputFolder();
    } else {
      useAppStore.setState({ outputDir: "/browser-preview-output", outputDirError: null });
    }
  };

  // Show error directly inside placeholder (ZERO layout shift)
  const resolvedErrorPlaceholder = outputDirError
    ? outputDirError.startsWith("footer.")
      ? t(outputDirError)
      : outputDirError
    : null;
  const showingErrorPlaceholder = Boolean(resolvedErrorPlaceholder && !outputDir);

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {/* Output folder * label + fixed small Open folder button right beside it */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="output-folder-display"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t("footer.outputFolderLabel")}{" "}
              <span className="text-[var(--status-danger)]">*</span>
            </label>
            <Button
              variant="ghost"
              size="sm"
              disabled={!outputDir || !isTauriRuntime()}
              onClick={() => void openOutputFolder()}
              className="h-6 min-h-0 px-2.5 py-0 text-[11px] font-medium text-[var(--brand-primary)] disabled:text-[var(--text-muted)]"
            >
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              {t("footer.openFolder")}
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <div
              key={`out-wrap-${outputFolderFlashNonce}`}
              className={`relative flex min-w-0 flex-1 items-center rounded-full ${
                outputFolderFlashNonce > 0 && !outputDir ? "animate-danger-flash" : ""
              }`}
            >
              <FolderOutput
                className={`pointer-events-none absolute left-3.5 h-4 w-4 ${
                  showingErrorPlaceholder
                    ? "text-[var(--status-danger)]"
                    : "text-[var(--text-muted)]"
                }`}
                aria-hidden="true"
              />
              <Input
                id="output-folder-display"
                readOnly
                value={outputDir ?? ""}
                placeholder={resolvedErrorPlaceholder ?? t("footer.outputFolderPlaceholder")}
                onClick={handleBrowseOutput}
                aria-invalid={showingErrorPlaceholder || undefined}
                className={`cursor-pointer truncate bg-[var(--surface-subtle)] pl-10 font-mono text-xs placeholder:font-sans ${
                  showingErrorPlaceholder
                    ? "placeholder:font-medium placeholder:text-[var(--status-danger)]"
                    : ""
                }`}
              />
            </div>
            <Button variant="outline" disabled={isConverting} onClick={handleBrowseOutput}>
              {t("footer.browse")}
            </Button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:pt-6">
          {isConverting ? (
            <>
              <Button
                variant="outline"
                size="lg"
                onClick={isPaused ? resumeConversion : pauseConversion}
              >
                {isPaused ? (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    {t("footer.resume")}
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("footer.pause")}
                  </>
                )}
              </Button>
              <Button variant="destructive" size="lg" onClick={cancelConversion}>
                <X className="h-4 w-4" aria-hidden="true" />
                {t("footer.cancel")}
              </Button>
            </>
          ) : (
            <Button
              size="lg"
              disabled={selectedConvertibleCount === 0}
              onClick={() => void startConversion(false)}
              className="w-full sm:w-auto"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              {t("footer.startConvert", { count: selectedConvertibleCount })}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
