import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Check, ClipboardList, FileCheck2, MessageCircle,
  ShieldCheck, Sparkles,
} from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { PublicSettings } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { usePageMeta } from "../lib/pageMeta";
import { CtaBand } from "../components/PublicSections";
import ShiningButton from "../components/animata/button/shining-button";
import LineByLineSlide from "../components/animata/text/line-by-line-slide";

const steps = [
  { icon: ClipboardList, number: "01", title: "Tell us what you need", body: "Share the service, campaign goals, audience, scope and preferred timeline through your client portal." },
  { icon: FileCheck2, number: "02", title: "Get a clear quotation", body: "Our team reviews the brief and prepares an itemised quotation in your selected business currency." },
  { icon: ShieldCheck, number: "03", title: "Approve before work starts", body: "Review the scope and amount, ask for changes if needed, and approve the quotation when you are ready." },
];

const factors = [
  "The service and level of creative or technical work",
  "Project scope, volume and number of deliverables",
  "Required turnaround time and production complexity",
  "Third-party media, advertising or campaign costs, where applicable",
];

const quotationIncludes = ["A defined project scope", "An itemised amount", "Quotation validity details", "A clear approval step"];

const faqs = [
  { q: "Do you publish fixed prices?", a: "No. Every brief is different, so we price around the work you actually need and put the scope and amount in writing before production begins." },
  { q: "When does work start?", a: "Only after you approve the quotation. There is no surprise checkout and no automatic project start." },
  { q: "Can I ask for changes to a quotation?", a: "Yes. Review the scope and amount, ask for changes if needed, and approve when you are comfortable." },
  { q: "Are advertising or media costs included?", a: "Where third-party media, advertising or campaign costs apply, they are considered when the quotation is prepared." },
];

const reveal = {
  hidden: { y: 18 },
  visible: { y: 0, transition: { duration: 0.4, ease: "easeOut" as const } },
};

export default function Pricing() {
  usePageMeta("Pricing", "A clear, itemised quotation built around your brief, approved by you before any work begins.");
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");

  return (
      <div className="overflow-hidden bg-white text-ink">
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-[#0d2924] text-white">
        <img src="/images/billedin-pricing-hero.svg" alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-45" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0d2924]/95 via-[#0d2924]/78 to-[#0d2924]/38" />
        <div aria-hidden className="absolute inset-0 -z-10 opacity-[.12]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.16) 1px, transparent 1px)", backgroundSize: "58px 58px" }} />
        <div aria-hidden className="absolute -right-40 -top-48 -z-10 h-[560px] w-[560px] rounded-full border border-emerald-100/10" />
        <div aria-hidden className="absolute -bottom-64 left-1/3 -z-10 h-[460px] w-[460px] rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="cs-container grid items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:py-24">
          <motion.div initial="hidden" animate="visible" variants={reveal} className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.2em] text-emerald-300"><Sparkles size={14} /> Straightforward pricing</p>
            <h1 className="mt-5 font-display text-5xl font-extrabold leading-[.98] tracking-[-.065em] sm:text-7xl">
              <LineByLineSlide text="A clear quote. A confident start." accentText="A confident start." />
            </h1>
            <p className="mt-6 max-w-xl text-sm leading-7 text-white/65 sm:text-base sm:leading-8">
              Every brief is different. We price around the work you actually need, then put the scope and cost in writing before production begins.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/login" className="cs-btn min-h-[52px] bg-emerald-300 px-6 text-sm font-bold text-[#092a23] shadow-[0_12px_35px_rgba(16,185,129,.18)] transition hover:-translate-y-0.5 hover:bg-emerald-200">Request a quotation <ArrowUpRight size={17} /></Link>
              <ShiningButton to="/services" />
            </div>
            <div className="mt-8 flex flex-wrap gap-x-7 gap-y-3 text-xs font-medium text-emerald-50/65">
              <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-emerald-300" /> No surprise checkout</span>
              <span className="inline-flex items-center gap-2"><BadgeCheck size={15} className="text-emerald-300" /> No automatic project start</span>
            </div>
          </motion.div>

          {/* Quotation preview */}
          <motion.div initial={{ y: 18 }} animate={{ y: 0 }} transition={{ duration: .5, delay: .08 }} className="relative mx-auto w-full max-w-md lg:ml-auto">
            <div className="cs-float rounded-[28px] border border-white/15 bg-white/[.07] p-3 shadow-[0_35px_100px_rgba(0,0,0,.35)] backdrop-blur-sm">
              <div className="rounded-[20px] bg-white p-6 text-[#173b30] sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[.18em] text-brand-700">Your quotation</p>
                    <p className="mt-1 font-display text-xl font-extrabold tracking-tight">Know what you approve</p>
                  </div>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><FileCheck2 size={21} /></span>
                </div>
                <ul className="mt-6 divide-y divide-line border-y border-line">
                  {quotationIncludes.map((item) => (
                    <li key={item} className="flex items-center gap-3 py-3.5 text-sm font-semibold text-[#315348]">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700"><Check size={14} /></span>{item}
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-[#f4f8f5] px-4 py-3 text-xs font-bold">
                  <span className="text-muted">Status</span>
                  <span className="inline-flex items-center gap-2 text-brand-700"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Awaiting your approval</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Steps */}
      <motion.section initial="hidden" whileInView="visible" viewport={{ once: true, amount: .12 }} variants={reveal} className="cs-container py-20 sm:py-28">
        <div className="mx-auto max-w-2xl text-center">
          <p className="cs-eyebrow">How it works</p>
          <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">Three steps from brief to approval</h2>
          <p className="mt-4 text-sm leading-7 text-muted">You stay in control of the scope, the price and when work begins.</p>
        </div>
        <div data-stagger className="mt-12 grid gap-5 md:grid-cols-3">
          {steps.map(({ icon: Icon, number, title, body }) => (
            <article key={number} className="flex h-full flex-col rounded-[20px] border border-line bg-white p-6 shadow-[0_3px_14px_rgba(18,60,53,.045)] transition duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-panel-hover sm:p-8">
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-700"><Icon size={22} strokeWidth={1.8} /></span>
                <span aria-hidden="true" className="font-display text-4xl font-black tracking-[-.06em] text-emerald-800">{number}</span>
              </div>
              <h3 className="mt-7 font-display text-xl font-bold tracking-tight text-[#183b30]">{title}</h3>
              <p className="mt-3 flex-1 text-sm leading-7 text-muted">{body}</p>
            </article>
          ))}
        </div>
      </motion.section>

      {/* What shapes the quote */}
      <section className="bg-[#f3f7f4] py-20 sm:py-28">
        <div data-stagger className="cs-container grid items-stretch gap-6 lg:grid-cols-[1.05fr_.95fr]">
          <div className="rounded-[28px] bg-[#0d2924] p-7 text-white sm:p-10">
            <p className="text-[11px] font-bold uppercase tracking-[.18em] text-emerald-300">What shapes your quote</p>
            <h2 className="mt-4 font-display text-3xl font-extrabold leading-[1.08] tracking-[-.05em] sm:text-4xl">Built around your brief, not a generic package.</h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-emerald-50/70">We consider the real requirements of each project so the quotation reflects the work involved.</p>
            <ul className="mt-8 grid gap-4">
              {factors.map((factor) => (
                <li key={factor} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[.05] p-4 text-sm leading-6 text-emerald-50">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-300/15 text-emerald-300"><Check size={14} /></span>{factor}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col rounded-[28px] border border-line bg-white p-7 shadow-panel sm:p-10">
            <p className="cs-eyebrow">Currency and invoicing</p>
            <h2 className="mt-4 font-display text-3xl font-extrabold leading-[1.08] tracking-[-.05em] text-[#123c35] sm:text-4xl">Know what you are approving.</h2>
            <p className="mt-4 text-sm leading-7 text-muted">Your quotation is shared for review through the client portal. It sets out the agreed work and amount so you can make an informed decision.</p>
            <div className="mt-7 flex-1">
              <QueryPanel query={settings} loadingMessage="Loading quotation settings…">
                {(data) => (
                  <div className="rounded-2xl bg-[#f4f8f5] p-5">
                    <p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">Quotation currency</p>
                    <p className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#183b30]">{data.currency}</p>
                    <p className="mt-3 text-xs leading-6 text-muted">The accepted quotation and corresponding invoice record the amount due for your project.</p>
                  </div>
                )}
              </QueryPanel>
            </div>
            <Link to="/login" className="cs-btn-primary mt-7 min-h-12 w-full">Start a service request <ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="cs-container py-20 sm:py-28">
        <div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr] lg:gap-20">
          <div className="max-w-lg">
            <p className="cs-eyebrow">Good to know</p>
            <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">Pricing questions, answered.</h2>
            <p className="mt-4 text-sm leading-7 text-muted">Still unsure? Send the team a note. A useful brief is a better starting point than guessing at a price.</p>
            <Link to="/contact" className="cs-link-arrow mt-6 inline-flex items-center gap-2 text-sm font-bold text-brand-700">Talk to our team <MessageCircle size={16} /></Link>
          </div>
          <div data-stagger className="space-y-3">
            {faqs.map((item) => (
              <details key={item.q} className="group rounded-2xl border border-line bg-white p-5 shadow-[0_3px_14px_rgba(18,60,53,.04)] open:border-brand-200 sm:p-6">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-base font-bold text-[#183b30] [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-lg font-bold leading-none text-brand-700 transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-7 text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <CtaBand
        title="Need to discuss a project first?"
        description="Tell us what you are working towards and we will help shape the brief before any quotation."
        primary={{ to: "/contact", label: "Talk to our team" }}
        secondary={{ to: "/services", label: "Explore services" }}
      />
    </div>
  );
}
