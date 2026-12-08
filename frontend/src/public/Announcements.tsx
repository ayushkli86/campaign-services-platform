import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays } from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { Announcement } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { usePageMeta } from "../lib/pageMeta";
import { EmptyState } from "../components/ui";
import { CtaBand, PageHero } from "../components/PublicSections";
import { dateText } from "../lib/format";
import AnnouncementRibbon from "../components/animata/motion/announcement-ribbon";
import AnimatedBorderTrail from "../components/animata/motion/animated-border-trail";

export default function Announcements() {
  usePageMeta("News and updates", "Published notices and announcements from the team.");
  const items = useApiQuery<Announcement[]>(["public", "announcements"], "/public/announcements");
  return (
    <div className="overflow-hidden bg-white text-ink">
      <PageHero
        eyebrow="Newsroom"
        title={<>News and <span className="text-emerald-300">updates.</span></>}
        animationText="News and updates."
        animationAccent="updates."
        image="/images/photo-1521737711867-e3b97375f902.jpg"
        description="Published notices and announcements from the team."
      />

      {items.data?.[0] && (
        <AnnouncementRibbon
          message={(
            <span className="whitespace-nowrap px-12 text-sm font-medium text-neutral-900">
              {items.data[0].title}
              {items.data[0].body && <span className="ml-3 font-normal">— {items.data[0].body}</span>}
              <span aria-hidden className="ml-8">·</span>
            </span>
          )}
          badge="LATEST"
          ctaText="Contact us"
          ctaHref="/contact"
          aria-label={`Latest announcement: ${items.data[0].title}`}
        />
      )}

      <section className="cs-container py-16 sm:py-24">
        <QueryPanel query={items} skeleton="list" empty={<EmptyState title="No announcements yet" description="Published announcements will appear here." />}>
          {(data) => (
            <div className="mx-auto max-w-3xl">
              <ol data-stagger className="relative space-y-6 border-l border-line pl-6 sm:pl-10">
                {data.map((item, index) => (
                  <li key={item.id} className="relative">
                    <span aria-hidden className={`absolute -left-[31px] top-7 h-3 w-3 rounded-full border-2 border-white sm:-left-[47px] ${index === 0 ? "bg-emerald-500 ring-4 ring-emerald-100" : "bg-brand-300"}`} />
                    {index === 0 ? (
                      <AnimatedBorderTrail duration="12s" trailColor="#368b6b" trailSize="sm">
                        <article className="rounded-[19px] bg-white p-6 shadow-[0_3px_14px_rgba(18,60,53,.045)] sm:p-8">
                          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">
                            <CalendarDays size={13} /> {dateText(item.published_at || item.created_at)}
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] tracking-[.12em] text-emerald-800">Latest</span>
                          </p>
                          <h2 className="mt-3 font-display text-2xl font-extrabold leading-snug tracking-[-.04em] text-[#183b30]">{item.title}</h2>
                          {item.body && <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted">{item.body}</p>}
                        </article>
                      </AnimatedBorderTrail>
                    ) : (
                      <article className="rounded-[20px] border border-line bg-white p-6 shadow-[0_3px_14px_rgba(18,60,53,.045)] sm:p-8">
                      <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.14em] text-emerald-700">
                        <CalendarDays size={13} /> {dateText(item.published_at || item.created_at)}
                      </p>
                      <h2 className="mt-3 font-display text-2xl font-extrabold leading-snug tracking-[-.04em] text-[#183b30]">{item.title}</h2>
                      {item.body && <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted">{item.body}</p>}
                      </article>
                    )}
                  </li>
                ))}
              </ol>
              <div className="mt-10 pl-6 sm:pl-10">
                <Link to="/contact" className="cs-link-arrow inline-flex items-center gap-2 text-sm font-bold text-brand-700">Questions about an update? Contact us <ArrowRight size={16} /></Link>
              </div>
            </div>
          )}
        </QueryPanel>
      </section>

      <CtaBand
        title="Have something worth making?"
        description="Tell us what you are working towards and we will help get the right work moving."
        primary={{ to: "/services", label: "Explore services" }}
        secondary={{ to: "/contact", label: "Contact us" }}
      />
    </div>
  );
}
