import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowUpRight, Sparkles } from "lucide-react";
import ShiningButton from "./animata/button/shining-button";
import LineByLineSlide from "./animata/text/line-by-line-slide";

/**
 * Shared building blocks for public marketing pages, so every page uses the
 * same hero, section heading and closing call-to-action.
 */

const gridStyle = {
  backgroundImage:
    "linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.16) 1px, transparent 1px)",
  backgroundSize: "58px 58px",
};

export const reveal = {
  hidden: { y: 18 },
  visible: { y: 0, transition: { duration: 0.4, ease: "easeOut" as const } },
};

export const btnPrimaryDark =
  "cs-btn min-h-[52px] bg-emerald-300 px-6 text-sm font-bold text-[#092a23] shadow-[0_12px_35px_rgba(16,185,129,.18)] transition hover:-translate-y-0.5 hover:bg-emerald-200";
export const btnGhostDark =
  "cs-btn min-h-[52px] border border-white/20 bg-white/[.06] px-6 text-sm text-white backdrop-blur transition hover:bg-white/10";

export function PageHero({
  eyebrow,
  title,
  animationText,
  animationAccent,
  description,
  image,
  children,
  meta,
}: {
  eyebrow: string;
  title: ReactNode;
  /** Plain-text version used by the line-by-line title animation when title contains styled JSX. */
  animationText?: string;
  animationAccent?: string;
  description?: string;
  /** Optional faded photo behind the hero text. */
  image?: string;
  /** Buttons or other actions under the description. */
  children?: ReactNode;
  /** Small supporting row (chips, tools) under the actions. */
  meta?: ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden bg-[#0d2924] text-white">
      {image && <img src={image} alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-[.48]" />}
      {image && <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0d2924]/84 via-[#0d2924]/68 to-[#0d2924]/52" />}
      <div aria-hidden className="absolute inset-0 -z-10 opacity-[.12]" style={gridStyle} />
      <div aria-hidden className="absolute -right-40 -top-48 -z-10 h-[560px] w-[560px] rounded-full border border-emerald-100/10" />
      <div aria-hidden className="absolute -bottom-64 left-1/3 -z-10 h-[460px] w-[460px] rounded-full bg-emerald-400/10 blur-3xl" />
      <motion.div initial="hidden" animate="visible" variants={reveal} className="cs-container py-16 sm:py-20 lg:py-24">
        <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.2em] text-emerald-300"><Sparkles size={14} /> {eyebrow}</p>
        <h1 className="mt-5 max-w-3xl font-display text-5xl font-[850] leading-[.98] tracking-normal sm:text-7xl">
          {animationText ? (
            <LineByLineSlide text={animationText} accentText={animationAccent} />
          ) : typeof title === "string" ? (
            <LineByLineSlide text={title} />
          ) : title}
        </h1>
        {description && <p className="mt-6 max-w-xl text-sm leading-7 text-white/65 sm:text-base sm:leading-8">{description}</p>}
        {children && <div className="mt-9 flex flex-wrap gap-3">{children}</div>}
        {meta && <div className="mt-8">{meta}</div>}
      </motion.div>
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  center = false,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  center?: boolean;
  action?: ReactNode;
}) {
  return (
    <div data-reveal className={`flex flex-col gap-5 sm:flex-row sm:items-end ${center ? "mx-auto max-w-2xl text-center sm:justify-center" : "justify-between"}`}>
      <div className={center ? "" : "max-w-2xl"}>
        <p className="cs-eyebrow">{eyebrow}</p>
        <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-[-.06em] text-[#123c35] sm:text-5xl">{title}</h2>
        {description && <p className={`mt-4 text-sm leading-7 text-muted ${center ? "" : "max-w-xl"}`}>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function CtaBand({
  eyebrow = "Your next step",
  title,
  description,
  primary,
  secondary,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  primary: { to: string; label: string };
  secondary?: { to: string; label: string };
}) {
  return (
    <section className="relative isolate overflow-hidden bg-[#0d2924] text-white">
      <div aria-hidden className="absolute -right-24 -top-32 -z-10 h-[420px] w-[420px] rounded-full border border-emerald-100/10" />
      <div data-reveal className="cs-container flex flex-col items-start justify-between gap-8 py-16 sm:flex-row sm:items-center sm:py-20">
        <div className="max-w-2xl">
          <p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300">{eyebrow}</p>
          <h2 className="mt-4 font-display text-4xl font-extrabold leading-tight tracking-[-.06em] sm:text-5xl">{title}</h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-emerald-50/70">{description}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {primary.to === "/services" ? (
            <ShiningButton to={primary.to} text={primary.label} />
          ) : (
            <Link to={primary.to} className="cs-btn min-h-12 bg-emerald-300 px-6 text-sm font-bold text-[#092a23] hover:bg-emerald-200">{primary.label} <ArrowUpRight size={16} /></Link>
          )}
          {secondary && (secondary.to === "/services" ? (
            <ShiningButton to={secondary.to} text={secondary.label} />
          ) : (
            <Link to={secondary.to} className="cs-btn min-h-12 border border-white/25 bg-white/[.06] px-6 text-sm text-white hover:bg-white/10">{secondary.label}</Link>
          ))}
        </div>
      </div>
    </section>
  );
}
