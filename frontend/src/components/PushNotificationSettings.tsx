import { useEffect, useState } from "react";
import { BellRing, BellOff } from "lucide-react";
import ParticleButton from "./kokonutui/particle-button";
import { api, errorMessage } from "../lib/api";

type PushConfig = { enabled: boolean; public_key: string };
type PushStatus = { subscribed: boolean };
type NotificationPrefs = { push_enabled: boolean };

function decodeApplicationKey(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

export function PushNotificationSettings() {
  const supported = typeof window !== "undefined" && "serviceWorker" in navigator &&
    "PushManager" in window && "Notification" in window;
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    supported ? Notification.permission : "unsupported",
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supported) return;
    let active = true;
    Promise.all([
      api.get<PushConfig>("/push/config"),
      api.get<PushStatus>("/push/status"),
      api.get<NotificationPrefs>("/push/preferences"),
      navigator.serviceWorker.getRegistration("/"),
    ]).then(async ([nextConfig, status, preferences, registration]) => {
      const localSubscription = registration ? await registration.pushManager.getSubscription() : null;
      if (!active) return;
      setConfig(nextConfig);
      setSubscribed(Boolean(status.subscribed && localSubscription && preferences.push_enabled));
      setPermission(Notification.permission);
    }).catch((error) => {
      if (active) setMessage(errorMessage(error));
    });
    return () => { active = false; };
  }, [supported]);

  async function enable() {
    if (!supported || !config?.enabled || busy) return;
    setBusy(true);
    setMessage("");
    try {
      // This is called only from the user's explicit button click.
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        const reason = result === "denied"
          ? "Notifications are blocked in browser settings. Allow them there, then try again."
          : "Notification permission was not granted.";
        setMessage(reason);
        throw new Error(reason);
      }
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeApplicationKey(config.public_key),
        });
      }
      await api.post("/push/subscribe", subscription.toJSON());
      setSubscribed(true);
      setMessage("Phone notifications are enabled on this device.");
    } catch (error) {
      setMessage(errorMessage(error));
      throw error;
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (!supported || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      if (subscription) {
        await api.post("/push/unsubscribe", { endpoint: subscription.endpoint });
        await subscription.unsubscribe();
      }
      setSubscribed(false);
      setMessage("Phone notifications are disabled on this device.");
    } catch (error) {
      setMessage(errorMessage(error));
      throw error;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-b border-line bg-slate-50/80 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {subscribed ? <BellRing size={17} className="shrink-0 text-brand-600" /> : <BellOff size={17} className="shrink-0 text-muted" />}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">Phone notifications</p>
            <p className="text-[11px] text-muted">
              {!supported ? "This browser does not support web push." : !config?.enabled ? "Push delivery is not configured on the server yet." : subscribed ? "Enabled on this device" : permission === "denied" ? "Blocked in browser settings" : "Get updates when the site is closed"}
            </p>
          </div>
        </div>
        {supported && config?.enabled && (
          <ParticleButton
            type="button"
            size="sm"
            variant="secondary"
            className="shrink-0 rounded-xl px-3 py-1.5 text-xs"
            disabled={busy}
            onClick={() => subscribed ? disable() : enable()}
            pendingLabel={subscribed ? "Turning off" : "Enabling"}
            successLabel={subscribed ? "Disabled" : "Enabled"}
            errorLabel="Try again"
          >
            {subscribed ? "Turn off" : "Enable"}
          </ParticleButton>
        )}
      </div>
      {message && <p role="status" className="mt-2 text-[11px] text-muted">{message}</p>}
    </div>
  );
}