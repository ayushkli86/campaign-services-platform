import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { splitRecipients } from "../lib/format";
import { validateFiles } from "../lib/files";
import type { ServiceItem, SmsEstimate, SmsValidation } from "../lib/types";
import { useToast } from "../components/Toast";
import { QueryPanel } from "../components/QueryPanel";
import { SmsEstimatePanel } from "../components/SmsEstimatePanel";
import { EmptyState, Field, PageHeader } from "../components/ui";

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
      <section className="cs-panel mt-5 border-emerald-200 bg-emerald-50/60 p-6" aria-label="Submission confirmation">
        <h2 className="font-display font-bold">Request {publicId} submitted</h2>
        <p className="mt-2 text-sm text-muted">
          It has been routed to the operations team for review. {note} Track progress from your portal —
          you will not be taken to the admin panel.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link className="cs-btn-secondary" to={`/client/projects/${requestId}`}>View request status</Link>
          <span className="text-xs text-muted">Submitted for review · nothing sent or published automatically</span>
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
  const form = useForm<StandardValues>({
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
    <>
    <form className="cs-panel space-y-4 p-6" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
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
        <input className="cs-input" {...form.register("title")} />
      </Field>
      <Field label="Requirements" error={form.formState.errors.description?.message}>
        <textarea className="cs-input min-h-36" {...form.register("description")} />
      </Field>
      <p className="text-xs text-muted">Submitting creates a request for review. No work starts until a quotation is accepted.</p>
      <button className="cs-btn-primary" type="submit" disabled={mutation.isPending}>Submit request</button>
    </form>
      {created && (
        <SubmissionConfirmation
          requestId={created.id}
          publicId={created.public_id}
          note="You can attach source files below at any time."
        />
      )}
      {created && (
        <section className="cs-panel mt-5 space-y-3 p-6" aria-label="Attach source files">
          <div>
            <h2 className="font-display font-bold">Attach source files for {created.public_id}</h2>
            <p className="text-sm text-muted">
              Select photos or other source material. Files are stored privately and shown to administrators only.
              You can add more later from the project page.
            </p>
          </div>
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
              {photoUpload.isPending ? "Uploading…" : `Upload ${photos.length || ""} file(s)`}
            </button>
            <span className="text-xs text-muted">Up to 50 files, 100 MB each.</span>
          </div>
        </section>
      )}
    </>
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
  const form = useForm<SmsValues>({
    resolver: zodResolver(smsSchema),
    defaultValues: {
      title: "", description: "", message_text: "", recipients_text: "",
      requested_deadline: "", requested_send_at: "",
    },
  });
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

  return (
    <>
    <form className="space-y-5" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
      <div className="border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <strong>No SMS has been sent.</strong> This form only submits a campaign request. An administrator must review and explicitly approve any sending.
      </div>
      <div className="cs-panel space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Campaign title" error={form.formState.errors.title?.message}>
            <input className="cs-input" {...form.register("title")} />
          </Field>
          <Field label="Requested deadline" error={form.formState.errors.requested_deadline?.message}>
            <input className="cs-input" type="date" {...form.register("requested_deadline")} />
          </Field>
          <Field
            label="Requested send time"
            error={form.formState.errors.requested_send_at?.message}
            hint="Optional. Approval is still required; submission never sends."
          >
            <input className="cs-input" type="datetime-local" {...form.register("requested_send_at")} />
          </Field>
        </div>
        <Field label="Description (optional)" error={form.formState.errors.description?.message}>
          <textarea className="cs-input min-h-20" {...form.register("description")} />
        </Field>
        <Field
          label="Recipients"
          error={form.formState.errors.recipients_text?.message}
          hint="Type numbers below or import a CSV/XLSX file with a 'phone' column."
        >
          <textarea className="cs-input min-h-32" placeholder="+977 98XXXXXXXX" {...form.register("recipients_text")} />
        </Field>
        <div className="rounded-lg border border-line bg-surface-2 p-4">
          <label className="text-sm font-semibold" htmlFor="recipient-file">Import recipient list</label>
          <p className="mb-3 text-xs text-muted">
            CSV or Excel (.xlsx). The first column named phone, mobile or contact_number is used.
            Importing only fills the box above — nothing is sent.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              id="recipient-file"
              className="cs-input max-w-sm"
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
            <p className="mt-3 text-sm text-muted">
              <strong>{importResult.accepted_count}</strong> valid ·{" "}
              <strong>{importResult.invalid_count}</strong> invalid ·{" "}
              <strong>{importResult.duplicate_count}</strong> duplicates ·{" "}
              {importResult.total_rows} rows read
              {importResult.invalid.length > 0 && <> — invalid: {importResult.invalid.slice(0, 5).join(", ")}</>}
            </p>
          )}
        </div>
        <Field label="Message text" error={form.formState.errors.message_text?.message}>
          <textarea className="cs-input min-h-32" maxLength={5000} {...form.register("message_text")} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <button
            className="cs-btn-secondary"
            type="button"
            disabled={validate.isPending}
            onClick={() => {
              const values = form.getValues();
              const recipients = splitRecipients(values.recipients_text);
              if (!values.message_text || recipients.length === 0) {
                toast.push("Add a message and at least one recipient before validating.", "error");
                return;
              }
              validate.mutate({ recipients, message_text: values.message_text });
            }}
          >
            {validate.isPending ? "Validating…" : "Validate recipients"}
          </button>
          <button className="cs-btn-primary" type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Submitting…" : "Submit SMS request"}
          </button>
        </div>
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
    {submitted && (
      <SubmissionConfirmation
        requestId={submitted.request_id}
        publicId={submitted.public_id}
        note="An administrator must review and explicitly approve any sending."
        estimate={submitted.estimate}
        requestedSendAt={submitted.requested_send_at}
      />
    )}
    </>
  );
}

export default function RequestService() {
  const [params] = useSearchParams();
  const services = useApiQuery<ServiceItem[]>(["public", "services"], "/public/services");
  const [tab, setTab] = useState<"standard" | "sms">(params.get("queue") === "sms" ? "sms" : "standard");
  const requestedService = params.get("service") ?? "";

  return (
    <>
      <PageHeader eyebrow="Client portal" title="Request a service" description="Submit your requirements for review. Nothing is sent, published or charged automatically." />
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
              <div className="mb-5 flex gap-2 border-b border-line" role="tablist" aria-label="Request type">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "standard"}
                  disabled={standardServices.length === 0}
                  className={`border-b-2 px-4 py-2 text-sm font-semibold disabled:opacity-40 ${activeTab === "standard" ? "border-brand-600 text-brand-600" : "border-transparent text-muted"}`}
                  onClick={() => setTab("standard")}
                >
                  Standard service
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "sms"}
                  className={`border-b-2 px-4 py-2 text-sm font-semibold ${activeTab === "sms" ? "border-brand-600 text-brand-600" : "border-transparent text-muted"}`}
                  onClick={() => setTab("sms")}
                >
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
