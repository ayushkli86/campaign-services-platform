import { api, errorMessage } from "../lib/api";
import { useApiQuery } from "../lib/query";
import { QueryPanel } from "../components/QueryPanel";
import { PageHeader, StatCard } from "../components/ui";
import type { PublicSettings, SmsProviderStatus } from "../lib/types";
import { Link } from "react-router-dom";

export default function Integrations() {
  const credits = useApiQuery<SmsProviderStatus>(["admin", "sms", "credits"], "/admin/aakashsms/credits");
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");

  return (
    <>
      <PageHeader eyebrow="Operations center" title="Integrations" description="Connection status only. Provider tokens and secrets are never sent to or displayed in the browser." />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="cs-panel p-6">
          <h2 className="font-display text-lg font-bold">AakashSMS</h2>
          <p className="mt-2 text-sm text-muted">Used for campaign credit checks and explicitly confirmed campaign submission.</p>
          <div className="mt-5">
            {credits.isPending ? <p className="text-sm text-muted">Checking provider status…</p> : credits.isError ? (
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
        <section className="cs-panel p-6">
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
      <p className="mt-4 text-xs text-muted">No integration token fields exist in this frontend. Credential changes must be made in the server environment.</p>
    </>
  );
}
