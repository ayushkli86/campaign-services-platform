import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight, ArrowUpRight, BadgeCheck, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { Announcement, PortfolioItem, PublicSettings, ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState } from "../components/ui";

const reveal = {
  hidden: { opacity: 0, y: 22 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.55 } },
};

const PROCESS = [
  { title: "Tell us what you need", body: "Share your goals, files and deadline through a guided request." },
  { title: "Review a clear proposal", body: "Our team checks the brief and prepares a transparent quotation." },
  { title: "Approve and collaborate", body: "Confirm the scope, share source files and follow progress in one place." },
  { title: "Receive your delivery", body: "Access approved work securely through your private client portal." },
];

export default function Home() {
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const portfolio = useApiQuery<PortfolioItem[]>(["public", "portfolio"], "/public/portfolio");
  const announcements = useApiQuery<Announcement[]>(["public", "announcements"], "/public/announcements");
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");
  const serviceCount = services.data?.length ?? 0;
  const portfolioCount = portfolio.data?.length ?? 0;

  return (
    <div className="overflow-hidden bg-white text-ink">
      <section className="relative isolate border-b border-line bg-[#f4f8f5]">
        <div aria-hidden className="cs-hero-glow absolute inset-0 -z-10" />
        <div aria-hidden className="cs-grid-pattern absolute inset-0 -z-10 opacity-70" />
        <div className="cs-container grid min-h-[620px] items-center gap-14 py-16 sm:py-20 lg:grid-cols-[1.08fr_.92fr] lg:py-24">
          <motion.div initial="hidden" animate="visible" variants={reveal} className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200/80 bg-white/80 px-3.5 py-2 text-[11px] font-bold uppercase tracking-[.16em] text-brand-800 shadow-sm backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" /> Your creative operations partner
            </div>
            <h1 className="mt-7 max-w-[13ch] font-display text-[clamp(3.2rem,7vw,6.4rem)] font-extrabold leading-[.99] tracking-[-.065em] text-[#123c35]">
              {settings.data?.tagline || "Digital services, delivered with care."}
            </h1>
            <p className="mt-7 max-w-xl text-base leading-8 text-[#586b61] sm:text-lg">
              One considered workspace for SMS campaigns, video, social media, photo editing, graphic design and custom work. From first brief to final delivery, every detail stays organised.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link to="/services" className="cs-btn-primary min-h-12 px-6 text-sm">Explore services <ArrowUpRight size={17} /></Link>
              <Link to="/contact" className="cs-btn-secondary min-h-12 px-6">Talk to our team</Link>
            </div>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-medium text-[#607269]">
              <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-brand-600" /> Reviewed before work begins</span>
              <span className="inline-flex items-center gap-2"><BadgeCheck size={15} className="text-brand-600" /> Clear approval checkpoints</span>
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, scale: .97, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: .7, delay: .12 }} className="relative mx-auto w-full max-w-[520px] lg:pl-4">
            <div aria-hidden className="absolute -right-8 -top-8 h-40 w-40 rounded-full border border-brand-200/70" />
            <div aria-hidden className="absolute -bottom-8 -left-8 h-44 w-44 rounded-full bg-brand-100/70 blur-3xl" />
            <div className="cs-premium-surface relative overflow-hidden rounded-[26px] border border-white/90 p-5 sm:p-7">
              <div className="relative mb-7 h-36 overflow-hidden rounded-2xl sm:h-44">
                <img src="https://images.unsplash.com/photo-1558655146-9f40138edfeb?auto=format&fit=crop&w=1100&q=85" alt="Creative design materials and visual campaign planning" className="h-full w-full object-cover" loading="eager" fetchPriority="high" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#102f29]/80 via-[#102f29]/25 to-transparent" />
                <div className="absolute bottom-4 left-4 max-w-[75%] text-white">
                  <p className="text-[10px] font-bold uppercase tracking-[.18em] text-emerald-200">One connected team</p>
                  <p className="mt-1 font-display text-xl font-extrabold tracking-tight sm:text-2xl">Ideas into impact.</p>
                </div>
              </div>
              <div className="flex items-start justify-between gap-4">
                <div><p className="cs-eyebrow">A simpler way to work</p><h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#123c35] sm:text-3xl">From brief to done.</h2></div>
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-800 text-white shadow-lg"><Sparkles size={19} /></span>
              </div>
              <div className="mt-8 space-y-0">
                {PROCESS.map((step, index) => (
                  <div key={step.title} className="group relative grid grid-cols-[42px_1fr] gap-4 pb-6 last:pb-0">
                    {index !== PROCESS.length - 1 && <span aria-hidden className="absolute left-[20px] top-10 h-[calc(100%-28px)] w-px bg-gradient-to-b from-brand-300 to-brand-100" />}
                    <span className="relative z-10 flex h-[42px] w-[42px] items-center justify-center rounded-[14px] border border-brand-100 bg-white text-xs font-extrabold text-brand-700 shadow-sm transition group-hover:border-brand-300 group-hover:bg-brand-50">0{index + 1}</span>
                    <div className="pt-0.5"><h3 className="text-sm font-bold text-[#183b30]">{step.title}</h3><p className="mt-1.5 text-xs leading-6 text-muted">{step.body}</p></div>
                  </div>
                ))}
              </div>
              <div className="mt-7 flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-50/75 px-4 py-3 text-xs font-semibold text-brand-800"><CheckCircle2 size={15} /> Nothing is sent or published without approval.</div>
            </div>
            <div className="absolute -bottom-5 right-6 hidden items-center gap-2 rounded-xl border border-white bg-white px-4 py-3 text-xs font-semibold text-ink shadow-pop sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><ShieldCheck size={15} /></span> One organised client portal
            </div>
          </motion.div>
        </div>
      </section>

      <section className="relative border-b border-line bg-white">
        <div className="cs-container grid grid-cols-1 py-2 sm:grid-cols-3 cs-stat-divider">
          {[
            { value: serviceCount ? String(serviceCount).padStart(2, "0") : "—", label: "Services available" },
            { value: portfolioCount ? String(portfolioCount).padStart(2, "0") : "—", label: "Published projects" },
            { value: "100%", label: "Requests reviewed before work begins" },
          ].map((stat) => <div key={stat.label} className="px-4 py-8 sm:px-9 sm:py-9"><p className="font-display text-4xl font-extrabold tracking-[-.05em] text-[#123c35] sm:text-5xl">{stat.value}</p><p className="mt-2 text-xs font-semibold uppercase tracking-[.12em] text-muted">{stat.label}</p></div>)}
        </div>
      </section>

      <motion.section initial="hidden" whileInView="visible" viewport={{ once: true, amount: .15 }} variants={reveal} className="cs-container py-20 sm:py-24">
        <div className="mb-12 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-2xl"><p className="cs-eyebrow">What we do</p><h2 className="mt-3 font-display text-4xl font-extrabold leading-tight tracking-[-.05em] text-[#123c35] sm:text-5xl">A considered service for every brief.</h2><p className="mt-4 max-w-xl text-sm leading-7 text-muted">Specialist creative and communication services, supported by a clear process and a single point of contact.</p></div>
          <Link to="/services" className="cs-link-arrow inline-flex items-center gap-2 pb-1 text-sm font-bold text-brand-700">View all services <ArrowRight size={16} /></Link>
        </div>
        <QueryPanel query={services} empty={<EmptyState title="No services are published" description="Services will appear here once they are enabled." />}>
          {(data) => <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.map((service, index) => <Link key={service.type} to={`/services/${service.type.replaceAll("_", "-")}`} className="group relative overflow-hidden rounded-2xl border border-line bg-white p-6 shadow-[0_2px_8px_rgba(18,60,53,.025)] transition-all duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-panel-hover">
              <span className="mb-8 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-xs font-extrabold text-brand-700">0{index + 1}</span>
              <h3 className="font-display text-xl font-bold tracking-tight text-[#173b30] group-hover:text-brand-700">{service.name}</h3><p className="mt-2 min-h-[3rem] text-sm leading-6 text-muted">{service.description}</p>
              <span className="cs-link-arrow mt-6 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.13em] text-brand-700">Explore service <ArrowRight size={14} /></span>
              <span aria-hidden className="absolute -bottom-12 -right-10 h-28 w-28 rounded-full bg-brand-50 opacity-0 blur-2xl transition-opacity group-hover:opacity-100" />
            </Link>)}
          </div>}
        </QueryPanel>
      </motion.section>

      <section className="border-y border-line bg-[#f5f8f6]">
        <div className="cs-container grid gap-12 py-20 sm:py-24 lg:grid-cols-[.72fr_1.28fr]">
          <div><p className="cs-eyebrow">Selected work</p><h2 className="mt-3 font-display text-4xl font-extrabold leading-tight tracking-[-.05em] text-[#123c35] sm:text-5xl">Good work speaks clearly.</h2><p className="mt-4 max-w-sm text-sm leading-7 text-muted">A selection of approved projects, published when they are ready to be shared.</p><Link to="/portfolio" className="cs-link-arrow mt-7 inline-flex items-center gap-2 text-sm font-bold text-brand-700">Browse the portfolio <ArrowRight size={16} /></Link></div>
          <QueryPanel query={portfolio} empty={<EmptyState title="No portfolio projects yet" description="There is no published work to display right now." />}>
            {(data) => <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-panel">
              {data.slice(0, 4).map((item, index) => <Link key={item.id} to={`/portfolio/${item.slug}`} className="group flex items-center justify-between gap-4 border-b border-line px-5 py-5 last:border-b-0 transition-colors hover:bg-brand-50/40 sm:px-7">
                <span className="flex min-w-0 items-center gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f1f6f3] text-xs font-extrabold text-brand-700">0{index + 1}</span><span className="min-w-0"><span className="block truncate font-display text-lg font-bold tracking-tight text-[#183b30] group-hover:text-brand-700">{item.title}</span><span className="mt-1 block text-xs capitalize text-muted">{item.service_type.replaceAll("_", " ")}</span></span></span>
                <ArrowUpRight size={18} className="shrink-0 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-700" />
              </Link>)}
            </div>}
          </QueryPanel>
        </div>
      </section>

      <motion.section initial="hidden" whileInView="visible" viewport={{ once: true, amount: .15 }} variants={reveal} className="cs-container py-20 sm:py-24">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4"><div><p className="cs-eyebrow">From the team</p><h2 className="mt-3 font-display text-4xl font-extrabold tracking-[-.05em] text-[#123c35] sm:text-5xl">Latest updates.</h2></div><Link to="/announcements" className="cs-link-arrow inline-flex items-center gap-2 text-sm font-bold text-brand-700">All announcements <ArrowRight size={16} /></Link></div>
        <QueryPanel query={announcements} empty={<EmptyState title="No announcements yet" description="Published announcements will appear here." />}>
          {(data) => <div className="grid gap-5 md:grid-cols-3">{data.slice(0, 3).map((item) => <article key={item.id} className="rounded-2xl border border-line bg-white p-6 shadow-[0_2px_8px_rgba(18,60,53,.025)]"><p className="cs-eyebrow">Announcement</p><h3 className="mt-4 font-display text-xl font-bold leading-snug tracking-tight text-[#183b30]">{item.title}</h3><p className="mt-3 text-sm leading-7 text-muted">{item.body}</p></article>)}</div>}
        </QueryPanel>
      </motion.section>

      <section className="relative isolate overflow-hidden bg-[#102f29] text-white">
        <img src="https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1800&q=80" alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-20" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#102f29] via-[#102f29]/95 to-[#102f29]/75" />
        <div className="cs-container relative flex flex-col items-start justify-between gap-8 py-16 sm:flex-row sm:items-center sm:py-20">
          <div className="max-w-2xl"><p className="text-[11px] font-bold uppercase tracking-[.2em] text-emerald-200">Start with a conversation</p><h2 className="mt-4 font-display text-4xl font-extrabold leading-tight tracking-[-.05em] sm:text-5xl">Have a project in mind?</h2><p className="mt-4 max-w-xl text-sm leading-7 text-emerald-50/75">Share the brief. We’ll help shape the scope, agree the next steps and keep the work moving.</p></div>
          <div className="flex flex-wrap gap-3"><Link to="/services" className="cs-btn min-h-12 bg-white px-6 text-[#123c35] shadow-lg hover:-translate-y-0.5 hover:bg-emerald-50">Explore services <ArrowUpRight size={16} /></Link><Link to="/contact" className="cs-btn min-h-12 border border-white/25 bg-white/5 px-6 text-white hover:bg-white/10">Contact us</Link></div>
        </div>
      </section>
    </div>
  );
}