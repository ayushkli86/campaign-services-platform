import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import type { Profile } from "../lib/types";
import { useAuth } from "../lib/auth";
import { useToast } from "../components/Toast";
import { ConfirmDialog, Field, PageHeader, StatusBadge } from "../components/ui";
import { QueryPanel } from "../components/QueryPanel";

const profileSchema = z.object({
  name: z.string().min(2, "Enter your name").max(160),
  phone: z.string().max(30).default(""),
  address: z.string().max(2000).default(""),
  organization: z.string().max(160).default(""),
});
type ProfileValues = z.infer<typeof profileSchema>;

export default function ClientProfile() {
  const toast = useToast();
  const { refresh } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const profile = useApiQuery<Profile>(["client", "profile"], "/client/profile");
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: "", phone: "", address: "", organization: "" },
  });
  const save = useApiMutation<Partial<Profile>, ProfileValues>(
    (values) => api.patch("/client/profile", values),
    {
      invalidate: [["client", "profile"]],
      onSuccess: async () => {
        toast.push("Profile updated.");
        await refresh();
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const requestVerification = useApiMutation<{ message: string; token?: string }, void>(
    () => api.post("/auth/request-email-verification"),
    {
      onSuccess: (result) =>
        toast.push(result.token ? `Verification token issued: ${result.token}` : result.message),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  useEffect(() => {
    const data = profile.data;
    if (data) {
      form.reset({ name: data.name, phone: data.phone || "", address: data.address || "", organization: data.organization || "" });
    }
  }, [profile.data, form]);

  return (
    <>
      <PageHeader eyebrow="Client portal" title="Profile" description="Keep your contact details current for project communications." />
      <QueryPanel query={profile}>
        {(data) => {
          return (
            <div className="grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
              <form
                className="cs-panel space-y-4 p-6"
                onSubmit={form.handleSubmit((values) => save.mutate(values))}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Name" error={form.formState.errors.name?.message}>
                    <input className="cs-input" {...form.register("name")} />
                  </Field>
                  <Field label="Organization" error={form.formState.errors.organization?.message}>
                    <input className="cs-input" {...form.register("organization")} />
                  </Field>
                </div>
                <Field label="Phone" error={form.formState.errors.phone?.message}>
                  <input className="cs-input" {...form.register("phone")} />
                </Field>
                <Field label="Address" error={form.formState.errors.address?.message}>
                  <textarea className="cs-input min-h-24" {...form.register("address")} />
                </Field>
                <button className="cs-btn-primary" type="submit" disabled={save.isPending}>Save profile</button>
              </form>
              <aside className="cs-panel h-fit p-6">
                <p className="cs-label">Account</p>
                <p className="text-sm">{data.email}</p>
                <div className="mt-3"><StatusBadge value={data.email_verified ? "verified" : "unverified"} /></div>
                <p className="mt-4 text-xs text-muted">Role: {data.role}</p>
                <button type="button" className="cs-btn-secondary mt-5" onClick={() => setConfirm(true)}>Request email verification</button>
              </aside>
            </div>
          );
        }}
      </QueryPanel>
      <ConfirmDialog
        open={confirm}
        title="Request a verification token?"
        description="The server will issue a new email verification token. This does not change your account details."
        confirmLabel="Request token"
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          requestVerification.mutate();
        }}
      />
    </>
  );
}
