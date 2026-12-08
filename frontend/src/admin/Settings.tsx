import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { useToast } from "../components/Toast";
import GradientButton from "../components/kokonutui/gradient-button";
import { Field, PageHeader } from "../components/ui";
import { QueryPanel } from "../components/QueryPanel";

const schema = z.record(z.string(), z.string());

const SMS_SETTINGS: Record<string, string> = {
  sms_rate_npr: "NPR charged per SMS credit. Used for client estimates.",
  sms_service_fee_npr: "One-off NPR fee added to each estimated campaign.",
  sms_tax_percent: "Tax percentage applied to the SMS subtotal (0-100).",
  sms_send_rate_per_minute: "Messages per minute used only for the delivery-time estimate.",
};

const numericSetting = (key: string) => key.startsWith("sms_");

export default function AdminSettings() {
  const toast = useToast();
  const settings = useApiQuery<Record<string, string>>(["admin", "settings"], "/admin/settings");
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema), defaultValues: {} });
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
      <PageHeader eyebrow="Operations center" title="Settings" description="Business details and SMS costing/timing settings. Estimates shown to clients use these values." />
      <QueryPanel query={settings}>
        {(data) => {
          const keys = Object.keys(data);
          if (keys.length === 0) return <p className="cs-panel p-5 text-sm text-muted">No settings are available.</p>;
          return (
            <form className="cs-panel max-w-3xl space-y-5 p-5 sm:p-6" onSubmit={form.handleSubmit((values) => save.mutate(Object.entries(values).map(([key, value]) => ({ key, value }))))}>
              {keys.map((key) => (
                <Field
                  key={key}
                  label={key.replaceAll("_", " ")}
                  hint={SMS_SETTINGS[key]}
                  error={form.formState.errors[key]?.message}
                >
                  <input
                    className="cs-input"
                    type={numericSetting(key) ? "number" : "text"}
                    min={numericSetting(key) ? 0 : undefined}
                    {...form.register(key)}
                  />
                </Field>
              ))}
              <GradientButton className="h-10 rounded-xl px-4 text-sm" type="submit" disabled={save.isPending}>Save settings</GradientButton>
            </form>
          );
        }}
      </QueryPanel>
    </>
  );
}