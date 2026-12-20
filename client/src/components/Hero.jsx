import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Mail,
  Sparkles,
} from "lucide-react";
import { HERO_SAMPLE } from "../data/sampleData.js";

const TONE_MAP = {
  emerald: {
    pill: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    icon: CheckCircle2,
    iconColor: "text-emerald-600",
  },
  amber: {
    pill: "bg-amber-50 text-amber-700 ring-amber-200/80",
    icon: AlertTriangle,
    iconColor: "text-amber-600",
  },
  rose: {
    pill: "bg-rose-50 text-rose-700 ring-rose-200/80",
    icon: GitBranch,
    iconColor: "text-rose-600",
  },
};

export default function Hero() {
  return (
    <section
      id="top"
      className="relative overflow-hidden border-b border-border-subtle bg-white pt-14 pb-20 sm:pt-20 sm:pb-24 lg:pt-24 lg:pb-28"
    >
      {/* Subtle architectural background accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[540px] bg-subtle-grid [mask-image:radial-gradient(ellipse_75%_65%_at_50%_0%,#000_45%,transparent_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 h-[380px] w-[760px] -translate-x-1/2 rounded-full bg-lavender/75 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-28 -right-24 hidden h-64 w-64 rounded-full border border-lavender-border/60 bg-lavender/20 lg:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-12 -left-16 hidden h-40 w-40 rounded-3xl border border-border-subtle bg-surface/80 rotate-12 lg:block"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-lavender-border bg-lavender/80 px-3 py-1 text-xs font-medium text-violet-dark">
            <Sparkles className="h-3.5 w-3.5 text-violet" aria-hidden="true" />
            AI-Assisted Project Scoping
          </div>

          <h1 className="mt-6 text-4xl font-bold tracking-[-0.035em] text-midnight sm:text-5xl lg:text-[58px] lg:leading-[1.08]">
            Turn messy client requests into{" "}
            <span className="relative inline-block text-violet">
              structured briefs
              <svg
                aria-hidden="true"
                viewBox="0 0 260 12"
                fill="none"
                className="absolute -bottom-1 left-0 w-full text-lavender-border"
                preserveAspectRatio="none"
              >
                <path
                  d="M2 9C62 2.5 198 2.5 258 9"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </svg>
            </span>{" "}
            before kickoff.
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            BriefReady organizes emails, Slack threads, and discovery notes into
            confirmed requirements, ambiguous gaps, missing decisions, and
            actionable client questions—so nothing slips into sprint one.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href="#workspace"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet px-6 py-3 text-sm font-semibold text-white shadow-[var(--shadow-cta)] transition-all hover:bg-violet-hover active:scale-[0.99] sm:w-auto"
            >
              Try the Workspace
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              href="#preview"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border-subtle bg-white px-6 py-3 text-sm font-semibold text-midnight shadow-xs transition-colors hover:bg-surface sm:w-auto"
            >
              View Sample Brief
              <ArrowDownRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Hero Product Transformation Preview */}
        <div className="mx-auto mt-14 max-w-5xl sm:mt-16">
          <div className="overflow-hidden rounded-2xl border border-border-subtle bg-white shadow-[var(--shadow-workspace)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface px-4 py-3 sm:px-5">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                </div>
                <span className="hidden h-4 w-px bg-border-subtle sm:block" />
                <span className="text-xs font-medium text-slate-600">
                  briefready.app / transformation-preview
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                Sample Illustration · Static Data
              </span>
            </div>

            <div className="grid divide-y divide-border-subtle lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Raw Request Column */}
              <div className="bg-surface/40 p-5 sm:p-6 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {HERO_SAMPLE.channel}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    Unstructured
                  </span>
                </div>

                <div className="mt-4 rounded-xl border border-border-subtle bg-white p-4 shadow-2xs">
                  <p className="text-xs font-semibold text-midnight">
                    {HERO_SAMPLE.sender}
                  </p>
                  <p className="mt-2.5 text-[13px] leading-6 text-slate-600">
                    “{HERO_SAMPLE.rawExcerpt}”
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet" aria-hidden="true" />
                  <span>Key statements extracted into typed review buckets</span>
                </div>
              </div>

              {/* Structured Output Column */}
              <div className="bg-white p-5 sm:p-6 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-midnight uppercase">
                    <Sparkles className="h-3.5 w-3.5 text-violet" aria-hidden="true" />
                    Structured Requirements
                  </span>
                  <span className="rounded-md bg-lavender px-2 py-0.5 text-[11px] font-medium text-violet-dark">
                    Example Output
                  </span>
                </div>

                <ul className="mt-4 space-y-2.5">
                  {HERO_SAMPLE.extracted.map((item) => {
                    const tone = TONE_MAP[item.tone];
                    const Icon = tone.icon;
                    return (
                      <li
                        key={item.label}
                        className="flex items-start gap-3 rounded-xl border border-border-subtle bg-white p-3 transition-colors hover:border-slate-300/80 hover:bg-surface/40"
                      >
                        <Icon
                          className={`mt-0.5 h-4 w-4 shrink-0 ${tone.iconColor}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium leading-snug text-midnight">
                            {item.label}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tone.pill}`}
                        >
                          {item.category}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
