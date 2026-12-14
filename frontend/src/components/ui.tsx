import { cloneElement, isValidElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2, X } from "lucide-react";
import { label } from "../lib/format";
import { errorMessage } from "../lib/api";
import { motion, useReducedMotion } from "motion/react";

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
  const reduceMotion = useReducedMotion();
  return (
    <motion.div initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.24 }} className="flex flex-col items-center justify-center gap-3 px-4 py-14 text-center" role="status" aria-live="polite">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100" aria-hidden="true">
        <Inbox size={22} className="text-slate-400" />
      </span>
      <h3 className="font-display text-base font-bold">{title}</h3>
      {description && <p className="max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </motion.div>
  );
}

const statusStyles: Record<string, string> = {
  // Success / done
  completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  finished: "bg-emerald-50 text-emerald-800 border-emerald-200",
  active: "bg-emerald-50 text-emerald-800 border-emerald-200",
  converted: "bg-emerald-50 text-emerald-800 border-emerald-200",
  verified: "bg-emerald-50 text-emerald-800 border-emerald-200",
  published: "bg-emerald-50 text-emerald-800 border-emerald-200",
  connected: "bg-emerald-50 text-emerald-800 border-emerald-200",
  delivery_confirmed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  open: "bg-sky-50 text-sky-800 border-sky-200",
  new: "bg-sky-50 text-sky-800 border-sky-200",
  reviewed: "bg-sky-50 text-sky-800 border-sky-200",

  // Incoming / queued
  submitted: "bg-sky-50 text-sky-800 border-sky-200",
  queued: "bg-sky-50 text-sky-800 border-sky-200",
  sent: "bg-sky-50 text-sky-800 border-sky-200",
  under_review: "bg-sky-50 text-sky-800 border-sky-200",

  // In progress
  in_progress: "bg-indigo-50 text-indigo-800 border-indigo-200",
  working: "bg-indigo-50 text-indigo-800 border-indigo-200",
  internal_review: "bg-violet-50 text-violet-800 border-violet-200",
  client_review: "bg-violet-50 text-violet-800 border-violet-200",
  submitting: "bg-indigo-50 text-indigo-800 border-indigo-200",

  // Waiting / attention
  information_required: "bg-amber-50 text-amber-800 border-amber-200",
  awaiting_review: "bg-amber-50 text-amber-800 border-amber-200",
  awaiting_quote: "bg-amber-50 text-amber-800 border-amber-200",
  awaiting_client_approval: "bg-amber-50 text-amber-800 border-amber-200",
  unpaid: "bg-amber-50 text-amber-800 border-amber-200",
  partial: "bg-amber-50 text-amber-800 border-amber-200",
  partially_delivered: "bg-amber-50 text-amber-800 border-amber-200",
  unverified: "bg-amber-50 text-amber-800 border-amber-200",
  expired: "bg-amber-50 text-amber-800 border-amber-200",
  revision_requested: "bg-orange-50 text-orange-800 border-orange-200",

  // Priority
  low: "bg-slate-100 text-slate-600 border-slate-200",
  normal: "bg-sky-50 text-sky-800 border-sky-200",
  high: "bg-amber-50 text-amber-800 border-amber-200",
  urgent: "bg-red-50 text-red-800 border-red-200",

  // Neutral / terminal negative
  on_hold: "bg-slate-100 text-slate-600 border-slate-200",
  inactive: "bg-slate-100 text-slate-600 border-slate-200",
  draft: "bg-slate-100 text-slate-600 border-slate-200",
  paused: "bg-slate-100 text-slate-600 border-slate-200",
  duplicate: "bg-slate-100 text-slate-600 border-slate-200",
  closed: "bg-slate-100 text-slate-600 border-slate-200",
  cancelled: "bg-slate-100 text-slate-600 border-slate-200",
  unknown: "bg-red-50 text-red-800 border-red-200",
  failed: "bg-red-50 text-red-800 border-red-200",
  delivery_failed: "bg-red-50 text-red-800 border-red-200",
  invalid: "bg-red-50 text-red-800 border-red-200",
  validation_failed: "bg-red-50 text-red-800 border-red-200",
  rejected: "bg-red-50 text-red-800 border-red-200",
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

/** Compact overdue indicator for due dates and SLA-style age warnings. */
export function OverdueBadge({ dueAt, label: customLabel = "Overdue" }: { dueAt?: string | null; label?: string }) {
  if (!dueAt) return null;
  const due = new Date(dueAt).getTime();
  if (Number.isNaN(due) || due >= Date.now()) return null;
  return (
    <span className="inline-flex items-center rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-danger">
      {customLabel}
    </span>
  );
}

export function isOverdue(dueAt: string | null | undefined): boolean {
  if (!dueAt) return false;
  const due = new Date(dueAt).getTime();
  return !Number.isNaN(due) && due < Date.now();
}

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Hide this column below the given breakpoint (Tailwind class prefix). */
  hideBelow?: "sm" | "md" | "lg";
};

export function DataTable<T>({
  rows,
  columns,
  emptyTitle = "No data yet",
  emptyDescription = "There are no records to display.",
  rowKey,
  mobileTitle,
  mobileTitleKey,
}: {
  rows: T[];
  columns: Array<Column<T>>;
  emptyTitle?: string;
  emptyDescription?: string;
  rowKey?: (row: T, index: number) => string | number;
  /** Optional task-first heading for the phone card layout. */
  mobileTitle?: (row: T) => ReactNode;
  /** Column represented by mobileTitle; omit it from the detail list to avoid duplication. */
  mobileTitleKey?: string;
}) {
  const reduceMotion = useReducedMotion();
  if (rows.length === 0) return <EmptyState title={emptyTitle} description={emptyDescription} />;

  const hasResponsiveColumns = columns.some((column) => column.hideBelow);
  const scrollHintId = useId();
  const hideClass = (breakpoint?: "sm" | "md" | "lg") => {
    if (!breakpoint) return "";
    if (breakpoint === "sm") return "hidden sm:table-cell";
    if (breakpoint === "md") return "hidden md:table-cell";
    return "hidden lg:table-cell";
  };

  return (
    <>
      <div className="grid gap-3 sm:hidden" role="list" aria-label="Records">
        {rows.map((row, index) => (
          <motion.article key={rowKey ? rowKey(row, index) : index} role="listitem" initial={reduceMotion ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.16, delay: reduceMotion ? 0 : Math.min(index * 0.012, 0.1) }} className="cs-mobile-record">
            <div className="cs-mobile-record__primary">{mobileTitle ? mobileTitle(row) : columns[0]?.cell(row)}</div>
            {columns.filter((column, index) => mobileTitle ? column.key !== mobileTitleKey : index > 0).length > 0 && <dl className="cs-mobile-record__details">
              {columns.filter((column, index) => mobileTitle ? column.key !== mobileTitleKey : index > 0).map((column) => (
                <div key={column.key} className="cs-mobile-record__field">
                  <dt>{column.header}</dt>
                  <dd>{column.cell(row)}</dd>
                </div>
              ))}
            </dl>}
          </motion.article>
        ))}
      </div>
      <motion.div
        className="hidden overflow-x-auto sm:block"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.22 }}
        role="region"
        aria-label="Records table"
        aria-describedby={hasResponsiveColumns ? scrollHintId : undefined}
        tabIndex={0}
      >
        {hasResponsiveColumns && <p id={scrollHintId} className="cs-mobile-scroll-hint px-3 pt-3">Some columns are hidden on smaller screens.</p>}
        <table className="cs-table min-w-[440px] sm:min-w-0">
          <caption className="sr-only">Records</caption>
          <thead><tr>{columns.map((column) => <th key={column.key} scope="col" className={`cs-th ${column.className || ""} ${hideClass(column.hideBelow)}`}>{column.header}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, index) => (
              <motion.tr key={rowKey ? rowKey(row, index) : index} initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduceMotion ? 0 : 0.18, delay: reduceMotion ? 0 : Math.min(index * 0.018, 0.16) }} className="transition-colors hover:bg-brand-50/50">
                {columns.map((column) => <td key={column.key} className={`cs-td ${column.className || ""} ${hideClass(column.hideBelow)}`}>{column.cell(row)}</td>)}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </motion.div>
    </>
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
    <header className="mb-5 flex flex-col gap-3 border-b border-line/80 pb-5 motion-safe:animate-page-in sm:mb-7 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pb-6">
      <div className="min-w-0">
        {eyebrow && <p className="cs-eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-[26px] font-bold leading-tight sm:text-[28px]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex w-full flex-wrap gap-2 sm:w-auto">{actions}</div>}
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
  const reduceMotion = useReducedMotion();
  return (
    <motion.section
      className={`cs-panel ${className}`}
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reduceMotion ? undefined : { y: -1 }}
      transition={{ duration: reduceMotion ? 0 : 0.26 }}
      aria-label={typeof title === "string" ? title : undefined}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line/80 px-4 py-3.5 sm:gap-3 sm:px-6 sm:py-[18px]">
          <div className="min-w-0">
            {title && <h2 className="font-display text-[15px] font-bold">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={padded ? "p-4 sm:p-6" : ""}>{children}</div>
    </motion.section>
  );
}

export function FilterBar({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.22 }} className="mb-6 flex flex-col gap-3 rounded-xl border border-line bg-white p-4 shadow-panel sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-1 flex-wrap items-end gap-3">{children}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </motion.div>
  );
}

export function StatCard({ label: cardLabel, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} whileHover={reduceMotion ? undefined : { y: -2 }} transition={{ duration: reduceMotion ? 0 : 0.25 }} className="cs-panel min-w-0 p-3.5 sm:p-6">
      <span aria-hidden className="mb-3 block h-1 w-9 rounded-full bg-brand-500/70 sm:mb-4 sm:w-10" />
      <p className="text-xs font-medium text-muted">{cardLabel}</p>
      <p className="mt-1.5 break-words font-display text-[clamp(1.2rem,5vw,1.625rem)] font-bold tracking-tight tabular-nums sm:mt-2 sm:text-[26px]">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </motion.div>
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
  const hintId = useId();
  const errorId = useId();
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<{ "aria-describedby"?: string; "aria-invalid"?: boolean }>, {
        "aria-describedby": [hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ") || undefined,
        "aria-invalid": error ? true : undefined,
      })
    : children;
  return (
    <label className="block">
      <span className="cs-label">{fieldLabel}</span>
      {control}
      {hint && <span id={hintId} className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span id={errorId} className="mt-1 block text-xs text-danger" role="alert">{error}</span>}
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
  const reduceMotion = useReducedMotion();
  const dialogTitleId = useId();
  const dialogDescriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  onCloseRef.current = onClose;
  busyRef.current = busy;

  useEffect(() => {
    if (open) setTyped("");
  }, [open, requireText]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const getFocusable = () => Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    ).filter((element) => (
      element.getClientRects().length > 0
      && window.getComputedStyle(element).visibility !== "hidden"
      && element.getAttribute("aria-hidden") !== "true"
    ));
    getFocusable()[0]?.focus();

    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!busyRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const focusIsOutsideDialog = !dialogRef.current?.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || focusIsOutsideDialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || focusIsOutsideDialog)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open]);

  if (!open) return null;
  const ready = requireText ? typed === requireText : true;

  return (
    <motion.div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.16 }}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <motion.div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={dialogTitleId}
        aria-describedby={dialogDescriptionId}
        aria-busy={busy}
        className="cs-panel w-full max-w-lg p-5 shadow-pop"
        initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={dialogTitleId} className="font-display text-lg font-bold">{title}</h2>
          <button type="button" aria-label="Close dialog" onClick={onClose} disabled={busy} className="text-muted hover:text-ink disabled:opacity-50">
            <X size={18} />
          </button>
        </div>
        <p id={dialogDescriptionId} className="mt-3 text-sm leading-relaxed text-muted">{description}</p>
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
      </motion.div>
    </motion.div>
  );
}