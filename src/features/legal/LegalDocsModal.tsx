import { openExternalUrl } from "@/adapters/filesystem/bridge";
import { ModalDialog } from "@/components/ModalDialog";
import { Button } from "@/components/ui/button";
import { CONTACT_EMAIL, PRODUCT_NAME, REPO_URL } from "@/core/config";
import { type LegalDocTab, useAppStore } from "@/stores/appStore";
import { AlertTriangle, ExternalLink, FileText, Lock, Scale, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";

const DICOM_PS315_E37_URL =
  "https://dicom.nema.org/medical/dicom/current/output/html/part15.html#sect_E.3.7";
const APACHE_2_URL = "https://www.apache.org/licenses/LICENSE-2.0";

const THIRD_PARTY_NOTICES = [
  {
    name: "@niivue/dcm2niix (dcm2niix WASM)",
    purposeEn: "DICOM to NIfTI conversion engine",
    purposeTr: "DICOM → NIfTI dönüştürme motoru",
    license: "BSD-2-Clause",
    url: "https://github.com/rordenlab/dcm2niix",
  },
  {
    name: "@niivue/niivue",
    purposeEn: "WebGL2 3-plane & 3D NIfTI quick previewer",
    purposeTr: "WebGL2 3-düzlem ve 3B NIfTI hızlı görüntüleyici",
    license: "BSD-2-Clause",
    url: "https://github.com/niivue/niivue",
  },
  {
    name: "dicom-parser",
    purposeEn: "Client-side DICOM metadata parsing",
    purposeTr: "İstemci taraflı DICOM metadata ayrıştırıcı",
    license: "MIT",
    url: "https://github.com/cornerstonejs/dicomParser",
  },
  {
    name: "Tauri & official Tauri plugins",
    purposeEn: "Desktop runtime, native dialogs & OS opener",
    purposeTr: "Masaüstü çalışma zamanı, yerel diyaloglar",
    license: "MIT / Apache-2.0",
    url: "https://github.com/tauri-apps/tauri",
  },
  {
    name: "fflate",
    purposeEn: "Pure JS/TS gzip compression & decompression",
    purposeTr: "Saf JS/TS gzip sıkıştırma ve açma",
    license: "MIT",
    url: "https://github.com/101arrowz/fflate",
  },
  {
    name: "React / React DOM",
    purposeEn: "Desktop UI rendering",
    purposeTr: "Masaüstü arayüz katmanı",
    license: "MIT",
    url: "https://react.dev",
  },
  {
    name: "Vite",
    purposeEn: "Frontend build toolchain",
    purposeTr: "Önyüz derleme aracı",
    license: "MIT",
    url: "https://vite.dev",
  },
  {
    name: "Tailwind CSS",
    purposeEn: "Utility CSS framework",
    purposeTr: "CSS tasarım sistemi",
    license: "MIT",
    url: "https://tailwindcss.com",
  },
  {
    name: "Radix UI & shadcn/ui",
    purposeEn: "Accessible UI primitives & components",
    purposeTr: "Erişilebilir arayüz bileşenleri",
    license: "MIT",
    url: "https://ui.shadcn.com",
  },
  {
    name: "Zustand",
    purposeEn: "In-memory session state management",
    purposeTr: "Oturum içi durum yönetimi",
    license: "MIT",
    url: "https://github.com/pmndrs/zustand",
  },
  {
    name: "i18next / react-i18next",
    purposeEn: "English and Turkish localization",
    purposeTr: "İngilizce ve Türkçe yerelleştirme",
    license: "MIT",
    url: "https://www.i18next.com",
  },
  {
    name: "lucide-react",
    purposeEn: "Interface icons",
    purposeTr: "Arayüz ikonları",
    license: "ISC",
    url: "https://lucide.dev",
  },
  {
    name: "ureq",
    purposeEn: "Manual GitHub Releases update check",
    purposeTr: "Manuel GitHub Releases güncelleme kontrolü",
    license: "MIT / Apache-2.0",
    url: "https://github.com/algesten/ureq",
  },
] as const;

export function LegalDocsModal() {
  const { t, i18n } = useTranslation();
  const activeTab = useAppStore((s) => s.legalDocTab);
  const openLegalDoc = useAppStore((s) => s.openLegalDoc);

  const open = activeTab !== null;
  const tab: LegalDocTab = activeTab ?? "privacy";
  const isTr = i18n.language.startsWith("tr");

  const tabs: Array<{ id: LegalDocTab; label: string; icon: typeof ShieldCheck }> = [
    { id: "privacy", label: t("legal.privacyTab"), icon: ShieldCheck },
    { id: "security", label: t("legal.securityTab"), icon: Lock },
    { id: "license", label: t("legal.licenseTab"), icon: Scale },
  ];

  return (
    <ModalDialog
      open={open}
      onClose={() => openLegalDoc(null)}
      title={t("legal.modalTitle")}
      subtitle={t("legal.modalSubtitle", { product: PRODUCT_NAME })}
      size="lg"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void openExternalUrl(REPO_URL)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--brand-primary)] hover:underline"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            {t("legal.viewOnGithub")}
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </button>
          <Button onClick={() => openLegalDoc(null)}>{t("common.close")}</Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Segmented Pill Tab Bar */}
        <div
          role="tablist"
          aria-label={t("legal.modalTitle")}
          className="grid grid-cols-3 gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1"
        >
          {tabs.map((item) => {
            const Icon = item.icon;
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => openLegalDoc(item.id)}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition-colors ${
                  selected
                    ? "bg-[var(--brand-primary)] text-[var(--brand-on-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* PRIVACY TAB */}
        {tab === "privacy" && (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t("legal.privacy.offlineTitle")}
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-4">
                <li>{t("legal.privacy.offline1")}</li>
                <li>{t("legal.privacy.offline2")}</li>
                <li>{t("legal.privacy.offline3")}</li>
              </ul>
            </section>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t("legal.privacy.demographicsTitle")}
              </h2>
              <p className="mt-1.5">{t("legal.privacy.demographicsIntro")}</p>
              <ul className="mt-2 list-disc space-y-1.5 pl-4">
                <li>{t("legal.privacy.demographicsIndependent")}</li>
                <li>{t("legal.privacy.demographicsAge")}</li>
                <li>{t("legal.privacy.demographicsSex")}</li>
                <li>{t("legal.privacy.demographicsPreview")}</li>
              </ul>
              <div className="mt-3 rounded-xl bg-[var(--surface-subtle)] p-3 text-[11px]">
                <p>{t("legal.privacy.dicomStandardNote")}</p>
                <button
                  type="button"
                  onClick={() => void openExternalUrl(DICOM_PS315_E37_URL)}
                  className="mt-1.5 inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--brand-primary)] hover:underline"
                >
                  DICOM PS3.15 §E.3.7 — Retain Patient Characteristics Option
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {t("legal.privacy.savedTitle")}
                </h2>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {t("legal.privacy.savedSubtitle")}
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>{t("legal.privacy.savedUi")}</li>
                  <li>{t("legal.privacy.savedFormat")}</li>
                  <li>{t("legal.privacy.savedSwitches")}</li>
                  <li>{t("legal.privacy.savedHeaderMode")}</li>
                  <li>{t("legal.privacy.savedFolders")}</li>
                </ul>
              </section>

              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {t("legal.privacy.neverTitle")}
                </h2>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {t("legal.privacy.neverSubtitle")}
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>{t("legal.privacy.neverDicom")}</li>
                  <li>{t("legal.privacy.neverMapping")}</li>
                  <li>{t("legal.privacy.neverHistory")}</li>
                  <li>{t("legal.privacy.neverCaches")}</li>
                  <li>{t("legal.privacy.neverLogs")}</li>
                </ul>
              </section>
            </div>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t("legal.privacy.networkTitle")}
              </h2>
              <p className="mt-1.5">{t("legal.privacy.networkBody")}</p>
            </section>

            <section className="rounded-2xl border border-[var(--status-warning)]/35 bg-[var(--status-warning-bg)] p-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-xs font-semibold text-[var(--status-warning)]">
                    {t("legal.privacy.limitationsTitle")}
                  </h2>
                  <p className="mt-1">{t("legal.privacy.limitationsBody")}</p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* SECURITY TAB */}
        {tab === "security" && (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t("legal.security.archTitle")}
              </h2>
              <ul className="mt-2.5 space-y-2.5">
                <li>
                  <strong className="text-[var(--text-primary)]">
                    {t("legal.security.scopedLabel")}
                  </strong>{" "}
                  {t("legal.security.scopedDesc")}
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">
                    {t("legal.security.symlinkLabel")}
                  </strong>{" "}
                  {t("legal.security.symlinkDesc")}
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">
                    {t("legal.security.atomicLabel")}
                  </strong>{" "}
                  {t("legal.security.atomicDesc")}
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">
                    {t("legal.security.cspLabel")}
                  </strong>{" "}
                  {t("legal.security.cspDesc")}
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">
                    {t("legal.security.diagnosticsLabel")}
                  </strong>{" "}
                  {t("legal.security.diagnosticsDesc")}
                </li>
              </ul>
            </section>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 p-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t("legal.security.reportTitle")}
              </h2>
              <p className="mt-1.5">{t("legal.security.reportBody")}</p>
              <button
                type="button"
                onClick={() => void openExternalUrl(`mailto:${CONTACT_EMAIL}`)}
                className="mt-2 inline-flex cursor-pointer items-center gap-1 font-mono text-xs font-semibold text-[var(--brand-primary)] hover:underline"
              >
                {CONTACT_EMAIL}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </button>
            </section>
          </div>
        )}

        {/* LICENSE + THIRD-PARTY NOTICES TAB */}
        {tab === "license" && (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Apache License, Version 2.0
                </h2>
                <button
                  type="button"
                  onClick={() => void openExternalUrl(APACHE_2_URL)}
                  className="inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] font-medium text-[var(--brand-primary)] hover:underline"
                >
                  apache.org/licenses/LICENSE-2.0
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-xl bg-[var(--surface-subtle)] p-3.5 font-mono text-[11px] leading-relaxed text-[var(--text-primary)]">
                {`Copyright 2026 Gnostica AI (https://gnostica.ai)

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.`}
              </pre>
              <p className="mt-3 text-[11px] text-[var(--text-muted)]">
                <strong className="text-[var(--text-secondary)]">
                  {t("legal.license.trademarkLabel")}
                </strong>{" "}
                {t("legal.license.trademarkBody")}
              </p>
            </section>

            {/* THIRD_PARTY_NOTICES right below License */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t("legal.license.thirdPartyTitle")}
              </h2>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {t("legal.license.thirdPartySubtitle", { product: PRODUCT_NAME })}
              </p>
              <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead className="bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">{t("legal.license.colComponent")}</th>
                      <th className="px-3 py-2 font-semibold">{t("legal.license.colPurpose")}</th>
                      <th className="px-3 py-2 font-semibold">{t("legal.license.colLicense")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {THIRD_PARTY_NOTICES.map((item) => (
                      <tr key={item.name} className="hover:bg-[var(--surface-subtle)]/40">
                        <td className="px-3 py-2 font-medium text-[var(--text-primary)]">
                          <button
                            type="button"
                            onClick={() => void openExternalUrl(item.url)}
                            className="inline-flex cursor-pointer items-center gap-1 text-left font-mono text-[11px] text-[var(--brand-primary)] hover:underline"
                          >
                            <span>{item.name}</span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          </button>
                        </td>
                        <td className="px-3 py-2 text-[var(--text-secondary)]">
                          {isTr ? item.purposeTr : item.purposeEn}
                        </td>
                        <td className="px-3 py-2 font-mono text-[var(--text-muted)]">
                          {item.license}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
