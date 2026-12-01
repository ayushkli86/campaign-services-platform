import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { Announcement, PortfolioItem, PublicSettings, ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState } from "../components/ui";

const PROCESS_STEPS = [
  "Submit your request with requirements and deadline.",
  "Our team reviews it and sends a clear quotation.",
  "Approve the quote and upload your source files.",
  "Receive approved deliverables in your portal.",
];

export default function Home() {
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const portfolio = useApiQuery<PortfolioItem[]>(["public", "portfolio"], "/public/portfolio");
  const announcements = useApiQuery<Announcement[]>(["public", "announcements"], "/public/announcements");
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");

  const serviceCount = services.data?.length ?? 0;
  const portfolioCount = portfolio.data?.length ?? 0;

  return (
    <>
      <section className="border-b border-brand-800 bg-brand-800 text-white">
        <div className="cs-container grid gap-12 py-20 lg:grid-cols-[1.1fr_0.9fr] lg:py-28">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-emerald-200">
              Digital services · creative production
            </p>
            <h1 className="mt-6 max-w-3xl font-display text-4xl font-extrabold leading-[1.02] tracking-tight sm:text-5xl lg:text-6xl">
              {settings.data?.tagline || "Digital services, delivered with care."}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-emerald-100/90 sm:text-lg">
              Request SMS campaigns, video editing, social media creative, photo editing, graphic design and custom
              work from one place. Every request is reviewed by our team before work begins.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/services" className="cs-btn bg-white text-brand-800 hover:bg-emerald-50">
                Explore services <ArrowRight size={16} />
              </Link>
              <Link to="/contact" className="cs-btn border-white/30 text-white hover:bg-white/10">
                Talk to us
              </Link>
            </div>
          </div>

          <div className="border border-white/20 p-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-emerald-200">Process</p>
            <ol className="mt-6 space-y-5">
              {PROCESS_STEPS.map((step, index) => (
                <li key={step} className="flex gap-4 border-b border-white/10 pb-5 last:border-0 last:pb-0">
                  <span className="font-display text-2xl font-bold text-emerald-300">{String(index + 1).padStart(2, "0")}</span>
                  <p className="text-sm leading-relaxed text-emerald-50">{step}</p>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-xs text-emerald-200/80">No campaign is sent or published without approval.</p>
          </div>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="cs-container grid gap-px bg-line sm:grid-cols-3">
          {[
            { value: serviceCount || "—", label: "Services available" },
            { value: portfolioCount || "—", label: "Published projects" },
            { value: "Reviewed", label: "Every request checked by our team" },
          ].map((stat) => (
            <div key={stat.label} className="bg-white px-6 py-10">
              <p className="font-display text-4xl font-extrabold tracking-tight text-ink">{stat.value}</p>
              <p className="mt-2 text-sm text-muted">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="cs-container py-20">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="cs-eyebrow">Services</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">What we deliver</h2>
          </div>
          <Link to="/services" className="text-sm font-semibold text-brand-600">
            View all services →
          </Link>
        </div>
        <QueryPanel
          query={services}
          empty={<EmptyState title="No services are published" description="Services will appear here once they are enabled." />}
        >
          {(data) => (
            <div className="grid gap-6 md:grid-cols-2">
              {data.map((service) => (
                <Link
                  key={service.type}
                  to={`/services/${service.type.replaceAll("_", "-")}`}
                  className="group border-t border-line pt-5 transition-colors hover:border-brand-600"
                >
                  <h3 className="font-display text-xl font-bold tracking-tight group-hover:text-brand-700">{service.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{service.description}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
                    Details <ArrowRight size={14} />
                  </span>
                </Link>
              ))}
            </div>
          )}
        </QueryPanel>
      </section>

      <section className="border-y border-line bg-canvas">
        <div className="cs-container grid gap-12 py-20 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <p className="cs-eyebrow">Portfolio</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Approved work</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Projects appear here only after an administrator publishes them.
            </p>
            <Link to="/portfolio" className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
              Browse portfolio <ArrowRight size={14} />
            </Link>
          </div>
          <QueryPanel
            query={portfolio}
            empty={<EmptyState title="No portfolio projects yet" description="There is no published work to display right now." />}
          >
            {(data) => (
              <div className="grid gap-4">
                {data.slice(0, 4).map((item) => (
                  <Link
                    key={item.id}
                    to={`/portfolio/${item.slug}`}
                    className="group flex items-center justify-between gap-4 border-b border-line pb-4 last:border-0"
                  >
                    <span>
                      <span className="block font-semibold group-hover:text-brand-700">{item.title}</span>
                      <span className="text-xs text-muted">{item.service_type.replaceAll("_", " ")}</span>
                    </span>
                    <ArrowRight size={16} className="shrink-0 text-muted group-hover:text-brand-600" />
                  </Link>
                ))}
              </div>
            )}
          </QueryPanel>
        </div>
      </section>

      <section className="cs-container py-20">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="cs-eyebrow">Updates</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Announcements</h2>
          </div>
          <Link to="/announcements" className="text-sm font-semibold text-brand-600">
            All announcements →
          </Link>
        </div>
        <QueryPanel
          query={announcements}
          empty={<EmptyState title="No announcements yet" description="Published announcements will appear here." />}
        >
          {(data) => (
            <div className="grid gap-6 md:grid-cols-3">
              {data.slice(0, 3).map((item) => (
                <article key={item.id} className="border-t border-line pt-5">
                  <h3 className="font-display text-lg font-bold tracking-tight">{item.title}</h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{item.body}</p>
                </article>
              ))}
            </div>
          )}
        </QueryPanel>
      </section>

      <section className="border-t border-line bg-brand-800 text-white">
        <div className="cs-container flex flex-col items-start justify-between gap-6 py-16 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Ready to start a project?</h2>
            <p className="mt-2 max-w-xl text-sm text-emerald-100/90">
              Tell us what you need and our team will review, quote and guide you through delivery.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/services" className="cs-btn bg-white text-brand-800 hover:bg-emerald-50">
              Browse services <ArrowRight size={16} />
            </Link>
            <Link to="/contact" className="cs-btn border-white/30 text-white hover:bg-white/10">
              Contact us
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}