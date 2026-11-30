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
  "under_review",
  "awaiting_quote",
  "awaiting_client_approval",
  "approved",
  "in_progress",
  "client_review",
  "revision_requested",
  "completed",
  "rejected",
  "cancelled",
  "on_hold",
] as const;

export function isTruthy(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1";
}
