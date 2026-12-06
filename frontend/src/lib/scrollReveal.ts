import { useEffect } from "react";

/**
 * Powers the CSS in index.css for [data-reveal] / [data-stagger] and lazy-image fade-in.
 *
 *  - data-reveal:  the element itself rises in when scrolled into view.
 *  - data-stagger: each direct child rises in, one after another.
 *
 * It also watches the DOM, so content that appears after an API response or a
 * route change is picked up automatically. Everything degrades to "visible" if
 * IntersectionObserver is unavailable, and the CSS only hides content when the
 * visitor has not asked for reduced motion.
 */
export function useScrollReveal(rootId = "main-content") {
  useEffect(() => {
    const root = document.getElementById(rootId);
    if (!root) return;
    // Opt this layout in to image fade-in (scoped so other layouts are unaffected).
    root.classList.add("cs-reveal-on");

    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                entry.target.classList.add("is-visible");
                io?.unobserve(entry.target);
              }
            },
            { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
          );

    const markImages = () => {
      root.querySelectorAll<HTMLImageElement>('img[loading="lazy"]:not(.is-loaded)').forEach((img) => {
        if (img.complete) img.classList.add("is-loaded");
      });
    };

    // Tracked per effect run (not on the DOM), so a re-run of this effect, such as
    // React StrictMode's dev double-invoke, re-observes elements with the fresh observer.
    const bound = new WeakSet<Element>();
    const prime = () => {
      root.querySelectorAll<HTMLElement>("[data-reveal],[data-stagger]").forEach((el) => {
        if (bound.has(el)) return;
        bound.add(el);
        if (el.hasAttribute("data-stagger")) {
          Array.from(el.children).forEach((child, index) => {
            (child as HTMLElement).style.setProperty("--i", String(Math.min(index, 8)));
          });
        }
        if (io) io.observe(el);
        else el.classList.add("is-visible");
      });
      markImages();
    };

    // load/error do not bubble, so listen in the capture phase.
    const onImage = (event: Event) => {
      if (event.target instanceof HTMLImageElement) event.target.classList.add("is-loaded");
    };
    document.addEventListener("load", onImage, true);
    document.addEventListener("error", onImage, true);

    const mutations = new MutationObserver(prime);
    mutations.observe(root, { childList: true, subtree: true });
    prime();

    // Safety net: never leave an image invisible if its load event was missed.
    const safety = window.setTimeout(() => {
      root.querySelectorAll<HTMLImageElement>("img:not(.is-loaded)").forEach((img) => img.classList.add("is-loaded"));
    }, 6000);

    return () => {
      root.classList.remove("cs-reveal-on");
      window.clearTimeout(safety);
      document.removeEventListener("load", onImage, true);
      document.removeEventListener("error", onImage, true);
      mutations.disconnect();
      io?.disconnect();
    };
  }, [rootId]);
}
