import { useEffect, useState } from "react";
import { Bell, BellRing } from "lucide-react";
import ParticleButton from "./kokonutui/particle-button";
import { api, errorMessage } from "../lib/api";

type CategoryKey = "requests" | "messages" | "files" | "billing" | "campaigns" | "announcements" | "operations" | "marketing";
type Preferences = {
  in_app_enabled: boolean;
  push_enabled: boolean;
  email_enabled: boolean;
  email_configured: boolean;
  categories: Record<CategoryKey, boolean>;
};

const categories: { key: CategoryKey; title: string; description: string }[] = [
  { key: "requests", title: "Project updates", description: "New requests, assignments, status changes and revisions" },
  { key: "messages", title: "Messages", description: "New messages in project conversations" },
  { key: "files", title: "Files and deliverables", description: "Uploads, shared files and completed deliverables" },
  { key: "billing", title: "Billing", description: "Quotations, invoices, payments and refunds" },
  { key: "campaigns", title: "SMS campaigns", description: "Campaign approval and submission updates" },
  { key: "announcements", title: "Announcements", description: "Service notices and broadcast alerts" },
  { key: "operations", title: "Operations", description: "Account and operational activity" },
  { key: "marketing", title: "Promotions", description: "Optional product news and promotional messages" },
];

const defaults: Preferences = {
  in_app_enabled: true,
  push_enabled: false,
  email_enabled: false,
  email_configured: false,
  categories: {
    requests: true, messages: true, files: true, billing: true,
    campaigns: true, announcements: true, operations: true, marketing: false,
  },
};

export function NotificationPreferences() {
  const [value, setValue] = useState<Preferences>(defaults);
  const [saved, setSaved] = useState<Preferences>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    api.get<Preferences>("/push/preferences").then((result) => {
      if (!active) return;
      setValue(result);
      setSaved(result);
    }).catch((error) => {
      if (active) setMessage(errorMessage(error));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  function updateCategory(key: CategoryKey, checked: boolean) {
    setValue((current) => ({ ...current, categories: { ...current.categories, [key]: checked } }));
    setMessage("");
  }

  async function save() {
    if (saving || !dirty) return;
    setSaving(true);
    setMessage("");
    try {
      const { email_configured: _emailConfigured, ...payload } = value;
      const result = await api.put<Preferences>("/push/preferences", payload);
      setValue(result);
      setSaved(result);
      setMessage("Notification preferences saved.");
    } catch (error) {
      setMessage(errorMessage(error));
      throw error;
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="border-b border-line px-4 py-4" aria-labelledby="notification-preferences-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="notification-preferences-title" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Bell size={16} /> Notification preferences
          </h2>
          <p className="mt-1 text-xs text-muted">Choose which updates reach your inbox and devices.</p>
        </div>
        <ParticleButton
          type="button"
          size="sm"
          variant="default"
          className="rounded-xl bg-brand-600 px-3 py-2 text-xs font-semibold text-white shadow-[0_5px_14px_rgba(23,107,85,.18)] hover:bg-brand-700 disabled:opacity-50"
          disabled={loading || saving || !dirty}
          onClick={() => save()}
          pendingLabel="Saving preferences"
          successLabel="Preferences saved"
          errorLabel="Save failed · Retry"
        >
          Save preferences
        </ParticleButton>
      </div>

      {loading ? <p className="text-xs text-muted">Loading preferences…</p> : (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3">
              <input type="checkbox" className="mt-0.5 accent-emerald-700" checked={value.in_app_enabled}
                onChange={(event) => setValue((current) => ({ ...current, in_app_enabled: event.target.checked }))} />
              <span><span className="block text-xs font-semibold text-ink">In-app inbox</span><span className="mt-0.5 block text-[11px] text-muted">Save alerts in your notification centre</span></span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3">
              <input type="checkbox" className="mt-0.5 accent-emerald-700" checked={value.push_enabled}
                onChange={(event) => setValue((current) => ({ ...current, push_enabled: event.target.checked }))} />
              <span><span className="flex items-center gap-1.5 text-xs font-semibold text-ink"><BellRing size={13} /> Phone push delivery</span><span className="mt-0.5 block text-[11px] text-muted">Requires browser permission and an enabled device subscription</span></span>
            </label>
            <label className={`flex items-start gap-3 rounded-lg border border-line p-3 ${value.email_configured ? "cursor-pointer" : "opacity-60"}`}>
              <input type="checkbox" className="mt-0.5 accent-emerald-700" checked={value.email_enabled}
                disabled={!value.email_configured && !value.email_enabled}
                onChange={(event) => setValue((current) => ({ ...current, email_enabled: event.target.checked }))} />
              <span><span className="block text-xs font-semibold text-ink">Email updates</span><span className="mt-0.5 block text-[11px] text-muted">{value.email_configured ? "Send operational updates to your account email" : "Email delivery is not configured by the platform yet"}</span></span>
            </label>
          </div>
          <div className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
            {categories.map((category) => (
              <label key={category.key} className="flex cursor-pointer items-start gap-2.5 py-1">
                <input type="checkbox" className="mt-0.5 accent-emerald-700" checked={value.categories[category.key]}
                  onChange={(event) => updateCategory(category.key, event.target.checked)} />
                <span><span className="block text-xs font-medium text-ink">{category.title}</span><span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{category.description}</span></span>
              </label>
            ))}
          </div>
        </div>
      )}
      {message && <p role="status" className="mt-3 text-xs text-muted">{message}</p>}
    </section>
  );
}