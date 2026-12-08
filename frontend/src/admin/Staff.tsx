import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label } from "../lib/format";
import type { StaffUser } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, DataTable, EmptyState, Field, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";
import GradientButton from "../components/kokonutui/gradient-button";

const schema = z.object({
  name: z.string().min(2, "Enter a name").max(160),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(12, "Use at least 12 characters").max(128),
  role: z.enum(["staff", "manager", "admin"]),
  phone: z.string().max(30).default(""),
  service_types: z.string().max(500).default(""),
});
type Values = z.infer<typeof schema>;

export default function AdminStaff() {
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [deactivate, setDeactivate] = useState<StaffUser | null>(null);
  const staff = useApiQuery<StaffUser[]>(["admin", "staff"], "/admin/staff");
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "", role: "staff", phone: "", service_types: "" },
  });
  const create = useApiMutation<StaffUser, Values>(
    (values) => api.post("/admin/staff", { ...values, email: values.email.toLowerCase() }),
    {
      invalidate: [["admin", "staff"], ["admin", "overview"]],
      onSuccess: () => { toast.push("Staff account created."); form.reset(); setShowForm(false); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const update = useApiMutation<StaffUser, { id: number; patch: Partial<StaffUser> }>(
    ({ id, patch }) => api.patch(`/admin/staff/${id}`, patch),
    {
      invalidate: [["admin", "staff"]],
      onSuccess: () => toast.push("Staff account updated."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Staff"
        description="Team accounts and their service assignments. Role changes are enforced by the backend."
        actions={<GradientButton className="h-10 rounded-xl px-4 text-sm" type="button" onClick={() => setShowForm((v) => !v)}>{showForm ? "Close form" : "Add staff"}</GradientButton>}
      />
      {showForm && (
        <form className="cs-panel mb-5 grid gap-5 p-5 sm:grid-cols-2 sm:p-6" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <Field label="Name" error={form.formState.errors.name?.message}><input className="cs-input" {...form.register("name")} /></Field>
          <Field label="Email" error={form.formState.errors.email?.message}><input className="cs-input" type="email" {...form.register("email")} /></Field>
          <Field label="Temporary password" error={form.formState.errors.password?.message}><input className="cs-input" type="password" {...form.register("password")} /></Field>
          <Field label="Role" error={form.formState.errors.role?.message}>
            <select className="cs-input" {...form.register("role")}>
              <option value="staff">Staff</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
          </Field>
          <Field label="Phone" error={form.formState.errors.phone?.message}><input className="cs-input" {...form.register("phone")} /></Field>
          <Field label="Service types" error={form.formState.errors.service_types?.message} hint="Comma-separated service types."><input className="cs-input" {...form.register("service_types")} /></Field>
          <GradientButton className="h-10 rounded-xl px-4 text-sm sm:col-span-2" type="submit" disabled={create.isPending}>Create staff account</GradientButton>
        </form>
      )}
      <div className="cs-panel">
        <QueryPanel query={staff} empty={<EmptyState title="No staff accounts yet" description="Team accounts will appear here." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "name", header: "Name", cell: (row) => <span className="font-semibold">{row.name}</span> },
                { key: "email", header: "Email", cell: (row) => row.email },
                {
                  key: "role",
                  header: "Role",
                  cell: (row) => (
                    <select
                      className="cs-input"
                      aria-label={`Role for ${row.name}`}
                      value={row.role}
                      onChange={(event) => update.mutate({ id: row.id, patch: { role: event.target.value } })}
                    >
                      {["staff", "manager", "admin", "super_admin"].map((role) => <option key={role} value={role}>{label(role)}</option>)}
                    </select>
                  ),
                },
                {
                  key: "services",
                  header: "Service types",
                  cell: (row) => (
                    <input
                      className="cs-input max-w-48"
                      aria-label={`Service types for ${row.name}`}
                      defaultValue={row.service_types || ""}
                      onBlur={(event) => {
                        if (event.target.value !== (row.service_types || "")) update.mutate({ id: row.id, patch: { service_types: event.target.value } });
                      }}
                    />
                  ),
                },
                { key: "active", header: "Status", cell: (row) => <StatusBadge value={row.is_active ? "active" : "cancelled"} /> },
                {
                  key: "actions",
                  header: "Actions",
                  cell: (row) => row.is_active ? (
                    <button className="text-sm font-semibold text-danger hover:underline" type="button" onClick={() => setDeactivate(row)}>Deactivate</button>
                  ) : (
                    <GradientButton className="h-9 rounded-lg px-3 text-xs" type="button" onClick={() => update.mutate({ id: row.id, patch: { is_active: true } })}>Reactivate</GradientButton>
                  ),
                },
                { key: "created", header: "Created", hideBelow: "md", cell: (row) => dateText(row.created_at) },
              ]}
            />
          )}
        </QueryPanel>
      </div>
      <ConfirmDialog
        open={deactivate !== null}
        title="Deactivate this staff account?"
        description={`${deactivate?.name || "This account"} will no longer be able to sign in. Their assigned requests remain in the database.`}
        confirmLabel="Deactivate"
        tone="danger"
        onClose={() => setDeactivate(null)}
        onConfirm={() => {
          if (deactivate) update.mutate({ id: deactivate.id, patch: { is_active: false } });
          setDeactivate(null);
        }}
      />
    </>
  );
}