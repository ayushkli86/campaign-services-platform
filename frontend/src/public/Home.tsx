import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { Announcement, PortfolioItem, PublicSettings, ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState } from "../components/ui";

const SERIF = "font-[Fraunces,Georgia,serif]";

const PROCESS = [
  "Submit your request with requirements and deadline.",
  "Our team reviews it and sends a clear quotation.",
  "Approve the quote, upload source files and confirm payment.",
  "Receive approved deliverables in your private portal.",
];

export default function Home() {
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const portfolio = useApiQuery<PortfolioItem[]>(["public", "portfolio"], "/public/portfolio");
  const announcements = useApiQuery<Announcement[]>(["public", "announcements"], "/public/announcements");
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");

  const serviceCount = services.data?.length ?? 0;
  const portfolioCount = portfolio.data?.length ?? 0;

  return (
    <div className="bg-white text-ink">
      <section className="relative border-b border-line">
        <div className="absolute inset-0 bg-[url('/tech-hero.jpg')] bg-cover bg-center opacity-[0.07]" />
        <div className="relative cs-container grid gap-12 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:py-28">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted">Campaign Services</p>
            <h1 className={`mt-6 ${SERIF} text-5xl font-semibold leading-[1.02] tracking-tight text-ink sm:text-6xl lg:text-7xl`}>
              {settings.data?.tagline || "Digital services, delivered with care."}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              SMS campaigns, video editing, social media creative, photo editing, graphic design and custom work —
              requested, reviewed and delivered through one portal. Every request is checked by our team before work
              begins.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-6">
              <Link to="/services" className="inline-flex items-center gap-2 border-b border-ink pb-1 text-sm font-semibold text-ink hover:text-brand-600 hover:border-brand-600">
                Explore services <ArrowRight size={15} />
              </Link>
              <Link to="/contact" className="text-sm font-medium text-muted hover:text-ink">
                Talk to us
              </Link>
            </div>
          </div>

          <div className="lg:pl-8">
            <p className={`mb-6 ${SERIF} text-2xl font-semibold tracking-tight text-ink`}>How engagement works</p>
            <ol className="border-t border-line">
              {PROCESS.map((step, index) => (
                <li key={step} className="grid grid-cols-[3rem_1fr] gap-4 border-b border-line py-5">
                  <span className={`pt-0.5 ${SERIF} text-lg text-muted`}>{String(index + 1).padStart(2, "0")}</span>
                  <p className="text-sm leading-relaxed text-ink">{step}</p>
                </li>
              ))}
            </ol>
            <p className="mt-5 text-xs text-muted">Nothing is sent or published without approval.</p>
          </div>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="cs-container grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[
            { value: serviceCount ? String(serviceCount) : "—", label: "Services available" },
            { value: portfolioCount ? String(portfolioCount) : "—", label: "Published projects" },
            { value: "Reviewed", label: "Every request checked by our team" },
          ].map((stat) => (
            <div key={stat.label} className="px-2 py-10 sm:px-8">
              <p className={`${SERIF} text-5xl font-semibold tracking-tight text-ink`}>{stat.value}</p>
              <p className="mt-2 text-sm text-muted">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="cs-container py-24">
        <div className="mb-12 max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted">Services</p>
          <h2 className={`${SERIF} mt-3 text-4xl font-semibold tracking-tight text-ink sm:text-5xl`}>What we deliver</h2>
          <p className="mt-4 text-base leading-relaxed text-muted">
            Each service has a clear intake flow, review step and approval gate, so you always know where your request
            stands.
          </p>
        </div>
        <QueryPanel
          query={services}
          empty={<EmptyState title="No services are published" description="Services will appear here once they are enabled." />}
        >
          {(data) => (
            <div className="grid gap-x-12 gap-y-8 md:grid-cols-2">
              {data.map((service) => (
                <Link
                  key={service.type}
                  to={`/services/${service.type.replaceAll("_", "-")}`}
                  className="group block border-t border-line pt-6"
                >
                  <h3 className={`${SERIF} text-2xl font-semibold tracking-tight text-ink group-hover:text-brand-600`}>
                    {service.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{service.description}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.16em] text-brand-600">
                    Details <ArrowRight size={12} />
                  </span>
                </Link>
              ))}
            </div>
          )}
        </QueryPanel>
      </section>

      <section className="border-y border-line bg-canvas">
        <div className="cs-container grid gap-12 py-24 lg:grid-cols-[0.75fr_1.25fr]">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted">Portfolio</p>
            <h2 className={`${SERIF} mt-3 text-4xl font-semibold tracking-tight text-ink sm:text-5xl`}>Approved work</h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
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
              <div className="border-t border-line">
                {data.slice(0, 4).map((item) => (
                  <Link
                    key={item.id}
                    to={`/portfolio/${item.slug}`}
                    className="group grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line py-5"
                  >
                    <span>
                      <span className={`${SERIF} block text-xl font-semibold tracking-tight text-ink group-hover:text-brand-600`}>
                        {item.title}
                      </span>
                      <span className="text-xs text-muted">{item.service_type.replaceAll("_", " ")}</span>
                    </span>
                    <ArrowRight size={16} className="text-muted group-hover:text-brand-600" />
                  </Link>
                ))}
              </div>
            )}
          </QueryPanel>
        </div>
      </section>

      <section className="cs-container py-24">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted">Updates</p>
            <h2 className={`${SERIF} mt-3 text-4xl font-semibold tracking-tight text-ink sm:text-5xl`}>Announcements</h2>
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
            <div className="grid gap-8 md:grid-cols-3">
              {data.slice(0, 3).map((item) => (
                <article key={item.id} className="border-t border-line pt-5">
                  <h3 className={`${SERIF} text-xl font-semibold tracking-tight text-ink`}>{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
                </article>
              ))}
            </div>
          )}
        </QueryPanel>
      </section>

      <section className="border-t border-line bg-ink text-white">
        <div className="cs-container flex flex-col items-start justify-between gap-8 py-20 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <h2 className={`${SERIF} text-4xl font-semibold tracking-tight sm:text-5xl`}>Ready to start a project?</h2>
            <p className="mt-3 text-sm text-slate-300">
              Tell us what you need and our team will review, quote and guide you through delivery.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/services" className="cs-btn bg-white text-ink hover:bg-slate-100">
              Browse services <ArrowRight size={16} />
            </Link>
            <Link to="/contact" className="cs-btn border-white/30 text-white hover:bg-white/10">
              Contact us
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}