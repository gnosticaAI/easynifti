export const PRODUCT_NAME = "EasyNIfTI";
export const APP_VERSION = "1.0.1";
export const BRAND_NAME = "Gnostica AI";
export const BRAND_TAGLINE = "Shaping the Future of MRI";
export const CONTACT_EMAIL = "info@gnostica.ai";

export function withSource(url: string): string {
  if (url.startsWith("mailto:")) return url;
  try {
    const parsed = new URL(url);
    parsed.searchParams.set("source", PRODUCT_NAME);
    return parsed.toString();
  } catch {
    const sep = url.includes("?") ? "&" : "?";
    return `${url}${sep}source=${encodeURIComponent(PRODUCT_NAME)}`;
  }
}

export const WEBSITE_URL = withSource("https://gnostica.ai");
export const REPO_URL = withSource("https://github.com/gnosticaAI/easynifti");
export const ISSUES_URL = withSource("https://github.com/gnosticaAI/easynifti/issues");
