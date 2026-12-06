export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "/api/v1";

const TOKEN_KEY = "access_token";

export function token(): string {
  return localStorage.getItem(TOKEN_KEY) || "";
}
export function setToken(value: string): void {
  localStorage.setItem(TOKEN_KEY, value);
}
export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function detailToString(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) =>
        item && typeof item === "object" && "msg" in item ? String((item as { msg: unknown }).msg) : String(item),
      )
      .join("; ");
  }
  if (detail && typeof detail === "object" && "message" in detail) return String((detail as { message: unknown }).message);
  return "Request failed";
}

export type QueryParams = Record<string, string | number | boolean | null | undefined>;

function withQuery(path: string, params?: QueryParams): string {
  if (!params) return path;
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `${path}${path.includes("?") ? "&" : "?"}${query}` : path;
}

type RequestOptions = Omit<RequestInit, "headers"> & {
  headers?: HeadersInit;
  params?: QueryParams;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { params, headers: customHeaders, body, ...rest } = options;
  const headers = new Headers(customHeaders);
  if (body !== undefined && !(body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const bearer = token();
  if (bearer) headers.set("Authorization", `Bearer ${bearer}`);

  const response = await fetch(`${API_BASE}${withQuery(path, params)}`, { ...rest, headers, body });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const detail = (payload as { detail?: unknown }).detail ?? (payload as { error?: unknown }).error ?? payload;
    throw new ApiError(response.status, detailToString(detail));
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string, params?: QueryParams) => request<T>(path, { method: "GET", params }),
  post: <T>(path: string, body?: unknown, params?: QueryParams) =>
    request<T>(path, { method: "POST", body: body instanceof FormData ? body : JSON.stringify(body ?? {}), params }),
  patch: <T>(path: string, body?: unknown, params?: QueryParams) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body ?? {}), params }),
  put: <T>(path: string, body?: unknown, params?: QueryParams) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body ?? {}), params }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

/** Resolve server-issued signed paths against the API origin, not the frontend origin. */
function signedUrl(url: string): string {
  const apiOrigin = new URL(API_BASE, window.location.origin).origin;
  return new URL(url, apiOrigin).toString();
}

/** Files are private: resolve a signed URL, then fetch it with the bearer token. */
export async function downloadAttachment(id: number): Promise<void> {
  const link = await api.get<{ url: string; filename: string; expires_in: number }>(`/files/${id}/url`);
  const response = await fetch(signedUrl(link.url), { headers: { Authorization: `Bearer ${token()}` } });
  if (!response.ok) throw new ApiError(response.status, `Download failed for ${link.filename}. Refresh the page and try again.`);
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = link.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

/** Fetch a private attachment as an authenticated inline blob for previews. Callers revoke the URL. */
export async function attachmentPreviewUrl(id: number): Promise<{ url: string; revoke: () => void }> {
  const link = await api.get<{ url: string; filename: string }>(`/files/${id}/preview`);
  const response = await fetch(signedUrl(link.url), { headers: { Authorization: `Bearer ${token()}` } });
  if (!response.ok) throw new ApiError(response.status, `Could not preview ${link.filename}`);
  const url = URL.createObjectURL(await response.blob());
  return { url, revoke: () => URL.revokeObjectURL(url) };
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}
