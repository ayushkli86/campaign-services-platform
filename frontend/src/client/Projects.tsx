import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, downloadAttachment, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { bytes, dateText, label, money, REQUEST_STATUSES } from "../lib/format";
import type { Attachment, Message, Project, Quotation, SmsEstimate, StatusHistoryEntry } from "../lib/types";
import { validateFiles } from "../lib/files";
import { AttachmentPreview } from "../components/AttachmentPreview";
import { QueryPanel } from "../components/QueryPanel";
import { SmsEstimatePanel } from "../components/SmsEstimatePanel";
import { StatusTimeline } from "../components/StatusTimeline";
import { DataTable, EmptyState, Field, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

export default function ClientProjects() {
  const [status, setStatus] = useState("");
  const projects = useApiQuery<Project[]>(
    ["client", "projects"], "/client/projects", status ? { status } : undefined, true, true,
  );
  return (
    <>
      <PageHeader eyebrow="Client portal" title="Projects" description="All service requests and their current status. Statuses refresh automatically." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="text-sm text-muted" htmlFor="status-filter">Filter by status</label>
        <select id="status-filter" className="cs-input max-w-52" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {REQUEST_STATUSES.map((value) => (
            <option key={value} value={value}>{label(value)}</option>
          ))}
        </select>
      </div>
      <div className="cs-panel">
        <QueryPanel query={projects} empty={<EmptyState title="No projects yet" description="Submit a service request to create your first project." />}>
          {(data) => (
            <DataTable
              rows={data}
              rowKey={(row) => row.id}
              columns={[
                { key: "id", header: "Reference", cell: (row) => <Link className="font-semibold text-brand-600" to={`/client/projects/${row.id}`}>{row.public_id}</Link> },
                { key: "title", header: "Title", cell: (row) => row.title },
                { key: "service", header: "Service", cell: (row) => label(row.service_type) },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                { key: "created", header: "Created", cell: (row) => dateText(row.created_at) },
              ]}
            />
          )}
        </QueryPanel>
      </div>
    </>
  );
}

const messageSchema = z.object({ body: z.string().min(1, "Enter a message").max(5000) });
const revisionSchema = z.object({ body: z.string().min(1, "Describe the revision").max(5000) });

export function ClientProjectDetail() {
  const { id: idParam = "" } = useParams();
  const id = Number(idParam);
  const toast = useToast();
  const [uploads, setUploads] = useState<File[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const project = useApiQuery<Project>(["client", "projects", id], `/client/projects/${id}`, undefined, Number.isFinite(id), true);
  const files = useApiQuery<Attachment[]>(["client", "files", id], "/client/files", { request_id: id }, Number.isFinite(id), true);
  const messages = useApiQuery<Message[]>(["client", "messages", id], "/client/messages", { request_id: id }, Number.isFinite(id), true);
  const revisions = useApiQuery<Array<{ id: number; body: string; resolved: boolean; created_at?: string }>>(
    ["client", "revisions", id], `/client/requests/${id}/revisions`, undefined, Number.isFinite(id), true,
  );
  const history = useApiQuery<StatusHistoryEntry[]>(
    ["client", "status-history", id], `/client/requests/${id}/status-history`, undefined, Number.isFinite(id), true,
  );
  const quotations = useApiQuery<Quotation[]>(["client", "quotations"], "/client/quotations", undefined, true, true);

  const messageForm = useForm<z.infer<typeof messageSchema>>({ resolver: zodResolver(messageSchema), defaultValues: { body: "" } });
  const revisionForm = useForm<z.infer<typeof revisionSchema>>({ resolver: zodResolver(revisionSchema), defaultValues: { body: "" } });

  const sendMessage = useApiMutation<Message, z.infer<typeof messageSchema>>(
    (values) => api.post("/client/messages", { request_id: id, body: values.body }),
    {
      invalidate: [["client", "messages", id]],
      onSuccess: () => { toast.push("Message sent."); messageForm.reset(); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const requestRevision = useApiMutation<{ id: number }, z.infer<typeof revisionSchema>>(
    (values) => api.post(`/client/requests/${id}/revision`, values),
    {
      invalidate: [["client", "revisions", id], ["client", "projects"]],
      onSuccess: () => { toast.push("Revision requested."); revisionForm.reset(); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const uploadFile = useApiMutation<Attachment[], File[]>(
    (files) => {
      const data = new FormData();
      files.forEach((file) => data.append("uploads", file));
      return api.post("/client/files/bulk", data, { request_id: id });
    },
    {
      invalidate: [["client", "files", id], ["admin", "files"]],
      onSuccess: (result) => {
        toast.push(`${result.length} source file(s) uploaded.`);
        setUploads([]);
        setUploadError(null);
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const download = useApiMutation<void, number>(
    (fileId) => downloadAttachment(fileId),
    { onError: (error) => toast.push(errorMessage(error), "error") },
  );

  if (!Number.isFinite(id)) return <EmptyState title="Invalid project" description="This project reference is not valid." />;

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title={project.data?.title || `Project #${id}`}
        description={project.data?.public_id ? `Reference ${project.data.public_id} · live status updates` : undefined}
        actions={<Link to="/client/projects" className="cs-btn-secondary">Back to projects</Link>}
      />
      <QueryPanel query={project}>
        {(data) => (
          <div className="grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
            <div className="grid gap-5">
              <section className="cs-panel p-6">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge value={data.status} />
                  <span className="text-xs text-muted">Service: {label(data.service_type)}</span>
                  {data.deadline && <span className="text-xs text-muted">Deadline: {dateText(data.deadline)}</span>}
                </div>
                {data.description && <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-muted">{data.description}</p>}
                {data.quote_amount != null && <p className="mt-3 text-sm">Quoted: {money(data.quote_amount, data.currency || "NPR")}</p>}
                {data.request_data && Object.keys(data.request_data).length > 0 && (
                  <details className="mt-4">
                    <summary className="cursor-pointer text-sm font-semibold text-brand-600">Submitted details</summary>
                    <pre className="mt-2 overflow-auto rounded bg-slate-50 p-3 text-xs">{JSON.stringify(data.request_data, null, 2)}</pre>
                  </details>
                )}
                {data.service_type === "bulk_sms" && data.request_data && "sms_estimate" in data.request_data && (
                  <div className="mt-5">
                    <SmsEstimatePanel
                      estimate={data.request_data.sms_estimate as SmsEstimate}
                      requestedSendAt={data.request_data.requested_send_at as string | null | undefined}
                      title="Submitted SMS estimate"
                      note="Saved with this request when it was submitted. A formal quotation is still required."
                    />
                  </div>
                )}
              </section>

              <section className="cs-panel" aria-label="Status timeline">
                <div className="border-b border-line px-5 py-4"><h2 className="font-display font-bold">Status timeline</h2></div>
                <div className="p-5">
                  <QueryPanel query={history}>
                    {(entries) => <StatusTimeline entries={entries} />}
                  </QueryPanel>
                </div>
              </section>

              <section className="cs-panel">
                <div className="border-b border-line px-5 py-4"><h2 className="font-display font-bold">Files</h2></div>
                <div className="space-y-4 p-5">
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label="Upload source files">
                      <input
                        className="cs-input"
                        type="file"
                        multiple
                        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,.psd,.ai,.mp4,.mov,.webm,.mkv"
                        onChange={(event) => {
                          const selected = validateFiles(Array.from(event.target.files || []));
                          setUploads(selected.valid);
                          setUploadError(selected.error);
                        }}
                      />
                    </Field>
                    <button
                      className="cs-btn-secondary"
                      type="button"
                      disabled={uploads.length === 0 || uploadError !== null || uploadFile.isPending}
                      onClick={() => uploadFile.mutate(uploads)}
                    >
                      {uploadFile.isPending ? "Uploading…" : `Upload ${uploads.length || ""} file(s)`}
                    </button>
                  </div>
                  {uploadError && <p className="text-xs text-danger">{uploadError}</p>}
                  <p className="text-xs text-muted">Up to 50 files at a time. Invalid files block the whole batch.</p>
                  <QueryPanel query={files} empty={<EmptyState title="No files yet" description="Uploaded files and approved deliverables will appear here." />}>
                    {(rows) => (
                      <DataTable
                        rows={rows}
                        rowKey={(row) => row.id}
                        columns={[
                          { key: "preview", header: "Preview", cell: (row) => <AttachmentPreview attachment={row} /> },
                          { key: "name", header: "File", cell: (row) => row.original_name },
                          { key: "kind", header: "Kind", cell: (row) => label(row.kind) },
                          { key: "size", header: "Size", cell: (row) => bytes(row.size) },
                          { key: "version", header: "Version", cell: (row) => `v${row.version}` },
                          { key: "download", header: "Action", cell: (row) => <button className="cs-btn-ghost" type="button" onClick={() => download.mutate(row.id)}>Download</button> },
                        ]}
                      />
                    )}
                  </QueryPanel>
                </div>
              </section>

              <section className="cs-panel">
                <div className="border-b border-line px-5 py-4"><h2 className="font-display font-bold">Messages</h2></div>
                <div className="space-y-4 p-5">
                  <QueryPanel query={messages} empty={<EmptyState title="No messages yet" description="Messages about this project will appear here." />}>
                    {(rows) => {
                      const visible = rows.filter((row) => !row.is_internal);
                      if (visible.length === 0) return <EmptyState title="No messages yet" description="Messages about this project will appear here." />;
                      return (
                        <div className="grid gap-3">
                          {visible.map((row) => (
                            <div key={row.id} className="rounded border border-line p-3">
                              <p className="text-xs text-muted">{row.sender?.name || "Team"} · {dateText(row.created_at)}</p>
                              <p className="mt-1 whitespace-pre-wrap text-sm">{row.body}</p>
                            </div>
                          ))}
                        </div>
                      );
                    }}
                  </QueryPanel>
                  <form className="flex flex-col gap-2" onSubmit={messageForm.handleSubmit((values) => sendMessage.mutate(values))}>
                    <textarea className="cs-input min-h-20" placeholder="Write a message" {...messageForm.register("body")} />
                    {messageForm.formState.errors.body && <p className="text-xs text-danger">{messageForm.formState.errors.body.message}</p>}
                    <button className="cs-btn-primary self-start" type="submit" disabled={sendMessage.isPending}>Send message</button>
                  </form>
                </div>
              </section>
            </div>

            <div className="grid h-fit gap-5">
              <section className="cs-panel p-5">
                <h2 className="font-display font-bold">Quotation</h2>
                <QueryPanel query={quotations} empty={<EmptyState title="No quotation yet" description="A quotation will appear here when issued." />}>
                  {(rows) => {
                    const quote = rows.find((item) => item.request_id === id);
                    if (!quote) return <EmptyState title="No quotation yet" description="A quotation will appear here when issued." />;
                    return (
                      <div className="mt-3 text-sm">
                        <p className="font-semibold">{quote.public_id} · {label(quote.status)}</p>
                        <p className="mt-2 text-lg font-bold">{money(quote.total, quote.currency)}</p>
                        <Link to="/client/quotations" className="mt-3 inline-block text-sm font-semibold text-brand-600">Review quotation →</Link>
                      </div>
                    );
                  }}
                </QueryPanel>
              </section>
              <section className="cs-panel p-5">
                <h2 className="font-display font-bold">Request a revision</h2>
                <form className="mt-3 space-y-3" onSubmit={revisionForm.handleSubmit((values) => requestRevision.mutate(values))}>
                  <textarea className="cs-input min-h-24" placeholder="Describe what should change" {...revisionForm.register("body")} />
                  {revisionForm.formState.errors.body && <p className="text-xs text-danger">{revisionForm.formState.errors.body.message}</p>}
                  <button className="cs-btn-secondary" type="submit" disabled={requestRevision.isPending}>Submit revision</button>
                </form>
                <div className="mt-4">
                  <QueryPanel query={revisions} empty={<EmptyState title="No revisions requested" description="Revision requests will appear here." />}>
                    {(rows) => (
                      <div className="grid gap-2">
                        {rows.map((row) => (
                          <div key={row.id} className="rounded border border-line p-2 text-xs">
                            <p className="whitespace-pre-wrap">{row.body}</p>
                            <p className="mt-1 text-muted">{row.resolved ? "Resolved" : "Open"} · {dateText(row.created_at)}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </QueryPanel>
                </div>
              </section>
            </div>
          </div>
        )}
      </QueryPanel>
    </>
  );
}
