import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Check, Clock3, Compass, Layers3, Mail, MapPin,
  Phone, ShieldCheck, Sparkles, Users2,
} from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { PublicSettings } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { usePageMeta } from "../lib/pageMeta";
import ShiningButton from "../components/animata/button/shining-button";
import LineByLineSlide from "../components/animata/text/line-by-line-slide";

const principles = [
  { icon: Compass, title: "Purpose before production", body: "We start by understanding the outcome you need, then shape the work around your brief." },
  { icon: Layers3, title: "Connected services", body: "Creative, communication and campaign support can be coordinated through one request workflow." },
  { icon: ShieldCheck, title: "Approval stays with you", body: "Scope and quotations are reviewed before work begins. Sensitive campaign actions require separate authorised approval." },
  { icon: Users2, title: "People behind the work", body: "Requests are reviewed and handled by the team, with progress and deliverables organised in your portal." },
];

const workflow = [
  { n: "01", t: "Your brief", d: "Requirements, files and goals" },
  { n: "02", t: "Team review", d: "Scope, quotation and planning" },
  { n: "03", t: "Production", d: "Work tracked through the portal" },
  { n: "04", t: "Your deliverables", d: "Review and access approved work" },
];

const portalPoints = [
  "Request services with a structured brief",
  "Share project files in one place",
  "Review quotations before work begins",
  "Follow progress and receive approved deliverables",
];

const reveal = {
  hidden: { y: 18 },
  visible: { y: 0, transition: { duration: 0.4, ease: "easeOut" as const } },
};

export default function About() {
  usePageMeta("About", "Thoughtful planning, dependable creative work and a clear process from first request to final approved file.");
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");

  return (
      <div className="overflow-hidden bg-white text-ink">
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-[#0d2924] text-white">
        <div aria-hidden="true" className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_78%_28%,rgba(52,211,153,.16),transparent_38%),radial-gradient(ellipse_at_18%_82%,rgba(139,92,246,.18),transparent_42%)]" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0d2924]/95 via-[#0d2924]/82 to-[#0d2924]/70" />
        <div aria-hidden className="absolute inset-0 -z-10 opacity-[.12]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.16) 1px, transparent 1px)", backgroundSize: "58px 58px" }} />
        <div aria-hidden className="absolute -right-40 -top-48 -z-10 h-[560px] w-[560px] rounded-full border border-emerald-100/10" />
        <div aria-hidden className="absolute -bottom-64 left-1/3 -z-10 h-[460px] w-[460px] rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="cs-container grid items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:py-24">
          <motion.div initial="hidden" animate="visible" variants={reveal} className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.2em] text-emerald-300"><Sparkles size={14} /> About us</p>
            <h1 className="mt-5 font-display text-5xl font-extrabold leading-[.98] tracking-[-.065em] sm:text-7xl">
              <LineByLineSlide text="Good campaigns need more than good ideas." accentText="good ideas." />
            </h1>
            <p className="mt-6 max-w-xl text-sm leading-7 text-white/65 sm:text-base sm:leading-8">
              They need thoughtful planning, dependable creative work and a process that keeps every moving part clear.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <ShiningButton to="/services" text="Explore what we do" className="h-[52px]" />
              <Link to="/contact" className="cs-btn min-h-[52px] border border-white/20 bg-white/[.06] px-6 text-sm text-white backdrop-blur transition hover:bg-white/10">Talk to our team <ArrowRight size={16} /></Link>
            </div>
          </motion.div>

          <motion.div initial={{ y: 18 }} animate={{ y: 0 }} transition={{ duration: .5, delay: .08 }} className="relative mx-auto w-full max-w-lg lg:ml-auto">
            <div className="cs-float rounded-[28px] border border-white/15 bg-white/[.07] p-3 shadow-[0_35px_100px_rgba(0,0,0,.35)] backdrop-blur-sm">
              <div className="rounded-[20px] bg-[#123c35] p-6 sm:p-8">
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-emerald-100">One connected workflow</span>
                  <BadgeCheck className="shrink-0 text-emerald-300" size={22} />
                </div>
                <ol className="mt-8 space-y-3">
                  {workflow.map((item, index) => (
                    <li key={item.n} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[.06] p-4">
                      <span className="w-7 shrink-0 font-display text-lg font-extrabold text-emerald-300">{item.n}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{item.t}</p>
                        <p className="mt-0.5 text-xs text-emerald-50/65">{item.d}</p>
                      </div>
                      <span className={`h-2 w-2 shrink-0 rounded-full ${index === workflow.length - 1 ? "bg-emerald-300" : "bg-white/35"}`} />
                    </li>
                  ))}
                </ol>
                <p className="mt-6 text-xs leading-6 text-emerald-50/60">A clear path from the first request to the final approved file.</p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Principles */}
      <motion.section initial="hidden" whileInView="visible" viewport={{ once: true, amount: .12 }} variants={reveal} className="cs-container py-20 sm:py-28">
        <div className="max-w-2xl">
          <p className="cs-eyebrow">What guides us</p>
          <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">A better way to organise the work behind the message.</h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-muted">The platform brings service requests, communication and project delivery into one place, without losing the human review that good work needs.</p>
        </div>
        <div data-stagger className="mt-12 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {principles.map(({ icon: Icon, title, body }) => (
            <article key={title} className="flex h-full flex-col rounded-[20px] border border-line bg-white p-6 shadow-[0_3px_14px_rgba(18,60,53,.045)] transition duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-panel-hover">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-700"><Icon size={22} strokeWidth={1.8} /></span>
              <h3 className="mt-6 font-display text-lg font-bold leading-snug tracking-tight text-[#183b30]">{title}</h3>
              <p className="mt-3 flex-1 text-sm leading-7 text-muted">{body}</p>
            </article>
          ))}
        </div>
      </motion.section>

      {/* Portal split */}
      <section className="bg-[#f3f7f4] py-20 sm:py-28">
        <div className="cs-container grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <div className="relative">
            <div className="overflow-hidden rounded-[28px] shadow-[0_25px_70px_rgba(18,60,53,.15)]">
              <img src="/images/billedin-about-hero.svg" alt="Illustration of a collaborative team working together around a laptop" loading="lazy" className="aspect-[4/3] h-full w-full object-cover" />
            </div>
            <div className="absolute -bottom-5 right-4 max-w-[230px] rounded-2xl border border-line bg-white p-4 shadow-[0_18px_50px_rgba(18,60,53,.15)] sm:right-8">
              <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Check size={16} /></span><span className="text-xs font-bold text-[#173b30]">Human review included</span></div>
              <p className="mt-2 text-[11px] leading-5 text-muted">Every request is reviewed by the team before work begins.</p>
            </div>
          </div>
          <div className="max-w-xl">
            <p className="cs-eyebrow">Your client portal</p>
            <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">Everything in one place.</h2>
            <p className="mt-4 text-sm leading-7 text-muted">We provide a structured way to work together. Each request is reviewed by the team and managed through the appropriate workflow.</p>
            <ul className="mt-7 space-y-3">
              {portalPoints.map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm font-semibold leading-6 text-[#315348]">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800"><Check size={14} /></span>{point}
                </li>
              ))}
            </ul>
            <ShiningButton to="/login" text="Access your client portal" className="mt-8 h-12 px-5 text-sm" />
          </div>
        </div>
      </section>

      {/* Who we are */}
      <section className="cs-container py-20 sm:py-28">
        <QueryPanel query={settings}>
          {(data) => (
            <div className="grid overflow-hidden rounded-[28px] border border-line bg-white shadow-panel lg:grid-cols-[1.1fr_.9fr]">
              <div className="p-7 sm:p-10 lg:p-12">
                <p className="cs-eyebrow">Who we are</p>
                <h2 className="mt-4 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35]">{data.business_name}</h2>
                <p className="mt-3 text-sm font-bold text-brand-700">{data.tagline}</p>
                <p className="mt-5 max-w-lg text-sm leading-8 text-muted">Share your goals, files and timeline, review a clear quotation and follow the work through to approved deliverables, with the team beside you at every step.</p>
                <Link to="/contact" className="cs-btn-primary mt-8 min-h-12 px-5 text-sm">Get in touch <ArrowRight size={16} /></Link>
              </div>
              <aside className="bg-[#0d2924] p-7 text-white sm:p-10 lg:p-12">
                <h3 className="font-display text-xl font-bold">Business details</h3>
                <dl className="mt-7 space-y-6">
                  {[
                    { icon: Mail, label: "Email", value: data.business_email, href: data.business_email ? `mailto:${data.business_email}` : "" },
                    { icon: Phone, label: "Phone", value: data.business_phone, href: data.business_phone ? `tel:${data.business_phone}` : "" },
                    { icon: MapPin, label: "Address", value: data.business_address, href: "" },
                    { icon: Clock3, label: "Timezone", value: data.timezone, href: "" },
                  ].map(({ icon: Icon, label, value, href }) => (
                    <div key={label} className="flex items-start gap-4">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-300"><Icon size={18} /></span>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-100/60">{label}</dt>
                        <dd className="mt-1 break-words text-sm font-semibold leading-6">
                          {value ? (href ? <a href={href} className="hover:text-emerald-300">{value}</a> : value) : <span className="font-medium text-emerald-50/60">Not published</span>}
                        </dd>
                      </div>
                    </div>
                  ))}
                </dl>
              </aside>
            </div>
          )}
        </QueryPanel>
      </section>
    </div>
  );
}
