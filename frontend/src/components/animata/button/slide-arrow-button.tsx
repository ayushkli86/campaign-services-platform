import type React from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "../../../lib/utils";

interface SlideArrowButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  text?: string;
  primaryColor?: string;
}

export default function SlideArrowButton({
  text = "Get Started",
  primaryColor = "#176b55",
  className = "",
  type = "button",
  ...props
}: SlideArrowButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "group/slide relative flex h-12 items-center rounded-full border border-line bg-white p-1 text-sm font-semibold text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-1 left-1 flex w-10 items-center justify-end rounded-full transition-all duration-200 ease-in-out group-hover/slide:w-[calc(100%-0.5rem)] group-focus-visible/slide:w-[calc(100%-0.5rem)] motion-reduce:transition-none"
        style={{ backgroundColor: primaryColor }}
      >
        <span className="mr-3 text-white">
          <ArrowRight className="size-4" />
        </span>
      </span>
      <span className="relative left-4 z-10 whitespace-nowrap px-8 text-ink transition-all duration-200 ease-in-out group-hover/slide:-left-3 group-hover/slide:text-white group-focus-visible/slide:-left-3 group-focus-visible/slide:text-white motion-reduce:transition-none">
        {text}
      </span>
    </button>
  );
}