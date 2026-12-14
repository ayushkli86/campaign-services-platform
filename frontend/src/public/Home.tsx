import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { animatedIcons } from "../components/animated-icons";
import { useApiQuery } from "../lib/query";
import type { Announcement, PortfolioItem, PublicSettings, ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState } from "../components/ui";
import { usePageMeta } from "../lib/pageMeta";
import SpotlightCard from "../components/SpotlightCard";
import PublicHero from "../components/PublicHero";
import ShiningButton from "../components/animata/button/shining-button";

const DEFAULT_PUBLIC_TAGLINE = "Digital services, delivered with care";

const serviceVisuals: Record<string, {
  icon: keyof typeof animatedIcons;
  image: string;
  imageAlt: string;
  label: string;
  tools: { name: string; logo: string; alt: string }[];
}> = {
  bulk_sms: {
    icon: "messages",
    image: "/images/photo-1516321318423-f06f85e504b3.jpg",
    imageAlt: "Smartphone displaying a messaging interface",
    label: "Messaging",
    tools: [],
  },
  video_editing: {
    icon: "workflow",
    image: "/images/photo-1574717024653-61fd2cf4d44d.jpg",
    imageAlt: "Professional video editing timeline on a workstation",
    label: "Video",
    tools: [
      { name: "Premiere Pro", logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/premierepro/premierepro-original.svg", alt: "Adobe Premiere Pro logo" },
      { name: "After Effects", logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/aftereffects/aftereffects-original.svg", alt: "Adobe After Effects logo" },
    ],
  },
  social_media: {
    icon: "megaphone",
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
    icon: "image",
    image: "/images/photo-1516035069371-29a1b244cc32.jpg",
    imageAlt: "Digital camera and photography equipment",
    label: "Photography",
    tools: [
      { name: "Photoshop", logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/photoshop/photoshop-plain.svg", alt: "Adobe Photoshop logo" },
    ],
  },
  graphic_design: {
    icon: "briefcase",
    image: "/images/photo-1561070791-2526d30994b5.jpg",
    imageAlt: "Graphic designer arranging a visual brand layout",
    label: "Design",
    tools: [
      { name: "Illustrator", logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/illustrator/illustrator-plain.svg", alt: "Adobe Illustrator logo" },
      { name: "Canva", logo: "https://cdn.jsdelivr.net/npm/simple-icons@v14/icons/canva.svg", alt: "Canva logo" },
    ],
  },
  custom: {
    icon: "workflow",
    image: "/images/photo-1497366754035-f200968a6e72.jpg",
    imageAlt: "Planning notes for a custom creative project",
    label: "Custom work",
    tools: [],
  },
  advertising: {
    icon: "megaphone",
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
  icon: "workflow",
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
  hidden: { y: 24 },
  visible: { y: 0, transition: { duration: 0.45, ease: "easeOut" as const } },
};

export default function Home() {
  usePageMeta("Campaign Services", "One team for campaigns, content and creative production, from first brief to final delivery.");
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const portfolio = useApiQuery<PortfolioItem[]>(["public", "portfolio"], "/public/portfolio");
  const announcements = useApiQuery<Announcement[]>(["public", "announcements"], "/public/announcements");
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");
  const reduceMotion = useReducedMotion();

  return (
    <div className="overflow-hidden bg-white text-ink">
      {/* Custom editorial hero with a lightweight ambient motion field. */}
      {/* Match the API/bootstrap tagline so the hero never flashes stale fallback copy. */}
      <PublicHero heading={settings.data?.tagline || DEFAULT_PUBLIC_TAGLINE} />

      {/* Trust / value strip */}
      <section className="relative border-b border-[#e4ece6] bg-white">
        <div className="cs-container grid gap-3 py-6 sm:grid-cols-3 sm:gap-0 sm:py-8">
          {[
            { icon: "workflow", eyebrow: "One team", title: "Connected expertise", body: "Campaigns, content and creative work together." },
            { icon: "permissions", eyebrow: "Your project", title: "Clear approval points", body: "Review the direction and sign off with confidence." },
            { icon: "checklist", eyebrow: "Every delivery", title: "Work kept organised", body: "Follow progress and access deliverables in one portal." },
          ].map(({ eyebrow, title, body }, index) => (
            <div key={title} className={`group flex items-start gap-4 rounded-2xl border border-[#e8efe9] bg-[#fbfdfb] px-4 py-5 sm:rounded-none sm:border-0 sm:bg-transparent sm:px-7 sm:py-2 ${index ? "sm:border-l sm:border-[#e4ece6]" : "sm:pl-0"}`}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-emerald-900/10 bg-[#edf6f0] text-emerald-800 transition-colors group-hover:bg-[#dff0e5]">
                {index === 0 ? <animatedIcons.workflow size={19} isAnimated={!reduceMotion} aria-hidden="true" /> : index === 1 ? <animatedIcons.permissions size={19} isAnimated={!reduceMotion} aria-hidden="true" /> : <animatedIcons.checklist size={19} isAnimated={!reduceMotion} aria-hidden="true" />}
              </span>
              <div className="min-w-0">
                <p className="text-[9px] font-extrabold uppercase tracking-[.17em] text-emerald-700">{eyebrow}</p>
                <h2 className="mt-1 text-sm font-bold text-[#183b30]">{title}</h2>
                <p className="mt-1 max-w-[260px] text-xs leading-5 text-[#65776e]">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Services */}
      <motion.section initial={reduceMotion ? false : "hidden"} whileInView={reduceMotion ? undefined : "visible"} viewport={{ once: true, amount: .12 }} variants={reveal} className="cs-container py-20 sm:py-28">
        <div className="mb-11 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="cs-eyebrow">Our services</p>
            <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">The right support for every brief</h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-muted">Explore our creative and communication services. Each service has its own request flow, so your requirements reach the right team.</p>
          </div>
          <Link to="/services" className="cs-link-arrow inline-flex shrink-0 items-center gap-2 pb-1 text-sm font-bold text-brand-700">View all services <animatedIcons.arrowUp size={16} isAnimated={!reduceMotion} /></Link>
        </div>
        <QueryPanel query={services} skeleton="cards" empty={<EmptyState title="No services are published" description="There are no services available at the moment." />}>
          {(data) => (
            <div data-stagger className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
              {data.map((service, index) => {
                const presentation = serviceVisuals[service.type] || fallbackServiceVisual;
                const ServiceIcon = animatedIcons[presentation.icon];
                return (
                  <Link
                    key={service.type}
                    to={`/services/${service.type.replaceAll("_", "-")}`}
                    aria-label={`Explore ${service.name}`}
                    className="group block h-full rounded-[22px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-4"
                  >
                    <SpotlightCard
                      theme="light"
                      spotlightColor="#368b6b"
                      intensity={0.1}
                      spotlightSize={260}
                      softness={0.86}
                      borderGlow={0.35}
                      proximity={90}
                      smoothing={0.24}
                      className={`flex h-full flex-col overflow-hidden rounded-[22px] border border-[#e4ece6] bg-white !p-0 shadow-[0_5px_22px_rgba(18,60,53,.055)] ${reduceMotion ? "" : "transition-all duration-300 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-[0_18px_42px_rgba(18,60,53,.11)]"}`}
                    >
                      <div className="relative aspect-[16/9] overflow-hidden bg-[#edf3ef]">
                        <img src={presentation.image} alt={presentation.imageAlt} loading="lazy" className={`h-full w-full object-cover ${reduceMotion ? "" : "transition-transform duration-700 group-hover:scale-[1.045]"}`} />
                        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#102f29]/45 via-transparent to-transparent" />
                        <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/95 px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[.15em] text-[#285c49] shadow-sm backdrop-blur">
                          {presentation.label}
                        </span>
                        <span className="absolute bottom-4 right-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/55 bg-[#0d2924]/55 text-white backdrop-blur-md">
                          <animatedIcons.arrowUp size={17} isAnimated={!reduceMotion} aria-hidden="true" />
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col p-5 sm:p-6">
                        <div className="flex items-start gap-3.5">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[#e1eee5] bg-[#f0f7f2] text-[#24664e] transition-colors group-hover:border-emerald-200 group-hover:bg-[#e4f2e8]">
                            <ServiceIcon size={21} isAnimated={!reduceMotion} aria-hidden="true" />
                          </span>
                          <div className="min-w-0 pt-0.5">
                            <p className="text-[9px] font-extrabold uppercase tracking-[.16em] text-emerald-700">0{index + 1} / Service</p>
                            <h3 className="mt-1 font-display text-lg font-bold leading-snug tracking-tight text-[#173b30] group-hover:text-[#176b55]">{service.name}</h3>
                          </div>
                        </div>
                        <p className="mt-4 flex-1 text-sm leading-[1.75] text-[#607269]">{service.description}</p>
                        {presentation.tools.length > 0 && (
                          <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Platforms and tools">
                            {presentation.tools.map((tool) => (
                              <span key={tool.name} title={tool.name} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#e7eee9] bg-[#fbfcfb] px-2.5 text-[11px] font-semibold text-[#52645d]">
                                <img src={tool.logo} alt={tool.alt} loading="lazy" className="h-[18px] w-[18px] object-contain" />
                                {tool.name}
                              </span>
                            ))}
                          </div>
                        )}
                        <span className="mt-6 flex w-full items-center justify-between border-t border-[#e8eee9] pt-4 text-sm font-bold text-[#176b55]">
                          Explore service
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#edf6f0] transition-colors group-hover:bg-[#dcefe2]">
                            <animatedIcons.arrowUp size={16} isAnimated={!reduceMotion} className={reduceMotion ? "" : "transition-transform duration-200 group-hover:translate-x-0.5"} />
                          </span>
                        </span>
                      </div>
                    </SpotlightCard>
                  </Link>
                );
              })}
            </div>
          )}
        </QueryPanel>
      </motion.section>

      {/* Workflow */}
      <section className="relative overflow-hidden bg-[#f2f7f3] py-20 sm:py-28">
        <div aria-hidden className="pointer-events-none absolute -right-24 top-0 h-[420px] w-[420px] rounded-full bg-emerald-100/70 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -left-32 bottom-0 h-[320px] w-[320px] rounded-full bg-white/80 blur-3xl" />
        <div className="cs-container relative grid gap-12 lg:grid-cols-[.78fr_1.22fr] lg:gap-20">
          <div className="max-w-lg lg:sticky lg:top-28 lg:self-start">
            <p className="cs-eyebrow">A better way to get it done</p>
            <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">Less chasing. More progress.</h2>
            <p className="mt-5 text-sm leading-7 text-[#5b7065]">No scattered conversations or mystery handoffs. Your project follows a simple, visible process from the first request to the final files.</p>
            <ShiningButton to="/login" text="Access your client portal" className="mt-8 h-12 px-5 text-sm" />
            <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-[#687d72]"><animatedIcons.permissions size={14} isAnimated={!reduceMotion} className="text-emerald-700" /> Your brief and approvals stay in one place.</div>
          </div>
          <div className="relative grid gap-3 sm:grid-cols-2">
            <div aria-hidden className="absolute bottom-10 left-8 top-10 hidden w-px bg-gradient-to-b from-emerald-200 via-emerald-300 to-transparent sm:block" />
            {process.map((step, index) => (
              <motion.article
                key={step.number}
                initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: .2 }}
                transition={{ delay: reduceMotion ? 0 : index * .07, duration: .35 }}
                className="group relative rounded-[22px] border border-[#e2ebe4] bg-white/95 p-6 shadow-[0_6px_24px_rgba(18,60,53,.045)] transition-colors hover:border-emerald-200 sm:p-7"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-[2rem] font-black leading-none tracking-[-.07em] text-[#246b52]">{step.number}</span>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[14px] border border-[#e3eee6] bg-[#f0f7f2] text-[#28694f] transition-colors group-hover:bg-[#e2f1e7]">
                    {index === 3 ? <animatedIcons.checklist size={18} isAnimated={!reduceMotion} /> : <animatedIcons.arrowUp size={18} isAnimated={!reduceMotion} />}
                  </span>
                </div>
                <h3 className="mt-7 font-display text-xl font-bold tracking-tight text-[#183b30]">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#607269]">{step.body}</p>
                <p className="mt-5 text-[9px] font-extrabold uppercase tracking-[.17em] text-[#82948a]">{["Start with the brief", "Agree the direction", "Stay in the loop", "Finish with confidence"][index]}</p>
              </motion.article>
            ))}
          </div>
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
            <Link to="/portfolio" className="cs-link-arrow inline-flex shrink-0 items-center gap-2 pb-1 text-sm font-bold text-brand-700">Explore all projects <animatedIcons.arrowUp size={16} isAnimated={!reduceMotion} /></Link>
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
                      aria-label={`View project: ${item.title}`}
                      className={`group relative isolate flex min-h-[320px] overflow-hidden rounded-[24px] border border-[#dce8df] bg-[#173b30] shadow-[0_8px_30px_rgba(18,60,53,.075)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-4 sm:min-h-[370px] ${reduceMotion ? "" : "transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_45px_rgba(18,60,53,.16)]"} ${index === 0 ? "md:col-span-2 md:min-h-[430px]" : ""}`}
                    >
                      <img
                        src={cover}
                        alt=""
                        loading="lazy"
                        className={`absolute inset-0 -z-20 h-full w-full object-cover ${reduceMotion ? "" : "transition-transform duration-700 group-hover:scale-[1.045]"}`}
                      />
                      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#071f1a]/95 via-[#071f1a]/35 to-[#071f1a]/10" />
                      <div className="mt-auto flex w-full items-end justify-between gap-4 p-5 sm:gap-5 sm:p-8">
                        <div className="min-w-0 max-w-2xl">
                          <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-[#0b2b23]/55 px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[.16em] text-white shadow-sm backdrop-blur-md">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                            {item.service_type.replaceAll("_", " ")}
                          </span>
                          <h3 className="mt-3 font-display text-xl font-extrabold leading-tight tracking-[-.04em] text-white sm:mt-4 sm:text-3xl">{item.title}</h3>
                          {item.summary && <p className="mt-2 line-clamp-2 max-w-xl text-xs leading-6 text-white/85 sm:text-sm">{item.summary}</p>}
                        </div>
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/40 bg-white/10 text-white backdrop-blur ${reduceMotion ? "" : "transition group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:bg-emerald-300 group-hover:text-[#092a23]"}`}><animatedIcons.arrowUp size={19} isAnimated={!reduceMotion} /></span>
                      </div>
                      <span className="absolute right-5 top-5 rounded-full border border-white/25 bg-[#0b2b23]/45 px-3 py-1.5 font-display text-[10px] font-bold tracking-[.16em] text-white/90 backdrop-blur sm:right-7 sm:top-7">PROJECT 0{index + 1}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </QueryPanel>
        </div>
      </section>

      {/* Updates */}
      <section className="relative overflow-hidden border-y border-[#e5ede7] bg-[#f8faf8]">
        <div aria-hidden className="pointer-events-none absolute -right-28 -top-32 h-[360px] w-[360px] rounded-full bg-emerald-100/55 blur-3xl" />
        <div className="cs-container relative py-16 sm:py-20">
          <div className="mb-9 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <p className="cs-eyebrow">Newsroom</p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-.05em] text-[#123c35] sm:text-4xl">From the team.</h2>
              <p className="mt-3 text-sm leading-7 text-[#607269]">Updates, announcements and useful notes from the people behind the work.</p>
            </div>
            <Link to="/announcements" className="cs-link-arrow inline-flex min-h-10 items-center gap-2 self-start text-sm font-bold text-[#176b55] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-4 sm:self-auto">Browse all updates <animatedIcons.arrowUp size={16} isAnimated={!reduceMotion} /></Link>
          </div>
          <QueryPanel query={announcements} empty={<EmptyState title="No updates published" description="News and announcements will appear here." />}>
            {(data) => (
              <div data-stagger className="grid gap-4 md:grid-cols-3">
                {data.slice(0, 3).map((item, index) => (
                  <article key={item.id} className="group relative overflow-hidden rounded-[20px] border border-[#e2ebe4] bg-white p-6 shadow-[0_5px_22px_rgba(18,60,53,.035)] sm:p-7">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-[9px] font-extrabold uppercase tracking-[.17em] text-emerald-800"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Announcement</span>
                      <span className="font-display text-xs font-bold tracking-[.12em] text-[#a0aea5]">0{index + 1}</span>
                    </div>
                    <h3 className="mt-6 font-display text-lg font-bold leading-snug tracking-tight text-[#183b30]">{item.title}</h3>
                    <p className="mt-3 line-clamp-4 text-sm leading-7 text-[#607269]">{item.body}</p>
                    <div aria-hidden className="mt-6 h-px w-full bg-gradient-to-r from-emerald-200 via-[#e8eee9] to-transparent" />
                  </article>
                ))}
              </div>
            )}
          </QueryPanel>
        </div>
      </section>

      {/* CTA */}
      <section className="relative isolate overflow-hidden bg-[#0d2924] text-white">
        <img src="/images/notification-workflow-hero.svg" alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover object-center opacity-[.42]" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0b2923]/95 via-[#0d2924]/85 to-[#0d2924]/65" />
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-36 h-[440px] w-[440px] rounded-full border border-emerald-200/10" />
        <div className="cs-container relative flex flex-col items-start justify-between gap-9 py-20 sm:py-24 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300"><animatedIcons.workflow size={13} isAnimated={!reduceMotion} /> Your next step</div>
            <h2 className="mt-4 font-display text-4xl font-extrabold leading-[1.04] tracking-[-.06em] text-white sm:text-5xl lg:text-6xl">Have something worth making?</h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-emerald-50/80">Tell us what you are working towards. We’ll help shape the brief, agree the scope and get the right work moving.</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link to="/contact" className="cs-btn min-h-12 justify-center bg-emerald-300 px-6 text-sm font-bold text-[#092a23] hover:bg-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-[#0d2924]">Start a conversation <animatedIcons.arrowUp size={16} isAnimated={!reduceMotion} /></Link>
            <ShiningButton to="/services" className="w-full sm:w-auto" />
          </div>
        </div>
      </section>
    </div>
  );
}