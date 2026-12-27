import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileSignature,
  Loader2,
  PencilLine,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sparkles,
} from "lucide-react";
import {
  PROPOSAL_SECTION_DEFS,
  hasManualProposalEdits,
} from "../utils/proposal.js";

function IdBadge({ id, tone = "lavender" }) {
  const styles =
    tone === "sky"
      ? "bg-sky-50 text-sky-800 ring-sky-200/80"
      : tone === "midnight"
        ? "bg-midnight text-white ring-midnight"
        : "bg-lavender text-violet-dark ring-lavender-border";
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ring-1 ring-inset ${styles}`}
    >
      {id}
    </span>
  );
}

function StatusTag({ label, tone = "neutral" }) {
  const styles =
    tone === "confirmed"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200/80"
      : tone === "warning"
        ? "bg-amber-50 text-amber-800 ring-amber-200/80"
        : tone === "excluded"
          ? "bg-rose-50 text-rose-700 ring-rose-200/80"
          : "bg-slate-100 text-slate-700 ring-slate-200/80";
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset ${styles}`}
    >
      {label}
    </span>
  );
}

function StructuredSectionBody({ sectionKey, proposal }) {
  switch (sectionKey) {
    case "projectOverview":
      return (
        <div className="space-y-2.5 text-xs leading-relaxed text-slate-700">
          <p className="text-sm font-semibold text-midnight">
            {proposal.projectOverview.projectTitle}
          </p>
          <div>
            <p className="font-semibold text-slate-800">Executive Summary</p>
            <p className="mt-0.5 whitespace-pre-line">
              {proposal.projectOverview.executiveSummary}
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-800">
              Background &amp; Business Objective
            </p>
            <p className="mt-0.5 whitespace-pre-line">
              {proposal.projectOverview.backgroundAndObjective}
            </p>
          </div>
        </div>
      );

    case "projectObjectives":
      return (
        <div className="space-y-2.5 text-xs text-slate-700">
          {proposal.projectObjectives.objectives?.length ? (
            <ul className="space-y-2">
              {proposal.projectObjectives.objectives.map((obj, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-border-subtle bg-surface/50 px-3 py-2"
                >
                  <p className="font-medium text-midnight">{obj.statement}</p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    <span className="font-semibold">Target: </span>
                    {obj.measurableTarget}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500">To be confirmed.</p>
          )}
          {proposal.projectObjectives.expectedOutcomes?.length > 0 && (
            <div>
              <p className="font-semibold text-slate-800">Expected Outcomes</p>
              <ul className="mt-1 space-y-1 text-slate-600">
                {proposal.projectObjectives.expectedOutcomes.map((o, idx) => (
                  <li key={idx}>• {o}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      );

    case "scopeOfWork":
      return (
        <div className="space-y-3 text-xs">
          <div>
            <div className="mb-1.5 flex items-center gap-2">
              <StatusTag label="In Scope (Confirmed)" tone="confirmed" />
            </div>
            {proposal.scopeOfWork.inScope?.length ? (
              <ul className="space-y-1.5">
                {proposal.scopeOfWork.inScope.map((entry, idx) => (
                  <li
                    key={idx}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-emerald-200/70 bg-emerald-50/30 px-3 py-2"
                  >
                    <span className="text-midnight">{entry.item}</span>
                    {entry.linkedRequirementIds?.length > 0 && (
                      <span className="flex flex-wrap gap-1">
                        {entry.linkedRequirementIds.map((id) => (
                          <IdBadge key={id} id={id} />
                        ))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500">No confirmed in-scope items yet.</p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center gap-2">
              <StatusTag label="Out of Scope" tone="excluded" />
            </div>
            {proposal.scopeOfWork.outOfScope?.length ? (
              <ul className="space-y-1 text-slate-700">
                {proposal.scopeOfWork.outOfScope.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500">No explicit exclusions listed.</p>
            )}
          </div>

          {proposal.scopeOfWork.unclearRequirementsRequiringConfirmation
            ?.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-2">
                <StatusTag label="Pending Confirmation" tone="warning" />
              </div>
              <ul className="space-y-1.5">
                {proposal.scopeOfWork.unclearRequirementsRequiringConfirmation.map(
                  (entry) => (
                    <li
                      key={entry.traceId}
                      className="rounded-lg border border-amber-200/75 bg-amber-50/40 px-3 py-2"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <IdBadge id={entry.traceId} />
                        <span className="font-medium text-midnight">
                          {entry.summary}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-amber-900">
                        Confirmation needed: {entry.confirmationNeeded}
                      </p>
                    </li>
                  )
                )}
              </ul>
            </div>
          )}
        </div>
      );

    case "deliverables":
      return proposal.deliverables?.length ? (
        <ul className="space-y-2 text-xs">
          {proposal.deliverables.map((d) => (
            <li
              key={d.deliverableId}
              className="rounded-lg border border-border-subtle bg-surface/40 px-3 py-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <IdBadge id={d.deliverableId} tone="sky" />
                  <span className="font-semibold text-midnight">
                    {d.description}
                  </span>
                </div>
                {d.linkedRequirementIds?.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {d.linkedRequirementIds.map((id) => (
                      <IdBadge key={id} id={id} />
                    ))}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                <span className="font-semibold">Completion expectation: </span>
                {d.completionExpectation}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-500">
          No concrete deliverables confirmed yet.
        </p>
      );

    case "implementationApproach":
      return (
        <div className="space-y-2.5 text-xs text-slate-700">
          {proposal.implementationApproach.phases?.length > 0 && (
            <ol className="space-y-1.5">
              {proposal.implementationApproach.phases.map((p, idx) => (
                <li
                  key={`${p.name}-${idx}`}
                  className="rounded-lg border border-border-subtle bg-surface/40 px-3 py-2"
                >
                  <span className="font-semibold text-midnight">
                    {idx + 1}. {p.name}:
                  </span>{" "}
                  {p.summary}
                </li>
              ))}
            </ol>
          )}
          <div>
            <p className="font-semibold text-slate-800">Technical Approach</p>
            <p className="mt-0.5 whitespace-pre-line">
              {proposal.implementationApproach.technicalApproach}
            </p>
          </div>
          {proposal.implementationApproach.dependenciesAndPrerequisites?.length >
            0 && (
            <div>
              <p className="font-semibold text-slate-800">
                Dependencies &amp; Prerequisites
              </p>
              <ul className="mt-1 space-y-1 text-slate-600">
                {proposal.implementationApproach.dependenciesAndPrerequisites.map(
                  (dep, idx) => (
                    <li key={idx}>• {dep}</li>
                  )
                )}
              </ul>
            </div>
          )}
        </div>
      );

    case "timelineAndMilestones":
      return (
        <div className="space-y-2.5 text-xs text-slate-700">
          <div className="flex flex-wrap items-center gap-2">
            <StatusTag
              label={
                proposal.timelineAndMilestones.isEstimated
                  ? "Estimated Duration Range"
                  : "To be confirmed"
              }
              tone={
                proposal.timelineAndMilestones.isEstimated
                  ? "confirmed"
                  : "warning"
              }
            />
          </div>
          <p>{proposal.timelineAndMilestones.summary}</p>
          {proposal.timelineAndMilestones.milestones?.length > 0 && (
            <ul className="space-y-1.5">
              {proposal.timelineAndMilestones.milestones.map((m, idx) => (
                <li
                  key={`${m.name}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface/40 px-3 py-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-midnight">{m.name}</span>
                    {m.linkedTaskIds?.map((tid) => (
                      <IdBadge key={tid} id={tid} tone="midnight" />
                    ))}
                  </div>
                  <span className="font-mono text-[11px] text-slate-600">
                    {m.durationRange}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      );

    case "effortAndResources":
      return (
        <div className="space-y-2.5 text-xs text-slate-700">
          <div className="flex flex-wrap items-center gap-2">
            <StatusTag
              label={
                proposal.effortAndResources.availability === "estimated"
                  ? "From Project Estimate"
                  : "Estimation Unavailable"
              }
              tone={
                proposal.effortAndResources.availability === "estimated"
                  ? "confirmed"
                  : "warning"
              }
            />
            <span className="font-mono text-[11px] font-semibold text-midnight">
              {proposal.effortAndResources.effortRange}
            </span>
          </div>
          <p>{proposal.effortAndResources.summary}</p>
          {proposal.effortAndResources.roles?.length > 0 && (
            <ul className="space-y-1">
              {proposal.effortAndResources.roles.map((r, idx) => (
                <li
                  key={`${r.role}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface/40 px-3 py-1.5"
                >
                  <span>
                    <span className="font-semibold text-midnight">
                      {r.role}
                    </span>{" "}
                    <span className="text-slate-500">— {r.focus}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-600">
                    {r.range}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      );

    case "assumptionsAndConstraints": {
      const s = proposal.assumptionsAndConstraints;
      const groups = [
        { label: "Confirmed Facts", items: s.confirmedFacts },
        { label: "Estimation Assumptions", items: s.estimationAssumptions },
        { label: "Unresolved Decisions", items: s.unresolvedDecisions },
        { label: "Risks & Constraints", items: s.risksAndConstraints },
      ];
      return (
        <div className="grid gap-2.5 text-xs sm:grid-cols-2">
          {groups.map((group) => (
            <div
              key={group.label}
              className="rounded-lg border border-border-subtle bg-surface/40 p-3"
            >
              <p className="font-semibold text-midnight">{group.label}</p>
              {group.items?.length ? (
                <ul className="mt-1.5 space-y-1 text-slate-600">
                  {group.items.map((entry, idx) => (
                    <li key={idx}>• {entry}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-slate-500">None listed.</p>
              )}
            </div>
          ))}
        </div>
      );
    }

    case "acceptanceCriteria":
      return proposal.acceptanceCriteria?.length ? (
        <ul className="space-y-2 text-xs">
          {proposal.acceptanceCriteria.map((ac) => (
            <li
              key={ac.id}
              className="rounded-lg border border-border-subtle bg-surface/40 px-3 py-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-midnight">
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[10px] text-slate-500">
                    {ac.id}
                  </span>
                  {ac.criterion}
                </span>
                {ac.linkedIds?.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {ac.linkedIds.map((id) => (
                      <IdBadge key={id} id={id} />
                    ))}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                <span className="font-semibold">Verification: </span>
                {ac.verificationMethod}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-500">To be confirmed.</p>
      );

    case "clientResponsibilities": {
      const s = proposal.clientResponsibilities;
      const groups = [
        { label: "Information Needed", items: s.informationNeeded },
        { label: "Required Approvals", items: s.requiredApprovals },
        { label: "Dependencies", items: s.dependencies },
      ];
      return (
        <div className="grid gap-2.5 text-xs sm:grid-cols-3">
          {groups.map((group) => (
            <div
              key={group.label}
              className="rounded-lg border border-border-subtle bg-surface/40 p-3"
            >
              <p className="font-semibold text-midnight">{group.label}</p>
              {group.items?.length ? (
                <ul className="mt-1.5 space-y-1 text-slate-600">
                  {group.items.map((entry, idx) => (
                    <li key={idx}>• {entry}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-slate-500">None listed.</p>
              )}
            </div>
          ))}
        </div>
      );
    }

    case "changeManagement":
      return (
        <div className="space-y-2 text-xs leading-relaxed text-slate-700">
          <p className="whitespace-pre-line">
            {proposal.changeManagement.processSummary}
          </p>
          <p>
            <span className="font-semibold text-midnight">Impact review: </span>
            {proposal.changeManagement.impactReviewApproach}
          </p>
          <p>
            <span className="font-semibold text-midnight">Traceability: </span>
            {proposal.changeManagement.traceabilityReference}
          </p>
        </div>
      );

    case "commercialInformation":
      return (
        <dl className="grid gap-2.5 text-xs sm:grid-cols-3">
          {[
            { label: "Budget", value: proposal.commercialInformation.budget },
            {
              label: "Payment Terms",
              value: proposal.commercialInformation.paymentTerms,
            },
            {
              label: "Contractual Terms",
              value: proposal.commercialInformation.contractualTerms,
            },
          ].map((entry) => {
            const isUnresolved = /not provided|to be agreed|to be confirmed/i.test(
              entry.value
            );
            return (
              <div
                key={entry.label}
                className="rounded-lg border border-border-subtle bg-surface/40 p-3"
              >
                <dt className="flex flex-wrap items-center justify-between gap-1 font-semibold text-midnight">
                  {entry.label}
                  {isUnresolved && <StatusTag label="Pending" tone="warning" />}
                </dt>
                <dd className="mt-1 text-slate-600">{entry.value}</dd>
              </div>
            );
          })}
        </dl>
      );

    default:
      return null;
  }
}

export default function ProposalPanel({
  proposal = null,
  status = "idle",
  error = null,
  isStale = false,
  hasSourceItems = false,
  editableSections = {},
  originalSections = {},
  onChangeSection,
  onResetSection,
  onResetAllEdits,
  onGenerate,
  onCopyProposal,
}) {
  const [editingMap, setEditingMap] = useState({});
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    setEditingMap({});
    setConfirmReplace(false);
  }, [proposal]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const isLoading = status === "loading";
  const hasEdits =
    proposal !== null && hasManualProposalEdits(editableSections, originalSections);

  const handleRegenerateClick = () => {
    if (isLoading || !hasSourceItems) return;
    if (proposal && hasEdits) {
      setConfirmReplace(true);
      return;
    }
    onGenerate();
  };

  const handleConfirmReplace = () => {
    setConfirmReplace(false);
    onGenerate();
  };

  const handleCopy = async () => {
    const ok = await onCopyProposal();
    if (!ok) return;
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    setCopied(true);
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2200);
  };

  return (
    <div id="proposal">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-midnight text-white">
            <FileSignature className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-midnight">
              Project Proposal &amp; Statement of Work
            </h3>
            <p className="text-[11px] text-slate-500">
              12-section editable SOW grounded in reviewed scope, traceability
              IDs, and AI Project Estimation
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {proposal && hasEdits && (
            <button
              type="button"
              onClick={onResetAllEdits}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-surface-muted hover:text-midnight"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Edits
            </button>
          )}
          {proposal && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-surface-muted hover:text-midnight"
            >
              {copied ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Proposal
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleRegenerateClick}
            disabled={isLoading || !hasSourceItems}
            aria-busy={isLoading}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet px-3.5 py-2 text-xs font-semibold text-white shadow-[var(--shadow-cta)] transition-all hover:bg-violet-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Generating...
              </>
            ) : proposal ? (
              <>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Regenerate Proposal
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Generate Proposal
              </>
            )}
          </button>
        </div>
      </div>

      {/* Guard: protect manual edits before replacing */}
      {confirmReplace && (
        <div
          role="alertdialog"
          aria-labelledby="proposal-replace-title"
          className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950"
        >
          <p id="proposal-replace-title" className="font-semibold">
            You have manual edits in this proposal
          </p>
          <p className="mt-1 text-amber-900">
            Regenerating will replace the current proposal sections with a fresh
            AI draft. Cancel to keep your edits intact.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleConfirmReplace}
              className="rounded-lg bg-midnight px-3 py-1.5 text-xs font-semibold text-white hover:bg-midnight-soft"
            >
              Replace with New Proposal
            </button>
            <button
              type="button"
              onClick={() => setConfirmReplace(false)}
              className="rounded-lg border border-border-subtle bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-surface-muted"
            >
              Cancel (Keep My Edits)
            </button>
          </div>
        </div>
      )}

      {/* Stale warning */}
      {proposal && isStale && !isLoading && (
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
                Proposal may be outdated after upstream changes
              </p>
              <p className="mt-0.5 text-amber-900/90">
                Requirements, deliverables, or estimation data changed after
                this proposal was generated. Your manual edits remain untouched.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRegenerateClick}
            disabled={isLoading || !hasSourceItems}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/70"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Regenerate
          </button>
        </div>
      )}

      {/* Loading */}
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
              Generating project proposal &amp; Statement of Work...
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Drafting scope boundaries, linked deliverables, measurable
              acceptance criteria, change management, and commercial disclosures.
            </p>
          </div>
        </div>
      )}

      {/* Error */}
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
                  Proposal generation failed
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
              onClick={handleRegenerateClick}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100/70"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try Again
            </button>
          )}
        </div>
      )}

      {/* Empty */}
      {!proposal && !isLoading && status !== "error" && (
        <div className="mt-4 rounded-xl border border-dashed border-border-subtle bg-surface/60 px-5 py-7 text-center">
          <p className="text-sm font-medium text-midnight">
            No proposal generated yet
          </p>
          <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-slate-600">
            Optionally generate an estimate above first, then click{" "}
            <span className="font-semibold text-midnight">
              Generate Proposal
            </span>{" "}
            to assemble a structured 12-section Proposal &amp; Statement of Work.
            Commercial terms remain safely marked{" "}
            <span className="font-medium text-slate-700">Not provided</span> or{" "}
            <span className="font-medium text-slate-700">To be agreed</span>{" "}
            unless supplied in your request.
          </p>
        </div>
      )}

      {/* 12 Editable Proposal Sections */}
      {proposal && (
        <div className="mt-4 space-y-3">
          {PROPOSAL_SECTION_DEFS.map(({ key, label }) => {
            const isEditing = Boolean(editingMap[key]);
            const isSectionEdited =
              String(editableSections[key] ?? "") !==
              String(originalSections[key] ?? "");

            return (
              <section
                key={key}
                className="rounded-xl border border-border-subtle bg-white p-4"
              >
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/80 pb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-xs font-semibold tracking-wide text-midnight uppercase">
                      {label}
                    </h4>
                    {isSectionEdited && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-lavender px-2 py-0.5 text-[10px] font-medium text-violet-dark ring-1 ring-inset ring-lavender-border">
                        <PencilLine
                          className="h-2.5 w-2.5"
                          aria-hidden="true"
                        />
                        Edited
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isSectionEdited && (
                      <button
                        type="button"
                        onClick={() => onResetSection(key)}
                        className="rounded-md border border-border-subtle bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-surface-muted hover:text-midnight"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setEditingMap((prev) => ({
                          ...prev,
                          [key]: !prev[key],
                        }))
                      }
                      aria-expanded={isEditing}
                      className={`rounded-md border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                        isEditing
                          ? "border-violet bg-lavender text-violet-dark"
                          : "border-border-subtle bg-white text-slate-600 hover:bg-surface-muted hover:text-midnight"
                      }`}
                    >
                      {isEditing ? "Done" : "Edit"}
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div>
                    <label htmlFor={`proposal-edit-${key}`} className="sr-only">
                      Edit {label}
                    </label>
                    <textarea
                      id={`proposal-edit-${key}`}
                      aria-label={`Edit ${label}`}
                      value={editableSections[key] ?? ""}
                      onChange={(e) => onChangeSection(key, e.target.value)}
                      rows={6}
                      className="w-full resize-y rounded-lg border border-border-subtle bg-surface/40 px-3 py-2.5 font-mono text-xs leading-relaxed text-midnight focus:border-violet focus:bg-white focus:ring-2 focus:ring-violet/15 focus:outline-none"
                    />
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      Edits are local to this proposal draft and never change
                      your original request or AI classifications. Copy Proposal
                      exports your latest edited text.
                    </p>
                  </div>
                ) : isSectionEdited ? (
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                    {editableSections[key]}
                  </p>
                ) : (
                  <StructuredSectionBody
                    sectionKey={key}
                    proposal={proposal}
                  />
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
