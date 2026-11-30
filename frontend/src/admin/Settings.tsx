import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { useToast } from "../components/Toast";
import { Field, PageHeader } from "../components/ui";
import { QueryPanel } from "../components/QueryPanel";

const schema = z.record(z.string());

export default function AdminSettings() {
  const toast = useToast();
  const settings = useApiQuery<Record<string, string>>(["admin", "settings"], "/admin/settings");
  const form = useForm<Record<string, string>>({ resolver: zodResolver(schema), defaultValues: {} });
  const save = useApiMutation<Record<string, string>, Array<{ key: string; value: string }>>(
    (items) => api.patch("/admin/settings", items),
    {
      invalidate: [["admin", "settings"], ["public", "settings"]],
      onSuccess: () => toast.push("Settings saved."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  useEffect(() => {
    if (settings.data) form.reset(settings.data);
  }, [settings.data, form]);

  return (
    <>
      <PageHeader eyebrow="Operations center" title="Settings" description="Business details published on the website. The API patch body is an array of key/value pairs." />
      <QueryPanel query={settings}>
        {(data) => {
          const keys = Object.keys(data);
          if (keys.length === 0) return <p className="cs-panel p-5 text-sm text-muted">No settings are available.</p>;
          return (
            <form className="cs-panel max-w-3xl space-y-4 p-6" onSubmit={form.handleSubmit((values) => save.mutate(Object.entries(values).map(([key, value]) => ({ key, value }))))}>
              {keys.map((key) => (
                <Field key={key} label={key.replaceAll("_", " ")} error={form.formState.errors[key]?.message}>
                  <input className="cs-input" {...form.register(key)} />
                </Field>
              ))}
              <button className="cs-btn-primary" type="submit" disabled={save.isPending}>Save settings</button>
            </form>
          );
        }}
      </QueryPanel>
    </>
  );
}
