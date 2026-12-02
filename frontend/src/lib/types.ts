export type Role = "super_admin" | "admin" | "manager" | "staff" | "client";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface ServiceItem {
  type: string;
  queue_key: string;
  name: string;
  description: string;
}

export interface PortfolioItem {
  id: number;
  slug: string;
  title: string;
  service_type: string;
  summary: string;
  body: string;
  cover_path: string;
  is_published: boolean;
  created_at?: string;
}

export interface Announcement {
  id: number;
  title: string;
  body: string;
  is_published: boolean;
  published_at?: string | null;
  created_at?: string;
}

export interface PublicSettings {
  business_name: string;
  tagline: string;
  business_email: string;
  business_phone: string;
  business_address: string;
  currency: string;
  timezone: string;
}

export interface SmsProviderStatus {
  enabled: boolean;
  status: "connected" | "disabled";
  message?: string;
}

export interface SmsGatewayConfig {
  protocol: "http" | "https";
  ip: string;
  port: string;
  token_configured: boolean;
  enabled: boolean;
  base_url: string;
}

export interface Profile {
  id: number;
  name: string;
  email: string;
  role: string;
  phone: string;
  address: string;
  organization: string;
  email_verified: boolean;
  created_at?: string;
}

export interface Project {
  id: number;
  public_id: string;
  client_id?: number;
  client?: string | null;
  service_type: string;
  queue_key?: string;
  queue?: string;
  title: string;
  description?: string;
  status: string;
  priority?: string;
  assigned_to?: number | null;
  deadline?: string | null;
  quote_amount?: number | null;
  currency?: string | null;
  created_at?: string;
  updated_at?: string;
  request_data?: Record<string, unknown>;
  internal_notes?: string;
}

export interface QuotationItem {
  description: string;
  quantity: number;
  unit_price: number;
  line_total?: number;
}

export interface Quotation {
  id: number;
  public_id: string;
  request_id: number;
  client_id: number;
  client_name?: string | null;
  status: string;
  currency: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  valid_until?: string | null;
  notes?: string;
  items: QuotationItem[];
  created_at?: string;
  decided_at?: string | null;
}

export interface Invoice {
  id: number;
  public_id: string;
  request_id: number;
  quotation_id?: number | null;
  client_id: number;
  client_name?: string | null;
  currency: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  amount_paid: number;
  balance: number;
  issue_date?: string;
  due_date?: string | null;
  status: string;
  items: QuotationItem[];
  created_at?: string;
}

export interface Payment {
  id: number;
  type?: "payment" | "refund";
  public_id: string;
  invoice_id: number;
  amount: number;
  method: string;
  reference: string;
  created_at?: string;
}

export interface Attachment {
  id: number;
  request_id: number;
  kind: "source" | "draft" | "deliverable";
  original_name: string;
  content_type: string;
  size: number;
  version: number;
  is_final: boolean;
  approved_by?: number | null;
  approved_at?: string | null;
  uploader_id: number;
  created_at?: string;
}

export interface Message {
  id: number;
  request_id: number;
  body: string;
  is_internal: boolean;
  sender: { id: number; name: string; role: string } | null;
  created_at?: string;
}

export interface StatusHistoryEntry {
  id: number;
  previous_status: string | null;
  status: string | null;
  previous_label: string | null;
  label: string | null;
  changed_at?: string;
  changed_by?: string | null;
}

export interface AppNotification {
  id: number;
  title: string;
  body: string;
  kind: string;
  request_id?: number | null;
  is_read: boolean;
  created_at?: string;
}

export interface SmsEstimate {
  currency: string;
  encoding: string;
  characters: number;
  letters: number;
  words: number;
  nepali_words: number;
  units: number;
  single_sms_units: number;
  consecutive_sms_units: number;
  segments: number;
  credits_per_recipient: number;
  valid_count: number;
  invalid_count: number;
  duplicate_count: number;
  estimated_credits: number;
  rate_npr: number;
  service_fee_npr: number;
  tax_percent: number;
  subtotal_npr: number;
  tax_npr: number;
  total_npr: number;
  send_rate_per_minute: number;
  seconds_per_sms: number;
  estimated_minutes: number;
}

export interface SmsValidation extends SmsEstimate {
  valid: string[];
  invalid: string[];
  duplicates: string[];
}

export interface SmsCampaign {
  id: number;
  request_id: number;
  public_id?: string | null;
  title?: string | null;
  message_text: string;
  status: string;
  recipient_count: number;
  accepted_count?: number | null;
  invalid_count?: number | null;
  provider_response?: unknown;
  execution_started_at?: string | null;
  created_at?: string;
  estimate?: SmsEstimate | null;
  requested_send_at?: string | null;
}

export interface SmsRecipient {
  id: number;
  recipient: string;
  status: string;
  provider_id?: string | null;
  error?: string | null;
}

export interface StaffUser {
  id: number;
  name: string;
  email: string;
  role: string;
  is_active: boolean;
  created_at?: string;
  phone?: string;
  organization?: string;
  service_types?: string;
}

export interface AdminOverview {
  period: string;
  from: string;
  to: string;
  clients_total: number;
  clients_active: number;
  new_requests_in_period: number;
  requests_by_status: Record<string, number>;
  requests_by_service: Record<string, number>;
  sms_by_status: Record<string, number>;
  payments_received_in_period: number;
  outstanding_invoices: number;
  recent_requests: Project[];
  active_staff: Array<{ id: number; name: string; role: string }>;
}

export interface FinanceReport {
  period: string;
  from: string;
  to: string;
  payments_received: number;
  refunds: number;
  net_received: number;
  outstanding: number;
  invoices: Array<{ invoice_id: number; public_id: string; client_id: number; total: number; amount_paid: number; balance: number; status: string }>;
  invoice_count: number;
  invoices_truncated: boolean;
  revenue_by_service: Record<string, number>;
}

export interface OperationsReport {
  period: string;
  from: string;
  to: string;
  total_requests: number;
  completed: number;
  by_service: Record<string, number>;
  by_status: Record<string, number>;
}

export interface AuditLog {
  id: number;
  actor_id: number;
  action: string;
  entity_type: string;
  entity_id: number;
  previous_value: string;
  new_value: string;
  result: string;
  created_at?: string;
}

export interface ServiceCategory extends ServiceItem {
  id: number;
  is_active: boolean;
  sort_order: number;
}

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  is_read: boolean;
  created_at?: string;
}
