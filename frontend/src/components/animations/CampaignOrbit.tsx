import { motion, useReducedMotion } from "motion/react";

/** Quiet orbit motif that adds depth without competing with hero copy. */
export function CampaignOrbit() {
  const reduceMotion = useReducedMotion();
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-8 hidden h-40 w-40 items-center justify-center lg:flex xl:-right-8 xl:-top-12">
      <div className="absolute inset-3 rounded-full border border-emerald-200/20" />
      <div className="absolute inset-7 rounded-full border border-dashed border-emerald-200/20" />
      <motion.div
        className="absolute inset-0"
        animate={reduceMotion ? undefined : { rotate: 360 }}
        transition={{ duration: 28, repeat: Infinity, ease: "linear" }}
      >
        <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-emerald-300 shadow-[0_0_18px_rgba(110,231,183,.8)]" />
        <span className="absolute bottom-4 right-2 h-1.5 w-1.5 rounded-full bg-lime-200 shadow-[0_0_12px_rgba(217,249,157,.8)]" />
      </motion.div>
      <motion.div
        className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-100/25 bg-white/[.08] text-emerald-100 shadow-[0_12px_45px_rgba(0,0,0,.2)] backdrop-blur-md"
        animate={reduceMotion ? undefined : { y: [0, -5, 0], scale: [1, 1.025, 1] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M4 17.5 9 12l3 2.5 7-8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 6.5H19V11.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="5" cy="6" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      </motion.div>
    </div>
  );
}
