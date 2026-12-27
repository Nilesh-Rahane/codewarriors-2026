import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export default function Toast({ toast, onDismiss }) {
  if (!toast) return null;

  const isInfo = toast.variant === "info";
  const isError = toast.variant === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      aria-atomic="true"
      className="fixed right-4 bottom-4 z-50 w-[calc(100%-2rem)] max-w-sm animate-toast-in sm:right-6 sm:bottom-6"
    >
      <div
        className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-white shadow-[0_16px_40px_-10px_rgba(17,24,39,0.45)] ${
          isError
            ? "border-rose-500/40 bg-midnight"
            : "border-slate-700/80 bg-midnight"
        }`}
      >
        {isError ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
        ) : isInfo ? (
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A593FB]" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-white">
            {toast.title}
          </p>
          {toast.message && (
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              {toast.message}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          aria-label="Dismiss notification"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
