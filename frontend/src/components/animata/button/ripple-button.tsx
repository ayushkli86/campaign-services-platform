import { useCallback, useRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { cn } from "../../../lib/utils";
import "./ripple-button.css";

interface RippleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

export default function RippleButton({ children, className, onMouseEnter, onMouseLeave, onMouseMove, ...props }: RippleButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rippleRef = useRef<HTMLSpanElement>(null);
  const activeRef = useRef(false);

  const positionRipple = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    const button = buttonRef.current;
    const ripple = rippleRef.current;
    if (!button || !ripple) return;
    const rect = button.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2;
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
  }, []);

  const handleMouseEnter = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    onMouseEnter?.(event);
    if (event.target !== event.currentTarget || activeRef.current) return;
    activeRef.current = true;
    const ripple = rippleRef.current;
    if (!ripple) return;
    positionRipple(event);
    ripple.classList.remove("ripple-leave");
    ripple.classList.add("ripple-enter");
  }, [onMouseEnter, positionRipple]);

  const handleMouseLeave = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    onMouseLeave?.(event);
    if (event.target !== event.currentTarget) return;
    activeRef.current = false;
    const ripple = rippleRef.current;
    if (!ripple) return;
    positionRipple(event);
    ripple.classList.remove("ripple-enter");
    ripple.classList.add("ripple-leave");
    const finish = () => {
      ripple.classList.remove("ripple-leave");
      ripple.removeEventListener("animationend", finish);
    };
    ripple.addEventListener("animationend", finish);
  }, [onMouseLeave, positionRipple]);

  const handleMouseMove = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    onMouseMove?.(event);
    if (activeRef.current) positionRipple(event);
  }, [onMouseMove, positionRipple]);

  return (
    <button
      {...props}
      ref={buttonRef}
      type={props.type ?? "button"}
      className={cn("animata-ripple-button relative flex h-11 items-center justify-center overflow-hidden rounded-full bg-brand-600 px-5 text-sm font-semibold text-white transition-colors duration-300 hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2", className)}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onMouseMove={handleMouseMove}
    >
      <span className="relative z-[2]">{children}</span>
      <span ref={rippleRef} className="ripple" aria-hidden="true" />
    </button>
  );
}