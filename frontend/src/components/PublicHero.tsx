"use client";

import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { animatedIcons } from "./animated-icons";
import { FloatingStatusCard } from "./animations/FloatingStatusCard";
import ShiningButton from "./animata/button/shining-button";
import BlurText from "./BlurText";
// @ts-expect-error React Bits provides this JS-CSS registry component as JSX.
import Threads from "./Threads.jsx";

type PublicHeroProps = {
  heading: string;
};

const entrance = {
  hidden: { y: 22 },
  visible: { y: 0, transition: { duration: 0.65, ease: "easeOut" as const } },
};

export default function PublicHero({ heading }: PublicHeroProps) {
  const reduceMotion = useReducedMotion();

  return (
    <section className="relative isolate overflow-hidden border-b border-[#e6ede7] bg-white/65 text-[#153b31]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <Threads
          color="#ffffff"
          lineCount={90}
          thickness={0.6}
          softness={1.3}
          amplitude={1.7}
          distance={0.4}
          waves={1.05}
          speed={0.6}
          split={0.04}
          fray={0.5}
          angle={25}
          taper={0.85}
          brightness={1.4}
          parting={0}
          enableMouseInteraction={true}
          fade={0}
          opacity={1}
          className="h-full w-full"
        />
      </div>
      <div aria-hidden="true" className="cs-grid-pattern pointer-events-none absolute inset-0 z-[1] opacity-10" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-32 bg-gradient-to-b from-white/45 to-transparent" />
      <div className="cs-container relative z-10 grid min-h-[650px] items-center gap-12 py-16 sm:py-20 lg:grid-cols-[.92fr_1.08fr] lg:gap-10 lg:py-24">
        <motion.div
          className="relative z-10 max-w-[620px]"
          initial={reduceMotion ? false : "hidden"}
          animate={reduceMotion ? undefined : "visible"}
          variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.12, delayChildren: 0.08 } } }}
        >
          <motion.div variants={entrance} className="inline-flex items-center gap-2.5 rounded-full border border-[#d9e7dd] bg-white/80 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[.19em] text-[#24634b] shadow-[0_5px_20px_rgba(18,60,53,.045)] backdrop-blur">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500/40 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-600" />
            </span>
            Campaigns · Content · Creative
          </motion.div>
          <motion.h1 variants={entrance} className="mt-7 max-w-[12ch] font-display text-[clamp(3.2rem,6.1vw,6.15rem)] font-[850] leading-[.94] tracking-normal text-[#123c35]">
            {reduceMotion ? heading : (
              <BlurText
                text={heading}
                className="w-full"
                animateBy="words"
                direction="bottom"
                effect="blur"
                blur={8}
                distance={12}
                delay={90}
                stepDuration={0.22}
                trigger="load"
              />
            )}
          </motion.h1>
          <motion.p variants={entrance} className="mt-7 max-w-[540px] text-base leading-8 text-[#52675e] sm:text-lg sm:leading-9">
            One creative partner for the ideas, campaigns and content that move your business forward — with a clear process from first brief to final delivery.
          </motion.p>
          <motion.div variants={entrance} className="mt-9 flex flex-col gap-3 sm:flex-row">
            <ShiningButton to="/services" text="Explore our services" className="h-[54px] px-7 text-sm shadow-[0_14px_32px_rgba(23,107,85,.2)]" />
            <Link to="/contact" className="cs-btn min-h-[54px] justify-center rounded-full border border-[#cbdad0] bg-white/85 px-7 text-sm font-bold text-[#214b3e] shadow-sm backdrop-blur transition hover:border-emerald-400 hover:bg-white">
              Start a project
              <animatedIcons.arrowUp size={16} isAnimated={!reduceMotion} />
            </Link>
          </motion.div>
          <motion.div variants={entrance} className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[#dce7df] pt-6 text-xs font-semibold text-[#5c7166]">
            <span className="inline-flex items-center gap-2"><animatedIcons.checklist size={15} isAnimated={!reduceMotion} className="text-emerald-700" /> Clear project direction</span>
            <span className="inline-flex items-center gap-2"><animatedIcons.checklist size={15} isAnimated={!reduceMotion} className="text-emerald-700" /> One connected team</span>
          </motion.div>
          <motion.div variants={entrance} className="mt-8 hidden items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-[#82938a] sm:flex">
            <span className="h-px w-8 bg-[#9eb9a8]" /> Scroll to explore <animatedIcons.arrowUp size={13} isAnimated={!reduceMotion} />
          </motion.div>
        </motion.div>

        <motion.div
          className="relative mx-auto w-full max-w-[660px] lg:ml-auto"
          initial={reduceMotion ? false : { y: 24, scale: .985 }}
          animate={reduceMotion ? undefined : { y: 0, scale: 1 }}
          transition={{ duration: .85, delay: .18, ease: [0.2, .75, .25, 1] }}
        >
          <div className="absolute -inset-5 -z-10 rounded-[38px] bg-gradient-to-br from-emerald-200/45 via-white/30 to-lime-100/50 blur-2xl" />
          <div className="relative overflow-hidden rounded-[30px] border border-white/90 bg-white/75 p-2.5 shadow-[0_28px_85px_rgba(18,60,53,.14)] ring-1 ring-[#dbe8de] backdrop-blur-sm sm:p-3.5">
            <div className="relative min-h-[390px] overflow-hidden rounded-[23px] bg-[#173c31] sm:min-h-[490px]">
              <img src="/images/photo-1521737711867-e3b97375f902.jpg" alt="Creative team collaborating around a table" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
              <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#09251f]/90 via-[#09251f]/12 to-[#09251f]/5" />
              <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/30 bg-[#0b3028]/55 px-3.5 py-2 text-[9px] font-extrabold uppercase tracking-[.17em] text-white backdrop-blur-md sm:left-7 sm:top-7">
                <span className="size-1.5 rounded-full bg-emerald-300" /> Ideas into action
              </div>
              <div className="absolute bottom-6 left-6 right-6 sm:bottom-8 sm:left-8 sm:right-8">
                <p className="text-[10px] font-bold uppercase tracking-[.2em] text-emerald-200">The work behind the message</p>
                <p className="mt-3 max-w-[440px] font-display text-3xl font-extrabold leading-[1.02] tracking-normal text-white sm:text-[2.8rem]">Make every detail move the story forward.</p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {["Strategy", "Production", "Delivery"].map((label) => (
                    <span key={label} className="rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-[10px] font-semibold text-white/90 backdrop-blur">{label}</span>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 p-1 pt-3 sm:gap-3 sm:p-2 sm:pt-4">
              <div className="flex items-center gap-3 rounded-2xl border border-[#e6eee8] bg-[#fbfdfb] p-3 sm:p-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#e9f3ec] text-[#27664e]"><animatedIcons.checklist size={17} isAnimated={!reduceMotion} /></span>
                <span><span className="block text-[10px] font-bold text-[#234b3d] sm:text-xs">Clear direction</span><span className="mt-0.5 block text-[9px] text-[#74857b] sm:text-[10px]">From brief to delivery</span></span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#e6eee8] bg-[#fbfdfb] p-3 sm:p-4">
                <span><span className="block text-[10px] font-bold text-[#234b3d] sm:text-xs">One team</span><span className="mt-0.5 block text-[9px] text-[#74857b] sm:text-[10px]">Connected expertise</span></span>
                <animatedIcons.arrowUp size={17} isAnimated={!reduceMotion} className="shrink-0 text-[#327657]" />
              </div>
            </div>
          </div>
          <FloatingStatusCard
            className="-left-4 top-[22%] sm:-left-8"
            icon={<animatedIcons.checklist size={16} isAnimated={!reduceMotion} />}
            eyebrow="Project flow"
            title="A clear next step"
            detail="Brief, review and delivery — kept connected."
          />
          <FloatingStatusCard
            className="-right-3 bottom-[23%] sm:-right-7"
            icon={<animatedIcons.arrowUp size={16} isAnimated={!reduceMotion} />}
            eyebrow="Creative output"
            title="Made to move forward"
            detail="Campaigns and content with a purpose."
          />
        </motion.div>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-700/20 to-transparent" />
    </section>
  );
}
