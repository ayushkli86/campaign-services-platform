import { useCallback, useEffect, useRef } from "react";
import { ApiError, api, clearToken } from "./api";
import { useAuth } from "./auth";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "../components/Toast";

/**
 * Live synchronization for shared hosting.
 *
 * A single authenticated poller reads the server-side event feed with a
 * monotonic cursor. Events invalidate the React Query caches of every mounted
 * dashboard, so lists, counters and status badges update without a reload.
 * No WebSocket or Redis connection is required.
 */

type RealtimePayload = {
  public_id?: string;
  title?: string;
  status?: string;
  version?: number;
  actor?: string;
  filename?: string;
  file_kind?: string;
};

type RealtimeEvent = {
  id: number;
  event_id: string;
  type: string;
  request_id: number;
  version: number;
  actor_id: number | null;
  payload: RealtimePayload;
  created_at: string;
};

type EventPage = { events: RealtimeEvent[]; cursor: number };

const configured = Number(import.meta.env.VITE_REALTIME_POLL_MS);
const POLL_MS = Number.isFinite(configured) && configured >= 1000 ? configured : 3000;
const MAX_BACKOFF_MS = 30_000;
const MAX_SEEN = 1000;

type PopupMessage = { title: string; body: string };

/** Titles and bodies built only from the allowlisted event payload. */
function messageFor(event: RealtimeEvent): PopupMessage | null {
  const p = event.payload || {};
  const ref = p.public_id ? ` ${p.public_id}` : "";
  switch (event.type) {
    case "request.created":
      return {
        title: "New request received",
        body: `A new task has been submitted${p.actor ? ` by ${p.actor}` : ""}${ref}.`,
      };
    case "request.assigned":
      return { title: "Request assigned", body: `Request${ref} was assigned${p.actor ? ` to ${p.actor}` : ""}.` };
    case "request.status_updated":
      return {
        title: "Request updated",
        body: p.status ? `Request${ref} is now ${p.status.replaceAll("_", " ")}.` : `Request${ref} was updated.`,
      };
    case "request.completed":
      return { title: "Work completed", body: `Request${ref} was completed. Final files are ready to download.` };
    case "request.cancelled":
      return { title: "Request cancelled", body: `Request${ref} was cancelled.` };
    case "request.revision_requested":
      return { title: "Revision requested", body: `A revision was requested on request${ref}.` };
    case "request.plan_updated":
      return { title: "Plan updated", body: `The work plan for request${ref} changed.` };
    case "request.finance_updated":
      return { title: "Financial update", body: `A quotation, invoice or payment changed on request${ref}.` };
    case "campaign.status_updated":
      return {
        title: "Campaign updated",
        body: p.status
          ? `Campaign for request${ref} is now ${p.status.replaceAll("_", " ")}.`
          : `Campaign for request${ref} was updated.`,
      };
    case "file.ready":
      return {
        title: p.file_kind === "deliverable" ? "Deliverable ready to download" : "New file shared",
        body: p.filename ? `${p.filename} was added to request${ref}. Open the project to download it.` : `A new file was added to request${ref}.`,
      };
    case "message.created":
      return {
        title: "New message",
        body: `A new message was posted on request${ref}. Open Messages to read it.`,
      };
    default:
      return null;
  }
}

export function RealtimeSync() {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const uid = user?.id ?? null;

  const cursorRef = useRef(0);
  const initializedRef = useRef(false);
  const seenRef = useRef<Set<number>>(new Set());
  const versionsRef = useRef<Map<number, number>>(new Map());
  const delayRef = useRef(POLL_MS);
  const timerRef = useRef<number | null>(null);
  const stoppedRef = useRef(false);
  const toastRef = useRef(toast);
  const qcRef = useRef(qc);
  toastRef.current = toast;
  qcRef.current = qc;

  const process = useCallback(
    (events: RealtimeEvent[]) => {
      for (const event of events || []) {
        // The cursor already prevents replays; this guards against a server
        // retry returning the same page twice.
        if (seenRef.current.has(event.id)) continue;
        seenRef.current.add(event.id);
        if (seenRef.current.size > MAX_SEEN) {
          seenRef.current = new Set([...seenRef.current].slice(-MAX_SEEN / 2));
        }

        // Drop stale updates for a request we have already rendered.
        const known = versionsRef.current.get(event.request_id) ?? 0;
        if (typeof event.version === "number" && event.version <= known) continue;
        versionsRef.current.set(event.request_id, event.version ?? known);

        qcRef.current.invalidateQueries({ queryKey: ["admin"] });
        qcRef.current.invalidateQueries({ queryKey: ["client"] });
        qcRef.current.invalidateQueries({ queryKey: ["public"] });

        // The actor already sees their own change through their mutation.
        if (uid != null && event.actor_id === uid) continue;
        const popup = messageFor(event);
        if (popup) {
          const tone = event.type === "request.completed" || event.type === "file.ready" ? "success" : "info";
          toastRef.current.push(popup.body, tone, { title: popup.title, time: "Just now" });
        }
      }
    },
    [uid],
  );

  const poll = useCallback(
    async (initialize: boolean) => {
      if (stoppedRef.current || !uid || document.hidden) return;
      try {
        if (initialize) {
          const start = await api.get<{ cursor: number }>("/events/cursor");
          // Start at the current head so history is never replayed as toasts.
          cursorRef.current = start.cursor ?? 0;
          initializedRef.current = true;
        }
        const page = await api.get<EventPage>("/events", {
          after: cursorRef.current,
          limit: 100,
        });
        process(page.events || []);
        cursorRef.current = Math.max(cursorRef.current, page.cursor ?? 0);
        delayRef.current = POLL_MS;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          stoppedRef.current = true;
          clearToken();
          window.dispatchEvent(new CustomEvent("auth:expired"));
          return;
        }
        // Back off on network/server errors, then try again.
        delayRef.current = Math.min(delayRef.current * 2, MAX_BACKOFF_MS);
      }
    },
    [process, uid],
  );

  useEffect(() => {
    if (!uid) {
      stoppedRef.current = true;
      return;
    }
    stoppedRef.current = false;
    cursorRef.current = 0;
    initializedRef.current = false;
    seenRef.current.clear();
    versionsRef.current.clear();
    delayRef.current = POLL_MS;

    let cancelled = false;
    const tick = async () => {
      if (cancelled || stoppedRef.current) return;
      await poll(!initializedRef.current);
      if (cancelled || stoppedRef.current) return;
      timerRef.current = window.setTimeout(() => void tick(), delayRef.current);
    };

    const onVisible = () => {
      if (document.hidden || cancelled || stoppedRef.current) return;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      // The tab came back: reload authoritative data immediately, then poll.
      qcRef.current.invalidateQueries();
      delayRef.current = POLL_MS;
      void tick();
    };

    void tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [uid, poll]);

  return null;
}
