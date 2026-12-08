import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { useToast } from "../components/Toast";
import { PageHeader, StatCard } from "../components/ui";
import { QueryPanel } from "../components/QueryPanel";
import type { PublicSettings, SmsGatewayConfig, SmsProviderStatus } from "../lib/types";

export default function Integrations() {
  const toast = useToast();
  const credits = useApiQuery<SmsProviderStatus>(["admin", "sms", "credits"], "/admin/aakashsms/credits");
  const email = useApiQuery<{ configured: boolean; transport: string; secure_transport: boolean; sender_configured: boolean; public_url_configured: boolean }>(
    ["admin", "email", "status"], "/admin/email/status",
  );
  const gateway = useApiQuery<SmsGatewayConfig>(["admin", "sms", "gateway"], "/admin/sms-gateway");
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");

  const [form, setForm] = useState({ protocol: "https", ip: "", port: "", token: "" });
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    if (gateway.data && !seeded) {
      setForm({ protocol: gateway.data.protocol, ip: gateway.data.ip, port: gateway.data.port, token: "" });
      setSeeded(true);
    }
  }, [gateway.data, seeded]);

  const save = useApiMutation<SmsGatewayConfig, { protocol: string; ip: string; port: string; token: string }>(
    (values) => api.patch("/admin/sms-gateway", values),
    {
      invalidate: [["admin", "sms", "gateway"], ["admin", "sms", "credits"]],
      onSuccess: () => {
        setForm((current) => ({ ...current, token: "" }));
      },
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Integrations"
        description="Connection status and gateway settings. Provider tokens are write-only and never displayed."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="cs-panel p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold">SMS gateway</h2>
          <p className="mt-2 text-sm text-muted">
            Enter the gateway IP or host and token. Sending still follows the review, approval and
            reconciliation steps in the SMS queue.
          </p>

          <QueryPanel query={gateway}>
            {(data) => (
              <div className="mt-4 space-y-4">
                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  <StatCard label="Status" value={data.enabled ? "Enabled" : "Disabled"} />
                  <StatCard label="Token" value={data.token_configured ? "Configured" : "Missing"} />
                </div>
                <p className="text-xs text-muted">
                  Base URL: <span className="font-mono">{data.base_url || "not configured"}</span>
                </p>

                <form
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const submitted = { ...form };
                    toast.track(
                      () => save.mutateAsync(submitted),
                      {
                        loading: "Saving SMS gateway settings",
                        waiting: "Updating the secure gateway configuration…",
                        success: "SMS gateway settings saved.",
                        error: (error) => errorMessage(error),
                      },
                    );
                  }}
                >
                  <label className="grid gap-1">
                    <span className="cs-label">Protocol</span>
                    <select
                      className="cs-input"
                      value={form.protocol}
                      onChange={(event) => setForm({ ...form, protocol: event.target.value })}
                    >
                      <option value="https">https</option>
                      <option value="http">http</option>
                    </select>
                  </label>
                  <label className="grid gap-1">
                    <span className="cs-label">Gateway IP or host</span>
                    <input
                      className="cs-input"
                      value={form.ip}
                      onChange={(event) => setForm({ ...form, ip: event.target.value })}
                      placeholder="192.168.1.10 or sms.example.com"
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="cs-label">Port (optional)</span>
                    <input
                      className="cs-input"
                      value={form.port}
                      onChange={(event) => setForm({ ...form, port: event.target.value })}
                      placeholder="8080"
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="cs-label">Token</span>
                    <input
                      className="cs-input"
                      type="password"
                      value={form.token}
                      onChange={(event) => setForm({ ...form, token: event.target.value })}
                      placeholder={data.token_configured ? "Leave blank to keep current token" : "Enter gateway token"}
                    />
                  </label>
                  <button className="cs-btn-primary" type="submit" disabled={save.isPending}>
                    {save.isPending ? "Saving…" : "Save gateway settings"}
                  </button>
                </form>
              </div>
            )}
          </QueryPanel>
        </section>

        <section className="cs-panel p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold">AakashSMS status</h2>
          <p className="mt-2 text-sm text-muted">Used for campaign credit checks and explicitly confirmed campaign submission.</p>
          <div className="mt-5">
            {credits.isPending ? (
              <p className="text-sm text-muted">Checking provider status…</p>
            ) : credits.isError ? (
              <p className="text-sm text-danger">Unavailable: {errorMessage(credits.error)}</p>
            ) : !credits.data?.enabled ? (
              <p className="text-sm text-muted">Disabled · {credits.data?.message}</p>
            ) : (
              <p className="text-sm font-semibold text-brand-600">Connected · credit check succeeded</p>
            )}
          </div>
          <p className="mt-4 text-xs text-muted">Raw provider responses, tokens and credentials are not rendered here.</p>
          <Link to="/admin/sms-queue" className="cs-btn-secondary mt-5">Open SMS queue</Link>
        </section>

        <section className="cs-panel p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold">Transactional email</h2>
          <p className="mt-2 text-sm text-muted">Used for password reset and email verification links. Credentials remain in the server environment.</p>
          <QueryPanel query={email}>
            {(data) => (
              <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <StatCard label="Transport" value={data.transport} />
                <StatCard label="Status" value={data.configured ? "Configured" : "Not configured"} />
                <p className="text-muted">Secure connection: {data.secure_transport ? "Enabled" : "Not available"}</p>
                <p className="text-muted">Sender identity: {data.sender_configured ? "Configured" : "Missing"}</p>
                <p className="text-muted sm:col-span-2">Public app URL: {data.public_url_configured ? "Configured" : "Missing"}</p>
              </div>
            )}
          </QueryPanel>
          <p className="mt-4 text-xs text-muted">SMTP host, sender address, username and password are never returned to this page.</p>
        </section>

        <section className="cs-panel p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold">Published business profile</h2>
          <QueryPanel query={settings}>
            {(data) => (
              <div className="mt-4 grid gap-3 text-sm">
                <StatCard label="Business name" value={data.business_name} />
                <p className="text-muted">Currency: {data.currency} · Timezone: {data.timezone}</p>
                <p className="text-muted">Email: {data.business_email || "Not published"}</p>
                <p className="text-muted">Phone: {data.business_phone || "Not published"}</p>
              </div>
            )}
          </QueryPanel>
          <Link to="/admin/settings" className="cs-btn-secondary mt-5">Edit settings</Link>
        </section>
      </div>
      <p className="mt-4 text-xs text-muted">
        Gateway tokens are stored server-side and are never returned to the browser.
      </p>
    </>
  );
}