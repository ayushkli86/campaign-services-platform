import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Image as ImageIcon,
  Megaphone,
  MessageSquareText,
  Palette,
  PenTool,
  Search,
  Sparkles,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, Field, PageHeader } from "../components/ui";

const serviceVisuals: Record<string, { icon: LucideIcon; tone: string }> = {
  bulk_sms: { icon: MessageSquareText, tone: "bg-sky-50 text-sky-700 ring-sky-100" },
  video_editing: { icon: Video, tone: "bg-violet-50 text-violet-700 ring-violet-100" },
  graphic_design: { icon: Palette, tone: "bg-rose-50 text-rose-700 ring-rose-100" },
  photo_editing: { icon: ImageIcon, tone: "bg-amber-50 text-amber-700 ring-amber-100" },
  social_media: { icon: Megaphone, tone: "bg-emerald-50 text-emerald-700 ring-emerald-100" },
  advertising: { icon: Megaphone, tone: "bg-emerald-50 text-emerald-700 ring-emerald-100" },
  custom: { icon: PenTool, tone: "bg-slate-100 text-slate-600 ring-slate-200" },
};

function visualFor(type: string) {
  return serviceVisuals[type] ?? { icon: Sparkles, tone: "bg-slate-100 text-slate-600 ring-slate-200" };
}

export default function ClientServices() {
  const reduceMotion = useReducedMotion();
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const [search, setSearch] = useState("");

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Services"
        description="The live service catalogue. Select a service to submit a request."
      />
      <QueryPanel
        query={services}
        empty={
          <div className="cs-panel">
            <EmptyState title="No services are published" description="There are no services available right now." />
          </div>
        }
      >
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
              <div className="mb-6 flex flex-col gap-3 rounded-xl border border-line bg-white p-4 shadow-panel sm:flex-row sm:items-end sm:justify-between">
                <div className="w-full sm:w-72">
                  <Field label="Find a service">
                    <div className="relative">
                      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                      <input
                        className="cs-input pl-9"
                        placeholder="Search the catalogue"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </div>
                  </Field>
                </div>
                <p className="text-xs text-muted">
                  {rows.length} of {data.length} service{data.length === 1 ? "" : "s"}
                </p>
              </div>

              {rows.length === 0 ? (
                <div className="cs-panel">
                  <EmptyState
                    title="No matching services"
                    description="Try a different search term, or clear the search to see the full catalogue."
                    action={
                      <button className="cs-btn-secondary" type="button" onClick={() => setSearch("")}>
                        Clear search
                      </button>
                    }
                  />
                </div>
              ) : (
                <motion.div layout className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {rows.map((service) => {
                    const { icon: Icon, tone } = visualFor(service.type);
                    return (
                      <motion.article key={service.type} layout initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} whileHover={reduceMotion ? undefined : { y: -3 }} transition={{ duration: reduceMotion ? 0 : 0.22 }} className="cs-panel flex flex-col p-6 transition-all duration-200 hover:border-brand-300 hover:shadow-panel-hover">
                        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ring-1 ${tone}`}>
                          <Icon size={18} />
                        </span>
                        <h2 className="mt-3 font-display font-bold">{service.name}</h2>
                        <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{service.description}</p>
                        <Link
                          to={`/client/request-service?service=${encodeURIComponent(service.type)}&queue=${encodeURIComponent(service.queue_key)}`}
                          className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
                        >
                          Request this service
                          <ArrowRight size={14} />
                        </Link>
                      </motion.article>
                    );
                  })}
                </motion.div>
              )}
            </>
          );
        }}
      </QueryPanel>
    </>
  );
}
