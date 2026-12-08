import type React from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../../../lib/utils";

interface ShiningButtonProps extends Omit<React.ComponentProps<typeof Link>, "to"> {
  to: string;
  text?: string;
  className?: string;
}

export default function ShiningButton({
  to,
  text = "Explore services",
  className,
  ...props
}: ShiningButtonProps) {
  return (
    <Link
      to={to}
      className={cn(
        "group/shine relative inline-flex h-12 cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full bg-brand-600 px-6 text-sm font-semibold text-white outline-4 outline-offset-4 outline-brand-600/0 transition-colors duration-500 hover:bg-brand-700 hover:outline-brand-600 focus-visible:outline-brand-600 motion-reduce:transition-none",
        className,
      )}
      {...props}
    >
      {text}
      <ArrowRight className="size-4 transition-transform duration-700 ease-in-out group-hover/shine:translate-x-2 group-hover/shine:scale-125 motion-reduce:transition-none" />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 top-0 h-full w-12 rotate-[30deg] scale-y-150 bg-white/10 transition-[left] duration-700 ease-in-out group-hover/shine:left-[calc(100%+1rem)] motion-reduce:transition-none"
      />
    </Link>
  );
}