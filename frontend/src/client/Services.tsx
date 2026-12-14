import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Palette,
  Search,
  Share2,
  Video,
} from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, Field } from "../components/ui";
import ShiningButton from "../components/animata/button/shining-button";
import { CtaBand, PageHero, SectionHeading, btnGhostDark } from "../components/PublicSections";
import { usePageMeta } from "../lib/pageMeta";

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

const presentationFor = (type: string) => servicePresentation[type] || fallbackPresentation;

export default function ClientServices() {
  usePageMeta("Services", "Explore available creative and communication services and submit a request directly from your client portal.");
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const [search, setSearch] = useState("");

  return (
    <div className="overflow-hidden bg-white text-ink">
      <PageHero
        eyebrow="Client services"
        title={<>Creative services <span className="text-emerald-300">for every brief.</span></>}
        animationText="Creative services for every brief."
        animationAccent="for every brief."
        image="/images/photo-1561070791-2526d30994b5.jpg"
        description="Explore the services available to you. Choose what you need and send your brief directly to the right team — all from your client portal."
      >
        <ShiningButton to="/client/request-service" text="Request a service" className="h-[52px] px-6 text-sm" />
        <Link to="/pricing" className={btnGhostDark}>How pricing works <ArrowRight size={16} /></Link>
      </PageHero>

      <section className="cs-container py-14 sm:py-20 lg:py-28">
        <SectionHeading
          eyebrow="What we can help with"
          title="Explore our services"
          description="Select a service to start a structured request. You can share the details and files the team needs, then follow progress from your portal."
        />

        <QueryPanel query={services} skeleton="cards" empty={<EmptyState title="No services are published" description="There are no services available at the moment." />}>
          {(data) => {
            const needle = search.trim().toLowerCase();
            const rows = needle
              ? data.filter((service) =>
                  [service.name, service.description, service.type].some((value) =>
                    String(value).toLowerCase().includes(needle),
                  ),
                )
              : data;

            return (
              <>
                <div className="mb-7 mt-8 flex flex-col gap-3 rounded-2xl border border-line bg-[#f8fbf9] p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
                  <div className="w-full sm:max-w-sm">
                    <Field label="Find a service">
                      <div className="relative">
                        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                        <input
                          className="cs-input pl-10"
                          placeholder="Search services..."
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                        />
                      </div>
                    </Field>
                  </div>
                  <p className="text-xs font-medium text-muted" aria-live="polite">
                    Showing {rows.length} of {data.length} service{data.length === 1 ? "" : "s"}
                  </p>
                </div>

                {rows.length === 0 ? (
                  <div className="rounded-2xl border border-line bg-white p-8 text-center">
                    <EmptyState
                      title="No matching services"
                      description="Try another search term, or clear your search to see all available services."
                      action={<button type="button" className="cs-btn-secondary" onClick={() => setSearch("")}>Clear search</button>}
                    />
                  </div>
                ) : (
                  <div data-stagger className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
                    {rows.map((service) => {
                      const presentation = presentationFor(service.type);
                      const ServiceIcon = presentation.icon;
                      const requestUrl = `/client/request-service?service=${encodeURIComponent(service.type)}&queue=${encodeURIComponent(service.queue_key)}`;

                      return (
                        <Link
                          key={service.type}
                          to={requestUrl}
                          className="group flex h-full flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_3px_14px_rgba(18,60,53,.045)] transition-all duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-panel-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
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
                                <p className="mt-1 text-[11px] font-semibold uppercase tracking-[.12em] text-muted">Available service</p>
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
                              Request this service
                              <ArrowUpRight size={17} className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </>
            );
          }}
        </QueryPanel>
      </section>

      <CtaBand
        title="Not sure which service fits?"
        description="Tell us what you are working towards. We will help shape the brief and point it to the right team."
        primary={{ to: "/client/request-service", label: "Start a request" }}
        secondary={{ to: "/client/support", label: "Talk to our team" }}
      />
    </div>
  );
}
