import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label } from "../lib/format";
import type { StaffUser } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, Field, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";
import AppleActivityCard, { type ActivityData } from "../components/kokonutui/apple-activity-card";
import GradientButton from "../components/kokonutui/gradient-button";

const schema = z.object({
  name: z.string().min(2, "Enter a name").max(160),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(12, "Use at least 12 characters").max(128),
  phone: z.string().max(30).default(""),
  organization: z.string().max(160).default(""),
  service_types: z.string().max(500).default(""),
});
type Values = z.infer<typeof schema>;

export default function AdminClients() {
  const toast = useToast();
  const { user } = useAuth();
  const canManageClients = user?.role === "admin" || user?.role === "super_admin" || user?.role === "manager";
  const [showForm, setShowForm] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  const clients = useApiQuery<StaffUser[]>(["admin", "clients"], "/admin/clients");
  type ClientOverview = {
    client: StaffUser & { address?: string };
    summary: {
      total_requests: number;
      active_requests: number;
      completed_requests: number;
      invoice_count: number;
      financials: Array<{ currency: string; invoice_count: number; invoiced_total: number; paid_total: number; outstanding_total: number }>;
    };
    recent_requests: Array<{ id: number; public_id: string; title: string; service_type: string; status: string }>;
    recent_messages: Array<{ id: number; sender: string; body: string; is_internal: boolean; created_at?: string }>;
    recent_activity: Array<{
      id: string; kind: string; title: string; detail: string; created_at: string;
      actor?: string | null; request_public_id?: string | null; is_internal?: boolean;
    }>;
  };
  const overview = useApiQuery<ClientOverview>(
    ["admin", "client-overview", selectedClientId],
    selectedClientId ? "/admin/clients/" + selectedClientId + "/overview" : "/admin/clients/0/overview",
    undefined,
    selectedClientId !== null,
  );
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "", phone: "", organization: "", service_types: "" },
  });
  const create = useApiMutation<StaffUser, Values>(
    (values) => api.post("/admin/clients", { ...values, email: values.email.toLowerCase(), role: "client" }),
    {
      invalidate: [["admin", "clients"], ["admin", "overview"]],
      onSuccess: () => { toast.push("Client account created."); form.reset(); setShowForm(false); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Clients"
        description={canManageClients ? "Client accounts registered on the platform." : "Clients connected to requests assigned to you."}
        actions={canManageClients ? <GradientButton className="h-10 rounded-xl px-4 text-sm" type="button" onClick={() => setShowForm((v) => !v)}>{showForm ? "Close form" : "Add client"}</GradientButton> : undefined}
      />
      {showForm && (
        <form className="cs-panel mb-5 grid gap-4 p-6 sm:grid-cols-2" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <Field label="Name" error={form.formState.errors.name?.message}><input className="cs-input" {...form.register("name")} /></Field>
          <Field label="Email" error={form.formState.errors.email?.message}><input className="cs-input" type="email" {...form.register("email")} /></Field>
          <Field label="Temporary password" error={form.formState.errors.password?.message} hint="At least 12 characters. Share it with the client securely."><input className="cs-input" type="password" {...form.register("password")} /></Field>
          <Field label="Phone" error={form.formState.errors.phone?.message}><input className="cs-input" {...form.register("phone")} /></Field>
          <Field label="Organization" error={form.formState.errors.organization?.message}><input className="cs-input" {...form.register("organization")} /></Field>
          <Field label="Service types" error={form.formState.errors.service_types?.message} hint="Comma-separated service types."><input className="cs-input" {...form.register("service_types")} /></Field>
          <GradientButton className="h-10 rounded-xl px-4 text-sm sm:col-span-2" type="submit" disabled={create.isPending}>Create client</GradientButton>
        </form>
      )}
      {selectedClientId !== null && (
        <div className="cs-panel mb-5 p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Client relationship</p>
              <h2 className="mt-1 text-lg font-semibold">{overview.data?.client.name || "Client overview"}</h2>
              <p className="mt-1 text-sm text-muted">{overview.data?.client.organization || "Individual client"} · {overview.data?.client.email || "Loading client details…"}</p>
              {overview.data?.client.phone && <p className="mt-1 text-xs text-muted">{overview.data.client.phone}</p>}
              {overview.data?.client.address && <p className="mt-1 text-xs text-muted">{overview.data.client.address}</p>}
            </div>
            <button className="cs-btn-secondary" type="button" onClick={() => setSelectedClientId(null)}>Close overview</button>
          </div>
          <QueryPanel query={overview}>
            {(data) => (
              <>
                <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(180px,0.65fr)]">
                  {data.summary.total_requests > 0 ? (
                    <AppleActivityCard
                      title="Request activity"
                      titleAs="h3"
                      activities={[
                        { label: "ACTIVE", color: "#059669", colorEnd: "#34D399", size: 184, current: data.summary.active_requests, target: data.summary.total_requests, unit: "REQ" },
                        { label: "COMPLETED", color: "#0D9488", colorEnd: "#5EEAD4", size: 140, current: data.summary.completed_requests, target: data.summary.total_requests, unit: "REQ" },
                      ] as ActivityData[]}
                      className="max-w-none rounded-2xl border border-line bg-white p-5 shadow-panel"
                    />
                  ) : (
                    <div className="flex min-h-48 items-center justify-center rounded-2xl border border-line bg-white p-5 text-sm text-muted">No requests to summarize yet.</div>
                  )}
                  <div className="grid content-center gap-3 sm:grid-cols-2 lg:grid-cols-1">
                    <div className="rounded-2xl border border-line bg-white p-4 shadow-panel">
                      <p className="text-xs text-muted">Total requests</p>
                      <p className="mt-1 font-display text-2xl font-bold tabular-nums">{data.summary.total_requests}</p>
                    </div>
                    <div className="rounded-2xl border border-line bg-white p-4 shadow-panel">
                      <p className="text-xs text-muted">Invoices</p>
                      <p className="mt-1 font-display text-2xl font-bold tabular-nums">{data.summary.invoice_count}</p>
                    </div>
                  </div>
                </div>
                <div className="mt-5 grid gap-5 lg:grid-cols-2">
                  <section>
                    <h3 className="mb-2 text-sm font-semibold">Recent requests</h3>
                    {data.recent_requests.length ? <ul className="divide-y divide-line">{data.recent_requests.map((request) => (
                      <li key={request.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0"><span className="block truncate font-medium">{request.title}</span><span className="text-xs text-muted">{request.public_id} · {label(request.service_type)}</span></span>
                        <StatusBadge value={request.status} />
                      </li>
                    ))}</ul> : <p className="text-sm text-muted">No requests yet.</p>}
                  </section>
                  <section>
                    <h3 className="mb-2 text-sm font-semibold">Recent conversations</h3>
                    {data.recent_messages.length ? <ul className="grid gap-2">{data.recent_messages.map((message) => (
                      <li key={message.id} className="rounded-xl border border-line bg-white p-4">
                        <div className="flex items-center justify-between gap-2 text-xs text-muted"><span>{message.sender}{message.is_internal ? " · Internal note" : ""}</span><span>{dateText(message.created_at)}</span></div>
                        <p className="mt-1 whitespace-pre-wrap text-sm">{message.body}</p>
                      </li>
                    ))}</ul> : <p className="text-sm text-muted">No conversations yet.</p>}
                  </section>
                </div>
                <section className="mt-5 border-t border-line pt-4" aria-labelledby="client-activity-heading">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 id="client-activity-heading" className="text-sm font-semibold">Client activity</h3>
                    <span className="text-xs text-muted">Latest {Math.min(data.recent_activity.length, 12)} events</span>
                  </div>
                  {data.recent_activity.length ? (
                    <ol className="grid gap-3">
                      {data.recent_activity.slice(0, 12).map((event) => (
                        <li key={event.id} className="grid grid-cols-[10px_minmax(0,1fr)] gap-3">
                          <span className="mt-1.5 h-2 w-2 rounded-full bg-brand-500" aria-hidden="true" />
                          <div className="min-w-0 border-b border-line/70 pb-3 last:border-0 last:pb-0">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                              <span className="text-sm font-medium">{event.title}</span>
                              <time className="text-xs text-muted" dateTime={event.created_at}>{dateText(event.created_at)}</time>
                            </div>
                            {event.request_public_id && <p className="mt-0.5 text-[11px] font-medium text-brand-700">{event.request_public_id}</p>}
                            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted line-clamp-3">{event.detail}</p>
                            {event.actor && <p className="mt-1 text-[11px] text-muted">By {event.actor}{event.is_internal ? " · Internal" : ""}</p>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : <p className="text-sm text-muted">No activity recorded yet.</p>}
                </section>
                <div className="mt-4 border-t border-line pt-3">
                  <h3 className="mb-2 text-sm font-semibold">Billing summary</h3>
                  {data.summary.financials.length ? <div className="grid gap-2 sm:grid-cols-2">{data.summary.financials.map((item) => (
                    <div key={item.currency} className="rounded-xl border border-line bg-white p-4 text-xs text-muted">
                      <p className="font-semibold text-ink">{item.currency} · {item.invoice_count} invoice(s)</p>
                      <p className="mt-1">Invoiced {item.invoiced_total.toLocaleString()} · Paid {item.paid_total.toLocaleString()} · Outstanding {item.outstanding_total.toLocaleString()}</p>
                    </div>
                  ))}</div> : <p className="text-sm text-muted">No invoices recorded.</p>}
                </div>
              </>
            )}
          </QueryPanel>
        </div>
      )}
      <div className="cs-panel">
        <QueryPanel query={clients} empty={<EmptyState title="No clients yet" description="Client accounts will appear here." />}>
          {(rows) => (
            <>
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "name", header: "Name", cell: (row) => <span className="font-semibold">{row.name}</span> },
                { key: "email", header: "Email", cell: (row) => row.email },
                { key: "org", header: "Organization", hideBelow: "md", cell: (row) => row.organization || "—" },
                { key: "phone", header: "Phone", hideBelow: "lg", cell: (row) => row.phone || "—" },
                { key: "services", header: "Services", hideBelow: "lg", cell: (row) => row.service_types || "—" },
                { key: "active", header: "Status", cell: (row) => <StatusBadge value={row.is_active ? "active" : "cancelled"} /> },
                { key: "created", header: "Created", hideBelow: "sm", cell: (row) => dateText(row.created_at) },
                ...(canManageClients ? [{ key: "overview", header: "Relationship", cell: (row: StaffUser) => <button className="cs-btn-secondary px-3 py-1.5 text-xs" type="button" onClick={() => setSelectedClientId(row.id)}>View overview</button> }] : []),
              ]}
            />
            </>
          )}
        </QueryPanel>
      </div>
      <p className="mt-4 text-xs text-muted">{canManageClients ? `Role filter: ${label("client")} accounts only.` : "Only clients with work assigned to you are listed."} Passwords are never displayed after creation.</p>
    </>
  );
}