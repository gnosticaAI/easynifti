import { Check, Copy, ExternalLink, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  getMachineInfo,
  type MachineInfoResponse,
  openExternalUrl,
} from "@/adapters/filesystem/bridge";
import { ModalDialog } from "@/components/ModalDialog";
import { Button } from "@/components/ui/button";
import { APP_VERSION, CONTACT_EMAIL, PRODUCT_NAME, REPO_URL } from "@/core/config";
import { useAppStore } from "@/stores/appStore";

function detectWebGLInfo(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    if (!gl) return "Unavailable";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    if (dbg) {
      const renderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
      if (typeof renderer === "string" && renderer.trim()) {
        return renderer.trim();
      }
    }
    return String(gl.getParameter(gl.RENDERER) || "WebGL2");
  } catch {
    return "Unavailable";
  }
}

export function HelpModal() {
  const { t } = useTranslation();
  const open = useAppStore((s) => s.helpOpen);
  const setOpen = useAppStore((s) => s.setHelpOpen);
  const language = useAppStore((s) => s.settings.language);
  const errorLogs = useAppStore((s) => s.errorLogs);
  const clearErrorLogs = useAppStore((s) => s.clearErrorLogs);

  const [machine, setMachine] = useState<MachineInfoResponse | null>(null);
  const [webglInfo, setWebglInfo] = useState<string>("—");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setWebglInfo(detectWebGLInfo());
    getMachineInfo()
      .then((info) => setMachine(info))
      .catch(() => setMachine(null));
  }, [open]);

  const handleCopyDebugInfo = async () => {
    const lines = [
      `${PRODUCT_NAME} v${APP_VERSION}`,
      `OS: ${machine?.osVersion ?? "Unknown"} (${machine?.os ?? "unknown"})`,
      `Arch: ${machine?.arch ?? "unknown"}`,
      `CPU Cores: ${machine?.cpuCores ?? "unknown"}`,
      `WebGL2: ${webglInfo}`,
      `Language: ${language}`,
      "",
      `Recent Error Log (${errorLogs.length}/10):`,
      ...(errorLogs.length > 0
        ? errorLogs.map((e) => `  [${e.timestamp}] (${e.scope}) ${e.message}`)
        : ["  None"]),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => setOpen(false)}
      title={t("help.title")}
      subtitle={t("help.subtitle")}
      size="md"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleCopyDebugInfo()}>
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
                {t("help.copied")}
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {t("help.copyDebugInfo")}
              </>
            )}
          </Button>
          <Button onClick={() => setOpen(false)}>{t("common.close")}</Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Support & Links */}
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("help.supportSection")}
          </h2>
          <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 text-xs">
            <div>
              <dt className="text-[var(--text-muted)]">{t("help.version")}</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">
                {PRODUCT_NAME} v{APP_VERSION}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{t("help.supportEmail")}</dt>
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
            <div className="col-span-2">
              <dt className="text-[var(--text-muted)]">{t("help.sourceAndIssues")}</dt>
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
        </section>

        {/* About this machine */}
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("help.machineSection")}
          </h2>
          <dl className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 p-4 text-xs">
            <div className="col-span-2">
              <dt className="text-[var(--text-muted)]">{t("help.os")}</dt>
              <dd className="mt-0.5 font-mono font-medium text-[var(--text-primary)]">
                {machine ? machine.osVersion : "…"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{t("help.arch")}</dt>
              <dd className="mt-0.5 font-mono text-[var(--text-primary)]">
                {machine ? machine.arch : "…"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{t("help.cpuCores")}</dt>
              <dd className="mt-0.5 font-mono text-[var(--text-primary)]">
                {machine ? machine.cpuCores : "…"}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[var(--text-muted)]">{t("help.webgl")}</dt>
              <dd className="mt-0.5 break-words font-mono text-[11px] text-[var(--text-secondary)]">
                {webglInfo}
              </dd>
            </div>
          </dl>
        </section>

        {/* Last 10 Sanitized Error Logs */}
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t("help.errorLogSection")}
            </h2>
            {errorLogs.length > 0 && (
              <Button variant="ghost" size="sm" onClick={clearErrorLogs} className="h-7 px-2.5">
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                {t("help.clearLogs")}
              </Button>
            )}
          </div>

          {errorLogs.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-5 text-center text-xs text-[var(--text-muted)]">
              {t("help.noErrors")}
            </div>
          ) : (
            <ul className="max-h-44 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs">
              {errorLogs.map((entry) => (
                <li key={entry.id} className="px-3.5 py-2">
                  <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span className="font-mono">{entry.timestamp}</span>
                    <span className="rounded-full bg-[var(--status-danger-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--status-danger)]">
                      {entry.scope}
                    </span>
                  </div>
                  <p className="mt-0.5 break-words font-mono text-[11px] text-[var(--text-primary)]">
                    {entry.message}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-2 text-[11px] text-[var(--text-muted)]">{t("help.sanitizedNote")}</p>
        </section>
      </div>
    </ModalDialog>
  );
}
