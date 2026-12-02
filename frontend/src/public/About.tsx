import { Link } from "react-router-dom";
import { useApiQuery } from "../lib/query";
import type { PublicSettings } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { PageHeader } from "../components/ui";

export default function About() {
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");
  return (
    <div className="cs-container py-14">
      <PageHeader eyebrow="About" title="A clear process for digital work" description="A single portal for requesting services, reviewing quotations, sharing files and receiving approved deliverables." />
      <QueryPanel query={settings}>
        {(data) => (
          <div className="grid gap-6 lg:grid-cols-[1.4fr_0.6fr]">
            <div className="cs-panel p-5 sm:p-7">
              <h2 className="font-display text-xl font-bold">{data.business_name}</h2>
              <p className="mt-3 text-sm leading-7 text-muted">{data.tagline}</p>
              <p className="mt-4 text-sm leading-7 text-muted">
                Clients submit requests with their requirements. The team reviews each request, prepares a quotation and manages production. Deliverables are approved before they appear in the client portal. Campaign actions such as SMS sending require explicit administrator approval and are never triggered by a client form submission.
              </p>
              <Link to="/contact" className="cs-btn-primary mt-6">Contact the team</Link>
            </div>
            <div className="cs-panel h-fit p-6">
              <h3 className="font-display font-bold">Published contact details</h3>
              <div className="mt-3 grid gap-2 text-sm text-muted">
                <p>Email: {data.business_email || "Not published"}</p>
                <p>Phone: {data.business_phone || "Not published"}</p>
                <p>Address: {data.business_address || "Not published"}</p>
                <p>Timezone: {data.timezone}</p>
              </div>
            </div>
          </div>
        )}
      </QueryPanel>
    </div>
  );
}
