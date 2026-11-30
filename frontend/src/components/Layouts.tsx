import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  BriefcaseBusiness,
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

function Brand({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-baseline gap-1 font-display text-lg font-extrabold tracking-tight">
      Campaign<span className="text-brand-600">Services</span>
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

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const settings = useApiQuery<PublicSettings>(["public", "settings"], "/public/settings");
  const home = user?.role === "client" ? "/client/dashboard" : "/admin/dashboard";

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
        <div className="cs-container flex h-16 items-center justify-between gap-4">
          <Brand />
          <nav className="hidden items-center gap-5 lg:flex" aria-label="Main navigation">
            {publicNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `text-sm font-medium ${isActive ? "text-brand-600" : "text-muted hover:text-ink"}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 lg:flex">
            {user ? (
              <Link className="cs-btn-primary" to={home}>Workspace</Link>
            ) : (
              <>
                <Link className="cs-btn-secondary" to="/login">Sign in</Link>
                <Link className="cs-btn-primary" to="/register">Get started</Link>
              </>
            )}
          </div>
          <button type="button" className="lg:hidden" aria-label="Toggle menu" onClick={() => setOpen((v) => !v)}>
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        {open && (
          <nav className="border-t border-line bg-white px-5 py-3 lg:hidden" aria-label="Mobile navigation">
            <div className="grid gap-1">
              {publicNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) => `rounded px-3 py-2 text-sm ${isActive ? "bg-brand-50 text-brand-700" : "text-muted"}`}
                >
                  {item.label}
                </NavLink>
              ))}
              <Link className="cs-btn-primary mt-2" to={user ? home : "/login"} onClick={() => setOpen(false)}>
                {user ? "Workspace" : "Sign in"}
              </Link>
            </div>
          </nav>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-line bg-slate-50">
        <div className="cs-container grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Brand />
            <p className="mt-3 text-sm text-muted">{settings.data?.tagline || "Digital services, delivered with care."}</p>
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

type NavItem = { to: string; label: string; icon: LucideIcon; roles?: Role[] };

const clientNav: NavItem[] = [
  { to: "/client/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/client/profile", label: "Profile", icon: Users },
  { to: "/client/services", label: "Services", icon: BriefcaseBusiness },
  { to: "/client/request-service", label: "Request a service", icon: ClipboardList },
  { to: "/client/projects", label: "Projects", icon: FolderKanban },
  { to: "/client/messages", label: "Messages", icon: MessageSquare },
  { to: "/client/notifications", label: "Notifications", icon: Bell },
  { to: "/client/deliverables", label: "Deliverables", icon: Paperclip },
  { to: "/client/quotations", label: "Quotations", icon: FileText },
  { to: "/client/invoices", label: "Invoices", icon: Receipt },
  { to: "/client/payment-history", label: "Payment history", icon: Wallet },
  { to: "/client/support", label: "Support", icon: Phone },
];

const adminNav: NavItem[] = [
  { to: "/admin/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/admin/queues", label: "All queues", icon: ClipboardList },
  { to: "/admin/workflows", label: "Workflows", icon: ClipboardList },
  { to: "/admin/sms-queue", label: "SMS queue", icon: MessageSquare, roles: ["admin", "super_admin", "manager"] },
  { to: "/admin/video-queue", label: "Video queue", icon: BriefcaseBusiness },
  { to: "/admin/social-media-queue", label: "Social media queue", icon: Megaphone },
  { to: "/admin/advertising-queue", label: "Advertising queue", icon: Megaphone },
  { to: "/admin/photo-editing-queue", label: "Photo queue", icon: Image },
  { to: "/admin/graphic-design-queue", label: "Design queue", icon: Image },
  { to: "/admin/custom-services", label: "Custom services", icon: ClipboardList },
  { to: "/admin/clients", label: "Clients", icon: Users },
  { to: "/admin/staff", label: "Staff", icon: Users, roles: ["admin", "super_admin", "manager"] },
  { to: "/admin/projects", label: "Projects", icon: FolderKanban },
  { to: "/admin/messages", label: "Messages", icon: MessageSquare },
  { to: "/admin/revisions", label: "Revisions", icon: ClipboardList },
  { to: "/admin/notifications", label: "Notifications", icon: Bell },
  { to: "/admin/contact-messages", label: "Contact messages", icon: Mail, roles: ["admin", "super_admin", "manager"] },
  { to: "/admin/deliverables", label: "Deliverables", icon: Paperclip },
  { to: "/admin/quotations", label: "Quotations", icon: FileText, roles: ["admin", "super_admin", "manager"] },
  { to: "/admin/invoices", label: "Invoices", icon: Receipt, roles: ["admin", "super_admin", "manager"] },
  { to: "/admin/payments", label: "Payments", icon: Wallet, roles: ["admin", "super_admin"] },
  { to: "/admin/portfolio", label: "Portfolio", icon: Image },
  { to: "/admin/announcements", label: "Announcements", icon: Megaphone },
  { to: "/admin/content-management", label: "Content management", icon: ClipboardList },
  { to: "/admin/reports", label: "Reports", icon: BarChart3, roles: ["admin", "super_admin", "manager"] },
  { to: "/admin/audit-logs", label: "Audit logs", icon: ScrollText, roles: ["admin", "super_admin"] },
  { to: "/admin/settings", label: "Settings", icon: Settings, roles: ["admin", "super_admin"] },
  { to: "/admin/settings/integrations", label: "Integrations", icon: Plug, roles: ["admin", "super_admin"] },
  { to: "/admin/settings/permissions", label: "Permissions", icon: ShieldCheck, roles: ["admin", "super_admin"] },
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
        className="relative rounded p-2 text-ink hover:bg-slate-100"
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
        <div className="cs-panel absolute right-0 top-11 z-50 w-[min(360px,calc(100vw-2rem))] overflow-hidden p-0 shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="font-display font-bold">Notifications</span>
            <span className="text-xs text-muted">{unread} unread</span>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notes.slice(0, 6).map((note) => (
              <Link
                key={note.id}
                to={hrefFor(note.request_id ? `${isClient ? "/client" : "/admin"}/projects/${note.request_id}` : inbox)}
                onClick={() => setOpen(false)}
                className={`block border-b border-line px-4 py-3 last:border-b-0 hover:bg-slate-50 ${note.is_read ? "" : "bg-brand-50"}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold">{note.title}</span>
                  <span className="shrink-0 text-[11px] text-muted">{relativeTime(note.created_at)}</span>
                </div>
                {note.body && <p className="mt-1 line-clamp-2 text-xs text-muted">{note.body}</p>}
              </Link>
            ))}
            {notes.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">You're all caught up.</p>}
          </div>
          <Link
            to={hrefFor(inbox)}
            onClick={() => setOpen(false)}
            className="block border-t border-line px-4 py-3 text-center text-sm font-semibold text-brand-600 hover:bg-slate-50"
          >
            View all notifications →
          </Link>
        </div>
      )}
    </div>
  );
}

function WorkspaceShell({ nav, title, base }: { nav: NavItem[]; title: string; base?: string }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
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
    // React Router's Link has already pushed /admin; replace that entry so the
    // browser Back button cannot return to the ordinary admin URL.
    navigate(hrefFor(original), { replace: true });
  };

  if (!user) return <LoadingState fullPage />;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-700 px-5 py-5">
        <Link to="/" className="font-display text-lg font-extrabold tracking-tight text-white">Campaign<span className="text-emerald-400">Services</span></Link>
        <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">{title}</p>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label={`${title} navigation`}>
        <div className="grid gap-0.5">
          {visible.map(({ to, label: itemLabel, icon: Icon }) => (
            <NavLink
              key={to}
              to={hrefFor(to)}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded px-3 py-2 text-sm transition-colors ${
                  isActive ? "bg-brand-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`
              }
            >
              <Icon size={16} className="shrink-0" />
              {itemLabel}
            </NavLink>
          ))}
        </div>
      </nav>
      <div className="border-t border-slate-700 p-3">
        <div className="mb-2 px-2 text-xs text-slate-300">
          <p className="truncate font-semibold text-white">{user.name}</p>
          <p className="truncate text-slate-400">{user.role.replaceAll("_", " ")}</p>
        </div>
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white"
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
      <aside className="hidden w-64 shrink-0 bg-[#152722] lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 flex bg-slate-900/50 lg:hidden" onMouseDown={() => setOpen(false)}>
          <aside className="h-full w-72 bg-[#152722]" onMouseDown={(event) => event.stopPropagation()}>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="flex h-14 items-center justify-between gap-3 border-b border-line bg-white px-4">
          <div className="flex items-center gap-3">
            <button type="button" aria-label="Open navigation" onClick={() => setOpen(true)} className="text-ink lg:hidden">
              <Menu size={22} />
            </button>
            <span className="text-sm font-semibold">{title}</span>
          </div>
          <div className="flex items-center gap-4">
            <NotificationBell hrefFor={hrefFor} />
            <Link to="/" className="text-xs text-brand-600">Website</Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-8 sm:py-8">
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
