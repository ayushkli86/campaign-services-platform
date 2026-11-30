import { Link, useParams } from "react-router-dom";
import { useApiQuery } from "../lib/query";
import type { PortfolioItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, PageHeader } from "../components/ui";

export default function Portfolio() {
  const items = useApiQuery<PortfolioItem[]>(["public", "portfolio"], "/public/portfolio");
  return (
    <div className="cs-container py-14">
      <PageHeader eyebrow="Portfolio" title="Approved work" description="Only published projects are listed here." />
      <QueryPanel query={items} empty={<EmptyState title="No portfolio projects yet" description="There is no published work to display right now." />}>
        {(data) => (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((item) => (
              <Link key={item.id} to={`/portfolio/${item.slug}`} className="cs-card-link">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">{item.service_type.replaceAll("_", " ")}</p>
                <h2 className="mt-2 font-display text-lg font-bold">{item.title}</h2>
                {item.summary && <p className="mt-2 line-clamp-3 text-sm text-muted">{item.summary}</p>}
                <span className="mt-4 inline-block text-sm font-semibold text-brand-600">View project →</span>
              </Link>
            ))}
          </div>
        )}
      </QueryPanel>
    </div>
  );
}

export function PortfolioDetail() {
  const { slug = "" } = useParams();
  const item = useApiQuery<PortfolioItem>(["public", "portfolio", slug], `/public/portfolio/${encodeURIComponent(slug)}`);
  return (
    <div className="cs-container py-14">
      <QueryPanel query={item}>
        {(data) => (
          <article className="mx-auto max-w-3xl">
            <Link to="/portfolio" className="text-sm font-semibold text-brand-600">← Back to portfolio</Link>
            <p className="cs-eyebrow mt-6">{data.service_type.replaceAll("_", " ")}</p>
            <h1 className="mt-2 font-display text-3xl font-bold">{data.title}</h1>
            {data.summary && <p className="mt-4 text-lg text-muted">{data.summary}</p>}
            {data.body && <div className="mt-8 whitespace-pre-wrap text-sm leading-7 text-ink">{data.body}</div>}
            {!data.body && <p className="mt-8 text-sm text-muted">No further project details have been published.</p>}
          </article>
        )}
      </QueryPanel>
    </div>
  );
}
