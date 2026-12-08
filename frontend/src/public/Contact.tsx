import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowUpRight, CheckCircle2, Clock3, Loader2, Mail, MapPin, MessageSquareText, Phone, SearchCheck, Send, Sparkles } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { useToast } from "../components/Toast";
import { Field } from "../components/ui";
import type { PublicSettings } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { usePageMeta } from "../lib/pageMeta";
import LineByLineSlide from "../components/animata/text/line-by-line-slide";

const contactSchema = z.object({
  name: z.string().min(2, "Enter your name").max(160),
  email: z.string().email("Enter a valid email address"),
  subject: z.string().min(3, "Add a subject").max(200),
  message: z.string().min(5, "Add a short message").max(5000),
});
type ContactValues = z.infer<typeof contactSchema>;

const nextSteps = [
  { icon: Send, title: "You send a message", body: "Share a few details about your project or question." },
  { icon: SearchCheck, title: "The team reviews it", body: "Your message is recorded and made available to authorised administrators." },
  { icon: MessageSquareText, title: "We follow up", body: "You hear back about the best next step for your brief." },
];

const reveal = {
  hidden: { y: 18 },
  visible: { y: 0, transition: { duration: 0.4, ease: "easeOut" as const } },
};

export default function Contact() {
  usePageMeta("Contact", "Tell us what you are building. Share a few details and your message will reach the team for review.");
  const toast = useToast();
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");
  const form = useForm<z.input<typeof contactSchema>, unknown, z.output<typeof contactSchema>>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", email: "", subject: "", message: "" },
  });
  const mutation = useApiMutation<{ id: number; message: string }, ContactValues>(
    (values) => api.post("/public/contact", values),
    {
      onSuccess: (result) => {
        toast.push(result.message || "Your message has been recorded.");
        form.reset();
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
      <div className="overflow-hidden bg-white text-ink">
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-[#0d2924] pb-28 pt-16 text-white sm:pb-32 sm:pt-20 lg:pb-36 lg:pt-24">
        <img src="/images/billedin-contact-hero.svg" alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-45" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0d2924]/95 via-[#0d2924]/78 to-[#0d2924]/38" />
        <div aria-hidden className="absolute inset-0 -z-10 opacity-[.12]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.16) 1px, transparent 1px)", backgroundSize: "58px 58px" }} />
        <div aria-hidden className="absolute -right-40 -top-48 -z-10 h-[560px] w-[560px] rounded-full border border-emerald-100/10" />
        <div aria-hidden className="absolute -bottom-64 left-1/3 -z-10 h-[460px] w-[460px] rounded-full bg-emerald-400/10 blur-3xl" />
        <motion.div initial="hidden" animate="visible" variants={reveal} className="cs-container">
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.2em] text-emerald-300"><Sparkles size={14} /> Contact our team</p>
          <h1 className="mt-5 max-w-3xl font-display text-5xl font-extrabold leading-[.98] tracking-[-.065em] sm:text-7xl">
            <LineByLineSlide text="Let’s talk about what you’re building." accentText="what you’re building." />
          </h1>
          <p className="mt-6 max-w-xl text-sm leading-7 text-white/65 sm:text-base sm:leading-8">
            Tell us what you have in mind. Share a few details and your message will reach the team for review.
          </p>
        </motion.div>
      </section>

      {/* Form + details, overlapping the hero */}
      <section className="cs-container relative z-10 -mt-20 sm:-mt-24">
        <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_.75fr]">
          <div className="rounded-[28px] border border-line bg-white p-6 shadow-[0_25px_70px_rgba(18,60,53,.14)] sm:p-9 lg:p-10">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="cs-eyebrow">Send an enquiry</p>
                <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-.05em] text-[#123c35] sm:text-4xl">How can we help?</h2>
                <p className="mt-2 text-sm leading-6 text-muted">All fields are required. We’ll route your message to the team.</p>
              </div>
              <span className="rounded-full bg-brand-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">Contact form</span>
            </div>
            {mutation.isSuccess ? (
              <div className="mt-8 flex flex-col items-center rounded-2xl bg-[#f3f7f4] px-6 py-12 text-center" role="status">
                <span className="cs-pop flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><CheckCircle2 size={34} /></span>
                <h3 className="mt-6 font-display text-2xl font-extrabold tracking-[-.04em] text-[#123c35]">Message sent</h3>
                <p className="mt-2 max-w-sm text-sm leading-7 text-muted">{mutation.data?.message || "Your message has been recorded. The team will review it and follow up."}</p>
                <button type="button" className="cs-btn-secondary mt-6" onClick={() => mutation.reset()}>Send another message</button>
              </div>
            ) : (
              <form className="mt-8 space-y-5" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Your name" error={form.formState.errors.name?.message}><input className="cs-input" placeholder="Enter your name" {...form.register("name")} autoComplete="name" /></Field>
                  <Field label="Email address" error={form.formState.errors.email?.message}><input className="cs-input" type="email" placeholder="you@example.com" {...form.register("email")} autoComplete="email" /></Field>
                </div>
                <Field label="Subject" error={form.formState.errors.subject?.message}><input className="cs-input" placeholder="What would you like to discuss?" {...form.register("subject")} /></Field>
                <Field label="Your message" error={form.formState.errors.message?.message}><textarea className="cs-input min-h-44 resize-y" placeholder="Share a little context about your project or question…" {...form.register("message")} /></Field>
                <div className="flex flex-col gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="max-w-sm text-xs leading-5 text-muted">Your message is recorded in the platform and made available to authorised administrators.</p>
                  <button className="cs-btn-primary min-h-12 min-w-40" type="submit" disabled={mutation.isPending}>{mutation.isPending ? <><Loader2 size={16} className="animate-spin" /> Sending…</> : <>Send message <ArrowUpRight size={16} /></>}</button>
                </div>
              </form>
            )}
          </div>

          <aside className="space-y-6">
            <div className="rounded-[28px] bg-[#0d2924] p-7 text-white shadow-[0_18px_48px_rgba(13,41,36,.22)] sm:p-8">
              <p className="text-[11px] font-bold uppercase tracking-[.18em] text-emerald-300">Get in touch</p>
              <h2 className="mt-3 font-display text-2xl font-extrabold tracking-[-.04em]">A real conversation is a good place to start.</h2>
              <p className="mt-3 text-sm leading-7 text-emerald-50/70">Use the form for project enquiries, service questions or anything you need clarified before requesting a quotation.</p>
              <div className="[&_.text-muted]:!text-emerald-50/80">
              <QueryPanel query={settings} loadingMessage="Loading contact details…">
                {(data) => (
                  <dl className="mt-7 space-y-5 border-t border-white/15 pt-6">
                    {[
                      { icon: Mail, label: "Email", value: data.business_email, href: data.business_email ? `mailto:${data.business_email}` : "" },
                      { icon: Phone, label: "Phone", value: data.business_phone, href: data.business_phone ? `tel:${data.business_phone}` : "" },
                      { icon: MapPin, label: "Address", value: data.business_address, href: "" },
                      { icon: Clock3, label: "Business timezone", value: data.timezone, href: "" },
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
                )}
              </QueryPanel>
              </div>
            </div>

            <div className="rounded-[24px] border border-line bg-[#f3f7f4] p-6">
              <p className="font-display text-base font-bold text-[#183b30]">Prefer to request a service?</p>
              <p className="mt-1.5 text-xs leading-5 text-muted">Sign in to submit a structured brief and manage the project in your portal.</p>
              <Link to="/login" className="cs-link-arrow mt-4 inline-flex items-center gap-2 text-sm font-bold text-brand-700">Open client portal <ArrowUpRight size={15} /></Link>
            </div>
          </aside>
        </div>
      </section>

      {/* What happens next */}
      <section className="cs-container py-20 sm:py-28">
        <div className="max-w-2xl">
          <p className="cs-eyebrow">What happens next</p>
          <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">From message to next step.</h2>
        </div>
        <div data-stagger className="mt-10 grid items-stretch gap-5 md:grid-cols-3">
          {nextSteps.map(({ icon: Icon, title, body }, index) => (
            <article key={title} className="flex h-full flex-col rounded-[20px] border border-line bg-white p-6 shadow-[0_3px_14px_rgba(18,60,53,.045)] sm:p-7">
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-700"><Icon size={21} strokeWidth={1.8} /></span>
                <span aria-hidden="true" className="font-display text-3xl font-black tracking-[-.06em] text-emerald-800">0{index + 1}</span>
              </div>
              <h3 className="mt-6 font-display text-lg font-bold tracking-tight text-[#183b30]">{title}</h3>
              <p className="mt-2 flex-1 text-sm leading-7 text-muted">{body}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
