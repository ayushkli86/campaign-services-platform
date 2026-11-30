import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { Announcement, PortfolioItem, PublicSettings, ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, StatusBadge } from "../components/ui";

export default function Home() {
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const portfolio = useApiQuery<PortfolioItem[]>(["public", "portfolio"], "/public/portfolio");
  const announcements = useApiQuery<Announcement[]>(["public", "announcements"], "/public/announcements");
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");

  return (
    <>
      <section className="border-b border-line bg-[#142924] text-white">
        <div className="cs-container grid gap-10 py-16 lg:grid-cols-[1.15fr_0.85fr] lg:py-24">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-300">Digital services · creative production</p>
            <h1 className="mt-5 max-w-3xl font-display text-4xl font-extrabold leading-tight sm:text-5xl lg:text-[54px]">
              {settings.data?.tagline || "Digital services, delivered with care."}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300">
              Request SMS campaigns, video editing, social media creative, photo editing, graphic design and custom work from one place. Every request is reviewed by our team before work begins.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/services" className="cs-btn-primary">Explore services <ArrowRight size={16} /></Link>
              <Link to="/contact" className="cs-btn border-white/30 text-white hover:bg-white/10">Talk to us</Link>
            </div>
          </div>
          <div className="cs-panel border-white/10 bg-white/5 p-6 text-white">
            <p className="font-display text-lg font-bold">How requests work</p>
            <ul className="mt-5 grid gap-4 text-sm text-slate-200">
              {[
                "Submit a request with your requirements",
                "Our team reviews it and shares a quotation",
                "Approve the quote and upload your source files",
                "Receive approved deliverables in your portal",
              ].map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-emerald-400/40 text-xs font-bold text-emerald-300">{index + 1}</span>
                  {step}
                </li>
              ))}
            </ul>
            <p className="mt-6 inline-flex items-center gap-2 text-xs text-emerald-300">
              <CheckCircle2 size={15} /> No campaign is sent or published automatically.
            </p>
          </div>
        </div>
      </section>

      <section className="cs-container py-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="cs-eyebrow">What we do</p>
            <h2 className="mt-2 font-display text-3xl font-bold">Services</h2>
          </div>
          <Link to="/services" className="text-sm font-semibold text-brand-600">View all services →</Link>
        </div>
        <QueryPanel
          query={services}
          empty={<EmptyState title="No services are published" description="Services will appear here once they are enabled." />}
        >
          {(data) => (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.map((service) => (
                <Link key={service.type} to={`/services/${service.type.replaceAll("_", "-")}`} className="cs-card-link">
                  <h3 className="font-display text-lg font-bold">{service.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{service.description}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-600">Details <ArrowRight size={14} /></span>
                </Link>
              ))}
            </div>
          )}
        </QueryPanel>
      </section>

      <section className="border-y border-line bg-slate-50">
        <div className="cs-container grid gap-10 py-16 lg:grid-cols-2">
          <div>
            <p className="cs-eyebrow">Portfolio</p>
            <h2 className="mt-2 font-display text-3xl font-bold">Approved work</h2>
            <p className="mt-3 text-sm text-muted">Projects appear here only after an administrator publishes them.</p>
            <Link to="/portfolio" className="mt-5 inline-block text-sm font-semibold text-brand-600">Browse portfolio →</Link>
          </div>
          <QueryPanel
            query={portfolio}
            empty={<EmptyState title="No portfolio projects yet" description="There is no published work to display right now." />}
          >
            {(data) => (
              <div className="grid gap-3">
                {data.slice(0, 3).map((item) => (
                  <Link key={item.id} to={`/portfolio/${item.slug}`} className="cs-panel flex items-center justify-between gap-4 p-4 hover:border-brand-600">
                    <span>
                      <span className="block font-semibold">{item.title}</span>
                      <span className="text-xs text-muted">{item.service_type.replaceAll("_", " ")}</span>
                    </span>
                    <ArrowRight size={16} className="text-brand-600" />
                  </Link>
                ))}
              </div>
            )}
          </QueryPanel>
        </div>
      </section>

      <section className="cs-container py-16">
        <div className="mb-6 flex items-end justify-between gap-3">
          <div>
            <p className="cs-eyebrow">Updates</p>
            <h2 className="mt-2 font-display text-3xl font-bold">Announcements</h2>
          </div>
          <Link to="/announcements" className="text-sm font-semibold text-brand-600">All announcements →</Link>
        </div>
        <QueryPanel
          query={announcements}
          empty={<EmptyState title="No announcements yet" description="Published announcements will appear here." />}
        >
          {(data) => (
            <div className="grid gap-4 md:grid-cols-3">
              {data.slice(0, 3).map((item) => (
                <article key={item.id} className="cs-panel p-5">
                  <StatusBadge value="published" />
                  <h3 className="mt-3 font-display font-bold">{item.title}</h3>
                  <p className="mt-2 line-clamp-3 text-sm text-muted">{item.body}</p>
                </article>
              ))}
            </div>
          )}
        </QueryPanel>
      </section>
    </>
  );
}
