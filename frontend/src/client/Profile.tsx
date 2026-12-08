import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BadgeCheck, Building2, Mail, Save, ShieldCheck } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import type { Profile } from "../lib/types";
import { useAuth } from "../lib/auth";
import { useToast } from "../components/Toast";
import GradientButton from "../components/kokonutui/gradient-button";
import { ConfirmDialog, Field, PageHeader, SectionCard, StatusBadge } from "../components/ui";
import { QueryPanel } from "../components/QueryPanel";
import { dateText, label } from "../lib/format";

const profileSchema = z.object({
  name: z.string().min(2, "Enter your name").max(160),
  phone: z.string().max(30).default(""),
  address: z.string().max(2000).default(""),
  organization: z.string().max(160).default(""),
});
type ProfileValues = z.infer<typeof profileSchema>;

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export default function ClientProfile() {
  const toast = useToast();
  const { refresh } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const profile = useApiQuery<Profile>(["client", "profile"], "/client/profile");
  const form = useForm<z.input<typeof profileSchema>, unknown, z.output<typeof profileSchema>>({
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
      <PageHeader
        eyebrow="Client portal"
        title="Profile"
        description="Keep your contact details current for project communications."
      />
      <QueryPanel query={profile}>
        {(data) => (
          <div className="grid gap-5 lg:grid-cols-[1.5fr_0.9fr]">
            <SectionCard
              title="Contact details"
              description="Shown on invoices and used by the team to reach you"
            >
              <form className="space-y-5" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Name" error={form.formState.errors.name?.message}>
                    <input className="cs-input" autoComplete="name" {...form.register("name")} />
                  </Field>
                  <Field label="Organization" error={form.formState.errors.organization?.message}>
                    <input className="cs-input" autoComplete="organization" {...form.register("organization")} />
                  </Field>
                </div>
                <Field label="Phone" error={form.formState.errors.phone?.message} hint="Include the country code if the team may call you.">
                  <input className="cs-input" autoComplete="tel" {...form.register("phone")} />
                </Field>
                <Field label="Address" error={form.formState.errors.address?.message}>
                  <textarea className="cs-input min-h-24" autoComplete="street-address" {...form.register("address")} />
                </Field>
                <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                  <GradientButton className="h-10 rounded-xl px-4 text-sm" type="submit" disabled={save.isPending} icon={<Save size={15} />}>
                    {save.isPending ? "Saving…" : "Save changes"}
                  </GradientButton>
                  <button
                    className="cs-btn-secondary"
                    type="button"
                    disabled={save.isPending}
                    onClick={() => form.reset({
                      name: data.name,
                      phone: data.phone || "",
                      address: data.address || "",
                      organization: data.organization || "",
                    })}
                  >
                    Reset
                  </button>
                  {form.formState.isDirty && <span className="text-xs text-muted">Unsaved changes</span>}
                </div>
              </form>
            </SectionCard>

            <div className="grid h-fit gap-5">
              <SectionCard title="Account" description="Sign-in and verification status">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-50 font-display text-base font-bold text-brand-700 ring-1 ring-brand-100">
                    {initials(data.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-display font-bold">{data.name}</p>
                    <p className="truncate text-xs text-muted">{label(data.role)}</p>
                  </div>
                </div>

                <dl className="mt-5 space-y-3 text-sm">
                  <div className="flex items-start gap-2">
                    <Mail size={15} className="mt-0.5 shrink-0 text-muted" />
                    <div className="min-w-0">
                      <dt className="text-xs text-muted">Email</dt>
                      <dd className="truncate">{data.email}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Building2 size={15} className="mt-0.5 shrink-0 text-muted" />
                    <div className="min-w-0">
                      <dt className="text-xs text-muted">Organization</dt>
                      <dd className="truncate">{data.organization || "Not set"}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheck size={15} className="mt-0.5 shrink-0 text-muted" />
                    <div>
                      <dt className="text-xs text-muted">Email verification</dt>
                      <dd className="mt-1">
                        <StatusBadge value={data.email_verified ? "verified" : "unverified"} />
                      </dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Member since</dt>
                    <dd className="mt-0.5">{dateText(data.created_at)}</dd>
                  </div>
                </dl>

                {!data.email_verified && (
                  <button
                    type="button"
                    className="cs-btn-secondary mt-5 w-full"
                    disabled={requestVerification.isPending}
                    onClick={() => setConfirm(true)}
                  >
                    <BadgeCheck size={15} />
                    Request email verification
                  </button>
                )}
              </SectionCard>

              <div className="rounded-xl border border-line bg-brand-50/30 p-5 text-xs leading-relaxed text-muted">
                Your details are only used for project communication, invoices and account recovery. The team never
                sees passwords, and internal notes stay hidden from the client portal.
              </div>
            </div>
          </div>
        )}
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