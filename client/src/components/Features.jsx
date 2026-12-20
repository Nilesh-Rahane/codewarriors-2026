import {
  AlertTriangle,
  CheckCircle2,
  FileEdit,
  GitBranch,
  ListChecks,
  MessageSquareText,
} from "lucide-react";
import { FEATURE_CATEGORIES } from "../data/sampleData.js";

const ICON_MAP = {
  CheckCircle2,
  AlertTriangle,
  GitBranch,
  ListChecks,
  MessageSquareText,
  FileEdit,
};

export default function Features() {
  return (
    <section
      id="features"
      className="border-b border-border-subtle bg-white py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-wider text-violet uppercase">
            Structured Output
          </p>
          <h2 className="mt-2.5 text-3xl font-bold tracking-[-0.03em] text-midnight sm:text-4xl">
            Every blind spot surfaced in six clear categories.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Instead of a wall of summary text, BriefReady breaks each incoming
            request into the exact artifacts product managers, leads, and
            agencies review before estimating.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURE_CATEGORIES.map((category) => {
            const Icon = ICON_MAP[category.icon];
            return (
              <article
                key={category.id}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-white p-6 shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/90 hover:shadow-[0_4px_12px_rgba(17,24,39,0.05),0_16px_32px_-12px_rgba(17,24,39,0.08)]"
              >
                {/* Subtle category top accent bar */}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-[3px] opacity-80 transition-opacity group-hover:opacity-100 ${category.accent.topBar}`}
                />

                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ring-inset ${category.accent.iconWrap}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${category.accent.badge}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${category.accent.dot}`}
                      aria-hidden="true"
                    />
                    Sample
                  </span>
                </div>

                <h3 className="mt-5 text-base font-semibold tracking-[-0.01em] text-midnight">
                  {category.title}
                </h3>

                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">
                  {category.description}
                </p>

                <div className="mt-5 rounded-xl border border-border-subtle bg-surface/70 px-3.5 py-3">
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    {category.previewLabel}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    {category.previewText}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
