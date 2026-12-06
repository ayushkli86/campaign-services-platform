import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type Tone = "success" | "error" | "info";
type ToastDetails = { title?: string; time?: string };
type ToastItem = { id: number; message: string; tone: Tone } & ToastDetails;
type ToastContextValue = { push: (message: string, tone?: Tone, details?: ToastDetails) => void };

const ToastContext = createContext<ToastContextValue | null>(null);
let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback((message: string, tone: Tone = "success", details: ToastDetails = {}) => {
    const id = nextId++;
    setItems((current) => [...current, { id, message, tone, ...details }]);
    window.setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), 5000);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
        {items.map((item) => {
          const Icon = item.tone === "success" ? CheckCircle2 : item.tone === "error" ? AlertCircle : Info;
          const accent = item.tone === "success" ? "text-brand-600" : item.tone === "error" ? "text-danger" : "text-sky-600";
          return (
            <div key={item.id} role={item.tone === "error" ? "alert" : "status"} aria-live={item.tone === "error" ? "assertive" : "polite"} className="cs-panel flex items-start gap-3 p-3">
              <Icon size={18} className={`mt-0.5 shrink-0 ${accent}`} />
              <div className="flex-1">
                {item.title && <p className="text-sm font-semibold text-ink">{item.title}</p>}
                <p className="text-sm leading-relaxed">{item.message}</p>
                {item.time && <p className="mt-0.5 text-[11px] text-muted">{item.time}</p>}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                className="text-muted hover:text-ink"
                onClick={() => setItems((current) => current.filter((x) => x.id !== item.id))}
              >
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside ToastProvider");
  return value;
}
