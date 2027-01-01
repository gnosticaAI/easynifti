import { isTauriRuntime, revealItemInFolder } from "@/adapters/filesystem/bridge";
import { ModalDialog } from "@/components/ModalDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { DicomSeriesItem } from "@/core/dicom/types";
import { useAppStore } from "@/stores/appStore";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FolderOpen,
  Info,
  Loader2,
  RotateCcw,
  Slash,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

function buildSubline(
  item: DicomSeriesItem,
  t: (k: string, opts?: Record<string, unknown>) => string,
): string {
  const parts: string[] = [item.classification.modality];
  if (item.classification.sequence) parts.push(item.classification.sequence);
  if (item.classification.acquisition) parts.push(item.classification.acquisition);
  if (item.classification.region) parts.push(item.classification.region);
  if (item.numberOfFrames && item.numberOfFrames > 1) {
    parts.push(t("table.frames", { count: item.numberOfFrames }));
  } else {
    parts.push(t("table.slices", { count: item.instanceCount }));
  }
  if (item.rows && item.columns) {
    parts.push(`${item.rows}×${item.columns}`);
  }
  if (item.fieldStrength) {
    parts.push(`${item.fieldStrength}T`);
  }
  return parts.join(" · ");
}

export function SeriesTable() {
  const { t } = useTranslation();
  const series = useAppStore((s) => s.series);
  const outputFormat = useAppStore((s) => s.settings.outputFormat);
  const isConverting = useAppStore((s) => s.isConverting);
  const toggleSeriesSelection = useAppStore((s) => s.toggleSeriesSelection);
  const selectAllConvertible = useAppStore((s) => s.selectAllConvertible);
  const deselectAll = useAppStore((s) => s.deselectAll);
  const setSeriesCustomName = useAppStore((s) => s.setSeriesCustomName);
  const resetSeriesName = useAppStore((s) => s.resetSeriesName);
  const openMetadataInspector = useAppStore((s) => s.openMetadataInspector);
  const openPreview = useAppStore((s) => s.openPreview);
  const startConversion = useAppStore((s) => s.startConversion);

  const [errorDetailItem, setErrorDetailItem] = useState<DicomSeriesItem | null>(null);

  const convertibleSeries = series.filter((s) => s.convertible);
  const selectedCount = convertibleSeries.filter((s) => s.selected).length;
  const allSelected = convertibleSeries.length > 0 && selectedCount === convertibleSeries.length;

  const handleToggleAll = () => {
    if (allSelected) {
      deselectAll();
    } else {
      selectAllConvertible();
    }
  };

  const handleShowFolder = (item: DicomSeriesItem) => {
    const targetPath =
      item.status === "completed" && item.artifacts[0]?.path
        ? item.artifacts[0].path
        : item.representativeFile.path;
    if (targetPath && isTauriRuntime()) {
      void revealItemInFolder(targetPath);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="visually-hidden">{t("table.caption")}</caption>
          <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
            <tr>
              <th scope="col" className="w-11 py-2.5 pl-4 pr-2">
                <Checkbox
                  checked={allSelected}
                  disabled={isConverting || convertibleSeries.length === 0}
                  onCheckedChange={handleToggleAll}
                  aria-label={t("table.selectAll")}
                />
              </th>
              <th scope="col" className="py-2.5 px-2">
                {t("table.colSeries")}
              </th>
              <th scope="col" className="w-24 py-2.5 px-2 text-center">
                {t("table.colMetadata")}
              </th>
              <th scope="col" className="w-52 py-2.5 pl-2 pr-4 text-right">
                {t("table.colStatus")}
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--border-subtle)]">
            {series.map((item) => {
              const rowCompleted = item.status === "completed";
              const rowFailed = item.status === "failed";
              const rowBusy = item.status === "converting" || item.status === "saving";
              const rowBg = rowCompleted
                ? "bg-[var(--brand-soft)]/50"
                : rowFailed
                  ? "bg-[var(--status-danger-bg)]/45"
                  : !item.convertible
                    ? "opacity-65"
                    : "hover:bg-[var(--surface-subtle)]/50";

              return (
                <tr key={item.id} className={`transition-colors ${rowBg}`}>
                  <td className="py-3.5 pl-4 pr-2 align-top">
                    <Checkbox
                      checked={item.selected}
                      disabled={!item.convertible || isConverting}
                      onCheckedChange={() => toggleSeriesSelection(item.id)}
                      aria-label={t("table.selectRow", { name: item.outputName })}
                      className="mt-1.5"
                    />
                  </td>

                  {/* Editable filename + Show folder + compact sequence info */}
                  <td className="py-2.5 px-2 align-top">
                    <div className="flex items-center gap-1.5">
                      <div className="relative flex flex-1 items-center">
                        <Input
                          value={item.outputName}
                          disabled={!item.convertible || isConverting}
                          onChange={(e) => setSeriesCustomName(item.id, e.target.value)}
                          aria-label={t("table.colSeries")}
                          spellCheck={false}
                          className="h-8 border-transparent bg-transparent pr-16 font-mono text-[13px] font-medium shadow-none hover:border-[var(--border-subtle)] focus-visible:bg-[var(--surface-card)]"
                        />
                        <span className="pointer-events-none absolute right-3 font-mono text-xs text-[var(--text-muted)]">
                          .{outputFormat}
                        </span>
                      </div>

                      {isTauriRuntime() && (
                        <Button
                          variant="ghost"
                          size="iconSm"
                          onClick={() => handleShowFolder(item)}
                          aria-label={`${t("table.showFolder")} — ${item.outputName}`}
                          title={t("table.showFolder")}
                          className="shrink-0"
                        >
                          <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}

                      {item.isCustomName && !isConverting && (
                        <Button
                          variant="ghost"
                          size="iconSm"
                          onClick={() => resetSeriesName(item.id)}
                          aria-label={t("table.resetName")}
                          title={t("table.resetName")}
                          className="shrink-0"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-3 text-xs text-[var(--text-secondary)]">
                      <span>{buildSubline(item, t)}</span>
                      {item.artifacts.length > 1 && (
                        <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--brand-ink)]">
                          {item.artifacts.length} volumes
                        </span>
                      )}
                      {item.artifacts.some((a) => !a.niftiMeta.hasSpatialOrientation) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-warning-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-warning)]">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {t("warnings.missingSpatialOrientation")}
                        </span>
                      )}
                      {item.warnings.map((w, idx) => (
                        <span
                          key={`${w.code}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-full bg-[var(--status-warning-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-warning)]"
                        >
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {t(w.messageKey, { count: w.count })}
                        </span>
                      ))}
                    </div>
                  </td>

                  {/* Full DICOM metadata inspector trigger */}
                  <td className="py-3 px-2 text-center align-top">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openMetadataInspector(item.id)}
                      aria-label={t("table.inspectMetadata", { name: item.outputName })}
                    >
                      <Info className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </td>

                  {/* Status + Corporate Teal Quick Preview / Retry */}
                  <td className="py-3 pl-2 pr-4 text-right align-top">
                    <div className="inline-flex items-center justify-end gap-2">
                      {!item.convertible && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)]">
                          <Slash className="h-3 w-3" aria-hidden="true" />
                          {t("table.nonConvertible")}
                        </span>
                      )}

                      {item.convertible && item.status === "ready" && (
                        <span className="text-xs font-medium text-[var(--text-muted)]">
                          {t("status.ready")}
                        </span>
                      )}

                      {item.status === "queued" && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {t("status.queued")}
                        </span>
                      )}

                      {rowBusy && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-xs font-medium text-[var(--brand-primary)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          {item.status === "saving"
                            ? t("status.saving")
                            : item.progress !== null
                              ? `${t("status.converting")} ${Math.round(item.progress * 100)}%`
                              : t("status.converting")}
                        </span>
                      )}

                      {rowCompleted && (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-primary)]">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("status.completed")}
                          </span>
                          {item.artifacts.length > 0 && (
                            <Button
                              variant="brandSoft"
                              size="icon"
                              onClick={() => openPreview(item.id)}
                              aria-label={t("table.previewNifti", { name: item.outputName })}
                              title={t("viewer.title")}
                            >
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          )}
                        </>
                      )}

                      {rowFailed && (
                        <>
                          <button
                            type="button"
                            onClick={() => setErrorDetailItem(item)}
                            aria-label={t("table.showError")}
                            className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full bg-[var(--status-danger-bg)] px-3 py-1 text-xs font-semibold text-[var(--status-danger)] underline-offset-2 hover:underline"
                          >
                            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("status.failed")}
                          </button>
                          <Button
                            variant="outline"
                            size="icon"
                            disabled={isConverting}
                            onClick={() => void startConversion(true)}
                            aria-label={t("table.retryRow")}
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </>
                      )}

                      {item.status === "cancelled" && (
                        <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
                          {t("status.cancelled")}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Accessible error details dialog */}
      <ModalDialog
        open={errorDetailItem !== null}
        onClose={() => setErrorDetailItem(null)}
        title={errorDetailItem ? `${t("status.failed")} — ${errorDetailItem.outputName}` : ""}
        size="md"
        footer={
          <div className="flex w-full justify-end">
            <Button onClick={() => setErrorDetailItem(null)}>{t("common.close")}</Button>
          </div>
        }
      >
        {errorDetailItem && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] p-3.5 text-sm text-[var(--status-danger)]">
              {errorDetailItem.errorMessage || t("status.failed")}
            </div>

            <div>
              <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t("common.diagnostics")}
              </h2>
              {errorDetailItem.sanitizedLog && errorDetailItem.sanitizedLog.length > 0 ? (
                <pre className="max-h-56 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
                  {errorDetailItem.sanitizedLog.join("\n")}
                </pre>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">{t("common.noDiagnostics")}</p>
              )}
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
