import { useApiQuery } from "../lib/query";
import type { Announcement } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, PageHeader, StatusBadge } from "../components/ui";
import { dateText } from "../lib/format";

export default function Announcements() {
  const items = useApiQuery<Announcement[]>(["public", "announcements"], "/public/announcements");
  return (
    <div className="cs-container py-14">
      <PageHeader eyebrow="Updates" title="Announcements" description="Published notices from the platform." />
      <QueryPanel query={items} empty={<EmptyState title="No announcements yet" description="Published announcements will appear here." />}>
        {(data) => (
          <div className="mx-auto grid max-w-4xl gap-4">
            {data.map((item) => (
              <article key={item.id} className="cs-panel p-6">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge value="published" />
                  <span className="text-xs text-muted">{dateText(item.published_at || item.created_at)}</span>
                </div>
                <h2 className="mt-3 font-display text-xl font-bold">{item.title}</h2>
                {item.body && <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted">{item.body}</p>}
              </article>
            ))}
          </div>
        )}
      </QueryPanel>
    </div>
  );
}
