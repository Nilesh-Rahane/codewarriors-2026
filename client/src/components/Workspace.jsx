import {
  AlertCircle,
  FileText,
  Info,
  Loader2,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { MAX_REQUEST_LENGTH } from "../services/analyzeApi.js";

export default function Workspace({
  requestText,
  status = "idle",
  error = null,
  onChangeText,
  onLoadExample,
  onClear,
  onAnalyze,
  onRetry,
}) {
  const charCount = requestText.length;
  const wordCount = requestText.trim()
    ? requestText.trim().split(/\s+/).length
    : 0;
  const isEmpty = requestText.trim().length === 0;
  const isLoading = status === "loading";
  const isOverLimit = charCount > MAX_REQUEST_LENGTH;
  const isDisabled = isEmpty || isLoading || isOverLimit;
  const progressPct = Math.min((charCount / MAX_REQUEST_LENGTH) * 100, 100);

  const handleKeyDown = (event) => {
    if (
      (event.metaKey || event.ctrlKey) &&
      event.key === "Enter" &&
      !isDisabled
    ) {
      event.preventDefault();
      onAnalyze();
    }
  };

  return (
    <section
      id="workspace"
      className="relative border-b border-border-subtle bg-surface py-20 sm:py-24"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold tracking-wider text-violet uppercase">
            Analysis Workspace
          </p>
          <h2 className="mt-2.5 text-3xl font-bold tracking-[-0.03em] text-midnight sm:text-4xl">
            Paste a request. Spot the gaps instantly.
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Drop in a client email, discovery note, or Slack message below. Load
            our realistic sample or paste your own request to generate a
            structured, evidence-backed brief.
          </p>
        </div>

        <div className="mt-10 overflow-hidden rounded-2xl border border-border-subtle bg-white shadow-[var(--shadow-workspace)]">
          {/* Workspace Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface/70 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span
                className={`h-2 w-2 rounded-full transition-colors ${
                  isLoading
                    ? "animate-pulse bg-violet"
                    : status === "error"
                      ? "bg-rose-500"
                      : isEmpty
                        ? "bg-slate-300"
                        : "bg-emerald-500"
                }`}
                aria-hidden="true"
              />
              <span className="text-xs font-semibold text-midnight">
                New Project Request
              </span>
              {!isEmpty && (
                <span className="hidden rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-border-subtle sm:inline-flex tabular-nums">
                  {wordCount} {wordCount === 1 ? "word" : "words"}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onLoadExample}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-lavender-border bg-lavender/70 px-3 py-1.5 text-xs font-medium text-violet-dark transition-all hover:bg-lavender active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-violet" aria-hidden="true" />
                Load Example
              </button>
              <button
                type="button"
                onClick={onClear}
                disabled={charCount === 0 || isLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-all hover:bg-surface-muted hover:text-midnight disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-white disabled:hover:text-slate-600"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>
            </div>
          </div>

          {/* Textarea Body */}
          <div className="p-4 sm:p-6">
            <label htmlFor="project-request-input" className="sr-only">
              Client project request
            </label>
            <textarea
              id="project-request-input"
              value={requestText}
              onChange={(e) => onChangeText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              maxLength={MAX_REQUEST_LENGTH}
              rows={9}
              placeholder="Paste a raw client email, meeting summary, or feature request here...

For example: goals, requested screens or integrations, rough timeline, budget notes, compliance needs, and anything that still sounds undecided."
              className="w-full resize-y rounded-xl border border-border-subtle bg-surface/35 px-4 py-3.5 text-[15px] leading-relaxed text-midnight placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-violet focus:bg-white focus:ring-4 focus:ring-violet/12 focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-muted/60 disabled:text-slate-500"
            />

            {/* Subtle Character Progress Track */}
            <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  isOverLimit
                    ? "bg-rose-500"
                    : progressPct > 90
                      ? "bg-amber-500"
                      : "bg-violet"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Footer Actions */}
            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                <span
                  className={`font-medium tabular-nums ${
                    isOverLimit ? "text-rose-600" : "text-slate-600"
                  }`}
                >
                  {charCount.toLocaleString()} / {MAX_REQUEST_LENGTH.toLocaleString()} characters
                </span>
                <span className="hidden text-slate-300 sm:inline">|</span>
                <span className="inline-flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Ctrl / Cmd + Enter to analyze
                </span>
              </div>

              <button
                type="button"
                onClick={onAnalyze}
                disabled={isDisabled}
                aria-busy={isLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet px-6 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-cta)] transition-all hover:bg-violet-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none sm:w-auto"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Analyze Request
                  </>
                )}
              </button>
            </div>

            {/* Loading State Banner */}
            {isLoading && (
              <div
                role="status"
                aria-live="polite"
                className="mt-5 flex items-center gap-3 rounded-xl border border-lavender-border bg-lavender/65 px-4 py-3 text-sm text-violet-dark"
              >
                <Loader2
                  className="h-4 w-4 shrink-0 animate-spin text-violet"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-medium text-midnight">
                    Analyzing your project requirements...
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Extracting confirmed scope, ambiguities, missing decisions,
                    deliverables, and client questions.
                  </p>
                </div>
              </div>
            )}

            {/* Error State Banner */}
            {status === "error" && error && (
              <div
                role="alert"
                className="mt-5 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/75 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-rose-900">
                        Analysis could not be completed
                      </p>
                      {error.status > 0 && (
                        <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200/80 tabular-nums">
                          HTTP {error.status}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-rose-800">
                      {error.message}
                    </p>
                  </div>
                </div>

                {!isEmpty && !isOverLimit && (
                  <button
                    type="button"
                    onClick={onRetry || onAnalyze}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100/70"
                  >
                    <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Try Again
                  </button>
                )}
              </div>
            )}
          </div>

          {/* API Connection & Privacy Disclosure Footer */}
          <div className="space-y-2 border-t border-border-subtle bg-surface/60 px-4 py-3 text-xs text-slate-500 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                Connected to{" "}
                <code className="font-mono text-[11px] text-slate-700">
                  POST /api/analyze
                </code>{" "}
                — sent to Google Gemini for AI analysis.
              </span>
              <span className="font-medium text-slate-600">
                Not stored by BriefReady
              </span>
            </div>
            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                aria-hidden="true"
              />
              <span>
                Do not paste passwords, payment details, credentials, or
                sensitive personal/client information. Submitted text is sent
                with <code className="font-mono text-[10px]">store: false</code>{" "}
                and clears when you click Clear or refresh.
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
