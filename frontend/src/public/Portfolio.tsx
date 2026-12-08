import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Layers } from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { PortfolioItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState } from "../components/ui";
import { usePageMeta } from "../lib/pageMeta";
import { PageHero } from "../components/PublicSections";
import FlipCard from "../components/FlipCard";
import LineByLineSlide from "../components/animata/text/line-by-line-slide";

const portfolioVisuals: Record<string, { image: string; label: string }> = {
  bulk_sms: { image: "/images/photo-1516321318423-f06f85e504b3.jpg", label: "Campaign messaging" },
  video_editing: { image: "/images/photo-1574717024653-61fd2cf4d44d.jpg", label: "Video production" },
  social_media: { image: "/images/photo-1611162616475-46b635cb6868.jpg", label: "Social media" },
  photo_editing: { image: "/images/photo-1516035069371-29a1b244cc32.jpg", label: "Photo editing" },
  graphic_design: { image: "/images/photo-1561070791-2526d30994b5.jpg", label: "Graphic design" },
  advertising: { image: "/images/photo-1460925895917-afdab827c52f.jpg", label: "Digital advertising" },
  custom: { image: "/images/photo-1497366754035-f200968a6e72.jpg", label: "Custom project" },
};

const visualFor = (item: PortfolioItem) => portfolioVisuals[item.service_type] || portfolioVisuals.custom;
const imageFor = (item: PortfolioItem) => item.cover_path?.trim() || visualFor(item).image;
const serviceName = (value: string) => value.replaceAll("_", " ");

export default function Portfolio() {
  usePageMeta("Portfolio", "Selected campaign communication, creative production and digital work approved for public viewing.");
  const items = useApiQuery<PortfolioItem[]>(["public", "portfolio"], "/public/portfolio");
  const [activeFilter, setActiveFilter] = useState("all");

  return (
    <div className="overflow-hidden bg-white text-ink">
      <PageHero
        eyebrow="Our portfolio"
        title={<>Work that moves <span className="text-emerald-300">ideas forward.</span></>}
        animationText="Work that moves ideas forward."
        animationAccent="ideas forward."
        image="/images/billedin-portfolio-hero.svg"
        description="Explore selected campaign communication, creative production and digital work. Every project here has been approved for public viewing."
        meta={
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-xs font-semibold text-white/55">
            <span className="inline-flex items-center gap-2"><Layers size={15} className="text-emerald-300" /> Published projects</span>
            <span>Creative · Communication · Digital</span>
          </div>
        }
      />

      <section className="cs-container py-10 sm:py-16 lg:py-20">
        <QueryPanel query={items} skeleton="cards" empty={<div className="portfolio-empty-state"><EmptyState title="Portfolio coming soon" description="Approved project showcases will appear here as they are published." /></div>}>
          {(data) => <PortfolioGallery data={data} activeFilter={activeFilter} onFilter={setActiveFilter} />}
        </QueryPanel>
      </section>
    </div>
  );
}

function PortfolioGallery({ data, activeFilter, onFilter }: {
  data: PortfolioItem[];
  activeFilter: string;
  onFilter: (value: string) => void;
}) {
  const reduceMotion = useReducedMotion();
  const categories = useMemo(() => [...new Set(data.map((item) => item.service_type))].sort(), [data]);
  const filtered = activeFilter === "all" ? data : data.filter((item) => item.service_type === activeFilter);
  const featured = activeFilter === "all" ? filtered[0] : undefined;
  const remaining = featured ? filtered.filter((item) => item.id !== featured.id) : filtered;

  return (
    <>
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-line pb-6 sm:mb-8 sm:gap-5 sm:pb-7 lg:flex-row lg:items-end">
        <div>
          <p className="cs-eyebrow">The work</p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-[-.05em] text-[#123c35] sm:text-4xl">Selected projects</h2>
          <p className="mt-2 text-sm text-muted">{data.length} {data.length === 1 ? "project" : "projects"} published</p>
        </div>
        <div className="-mx-1 flex max-w-full gap-2 overflow-x-auto px-1 pb-2 sm:flex-wrap sm:overflow-visible sm:pb-0" aria-label="Filter projects by service">
          <button type="button" onClick={() => onFilter("all")} className={`min-h-10 shrink-0 rounded-full px-4 py-2 text-xs font-bold capitalize transition ${activeFilter === "all" ? "bg-[#123c35] text-white" : "border border-line bg-white text-muted hover:border-emerald-300 hover:text-[#123c35]"}`}>All work</button>
          {categories.map((category) => (
            <button key={category} type="button" onClick={() => onFilter(category)} className={`min-h-10 shrink-0 rounded-full px-4 py-2 text-xs font-bold capitalize transition ${activeFilter === category ? "bg-[#123c35] text-white" : "border border-line bg-white text-muted hover:border-emerald-300 hover:text-[#123c35]"}`}>{serviceName(category)}</button>
          ))}
        </div>
      </div>

      {featured && (
        <motion.div layout={!reduceMotion} initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.35 }} className="mb-6">
        <Link to={`/portfolio/${featured.slug}`} className="group relative flex min-h-[350px] overflow-hidden rounded-2xl bg-[#173b30] shadow-[0_12px_40px_rgba(18,60,53,.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-4 sm:min-h-[460px] sm:rounded-[26px] lg:min-h-[490px]">
          <img src={imageFor(featured)} alt={featured.title} className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.035]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#071f1a]/95 via-[#071f1a]/20 to-transparent" />
          <span className="absolute left-4 top-4 rounded-full border border-white/25 bg-black/20 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-white backdrop-blur sm:left-6 sm:top-6">Featured project</span>
          <div className="relative mt-auto flex w-full items-end justify-between gap-3 p-5 sm:gap-6 sm:p-10">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-200">{serviceName(featured.service_type)}</p>
              <h3 className="mt-3 font-display text-2xl font-extrabold leading-tight tracking-[-.05em] text-white sm:text-4xl lg:text-5xl">{featured.title}</h3>
              {featured.summary && <p className="mt-2 line-clamp-3 max-w-xl text-xs leading-5 text-white/75 sm:mt-3 sm:text-sm sm:leading-6">{featured.summary}</p>}
            </div>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#123c35] transition group-hover:-translate-y-1 group-hover:translate-x-1"><ArrowUpRight size={21} /></span>
          </div>
          </Link>
        </motion.div>
      )}

      {remaining.length > 0 ? (
        <div data-stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {remaining.map((item) => (
          <motion.div key={item.id} layout={!reduceMotion} initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.32 }}>
          <FlipCard
            className="transition duration-300 hover:-translate-y-1 hover:drop-shadow-[0_18px_22px_rgba(18,60,53,.12)]"
            front={
              <>
                <img src={imageFor(item)} alt={item.title} loading="lazy" className="h-full w-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#071f1a]/90 via-[#071f1a]/15 to-transparent" />
                <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#235344] backdrop-blur">{serviceName(item.service_type)}</span>
                <div className="absolute inset-x-5 bottom-5 pr-20">
                  <h3 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">{item.title}</h3>
                  <p className="mt-1 text-xs font-medium text-white/75">Explore project details</p>
                </div>
              </>
            }
            back={
              <>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-emerald-200">{serviceName(item.service_type)}</p>
                <h3 className="mt-4 font-display text-2xl font-extrabold leading-tight tracking-[-.04em] text-white">{item.title}</h3>
                <p className="mt-3 line-clamp-4 text-sm leading-6 text-white/75">{item.summary || "Discover the work, creative approach and project details."}</p>
                <Link
                  to={`/portfolio/${item.slug}`}
                  className="mt-6 inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-extrabold text-[#123c35] transition hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#123c35]"
                  aria-label={`View ${item.title} project`}
                >
                  View project <ArrowRight size={14} />
                </Link>
              </>
            }
          />
          </motion.div>
          ))}
        </div>
      ) : !featured ? (
        <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
          <p className="font-display text-xl font-bold text-[#183b30]">No projects in this category yet</p>
          <button type="button" onClick={() => onFilter("all")} className="mt-3 text-sm font-semibold text-brand-700">Show all projects</button>
        </div>
      ) : null}
    </>
  );
}

export function PortfolioDetail() {
  const { slug = "" } = useParams();
  const item = useApiQuery<PortfolioItem>(["public", "portfolio", slug], `/public/portfolio/${encodeURIComponent(slug)}`);
  usePageMeta(item.data ? item.data.title : "Portfolio", item.data?.summary);

  return (
    <div className="bg-white text-ink">
      <QueryPanel query={item} skeleton="page">
        {(data) => (
          <>
            <section className="relative isolate flex min-h-[420px] items-end overflow-hidden bg-[#0d2924] sm:min-h-[570px]">
              <img src={imageFor(data)} alt={data.title} className="absolute inset-0 -z-20 h-full w-full object-cover" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#071f1a] via-[#071f1a]/55 to-[#071f1a]/10" />
              <div className="cs-container w-full pb-12 pt-28 sm:pb-16">
                <Link to="/portfolio" className="inline-flex items-center gap-2 text-xs font-bold text-white/75 transition hover:text-white"><ArrowLeft size={15} /> Back to portfolio</Link>
                <p className="mt-10 text-[11px] font-bold uppercase tracking-[.18em] text-emerald-200">{serviceName(data.service_type)}</p>
                <h1 className="mt-3 max-w-4xl font-display text-4xl font-extrabold leading-[1.02] tracking-[-.06em] text-white sm:text-6xl">
                  <LineByLineSlide text={data.title} />
                </h1>
                {data.summary && <p className="mt-5 max-w-2xl text-base leading-7 text-white/75">{data.summary}</p>}
              </div>
            </section>
            <article className="cs-container grid gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-20">
              <div className="max-w-3xl">
                <p className="cs-eyebrow">Project overview</p>
                {data.body ? <div className="mt-5 whitespace-pre-wrap text-sm leading-8 text-ink/80 sm:text-base">{data.body}</div> : <p className="mt-5 text-sm leading-7 text-muted">No further project details have been published.</p>}
              </div>
              <aside className="h-fit rounded-2xl bg-[#f4f7f5] p-6">
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">Project details</p>
                <div className="mt-5 border-b border-[#dfe8e2] pb-4">
                  <p className="text-xs text-muted">Service</p>
                  <p className="mt-1 font-semibold capitalize text-[#183b30]">{serviceName(data.service_type)}</p>
                </div>
                {data.created_at && <div className="pt-4"><p className="inline-flex items-center gap-2 text-xs text-muted"><CalendarDays size={14} /> Published</p><p className="mt-1 text-sm font-semibold text-[#183b30]">{new Date(data.created_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</p></div>}
              </aside>
            </article>
            <div className="cs-container pb-14">
              <Link to="/portfolio" className="inline-flex items-center gap-2 rounded-full border border-line px-5 py-3 text-sm font-bold text-[#183b30] transition hover:border-emerald-300 hover:bg-[#f4f7f5]"><ArrowLeft size={16} /> All projects</Link>
            </div>
          </>
        )}
      </QueryPanel>
    </div>
  );
}
