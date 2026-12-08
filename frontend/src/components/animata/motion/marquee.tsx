import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../../lib/utils";
import "./marquee.css";

interface MarqueeProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  repeat?: number;
  pauseOnHover?: boolean;
  applyMask?: boolean;
}

export default function Marquee({
  children,
  repeat = 5,
  pauseOnHover = true,
  applyMask = true,
  className,
  ...props
}: MarqueeProps) {
  const copies = Array.from({ length: Math.max(1, Math.floor(repeat)) });

  return (
    <div
      className={cn(
        "announcement-marquee relative flex w-full overflow-hidden",
        pauseOnHover && "[&:hover_.announcement-marquee__track]:[animation-play-state:paused]",
        applyMask && "[mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]",
        className,
      )}
      {...props}
    >
      <div className="announcement-marquee__track flex w-max shrink-0 items-center">
        {[0, 1].map((group) => (
          <div
            key={group}
            className="flex shrink-0 items-center"
            aria-hidden={group === 1}
          >
            {copies.map((_, index) => (
              <span className="shrink-0" key={index}>{children}</span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}