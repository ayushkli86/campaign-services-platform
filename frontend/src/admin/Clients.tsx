import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label } from "../lib/format";
import type { StaffUser } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, Field, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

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
  const [showForm, setShowForm] = useState(false);
  const clients = useApiQuery<StaffUser[]>(["admin", "clients"], "/admin/clients");
  const form = useForm<Values>({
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
        description="Client accounts registered on the platform."
        actions={<button className="cs-btn-primary" type="button" onClick={() => setShowForm((v) => !v)}>{showForm ? "Close form" : "Add client"}</button>}
      />
      {showForm && (
        <form className="cs-panel mb-5 grid gap-4 p-6 sm:grid-cols-2" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <Field label="Name" error={form.formState.errors.name?.message}><input className="cs-input" {...form.register("name")} /></Field>
          <Field label="Email" error={form.formState.errors.email?.message}><input className="cs-input" type="email" {...form.register("email")} /></Field>
          <Field label="Temporary password" error={form.formState.errors.password?.message} hint="At least 12 characters. Share it with the client securely."><input className="cs-input" type="password" {...form.register("password")} /></Field>
          <Field label="Phone" error={form.formState.errors.phone?.message}><input className="cs-input" {...form.register("phone")} /></Field>
          <Field label="Organization" error={form.formState.errors.organization?.message}><input className="cs-input" {...form.register("organization")} /></Field>
          <Field label="Service types" error={form.formState.errors.service_types?.message} hint="Comma-separated service types."><input className="cs-input" {...form.register("service_types")} /></Field>
          <button className="cs-btn-primary sm:col-span-2" type="submit" disabled={create.isPending}>Create client</button>
        </form>
      )}
      <div className="cs-panel">
        <QueryPanel query={clients} empty={<EmptyState title="No clients yet" description="Client accounts will appear here." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "name", header: "Name", cell: (row) => <span className="font-semibold">{row.name}</span> },
                { key: "email", header: "Email", cell: (row) => row.email },
                { key: "org", header: "Organization", cell: (row) => row.organization || "—" },
                { key: "phone", header: "Phone", cell: (row) => row.phone || "—" },
                { key: "services", header: "Services", cell: (row) => row.service_types || "—" },
                { key: "active", header: "Status", cell: (row) => <StatusBadge value={row.is_active ? "active" : "cancelled"} /> },
                { key: "created", header: "Created", cell: (row) => dateText(row.created_at) },
              ]}
            />
          )}
        </QueryPanel>
      </div>
      <p className="mt-4 text-xs text-muted">Role filter: {label("client")} accounts only. Passwords are never displayed after creation.</p>
    </>
  );
}
