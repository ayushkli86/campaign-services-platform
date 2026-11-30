import { Link } from "react-router-dom";
import { useApiQuery } from "../lib/query";
import type { PublicSettings } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { PageHeader } from "../components/ui";

export default function Pricing() {
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");
  return (
    <div className="cs-container py-14">
      <PageHeader eyebrow="Pricing" title="Quotations, not price lists" description="Work is priced per request. A formal quotation is issued after the team reviews your requirements." />
      <QueryPanel query={settings}>
        {(data) => (
          <div className="grid gap-5 md:grid-cols-3">
            <div className="cs-panel p-6">
              <h2 className="font-display font-bold">1. Submit</h2>
              <p className="mt-2 text-sm text-muted">Describe the work and your deadline in the request form.</p>
            </div>
            <div className="cs-panel p-6">
              <h2 className="font-display font-bold">2. Review</h2>
              <p className="mt-2 text-sm text-muted">Receive an itemised quotation in {data.currency} with validity dates.</p>
            </div>
            <div className="cs-panel p-6">
              <h2 className="font-display font-bold">3. Approve</h2>
              <p className="mt-2 text-sm text-muted">Accept the quotation in your portal to begin production.</p>
            </div>
            <div className="cs-panel p-6 md:col-span-3">
              <p className="text-sm text-muted">No fixed prices are published. The amount for your project is the total on your accepted quotation and invoice.</p>
              <Link to="/login" className="cs-btn-primary mt-4">Sign in to request a quote</Link>
            </div>
          </div>
        )}
      </QueryPanel>
    </div>
  );
}
