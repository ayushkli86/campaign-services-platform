import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2, X } from "lucide-react";
import { label } from "../lib/format";
import { errorMessage } from "../lib/api";

export function LoadingState({ message = "Loading…", fullPage = false }: { message?: string; fullPage?: boolean }) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 px-4 py-12 text-muted ${fullPage ? "min-h-screen" : ""}`}
      role="status"
    >
      <Loader2 size={22} className="animate-spin text-brand-600" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="cs-panel border-red-200 bg-red-50/70 p-5" role="alert">
      <div className="flex items-start gap-3">
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger" />
        <div>
          <p className="text-sm font-semibold">Could not load this information</p>
          <p className="mt-1 text-sm text-muted">{errorMessage(error)}</p>
          {onRetry && (
            <button type="button" className="cs-btn-secondary mt-3" onClick={onRetry}>
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center">
      <Inbox size={28} className="text-slate-300" />
      <p className="font-display text-base font-bold">{title}</p>
      {description && <p className="max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

const statusStyles: Record<string, string> = {
  completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  submitted: "bg-sky-50 text-sky-800 border-sky-200",
  queued: "bg-sky-50 text-sky-800 border-sky-200",
  in_progress: "bg-indigo-50 text-indigo-800 border-indigo-200",
  working: "bg-indigo-50 text-indigo-800 border-indigo-200",
  information_required: "bg-amber-50 text-amber-800 border-amber-200",
  internal_review: "bg-violet-50 text-violet-800 border-violet-200",
  sent: "bg-sky-50 text-sky-800 border-sky-200",
  awaiting_review: "bg-amber-50 text-amber-800 border-amber-200",
  awaiting_quote: "bg-amber-50 text-amber-800 border-amber-200",
  awaiting_client_approval: "bg-amber-50 text-amber-800 border-amber-200",
  client_review: "bg-violet-50 text-violet-800 border-violet-200",
  revision_requested: "bg-orange-50 text-orange-800 border-orange-200",
  on_hold: "bg-slate-100 text-slate-600 border-slate-200",
  finished: "bg-emerald-50 text-emerald-800 border-emerald-200",
  unknown: "bg-red-50 text-red-800 border-red-200",
  failed: "bg-red-50 text-red-800 border-red-200",
  rejected: "bg-red-50 text-red-800 border-red-200",
  cancelled: "bg-slate-100 text-slate-600 border-slate-200",
  unpaid: "bg-amber-50 text-amber-800 border-amber-200",
  partial: "bg-amber-50 text-amber-800 border-amber-200",
};

export function StatusBadge({ value }: { value: string | null | undefined }) {
  const text = value || "unknown";
  const style = statusStyles[text] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span className={`inline-flex whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-semibold ${style}`}>
      {label(text)}
    </span>
  );
}

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
};

export function DataTable<T>({
  rows,
  columns,
  emptyTitle = "No data yet",
  emptyDescription = "There are no records to display.",
  rowKey,
}: {
  rows: T[];
  columns: Array<Column<T>>;
  emptyTitle?: string;
  emptyDescription?: string;
  rowKey?: (row: T, index: number) => string | number;
}) {
  if (rows.length === 0) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return (
    <div className="overflow-x-auto">
      <table className="cs-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={`cs-th ${column.className || ""}`}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={rowKey ? rowKey(row, index) : index} className="hover:bg-slate-50/60">
              {columns.map((column) => (
                <td key={column.key} className={`cs-td ${column.className || ""}`}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="cs-eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-2xl font-bold sm:text-[28px]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  padded = true,
  className = "",
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  padded?: boolean;
  className?: string;
}) {
  return (
    <section className={`cs-panel ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="font-display font-bold">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function FilterBar({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 rounded-lg border border-line bg-white p-3 shadow-panel sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-1 flex-wrap items-end gap-3">{children}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label: cardLabel, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="cs-panel p-4">
      <p className="text-xs font-medium text-muted">{cardLabel}</p>
      <p className="mt-2 font-display text-2xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Field({
  label: fieldLabel,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="cs-label">{fieldLabel}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-danger" role="alert">{error}</span>}
    </label>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  requireText,
  busy = false,
  tone = "primary",
  children,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  requireText?: string;
  busy?: boolean;
  tone?: "primary" | "danger";
  children?: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (open) setTyped("");
  }, [open, requireText]);
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;
  const ready = requireText ? typed === requireText : true;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/50 p-4" role="presentation" onMouseDown={onClose}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="cs-panel w-full max-w-lg p-5"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="text-muted hover:text-ink">
            <X size={18} />
          </button>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted">{description}</p>
        {children}
        {requireText && (
          <div className="mt-4">
            <Field label={`Type "${requireText}" to continue`}>
              <input className="cs-input" value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" />
            </Field>
          </div>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="cs-btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={tone === "danger" ? "cs-btn-danger" : "cs-btn-primary"}
            onClick={onConfirm}
            disabled={!ready || busy}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
