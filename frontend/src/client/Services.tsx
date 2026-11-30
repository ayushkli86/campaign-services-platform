import { Link } from "react-router-dom";
import { useApiQuery } from "../lib/query";
import type { ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, PageHeader } from "../components/ui";

export default function ClientServices() {
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  return (
    <>
      <PageHeader eyebrow="Client portal" title="Services" description="The live service catalogue. Select a service to submit a request." />
      <QueryPanel query={services} empty={<EmptyState title="No services are published" description="There are no services available right now." />}>
        {(data) => (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((service) => (
              <div key={service.type} className="cs-panel p-5">
                <h2 className="font-display font-bold">{service.name}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">{service.description}</p>
                <Link
                  to={`/client/request-service?service=${encodeURIComponent(service.type)}&queue=${encodeURIComponent(service.queue_key)}`}
                  className="cs-btn-primary mt-4"
                >
                  Request service
                </Link>
              </div>
            ))}
          </div>
        )}
      </QueryPanel>
    </>
  );
}
