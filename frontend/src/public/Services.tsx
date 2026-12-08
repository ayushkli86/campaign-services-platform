import { Link, useParams } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, Check, ClipboardList, FileCheck2, FolderOpen, Image as ImageIcon,
  Layers, MessageSquare, PackageCheck, Palette, Share2, Video,
} from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { PortfolioItem, ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState } from "../components/ui";
import { usePageMeta } from "../lib/pageMeta";
import ShiningButton from "../components/animata/button/shining-button";
import { btnGhostDark, CtaBand, PageHero, SectionHeading } from "../components/PublicSections";

const servicePresentation: Record<string, {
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

const fallbackPresentation = {
  icon: Layers,
  image: "/images/photo-1497366754035-f200968a6e72.jpg",
  imageAlt: "Planning notes for a creative project",
  label: "Creative services",
  tools: [] as { name: string; logo: string; alt: string }[],
};

const slugToType: Record<string, string> = {
  "bulk-sms": "bulk_sms",
  "video-editing": "video_editing",
  "social-media": "social_media",
  "photo-editing": "photo_editing",
  "graphic-design": "graphic_design",
  custom: "custom",
  advertising: "advertising",
};

const requestSteps = [
  { icon: ClipboardList, title: "Sign in and submit a brief", body: "Sign in or create a client account, then send your requirements through the request form." },
  { icon: FileCheck2, title: "Review the quotation", body: "Check the scope and amount, and approve it when you are ready." },
  { icon: FolderOpen, title: "Share your source files", body: "Upload the files the team needs and keep every message in one place." },
  { icon: PackageCheck, title: "Collect your deliverables", body: "Download approved deliverables from your portal once they are ready." },
];

const presentationFor = (type: string) => servicePresentation[type] || fallbackPresentation;

export default function Services() {
  usePageMeta("Services", "Explore creative and communication services, each with its own request flow so your brief reaches the right team.");
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  return (
    <div className="overflow-hidden bg-white text-ink">
      <PageHero
        eyebrow="Our services"
        title={<>Creative services <span className="text-emerald-300">for every brief.</span></>}
        animationText="Creative services for every brief."
        animationAccent="for every brief."
        image="/images/photo-1561070791-2526d30994b5.jpg"
        description="Explore our creative and communication services. Each service has its own request flow, so your requirements reach the right team."
      >
        <ShiningButton to="/login" text="Request a service" className="h-[52px] px-6 text-sm" />
        <Link to="/pricing" className={btnGhostDark}>How pricing works <ArrowRight size={16} /></Link>
      </PageHero>

      <section className="cs-container py-20 sm:py-28">
        <QueryPanel query={services} skeleton="cards" empty={<EmptyState title="No services are published" description="There are no services available at the moment." />}>
          {(data) => (
            <div data-stagger className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
              {data.map((service) => {
                const presentation = presentationFor(service.type);
                const ServiceIcon = presentation.icon;
                return (
                  <Link
                    key={service.type}
                    to={`/services/${service.type.replaceAll("_", "-")}`}
                    className="group flex h-full flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_3px_14px_rgba(18,60,53,.045)] transition-all duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-panel-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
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
                          <h2 className="font-display text-lg font-bold leading-snug tracking-tight text-[#173b30] group-hover:text-brand-700">{service.name}</h2>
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
      </section>

      <CtaBand
        title="Not sure which service fits?"
        description="Tell us what you are working towards. We will help shape the brief and point it to the right team."
        primary={{ to: "/contact", label: "Talk to our team" }}
        secondary={{ to: "/portfolio", label: "See our work" }}
      />
    </div>
  );
}

export function ServiceDetail() {
  const { slug = "" } = useParams();
  const type = slugToType[slug] || slug.replaceAll("-", "_");
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const portfolio = useApiQuery<PortfolioItem[]>(["public", "portfolio"], "/public/portfolio");
  const isSms = type === "bulk_sms";
  const currentService = services.data?.find((item) => item.type === type);
  usePageMeta(currentService ? currentService.name : "Services", currentService?.description);

  return (
    <div className="overflow-hidden bg-white text-ink">
      <QueryPanel query={services} skeleton="page">
        {(data) => {
          const service = data.find((item) => item.type === type);
          if (!service) {
            return (
              <div className="cs-container py-20">
                <EmptyState
                  title="Service not found"
                  description="This service is not published in the catalogue."
                  action={<Link to="/services" className="cs-btn-secondary">Back to services</Link>}
                />
              </div>
            );
          }
          const presentation = presentationFor(service.type);
          const related = (portfolio.data || []).filter((item) => item.service_type === type).slice(0, 3);
          const others = data.filter((item) => item.type !== type).slice(0, 3);

          return (
            <>
              <PageHero
                eyebrow={presentation.label}
                title={service.name}
                description={service.description}
                image={presentation.image}
                meta={presentation.tools.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2" aria-label="Platforms and tools">
                    <span className="mr-1 text-[10px] font-bold uppercase tracking-[.16em] text-emerald-100/60">Tools we use</span>
                    {presentation.tools.map((tool) => (
                      <span key={tool.name} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/15 bg-white px-2.5 text-[11px] font-semibold text-[#2d4a40]">
                        <img src={tool.logo} alt={tool.alt} className="h-[18px] w-[18px] object-contain" />{tool.name}
                      </span>
                    ))}
                  </div>
                )}
              >
                <ShiningButton to="/login" text="Sign in to request" className="h-[52px] px-6 text-sm" />
                <Link to="/contact" className={btnGhostDark}>Ask a question <ArrowRight size={16} /></Link>
              </PageHero>

              <section className="cs-container py-20 sm:py-28">
                <SectionHeading eyebrow="How it works" title="How to request this service" description="A simple path from your brief to approved deliverables." />
                <div data-stagger className="mt-12 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {requestSteps.map(({ icon: StepIcon, title, body }, index) => (
                    <article key={title} className="flex h-full flex-col rounded-[20px] border border-line bg-white p-6 shadow-[0_3px_14px_rgba(18,60,53,.045)]">
                      <div className="flex items-center justify-between">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-700"><StepIcon size={21} strokeWidth={1.8} /></span>
                        <span aria-hidden="true" className="font-display text-3xl font-black tracking-[-.06em] text-emerald-800">0{index + 1}</span>
                      </div>
                      <h3 className="mt-6 font-display text-lg font-bold leading-snug tracking-tight text-[#183b30]">{title}</h3>
                      <p className="mt-2 flex-1 text-sm leading-7 text-muted">{body}</p>
                    </article>
                  ))}
                </div>

                {isSms && (
                  <div className="mt-6 flex items-start gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900">
                    <Check size={18} className="mt-0.5 shrink-0" />
                    <p><strong>No SMS has been sent.</strong> A bulk SMS request only prepares a campaign for administrator review. Sending is a separate, explicitly confirmed action.</p>
                  </div>
                )}
              </section>

              {related.length > 0 && (
                <section className="bg-[#f3f7f4] py-20 sm:py-28">
                  <div className="cs-container">
                    <SectionHeading
                      eyebrow="Selected work"
                      title={`${service.name} projects`}
                      action={<Link to="/portfolio" className="cs-link-arrow inline-flex shrink-0 items-center gap-2 pb-1 text-sm font-bold text-brand-700">View portfolio <ArrowRight size={16} /></Link>}
                    />
                    <div data-stagger className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                      {related.map((item) => (
                        <Link key={item.id} to={`/portfolio/${item.slug}`} className="group overflow-hidden rounded-[22px] border border-line bg-white transition duration-300 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-[0_18px_42px_rgba(18,60,53,.10)]">
                          <div className="aspect-[4/3] overflow-hidden bg-[#eaf1ed]">
                            <img src={item.cover_path?.trim() || presentation.image} alt={item.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                          </div>
                          <div className="p-5 sm:p-6">
                            <h3 className="font-display text-xl font-bold tracking-tight text-[#183b30] group-hover:text-brand-700">{item.title}</h3>
                            {item.summary && <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">{item.summary}</p>}
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {others.length > 0 && (
                <section className="cs-container py-20 sm:py-28">
                  <SectionHeading
                    eyebrow="More services"
                    title="Explore other services"
                    action={<Link to="/services" className="cs-link-arrow inline-flex shrink-0 items-center gap-2 pb-1 text-sm font-bold text-brand-700">All services <ArrowRight size={16} /></Link>}
                  />
                  <div data-stagger className="mt-10 grid gap-4 md:grid-cols-3">
                    {others.map((item) => {
                      const OtherIcon = presentationFor(item.type).icon;
                      return (
                        <Link key={item.type} to={`/services/${item.type.replaceAll("_", "-")}`} className="group flex items-center gap-4 rounded-2xl border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-panel-hover">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-700"><OtherIcon size={22} strokeWidth={1.8} /></span>
                          <span className="min-w-0 flex-1 font-display text-base font-bold leading-snug text-[#173b30] group-hover:text-brand-700">{item.name}</span>
                          <ArrowUpRight size={18} className="shrink-0 text-muted transition group-hover:text-brand-700" />
                        </Link>
                      );
                    })}
                  </div>
                </section>
              )}

              <CtaBand
                title={`Ready to start with ${service.name.toLowerCase()}?`}
                description="Sign in to submit a structured brief, or send the team a note first if you have questions."
                primary={{ to: "/login", label: "Sign in to request" }}
                secondary={{ to: "/pricing", label: "How pricing works" }}
              />
            </>
          );
        }}
      </QueryPanel>
    </div>
  );
}
