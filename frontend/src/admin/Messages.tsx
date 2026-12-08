import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText } from "../lib/format";
import type { Message, Project } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, Field, PageHeader } from "../components/ui";
import { useToast } from "../components/Toast";
import { useAuth } from "../lib/auth";

const schema = z.object({ body: z.string().min(1, "Enter a message").max(10000), is_internal: z.boolean().default(false) });
type Values = z.infer<typeof schema>;

export default function AdminMessages() {
  const reduceMotion = useReducedMotion();
  const toast = useToast();
  const { user } = useAuth();
  const canBroadcast = user?.role === "admin" || user?.role === "super_admin" || user?.role === "manager";
  const [requestId, setRequestId] = useState<number | "">("");
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [broadcastPriority, setBroadcastPriority] = useState<"info" | "important" | "urgent">("info");
  const projects = useApiQuery<Project[]>(["admin", "projects"], "/admin/projects");
  const messages = useApiQuery<Message[]>(
    ["admin", "messages", requestId], "/admin/messages",
    requestId ? { request_id: requestId } : undefined, Boolean(requestId), true,
  );
  const broadcast = useApiMutation<{ sent: number; priority: string }, { title: string; body: string; priority: string }>(
    (values) => api.post("/admin/notifications/broadcast", values),
    {
      invalidate: [["admin", "notifications"]],
      onSuccess: (result) => {
        toast.push(`Alert delivered to ${result.sent} active client account${result.sent === 1 ? "" : "s"}.`);
        setBroadcastTitle("");
        setBroadcastBody("");
        setBroadcastPriority("info");
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { body: "", is_internal: false } });
  const send = useApiMutation<Message, Values>(
    (values) => api.post("/admin/messages", { request_id: requestId, body: values.body, is_internal: values.is_internal }),
    {
      invalidate: [["admin", "messages", requestId]],
      onSuccess: () => { toast.push(form.getValues("is_internal") ? "Internal note recorded." : "Message sent to the client."); form.reset({ body: "", is_internal: false }); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
      <>
      <PageHeader eyebrow="Operations center" title="Messages & alerts" description="Send project messages, staff-only notes, or an in-app alert to every active client." />
      {canBroadcast && <motion.section initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.28 }} className="cs-panel mb-5 overflow-hidden">
        <div className="border-b border-line bg-gradient-to-r from-brand-50 to-white px-5 py-4 sm:px-6">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-brand-700">Client communications</p>
          <h2 className="mt-1 font-display text-lg font-bold text-ink">Broadcast an alert</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">This creates a persistent in-app notification for all active client accounts. Clients can read it later from their Notifications page. It does not send SMS or email.</p>
        </div>
        <form className="grid gap-4 p-5 sm:p-6" onSubmit={(event) => {
          event.preventDefault();
          broadcast.mutate({ title: broadcastTitle.trim(), body: broadcastBody.trim(), priority: broadcastPriority });
        }}>
          <div className="grid gap-4 sm:grid-cols-[1fr_190px]">
            <Field label="Alert title">
              <input className="cs-input" value={broadcastTitle} onChange={(event) => setBroadcastTitle(event.target.value)} minLength={3} maxLength={200} required placeholder="e.g. Planned service maintenance" />
            </Field>
            <Field label="Priority">
              <select className="cs-input" value={broadcastPriority} onChange={(event) => setBroadcastPriority(event.target.value as typeof broadcastPriority)}>
                <option value="info">Information</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </select>
            </Field>
          </div>
          <Field label="Message" hint={`${broadcastBody.length}/5000 characters`}>
            <textarea className="cs-input min-h-28" value={broadcastBody} onChange={(event) => setBroadcastBody(event.target.value)} maxLength={5000} required placeholder="Write the update clients need to know…" />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">Recipients: active client accounts only. Staff accounts are excluded.</p>
            <button className="cs-btn-primary" type="submit" disabled={broadcast.isPending || broadcastTitle.trim().length < 3 || !broadcastBody.trim()}>
              {broadcast.isPending ? "Sending alert…" : "Send alert to all clients"}
            </button>
          </div>
        </form>
      </motion.section>}
      <motion.div initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.25, delay: reduceMotion ? 0 : 0.04 }} className="cs-panel max-w-xl p-5 sm:p-6">
        <Field label="Project" hint="Internal notes marked below are never visible in client views.">
          <select className="cs-input" value={requestId} onChange={(event) => setRequestId(event.target.value ? Number(event.target.value) : "")}>
            <option value="">Choose a project</option>
            {projects.data?.map((project) => <option key={project.id} value={project.id}>{project.public_id} · {project.title}</option>)}
          </select>
        </Field>
      </motion.div>
      {!requestId ? (
        <div className="cs-panel mt-5"><EmptyState title="Select a project" description="Messages for the selected project will appear here." /></div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
          <motion.section initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.28 }} className="cs-panel p-5 sm:p-6">
            <h2 className="font-display font-bold">Conversation</h2>
            <QueryPanel query={messages} empty={<EmptyState title="No messages yet" description="There are no messages for this project." />}>
              {(rows) => (
                <div className="mt-4 grid gap-3">
                  {rows.map((row) => (
                    <motion.article key={row.id} initial={reduceMotion ? false : { opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.2 }} className={`rounded border p-3 ${row.is_internal ? "border-amber-200 bg-amber-50" : "border-line"}`}>
                      <p className="text-xs text-muted">{row.sender?.name || "Unknown"} · {dateText(row.created_at)}</p>
                      {row.is_internal && <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Internal — client cannot see this</p>}
                      <p className="mt-1 whitespace-pre-wrap text-sm">{row.body}</p>
                    </motion.article>
                  ))}
                </div>
              )}
            </QueryPanel>
          </motion.section>
          <motion.form initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.28, delay: reduceMotion ? 0 : 0.06 }} className="cs-panel h-fit space-y-3 p-5" onSubmit={form.handleSubmit((values) => send.mutate(values))}>
            <h2 className="font-display font-bold">New message</h2>
            <textarea className="cs-input min-h-32" {...form.register("body")} />
            {form.formState.errors.body && <p className="text-xs text-danger">{form.formState.errors.body.message}</p>}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...form.register("is_internal")} /> Internal note (staff only)
            </label>
            <button className="cs-btn-primary" type="submit" disabled={send.isPending}>Send</button>
          </motion.form>
        </div>
      )}
    </>
  );
}