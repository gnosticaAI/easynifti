import {
  isTauriRuntime,
  readOutputFileBytes,
  revealItemInFolder,
} from "@/adapters/filesystem/bridge";
import { ModalDialog } from "@/components/ModalDialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppStore } from "@/stores/appStore";
import { DRAG_MODE, MULTIPLANAR_TYPE, Niivue, SHOW_RENDER } from "@niivue/niivue";
import { AlertTriangle, Check, Download, FolderOpen, Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

type ViewMode = "multiplanar" | "axial" | "coronal" | "sagittal" | "render";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function NiftiViewerModal() {
  const { t } = useTranslation();
  const series = useAppStore((s) => s.series);
  const previewSeriesId = useAppStore((s) => s.previewSeriesId);
  const previewArtifactId = useAppStore((s) => s.previewArtifactId);
  const openPreview = useAppStore((s) => s.openPreview);
  const closePreview = useAppStore((s) => s.closePreview);
  const exportArtifactAsNiiGz = useAppStore((s) => s.exportArtifactAsNiiGz);
  const pushErrorLog = useAppStore((s) => s.pushErrorLog);

  const activeSeries = useMemo(
    () => series.find((s) => s.id === previewSeriesId) ?? null,
    [series, previewSeriesId],
  );

  const activeArtifact = useMemo(() => {
    if (!activeSeries) return null;
    return (
      activeSeries.artifacts.find((a) => a.id === previewArtifactId) ??
      activeSeries.artifacts[0] ??
      null
    );
  }, [activeSeries, previewArtifactId]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nvRef = useRef<Niivue | null>(null);
  const mountIdRef = useRef(0);

  const [viewMode, setViewMode] = useState<ViewMode>("multiplanar");
  const [frame4D, setFrame4D] = useState(0);
  const [loading, setLoading] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [savingGz, setSavingGz] = useState(false);
  const [savedGzOk, setSavedGzOk] = useState(false);

  const canvasKey = useMemo(() => {
    if (!activeArtifact) return "closed";
    mountIdRef.current += 1;
    return `${activeArtifact.id}-${mountIdRef.current}`;
  }, [activeArtifact]);

  useEffect(() => {
    if (!activeArtifact) return;
    setSavingGz(false);
    setSavedGzOk(false);
    setViewMode("multiplanar");
    setFrame4D(0);
    setViewerError(null);

    let cancelled = false;
    let rafId = 0;
    setLoading(true);

    const disposeCurrent = () => {
      const prev = nvRef.current;
      nvRef.current = null;
      if (!prev) return;
      try {
        while (prev.volumes.length > 0) {
          prev.removeVolumeByIndex(0);
        }
        prev.gl?.finish();
      } catch {
        // Ignore cleanup errors
      }
    };

    const mountViewer = async () => {
      try {
        const bytesPromise = activeArtifact.previewBytes
          ? Promise.resolve(activeArtifact.previewBytes)
          : isTauriRuntime()
            ? readOutputFileBytes(activeArtifact.path)
            : Promise.resolve(null);

        await new Promise<void>((resolve) => {
          rafId = requestAnimationFrame(() => resolve());
        });
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) throw new Error("Viewer canvas unavailable.");

        const bytes = await bytesPromise;
        if (cancelled) return;
        if (!bytes || bytes.byteLength === 0) {
          throw new Error("Saved NIfTI file could not be read for preview.");
        }

        disposeCurrent();

        const nv = new Niivue({
          show3Dcrosshair: true,
          backColor: [0.06, 0.09, 0.09, 1],
          crosshairColor: [0.31, 0.6, 0.61, 0.95],
          dragMode: DRAG_MODE.contrast,
          isOrientCube: false,
          textHeight: 0.04,
          isResizeCanvas: true,
          multiplanarShowRender: SHOW_RENDER.NEVER,
          multiplanarLayout: MULTIPLANAR_TYPE.ROW,
        });

        await nv.attachToCanvas(canvas);
        if (cancelled) {
          nvRef.current = nv;
          disposeCurrent();
          return;
        }

        const buffer =
          bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
            ? (bytes.buffer as ArrayBuffer)
            : bytes.slice().buffer;

        await nv.loadFromArrayBuffer(buffer, activeArtifact.filename);
        if (cancelled) {
          nvRef.current = nv;
          disposeCurrent();
          return;
        }

        nv.setSliceType(nv.sliceTypeMultiplanar);
        nv.resizeListener();
        nvRef.current = nv;
      } catch (err) {
        if (!cancelled) {
          pushErrorLog(
            "viewer",
            err instanceof Error ? err.message : "WebGL preview initialization failed.",
          );
          setViewerError(t("viewer.webglError"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void mountViewer();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      disposeCurrent();
    };
  }, [activeArtifact, pushErrorLog, t]);

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    const nv = nvRef.current;
    if (!nv) return;
    switch (mode) {
      case "multiplanar":
        nv.opts.multiplanarShowRender = SHOW_RENDER.NEVER;
        nv.setSliceType(nv.sliceTypeMultiplanar);
        break;
      case "axial":
        nv.setSliceType(nv.sliceTypeAxial);
        break;
      case "coronal":
        nv.setSliceType(nv.sliceTypeCoronal);
        break;
      case "sagittal":
        nv.setSliceType(nv.sliceTypeSagittal);
        break;
      case "render":
        nv.setSliceType(nv.sliceTypeRender);
        break;
    }
  };

  const handleFrame4DChange = (nextFrame: number) => {
    setFrame4D(nextFrame);
    const nv = nvRef.current;
    const vol = nv?.volumes?.[0];
    if (nv && vol) {
      nv.setFrame4D(vol.id, nextFrame);
    }
  };

  const handleDownloadAsGz = async () => {
    if (!activeArtifact || savingGz) return;
    setSavingGz(true);
    setSavedGzOk(false);
    const result = await exportArtifactAsNiiGz(activeArtifact);
    setSavingGz(false);
    if (result) {
      setSavedGzOk(true);
      setTimeout(() => setSavedGzOk(false), 3000);
    }
  };

  const meta = activeArtifact?.niftiMeta;

  const headerActions = activeArtifact ? (
    <>
      {isTauriRuntime() && (
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-3 text-[11px]"
          onClick={() => void revealItemInFolder(activeArtifact.path)}
        >
          <FolderOpen className="h-3.5 w-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
          {t("footer.openFolder")}
        </Button>
      )}
      {activeArtifact.format === "nii" && (
        <Button
          variant="brandSoft"
          size="sm"
          disabled={savingGz}
          className="h-7 px-3 text-[11px]"
          onClick={() => void handleDownloadAsGz()}
        >
          {savingGz ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : savedGzOk ? (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {savingGz
            ? t("footer.compressingGz")
            : savedGzOk
              ? t("footer.savedAsNiiGz")
              : t("footer.downloadAsNiiGz")}
        </Button>
      )}
    </>
  ) : null;

  return (
    <ModalDialog
      open={activeArtifact !== null}
      onClose={closePreview}
      title={activeArtifact ? activeArtifact.filename : t("viewer.title")}
      subtitle={t("viewer.subtitle")}
      headerActions={headerActions}
      size="xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[var(--text-muted)]">{t("viewer.hint")}</span>
          <Button onClick={closePreview}>{t("viewer.close")}</Button>
        </div>
      }
    >
      {activeSeries && activeArtifact && (
        <div className="space-y-3.5">
          {/* Top toolbar: Multi-artifact Select + Pill Plane Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {activeSeries.artifacts.length > 1 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {t("viewer.artifactLabel")}
                  </span>
                  <Select
                    value={activeArtifact.id}
                    onValueChange={(val) => openPreview(activeSeries.id, val)}
                  >
                    <SelectTrigger className="w-56 font-mono">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {activeSeries.artifacts.map((art) => (
                        <SelectItem key={art.id} value={art.id} className="font-mono">
                          {art.filename}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <fieldset className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5">
                <legend className="visually-hidden">Slice view mode</legend>
                {(
                  [
                    { id: "multiplanar", label: t("viewer.viewMultiplanar") },
                    { id: "axial", label: t("viewer.viewAxial") },
                    { id: "coronal", label: t("viewer.viewCoronal") },
                    { id: "sagittal", label: t("viewer.viewSagittal") },
                    { id: "render", label: t("viewer.view3D") },
                  ] as const
                ).map((mode) => {
                  const active = viewMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleViewModeChange(mode.id)}
                      className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? "bg-[var(--brand-primary)] text-[var(--brand-on-primary)] shadow-xs"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </fieldset>
            </div>

            {meta && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-[11px]">
                  {t("viewer.dimensions")}: {meta.dims.join("×")}
                </span>
                <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-[11px]">
                  {t("viewer.resolution")}:{" "}
                  {meta.pixdim
                    .slice(0, 3)
                    .map((v) => v.toFixed(2))
                    .join("×")}{" "}
                  mm
                </span>
                <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-[11px]">
                  .{activeArtifact.format} · {formatFileSize(activeArtifact.bytesWritten)}
                </span>
              </div>
            )}
          </div>

          {meta && !meta.hasSpatialOrientation && (
            <div className="flex items-start gap-2 rounded-2xl border border-[var(--status-warning)]/35 bg-[var(--status-warning-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-warning)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t("warnings.missingSpatialOrientation")}</span>
            </div>
          )}

          {/* WebGL Canvas Container */}
          <div className="relative h-[54vh] min-h-[360px] w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#0f1717]">
            {viewerError ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-[#dce8e8]">
                <AlertTriangle
                  className="h-7 w-7 text-[var(--status-warning)]"
                  aria-hidden="true"
                />
                <p className="max-w-md leading-relaxed">{viewerError}</p>
              </div>
            ) : (
              <>
                <canvas key={canvasKey} ref={canvasRef} className="block h-full w-full" />
                {loading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#0f1717]/80 text-xs text-[#dce8e8]">
                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin text-[var(--brand-primary)]"
                      aria-hidden="true"
                    />
                    {t("viewer.loading")}
                  </div>
                )}
              </>
            )}
          </div>

          {/* 4D Volume Selector */}
          {meta?.is4D && meta.volumeCount > 1 && !viewerError && (
            <div className="flex items-center gap-3 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2">
              <label
                htmlFor="viewer-4d-slider"
                className="shrink-0 text-xs font-semibold text-[var(--text-secondary)]"
              >
                {t("viewer.volume4D")}: {frame4D + 1} / {meta.volumeCount}
              </label>
              <input
                id="viewer-4d-slider"
                type="range"
                min={0}
                max={meta.volumeCount - 1}
                value={frame4D}
                onChange={(e) => handleFrame4DChange(Number(e.target.value))}
                className="flex-1"
              />
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
