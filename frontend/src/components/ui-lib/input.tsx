import * as React from "react";
import { cn } from "../../lib/cn";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Optional leading icon element */
  startIcon?: React.ReactNode;
  /** Optional trailing element (e.g. password toggle) */
  endIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, startIcon, endIcon, ...props }, ref) => {
    if (!startIcon && !endIcon) {
      return (
        <input
          type={type}
          className={cn(
            "flex min-h-12 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink shadow-sm transition",
            "placeholder:text-muted/80",
            "hover:border-brand-200",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:border-brand-400",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/20",
            className,
          )}
          ref={ref}
          {...props}
        />
      );
    }

    return (
      <div className="relative">
        {startIcon && (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">
            {startIcon}
          </span>
        )}
        <input
          type={type}
          className={cn(
            "flex min-h-12 w-full rounded-xl border border-line bg-white py-2.5 text-sm text-ink shadow-sm transition",
            startIcon ? "pl-11" : "pl-3.5",
            endIcon ? "pr-12" : "pr-3.5",
            "placeholder:text-muted/80",
            "hover:border-brand-200",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:border-brand-400",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/20",
            className,
          )}
          ref={ref}
          {...props}
        />
        {endIcon && (
          <span className="absolute inset-y-0 right-2 flex items-center">{endIcon}</span>
        )}
      </div>
    );
  },
);
Input.displayName = "Input";
