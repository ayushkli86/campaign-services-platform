import { useEffect } from "react";

const SITE = "Campaign Services";
const SITE_URL = "https://communicationportal.top";
const SHARE_IMAGE = `${SITE_URL}/share-card.png`;
const DEFAULT_DESCRIPTION =
  "Creative and communication services, managed through one organised client workspace.";

function setMeta(name: string, content: string, attr: "name" | "property" = "name") {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${name}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, name);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

/**
 * Sets the browser tab title and the page description (plus matching Open Graph
 * tags) for a public page. Pass undefined while data is still loading to keep
 * the previous values.
 */
export function usePageMeta(title: string | undefined, description?: string) {
  useEffect(() => {
    if (!title) return;
    const full = title === SITE ? SITE : `${title} | ${SITE}`;
    const text = (description || DEFAULT_DESCRIPTION).slice(0, 160);
    const canonicalUrl = `${SITE_URL}${window.location.pathname}`;
    document.title = full;
    setMeta("description", text);
    setMeta("og:title", full, "property");
    setMeta("og:description", text, "property");
    setMeta("og:type", "website", "property");
    setMeta("og:site_name", SITE, "property");
    setMeta("og:url", canonicalUrl, "property");
    setMeta("og:image", SHARE_IMAGE, "property");
    setMeta("og:image:width", "1200", "property");
    setMeta("og:image:height", "630", "property");
    setMeta("twitter:card", "summary_large_image");
    setMeta("twitter:title", full);
    setMeta("twitter:description", text);
    setMeta("twitter:image", SHARE_IMAGE);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;
  }, [title, description]);
}
