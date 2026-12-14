import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

type KineticCenterBuildProps = {
  phrases?: string[][];
  className?: string;
};

const DEFAULT_PHRASES = [
  ["One place", "to move", "work forward."],
  ["Requests", "to clear", "deliverables."],
  ["Every project", "in view", "and in motion."],
];

/** A restrained, reduced-motion-aware adaptation of Animata's kinetic center build. */
export default function KineticCenterBuild({
  phrases = DEFAULT_PHRASES,
  className = "",
}: KineticCenterBuildProps) {
  const reduceMotion = useReducedMotion();
  const [phraseIndex, setPhraseIndex] = useState(0);
  const phrase = phrases[phraseIndex % phrases.length] ?? DEFAULT_PHRASES[0];

  useEffect(() => {
    if (reduceMotion || phrases.length < 2) return;
    const interval = window.setInterval(() => {
      setPhraseIndex((current) => (current + 1) % phrases.length);
    }, 4600);
    return () => window.clearInterval(interval);
  }, [phrases.length, reduceMotion]);

  if (reduceMotion) {
    return (
      <h2 className={className}>
        {DEFAULT_PHRASES[0].map((word) => <span key={word} className="block">{word}</span>)}
      </h2>
    );
  }

  return (
    <div className={`relative flex min-h-[220px] items-center justify-center overflow-hidden text-center ${className}`} aria-live="off">
      <AnimatePresence mode="wait" initial={false}>
        <motion.h2
          key={phraseIndex}
          className="w-full font-display text-[clamp(2.35rem,3.4vw,4rem)] font-bold leading-[1.08] tracking-[-.055em]"
          initial="hidden"
          animate="visible"
          exit="exit"
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.16, delayChildren: 0.04 } },
            exit: { transition: { staggerChildren: 0.045, staggerDirection: -1 } },
          }}
        >
          {phrase.map((word, index) => (
            <motion.span
              key={`${phraseIndex}-${index}-${word}`}
              className={`block ${index === phrase.length - 1 ? "text-emerald-300" : "text-white"}`}
              variants={{
                hidden: { opacity: 0, y: 24, scale: 0.985, filter: "blur(5px)" },
                visible: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transition: { duration: 0.48, ease: [0.2, 0.8, 0.2, 1] } },
                exit: { opacity: 0, y: -10, filter: "blur(2px)", transition: { duration: 0.2, ease: [0.4, 0, 0.2, 1] } },
              }}
            >
              {word}
            </motion.span>
          ))}
        </motion.h2>
      </AnimatePresence>
    </div>
  );
}