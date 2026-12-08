"use client";

import { motion, useReducedMotion } from "motion/react";
import "./line-by-line-slide.css";

type LineByLineSlideProps = {
  text: string;
  accentText?: string;
  className?: string;
  wordsPerLine?: number;
};

function makeLines(text: string, wordsPerLine: number): string[] {
  const explicitLines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (explicitLines.length > 1) return explicitLines;
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= wordsPerLine) return [words.join(" ")];
  const lines: string[] = [];
  for (let index = 0; index < words.length; index += wordsPerLine) {
    lines.push(words.slice(index, index + wordsPerLine).join(" "));
  }
  return lines;
}

export default function LineByLineSlide({
  text,
  accentText,
  className = "",
  wordsPerLine = 3,
}: LineByLineSlideProps) {
  const reduceMotion = useReducedMotion();
  const lines = makeLines(text, Math.max(1, wordsPerLine));
  const accent = accentText?.trim() ?? "";

  return (
    <span className={`line-by-line-slide ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="line-by-line-slide__visual">
        {lines.map((line, index) => {
          const accentWords = new Set(accent.split(/\\s+/).filter(Boolean));
          const content = line.split(/(\\s+)/).map((part, partIndex) => (
            accentWords.has(part) ? (
              <span key={partIndex} className="text-emerald-300">{part}</span>
            ) : part
          ));
          return (
            <motion.span
              key={`${index}-${line}`}
              className="line-by-line-slide__line"
              initial={reduceMotion ? false : { opacity: 0, x: -48 }}
              animate={{ opacity: 1, x: 0 }}
              transition={reduceMotion ? { duration: 0 } : {
                duration: 0.9,
                delay: index * 0.12,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              {content}
            </motion.span>
          );
        })}
      </span>
    </span>
  );
}
