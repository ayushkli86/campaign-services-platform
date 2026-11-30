import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ToastProvider } from "./components/Toast";
import { AdminLayout, ClientLayout, PublicLayout } from "./components/Layouts";
import { AuthProvider, RequireAuth, useAuth } from "./lib/auth";
import { HIDDEN_ADMIN_PATH } from "./lib/adminPath";
import { queryClient } from "./lib/query";
import { RealtimeSync } from "./lib/realtime";

import Home from "./public/Home";
import Services, { ServiceDetail } from "./public/Services";
import Portfolio, { PortfolioDetail } from "./public/Portfolio";
import Announcements from "./public/Announcements";
import About from "./public/About";
import Pricing from "./public/Pricing";
import Contact from "./public/Contact";
import { PrivacyPolicy, Terms } from "./public/Legal";
import { Login, Register, ResetPassword, VerifyEmail } from "./public/AuthPages";

import ClientDashboard from "./client/Dashboard";
import ClientProfile from "./client/Profile";
import ClientServices from "./client/Services";
import RequestService from "./client/RequestService";
import ClientProjects, { ClientProjectDetail } from "./client/Projects";
import ClientMessages from "./client/Messages";
import ClientNotifications from "./client/Notifications";
import ClientDeliverables from "./client/Deliverables";
import ClientQuotations from "./client/Quotations";
import ClientInvoices, { ClientInvoiceDetail } from "./client/Invoices";
import PaymentHistory from "./client/PaymentHistory";
import ClientSupport from "./client/Support";

import AdminDashboard from "./admin/Dashboard";
import { AllQueues, QueuePage } from "./admin/Queues";
import SmsQueue from "./admin/SmsQueue";
import AdminClients from "./admin/Clients";
import AdminStaff from "./admin/Staff";
import AdminProjects, { AdminProjectDetail } from "./admin/Projects";
import AdminMessages from "./admin/Messages";
import Workflows from "./admin/Workflows";
import { AdminContactMessages, AdminNotifications, AdminRevisions } from "./admin/Inbox";
import AdminDeliverables from "./admin/Deliverables";
import AdminQuotations from "./admin/Quotations";
import AdminInvoices from "./admin/Invoices";
import AdminPayments from "./admin/Payments";
import AdminPortfolio from "./admin/Portfolio";
import AdminAnnouncements from "./admin/Announcements";
import ContentManagement from "./admin/ContentManagement";
import Reports from "./admin/Reports";
import AuditLogs from "./admin/AuditLogs";
import AdminSettings from "./admin/Settings";
import Integrations from "./admin/Integrations";
import Permissions from "./admin/Permissions";

const ADMIN_ROLES = ["admin", "super_admin", "manager", "staff"] as const;

// Operators have no business in the client portal. Send them to the matching
// request in the operations panel instead of showing a client workspace.
function ClientArea() {
  const { user } = useAuth();
  const location = useLocation();
  if (user && user.role !== "client") {
    const match = location.pathname.match(/^\/client\/projects\/(\d+)/);
    return <Navigate to={match ? `/admin/projects/${match[1]}` : "/admin/dashboard"} replace />;
  }
  return <ClientLayout />;
}

// The same admin pages are mounted at the familiar /admin base and at the
// obscured entry point. Both are wrapped in RequireAuth; the hidden URL only
// changes how the panel is reached, never what it is allowed to do.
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
    <Route key="sms" path="sms-queue" element={<SmsQueue />} />,
    <Route key="clients" path="clients" element={<AdminClients />} />,
    <Route key="staff" path="staff" element={<AdminStaff />} />,
    <Route key="projects" path="projects" element={<AdminProjects />} />,
    <Route key="project-detail" path="projects/:id" element={<AdminProjectDetail />} />,
    <Route key="messages" path="messages" element={<AdminMessages />} />,
    <Route key="revisions" path="revisions" element={<AdminRevisions />} />,
    <Route key="notifications" path="notifications" element={<AdminNotifications />} />,
    <Route key="contact" path="contact-messages" element={<AdminContactMessages />} />,
    <Route key="deliverables" path="deliverables" element={<AdminDeliverables />} />,
    <Route key="quotations" path="quotations" element={<AdminQuotations />} />,
    <Route key="invoices" path="invoices" element={<AdminInvoices />} />,
    <Route key="payments" path="payments" element={<AdminPayments />} />,
    <Route key="portfolio" path="portfolio" element={<AdminPortfolio />} />,
    <Route key="announcements" path="announcements" element={<AdminAnnouncements />} />,
    <Route key="content" path="content-management" element={<ContentManagement />} />,
    <Route key="reports" path="reports" element={<Reports />} />,
    <Route key="audit" path="audit-logs" element={<AuditLogs />} />,
    <Route key="settings" path="settings" element={<AdminSettings />} />,
    <Route key="integrations" path="settings/integrations" element={<Integrations />} />,
    <Route key="permissions" path="settings/permissions" element={<Permissions />} />,
    <Route key="catchall" path="*" element={<Navigate to={home} replace />} />,
  ];
}

function AppRoutes() {
  return (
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
        <Route path="/register" element={<Register />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms-and-conditions" element={<Terms />} />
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
        <Route path="*" element={<Navigate to="/client/dashboard" replace />} />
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

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <RealtimeSync />
            <AppRoutes />
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
