import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { cn } from "../../lib/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 motion-safe:active:scale-[.98]",
  {
    variants: {
      variant: {
        primary:
          "bg-brand-600 text-white shadow-[0_5px_14px_rgba(23,107,85,.18)] hover:-translate-y-0.5 hover:bg-brand-700 hover:shadow-[0_9px_22px_rgba(23,107,85,.24)] active:translate-y-0 active:bg-brand-800",
        secondary:
          "border border-line bg-white text-ink shadow-sm hover:-translate-y-0.5 hover:border-brand-200 hover:bg-brand-50/60 hover:shadow-md active:translate-y-0",
        ghost: "text-brand-700 hover:bg-brand-50",
        danger: "bg-danger text-white shadow-sm hover:bg-red-800 hover:shadow-md active:bg-red-900",
        outline:
          "border border-brand-200 bg-transparent text-brand-800 hover:bg-brand-50/70 hover:border-brand-300",
        soft: "bg-brand-50 text-brand-800 hover:bg-brand-100/80",
      },
      size: {
        sm: "min-h-9 px-3 text-xs",
        md: "min-h-10 px-4 py-2.5",
        lg: "min-h-12 px-5 text-sm",
        xl: "min-h-12 w-full px-5 text-sm",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size }), className)}
        ref={ref}
        disabled={disabled || loading}
        {...props}
      >
        {loading && <LoaderCircle size={17} className="animate-spin" aria-hidden />}
        {children}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
