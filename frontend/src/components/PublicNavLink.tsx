import { motion, useReducedMotion } from "motion/react";
import { NavLink } from "react-router-dom";

type PublicNavLinkProps = {
  to: string;
  label: string;
  end?: boolean;
};

/** Accessible public navigation link with a shared, layout-animated active pill. */
export function PublicNavLink({ to, label, end = false }: PublicNavLinkProps) {
  const reduceMotion = useReducedMotion();

  return (
    <NavLink to={to} end={end} className="relative isolate rounded-lg px-3 py-2.5 text-[12px] font-bold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2">
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="public-nav-active"
              aria-hidden="true"
              className="absolute inset-0 -z-10 rounded-lg bg-brand-50/90"
              transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 430, damping: 34 }}
            />
          )}
          <span className={isActive ? "relative text-brand-800" : "relative text-muted hover:text-ink"}>
            {label}
          </span>
          {isActive && <motion.span layoutId="public-nav-underline" aria-hidden="true" className="absolute bottom-1 left-3 right-3 h-0.5 rounded-full bg-brand-500" transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 430, damping: 34 }} />}
        </>
      )}
    </NavLink>
  );
}