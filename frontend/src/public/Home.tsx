import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Layout,
  MessageSquare,
  Palette,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { Announcement, PortfolioItem, PublicSettings, ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState } from "../components/ui";

const SERVICE_ICONS = [MessageSquare, Video, Palette, ImageIcon, Layout, Sparkles];

const PROCESS_STEPS = [
  { title: "Submit", body: "Describe the service, scope and deadline. No files are required to start." },
  { title: "Review", body: "Our team checks feasibility and replies with a clear quotation." },
  { title: "Approve", body: "Accept the quote, upload source files and confirm payment." },
  { title: "Deliver", body: "Receive approved deliverables in your private portal." },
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
      <section className="relative overflow-hidden border-b border-line bg-[#0f1f1a] text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(39,107,86,.35),_transparent_45%),radial-gradient(circle_at_bottom_left,_rgba(23,63,51,.45),_transparent_50%)]" />
        <div className="relative cs-container grid gap-12 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-300">
              <Sparkles size={13} /> Digital services · creative production
            </span>
            <h1 className="mt-6 max-w-3xl font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl lg:text-[60px]">
              {settings.data?.tagline || "Digital services, delivered with care."}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Request SMS campaigns, video editing, social media creative, photo editing, graphic design and custom
              work from one place. Every request is reviewed by our team before work begins — nothing is sent or
              published automatically.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/services" className="cs-btn-primary">
                Explore services <ArrowRight size={16} />
              </Link>
              <Link to="/contact" className="cs-btn border-white/25 text-white hover:bg-white/10">
                Talk to us
              </Link>
            </div>
            <div className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/10 pt-6">
              {[
                { value: serviceCount || "—", label: "Services" },
                { value: portfolioCount || "—", label: "Published projects" },
                { value: "100%", label: "Reviewed by team" },
              ].map((stat) => (
                <div key={stat.label}>
                  <p className="font-display text-2xl font-extrabold text-white">{stat.value}</p>
                  <p className="mt-1 text-xs text-slate-400">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="cs-panel border-white/10 bg-white/[0.06] p-6 text-white backdrop-blur">
            <p className="font-display text-lg font-bold">How a request moves</p>
            <ol className="mt-5 space-y-4">
              {PROCESS_STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-400/10 text-sm font-bold text-emerald-300">
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-semibold">{step.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-300">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-6 flex items-center gap-2 rounded-md border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">
              <ShieldCheck size={15} /> No campaign is sent or published without approval.
            </div>
          </div>
        </div>
      </section>

      <section className="cs-container py-20">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="cs-eyebrow">What we do</p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Services built for delivery</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Each service has a clear intake flow, review step and approval gate so you always know where your
              request stands.
            </p>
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
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.map((service, index) => {
                const Icon = SERVICE_ICONS[index % SERVICE_ICONS.length];
                return (
                  <Link key={service.type} to={`/services/${service.type.replaceAll("_", "-")}`} className="cs-card-link group">
                    <span className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                      <Icon size={18} />
                    </span>
                    <h3 className="mt-4 font-display text-lg font-bold">{service.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{service.description}</p>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
                      Details <ArrowRight size={14} />
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </QueryPanel>
      </section>

      <section className="border-y border-line bg-slate-50">
        <div className="cs-container grid gap-12 py-20 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="cs-eyebrow">Portfolio</p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Approved work</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Projects appear here only after an administrator publishes them, so every item is finished and
              approved.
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
              <div className="grid gap-3">
                {data.slice(0, 4).map((item) => (
                  <Link
                    key={item.id}
                    to={`/portfolio/${item.slug}`}
                    className="cs-panel flex items-center justify-between gap-4 p-4 transition-colors hover:border-brand-600"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{item.title}</span>
                      <span className="text-xs text-muted">{item.service_type.replaceAll("_", " ")}</span>
                    </span>
                    <ArrowRight size={16} className="shrink-0 text-brand-600" />
                  </Link>
                ))}
              </div>
            )}
          </QueryPanel>
        </div>
      </section>

      <section className="cs-container py-20">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="cs-eyebrow">Updates</p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Announcements</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">Latest news and updates from the team.</p>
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
            <div className="grid gap-4 md:grid-cols-3">
              {data.slice(0, 3).map((item) => (
                <article key={item.id} className="cs-panel p-5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-brand-700">
                    Published
                  </span>
                  <h3 className="mt-3 font-display text-lg font-bold">{item.title}</h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{item.body}</p>
                </article>
              ))}
            </div>
          )}
        </QueryPanel>
      </section>

      <section className="bg-brand-800 text-white">
        <div className="cs-container grid gap-6 py-16 sm:grid-cols-[1.4fr_0.6fr] sm:items-center">
          <div>
            <h2 className="font-display text-3xl font-bold sm:text-4xl">Ready to start a project?</h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-emerald-100">
              Tell us what you need and our team will review it, quote it and guide you through delivery.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 sm:justify-end">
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