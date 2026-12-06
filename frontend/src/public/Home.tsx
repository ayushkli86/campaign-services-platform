import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Camera, Check, Image as ImageIcon,
  Layers, MessageSquare, Palette, Share2, ShieldCheck, Sparkles, Video,
} from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { Announcement, PortfolioItem, PublicSettings, ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState } from "../components/ui";
import { usePageMeta } from "../lib/pageMeta";

const serviceVisuals: Record<string, {
  icon: typeof MessageSquare;
  image: string;
  imageAlt: string;
  label: string;
  tools: { name: string; logo: string; alt: string }[];
}> = {
  bulk_sms: {
    icon: MessageSquare,
    image: "/images/photo-1516321318423-f06f85e504b3.jpg",
    imageAlt: "Smartphone displaying a messaging interface",
    label: "Messaging",
    tools: [],
  },
  video_editing: {
    icon: Video,
    image: "/images/photo-1574717024653-61fd2cf4d44d.jpg",
    imageAlt: "Professional video editing timeline on a workstation",
    label: "Video",
    tools: [
      { name: "Premiere Pro", logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/premierepro/premierepro-original.svg", alt: "Adobe Premiere Pro logo" },
      { name: "After Effects", logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/aftereffects/aftereffects-original.svg", alt: "Adobe After Effects logo" },
    ],
  },
  social_media: {
    icon: Share2,
    image: "/images/photo-1611162616475-46b635cb6868.jpg",
    imageAlt: "Social media applications represented on a smartphone",
    label: "Social media",
    tools: [
      { name: "Instagram", logo: "https://cdn.simpleicons.org/instagram/E4405F", alt: "Instagram logo" },
      { name: "Facebook", logo: "https://cdn.simpleicons.org/facebook/0866FF", alt: "Facebook logo" },
      { name: "TikTok", logo: "https://cdn.simpleicons.org/tiktok/111111", alt: "TikTok logo" },
    ],
  },
  photo_editing: {
    icon: ImageIcon,
    image: "/images/photo-1516035069371-29a1b244cc32.jpg",
    imageAlt: "Digital camera and photography equipment",
    label: "Photography",
    tools: [
      { name: "Photoshop", logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/photoshop/photoshop-plain.svg", alt: "Adobe Photoshop logo" },
    ],
  },
  graphic_design: {
    icon: Palette,
    image: "/images/photo-1561070791-2526d30994b5.jpg",
    imageAlt: "Graphic designer arranging a visual brand layout",
    label: "Design",
    tools: [
      { name: "Illustrator", logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/illustrator/illustrator-plain.svg", alt: "Adobe Illustrator logo" },
      { name: "Canva", logo: "https://cdn.jsdelivr.net/npm/simple-icons@v14/icons/canva.svg", alt: "Canva logo" },
    ],
  },
  custom: {
    icon: Layers,
    image: "/images/photo-1497366754035-f200968a6e72.jpg",
    imageAlt: "Planning notes for a custom creative project",
    label: "Custom work",
    tools: [],
  },
  advertising: {
    icon: Share2,
    image: "/images/photo-1460925895917-afdab827c52f.jpg",
    imageAlt: "Digital advertising campaign displayed on a screen",
    label: "Advertising",
    tools: [
      { name: "Meta", logo: "https://cdn.simpleicons.org/meta/0866FF", alt: "Meta logo" },
      { name: "Google Ads", logo: "https://cdn.simpleicons.org/googleads/4285F4", alt: "Google Ads logo" },
    ],
  },
};

const fallbackServiceVisual = {
  icon: Layers,
  image: "/images/photo-1497366754035-f200968a6e72.jpg",
  imageAlt: "Planning notes for a creative project",
  label: "Creative services",
  tools: [],
};

const process = [
  { number: "01", title: "Tell us the goal", body: "Share your brief, audience, files and timeline." },
  { number: "02", title: "Get a clear plan", body: "We review the scope and send a proposal for approval." },
  { number: "03", title: "Track the work", body: "Keep messages, files and progress together in your portal." },
  { number: "04", title: "Approve delivery", body: "Review the finished work and access your deliverables." },
];

const reveal = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.55, ease: "easeOut" as const } },
};

export default function Home() {
  usePageMeta("Campaign Services", "One team for campaigns, content and creative production, from first brief to final delivery.");
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const portfolio = useApiQuery<PortfolioItem[]>(["public", "portfolio"], "/public/portfolio");
  const announcements = useApiQuery<Announcement[]>(["public", "announcements"], "/public/announcements");
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");

  return (
    <div className="overflow-hidden bg-white text-ink">
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-[#0d2924] text-white">
        <div aria-hidden className="absolute inset-0 -z-10 opacity-[.12]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.18) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.18) 1px, transparent 1px)", backgroundSize: "58px 58px" }} />
        <div aria-hidden className="absolute -right-40 -top-48 -z-10 h-[620px] w-[620px] rounded-full border border-emerald-100/10" />
        <div aria-hidden className="absolute -right-16 -top-24 -z-10 h-[440px] w-[440px] rounded-full border border-emerald-100/10" />
        <div className="cs-container grid min-h-[680px] items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1fr_1.02fr] lg:gap-16 lg:py-24">
          <motion.div initial="hidden" animate="visible" variants={reveal} className="relative z-10 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-100/20 bg-white/[.06] px-4 py-2 text-[10px] font-bold uppercase tracking-[.2em] text-emerald-200 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_#6ee7b7]" /> Creative work. Clear process.
            </div>
            <h1 className="mt-8 max-w-[12ch] font-display text-[clamp(3.4rem,7vw,6.8rem)] font-extrabold leading-[.92] tracking-[-.075em]">
              {settings.data?.tagline || "Make your next move matter."}
            </h1>
            <p className="mt-7 max-w-xl text-base leading-8 text-emerald-50/70 sm:text-lg">
              One team for campaigns, content and creative production. Get the right people, a clear plan and a dependable path from first brief to final delivery.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/services" className="cs-btn min-h-[52px] bg-emerald-300 px-6 text-sm font-bold text-[#092a23] shadow-[0_12px_35px_rgba(16,185,129,.18)] transition hover:-translate-y-0.5 hover:bg-emerald-200">Explore our services <ArrowUpRight size={17} /></Link>
              <Link to="/contact" className="cs-btn min-h-[52px] border border-white/20 bg-white/[.06] px-6 text-sm text-white backdrop-blur transition hover:bg-white/10">Talk to our team <ArrowRight size={16} /></Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-xs font-medium text-emerald-50/65">
              <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-emerald-300" /> Reviewed before work begins</span>
              <span className="inline-flex items-center gap-2"><BadgeCheck size={15} className="text-emerald-300" /> Clear approval checkpoints</span>
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 28, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: .75, delay: .12 }} className="relative mx-auto w-full max-w-[610px] lg:ml-auto">
            <div className="relative overflow-hidden rounded-[30px] border border-white/15 bg-white/[.07] p-2 shadow-[0_35px_100px_rgba(0,0,0,.35)] backdrop-blur-sm sm:p-3">
              <div className="relative h-[330px] overflow-hidden rounded-[23px] sm:h-[420px]">
                <img src="/images/photo-1552664730-d307ca884978.jpg" alt="Creative team collaborating on a campaign strategy" className="h-full w-full object-cover" fetchPriority="high" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#071f1a]/90 via-[#071f1a]/10 to-[#071f1a]/5" />
                <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/25 bg-[#0d2924]/55 px-3 py-2 text-[10px] font-bold uppercase tracking-[.15em] text-white backdrop-blur-md sm:left-7 sm:top-7"><Sparkles size={13} className="text-emerald-300" /> Your next campaign starts here</div>
                <div className="absolute bottom-6 left-6 right-6 sm:bottom-8 sm:left-8 sm:right-8">
                  <p className="text-[10px] font-bold uppercase tracking-[.22em] text-emerald-300">From idea to impact</p>
                  <p className="mt-2 max-w-sm font-display text-3xl font-extrabold leading-tight tracking-[-.045em] text-white sm:text-4xl">Good ideas deserve great execution.</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 p-2 pt-3 sm:gap-3 sm:p-3">
                {[
                  { icon: MessageSquare, label: "Campaigns" },
                  { icon: Video, label: "Production" },
                  { icon: Palette, label: "Creative" },
                ].map(({ icon: Icon, label }) => <div key={label} className="flex items-center justify-center gap-2 rounded-xl bg-white/[.07] px-2 py-3 text-[10px] font-semibold text-emerald-50/85 sm:text-xs"><Icon size={15} className="text-emerald-300" />{label}</div>)}
              </div>
            </div>
            <div className="cs-float absolute -bottom-5 -left-5 hidden max-w-[220px] rounded-2xl border border-emerald-900/10 bg-white p-4 text-[#173b30] shadow-[0_18px_50px_rgba(0,0,0,.2)] sm:block">
              <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Check size={16} /></span><span className="text-xs font-bold">A process you can follow</span></div>
              <p className="mt-2 text-[11px] leading-5 text-[#63756d]">Brief, proposal, progress and delivery. All in one place.</p>
            </div>
            <div className="cs-float-slow absolute -right-5 top-12 hidden h-20 w-20 items-center justify-center rounded-full border border-emerald-100/20 bg-emerald-300 text-[#0d2924] shadow-xl sm:flex"><div className="text-center"><p className="font-display text-2xl font-black leading-none">01</p><p className="mt-1 text-[8px] font-extrabold uppercase tracking-[.12em]">One team</p></div></div>
          </motion.div>
        </div>
      </section>

      {/* Trust / value strip */}
      <section className="border-b border-line bg-[#f7faf8]">
        <div data-stagger className="cs-container grid gap-0 py-7 sm:grid-cols-3">
          {[
            { title: "One connected team", body: "Campaign, content and creative" },
            { title: "Clear approvals", body: "You stay in control at every step" },
            { title: "Organised delivery", body: "Files and progress in one portal" },
          ].map((item, index) => <div key={item.title} className={`flex items-start gap-4 px-0 py-4 sm:px-7 ${index ? "sm:border-l sm:border-line" : "sm:pl-0"}`}><span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800"><Check size={17} /></span><div><h2 className="text-sm font-bold text-[#183b30]">{item.title}</h2><p className="mt-1 text-xs leading-5 text-muted">{item.body}</p></div></div>)}
        </div>
      </section>

      {/* Services */}
      <motion.section initial="hidden" whileInView="visible" viewport={{ once: true, amount: .12 }} variants={reveal} className="cs-container py-20 sm:py-28">
        <div className="mb-11 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="cs-eyebrow">Our services</p>
            <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">The right support for every brief</h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-muted">Explore our creative and communication services. Each service has its own request flow, so your requirements reach the right team.</p>
          </div>
          <Link to="/services" className="cs-link-arrow inline-flex shrink-0 items-center gap-2 pb-1 text-sm font-bold text-brand-700">View all services <ArrowRight size={16} /></Link>
        </div>
        <QueryPanel query={services} skeleton="cards" empty={<EmptyState title="No services are published" description="There are no services available at the moment." />}>
          {(data) => (
            <div data-stagger className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
              {data.map((service) => {
                const presentation = serviceVisuals[service.type] || fallbackServiceVisual;
                const ServiceIcon = presentation.icon;
                return (
                  <Link
                    key={service.type}
                    to={`/services/${service.type.replaceAll("_", "-")}`}
                    className="group flex h-full flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_3px_14px_rgba(18,60,53,.045)] transition-all duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-panel-hover focus-visible:outline-none"
                  >
                    <div className="relative aspect-[16/9] overflow-hidden bg-[#edf3ef]">
                      <img src={presentation.image} alt={presentation.imageAlt} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#102f29]/35 via-transparent to-transparent" />
                      <span className="absolute bottom-4 left-5 rounded-full border border-white/50 bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-brand-800 shadow-sm backdrop-blur">{presentation.label}</span>
                    </div>
                    <div className="flex flex-1 flex-col p-5 sm:p-6">
                      <div className="flex items-start gap-3.5">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-700 transition-colors group-hover:border-brand-200 group-hover:bg-brand-100">
                          <ServiceIcon size={22} strokeWidth={1.8} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 pt-0.5">
                          <h3 className="font-display text-lg font-bold leading-snug tracking-tight text-[#173b30] group-hover:text-brand-700">{service.name}</h3>
                          <p className="mt-1 text-[11px] font-semibold uppercase tracking-[.12em] text-muted">Service</p>
                        </div>
                      </div>
                      <p className="mt-4 flex-1 text-sm leading-[1.7] text-muted">{service.description}</p>
                      {presentation.tools.length > 0 && (
                        <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Platforms and tools">
                          {presentation.tools.map((tool) => (
                            <span key={tool.name} title={tool.name} className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-[#fbfcfb] px-2.5 text-[11px] font-semibold text-[#52645d]">
                              <img src={tool.logo} alt={tool.alt} loading="lazy" className="h-[18px] w-[18px] object-contain" />
                              {tool.name}
                            </span>
                          ))}
                        </div>
                      )}
                      <span className="mt-6 flex w-full items-center justify-between border-t border-line/80 pt-4 text-sm font-bold text-brand-700">
                        Explore service
                        <ArrowUpRight size={17} className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </QueryPanel>
      </motion.section>

      {/* Workflow */}
      <section className="relative overflow-hidden bg-[#f3f7f4] py-20 sm:py-28">
        <div aria-hidden className="absolute -right-24 top-0 h-[420px] w-[420px] rounded-full bg-emerald-100/60 blur-3xl" />
        <div className="cs-container relative grid gap-12 lg:grid-cols-[.8fr_1.2fr] lg:gap-20">
          <div className="max-w-lg"><p className="cs-eyebrow">A better way to get it done</p><h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">Less chasing. More progress.</h2><p className="mt-5 text-sm leading-7 text-muted">No scattered conversations or mystery handoffs. Your project follows a simple, visible process from the first request to the final files.</p><Link to="/login" className="cs-btn-primary mt-8 min-h-12 px-5 text-sm">Access your client portal <ArrowUpRight size={16} /></Link></div>
          <div className="grid gap-3 sm:grid-cols-2">{process.map((step, index) => <motion.article key={step.number} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * .07 }} className="rounded-[20px] border border-white bg-white p-6 shadow-[0_5px_24px_rgba(18,60,53,.045)] sm:p-7"><div className="flex items-center justify-between"><span className="font-display text-3xl font-black tracking-[-.06em] text-emerald-700/25">{step.number}</span><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800"><ArrowUpRight size={17} /></span></div><h3 className="mt-7 font-display text-xl font-bold tracking-tight text-[#183b30]">{step.title}</h3><p className="mt-2 text-sm leading-6 text-muted">{step.body}</p></motion.article>)}</div>
        </div>
      </section>

      {/* Selected work */}
      <section className="relative overflow-hidden bg-[#f5f8f6] py-20 sm:py-28">
        <div aria-hidden className="absolute -left-40 top-16 h-[420px] w-[420px] rounded-full bg-emerald-100/50 blur-3xl" />
        <div className="cs-container relative">
          <div className="mb-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="cs-eyebrow">Selected work</p>
              <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">Ideas made visible.</h2>
              <p className="mt-4 max-w-xl text-sm leading-7 text-muted">A closer look at published projects across campaign communication, content and creative production.</p>
            </div>
            <Link to="/portfolio" className="cs-link-arrow inline-flex shrink-0 items-center gap-2 pb-1 text-sm font-bold text-brand-700">Explore all projects <ArrowRight size={16} /></Link>
          </div>
          <QueryPanel query={portfolio} skeleton="cards" empty={<EmptyState title="Portfolio coming soon" description="Approved project showcases will appear here." />}>
            {(data) => (
              <div data-stagger className="grid gap-5 md:grid-cols-2 lg:gap-6">
                {data.slice(0, 4).map((item, index) => {
                  const visual = serviceVisuals[item.service_type] || fallbackServiceVisual;
                  const cover = item.cover_path?.trim() || visual.image;
                  return (
                    <Link
                      key={item.id}
                      to={`/portfolio/${item.slug}`}
                      className={`group relative isolate flex min-h-[340px] overflow-hidden rounded-[24px] bg-[#173b30] shadow-[0_8px_30px_rgba(18,60,53,.08)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_45px_rgba(18,60,53,.16)] sm:min-h-[390px] ${index === 0 ? "md:col-span-2 md:min-h-[440px]" : ""}`}
                    >
                      <img
                        src={cover}
                        alt={item.title}
                        loading="lazy"
                        className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.045]"
                      />
                      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#071f1a]/95 via-[#071f1a]/25 to-[#071f1a]/5" />
                      <div className="mt-auto flex w-full items-end justify-between gap-5 p-6 sm:p-8">
                        <div className="min-w-0 max-w-2xl">
                          <span className="inline-flex rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-emerald-100 backdrop-blur-md">{item.service_type.replaceAll("_", " ")}</span>
                          <h3 className="mt-4 font-display text-2xl font-extrabold leading-tight tracking-[-.04em] text-white sm:text-3xl">{item.title}</h3>
                          {item.summary && <p className="mt-2 line-clamp-2 max-w-xl text-sm leading-6 text-white/75">{item.summary}</p>}
                        </div>
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/35 bg-white/10 text-white backdrop-blur transition group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:bg-emerald-300 group-hover:text-[#092a23]"><ArrowUpRight size={20} /></span>
                      </div>
                      <span className="absolute right-6 top-6 font-display text-sm font-bold tracking-[.16em] text-white/70 sm:right-8 sm:top-8">0{index + 1}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </QueryPanel>
        </div>
      </section>

      {/* Updates */}
      <section className="border-y border-line bg-[#f8faf8]">
        <div className="cs-container py-16 sm:py-20"><div className="mb-8 flex items-end justify-between gap-4"><div><p className="cs-eyebrow">Newsroom</p><h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-.05em] text-[#123c35] sm:text-4xl">From the team.</h2></div><Link to="/announcements" className="cs-link-arrow inline-flex items-center gap-2 text-xs font-bold text-brand-700">All updates <ArrowRight size={15} /></Link></div>
          <QueryPanel query={announcements} empty={<EmptyState title="No updates published" description="News and announcements will appear here." />}>
            {(data) => <div data-stagger className="grid gap-4 md:grid-cols-3">{data.slice(0, 3).map((item) => <article key={item.id} className="rounded-2xl border border-line bg-white p-6"><p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-emerald-700">Announcement</p><h3 className="mt-3 font-display text-lg font-bold leading-snug text-[#183b30]">{item.title}</h3><p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{item.body}</p></article>)}</div>}
          </QueryPanel>
        </div>
      </section>

      {/* CTA */}
      <section className="relative isolate overflow-hidden bg-[#0d2924] text-white">
        <img src="/images/notification-workflow-hero.svg" alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover object-center opacity-[.52]" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0d2924]/90 via-[#0d2924]/70 to-[#0d2924]/55" />
        <div className="cs-container flex flex-col items-start justify-between gap-8 py-16 sm:flex-row sm:items-center sm:py-20"><div className="max-w-2xl"><p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300">Your next step</p><h2 className="mt-4 font-display text-4xl font-extrabold leading-tight tracking-[-.06em] sm:text-5xl">Have something worth making?</h2><p className="mt-4 max-w-xl text-sm leading-7 text-emerald-50/70">Tell us what you are working towards. We’ll help shape the brief, agree the scope and get the right work moving.</p></div><div className="flex flex-wrap gap-3"><Link to="/services" className="cs-btn min-h-12 bg-emerald-300 px-6 text-sm font-bold text-[#092a23] hover:bg-emerald-200">Explore services <ArrowUpRight size={16} /></Link><Link to="/contact" className="cs-btn min-h-12 border border-white/25 bg-white/[.06] px-6 text-sm text-white hover:bg-white/10">Contact us</Link></div></div>
      </section>
    </div>
  );
}