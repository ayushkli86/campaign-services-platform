/**
 * Obscured entry point for the operations panel.
 *
 * This is discoverability only, never a security boundary: every admin page is
 * still gated by RequireAuth on the client and by RBAC on the API. Set
 * VITE_ADMIN_PATH to a private, unique value at build time and do not link to
 * it from public pages. The value is compiled into the bundle, so treat it as
 * a quiet URL, not a secret credential.
 */
const configured = (import.meta.env.VITE_ADMIN_PATH as string | undefined)?.trim() || "";
const withSlash = configured.startsWith("/") ? configured : `/${configured}`;
const normalized = configured ? withSlash.replace(/\/+$/, "") : "";

export const HIDDEN_ADMIN_PATH =
  normalized && normalized !== "/" && normalized !== "/admin" && !normalized.startsWith("/api")
    ? normalized
    : "/_console/ops-desk";
