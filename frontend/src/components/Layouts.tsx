import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useScroll, useSpring } from "motion/react";
import { useScrollReveal } from "../lib/scrollReveal";
import {
  ArrowUp,
  BarChart3,
  Bell,
  BriefcaseBusiness,
  CheckCircle2,
  ClipboardList,
  FileText,
  FolderKanban,
  Home,
  Image,
  LayoutDashboard,
  LogOut,
  MapPin,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Paperclip,
  Phone,
  Plug,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { HIDDEN_ADMIN_PATH } from "../lib/adminPath";
import { useApiQuery } from "../lib/query";
import { relativeTime } from "../lib/format";
import type { AppNotification, PublicSettings, Role } from "../lib/types";
import { LoadingState } from "./ui";

function Brand({ to = "/", inverse = false }: { to?: string; inverse?: boolean }) {
  return (
    <Link to={to} aria-label="Campaign Services home" className="group inline-flex items-center gap-2.5">
      <img src="/brand-mark.svg" alt="" aria-hidden="true" className="h-9 w-9 rounded-xl shadow-sm transition-transform duration-300 group-hover:rotate-[-5deg] group-hover:scale-105" />
      <span className={`font-display text-[17px] font-extrabold leading-none tracking-[-.045em] ${inverse ? "text-white" : "text-[#173b30]"}`}>
        Campaign<span className={inverse ? "text-emerald-300" : "text-brand-600"}>Services</span>
        {!inverse && <span className="mt-1 block text-[9px] font-bold uppercase tracking-[.2em] text-muted">Creative operations</span>}
      </span>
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
  const { user } = useAuth();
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
    <div className="flex min-h-screen flex-col bg-white">
      <a href="#main-content" className="sr-only z-50 rounded-lg bg-white px-4 py-2 text-sm font-bold text-brand-800 shadow-pop focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to main content</a>
      <ScrollAids />
      <header className="sticky top-0 z-40 border-b border-line/80 bg-white/90 shadow-[0_3px_18px_rgba(18,60,53,.045)] backdrop-blur-2xl">
        <div className="cs-container flex h-[76px] items-center justify-between gap-4">
          <Brand />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {publicNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `relative rounded-lg px-3 py-2.5 text-[12px] font-bold transition-all duration-200 after:absolute after:bottom-1 after:left-3 after:right-3 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-brand-500 after:transition-transform ${isActive ? "bg-brand-50/80 text-brand-800 after:scale-x-100" : "text-muted hover:bg-canvas hover:text-ink"}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 lg:flex">
            {user ? (
              <Link className="cs-btn-primary min-h-11 px-5" to={home}>Open workspace <span aria-hidden>↗</span></Link>
            ) : (
              <>
                <Link className="cs-btn-ghost px-4" to="/login">Sign in</Link>
                <Link className="cs-btn-primary min-h-11 px-5" to="/register">Get started <span aria-hidden>↗</span></Link>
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
            <motion.div key="mobile-menu" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: "easeOut" }} className="overflow-hidden lg:hidden">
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
              <Link className="cs-btn-primary mt-2" to={user ? home : "/login"} onClick={() => setOpen(false)}>
                {user ? "Open workspace" : "Sign in"}
              </Link>
            </div>
          </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <motion.div key={location.pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: "easeOut" }}>
          <Outlet />
        </motion.div>
      </main>
      <footer className="border-t border-line bg-canvas">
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
      </footer>
    </div>
  );
}

type NavItem = { to: string; label: string; icon: LucideIcon; roles?: Role[]; group?: string };

const clientNav: NavItem[] = [
  { to: "/client/dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Workspace" },
  { to: "/client/projects", label: "Projects", icon: FolderKanban, group: "Workspace" },
  { to: "/client/messages", label: "Messages", icon: MessageSquare, group: "Workspace" },
  { to: "/client/notifications", label: "Notifications", icon: Bell, group: "Workspace" },
  { to: "/client/services", label: "Services", icon: BriefcaseBusiness, group: "Services & files" },
  { to: "/client/request-service", label: "Request a service", icon: ClipboardList, group: "Services & files" },
  { to: "/client/deliverables", label: "Deliverables", icon: Paperclip, group: "Services & files" },
  { to: "/client/quotations", label: "Quotations", icon: FileText, group: "Billing" },
  { to: "/client/invoices", label: "Invoices", icon: Receipt, group: "Billing" },
  { to: "/client/payment-history", label: "Payment history", icon: Wallet, group: "Billing" },
  { to: "/client/profile", label: "Profile", icon: Users, group: "Account" },
  { to: "/client/support", label: "Support", icon: Phone, group: "Account" },
];

const adminNav: NavItem[] = [
  { to: "/admin/dashboard", label: "Overview", icon: LayoutDashboard, group: "Operations" },
  { to: "/admin/queues", label: "All queues", icon: ClipboardList, group: "Operations" },
  { to: "/admin/workflows", label: "Workflows", icon: ClipboardList, group: "Operations" },
  { to: "/admin/projects", label: "Projects", icon: FolderKanban, group: "Operations" },
  { to: "/admin/messages", label: "Messages", icon: MessageSquare, group: "Operations" },
  { to: "/admin/revisions", label: "Revisions", icon: ClipboardList, group: "Operations" },
  { to: "/admin/sms-queue", label: "SMS queue", icon: MessageSquare, roles: ["admin", "super_admin", "manager"], group: "Service queues" },
  { to: "/admin/video-queue", label: "Video queue", icon: BriefcaseBusiness, group: "Service queues" },
  { to: "/admin/social-media-queue", label: "Social media queue", icon: Megaphone, group: "Service queues" },
  { to: "/admin/advertising-queue", label: "Advertising queue", icon: Megaphone, group: "Service queues" },
  { to: "/admin/photo-editing-queue", label: "Photo queue", icon: Image, group: "Service queues" },
  { to: "/admin/graphic-design-queue", label: "Design queue", icon: Image, group: "Service queues" },
  { to: "/admin/custom-services", label: "Custom services", icon: ClipboardList, group: "Service queues" },
  { to: "/admin/clients", label: "Clients", icon: Users, group: "People" },
  { to: "/admin/follow-ups", label: "Follow-ups", icon: ClipboardList, group: "People" },
  { to: "/admin/staff", label: "Staff", icon: Users, roles: ["admin", "super_admin", "manager"], group: "People" },
  { to: "/admin/contact-messages", label: "Contact messages", icon: Mail, roles: ["admin", "super_admin", "manager"], group: "People" },
  { to: "/admin/quotations", label: "Quotations", icon: FileText, roles: ["admin", "super_admin", "manager"], group: "Billing" },
  { to: "/admin/invoices", label: "Invoices", icon: Receipt, roles: ["admin", "super_admin", "manager"], group: "Billing" },
  { to: "/admin/payments", label: "Payments", icon: Wallet, roles: ["admin", "super_admin"], group: "Billing" },
  { to: "/admin/reports", label: "Reports", icon: BarChart3, roles: ["admin", "super_admin", "manager"], group: "Billing" },
  { to: "/admin/deliverables", label: "Deliverables", icon: Paperclip, group: "Content" },
  { to: "/admin/portfolio", label: "Portfolio", icon: Image, roles: ["admin", "super_admin", "manager"], group: "Content" },
  { to: "/admin/announcements", label: "Announcements", icon: Megaphone, roles: ["admin", "super_admin", "manager"], group: "Content" },
  { to: "/admin/content-management", label: "Content management", icon: ClipboardList, roles: ["admin", "super_admin", "manager"], group: "Content" },
  { to: "/admin/notifications", label: "Notifications", icon: Bell, group: "Content" },
  { to: "/admin/audit-logs", label: "Audit logs", icon: ScrollText, roles: ["admin", "super_admin"], group: "System" },
  { to: "/admin/settings", label: "Settings", icon: Settings, roles: ["admin", "super_admin"], group: "System" },
  { to: "/admin/settings/integrations", label: "Integrations", icon: Plug, roles: ["admin", "super_admin"], group: "System" },
  { to: "/admin/settings/permissions", label: "Permissions", icon: ShieldCheck, roles: ["admin", "super_admin"], group: "System" },
];

/** Bell in the workspace header: unread count plus a detailed popup on click. */
function NotificationBell({ hrefFor }: { hrefFor: (to: string) => string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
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
        aria-label={`Notifications, ${unread} unread`}
        aria-expanded={open}
        className="relative rounded-lg p-2.5 text-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" aria-hidden onClick={() => setOpen(false)} />
          <div className="cs-panel absolute right-0 top-11 z-50 w-[min(360px,calc(100vw-2rem))] overflow-hidden p-0 shadow-pop">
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
          </div>
        </>
      )}
    </div>
  );
}

function WorkspaceShell({ nav, title, base }: { nav: NavItem[]; title: string; base?: string }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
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
  useEffect(() => setOpen(false), [location.pathname]);
  const visible = nav.filter((item) => !item.roles || (user && item.roles.includes(user.role)));
  // Admin links are declared against /admin. When the panel is entered through
  // the obscured URL, rewrite them so navigation stays under that base.
  const hrefFor = (to: string) =>
    base ? `${base}${to.startsWith("/admin") ? to.slice("/admin".length) : `/${to}`}` : to;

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
      <div className="border-b border-white/10 px-5 py-6">
        <Brand inverse />
        <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-200/65">{title}</p>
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
                    `group flex min-h-10 items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-all duration-150 ${
                      isActive
                        ? "bg-emerald-500/15 text-white shadow-[inset_2px_0_0_#55c99a]"
                        : "text-emerald-50/70 hover:bg-white/[0.07] hover:text-white"
                    }`
                  }
                >
                  <Icon size={17} className="shrink-0 opacity-80 group-hover:opacity-100" />
                  {itemLabel}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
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
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas lg:flex" onClick={handleAdminLinkClick}>
      <aside className="hidden w-[272px] shrink-0 bg-[#123c35] lg:sticky lg:top-0 lg:block lg:h-screen">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 flex bg-slate-900/50 lg:hidden" onMouseDown={() => setOpen(false)}>
          <aside
            ref={mobileDrawerRef}
            id="workspace-mobile-navigation"
            className="h-full w-[min(18rem,calc(100vw-2rem))] bg-[#123c35] shadow-2xl"
            aria-label={`${title} mobile navigation`}
            onMouseDown={(event) => event.stopPropagation()}
          >
            {sidebar}
          </aside>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-line/80 bg-white/90 px-3 backdrop-blur-xl sm:gap-3 sm:px-7">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              ref={mobileDrawerTriggerRef}
              aria-label="Open navigation"
              aria-expanded={open}
              aria-controls="workspace-mobile-navigation"
              onClick={() => setOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink transition hover:bg-brand-50 lg:hidden"
            >
              <Menu size={22} />
            </button>
            <span className="truncate text-sm font-semibold">{title}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <NotificationBell hrefFor={hrefFor} />
            <Link to="/" className="whitespace-nowrap text-[11px] text-brand-600 sm:text-xs">Website</Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1320px] min-w-0 px-4 py-6 sm:px-8 sm:py-9">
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