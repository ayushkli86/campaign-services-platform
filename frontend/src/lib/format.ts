export function label(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function money(amount: number | null | undefined, currency = "NPR"): string {
  const value = Number(amount ?? 0);
  return `${currency} ${value.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

export function dateText(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

/** Human, compact age for notification popups ("Just now", "5m ago"). */
export function relativeTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(seconds)) return String(value);
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return dateText(value);
}

export function bytes(size: number | null | undefined): string {
  const n = Number(size ?? 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function splitRecipients(input: string): string[] {
  return input
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function safeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export const SERVICE_TYPES = [
  "bulk_sms",
  "video_editing",
  "social_media",
  "advertising",
  "photo_editing",
  "graphic_design",
  "custom",
] as const;

export const REQUEST_STATUSES = [
  "submitted",
  "queued",
  "under_review",
  "information_required",
  "working",
  "internal_review",
  "client_review",
  "revision_requested",
  "on_hold",
  "finished",
  "rejected",
  "cancelled",
] as const;

export function isTruthy(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1";
}
