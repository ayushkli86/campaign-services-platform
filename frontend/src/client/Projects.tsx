import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Download,
  History,
  MessageSquare,
  Send,
  Upload,
  Wallet,
} from "lucide-react";
import { api, downloadAttachment, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { bytes, dateText, label, money, relativeTime, REQUEST_STATUSES } from "../lib/format";
import type { Attachment, Message, Project, Quotation, SmsEstimate, StatusHistoryEntry } from "../lib/types";
import { validateFiles } from "../lib/files";
import { AttachmentPreview } from "../components/AttachmentPreview";
import { QueryPanel } from "../components/QueryPanel";
import { SmsEstimatePanel } from "../components/SmsEstimatePanel";
import { StatusTimeline } from "../components/StatusTimeline";
import { DataTable, EmptyState, Field, FilterBar, PageHeader, SectionCard, StatCard, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

const ACTIVE_STATUSES = ["working", "internal_review", "client_review", "revision_requested", "on_hold"];
const WAITING_ON_CLIENT = ["information_required", "client_review", "revision_requested"];

export default function ClientProjects() {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const projects = useApiQuery<Project[]>(
    ["client", "projects"], "/client/projects", status ? { status } : undefined, true, true,
  );

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Projects"
        description="All service requests and their current status. Statuses refresh automatically."
        actions={<Link to="/client/request-service" className="cs-btn-primary">New request</Link>}
      />
      <QueryPanel
        query={projects}
        empty={
          <div className="cs-panel">
            <EmptyState
              title="No projects yet"
              description="Submit a service request to create your first project."
              action={<Link to="/client/request-service" className="cs-btn-primary">Request a service</Link>}
            />
          </div>
        }
      >
        {(data) => {
          const needle = search.trim().toLowerCase();
          const rows = needle
            ? data.filter((row) =>
                [row.public_id, row.title, label(row.service_type), label(row.status)]
                  .some((value) => String(value).toLowerCase().includes(needle)),
              )
            : data;
          return (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Total requests" value={data.length} />
                <StatCard label="In progress" value={data.filter((item) => ACTIVE_STATUSES.includes(item.status)).length} hint="Active work" />
                <StatCard label="Awaiting you" value={data.filter((item) => WAITING_ON_CLIENT.includes(item.status)).length} hint="Needs your input" />
                <StatCard label="Completed" value={data.filter((item) => item.status === "finished").length} />
              </div>

              <FilterBar>
                <div className="w-full sm:w-64">
                  <Field label="Search">
                    <input
                      className="cs-input"
                      placeholder="Reference, title or service"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </Field>
                </div>
                <div className="w-full sm:w-52">
                  <Field label="Status">
                    <select id="status-filter" className="cs-input" value={status} onChange={(event) => setStatus(event.target.value)}>
                      <option value="">All statuses</option>
                      {REQUEST_STATUSES.map((value) => (
                        <option key={value} value={value}>{label(value)}</option>
                      ))}
                    </select>
                  </Field>
                </div>
              </FilterBar>

              <SectionCard
                title="Requests"
                description={`${rows.length} of ${data.length} shown`}
                padded={false}
              >
                <div className="grid gap-3 p-4 sm:grid-cols-2 md:hidden" aria-label="Project requests">
                  {rows.length > 0 ? rows.map((row) => (
                    <Link
                      key={row.id}
                      to={`/client/projects/${row.id}`}
                      className="group rounded-xl border border-line bg-white p-4 transition-colors hover:border-brand-300 hover:bg-brand-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-xs font-bold tracking-wide text-brand-700">{row.public_id}</span>
                        <StatusBadge value={row.status} />
                      </div>
                      <h3 className="mt-3 line-clamp-2 font-semibold text-ink group-hover:text-brand-700">{row.title}</h3>
                      <p className="mt-1 text-xs text-muted">{label(row.service_type)}</p>
                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                        <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} />{dateText(row.created_at)}</span>
                        <span className="font-semibold text-brand-700">View request <span aria-hidden="true">→</span></span>
                      </div>
                    </Link>
                  )) : (
                    <div className="col-span-full">
                      <EmptyState title={needle ? "No matching requests" : "No projects yet"} description={needle ? "Try a different search term or clear the filters." : "Submit a service request to create your first project."} />
                    </div>
                  )}
                </div>
                <div className="hidden md:block">
                  <DataTable
                    rows={rows}
                    rowKey={(row) => row.id}
                    emptyTitle={needle ? "No matching requests" : "No projects yet"}
                    emptyDescription={needle ? "Try a different search term or clear the filters." : "Submit a service request to create your first project."}
                    columns={[
                      { key: "id", header: "Reference", cell: (row) => <Link className="font-semibold text-brand-600 hover:text-brand-700" to={`/client/projects/${row.id}`}>{row.public_id}</Link> },
                      { key: "title", header: "Title", cell: (row) => <Link className="font-medium hover:text-brand-700" to={`/client/projects/${row.id}`}>{row.title}</Link> },
                      { key: "service", header: "Service", hideBelow: "sm", cell: (row) => <span className="text-muted">{label(row.service_type)}</span> },
                      { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                      { key: "created", header: "Created", hideBelow: "md", cell: (row) => <span className="whitespace-nowrap text-muted">{dateText(row.created_at)}</span> },
                    ]}
                  />
                </div>
              </SectionCard>
            </>
          );
        }}
      </QueryPanel>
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
  const [uploadInputKey, setUploadInputKey] = useState(0);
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

  const messageForm = useForm<z.input<typeof messageSchema>, unknown, z.output<typeof messageSchema>>({ resolver: zodResolver(messageSchema), defaultValues: { body: "" } });
  const revisionForm = useForm<z.input<typeof revisionSchema>, unknown, z.output<typeof revisionSchema>>({ resolver: zodResolver(revisionSchema), defaultValues: { body: "" } });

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
        setUploadInputKey((key) => key + 1);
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
        actions={
          <Link to="/client/projects" className="cs-btn-secondary">
            <ArrowLeft size={15} />
            Back to projects
          </Link>
        }
      />
      <QueryPanel query={project}>
        {(data) => (
          <div className="grid gap-5 lg:grid-cols-[1.5fr_0.9fr]">
            <div className="grid gap-5">
              <SectionCard
                title="Overview"
                description={`Reference ${data.public_id}`}
                actions={<StatusBadge value={data.status} />}
              >
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Service</dt>
                    <dd className="mt-1 text-sm">{label(data.service_type)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Created</dt>
                    <dd className="mt-1 text-sm">{dateText(data.created_at)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Deadline</dt>
                    <dd className="mt-1 inline-flex items-center gap-1.5 text-sm">
                      <CalendarDays size={14} className="text-muted" />
                      {data.deadline ? dateText(data.deadline) : "Not set"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Quoted amount</dt>
                    <dd className="mt-1 inline-flex items-center gap-1.5 text-sm">
                      <Wallet size={14} className="text-muted" />
                      {data.quote_amount != null ? money(data.quote_amount, data.currency || "NPR") : "Pending quotation"}
                    </dd>
                  </div>
                </dl>

                {data.description && (
                  <div className="mt-5 border-t border-line pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">Your brief</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-600">{data.description}</p>
                  </div>
                )}

                {data.request_data && Object.keys(data.request_data).length > 0 && (
                  <details className="mt-4 rounded-xl border border-line bg-white">
                    <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-brand-600">
                      Submitted form details
                    </summary>
                    <pre className="overflow-auto border-t border-line bg-slate-50 p-3 text-xs">
                      {JSON.stringify(data.request_data, null, 2)}
                    </pre>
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
              </SectionCard>

              <SectionCard title="Status timeline" description="Every change, newest first">
                <QueryPanel query={history}>
                  {(entries) => <StatusTimeline entries={entries} />}
                </QueryPanel>
              </SectionCard>

              <SectionCard title="Files" description="Sources you shared and deliverables from the team" padded={false}>
                <div className="border-b border-line p-5">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-0 flex-1 sm:max-w-sm">
                      <Field label="Upload source files">
                        <input
                          key={uploadInputKey}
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
                    </div>
                    <button
                      className="cs-btn-secondary"
                      type="button"
                      disabled={uploads.length === 0 || uploadError !== null || uploadFile.isPending}
                      onClick={() => uploadFile.mutate(uploads)}
                    >
                      <Upload size={15} />
                      {uploadFile.isPending ? "Uploading…" : `Upload ${uploads.length || ""} file(s)`}
                    </button>
                  </div>
                  {uploadError && <p className="mt-2 text-xs text-danger">{uploadError}</p>}
                  <p className="mt-2 text-xs text-muted">Up to 50 files at a time. Invalid files block the whole batch.</p>
                </div>
                <QueryPanel query={files} empty={<EmptyState title="No files yet" description="Uploaded files and approved deliverables will appear here." />}>
                  {(rows) => (
                    <DataTable
                      rows={rows}
                      rowKey={(row) => row.id}
                      columns={[
                        { key: "preview", header: "Preview", cell: (row) => <AttachmentPreview attachment={row} /> },
                        {
                          key: "name",
                          header: "File",
                          cell: (row) => (
                            <div className="min-w-0">
                              <p className="truncate font-medium" title={row.original_name}>{row.original_name}</p>
                              <p className="mt-0.5 text-xs text-muted">{bytes(row.size)} · v{row.version}</p>
                            </div>
                          ),
                        },
                        { key: "kind", header: "Kind", cell: (row) => <span className="capitalize text-muted">{label(row.kind)}</span> },
                        {
                          key: "download",
                          header: "",
                          className: "text-right",
                          cell: (row) => (
                            <button className="cs-btn-ghost" type="button" onClick={() => download.mutate(row.id)}>
                              <Download size={14} />
                              Download
                            </button>
                          ),
                        },
                      ]}
                    />
                  )}
                </QueryPanel>
              </SectionCard>

              <SectionCard title="Messages" description="Conversation with the project team" padded={false}>
                <div className="p-5">
                  <QueryPanel query={messages} empty={<EmptyState title="No messages yet" description="Messages about this project will appear here." />}>
                    {(rows) => {
                      const visible = rows.filter((row) => !row.is_internal);
                      if (visible.length === 0) return <EmptyState title="No messages yet" description="Messages about this project will appear here." />;
                      return (
                        <div className="grid gap-4">
                          {visible.map((row) => {
                            const mine = row.sender?.role === "client";
                            return (
                              <div key={row.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                                <div
                                  className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm ${
                                    mine ? "bg-brand-600 text-white" : "border border-line bg-slate-50 text-ink"
                                  }`}
                                >
                                  <p className={`text-[11px] ${mine ? "text-white/75" : "text-muted"}`}>
                                    {row.sender?.name || "Team"} · <span title={dateText(row.created_at)}>{relativeTime(row.created_at)}</span>
                                  </p>
                                  <p className="mt-1 whitespace-pre-wrap leading-relaxed">{row.body}</p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    }}
                  </QueryPanel>
                </div>
                <form
                  className="flex items-end gap-3 border-t border-line p-4"
                  onSubmit={messageForm.handleSubmit((values) => sendMessage.mutate(values))}
                >
                  <div className="flex-1">
                    <label className="sr-only" htmlFor="project-message">Message</label>
                    <textarea
                      id="project-message"
                      className="cs-input min-h-20 resize-y"
                      placeholder="Write a message…"
                      {...messageForm.register("body")}
                    />
                    {messageForm.formState.errors.body && (
                      <p className="mt-1 text-xs text-danger">{messageForm.formState.errors.body.message}</p>
                    )}
                  </div>
                  <button className="cs-btn-primary" type="submit" disabled={sendMessage.isPending}>
                    <Send size={15} />
                    {sendMessage.isPending ? "Sending…" : "Send"}
                  </button>
                </form>
              </SectionCard>
            </div>

            <div className="grid h-fit gap-5">
              <SectionCard
                title="Quotation"
                description="Commercials for this request"
                actions={
                  <Link className="text-sm font-semibold text-brand-600 hover:text-brand-700" to="/client/quotations">
                    All
                  </Link>
                }
              >
                <QueryPanel query={quotations} empty={<EmptyState title="No quotation yet" description="A quotation will appear here when issued." />}>
                  {(rows) => {
                    const quote = rows.find((item) => item.request_id === id);
                    if (!quote) return <EmptyState title="No quotation yet" description="A quotation will appear here when issued." />;
                    return (
                      <div className="text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold">{quote.public_id}</p>
                          <StatusBadge value={quote.status} />
                        </div>
                        <p className="mt-3 font-display text-2xl font-bold">{money(quote.total, quote.currency)}</p>
                        {quote.valid_until && (
                          <p className="mt-1 text-xs text-muted">Valid until {dateText(quote.valid_until)}</p>
                        )}
                        <Link
                          to="/client/quotations"
                          className={`mt-4 inline-flex items-center gap-1 text-sm font-semibold ${
                            quote.status === "sent" ? "text-brand-600 hover:text-brand-700" : "text-muted"
                          }`}
                        >
                          {quote.status === "sent" ? "Review and decide" : "View quotation"}
                          <ArrowLeft size={14} className="rotate-180" />
                        </Link>
                      </div>
                    );
                  }}
                </QueryPanel>
              </SectionCard>

              <SectionCard title="Request a revision" description="Ask for changes to the current draft">
                <form className="space-y-3" onSubmit={revisionForm.handleSubmit((values) => requestRevision.mutate(values))}>
                  <label className="sr-only" htmlFor="revision-body">Revision description</label>
                  <textarea
                    id="revision-body"
                    className="cs-input min-h-24"
                    placeholder="Describe what should change…"
                    {...revisionForm.register("body")}
                  />
                  {revisionForm.formState.errors.body && (
                    <p className="text-xs text-danger">{revisionForm.formState.errors.body.message}</p>
                  )}
                  <button className="cs-btn-secondary" type="submit" disabled={requestRevision.isPending}>
                    <MessageSquare size={15} />
                    {requestRevision.isPending ? "Submitting…" : "Submit revision"}
                  </button>
                </form>
                <div className="mt-5 border-t border-line pt-4">
                  <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                    <History size={13} />
                    Revision history
                  </p>
                  <QueryPanel query={revisions} empty={<EmptyState title="No revisions requested" description="Revision requests will appear here." />}>
                    {(rows) => (
                      <ul className="grid gap-2">
                        {rows.map((row) => (
                          <li key={row.id} className="rounded-xl border border-line bg-white p-4 text-xs">
                            <p className="whitespace-pre-wrap text-sm">{row.body}</p>
                            <p className="mt-1.5 inline-flex items-center gap-1 text-muted">
                              {row.resolved ? <CheckCircle2 size={12} className="text-brand-600" /> : null}
                              {row.resolved ? "Resolved" : "Open"} · {dateText(row.created_at)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </QueryPanel>
                </div>
              </SectionCard>

              <div className="rounded-xl border border-line bg-brand-50/30 p-5 text-xs leading-relaxed text-muted">
                Statuses update automatically. If you are unsure what a status means, open
                {" "}<Link className="font-semibold text-brand-600 hover:text-brand-700" to="/client/support">Support</Link>{" "}
                and include this project reference.
              </div>
            </div>
          </div>
        )}
      </QueryPanel>
    </>
  );
}