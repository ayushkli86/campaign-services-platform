import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Compass } from "lucide-react";
import { usePageMeta } from "../lib/pageMeta";
import { btnGhostDark, btnPrimaryDark } from "../components/PublicSections";
import ShiningButton from "../components/animata/button/shining-button";
import LineByLineSlide from "../components/animata/text/line-by-line-slide";

export default function NotFound() {
  usePageMeta("Page not found", "The page you are looking for does not exist or has moved.");
  return (
    <section className="relative isolate flex min-h-[70vh] items-center overflow-hidden bg-[#0d2924] text-white">
      <div aria-hidden className="absolute inset-0 -z-10 opacity-[.12]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.16) 1px, transparent 1px)", backgroundSize: "58px 58px" }} />
      <div aria-hidden className="absolute -right-40 -top-48 -z-10 h-[560px] w-[560px] rounded-full border border-emerald-100/10" />
      <div className="cs-container py-20">
        <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.2em] text-emerald-300"><Compass size={14} /> Error 404</p>
        <h1 className="mt-5 max-w-3xl font-display text-5xl font-extrabold leading-[.98] tracking-[-.065em] sm:text-7xl">
          <LineByLineSlide text="This page wandered off." accentText="wandered off." />
        </h1>
        <p className="mt-6 max-w-xl text-sm leading-7 text-white/65 sm:text-base sm:leading-8">
          The link may be broken or the page may have moved. Head back to the homepage or pick up from one of the places below.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link to="/" className={btnPrimaryDark}>Back to homepage <ArrowUpRight size={17} /></Link>
          <ShiningButton to="/services" />
          <Link to="/contact" className={btnGhostDark}>Contact us</Link>
        </div>
      </div>
    </section>
  );
}
