import { Link } from "react-router-dom";
import { ArrowRight, Mail } from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { PublicSettings } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { usePageMeta } from "../lib/pageMeta";
import { PageHero } from "../components/PublicSections";

type LegalSection = { heading: string; body: string };

function LegalPage({ title, eyebrow, intro, sections }: { title: string; eyebrow: string; intro: string; sections: LegalSection[] }) {
  usePageMeta(title, intro);
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");
  return (
    <div className="overflow-hidden bg-white text-ink">
      <PageHero eyebrow={eyebrow} title={title} description={intro} image="/images/photo-1497366754035-f200968a6e72.jpg" />

      <section className="cs-container py-16 sm:py-24">
        <div className="grid gap-10 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-16">
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-28">
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">On this page</p>
              <ol className="mt-4 space-y-1 border-l border-line">
                {sections.map((section, index) => (
                  <li key={section.heading}>
                    <a href={`#section-${index + 1}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-sm font-semibold text-muted transition hover:border-brand-500 hover:text-brand-700">{section.heading}</a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>

          <div className="max-w-3xl">
            <div className="space-y-5">
              {sections.map((section, index) => (
                <section key={section.heading} id={`section-${index + 1}`} className="scroll-mt-28 rounded-[20px] border border-line bg-white p-6 shadow-[0_3px_14px_rgba(18,60,53,.04)] sm:p-8">
                  <div className="flex items-start gap-4">
                    <span aria-hidden="true" className="font-display text-2xl font-black tracking-[-.05em] text-emerald-800">0{index + 1}</span>
                    <div className="min-w-0">
                      <h2 className="font-display text-xl font-bold tracking-tight text-[#183b30]">{section.heading}</h2>
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted sm:text-base sm:leading-8">{section.body}</p>
                    </div>
                  </div>
                </section>
              ))}
            </div>

            <QueryPanel query={settings}>
              {(data) => (
                <div className="mt-8 flex flex-col gap-4 rounded-[20px] bg-[#f3f7f4] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
                  <div className="min-w-0">
                    <p className="font-display text-lg font-bold text-[#183b30]">Questions?</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                      <Mail size={15} className="shrink-0 text-brand-700" />
                      <span>Published business email:</span>
                      {data.business_email ? <a className="break-all font-semibold text-brand-700" href={`mailto:${data.business_email}`}>{data.business_email}</a> : <span className="font-semibold text-[#315348]">not published</span>}
                    </p>
                  </div>
                  <Link to="/contact" className="cs-btn-primary min-h-12 shrink-0 px-5 text-sm">Use the contact form <ArrowRight size={16} /></Link>
                </div>
              )}
            </QueryPanel>
          </div>
        </div>
      </section>
    </div>
  );
}

export function PrivacyPolicy() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy policy"
      intro="How we handle the information you share through this platform."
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
      intro="The basic terms for requesting and receiving work through this platform."
      sections={[
        { heading: "Requests and quotations", body: "Submitting a request does not create a confirmed order. Work begins after a quotation is issued and accepted in the portal." },
        { heading: "Client responsibilities", body: "Provide accurate requirements and source materials, and review deliverables in a reasonable time. You are responsible for the content you supply, including recipient lists for SMS campaigns." },
        { heading: "Campaign authorization", body: "External actions such as SMS sending are performed only after explicit administrator confirmation. Client submissions never initiate delivery." },
        { heading: "Deliverables", body: "Files become available in the client portal after internal approval. Download links are time-limited and require authentication." },
      ]}
    />
  );
}
