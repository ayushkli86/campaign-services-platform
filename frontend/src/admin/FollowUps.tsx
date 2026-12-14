import { useState } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label } from "../lib/format";
import type { StaffUser } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, Field, isOverdue, OverdueBadge, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

type FollowUp = {
  id: number;
  client_id: number;
  client_name: string;
  request_id: number | null;
  title: string;
  notes: string;
  assigned_to: number | null;
  assignee_name: string | null;
  due_at: string | null;
  priority: string;
  status: "open" | "completed" | "cancelled";
  outcome: string;
  created_at: string;
};

export default function AdminFollowUps() {
  const toast = useToast();
  const { user } = useAuth();
  const canManage = user?.role === "admin" || user?.role === "super_admin" || user?.role === "manager";
  const [showForm, setShowForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState("open");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [clientId, setClientId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [priority, setPriority] = useState("normal");
  const [completing, setCompleting] = useState<FollowUp | null>(null);
  const [outcome, setOutcome] = useState("");

  const followUps = useApiQuery<FollowUp[]>(
    ["admin", "follow-ups", statusFilter, overdueOnly],
    "/admin/follow-ups",
    { status: statusFilter === "all" ? undefined : statusFilter, overdue_only: overdueOnly },
    true,
    true,
  );
  const clients = useApiQuery<StaffUser[]>(["admin", "clients"], "/admin/clients", undefined, canManage);
  const staff = useApiQuery<StaffUser[]>(["admin", "staff"], "/admin/staff", undefined, canManage);

  const create = useApiMutation<FollowUp, {
    client_id: number;
    request_id?: number;
    assigned_to?: number;
    title: string;
    notes: string;
    due_at?: string;
    priority: string;
  }>(
    (values) => api.post("/admin/follow-ups", values),
    {
      invalidate: [["admin", "follow-ups"], ["admin", "overview"]],
      onSuccess: () => {
        toast.push("Follow-up created and assigned.");
        setShowForm(false);
        setTitle("");
        setNotes("");
        setRequestId("");
        setDueAt("");
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  const complete = useApiMutation<FollowUp, { id: number; outcome: string }>(
    ({ id, outcome: result }) => api.patch("/admin/follow-ups/" + id, { status: "completed", outcome: result }),
    {
      invalidate: [["admin", "follow-ups"], ["admin", "overview"]],
      onSuccess: () => {
        toast.push("Follow-up completed.");
        setCompleting(null);
        setOutcome("");
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Client operations"
        title="Follow-ups"
        description={canManage
          ? "Assign the next client contact, set a due date and keep the outcome recorded."
          : "Your assigned client follow-ups and the next actions due."}
        actions={canManage ? (
          <button className="cs-btn-primary" type="button" onClick={() => setShowForm((value) => !value)}>
            {showForm ? "Close form" : "New follow-up"}
          </button>
        ) : undefined}
      />

      {showForm && canManage && (
        <form
          className="cs-panel mb-5 grid gap-5 p-5 sm:grid-cols-2 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!clientId || title.trim().length < 3) return;
            create.mutate({
              client_id: Number(clientId),
              ...(requestId ? { request_id: Number(requestId) } : {}),
              ...(assignedTo ? { assigned_to: Number(assignedTo) } : {}),
              title: title.trim(),
              notes: notes.trim(),
              ...(dueAt ? { due_at: new Date(dueAt).toISOString() } : {}),
              priority,
            });
          }}
        >
          <Field label="Client">
            <select className="cs-input" required value={clientId} onChange={(event) => setClientId(event.target.value)}>
              <option value="">Select a client</option>
              {(clients.data || []).map((client) => <option key={client.id} value={client.id}>{client.name} · {client.email}</option>)}
            </select>
          </Field>
          <Field label="Assigned to">
            <select className="cs-input" value={assignedTo} onChange={(event) => setAssignedTo(event.target.value)}>
              <option value="">Unassigned</option>
              {(staff.data || []).filter((member) => member.is_active).map((member) => <option key={member.id} value={member.id}>{member.name} · {label(member.role)}</option>)}
            </select>
          </Field>
          <Field label="Follow-up title">
            <input className="cs-input" required minLength={3} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Call client about the quotation" />
          </Field>
          <Field label="Related request ID" hint="Optional. Leave blank for a general client follow-up.">
            <input className="cs-input" type="number" min={1} value={requestId} onChange={(event) => setRequestId(event.target.value)} placeholder="e.g. 124" />
          </Field>
          <Field label="Due date and time">
            <input className="cs-input" type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} />
          </Field>
          <Field label="Priority">
            <select className="cs-input" value={priority} onChange={(event) => setPriority(event.target.value)}>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Internal notes">
              <textarea className="cs-input min-h-20" maxLength={5000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Context for the person handling this follow-up." />
            </Field>
          </div>
          <div className="flex justify-end sm:col-span-2">
            <button className="cs-btn-primary" type="submit" disabled={create.isPending || !clientId || title.trim().length < 3}>
              {create.isPending ? "Creating…" : "Create follow-up"}
            </button>
          </div>
        </form>
      )}

      <div className="cs-panel mb-4 flex flex-wrap items-center gap-3 p-4">
        <label className="text-sm font-medium" htmlFor="follow-up-status">Show</label>
        <select id="follow-up-status" className="cs-input max-w-48" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="open">Open</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
          <option value="all">All follow-ups</option>
        </select>
        <label className="ml-auto inline-flex items-center gap-2 text-sm">
          <input type="checkbox" checked={overdueOnly} onChange={(event) => setOverdueOnly(event.target.checked)} />
          Overdue only
        </label>
        <span className="w-full text-xs text-muted sm:w-auto">{canManage ? "Managers see all follow-ups." : "You see only follow-ups assigned to your account."}</span>
      </div>

      <p className="cs-mobile-scroll-hint mb-2">Swipe sideways to see all columns</p>

      <section className="cs-panel">
        <QueryPanel query={followUps} empty={<EmptyState title="No follow-ups here" description="There are no follow-ups matching this view." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              mobileTitleKey="task"
              mobileTitle={(row) => <div className="min-w-0"><p className="break-words font-semibold text-ink">{row.title}</p><p className="mt-1 text-xs font-normal text-muted">{row.client_name}</p></div>}
              columns={[
                {
                  key: "due",
                  header: "Due",
                  cell: (row) => (
                    <span className={isOverdue(row.due_at) && row.status === "open" ? "cs-overdue" : "text-muted"}>
                      <span className="block">{row.due_at ? dateText(row.due_at) : "No due date"}</span>
                      {row.status === "open" && <OverdueBadge dueAt={row.due_at} />}
                    </span>
                  ),
                },
                {
                  key: "client",
                  header: "Client",
                  cell: (row) => (
                    <>
                      <span className="font-semibold">{row.client_name}</span>
                      {row.request_id && (
                        <Link className="block text-xs text-brand-600 hover:underline" to={"/admin/projects/" + row.request_id}>
                          Request #{row.request_id}
                        </Link>
                      )}
                    </>
                  ),
                },
                {
                  key: "task",
                  header: "Next action",
                  cell: (row) => (
                    <>
                      <span className="font-medium">{row.title}</span>
                      {row.notes && <span className="mt-1 block max-w-sm whitespace-pre-wrap text-xs text-muted">{row.notes}</span>}
                    </>
                  ),
                },
                {
                  key: "owner",
                  header: "Owner",
                  hideBelow: "md",
                  cell: (row) => row.assignee_name || "Unassigned",
                },
                {
                  key: "priority",
                  header: "Priority",
                  cell: (row) => <StatusBadge value={row.priority} />,
                },
                {
                  key: "status",
                  header: "Status",
                  hideBelow: "sm",
                  cell: (row) => <StatusBadge value={row.status} />,
                },
                {
                  key: "action",
                  header: "Action",
                  cell: (row) => row.status === "open" && (
                    <button className="cs-btn-secondary w-full justify-center px-3 py-1.5 text-xs sm:w-auto" type="button" onClick={() => { setCompleting(row); setOutcome(""); }}>
                      Complete
                    </button>
                  ),
                },
              ]}
            />
          )}
        </QueryPanel>
      </section>

      {completing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCompleting(null); }}>
          <form className="cs-panel w-full max-w-lg space-y-4 p-5 sm:p-6" onSubmit={(event) => {
            event.preventDefault();
            complete.mutate({ id: completing.id, outcome: outcome.trim() });
          }}>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Complete follow-up</p>
              <h2 className="mt-1 text-lg font-semibold">{completing.title}</h2>
              <p className="mt-1 text-sm text-muted">{completing.client_name}</p>
              {isOverdue(completing.due_at) && (
                <p className="mt-2 text-xs font-semibold text-danger">This follow-up is overdue.</p>
              )}
            </div>
            <Field label="Outcome" hint="Record what happened or what the client agreed to.">
              <textarea className="cs-input min-h-24" maxLength={5000} value={outcome} onChange={(event) => setOutcome(event.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <button className="cs-btn-secondary" type="button" onClick={() => setCompleting(null)}>Cancel</button>
              <button className="cs-btn-primary" type="submit" disabled={complete.isPending}>{complete.isPending ? "Saving…" : "Mark completed"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
