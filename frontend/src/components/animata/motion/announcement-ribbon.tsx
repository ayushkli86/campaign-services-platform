import type { HTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { cn } from "../../../lib/utils";
import Marquee from "./marquee";

interface AnnouncementRibbonProps extends HTMLAttributes<HTMLDivElement> {
  message?: ReactNode;
  badge?: string | null;
  ctaText?: string | null;
  ctaHref?: string;
  repeat?: number;
  pauseOnHover?: boolean;
}

export default function AnnouncementRibbon({
  message,
  badge = "NEW",
  ctaText = "Learn more",
  ctaHref = "/announcements",
  repeat = 5,
  pauseOnHover = true,
  className,
  ...props
}: AnnouncementRibbonProps) {
  const content = message ?? (
    <span className="whitespace-nowrap px-12 font-display text-sm font-medium text-neutral-900">
      News and updates from our team <span aria-hidden>·</span>
    </span>
  );

  return (
    <div
      className={cn(
        "relative flex h-11 w-full items-center overflow-hidden border-b border-black/10 bg-[#ffcc00]",
        className,
      )}
      {...props}
    >
      {badge && (
        <div className="relative z-10 flex shrink-0 items-center self-stretch border-r border-black/10 bg-[#ffcc00] px-4">
          <span className="rounded-full bg-black/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-neutral-900">
            {badge}
          </span>
        </div>
      )}

      <div className="min-w-0 flex-1 overflow-hidden">
        <Marquee repeat={repeat} pauseOnHover={pauseOnHover} applyMask={false}>
          {content}
        </Marquee>
      </div>

      {ctaText && ctaHref && (
        <Link
          to={ctaHref}
          className="group relative z-10 flex shrink-0 items-center gap-1.5 self-stretch border-l border-black/10 bg-[#ffcc00] px-4 font-mono text-[10px] font-semibold uppercase tracking-widest text-neutral-800/70 transition-colors hover:text-neutral-900"
        >
          {ctaText}
          <ArrowRight size={13} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}