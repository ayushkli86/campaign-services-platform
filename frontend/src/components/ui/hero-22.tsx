"use client";

import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Megaphone,
  Palette,
  ShieldCheck,
} from "lucide-react";
import { motion, type Variants } from "motion/react";
import ShiningButton from "../animata/button/shining-button";

interface Hero22Props {
  heading?: string;
  description?: string;
  primaryCtaLabel?: string;
  primaryCtaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  backgroundImage?: string;
  reducedMotion?: boolean;
}

const sectionVariants: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.13, delayChildren: 0.08 } },
};

const copyVariants: Variants = {
  hidden: { opacity: 0, y: 18, filter: "blur(5px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.65, ease: "easeOut" },
  },
};

const imageVariants: Variants = {
  hidden: { opacity: 0, scale: 0.97, y: 16 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] },
  },
};

const proofItems = [
  { icon: Megaphone, title: "Campaigns", detail: "Reach the right people" },
  { icon: Palette, title: "Creative", detail: "Make the message memorable" },
  { icon: ShieldCheck, title: "Clear process", detail: "Review at every step" },
];

export default function Hero22({
  heading = "Make your next move matter.",
  description = "Campaigns, content and creative production — brought together by one team, with a clear plan from the first brief to final delivery.",
  primaryCtaLabel = "Explore services",
  primaryCtaHref = "/services",
  secondaryCtaLabel = "Talk to our team",
  secondaryCtaHref = "/contact",
  backgroundImage = "/images/photo-1552664730-d307ca884978.jpg",
  reducedMotion = false,
}: Hero22Props) {
  return (
    <section className="relative isolate overflow-hidden bg-[#f5faf7] text-[#153b31]">
      <div aria-hidden className="pointer-events-none absolute -right-36 -top-44 h-[520px] w-[520px] rounded-full border border-emerald-900/[.07]" />
      <div aria-hidden className="pointer-events-none absolute -right-10 -top-20 h-[360px] w-[360px] rounded-full border border-emerald-900/[.07]" />
      <motion.div
        className="cs-container relative grid min-h-[610px] items-center gap-12 py-14 sm:py-16 lg:grid-cols-[.92fr_1.08fr] lg:gap-14 lg:py-20"
        initial={reducedMotion ? false : "hidden"}
        animate={reducedMotion ? undefined : "visible"}
        variants={sectionVariants}
      >
        <div className="relative z-10 max-w-2xl">
          <motion.div variants={copyVariants} className="inline-flex items-center gap-2 rounded-full border border-emerald-800/10 bg-white/85 px-4 py-2 text-[10px] font-bold uppercase tracking-[.17em] text-emerald-800 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Creative work. Clear process.
          </motion.div>
          <motion.h1 variants={copyVariants} className="mt-7 max-w-[13ch] font-display text-[clamp(3.1rem,5.8vw,5.5rem)] font-[850] leading-[.98] tracking-normal text-[#123c35]">
            {heading}
          </motion.h1>
          <motion.p variants={copyVariants} className="mt-6 max-w-xl text-base leading-8 text-[#52675e] sm:text-lg">
            {description}
          </motion.p>
          <motion.div variants={copyVariants} className="mt-8 flex flex-wrap gap-3">
            {primaryCtaHref === "/services" ? (
              <ShiningButton to={primaryCtaHref} text={primaryCtaLabel} className="h-[52px] shadow-[0_12px_30px_rgba(23,107,85,.18)]" />
            ) : (
              <Link to={primaryCtaHref} className="cs-btn-primary min-h-[52px] px-6 text-sm shadow-[0_12px_30px_rgba(23,107,85,.18)]">
                {primaryCtaLabel}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
            <Link to={secondaryCtaHref} className="cs-btn min-h-[52px] border border-[#cbdad1] bg-white/90 px-6 text-sm font-semibold text-[#214b3e] shadow-sm transition hover:border-emerald-300 hover:bg-white">
              {secondaryCtaLabel}
            </Link>
          </motion.div>
          <motion.div variants={copyVariants} className="mt-9 grid gap-4 border-t border-emerald-900/10 pt-6 sm:grid-cols-3 sm:gap-3">
            {proofItems.map(({ icon: Icon, title, detail }) => (
              <div key={title} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#e5f1e9] text-emerald-800">
                  <Icon size={15} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-xs font-bold text-[#183b30]">{title}</span>
                  <span className="mt-1 block text-[10px] leading-4 text-[#6a7d73]">{detail}</span>
                </span>
              </div>
            ))}
          </motion.div>
        </div>

        <motion.div variants={imageVariants} className="relative mx-auto w-full max-w-[650px] lg:ml-auto">
          <div className="relative rounded-[28px] border border-white bg-white/90 p-2.5 shadow-[0_28px_80px_rgba(18,60,53,.14)] ring-1 ring-[#dce9e1] sm:p-3.5">
            <div className="relative h-[300px] overflow-hidden rounded-[21px] bg-[#dcebe2] sm:h-[390px]">
              <img src={backgroundImage} alt="Creative team collaborating on a campaign strategy" className="h-full w-full object-cover" fetchPriority="high" />
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#092a23]/85 via-[#092a23]/5 to-transparent" />
              <div className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/40 bg-[#0d2924]/65 px-3 py-2 text-[10px] font-bold uppercase tracking-[.13em] text-white shadow-lg backdrop-blur-md sm:left-6 sm:top-6">
                <BadgeCheck size={13} className="text-emerald-300" />
                From idea to impact
              </div>
              <div className="absolute bottom-5 left-5 right-5 sm:bottom-7 sm:left-7 sm:right-7">
                <p className="max-w-md font-display text-2xl font-extrabold leading-tight tracking-[-.045em] text-white sm:text-4xl">Good ideas deserve great execution.</p>
                <p className="mt-2 text-xs font-medium text-white/80 sm:text-sm">Campaigns · Content · Creative production</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 p-1 pt-3 sm:gap-3 sm:p-2 sm:pt-4">
              {["Strategy", "Production", "Delivery"].map((item) => (
                <div key={item} className="flex items-center justify-center rounded-xl border border-[#e7eee9] bg-[#f7faf8] px-2 py-3 text-[10px] font-semibold text-[#3c6253] sm:text-xs">
                  {item}
                </div>
              ))}
            </div>
          </div>
          <div className="absolute -bottom-4 -left-2 hidden items-center gap-3 rounded-2xl border border-[#e2ece5] bg-white p-3.5 shadow-[0_16px_40px_rgba(18,60,53,.13)] sm:flex sm:-left-5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[#e5f2e9] text-emerald-800"><BadgeCheck size={18} /></span>
            <span><span className="block text-[10px] font-bold uppercase tracking-[.12em] text-emerald-700">Project workspace</span><span className="mt-0.5 block text-xs font-semibold text-[#234a3d]">One clear place to follow progress</span></span>
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}
