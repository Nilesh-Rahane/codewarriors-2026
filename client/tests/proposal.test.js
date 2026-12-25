import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  hydrateReviewState,
  moveReviewItem,
} from "../src/utils/analysisReview.js";
import {
  analyzeChangeImpact,
  buildTraceabilityGraph,
} from "../src/utils/traceability.js";
import {
  PROPOSAL_SECTION_DEFS,
  buildProposalPayload,
  computeProposalInputSignature,
  extractTraceableProposalSections,
  formatProposalForCopy,
  hasManualProposalEdits,
  hydrateEditableProposal,
  isProposalStale,
} from "../src/utils/proposal.js";
import {
  generateProjectProposalRequest,
  isValidProposalResponse,
  resolveProposalEndpoint,
} from "../src/services/proposalApi.js";

const SOURCE =
  "We need a clinic booking portal with email confirmations and a modern dashboard.";

function sampleAnalysis() {
  return {
    projectTitle: "Clinic Booking Portal",
    summary: "Online booking portal.",
    confirmedRequirements: [
      {
        requirement: "Email confirmations",
        evidence: "email confirmations",
        priority: "High",
      },
    ],
    unclearRequirements: [
      {
        requirement: "Modern dashboard",
        evidence: "modern dashboard",
        whyUnclear: "Subjective styling.",
      },
    ],
    missingDecisions: [
      {
        decision: "SSO provider",
        importance: "High",
        reason: "Not specified.",
      },
    ],
    deliverables: [{ item: "Email confirmation workflow", completed: false }],
    clientQuestions: [
      {
        question: "Which SSO provider?",
        priority: "High",
        reason: "Blocks authentication.",
      },
    ],
    draftBrief: "Clinic Booking Portal\nSSO: To be confirmed",
  };
}

function sampleProposal() {
  return {
    projectOverview: {
      projectTitle: "Clinic Booking Portal",
      executiveSummary: "Executive summary text.",
      backgroundAndObjective: "Background objective text.",
    },
    projectObjectives: {
      objectives: [
        { statement: "Send confirmations", measurableTarget: "100% test bookings" },
      ],
      expectedOutcomes: ["Fewer manual calls"],
    },
    scopeOfWork: {
      inScope: [{ item: "Email confirmations", linkedRequirementIds: ["REQ-C1"] }],
      outOfScope: ["Native mobile apps"],
      confirmedRequirements: [{ traceId: "REQ-C1", summary: "Email confirmations" }],
      unclearRequirementsRequiringConfirmation: [
        {
          traceId: "REQ-U1",
          summary: "Modern dashboard",
          confirmationNeeded: "Specify KPIs.",
        },
      ],
    },
    deliverables: [
      {
        deliverableId: "DEL-1",
        description: "Email confirmation workflow",
        linkedRequirementIds: ["REQ-C1"],
        completionExpectation: "Verified on staging.",
      },
    ],
    implementationApproach: {
      phases: [{ name: "Build", summary: "Implement notification flow." }],
      technicalApproach: "Event-driven email dispatch.",
      dependenciesAndPrerequisites: ["Email credentials"],
    },
    timelineAndMilestones: {
      summary: "To be confirmed.",
      isEstimated: false,
      milestones: [],
    },
    effortAndResources: {
      availability: "unavailable",
      summary: "Generate Phase 9D estimate for effort ranges.",
      effortRange: "To be confirmed",
      roles: [],
    },
    assumptionsAndConstraints: {
      confirmedFacts: ["Email confirmations stated."],
      estimationAssumptions: [],
      unresolvedDecisions: ["SSO provider (DEC-M1)."],
      risksAndConstraints: ["Pending vendor selection."],
    },
    acceptanceCriteria: [
      {
        id: "AC-1",
        criterion: "Bookings trigger confirmation email within 30 seconds.",
        verificationMethod: "Integration test",
        linkedIds: ["REQ-C1", "DEL-1"],
      },
    ],
    clientResponsibilities: {
      informationNeeded: ["Select SSO provider."],
      requiredApprovals: ["Approve template wording."],
      dependencies: ["Provide DNS records."],
    },
    changeManagement: {
      processSummary: "Changes are logged and reviewed.",
      impactReviewApproach: "Trace direct and indirect impacts.",
      traceabilityReference: "Uses REQ-*, DEL-*, TASK-* IDs.",
    },
    commercialInformation: {
      budget: "Not provided",
      paymentTerms: "To be agreed",
      contractualTerms: "To be confirmed — not a binding legal agreement.",
    },
  };
}

describe("Phase 9E: proposal helpers, editing, stale state, and traceability", () => {
  it("builds proposal payload preserving IDs, traceability summary, null missing evidence, and optional estimate", () => {
    const analysis = sampleAnalysis();
    const hydrated = hydrateReviewState(analysis, SOURCE);

    const payload = buildProposalPayload({
      analysisResult: analysis,
      submittedRequest: SOURCE,
      reviewItems: hydrated.reviewItems,
      deliverables: hydrated.deliverables,
      questions: hydrated.questions,
      checkedDeliverables: {},
      estimate: null,
    });

    assert.equal(payload.projectTitle, "Clinic Booking Portal");
    assert.equal(payload.estimation, null);
    assert.equal(payload.missingDecisions[0].evidence, null);
    assert.equal(payload.clientQuestions[0].traceId, "Q-1");
    assert.equal(payload.traceabilitySummary.total, 3);
  });

  it("hydrates editable sections, tracks manual edits, and copies latest edited text without mutating raw proposal", () => {
    const proposal = sampleProposal();
    const original = hydrateEditableProposal(proposal);
    assert.equal(Object.keys(original).length, PROPOSAL_SECTION_DEFS.length);
    assert.equal(hasManualProposalEdits(original, original), false);

    const edited = {
      ...original,
      commercialInformation: "Budget: Client supplied USD 10k later\nPayment Terms: Net 30",
    };
    assert.equal(hasManualProposalEdits(edited, original), true);
    assert.equal(proposal.commercialInformation.budget, "Not provided");

    const copied = formatProposalForCopy(edited, "Clinic Booking Portal");
    assert.match(copied, /PROJECT PROPOSAL & STATEMENT OF WORK — Clinic Booking Portal/);
    assert.match(copied, /Client supplied USD 10k later/);
    assert.match(copied, /## L\. Commercial Information/);
    assert.equal(formatProposalForCopy({}, ""), "");
  });

  it("detects stale proposals when requirements, deliverables, or estimation change", () => {
    const hydrated = hydrateReviewState(sampleAnalysis(), SOURCE);
    const sig1 = computeProposalInputSignature({
      submittedRequest: SOURCE,
      reviewItems: hydrated.reviewItems,
      deliverables: hydrated.deliverables,
      checkedDeliverables: {},
      estimate: null,
    });
    assert.equal(isProposalStale(sig1, sig1), false);

    const moved = moveReviewItem(hydrated.reviewItems, "confirmed-0", "unclear");
    const sigAfterMove = computeProposalInputSignature({
      submittedRequest: SOURCE,
      reviewItems: moved.items,
      deliverables: hydrated.deliverables,
      checkedDeliverables: {},
      estimate: null,
    });
    assert.equal(isProposalStale(sig1, sigAfterMove), true);

    const sigAfterEstimate = computeProposalInputSignature({
      submittedRequest: SOURCE,
      reviewItems: hydrated.reviewItems,
      deliverables: hydrated.deliverables,
      checkedDeliverables: {},
      estimate: {
        complexity: { level: "Medium" },
        timeline: { minDuration: 4, maxDuration: 6, unit: "weeks" },
        effort: { minHours: 80, maxHours: 120 },
        tasks: [{ id: "TASK-1", minHours: 20, maxHours: 32, dependsOn: [] }],
      },
    });
    assert.equal(isProposalStale(sig1, sigAfterEstimate), true);
  });

  it("links proposal sections into the Phase 9C deterministic traceability graph", () => {
    const hydrated = hydrateReviewState(sampleAnalysis(), SOURCE);
    const proposalSections = extractTraceableProposalSections(sampleProposal());
    assert.equal(proposalSections.length, 3);

    const graph = buildTraceabilityGraph({
      reviewItems: hydrated.reviewItems,
      deliverables: hydrated.deliverables,
      questions: hydrated.questions,
      proposalSections,
    });

    const reqC1 = hydrated.reviewItems.find((i) => i.traceId === "REQ-C1");
    const impacts = analyzeChangeImpact(reqC1, graph);
    const sowScope = impacts.find(
      (i) => i.elementType === "proposal" && i.elementId === "SOW-SCOPE"
    );
    const sowAc = impacts.find(
      (i) => i.elementType === "proposal" && i.elementId === "SOW-ACCEPTANCE"
    );

    assert.equal(sowScope?.impactType, "direct");
    assert.equal(sowAc?.impactType, "direct");
  });
});

describe("Phase 9E: proposalApi client", () => {
  it("normalizes VITE_API_BASE_URL and validates response shape", () => {
    assert.equal(resolveProposalEndpoint(""), "/api/proposal");
    assert.equal(
      resolveProposalEndpoint("https://briefready.onrender.com///"),
      "https://briefready.onrender.com/api/proposal"
    );
    assert.equal(isValidProposalResponse(sampleProposal()), true);
    assert.equal(isValidProposalResponse({ projectOverview: {} }), false);
  });

  it("handles success, 429 rate-limit, 502 invalid response, and network failures safely", async () => {
    const originalFetch = globalThis.fetch;
    try {
      const expected = sampleProposal();
      globalThis.fetch = async (url, init) => {
        assert.equal(url, "/api/proposal");
        assert.equal(init.method, "POST");
        return { ok: true, status: 200, json: async () => expected };
      };
      const res = await generateProjectProposalRequest({ projectTitle: "Demo" });
      assert.deepEqual(res, expected);

      globalThis.fetch = async () => ({
        ok: false,
        status: 429,
        json: async () => ({ error: { code: "RATE_LIMIT_EXCEEDED" } }),
      });
      await assert.rejects(
        () => generateProjectProposalRequest({ projectTitle: "Demo" }),
        (err) => err.status === 429 && err.code === "RATE_LIMIT_EXCEEDED"
      );

      globalThis.fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => ({ broken: true }),
      });
      await assert.rejects(
        () => generateProjectProposalRequest({ projectTitle: "Demo" }),
        (err) => err.status === 502 && err.code === "INVALID_AI_RESPONSE"
      );

      globalThis.fetch = async () => {
        throw new TypeError("fetch failed");
      };
      await assert.rejects(
        () => generateProjectProposalRequest({ projectTitle: "Demo" }),
        (err) => err.status === 0 && err.code === "NETWORK_ERROR"
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
