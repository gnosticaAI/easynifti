import { readSourceFileBytes } from "@/adapters/filesystem/bridge";
import { ModalDialog } from "@/components/ModalDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { parseDicomTags } from "@/core/dicom/parser";
import type { AppSettings, DicomTagEntry } from "@/core/dicom/types";
import { useAppStore } from "@/stores/appStore";
import { CheckCircle2, Lock, Search, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

type TagFilter = "all" | "removed" | "kept" | "phi";
type TagOutcome = "removed" | "geometry" | "filename" | "header";

const PAGE_SIZE = 200;

/** Essential geometry & voxel encoding tags that map into NIfTI spatial headers / voxel data */
const NIFTI_GEOMETRY_TAGS = new Set([
  "x00180050", // SliceThickness
  "x00180088", // SpacingBetweenSlices
  "x00200032", // ImagePositionPatient
  "x00200037", // ImageOrientationPatient
  "x00201041", // SliceLocation
  "x00280002", // SamplesPerPixel
  "x00280008", // NumberOfFrames
  "x00280010", // Rows
  "x00280011", // Columns
  "x00280030", // PixelSpacing
  "x00280100", // BitsAllocated
  "x00280101", // BitsStored
  "x00280102", // HighBit
  "x00280103", // PixelRepresentation
  "x00281052", // RescaleIntercept
  "x00281053", // RescaleSlope
  "x7fe00010", // PixelData
]);

/** Numeric technical acquisition tags kept in NIfTI descrip ONLY when headerPrivacyMode === 'keep_technical' */
const TECHNICAL_DESCRIP_TAGS = new Set([
  "x00180080", // RepetitionTime (TR)
  "x00180081", // EchoTime (TE)
  "x00180082", // InversionTime (TI)
  "x00181314", // FlipAngle (FA)
]);

function evaluateTagOutcome(tag: DicomTagEntry, settings: AppSettings): TagOutcome {
  if (NIFTI_GEOMETRY_TAGS.has(tag.rawTag)) {
    return "geometry";
  }
  if (tag.rawTag === "x00100040" && settings.includeSex) {
    return "filename";
  }
  if (tag.rawTag === "x00101010" && settings.includeAge) {
    return "filename";
  }
  if (settings.headerPrivacyMode === "keep_technical" && TECHNICAL_DESCRIP_TAGS.has(tag.rawTag)) {
    return "header";
  }
  return "removed";
}

export function MetadataModal() {
  const { t } = useTranslation();
  const metadataSeriesId = useAppStore((s) => s.metadataSeriesId);
  const series = useAppStore((s) => s.series);
  const settings = useAppStore((s) => s.settings);
  const openMetadataInspector = useAppStore((s) => s.openMetadataInspector);

  const activeSeries = useMemo(
    () => series.find((s) => s.id === metadataSeriesId) ?? null,
    [series, metadataSeriesId],
  );

  const [instanceIndex, setInstanceIndex] = useState(0);
  const [tags, setTags] = useState<DicomTagEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<TagFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    if (!metadataSeriesId) return;
    setInstanceIndex(0);
    setQuery("");
    setFilter("all");
    setVisibleCount(PAGE_SIZE);
  }, [metadataSeriesId]);

  useEffect(() => {
    if (!activeSeries) {
      setTags([]);
      return;
    }
    const file = activeSeries.files[instanceIndex] ?? activeSeries.representativeFile;
    if (!file) return;

    let cancelled = false;
    setLoading(true);
    setVisibleCount(PAGE_SIZE);

    readSourceFileBytes(file)
      .then((bytes) => {
        if (cancelled) return;
        const parsed = parseDicomTags(bytes, false);
        setTags(parsed);
      })
      .catch(() => {
        if (!cancelled) setTags([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSeries, instanceIndex]);

  const enrichedTags = useMemo(
    () =>
      tags.map((tag) => ({
        tag,
        outcome: evaluateTagOutcome(tag, settings),
      })),
    [tags, settings],
  );

  const counts = useMemo(() => {
    let removed = 0;
    let kept = 0;
    let phi = 0;
    for (const item of enrichedTags) {
      if (item.outcome === "removed") removed += 1;
      else kept += 1;
      if (item.tag.sensitivity === "phi" || item.tag.sensitivity === "quasi_identifier") {
        phi += 1;
      }
    }
    return { all: enrichedTags.length, removed, kept, phi };
  }, [enrichedTags]);

  const filteredTags = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedTags.filter(({ tag, outcome }) => {
      if (filter === "removed" && outcome !== "removed") return false;
      if (filter === "kept" && outcome === "removed") return false;
      if (filter === "phi" && tag.sensitivity !== "phi" && tag.sensitivity !== "quasi_identifier") {
        return false;
      }
      if (!q) return true;
      return (
        tag.tag.toLowerCase().includes(q) ||
        tag.keyword.toLowerCase().includes(q) ||
        tag.vr.toLowerCase().includes(q) ||
        tag.value.toLowerCase().includes(q)
      );
    });
  }, [enrichedTags, filter, query]);

  const visibleTags = filteredTags.slice(0, visibleCount);
  const remaining = filteredTags.length - visibleTags.length;

  return (
    <ModalDialog
      open={activeSeries !== null}
      onClose={() => openMetadataInspector(null)}
      title={t("metadata.title")}
      subtitle={activeSeries ? `${activeSeries.outputName} · ${activeSeries.modality}` : undefined}
      size="lg"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            {t("metadata.readOnlyNote")}
          </span>
          <Button onClick={() => openMetadataInspector(null)}>{t("metadata.close")}</Button>
        </div>
      }
    >
      {activeSeries && (
        <div className="space-y-4">
          {/* Active batch de-identification policy summary */}
          <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--brand-primary)]/30 bg-[var(--brand-soft)] px-3.5 py-2.5 text-xs text-[var(--brand-ink)]">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-[var(--brand-primary)]"
              aria-hidden="true"
            />
            <span>
              {settings.headerPrivacyMode === "strict"
                ? t("metadata.policyBannerStrict")
                : t("metadata.policyBannerTechnical")}
            </span>
          </div>

          {/* Instance selector (shadcn Select) + Search bar (shadcn Input) */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            {activeSeries.files.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-xs font-medium text-[var(--text-secondary)]">
                  {t("metadata.instanceLabel")}
                </span>
                <Select
                  value={String(instanceIndex)}
                  onValueChange={(v) => setInstanceIndex(Number(v))}
                >
                  <SelectTrigger className="w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {activeSeries.files.map((f, idx) => (
                      <SelectItem key={f.path} value={String(idx)}>
                        {t("metadata.instanceOption", {
                          index: idx + 1,
                          total: activeSeries.files.length,
                          name: f.name,
                        })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder={t("metadata.searchPlaceholder")}
                aria-label={t("metadata.searchPlaceholder")}
                className="pl-9"
              />
            </div>
          </div>

          {/* Filter pills */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: t("metadata.filterAll", { count: counts.all }) },
                { id: "removed", label: t("metadata.filterRemoved", { count: counts.removed }) },
                { id: "kept", label: t("metadata.filterKept", { count: counts.kept }) },
                { id: "phi", label: t("metadata.filterPhi", { count: counts.phi }) },
              ] as const
            ).map((chip) => {
              const active = filter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFilter(chip.id);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--brand-primary)] text-[var(--brand-on-primary)]"
                      : "bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {/* Metadata table with explicit Output NIfTI outcome */}
          <div className="max-h-[46vh] overflow-auto rounded-2xl border border-[var(--border-subtle)]">
            {loading ? (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                {t("metadata.loading")}
              </div>
            ) : visibleTags.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                {t("metadata.empty")}
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-semibold text-[var(--text-secondary)]">
                  <tr>
                    <th scope="col" className="w-28 px-3 py-2">
                      {t("metadata.colTag")}
                    </th>
                    <th scope="col" className="w-52 px-3 py-2">
                      {t("metadata.colKeyword")}
                    </th>
                    <th scope="col" className="w-12 px-2 py-2">
                      {t("metadata.colVr")}
                    </th>
                    <th scope="col" className="px-3 py-2">
                      {t("metadata.colValue")}
                    </th>
                    <th scope="col" className="w-36 px-3 py-2 text-right">
                      {t("metadata.colOutcome")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {visibleTags.map(({ tag, outcome }, idx) => {
                    const isPhi = tag.sensitivity === "phi";
                    const isQuasi = tag.sensitivity === "quasi_identifier";
                    return (
                      <tr
                        key={`${tag.rawTag}-${tag.depth}-${idx}`}
                        className={
                          isPhi
                            ? "bg-[var(--status-danger-bg)]/35"
                            : outcome === "removed"
                              ? "opacity-85"
                              : undefined
                        }
                      >
                        <td
                          className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]"
                          style={{ paddingLeft: `${12 + tag.depth * 14}px` }}
                        >
                          {tag.tag}
                        </td>
                        <td className="px-3 py-1.5 font-medium text-[var(--text-primary)]">
                          <span className="inline-flex flex-wrap items-center gap-1">
                            <span>{tag.keyword}</span>
                            {isPhi && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--status-warning-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-warning)]">
                                <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                                {t("metadata.badgePhi")}
                              </span>
                            )}
                            {isQuasi && (
                              <span className="rounded-full bg-[var(--status-info-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-info)]">
                                {t("metadata.badgeQuasi")}
                              </span>
                            )}
                            {tag.isPrivate && (
                              <span className="rounded-full bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                                {t("metadata.badgePrivate")}
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                          {tag.vr}
                        </td>
                        <td className="break-all px-3 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
                          {tag.value || <span className="text-[var(--text-muted)]">—</span>}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-right">
                          {outcome === "removed" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-danger-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-danger)]">
                              <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                              {t("metadata.outcomeRemoved")}
                            </span>
                          )}
                          {outcome === "geometry" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-primary)]">
                              <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                              {t("metadata.outcomeGeometry")}
                            </span>
                          )}
                          {outcome === "filename" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-info-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-info)]">
                              {t("metadata.outcomeFilename")}
                            </span>
                          )}
                          {outcome === "header" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-primary)]">
                              {t("metadata.outcomeHeader")}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {remaining > 0 && (
            <div className="text-center">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
              >
                {t("metadata.showMore", { remaining })}
              </Button>
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
