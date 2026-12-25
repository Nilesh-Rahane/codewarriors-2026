import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Gauge,
  GitBranch,
  Info,
  Layers,
  Loader2,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { formatRange } from "../utils/estimation.js";

const LEVEL_STYLES = {
  Low: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
  Medium: "bg-amber-50 text-amber-800 ring-amber-200/80",
  High: "bg-rose-50 text-rose-700 ring-rose-200/80",
};

const CONFIDENCE_STYLES = {
  High: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
  Medium: "bg-amber-50 text-amber-800 ring-amber-200/80",
  Low: "bg-rose-50 text-rose-700 ring-rose-200/80",
};

function LevelBadge({ label, value, toneMap = LEVEL_STYLES }) {
  if (!value) return null;
  const style = toneMap[value] || LEVEL_STYLES.Medium;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${style}`}
    >
      {label ? `${label}: ${value}` : value}
    </span>
  );
}

export default function EstimationPanel({
  estimate = null,
  status = "idle",
  error = null,
  isStale = false,
  hasSourceItems = false,
  onGenerate,
}) {
  const isLoading = status === "loading";

  return (
    <div id="estimation">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet/10 text-violet ring-1 ring-inset ring-lavender-border">
            <Gauge className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-midnight">
              AI Project Estimation
            </h3>
            <p className="text-[11px] text-slate-500">
              Range-based complexity, timeline, effort, and task plan linked to
              your reviewed IDs
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onGenerate}
          disabled={isLoading || !hasSourceItems}
          aria-busy={isLoading}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-violet px-3.5 py-2 text-xs font-semibold text-white shadow-[var(--shadow-cta)] transition-all hover:bg-violet-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Estimating...
            </>
          ) : estimate ? (
            <>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Regenerate Estimate
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Generate Estimate
            </>
          )}
        </button>
      </div>

      {/* Stale Estimate Warning */}
      {estimate && isStale && !isLoading && (
        <div
          role="status"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Estimate may be outdated after your review changes
              </p>
              <p className="mt-0.5 text-amber-900/90">
                Requirements, classifications, clarification notes, or
                deliverables changed since this estimate was generated.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGenerate}
            disabled={isLoading || !hasSourceItems}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100/70"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Regenerate
          </button>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-center gap-3 rounded-xl border border-lavender-border bg-lavender/60 px-4 py-4 text-sm text-violet-dark"
        >
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin text-violet"
            aria-hidden="true"
          />
          <div>
            <p className="font-medium text-midnight">
              Generating range-based project estimate...
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Evaluating complexity, duration phases, effort ranges, task
              dependencies, and uncertainty warnings from your reviewed state.
            </p>
          </div>
        </div>
      )}

      {/* Error State */}
      {status === "error" && error && !isLoading && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/75 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-rose-900">
                  Estimation could not be completed
                </p>
                {error.status > 0 && (
                  <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-rose-700 ring-1 ring-rose-200/80 tabular-nums">
                    HTTP {error.status}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-rose-800">
                {error.message}
              </p>
            </div>
          </div>

          {hasSourceItems && (
            <button
              type="button"
              onClick={onGenerate}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100/70"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try Again
            </button>
          )}
        </div>
      )}

      {/* Empty / Idle State */}
      {!estimate && !isLoading && status !== "error" && (
        <div className="mt-4 rounded-xl border border-dashed border-border-subtle bg-surface/60 px-5 py-7 text-center">
          <p className="text-sm font-medium text-midnight">
            No estimate generated yet
          </p>
          <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-slate-600">
            Review or reclassify requirements above first, then click{" "}
            <span className="font-semibold text-midnight">
              Generate Estimate
            </span>{" "}
            to calculate complexity, timeline, effort ranges, and a linked{" "}
            <span className="font-mono text-[11px]">TASK-*</span> breakdown.
            Generating an estimate never overwrites your Draft Brief or manual
            classifications.
          </p>
        </div>
      )}

      {/* Success Estimate Content */}
      {estimate && (
        <div className="mt-4 space-y-5">
          {/* Disclaimer Strip */}
          <p className="flex items-start gap-2 rounded-xl border border-border-subtle bg-surface/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
            <Info
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
              aria-hidden="true"
            />
            <span>{estimate.disclaimer}</span>
          </p>

          {/* F. Estimation Warnings */}
          {estimate.warnings?.length > 0 && (
            <div className="rounded-xl border border-amber-200/90 bg-amber-50/60 p-4">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className="h-4 w-4 text-amber-700"
                  aria-hidden="true"
                />
                <h4 className="text-xs font-semibold tracking-wide text-amber-950 uppercase">
                  Estimation Warnings ({estimate.warnings.length})
                </h4>
              </div>
              <ul className="mt-2.5 space-y-2">
                {estimate.warnings.map((warning, idx) => (
                  <li
                    key={`${warning.severity}-${idx}`}
                    className="flex flex-wrap items-start gap-2 rounded-lg border border-amber-200/70 bg-white px-3 py-2 text-xs text-slate-800"
                  >
                    <LevelBadge value={warning.severity} />
                    <div className="min-w-0 flex-1">
                      <p className="leading-relaxed">{warning.message}</p>
                      {warning.relatedIds?.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {warning.relatedIds.map((id) => (
                            <span
                              key={id}
                              className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-inset ring-border-subtle"
                            >
                              {id}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* A, B, C Summary Cards */}
          <div className="grid gap-4 md:grid-cols-3">
            {/* A. Complexity */}
            <div className="rounded-xl border border-border-subtle bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Layers className="h-3.5 w-3.5 text-violet" aria-hidden="true" />
                  Complexity
                </span>
                <LevelBadge
                  label="Confidence"
                  value={estimate.complexity.confidence}
                  toneMap={CONFIDENCE_STYLES}
                />
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <span className="text-xl font-bold tracking-tight text-midnight">
                  {estimate.complexity.level}
                </span>
                <LevelBadge value={estimate.complexity.level} />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {estimate.complexity.explanation}
              </p>
              {estimate.complexity.factors?.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-border-subtle pt-2.5 text-[11px] text-slate-600">
                  {estimate.complexity.factors.map((factor, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-violet" />
                      <span>{factor}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* B. Timeline */}
            <div className="rounded-xl border border-border-subtle bg-white p-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <CalendarClock
                  className="h-3.5 w-3.5 text-sky-600"
                  aria-hidden="true"
                />
                Estimated Timeline
              </span>
              <p className="mt-2.5 text-xl font-bold tracking-tight text-midnight tabular-nums">
                {formatRange(
                  estimate.timeline.minDuration,
                  estimate.timeline.maxDuration,
                  estimate.timeline.unit
                )}
              </p>
              {estimate.timeline.phases?.length > 0 && (
                <ul className="mt-3 space-y-1.5 border-t border-border-subtle pt-2.5 text-[11px]">
                  {estimate.timeline.phases.map((phase, idx) => (
                    <li
                      key={`${phase.name}-${idx}`}
                      className="flex flex-wrap items-baseline justify-between gap-2"
                    >
                      <span className="font-medium text-midnight">
                        {phase.name}
                      </span>
                      <span className="font-mono text-[10px] text-slate-600 tabular-nums">
                        {formatRange(
                          phase.minDuration,
                          phase.maxDuration,
                          estimate.timeline.unit
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* C. Development Effort */}
            <div className="rounded-xl border border-border-subtle bg-white p-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Clock
                  className="h-3.5 w-3.5 text-emerald-600"
                  aria-hidden="true"
                />
                Development Effort
              </span>
              <p className="mt-2.5 text-xl font-bold tracking-tight text-midnight tabular-nums">
                {formatRange(
                  estimate.effort.minHours,
                  estimate.effort.maxHours,
                  "person-hrs"
                )}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {estimate.effort.basis}
              </p>
              {estimate.effort.roles?.length > 0 && (
                <ul className="mt-3 space-y-1.5 border-t border-border-subtle pt-2.5 text-[11px]">
                  {estimate.effort.roles.map((r, idx) => (
                    <li
                      key={`${r.role}-${idx}`}
                      className="flex flex-wrap items-baseline justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-1 font-medium text-midnight">
                        <Users
                          className="h-3 w-3 text-slate-400"
                          aria-hidden="true"
                        />
                        {r.role}
                      </span>
                      <span className="font-mono text-[10px] text-slate-600 tabular-nums">
                        {formatRange(r.minHours, r.maxHours, "hrs")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Timeline Factors */}
          {(estimate.timeline.increaseFactors?.length > 0 ||
            estimate.timeline.decreaseFactors?.length > 0 ||
            estimate.timeline.assumptions?.length > 0) && (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-border-subtle bg-surface/40 p-3.5 text-[11px]">
                <h4 className="font-semibold text-midnight">
                  Timeline Assumptions
                </h4>
                {estimate.timeline.assumptions?.length ? (
                  <ul className="mt-2 space-y-1 text-slate-600">
                    {estimate.timeline.assumptions.map((entry, idx) => (
                      <li key={idx}>• {entry}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-slate-500">None listed.</p>
                )}
              </div>
              <div className="rounded-xl border border-rose-200/70 bg-rose-50/30 p-3.5 text-[11px]">
                <h4 className="font-semibold text-rose-900">
                  May Increase Duration
                </h4>
                {estimate.timeline.increaseFactors?.length ? (
                  <ul className="mt-2 space-y-1 text-rose-900/80">
                    {estimate.timeline.increaseFactors.map((entry, idx) => (
                      <li key={idx}>• {entry}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-slate-500">None listed.</p>
                )}
              </div>
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/30 p-3.5 text-[11px]">
                <h4 className="font-semibold text-emerald-900">
                  May Reduce Duration
                </h4>
                {estimate.timeline.decreaseFactors?.length ? (
                  <ul className="mt-2 space-y-1 text-emerald-900/80">
                    {estimate.timeline.decreaseFactors.map((entry, idx) => (
                      <li key={idx}>• {entry}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-slate-500">None listed.</p>
                )}
              </div>
            </div>
          )}

          {/* D. Task Breakdown */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold tracking-wide text-midnight uppercase">
                Task Breakdown ({estimate.tasks.length}{" "}
                {estimate.tasks.length === 1 ? "task" : "tasks"})
              </h4>
              <span className="text-[11px] text-slate-500">
                Linked directly into the Traceability &amp; Change Impact graph
                above
              </span>
            </div>

            {estimate.tasks.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-border-subtle bg-surface/60 px-4 py-5 text-center text-xs text-slate-500">
                No tasks could be estimated from the current input.
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {estimate.tasks.map((task) => (
                  <article
                    key={task.id}
                    className="rounded-xl border border-border-subtle bg-white p-4 transition-colors hover:border-slate-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        <span className="rounded-md bg-midnight px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                          {task.id}
                        </span>
                        <h5 className="text-sm font-semibold text-midnight">
                          {task.title}
                        </h5>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-surface-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                          {formatRange(task.minHours, task.maxHours, "hrs")}
                        </span>
                        <LevelBadge label="Priority" value={task.priority} />
                        <LevelBadge
                          label="Confidence"
                          value={task.confidence}
                          toneMap={CONFIDENCE_STYLES}
                        />
                      </div>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      {task.description}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-subtle/80 pt-2.5 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-500">
                          Linked IDs:
                        </span>
                        {task.linkedRequirementIds.length === 0 &&
                        task.linkedDeliverableIds.length === 0 ? (
                          <span className="text-slate-400">None</span>
                        ) : (
                          <>
                            {task.linkedRequirementIds.map((reqId) => (
                              <span
                                key={reqId}
                                className="rounded bg-lavender px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-dark ring-1 ring-inset ring-lavender-border"
                              >
                                {reqId}
                              </span>
                            ))}
                            {task.linkedDeliverableIds.map((delId) => (
                              <span
                                key={delId}
                                className="rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-800 ring-1 ring-inset ring-sky-200/80"
                              >
                                {delId}
                              </span>
                            ))}
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                          <GitBranch
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          Depends on:
                        </span>
                        {task.dependsOn.length === 0 ? (
                          <span className="text-slate-400">
                            No dependencies
                          </span>
                        ) : (
                          task.dependsOn.map((depId) => (
                            <span
                              key={depId}
                              className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-inset ring-border-subtle"
                            >
                              {depId}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* E. Assumptions & Risks */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/25 p-4">
              <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Confirmed Facts
              </h4>
              {estimate.assumptionsAndRisks.confirmedFacts?.length ? (
                <ul className="mt-2 space-y-1 text-xs leading-relaxed text-slate-700">
                  {estimate.assumptionsAndRisks.confirmedFacts.map(
                    (fact, idx) => (
                      <li key={idx}>• {fact}</li>
                    )
                  )}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  No confirmed facts supplied yet.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface/50 p-4">
              <h4 className="text-xs font-semibold text-midnight">
                Estimation Assumptions
              </h4>
              {estimate.assumptionsAndRisks.estimationAssumptions?.length ? (
                <ul className="mt-2 space-y-1 text-xs leading-relaxed text-slate-700">
                  {estimate.assumptionsAndRisks.estimationAssumptions.map(
                    (assumption, idx) => (
                      <li key={idx}>• {assumption}</li>
                    )
                  )}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  No additional assumptions recorded.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-rose-200/70 bg-rose-50/25 p-4">
              <h4 className="text-xs font-semibold text-rose-900">
                Unresolved Decisions
              </h4>
              {estimate.assumptionsAndRisks.unresolvedDecisions?.length ? (
                <ul className="mt-2 space-y-1 text-xs leading-relaxed text-slate-700">
                  {estimate.assumptionsAndRisks.unresolvedDecisions.map(
                    (decision, idx) => (
                      <li key={idx}>• {decision}</li>
                    )
                  )}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  No unresolved decisions flagged.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-amber-200/70 bg-amber-50/25 p-4">
              <h4 className="text-xs font-semibold text-amber-900">
                Risks &amp; Potential Impact
              </h4>
              {estimate.assumptionsAndRisks.risks?.length ? (
                <ul className="mt-2 space-y-2 text-xs leading-relaxed text-slate-700">
                  {estimate.assumptionsAndRisks.risks.map((entry, idx) => (
                    <li key={idx} className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-midnight">
                          {entry.risk}
                        </span>
                        <LevelBadge label="Impact" value={entry.impact} />
                      </div>
                      <p className="text-[11px] text-slate-600">
                        Mitigation: {entry.mitigation}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  No delivery risks flagged.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
