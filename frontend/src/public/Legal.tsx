import { Link } from "react-router-dom";
import { PageHeader } from "../components/ui";
import { useApiQuery } from "../lib/query";
import type { PublicSettings } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";

function LegalPage({ title, eyebrow, sections }: { title: string; eyebrow: string; sections: Array<{ heading: string; body: string }> }) {
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");
  return (
    <div className="cs-container py-14">
      <PageHeader eyebrow={eyebrow} title={title} />
      <QueryPanel query={settings}>
        {(data) => (
          <div className="mx-auto max-w-3xl">
            <div className="cs-panel divide-y divide-line p-7">
              {sections.map((section) => (
                <section key={section.heading} className="py-5 first:pt-0 last:pb-0">
                  <h2 className="font-display font-bold">{section.heading}</h2>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted">{section.body}</p>
                </section>
              ))}
            </div>
            <p className="mt-5 text-sm text-muted">
              Questions? Use the <Link className="font-semibold text-brand-600" to="/contact">contact form</Link>. Published business email: {data.business_email || "not published"}.
            </p>
          </div>
        )}
      </QueryPanel>
    </div>
  );
}

export function PrivacyPolicy() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy policy"
      sections={[
        { heading: "Information we handle", body: "We store the account details, service requests, messages and files that you provide through this platform so we can deliver and support your work." },
        { heading: "How information is used", body: "Information is used to review requests, prepare quotations, manage projects, deliver files and keep an audit trail of administrative actions." },
        { heading: "Files and campaigns", body: "Uploaded files are kept private and are served only through authenticated, time-limited links. SMS campaign submission does not send messages; sending requires separate administrator approval." },
        { heading: "Your choices", body: "You may update your profile in the client portal. For account or data requests, contact us using the published contact details." },
      ]}
    />
  );
}

export function Terms() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms and conditions"
      sections={[
        { heading: "Requests and quotations", body: "Submitting a request does not create a confirmed order. Work begins after a quotation is issued and accepted in the portal." },
        { heading: "Client responsibilities", body: "Provide accurate requirements and source materials, and review deliverables in a reasonable time. You are responsible for the content you supply, including recipient lists for SMS campaigns." },
        { heading: "Campaign authorization", body: "External actions such as SMS sending are performed only after explicit administrator confirmation. Client submissions never initiate delivery." },
        { heading: "Deliverables", body: "Files become available in the client portal after internal approval. Download links are time-limited and require authentication." },
      ]}
    />
  );
}
