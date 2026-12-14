import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ToastProvider } from "./components/Toast";
import { ClientPageSkeleton, SkeletonTheme } from "./components/ClientSkeletons";
import { AdminLayout, ClientLayout, PublicLayout } from "./components/Layouts";
import { AuthProvider, RequireAuth, useAuth } from "./lib/auth";
import { HIDDEN_ADMIN_PATH } from "./lib/adminPath";
import { queryClient } from "./lib/query";
import { RealtimeSync } from "./lib/realtime";
import { LanguageProvider } from "./lib/language";

const Home = lazy(() => import("./public/Home"));
const Services = lazy(() => import("./public/Services"));
const ServiceDetail = lazy(() => import("./public/Services").then((m) => ({ default: m.ServiceDetail })));
const Portfolio = lazy(() => import("./public/Portfolio"));
const PortfolioDetail = lazy(() => import("./public/Portfolio").then((m) => ({ default: m.PortfolioDetail })));
const Announcements = lazy(() => import("./public/Announcements"));
const About = lazy(() => import("./public/About"));
const Pricing = lazy(() => import("./public/Pricing"));
const Contact = lazy(() => import("./public/Contact"));
const NotFound = lazy(() => import("./public/NotFound"));
const PrivacyPolicy = lazy(() => import("./public/Legal").then((m) => ({ default: m.PrivacyPolicy })));
const Terms = lazy(() => import("./public/Legal").then((m) => ({ default: m.Terms })));
const Login = lazy(() => import("./public/AuthPages").then((m) => ({ default: m.Login })));
const Register = lazy(() => import("./public/AuthPages").then((m) => ({ default: m.Register })));
const ResetPassword = lazy(() => import("./public/AuthPages").then((m) => ({ default: m.ResetPassword })));
const VerifyEmail = lazy(() => import("./public/AuthPages").then((m) => ({ default: m.VerifyEmail })));

const ClientDashboard = lazy(() => import("./client/Dashboard"));
const ClientProfile = lazy(() => import("./client/Profile"));
const ClientServices = lazy(() => import("./client/Services"));
const RequestService = lazy(() => import("./client/RequestService"));
const ClientProjects = lazy(() => import("./client/Projects"));
const ClientProjectDetail = lazy(() => import("./client/Projects").then((m) => ({ default: m.ClientProjectDetail })));
const ClientMessages = lazy(() => import("./client/Messages"));
const ClientNotifications = lazy(() => import("./client/Notifications"));
const ClientDeliverables = lazy(() => import("./client/Deliverables"));
const ClientQuotations = lazy(() => import("./client/Quotations"));
const ClientInvoices = lazy(() => import("./client/Invoices"));
const ClientInvoiceDetail = lazy(() => import("./client/Invoices").then((m) => ({ default: m.ClientInvoiceDetail })));
const PaymentHistory = lazy(() => import("./client/PaymentHistory"));
const ClientSupport = lazy(() => import("./client/Support"));

const AdminDashboard = lazy(() => import("./admin/Dashboard"));
const AllQueues = lazy(() => import("./admin/Queues").then((m) => ({ default: m.AllQueues })));
const QueuePage = lazy(() => import("./admin/Queues").then((m) => ({ default: m.QueuePage })));
const SmsQueue = lazy(() => import("./admin/SmsQueue"));
const AdminClients = lazy(() => import("./admin/Clients"));
const AdminFollowUps = lazy(() => import("./admin/FollowUps"));
const AdminStaff = lazy(() => import("./admin/Staff"));
const AdminProjects = lazy(() => import("./admin/Projects"));
const AdminProjectDetail = lazy(() => import("./admin/Projects").then((m) => ({ default: m.AdminProjectDetail })));
const AdminMessages = lazy(() => import("./admin/Messages"));
const Workflows = lazy(() => import("./admin/Workflows"));
const AdminContactMessages = lazy(() => import("./admin/Inbox").then((m) => ({ default: m.AdminContactMessages })));
const AdminNotifications = lazy(() => import("./admin/Inbox").then((m) => ({ default: m.AdminNotifications })));
const AdminRevisions = lazy(() => import("./admin/Inbox").then((m) => ({ default: m.AdminRevisions })));
const AdminDeliverables = lazy(() => import("./admin/Deliverables"));
const AdminQuotations = lazy(() => import("./admin/Quotations"));
const AdminInvoices = lazy(() => import("./admin/Invoices"));
const AdminPayments = lazy(() => import("./admin/Payments"));
const AdminPortfolio = lazy(() => import("./admin/Portfolio"));
const AdminAnnouncements = lazy(() => import("./admin/Announcements"));
const ContentManagement = lazy(() => import("./admin/ContentManagement"));
const Reports = lazy(() => import("./admin/Reports"));
const AuditLogs = lazy(() => import("./admin/AuditLogs"));
const AdminSettings = lazy(() => import("./admin/Settings"));
const Integrations = lazy(() => import("./admin/Integrations"));
const Permissions = lazy(() => import("./admin/Permissions"));

const ADMIN_ROLES = ["admin", "super_admin", "manager", "staff"] as const;
const MANAGER_ROLES = ["admin", "super_admin", "manager"] as const;
const FINANCE_ROLES = ["admin", "super_admin"] as const;

function AdminRoleGate({ roles, children }: { roles: readonly (typeof ADMIN_ROLES)[number][]; children: ReactNode }) {
  const location = useLocation();
  const fallback = location.pathname.startsWith(HIDDEN_ADMIN_PATH)
    ? `${HIDDEN_ADMIN_PATH}/dashboard`
    : "/admin/dashboard";
  return <RequireAuth roles={[...roles]} fallback={fallback}>{children}</RequireAuth>;
}

// Operators have no business in the client portal. Send them to the matching
// request in the operations panel instead of showing a client workspace.
function ClientArea() {
  const { user } = useAuth();
  const location = useLocation();
  if (user && user.role !== "client") {
    const match = location.pathname.match(/^\/client\/projects\/(\d+)/);
    return <Navigate to={match ? `/admin/projects/${match[1]}` : "/admin/dashboard"} replace />;
  }
  return (
    <SkeletonTheme baseColor="#e8efeb" highlightColor="#f8fbf9" duration={1.35}>
      <Suspense fallback={<ClientPageSkeleton />}>
        <ClientLayout />
      </Suspense>
    </SkeletonTheme>
  );
}

// The same admin pages are mounted at the familiar /admin base and at the
// obscured entry point. Both are wrapped in RequireAuth; the hidden URL only
// changes how the panel is reached, never what it is allowed to do.
function WorkspaceNotFound({ home, label }: { home: string; label: string }) {
  return (
    <section className="mx-auto flex min-h-[55vh] max-w-2xl flex-col items-start justify-center py-12" aria-labelledby="workspace-not-found-title">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-brand-600">Error 404 · {label}</p>
      <h1 id="workspace-not-found-title" className="mt-3 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">This page does not exist.</h1>
      <p className="mt-3 max-w-lg text-sm leading-6 text-muted">The address may be incorrect, or this page may have moved. Your workspace data is unchanged.</p>
      <Link to={home} className="cs-btn-primary mt-6">Return to dashboard</Link>
    </section>
  );
}

function adminRoutes(base: string) {
  const home = `${base}/dashboard`;
  return [
    <Route key="index" index element={<Navigate to={home} replace />} />,
    <Route key="dashboard" path="dashboard" element={<AdminDashboard />} />,
    <Route key="queues" path="queues" element={<AllQueues />} />,
    <Route key="workflows" path="workflows" element={<Workflows />} />,
    <Route key="video" path="video-queue" element={<QueuePage serviceType="video_editing" title="Video Editing Queue" />} />,
    <Route key="social" path="social-media-queue" element={<QueuePage serviceType="social_media" title="Social Media Queue" />} />,
    <Route key="ads" path="advertising-queue" element={<QueuePage serviceType="advertising" title="Social Media Queue · Advertising" />} />,
    <Route key="photo" path="photo-editing-queue" element={<QueuePage serviceType="photo_editing" title="Photo Editing Queue" />} />,
    <Route key="design" path="graphic-design-queue" element={<QueuePage serviceType="graphic_design" title="Design Queue" />} />,
    <Route key="custom" path="custom-services" element={<QueuePage serviceType="custom" title="Custom Services Queue" />} />,
    <Route key="sms" path="sms-queue" element={<AdminRoleGate roles={MANAGER_ROLES}><SmsQueue /></AdminRoleGate>} />,
    <Route key="clients" path="clients" element={<AdminClients />} />,
    <Route key="follow-ups" path="follow-ups" element={<AdminFollowUps />} />,
    <Route key="staff" path="staff" element={<AdminRoleGate roles={MANAGER_ROLES}><AdminStaff /></AdminRoleGate>} />,
    <Route key="projects" path="projects" element={<AdminProjects />} />,
    <Route key="project-detail" path="projects/:id" element={<AdminProjectDetail />} />,
    <Route key="messages" path="messages" element={<AdminMessages />} />,
    <Route key="revisions" path="revisions" element={<AdminRevisions />} />,
    <Route key="notifications" path="notifications" element={<AdminNotifications />} />,
    <Route key="contact" path="contact-messages" element={<AdminRoleGate roles={MANAGER_ROLES}><AdminContactMessages /></AdminRoleGate>} />,
    <Route key="deliverables" path="deliverables" element={<AdminDeliverables />} />,
    <Route key="quotations" path="quotations" element={<AdminRoleGate roles={MANAGER_ROLES}><AdminQuotations /></AdminRoleGate>} />,
    <Route key="invoices" path="invoices" element={<AdminRoleGate roles={MANAGER_ROLES}><AdminInvoices /></AdminRoleGate>} />,
    <Route key="payments" path="payments" element={<AdminRoleGate roles={FINANCE_ROLES}><AdminPayments /></AdminRoleGate>} />,
    <Route key="portfolio" path="portfolio" element={<AdminRoleGate roles={MANAGER_ROLES}><AdminPortfolio /></AdminRoleGate>} />,
    <Route key="announcements" path="announcements" element={<AdminRoleGate roles={MANAGER_ROLES}><AdminAnnouncements /></AdminRoleGate>} />,
    <Route key="content" path="content-management" element={<AdminRoleGate roles={MANAGER_ROLES}><ContentManagement /></AdminRoleGate>} />,
    <Route key="reports" path="reports" element={<AdminRoleGate roles={MANAGER_ROLES}><Reports /></AdminRoleGate>} />,
    <Route key="audit" path="audit-logs" element={<AdminRoleGate roles={FINANCE_ROLES}><AuditLogs /></AdminRoleGate>} />,
    <Route key="settings" path="settings" element={<AdminRoleGate roles={FINANCE_ROLES}><AdminSettings /></AdminRoleGate>} />,
    <Route key="integrations" path="settings/integrations" element={<AdminRoleGate roles={FINANCE_ROLES}><Integrations /></AdminRoleGate>} />,
    <Route key="permissions" path="settings/permissions" element={<AdminRoleGate roles={FINANCE_ROLES}><Permissions /></AdminRoleGate>} />,
    <Route key="catchall" path="*" element={<WorkspaceNotFound home={home} label="Operations center" />} />,
  ];
}

/** Start each new page at the top; leave in-page #anchor links alone. */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function AppRouteSkeleton() {
  return (
    <div className="min-h-screen bg-[#f7faf8] px-4 py-5 sm:px-8" role="status" aria-busy="true" aria-label="Loading page">
      <div className="mx-auto max-w-[1320px]">
        <div className="flex items-center justify-between border-b border-[#e5ece8] pb-5">
          <div className="flex items-center gap-3"><div className="h-9 w-9 animate-pulse rounded-xl bg-[#dce8e1]" /><div className="space-y-2"><div className="h-3 w-32 animate-pulse rounded bg-[#dce8e1]" /><div className="h-2 w-20 animate-pulse rounded bg-[#e7efea]" /></div></div>
          <div className="h-9 w-24 animate-pulse rounded-lg bg-[#e7efea]" />
        </div>
        <div className="py-10 sm:py-14">
          <div className="h-3 w-28 animate-pulse rounded bg-[#cbded2]" />
          <div className="mt-4 h-9 w-2/3 max-w-md animate-pulse rounded-lg bg-[#dce8e1]" />
          <div className="mt-3 h-3 w-full max-w-lg animate-pulse rounded bg-[#e7efea]" />
          <div className="mt-9 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-32 animate-pulse rounded-2xl border border-[#e5ece8] bg-white" />)}</div>
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.5fr_1fr]"><div className="h-64 animate-pulse rounded-2xl border border-[#e5ece8] bg-white" /><div className="h-64 animate-pulse rounded-2xl border border-[#e5ece8] bg-white" /></div>
        </div>
        <span className="sr-only">Loading page content…</span>
      </div>
    </div>
  );
}

function AppRoutes() {
  return (
    <Suspense fallback={<AppRouteSkeleton />}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/services" element={<Services />} />
        <Route path="/services/:slug" element={<ServiceDetail />} />
        <Route path="/portfolio" element={<Portfolio />} />
        <Route path="/portfolio/:slug" element={<PortfolioDetail />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/announcements" element={<Announcements />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Register />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms-and-conditions" element={<Terms />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route
        path="/client"
        element={
          <RequireAuth>
            <ClientArea />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/client/dashboard" replace />} />
        <Route path="dashboard" element={<ClientDashboard />} />
        <Route path="profile" element={<ClientProfile />} />
        <Route path="services" element={<ClientServices />} />
        <Route path="request-service" element={<RequestService />} />
        <Route path="projects" element={<ClientProjects />} />
        <Route path="projects/:id" element={<ClientProjectDetail />} />
        <Route path="messages" element={<ClientMessages />} />
        <Route path="notifications" element={<ClientNotifications />} />
        <Route path="deliverables" element={<ClientDeliverables />} />
        <Route path="quotations" element={<ClientQuotations />} />
        <Route path="invoices" element={<ClientInvoices />} />
        <Route path="invoices/:id" element={<ClientInvoiceDetail />} />
        <Route path="payment-history" element={<PaymentHistory />} />
        <Route path="support" element={<ClientSupport />} />
        <Route path="*" element={<WorkspaceNotFound home="/client/dashboard" label="Client portal" />} />
      </Route>

      <Route
        path="/admin"
        element={
          <RequireAuth roles={[...ADMIN_ROLES]}>
            <AdminLayout />
          </RequireAuth>
        }
      >
        {adminRoutes("/admin")}
      </Route>

      <Route
        path={HIDDEN_ADMIN_PATH}
        element={
          <RequireAuth roles={[...ADMIN_ROLES]}>
            <AdminLayout hidden />
          </RequireAuth>
        }
      >
        {adminRoutes(HIDDEN_ADMIN_PATH)}
      </Route>

    </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <MotionConfig reducedMotion="user">
          <LanguageProvider>
            <AuthProvider>
              <ToastProvider>
                <RealtimeSync />
                <ScrollToTop />
                <AppRoutes />
              </ToastProvider>
            </AuthProvider>
          </LanguageProvider>
        </MotionConfig>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
