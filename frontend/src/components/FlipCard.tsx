import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowUpRight, RotateCw } from "lucide-react";
import { cn } from "../lib/utils";
import "./flip-card.css";

type FlipCardProps = {
  front: ReactNode;
  back: ReactNode;
  className?: string;
  backLabel?: string;
};

/** Accessible, touch-friendly flip card with a hover affordance on pointer devices. */
export default function FlipCard({ front, back, className, backLabel = "View project" }: FlipCardProps) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div
      className={cn("portfolio-flip-card group/card", flipped && "is-flipped", className)}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setFlipped(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setFlipped(false);
      }}
    >
      <div className="portfolio-flip-card__inner">
        <div className="portfolio-flip-card__face portfolio-flip-card__front" aria-hidden={flipped} inert={flipped}>
          {front}
          <button
            type="button"
            className="portfolio-flip-card__toggle"
            onClick={() => setFlipped(true)}
            aria-label="Show project details"
            aria-pressed={flipped}
            tabIndex={flipped ? -1 : 0}
          >
            <span>Details</span><RotateCw size={14} />
          </button>
        </div>
        <div className="portfolio-flip-card__face portfolio-flip-card__back" aria-hidden={!flipped} inert={!flipped}>
          {back}
          <button
            type="button"
            className="portfolio-flip-card__back-toggle"
            onClick={() => setFlipped(false)}
            aria-label="Return to project image"
            tabIndex={flipped ? 0 : -1}
          >
            <ArrowLeft size={15} /> Back
          </button>
          <span className="portfolio-flip-card__back-link" aria-hidden="true">{backLabel} <ArrowUpRight size={15} /></span>
        </div>
      </div>
    </div>
  );
}