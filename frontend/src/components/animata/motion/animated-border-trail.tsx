import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../../lib/utils";
import "./animated-border-trail.css";

interface AnimatedTrailProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  duration?: string;
  contentClassName?: string;
  trailColor?: string;
  trailSize?: "sm" | "md" | "lg";
}

const sizes = {
  sm: 5,
  md: 10,
  lg: 20,
} as const;

export default function AnimatedBorderTrail({
  children,
  className,
  duration = "10s",
  trailColor = "purple",
  trailSize = "md",
  contentClassName,
  style,
  ...props
}: AnimatedTrailProps) {
  return (
    <div
      {...props}
      className={cn("animated-border-trail relative h-fit w-full overflow-hidden rounded-xl bg-[#e3eae6] p-px", className)}
      style={style}
    >
      <div
        aria-hidden
        className="animated-border-trail__glow absolute inset-0 h-full w-full"
        style={{
          animationDuration: duration,
          background: `conic-gradient(from var(--border-trail-angle) at 50% 50%, transparent ${100 - sizes[trailSize]}%, ${trailColor})`,
        }}
      />
      <div
        className={cn(
          "relative h-full w-full overflow-hidden rounded-[11px] bg-white text-ink",
          contentClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}