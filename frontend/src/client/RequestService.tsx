import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileUp,
  MessageSquareText,
  Send,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { splitRecipients } from "../lib/format";
import { validateFiles } from "../lib/files";
import type { ServiceItem, SmsEstimate, SmsValidation } from "../lib/types";
import { useToast } from "../components/Toast";
import GradientButton from "../components/kokonutui/gradient-button";
import { QueryPanel } from "../components/QueryPanel";
import { SmsEstimatePanel } from "../components/SmsEstimatePanel";
import { EmptyState, Field, PageHeader, SectionCard } from "../components/ui";

type RecipientImport = {
  recipients: string[];
  accepted_count: number;
  invalid: string[];
  invalid_count: number;
  duplicates: string[];
  duplicate_count: number;
  headers: string[];
  total_rows: number;
  error: string | null;
};
type CreatedRequest = { id: number; public_id: string; status: string; estimate?: SmsEstimate; requested_send_at?: string | null };
type UploadedFile = { id: number; original_name: string; size: number; version: number };

// Clients stay in their own portal after submitting. The confirmation shows
// the real reference and a link to live status instead of an admin redirect.
function SubmissionConfirmation({
  requestId,
  publicId,
  note,
  estimate,
  requestedSendAt,
}: {
  requestId: number;
  publicId: string;
  note: string;
  estimate?: SmsEstimate;
  requestedSendAt?: string | null;
}) {
  return (
    <>
      <section className="cs-panel border-emerald-200 bg-emerald-50/60 p-6" aria-label="Submission confirmation">
        <div className="flex items-start gap-3">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-600" />
          <div>
            <h2 className="font-display text-lg font-bold">Request {publicId} submitted</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              It has been routed to the operations team for review. {note} Track progress from your portal — you
              will not be taken to the admin panel.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link className="cs-btn-primary" to={`/client/projects/${requestId}`}>
                View request status
                <ArrowRight size={15} />
              </Link>
              <span className="text-xs text-muted">Submitted for review · nothing sent or published automatically</span>
            </div>
          </div>
        </div>
      </section>
      {estimate && (
        <div className="mt-5">
          <SmsEstimatePanel
            estimate={estimate}
            requestedSendAt={requestedSendAt}
            title="Submitted SMS estimate"
            note="Saved with this request at submission. It is an estimate, not an accepted quotation or a charge."
          />
        </div>
      )}
    </>
  );
}

function NextSteps() {
  return (
    <SectionCard title="What happens next" description="No work starts on its own">
      <ol className="grid gap-4">
        {[
          { title: "Review", body: "The team reads your brief and confirms the scope." },
          { title: "Quotation", body: "You receive an itemised quotation to accept or reject." },
          { title: "Work begins", body: "Only after you accept does the work enter the queue." },
        ].map((step, index) => (
          <li key={step.title} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 ring-1 ring-brand-100">
              {index + 1}
            </span>
            <div>
              <p className="text-sm font-semibold">{step.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 flex items-start gap-2 border-t border-line pt-4 text-xs leading-relaxed text-muted">
        <ShieldCheck size={14} className="mt-0.5 shrink-0 text-brand-600" />
        Files you upload are stored privately and shown only to the team handling your request.
      </p>
    </SectionCard>
  );
}

const standardSchema = z.object({
  service_type: z.string().min(2).max(40),
  title: z.string().min(3, "Add a title").max(200),
  description: z.string().min(5, "Describe what you need").max(10000),
  requested_deadline: z.string().optional(),
});
type StandardValues = z.infer<typeof standardSchema>;

const smsSchema = z.object({
  title: z.string().min(3, "Add a campaign title").max(200),
  description: z.string().max(10000).default(""),
  message_text: z.string().min(1, "Enter the message").max(5000),
  recipients_text: z
    .string()
    .refine((value) => splitRecipients(value).length > 0, "Add at least one recipient")
    .refine(
      (value) => splitRecipients(value).every((number) => /^[+]?\d[\d\s-]{7,18}$/.test(number)),
      "Use one phone number per line or comma. Numbers must contain 8-19 digits.",
    ),
  requested_deadline: z.string().optional(),
  requested_send_at: z.string().optional(),
});
type SmsValues = z.infer<typeof smsSchema>;

function StandardRequest({ services, initialService }: { services: ServiceItem[]; initialService: string }) {
  const toast = useToast();
  const [created, setCreated] = useState<CreatedRequest | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const form = useForm<z.input<typeof standardSchema>, unknown, z.output<typeof standardSchema>>({
    resolver: zodResolver(standardSchema),
    defaultValues: { service_type: initialService, title: "", description: "", requested_deadline: "" },
  });
  useEffect(() => {
    form.setValue("service_type", initialService);
  }, [form, initialService]);
  const mutation = useApiMutation<CreatedRequest, StandardValues>(
    (values) => api.post("/client/requests", { ...values, request_data: {}, requested_deadline: values.requested_deadline || null }),
    {
      invalidate: [["client", "projects"], ["client", "dashboard"]],
      onSuccess: (result) => {
        setCreated(result);
        setPhotos([]);
        setPhotoError(null);
        toast.push(`Request ${result.public_id} submitted for review. You can now attach source files.`);
        form.reset();
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const photoUpload = useApiMutation<UploadedFile[], File[]>(
    (files) => {
      const data = new FormData();
      files.forEach((file) => data.append("uploads", file));
      return api.post<UploadedFile[]>("/client/files/bulk", data, { request_id: created!.id });
    },
    {
      invalidate: [["client", "files"], ["admin", "files"]],
      onSuccess: (result) => {
        toast.push(`${result.length} file(s) uploaded to ${created?.public_id}.`);
        setPhotos([]);
        setPhotoError(null);
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_0.9fr]">
      <div className="grid gap-5">
        {created ? (
          <>
            <SubmissionConfirmation
              requestId={created.id}
              publicId={created.public_id}
              note="You can attach source files below at any time."
            />
            <SectionCard title={`Attach source files for ${created.public_id}`} description="Photos, documents or archives">
              <div className="space-y-3">
                <input
                  className="cs-input"
                  type="file"
                  multiple
                  accept="image/*,.pdf,.doc,.docx,.psd,.ai,.zip,.mp4,.mov,.webm"
                  onChange={(event) => {
                    const selected = validateFiles(Array.from(event.target.files || []));
                    setPhotos(selected.valid);
                    setPhotoError(selected.error);
                  }}
                />
                {photoError && <p className="text-xs text-danger">{photoError}</p>}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    className="cs-btn-secondary"
                    type="button"
                    disabled={photos.length === 0 || photoError !== null || photoUpload.isPending}
                    onClick={() => photoUpload.mutate(photos)}
                  >
                    <Upload size={15} />
                    {photoUpload.isPending ? "Uploading…" : `Upload ${photos.length || ""} file(s)`}
                  </button>
                  <span className="text-xs text-muted">Up to 50 files, 100 MB each.</span>
                </div>
              </div>
            </SectionCard>
          </>
        ) : (
          <SectionCard title="Request details" description="Tell the team what you need">
            <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Service" error={form.formState.errors.service_type?.message}>
                  <select className="cs-input" {...form.register("service_type")}>
                    {services.map((service) => (
                      <option key={service.type} value={service.type}>{service.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Requested deadline" error={form.formState.errors.requested_deadline?.message}>
                  <input className="cs-input" type="date" {...form.register("requested_deadline")} />
                </Field>
              </div>
              <Field label="Title" error={form.formState.errors.title?.message}>
                <input className="cs-input" placeholder="Short summary of the request" {...form.register("title")} />
              </Field>
              <Field
                label="Requirements"
                error={form.formState.errors.description?.message}
                hint="Include formats, sizes, tone, references or anything the team should know."
              >
                <textarea className="cs-input min-h-36" placeholder="Describe the scope in detail…" {...form.register("description")} />
              </Field>
              <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                <GradientButton className="h-10 rounded-xl px-4 text-sm" type="submit" disabled={mutation.isPending} icon={<Send size={15} />}>
                  {mutation.isPending ? "Submitting…" : "Submit request"}
                </GradientButton>
                <p className="text-xs text-muted">Submitting creates a request for review. No work starts until a quotation is accepted.</p>
              </div>
            </form>
          </SectionCard>
        )}
      </div>
      <div className="grid h-fit gap-5">
        <NextSteps />
      </div>
    </div>
  );
}

function SmsRequest() {
  const toast = useToast();
  const [validation, setValidation] = useState<SmsValidation | null>(null);
  const [importResult, setImportResult] = useState<RecipientImport | null>(null);
  const [submitted, setSubmitted] = useState<{
    request_id: number;
    public_id: string;
    estimate: SmsEstimate;
    requested_send_at: string | null;
  } | null>(null);
  const form = useForm<z.input<typeof smsSchema>, unknown, z.output<typeof smsSchema>>({
    resolver: zodResolver(smsSchema),
    defaultValues: {
      title: "", description: "", message_text: "", recipients_text: "",
      requested_deadline: "", requested_send_at: "",
    },
  });
  const messageLength = form.watch("message_text").length;
  const recipientCount = splitRecipients(form.watch("recipients_text")).length;
  const importRecipients = useApiMutation<RecipientImport, File>(
    (file) => {
      const data = new FormData();
      data.append("upload", file);
      return api.post<RecipientImport>("/client/sms/import", data);
    },
    {
      onSuccess: (result) => {
        setImportResult(result);
        if (result.error) {
          toast.push(result.error, "error");
          return;
        }
        if (result.recipients.length === 0) {
          toast.push("No valid numbers were found in that file.", "error");
          return;
        }
        const current = splitRecipients(form.getValues("recipients_text"));
        const merged = Array.from(new Set([...current, ...result.recipients]));
        form.setValue("recipients_text", merged.join("\n"), { shouldValidate: true });
        toast.push(`Imported ${result.recipients.length} number(s). Review them before submitting.`);
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const validate = useApiMutation<SmsValidation, { recipients: string[]; message_text: string }>(
    (values) => api.post("/client/sms/validate", values),
    {
      onSuccess: (result) => setValidation(result),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const mutation = useApiMutation<
    {
      request_id: number;
      public_id: string;
      status: string;
      message: string;
      estimate: SmsEstimate;
      requested_send_at: string | null;
    },
    SmsValues
  >(
    (values) =>
      api.post("/client/sms-requests", {
        title: values.title,
        description: values.description || "",
        message_text: values.message_text,
        recipients: splitRecipients(values.recipients_text),
        requested_deadline: values.requested_deadline || null,
        requested_send_at: values.requested_send_at || null,
      }),
    {
      invalidate: [["client", "projects"], ["client", "dashboard"]],
      onSuccess: (result) => {
        setValidation(null);
        setImportResult(null);
        setSubmitted({
          request_id: result.request_id,
          public_id: result.public_id,
          estimate: result.estimate,
          requested_send_at: result.requested_send_at,
        });
        toast.push(`${result.message} No SMS has been sent.`);
        form.reset();
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const validateNow = () => {
    const values = form.getValues();
    const recipients = splitRecipients(values.recipients_text);
    if (!values.message_text || recipients.length === 0) {
      toast.push("Add a message and at least one recipient before validating.", "error");
      return;
    }
    validate.mutate({ recipients, message_text: values.message_text });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_0.9fr]">
      <div className="grid gap-5">
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p>
            <strong>No SMS has been sent.</strong> This form only submits a campaign request. An administrator must
            review and explicitly approve any sending.
          </p>
        </div>

        {submitted ? (
          <SubmissionConfirmation
            requestId={submitted.request_id}
            publicId={submitted.public_id}
            note="An administrator must review and explicitly approve any sending."
            estimate={submitted.estimate}
            requestedSendAt={submitted.requested_send_at}
          />
        ) : (
          <form className="grid gap-5" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
            <SectionCard title="Campaign details" description="What the message is and when it should go out">
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Campaign title" error={form.formState.errors.title?.message}>
                    <input className="cs-input" placeholder="Internal campaign name" {...form.register("title")} />
                  </Field>
                  <Field label="Requested deadline" error={form.formState.errors.requested_deadline?.message}>
                    <input className="cs-input" type="date" {...form.register("requested_deadline")} />
                  </Field>
                </div>
                <Field
                  label="Requested send time"
                  error={form.formState.errors.requested_send_at?.message}
                  hint="Optional. Approval is still required; submission never sends."
                >
                  <input className="cs-input" type="datetime-local" {...form.register("requested_send_at")} />
                </Field>
                <Field label="Description (optional)" error={form.formState.errors.description?.message}>
                  <textarea className="cs-input min-h-20" placeholder="Context for the operations team" {...form.register("description")} />
                </Field>
                <Field
                  label="Message text"
                  error={form.formState.errors.message_text?.message}
                  hint={`${messageLength.toLocaleString()} of 5,000 characters`}
                >
                  <textarea className="cs-input min-h-32" maxLength={5000} placeholder="Write the exact SMS text…" {...form.register("message_text")} />
                </Field>
              </div>
            </SectionCard>

            <SectionCard
              title="Recipients"
              description="Paste numbers or import a list"
              actions={
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {recipientCount} number{recipientCount === 1 ? "" : "s"}
                </span>
              }
            >
              <div className="space-y-4">
                <Field
                  label="Phone numbers"
                  error={form.formState.errors.recipients_text?.message}
                  hint="One number per line, or separated by commas."
                >
                  <textarea className="cs-input min-h-32 font-mono text-xs leading-6" placeholder={"+977 98XXXXXXXX\n+977 97XXXXXXXX"} {...form.register("recipients_text")} />
                </Field>

                <div className="rounded-lg border border-dashed border-line bg-slate-50/70 p-4">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold" htmlFor="recipient-file">
                    <FileUp size={15} className="text-brand-600" />
                    Import recipient list
                  </label>
                  <p className="mb-3 mt-1 text-xs leading-relaxed text-muted">
                    CSV or Excel (.xlsx). The first column named phone, mobile or contact_number is used.
                    Importing only fills the box above — nothing is sent.
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      id="recipient-file"
                      className="cs-input max-w-sm bg-white"
                      type="file"
                      accept=".csv,.txt,.xlsx,.xlsm"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) importRecipients.mutate(file);
                        event.target.value = "";
                      }}
                    />
                    {importRecipients.isPending && <span className="text-sm text-muted">Reading file…</span>}
                  </div>
                  {importResult && !importResult.error && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-100">
                        {importResult.accepted_count} valid
                      </span>
                      <span className="rounded-full bg-red-50 px-2.5 py-1 font-semibold text-danger ring-1 ring-red-100">
                        {importResult.invalid_count} invalid
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-600 ring-1 ring-slate-200">
                        {importResult.duplicate_count} duplicates
                      </span>
                      <span className="text-muted">{importResult.total_rows} rows read</span>
                      {importResult.invalid.length > 0 && (
                        <span className="w-full text-muted">Invalid: {importResult.invalid.slice(0, 5).join(", ")}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </SectionCard>

            <div className="flex flex-wrap items-center gap-3">
              <button className="cs-btn-secondary" type="button" disabled={validate.isPending} onClick={validateNow}>
                {validate.isPending ? "Validating…" : "Validate recipients"}
              </button>
              <GradientButton className="h-10 rounded-xl px-4 text-sm" type="submit" disabled={mutation.isPending} icon={<Send size={15} />}>
                {mutation.isPending ? "Submitting…" : "Submit SMS request"}
              </GradientButton>
            </div>

            {validation && (
              <div className="space-y-3">
                <SmsEstimatePanel
                  estimate={validation}
                  requestedSendAt={form.watch("requested_send_at")}
                  title="Validation result"
                  note="Estimates come from the server validator. No SMS has been sent."
                />
                {(validation.invalid.length > 0 || validation.duplicates.length > 0) && (
                  <div className="cs-panel p-5 text-sm">
                    {validation.invalid.length > 0 && <p className="text-danger">Invalid: {validation.invalid.join(", ")}</p>}
                    {validation.duplicates.length > 0 && <p className="mt-2 text-muted">Duplicates: {validation.duplicates.join(", ")}</p>}
                  </div>
                )}
              </div>
            )}
          </form>
        )}
      </div>

      <div className="grid h-fit gap-5">
        <NextSteps />
        <SectionCard title="Bulk SMS checklist" description="Before you submit">
          <ul className="grid gap-2 text-xs leading-relaxed text-muted">
            <li className="flex gap-2"><ClipboardList size={13} className="mt-0.5 shrink-0 text-brand-600" />Validate recipients to catch typos and duplicates.</li>
            <li className="flex gap-2"><MessageSquareText size={13} className="mt-0.5 shrink-0 text-brand-600" />Keep the message within the intended SMS units.</li>
            <li className="flex gap-2"><ShieldCheck size={13} className="mt-0.5 shrink-0 text-brand-600" />Approval is always required before sending.</li>
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}

export default function RequestService() {
  const [params] = useSearchParams();
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const [tab, setTab] = useState<"standard" | "sms">(params.get("queue") === "sms" ? "sms" : "standard");
  const requestedService = params.get("service") ?? "";

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Request a service"
        description="Submit your requirements for review. Nothing is sent, published or charged automatically."
      />
      <QueryPanel
        query={services}
        empty={<EmptyState title="No services are published" description="An administrator must publish a service before requests can be submitted." />}
      >
        {(data) => {
          const standardServices = data.filter((service) => service.queue_key !== "sms");
          const activeTab = tab === "sms" || standardServices.length === 0 ? "sms" : "standard";
          const initialService = standardServices.some((service) => service.type === requestedService)
            ? requestedService
            : standardServices[0]?.type ?? "custom";
          return (
            <>
              <div
                className="mb-5 inline-flex w-fit rounded-md border border-line bg-slate-50 p-0.5"
                role="tablist"
                aria-label="Request type"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "standard"}
                  disabled={standardServices.length === 0}
                  className={`rounded px-4 py-1.5 text-sm font-semibold transition-colors disabled:opacity-40 ${
                    activeTab === "standard" ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
                  }`}
                  onClick={() => setTab("standard")}
                >
                  Standard service
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "sms"}
                  className={`inline-flex items-center gap-1.5 rounded px-4 py-1.5 text-sm font-semibold transition-colors ${
                    activeTab === "sms" ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
                  }`}
                  onClick={() => setTab("sms")}
                >
                  <MessageSquareText size={14} />
                  Bulk SMS
                </button>
              </div>
              {activeTab === "standard" ? (
                <StandardRequest services={standardServices} initialService={initialService} />
              ) : (
                <SmsRequest />
              )}
            </>
          );
        }}
      </QueryPanel>
    </>
  );
}