import { useEffect, useRef, useState, type ElementType, type MouseEvent, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from "motion/react";
import { useScrollReveal } from "../lib/scrollReveal";
import {
  ArrowUp,
  BarChart3,
  CheckCircle2,
  MapPin,
  Mail,
  Menu,
  Paperclip,
  Phone,
  Search,
  X,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { HIDDEN_ADMIN_PATH } from "../lib/adminPath";
import { useApiQuery } from "../lib/query";
import { relativeTime } from "../lib/format";
import type { AppNotification, PublicSettings, Role } from "../lib/types";
import { LoadingState } from "./ui";
import { PushNotificationSettings } from "./PushNotificationSettings";
import { LanguageSwitcher } from "../lib/language";
import { PublicNavLink } from "./PublicNavLink";
import ActionSearchBar, { type CommandItem } from "./kokonutui/action-search-bar";
import SlideArrowButton from "./animata/button/slide-arrow-button";
import RippleButton from "./animata/button/ripple-button";
import { animatedIcons } from "./animated-icons";
import CampaignLogo from "./CampaignLogo";

function Brand({ to = "/", inverse = false }: { to?: string; inverse?: boolean }) {
  return (
    <Link to={to} className="group inline-flex items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
      <CampaignLogo height={42} theme={inverse ? "dark" : "light"} className="transition-transform duration-300 group-hover:scale-[1.02]" />
    </Link>
  );
}

const publicNav = [
  { to: "/", label: "Home", end: true },
  { to: "/services", label: "Services" },
  { to: "/portfolio", label: "Portfolio" },
  { to: "/announcements", label: "Announcements" },
  { to: "/pricing", label: "Pricing" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
];

/** Thin reading-progress bar plus a back-to-top button that appears after scrolling. */
function ScrollAids() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 28, mass: 0.3 });
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 700);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const toTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };
  return (
    <>
      <motion.div aria-hidden style={{ scaleX }} className="fixed inset-x-0 top-0 z-[60] h-[3px] origin-left bg-gradient-to-r from-emerald-400 to-brand-500" />
      <AnimatePresence>
        {show && (
          <motion.button
            type="button"
            aria-label="Back to top"
            initial={{ opacity: 0, y: 14, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.9 }}
            transition={{ duration: 0.22 }}
            onClick={toTop}
            className="fixed bottom-6 right-5 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-brand-700 shadow-pop transition-colors hover:bg-brand-50 sm:right-8"
          >
            <ArrowUp size={18} />
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
}

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthPage = ["/login", "/signup", "/register", "/reset-password", "/verify-email"].includes(location.pathname);
  const { user } = useAuth();
  const reduceMotion = useReducedMotion();
  const publicMenuRef = useRef<HTMLElement>(null);
  const publicMenuTriggerRef = useRef<HTMLButtonElement>(null);
  useScrollReveal();
  useEffect(() => {
    if (!open) return;
    const menu = publicMenuRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getFocusable = () =>
      Array.from(menu?.querySelectorAll<HTMLElement>(focusableSelector) ?? []).filter(
        (element) => element.getClientRects().length > 0,
      );
    menu?.querySelector<HTMLElement>('a[href], button:not([disabled])')?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        menu?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !menu?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !menu?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (publicMenuTriggerRef.current?.getClientRects().length) publicMenuTriggerRef.current.focus();
    };
  }, [open]);
  useEffect(() => setOpen(false), [location.pathname]);
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");
  const home = user?.role === "client" ? "/client/dashboard" : "/admin/dashboard";

  return (
    <div className={isAuthPage ? "min-h-[100svh] bg-[#f6f7f4]" : "flex min-h-screen flex-col bg-white"}>
      <a href="#main-content" className="sr-only z-50 rounded-lg bg-white px-4 py-2 text-sm font-bold text-brand-800 shadow-pop focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to main content</a>
      {!isAuthPage && <ScrollAids />}
      {!isAuthPage && <header className="sticky top-0 z-40 border-b border-line/80 bg-white/90 shadow-[0_3px_18px_rgba(18,60,53,.045)] backdrop-blur-2xl">
        <div className="cs-container flex h-[76px] items-center justify-between gap-4">
          <Brand />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {publicNav.map((item) => (
              <PublicNavLink key={item.to} to={item.to} end={item.end} label={item.label} />
            ))}
          </nav>
          <div className="hidden items-center gap-2 lg:flex">
            <LanguageSwitcher compact />
            {user ? (
              <Link className="cs-btn-primary min-h-11 px-5" to={home}>Open workspace <span aria-hidden>↗</span></Link>
            ) : (
              <>
                <RippleButton onClick={() => navigate("/login")}>Sign in</RippleButton>
                <SlideArrowButton text="Get started" className="min-h-11" onClick={() => navigate("/signup")} />
              </>
            )}
          </div>
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-line text-ink transition hover:border-brand-200 hover:bg-brand-50 lg:hidden"
            ref={publicMenuTriggerRef}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="public-mobile-navigation"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key="mobile-menu" initial={reduceMotion ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduceMotion ? undefined : { height: 0, opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.24, ease: "easeOut" }} className="overflow-hidden lg:hidden">
              <nav ref={publicMenuRef} id="public-mobile-navigation" className="border-t border-line bg-white px-5 py-4 shadow-panel lg:hidden" aria-label="Mobile navigation">
            <div className="grid gap-1">
              {publicNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) => `rounded-xl px-3 py-3 text-sm font-semibold transition-colors ${isActive ? "bg-brand-50 text-brand-700" : "text-muted hover:bg-canvas"}`}
                >
                  {item.label}
                </NavLink>
              ))}
              {user ? (
                <Link className="cs-btn-primary mt-2 min-h-12" to={home} onClick={() => setOpen(false)}>Open workspace <ArrowUp size={15} /></Link>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <RippleButton className="min-h-12" onClick={() => { setOpen(false); navigate("/login"); }}>Sign in</RippleButton>
                  <SlideArrowButton text="Get started" className="min-h-12 w-full justify-center" onClick={() => { setOpen(false); navigate("/signup"); }} />
                </div>
              )}
              <div className="mt-3 flex justify-end"><LanguageSwitcher /></div>
            </div>
          </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>}
      {isAuthPage && <div className="fixed right-4 top-4 z-50"><LanguageSwitcher /></div>}
      <main id="main-content" tabIndex={-1} className={isAuthPage ? "min-h-[100svh] outline-none" : "flex-1 outline-none"}>
        <motion.div key={location.pathname} initial={isAuthPage ? false : { y: 8 }} animate={isAuthPage ? undefined : { y: 0 }} transition={{ duration: 0.28, ease: "easeOut" }}>
          <Outlet />
        </motion.div>
      </main>
      {!isAuthPage && <footer className="border-t border-line bg-canvas">
        <div className="cs-container grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Brand />
            <p className="mt-4 max-w-xs text-sm leading-7 text-muted">{settings.data?.tagline || "Digital services, delivered with care."}</p>
          </div>
          <div>
            <p className="cs-label">Explore</p>
            <div className="grid gap-1 text-sm text-muted">
              <Link to="/services">Services</Link>
              <Link to="/portfolio">Portfolio</Link>
              <Link to="/announcements">Announcements</Link>
              <Link to="/pricing">Pricing</Link>
            </div>
          </div>
          <div>
            <p className="cs-label">Legal</p>
            <div className="grid gap-1 text-sm text-muted">
              <Link to="/privacy-policy">Privacy policy</Link>
              <Link to="/terms-and-conditions">Terms and conditions</Link>
            </div>
          </div>
          <div>
            <p className="cs-label">Contact</p>
            <div className="grid gap-2 text-sm text-muted">
              {settings.data?.business_email && (
                <span className="inline-flex items-center gap-2"><Mail size={14} /> {settings.data.business_email}</span>
              )}
              {settings.data?.business_phone && (
                <span className="inline-flex items-center gap-2"><Phone size={14} /> {settings.data.business_phone}</span>
              )}
              {settings.data?.business_address && (
                <span className="inline-flex items-start gap-2"><MapPin size={14} className="mt-0.5 shrink-0" /> {settings.data.business_address}</span>
              )}
              {!settings.data?.business_email && !settings.data?.business_phone && !settings.data?.business_address && (
                <span>Use the contact form to reach the team.</span>
              )}
            </div>
          </div>
        </div>
        <div className="border-t border-line py-4 text-center text-xs text-muted">
          {settings.data?.business_name || "Campaign Services"} · All rights reserved
        </div>
      </footer>}
    </div>
  );
}

type NavItem = { to: string; label: string; icon: ElementType; roles?: Role[]; group?: string };

const clientNav: NavItem[] = [
  { to: "/client/dashboard", label: "Dashboard", icon: animatedIcons.dashboard, group: "Workspace" },
  { to: "/client/projects", label: "Projects", icon: animatedIcons.folder, group: "Workspace" },
  { to: "/client/messages", label: "Messages", icon: animatedIcons.messages, group: "Workspace" },
  { to: "/client/notifications", label: "Notifications", icon: animatedIcons.bell, group: "Workspace" },
  { to: "/client/services", label: "Services", icon: animatedIcons.briefcase, group: "Services & files" },
  { to: "/client/request-service", label: "Request a service", icon: animatedIcons.checklist, group: "Services & files" },
  { to: "/client/deliverables", label: "Deliverables", icon: animatedIcons.attachment, group: "Services & files" },
  { to: "/client/quotations", label: "Quotations", icon: animatedIcons.document, group: "Billing" },
  { to: "/client/invoices", label: "Invoices", icon: animatedIcons.receipt, group: "Billing" },
  { to: "/client/payment-history", label: "Payment history", icon: animatedIcons.wallet, group: "Billing" },
  { to: "/client/profile", label: "Profile", icon: animatedIcons.users, group: "Account" },
  { to: "/client/support", label: "Support", icon: animatedIcons.support, group: "Account" },
];

const adminNav: NavItem[] = [
  // Work — prioritised actions and the live pipeline
  { to: "/admin/dashboard", label: "Work", icon: animatedIcons.dashboard, group: "Work" },
  { to: "/admin/projects", label: "Projects", icon: animatedIcons.folder, group: "Work" },
  { to: "/admin/queues", label: "Service queues", icon: animatedIcons.checklist, group: "Work" },
  { to: "/admin/messages", label: "Messages", icon: animatedIcons.messages, group: "Work" },
  { to: "/admin/revisions", label: "Revisions", icon: animatedIcons.document, group: "Work" },
  { to: "/admin/workflows", label: "Workflows", icon: animatedIcons.workflow, group: "Work" },
  { to: "/admin/sms-queue", label: "SMS queue", icon: animatedIcons.messages, roles: ["admin", "super_admin", "manager"], group: "Work" },

  // People
  { to: "/admin/clients", label: "Clients", icon: animatedIcons.users, group: "People" },
  { to: "/admin/follow-ups", label: "Follow-ups", icon: animatedIcons.checklist, group: "People" },
  { to: "/admin/staff", label: "Staff", icon: animatedIcons.users, roles: ["admin", "super_admin", "manager"], group: "People" },
  { to: "/admin/contact-messages", label: "Contact messages", icon: animatedIcons.mail, roles: ["admin", "super_admin", "manager"], group: "People" },

  // Billing
  { to: "/admin/quotations", label: "Quotations", icon: animatedIcons.document, roles: ["admin", "super_admin", "manager"], group: "Billing" },
  { to: "/admin/invoices", label: "Invoices", icon: animatedIcons.receipt, roles: ["admin", "super_admin", "manager"], group: "Billing" },
  { to: "/admin/payments", label: "Payments", icon: animatedIcons.wallet, roles: ["admin", "super_admin"], group: "Billing" },
  { to: "/admin/reports", label: "Reports", icon: animatedIcons.chart, roles: ["admin", "super_admin", "manager"], group: "Billing" },

  // Content
  { to: "/admin/deliverables", label: "Deliverables", icon: animatedIcons.attachment, group: "Content" },
  { to: "/admin/portfolio", label: "Portfolio", icon: animatedIcons.image, roles: ["admin", "super_admin", "manager"], group: "Content" },
  { to: "/admin/announcements", label: "Announcements", icon: animatedIcons.megaphone, roles: ["admin", "super_admin", "manager"], group: "Content" },
  { to: "/admin/content-management", label: "Content management", icon: animatedIcons.checklist, roles: ["admin", "super_admin", "manager"], group: "Content" },
  { to: "/admin/notifications", label: "Notifications", icon: animatedIcons.bell, group: "Content" },

  // System
  { to: "/admin/audit-logs", label: "Audit logs", icon: animatedIcons.audit, roles: ["admin", "super_admin"], group: "System" },
  { to: "/admin/settings", label: "Settings", icon: animatedIcons.settings, roles: ["admin", "super_admin"], group: "System" },
  { to: "/admin/settings/integrations", label: "Integrations", icon: animatedIcons.integrations, roles: ["admin", "super_admin"], group: "System" },
  { to: "/admin/settings/permissions", label: "Permissions", icon: animatedIcons.permissions, roles: ["admin", "super_admin"], group: "System" },
];

/** Bell in the workspace header: unread count plus a detailed popup on click. */
function NotificationBell({ hrefFor }: { hrefFor: (to: string) => string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);
  const isClient = user?.role === "client";
  const path = isClient ? "/client/notifications" : "/admin/notifications";
  const query = useApiQuery<AppNotification[]>(
    [isClient ? "client" : "admin", "notifications"],
    path,
    isClient ? { unread_only: true } : undefined,
    Boolean(user),
    true,
  );
  const notes = query.data || [];
  const unread = isClient ? notes.length : notes.filter((note) => !note.is_read).length;
  const inbox = isClient ? "/client/notifications" : "/admin/notifications";

  return (
    <div className="relative">
      <button
        type="button"
        ref={triggerRef}
        aria-label={`Notifications, ${unread} unread`}
        aria-expanded={open}
        aria-controls="workspace-notification-popover"
        className="relative rounded-lg p-2.5 text-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
        onClick={() => setOpen((value) => !value)}
      >
        <animatedIcons.bell size={20} isAnimated={!reduceMotion} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      <AnimatePresence>
      {open && (
        <>
          <motion.div key="notification-dismiss-layer" className="fixed inset-0 z-40" aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.div key="notification-popover" id="workspace-notification-popover" role="region" aria-label="Recent notifications" initial={reduceMotion ? false : { opacity: 0, y: -7, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: -5, scale: 0.98 }} transition={{ duration: reduceMotion ? 0 : 0.18 }} className="cs-panel absolute right-0 top-11 z-50 w-[min(360px,calc(100vw-2rem))] origin-top-right overflow-hidden p-0 shadow-pop">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <span className="font-display font-bold">Notifications</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  unread > 0 ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-600"
                }`}
              >
                {unread > 0 ? `${unread} unread` : "All read"}
              </span>
            </div>
            <PushNotificationSettings />
            <div className="max-h-96 overflow-y-auto">
              {notes.slice(0, 6).map((note) => (
                <Link
                  key={note.id}
                  to={hrefFor(note.request_id ? `${isClient ? "/client" : "/admin"}/projects/${note.request_id}` : inbox)}
                  onClick={() => setOpen(false)}
                  className={`flex gap-2.5 border-b border-line px-4 py-3 last:border-b-0 hover:bg-slate-50 ${note.is_read ? "" : "bg-brand-50/60"}`}
                >
                  <span
                    aria-hidden
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${note.is_read ? "bg-transparent" : "bg-brand-600"}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{note.title}</span>
                      <span className="shrink-0 text-[11px] text-muted">{relativeTime(note.created_at)}</span>
                    </span>
                    {note.body && <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-muted">{note.body}</span>}
                  </span>
                </Link>
              ))}
              {notes.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
                  <CheckCircle2 size={22} className="text-brand-600" />
                  <p className="text-sm font-medium">You're all caught up</p>
                  <p className="text-xs text-muted">New updates will appear here.</p>
                </div>
              )}
            </div>
            <Link
              to={hrefFor(inbox)}
              onClick={() => setOpen(false)}
              className="block border-t border-line px-4 py-3 text-center text-sm font-semibold text-brand-600 hover:bg-slate-50"
            >
              View all notifications
            </Link>
          </motion.div>
        </>
      )}
      </AnimatePresence>
    </div>
  );
}

function WorkspaceShell({ nav, title, base }: { nav: NavItem[]; title: string; base?: string }) {
  const reduceMotion = useReducedMotion();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  // Workspace pages are not public, so the tab title is set from the nav here
  // instead of usePageMeta (no canonical/OG tags on authenticated pages).
  useEffect(() => {
    const path = location.pathname;
    const match = nav
      .filter((item) => path === item.to || path.startsWith(`${item.to}/`))
      .sort((a, b) => b.to.length - a.to.length)[0];
    document.title = `${match?.label ?? title} | Campaign Services`;
  }, [location.pathname, nav, title]);
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const mobileDrawerTriggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const drawer = mobileDrawerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getFocusable = () =>
      Array.from(drawer?.querySelectorAll<HTMLElement>(focusableSelector) ?? []).filter(
        (element) => element.getClientRects().length > 0,
      );
    drawer?.querySelector<HTMLElement>('nav a[href], nav button:not([disabled])')?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        drawer?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !drawer?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !drawer?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (mobileDrawerTriggerRef.current?.getClientRects().length) mobileDrawerTriggerRef.current.focus();
    };
  }, [open]);
  useEffect(() => { setOpen(false); setMobileSearchOpen(false); }, [location.pathname]);
  const visible = nav.filter((item) => !item.roles || (user && item.roles.includes(user.role)));
  // Admin links are declared against /admin. When the panel is entered through
  // the obscured URL, rewrite them so navigation stays under that base.
  const hrefFor = (to: string) =>
    base ? `${base}${to.startsWith("/admin") ? to.slice("/admin".length) : `/${to}`}` : to;
  const commandItems: CommandItem[] = visible.map(({ to, label: itemLabel, icon: Icon, group }) => ({
    id: to,
    label: itemLabel,
    icon: <Icon className="size-4" isAnimated={!reduceMotion} />,
    group: group ?? "Workspace",
    keywords: [group ?? "", title],
    href: hrefFor(to),
  }));

  // Page-level links are written against /admin. Keep their rendered href on
  // the hidden base too, so copy-link and open-in-new-tab behave the same way.
  // Outlet children load after this shell, so watch for later DOM additions.
  useEffect(() => {
    if (!base || base === "/admin") return;
    const rewrite = () => {
      document.querySelectorAll<HTMLAnchorElement>('main a[href^="/admin"]').forEach((anchor) => {
        const href = anchor.getAttribute("href");
        if (!href) return;
        anchor.dataset.adminOriginalHref = href;
        anchor.setAttribute("href", hrefFor(href));
      });
    };
    rewrite();
    const observer = new MutationObserver(rewrite);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
    return () => observer.disconnect();
  });

  const handleAdminLinkClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!base || base === "/admin" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const anchor = (event.target as HTMLElement).closest("a");
    if (!anchor || anchor.getAttribute("target") === "_blank") return;
    const original = anchor.getAttribute("data-admin-original-href") || anchor.getAttribute("href");
    if (!original?.startsWith("/admin")) return;
    event.preventDefault();
    navigate(hrefFor(original), { replace: true });
  };

  if (!user) return <LoadingState fullPage />;

  const navGroups: Array<{ name?: string; items: NavItem[] }> = [];
  for (const item of visible) {
    const last = navGroups[navGroups.length - 1];
    if (last && last.name === item.group) last.items.push(item);
    else navGroups.push({ name: item.group, items: [item] });
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/10 px-4 py-4 sm:px-5 sm:py-6" style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><Brand inverse />
            <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-200/65">{title}</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close navigation" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-emerald-50/80 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 lg:hidden">
            <X size={21} />
          </button>
        </div>
        <div className="mt-3 lg:hidden"><LanguageSwitcher compact /></div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label={`${title} navigation`}>
        {navGroups.map((section, index) => (
          <div key={section.name ?? `section-${index}`} className={index > 0 ? "mt-5" : ""}>
            {section.name && (
              <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-100/45">
                {section.name}
              </p>
            )}
            <div className="grid gap-0.5">
              {section.items.map(({ to, label: itemLabel, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={hrefFor(to)}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                  `group relative isolate flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-all duration-150 ${
                      isActive
                        ? "bg-emerald-500/15 text-white shadow-[inset_2px_0_0_#55c99a]"
                        : "text-emerald-50/70 hover:bg-white/[0.07] hover:text-white"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <motion.span layoutId="workspace-nav-active" aria-hidden="true" className="absolute inset-0 -z-10 rounded-lg bg-emerald-500/15" transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }} />}
                      <Icon size={17} isAnimated={!reduceMotion} className="relative shrink-0 opacity-80 group-hover:opacity-100" />
                      <span className="relative">{itemLabel}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
        <div className="mb-3 flex items-center gap-3 px-2 text-xs text-slate-300">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-sm font-bold text-emerald-100">{user.name.slice(0, 1).toUpperCase()}</span>
          <span className="min-w-0"><p className="truncate font-semibold text-white">{user.name}</p>
          <p className="mt-0.5 truncate text-[11px] capitalize text-emerald-100/55">{user.role.replaceAll("_", " ")}</p></span>
        </div>
        <button
          type="button"
          className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-emerald-50/70 transition-colors hover:bg-white/[0.07] hover:text-white"
          onClick={() => {
            logout();
            navigate("/");
          }}
        >
          <animatedIcons.logOut size={16} isAnimated={!reduceMotion} /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas lg:flex" onClick={handleAdminLinkClick}>
      <aside className="hidden w-[272px] shrink-0 bg-[#123c35] lg:sticky lg:top-0 lg:block lg:h-screen">{sidebar}</aside>
      <AnimatePresence>
      {open && (
        <motion.div key="workspace-mobile-drawer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.18 }} className="fixed inset-0 z-50 flex bg-slate-900/50 lg:hidden" onMouseDown={() => setOpen(false)}>
          <motion.aside
            ref={mobileDrawerRef}
            id="workspace-mobile-navigation"
            className="h-[100dvh] w-[min(20rem,calc(100vw-2.5rem))] bg-[#123c35] shadow-2xl"
            aria-label={`${title} mobile navigation`}
            initial={reduceMotion ? false : { x: -24 }}
            animate={{ x: 0 }}
            exit={{ x: -24 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            {sidebar}
          </motion.aside>
        </motion.div>
      )}
      </AnimatePresence>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-line/80 bg-white/95 backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-2 px-2.5 sm:h-16 sm:gap-3 sm:px-7">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              ref={mobileDrawerTriggerRef}
              aria-label="Open navigation"
              aria-expanded={open}
              aria-controls="workspace-mobile-navigation"
              onClick={() => setOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink transition hover:bg-brand-50 lg:hidden"
            >
              <animatedIcons.menu size={22} isAnimated={!reduceMotion} />
            </button>
            <span className="truncate text-[13px] font-bold sm:text-sm">{title}</span>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-4">
            <button type="button" aria-label="Search workspace" aria-expanded={mobileSearchOpen} aria-controls="workspace-mobile-search" onClick={() => setMobileSearchOpen((value) => !value)} className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-brand-50 hover:text-brand-700 sm:hidden">
              {mobileSearchOpen ? <X size={19} /> : <Search size={19} />}
            </button>
            <div className="hidden w-[min(30vw,280px)] shrink sm:block">
              <ActionSearchBar
                items={commandItems}
                defaultRecent={[]}
                shortcut
                label="Search workspace pages"
                placeholder="Search pages…"
                onSelect={(item) => {
                  if (item.href) navigate(item.href);
                }}
              />
            </div>
            <div className="hidden sm:block"><LanguageSwitcher compact /></div>
            <NotificationBell hrefFor={hrefFor} />
            <Link to="/" className="hidden whitespace-nowrap text-[11px] text-brand-600 sm:inline sm:text-xs">Website</Link>
          </div>
          </div>
          {mobileSearchOpen && <div id="workspace-mobile-search" className="border-t border-line/70 px-3 py-3 sm:hidden" role="search">
            <ActionSearchBar items={commandItems} defaultRecent={[]} shortcut label="Search workspace pages" placeholder="Search pages…" onSelect={(item) => { if (item.href) { navigate(item.href); setMobileSearchOpen(false); } }} />
          </div>}
        </header>
        <main className="mx-auto w-full max-w-[1320px] min-w-0 px-3.5 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-9">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function ClientLayout() {
  return <WorkspaceShell nav={clientNav} title="Client portal" />;
}

export function AdminLayout({ hidden = false }: { hidden?: boolean }) {
  return (
    <WorkspaceShell
      nav={adminNav}
      title="Operations center"
      base={hidden ? HIDDEN_ADMIN_PATH : "/admin"}
    />
  );
}