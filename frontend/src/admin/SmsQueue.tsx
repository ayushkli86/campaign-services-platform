import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label, money, safeJson } from "../lib/format";
import type { SmsCampaign, SmsProviderStatus, SmsRecipient } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { SmsEstimatePanel } from "../components/SmsEstimatePanel";
import { ConfirmDialog, DataTable, EmptyState, Field, PageHeader, StatCard, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

type Action = { campaign: SmsCampaign; action: "approve" | "clean" | "pause" | "cancel" | "execute" };
type ConfirmState = Action | { campaign: SmsCampaign; action: "reconcile"; payload: { results: unknown[]; status: string } } | null;

const reconcileSchema = z.object({
  status: z.enum(["delivery_confirmed", "delivery_failed", "partially_delivered"]),
  resultsText: z.string().min(2, "Paste provider results as JSON"),
});
type ReconcileValues = z.infer<typeof reconcileSchema>;

const UNSENT_STATUSES = new Set([
  "awaiting_review", "validation_failed", "awaiting_quote", "awaiting_client_approval",
  "awaiting_payment", "approved", "ready_to_send", "paused",
]);

function canImport(id: number, batches?: SmsCampaign[] | null, queue?: SmsCampaign[] | null): boolean {
  const campaign = batches?.find((row) => row.id === id) || queue?.find((row) => row.id === id);
  return Boolean(campaign && UNSENT_STATUSES.has(campaign.status));
}

export default function SmsQueue() {
  const toast = useToast();
  const [selected, setSelected] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const queue = useApiQuery<SmsCampaign[]>(["admin", "sms", "queue"], "/admin/sms-queue", undefined, true, true);
  const batches = useApiQuery<SmsCampaign[]>(["admin", "sms", "batches"], "/admin/sms/batches");
  const credits = useApiQuery<SmsProviderStatus>(["admin", "sms", "credits"], "/admin/aakashsms/credits");
  const recipients = useApiQuery<SmsRecipient[]>(
    ["admin", "sms", "recipients", selected], "/admin/sms-campaigns/" + selected + "/recipients", undefined, selected !== null,
  );
  const selectedCampaign = batches.data?.find((row) => row.id === selected)
    || queue.data?.find((row) => row.id === selected);
  const form = useForm<z.input<typeof reconcileSchema>, unknown, z.output<typeof reconcileSchema>>({
    resolver: zodResolver(reconcileSchema),
    defaultValues: { status: "delivery_confirmed", resultsText: "[]" },
  });

  const actionMutation = useApiMutation<unknown, Action>(
    ({ campaign, action }) => api.post(`/admin/sms-campaigns/${campaign.id}/${action}`),
    {
      invalidate: [["admin", "sms"], ["admin", "overview"]],
      onSuccess: (_result, variables) => {
        toast.push(variables.action === "execute" ? "Campaign submitted to the provider. Delivery is not confirmed." : `Campaign ${variables.action} completed.`);
        setConfirm(null);
      },
      onError: (error) => { toast.push(errorMessage(error), "error"); setConfirm(null); },
    },
  );
  const reconcileMutation = useApiMutation<unknown, { id: number; results: unknown[]; status: string }>(
    ({ id, results, status }) => api.post(`/admin/sms-campaigns/${id}/reconcile`, { results, status }),
    {
      invalidate: [["admin", "sms"]],
      onSuccess: () => { toast.push("Campaign reconciled from provider-supplied results."); setConfirm(null); form.reset(); },
      onError: (error) => { toast.push(errorMessage(error), "error"); setConfirm(null); },
    },
  );
  const importMutation = useApiMutation<
    { added: number; recipient_count: number; invalid_count: number; status: string; note: string },
    File
  >(
    (file) => {
      const data = new FormData();
      data.append("upload", file);
      return api.post(`/admin/sms-campaigns/${selected}/import`, data);
    },
    {
      invalidate: [["admin", "sms"], ["admin", "overview"]],
      onSuccess: (result) => toast.push(`${result.added} recipient(s) added. ${result.note}`),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  const ask = (campaign: SmsCampaign, action: Action["action"]) => setConfirm({ campaign, action });
  const confirmTitle: Record<string, string> = {
    approve: "Approve this campaign?",
    clean: "Clean invalid and duplicate recipients?",
    pause: "Pause unsent recipients?",
    cancel: "Cancel unsent recipients?",
    execute: "Send this campaign through the provider?",
    reconcile: "Reconcile campaign from provider results?",
  };
  const confirmDescription: Record<string, string> = {
    approve: "Approval only. No SMS will be sent by this action.",
    clean: "This removes invalid and duplicate recipients from the campaign before submission.",
    pause: "Only unsent recipients are paused. Messages already submitted are not affected.",
    cancel: "Only unsent recipients are cancelled. Messages already submitted are not affected.",
    execute: "This is an external action and may incur charges. Provider acceptance is not delivery confirmation. Do not retry an uncertain submission before reconciliation.",
    reconcile: "The supplied provider report will be applied to recipient records. No sending is performed.",
  };

  return (
    <>
      <PageHeader eyebrow="Operations center" title="Bulk SMS queue" description="Approval and sending are separate actions. Only administrators can send." />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="cs-panel p-5">
          <p className="cs-label">Provider status</p>
          {credits.isPending ? <p className="mt-2 text-sm text-muted">Checking…</p> : credits.isError ? (
            <p className="mt-2 text-sm text-danger">Unavailable: {errorMessage(credits.error)}</p>
          ) : !credits.data?.enabled ? (
            <p className="mt-2 text-sm text-muted">Disabled · {credits.data?.message}</p>
          ) : <p className="mt-2 text-sm font-semibold text-brand-600">Connected · credit check succeeded</p>}
          <p className="mt-2 text-xs text-muted">Secrets are configured server-side and are never displayed here.</p>
        </div>
        <QueryPanel query={queue}>
          {(rows) => <StatCard label="Campaigns needing action" value={rows.length} hint="Awaiting review, approved, queued or uncertain" />}
        </QueryPanel>
        <QueryPanel query={batches}>
          {(rows) => <StatCard label="All campaigns" value={rows.length} hint="From the live campaign list" />}
        </QueryPanel>
      </div>

      <section className="cs-panel">
        <div className="border-b border-line px-5 py-4"><h2 className="font-display font-bold">Campaigns</h2></div>
        <QueryPanel query={queue} empty={<EmptyState title="No campaigns awaiting action" description="Submitted SMS campaigns will appear here for review." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "id", header: "Campaign", cell: (row) => <button className="font-semibold text-brand-600" type="button" onClick={() => setSelected(row.id)}>#{row.id}</button> },
                { key: "request", header: "Request", cell: (row) => row.public_id || `#${row.request_id}` },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                { key: "count", header: "Recipients", cell: (row) => row.recipient_count },
                { key: "accepted", header: "Accepted", hideBelow: "md", cell: (row) => row.accepted_count ?? "—" },
                { key: "invalid", header: "Invalid", hideBelow: "md", cell: (row) => row.invalid_count ?? "—" },
                {
                  key: "estimate",
                  header: "Estimate",
                  cell: (row) => row.estimate ? (
                    <span>
                      <strong>{money(row.estimate.total_npr, row.estimate.currency)}</strong>
                      <span className="block text-xs text-muted">{row.estimate.estimated_credits} SMS credit(s)</span>
                    </span>
                  ) : "—",
                },
                { key: "created", header: "Created", hideBelow: "lg", cell: (row) => dateText(row.created_at) },
                {
                  key: "actions",
                  header: "Actions",
                  cell: (row) => (
                    <div className="flex flex-wrap gap-2">
                      <button className="cs-btn-ghost" type="button" onClick={() => setSelected(row.id)}>Recipients</button>
                      {UNSENT_STATUSES.has(row.status) && (
                        <button className="cs-btn-ghost" type="button" onClick={() => setSelected(row.id)}>Import list</button>
                      )}
                      <button className="cs-btn-ghost" type="button" onClick={() => ask(row, "clean")}>Clean</button>
                      {row.status === "awaiting_review" && <button className="cs-btn-secondary" type="button" onClick={() => ask(row, "approve")}>Approve</button>}
                      {row.status === "approved" && <button className="cs-btn-danger" type="button" onClick={() => ask(row, "execute")}>Send SMS</button>}
                      {["approved", "ready_to_send", "submitting", "submitted"].includes(row.status) && (
                        <button className="cs-btn-secondary" type="button" onClick={() => ask(row, "pause")}>Pause</button>
                      )}
                      {!["completed", "delivery_confirmed"].includes(row.status) && (
                        <button className="text-sm font-semibold text-danger hover:underline" type="button" onClick={() => ask(row, "cancel")}>Cancel</button>
                      )}
                      {["unknown", "submitted", "partially_delivered"].includes(row.status) && (
                        <button className="cs-btn-secondary" type="button" onClick={() => { setSelected(row.id); form.setValue("status", "delivery_confirmed"); }}>Reconcile</button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </QueryPanel>
      </section>

      {selected !== null && (
        <section className="cs-panel mt-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display font-bold">Recipients · campaign #{selected}</h2>
            <button className="text-sm text-muted" type="button" onClick={() => setSelected(null)}>Close</button>
          </div>
          {selectedCampaign?.estimate && (
            <div className="mb-5">
              <SmsEstimatePanel
                estimate={selectedCampaign.estimate}
                requestedSendAt={selectedCampaign.requested_send_at}
                title="Submitted SMS estimate"
                note="Snapshot from the client submission. It is not an accepted quotation or a charge."
              />
            </div>
          )}
          <QueryPanel query={recipients} empty={<EmptyState title="No recipient records" description="Recipient status records will appear after campaign processing." />}>
            {(rows) => (
              <DataTable
                rows={rows}
                rowKey={(row) => row.id}
                columns={[
                  { key: "recipient", header: "Recipient", cell: (row) => row.recipient },
                  { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                  { key: "provider", header: "Provider ID", cell: (row) => row.provider_id || "—" },
                  { key: "error", header: "Error", cell: (row) => row.error || "—" },
                ]}
              />
            )}
          </QueryPanel>
          {canImport(selected, batches.data, queue.data) && (
            <div className="mt-5 space-y-2 border-t border-line pt-4">
              <h3 className="font-display font-bold">Add recipients from a file</h3>
              <p className="text-xs text-muted">
                CSV or Excel (.xlsx) with a phone column. Valid, new numbers are appended; duplicates are skipped.
                Importing never starts sending.
              </p>
              <input
                className="cs-input max-w-md"
                type="file"
                accept=".csv,.txt,.xlsx,.xlsm"
                disabled={importMutation.isPending}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) importMutation.mutate(file);
                  event.target.value = "";
                }}
              />
              {importMutation.isPending && <p className="text-sm text-muted">Reading file…</p>}
            </div>
          )}
          {["unknown", "submitted", "partially_delivered"].includes(batches.data?.find((row) => row.id === selected)?.status || "") && (
            <form className="mt-5 max-w-2xl space-y-3 border-t border-line pt-4" onSubmit={form.handleSubmit((values) => {
              const parsed = safeJson(values.resultsText);
              if (!Array.isArray(parsed)) { toast.push("Provider results must be a JSON array.", "error"); return; }
              const campaign = batches.data?.find((row) => row.id === selected) || queue.data?.find((row) => row.id === selected);
              if (campaign) setConfirm({ campaign, action: "reconcile", payload: { results: parsed, status: values.status } });
            })}>
              <h3 className="font-display font-bold">Manual reconciliation</h3>
              <p className="text-xs text-muted">Paste the provider-supplied report only. Nothing is invented by the interface.</p>
              <Field label="Final status">
                <select className="cs-input" {...form.register("status")}>
                  <option value="delivery_confirmed">Delivery confirmed</option>
                  <option value="partially_delivered">Partially delivered</option>
                  <option value="delivery_failed">Delivery failed</option>
                </select>
              </Field>
              <Field label="Provider results (JSON array)" error={form.formState.errors.resultsText?.message}>
                <textarea className="cs-input min-h-28 font-mono text-xs" {...form.register("resultsText")} />
              </Field>
              <button className="cs-btn-secondary" type="submit">Review reconciliation</button>
            </form>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? confirmTitle[confirm.action] : ""}
        description={confirm ? confirmDescription[confirm.action] : ""}
        confirmLabel={confirm?.action === "execute" ? "Send through provider" : "Confirm"}
        tone={confirm?.action === "execute" || confirm?.action === "cancel" ? "danger" : "primary"}
        requireText={confirm?.action === "execute" ? "SEND" : undefined}
        busy={actionMutation.isPending || reconcileMutation.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          if (confirm.action === "reconcile") {
            reconcileMutation.mutate({ id: confirm.campaign.id, ...confirm.payload });
          } else {
            actionMutation.mutate({ campaign: confirm.campaign, action: confirm.action });
          }
        }}
      >
        {confirm?.action === "execute" && (
          <p className="mt-3 text-xs text-danger">Campaign #{confirm.campaign.id} · {confirm.campaign.recipient_count} recipient(s). This cannot be undone.</p>
        )}
      </ConfirmDialog>
    </>
  );
}