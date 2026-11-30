import { Link, useParams } from "react-router-dom";
import { useApiQuery } from "../lib/query";
import type { ServiceItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, PageHeader } from "../components/ui";

const slugToType: Record<string, string> = {
  "bulk-sms": "bulk_sms",
  "video-editing": "video_editing",
  "social-media": "social_media",
  "photo-editing": "photo_editing",
  "graphic-design": "graphic_design",
  custom: "custom",
};

export default function Services() {
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  return (
    <div className="cs-container py-14">
      <PageHeader eyebrow="Services" title="What we can help with" description="Choose a service to see how requests are handled. All descriptions come from the live service catalogue." />
      <QueryPanel query={services} empty={<EmptyState title="No services are published" description="There are no services available at the moment." />}>
        {(data) => (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((service) => (
              <Link key={service.type} to={`/services/${service.type.replaceAll("_", "-")}`} className="cs-card-link">
                <h2 className="font-display text-lg font-bold">{service.name}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">{service.description}</p>
                <span className="mt-4 inline-block text-sm font-semibold text-brand-600">View service →</span>
              </Link>
            ))}
          </div>
        )}
      </QueryPanel>
    </div>
  );
}

export function ServiceDetail() {
  const { slug = "" } = useParams();
  const type = slugToType[slug] || slug.replaceAll("-", "_");
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const isSms = type === "bulk_sms";

  return (
    <div className="cs-container py-14">
      <QueryPanel query={services}>
        {(data) => {
          const service = data.find((item) => item.type === type);
          if (!service) {
            return (
              <EmptyState
                title="Service not found"
                description="This service is not published in the catalogue."
                action={<Link to="/services" className="cs-btn-secondary">Back to services</Link>}
              />
            );
          }
          return (
            <>
              <PageHeader
                eyebrow="Service"
                title={service.name}
                description={service.description}
                actions={<Link to="/login" className="cs-btn-primary">Sign in to request</Link>}
              />
              <div className="grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
                <div className="cs-panel p-6">
                  <h2 className="font-display text-lg font-bold">How to request this service</h2>
                  <ol className="mt-4 grid gap-3 text-sm text-muted">
                    <li>1. Sign in or create a client account.</li>
                    <li>2. Submit your requirements through the request form.</li>
                    <li>3. Review the quotation and approve it when you are ready.</li>
                    <li>4. Upload source files and collect approved deliverables from your portal.</li>
                  </ol>
                  {isSms && (
                    <div className="mt-5 border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                      <strong>No SMS has been sent.</strong> A bulk SMS request only prepares a campaign for administrator review. Sending is a separate, explicitly confirmed action.
                    </div>
                  )}
                </div>
                <div className="cs-panel h-fit p-6">
                  <h3 className="font-display font-bold">Related pages</h3>
                  <div className="mt-3 grid gap-2 text-sm text-brand-600">
                    <Link to="/pricing">Pricing approach</Link>
                    <Link to="/portfolio">Approved portfolio</Link>
                    <Link to="/contact">Ask a question</Link>
                  </div>
                </div>
              </div>
            </>
          );
        }}
      </QueryPanel>
    </div>
  );
}
