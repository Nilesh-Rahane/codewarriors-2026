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
  buildEstimatePayload,
  computeEstimateInputSignature,
  extractTraceableTasks,
  formatRange,
  isEstimateStale,
} from "../src/utils/estimation.js";
import {
  generateProjectEstimateRequest,
  isValidEstimateResponse,
  resolveEstimateEndpoint,
} from "../src/services/estimateApi.js";

const SOURCE =
  "We need a booking portal with email confirmations and a modern dashboard.";

function sampleAnalysis() {
  return {
    projectTitle: "Booking Portal",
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
        whyUnclear: "Subjective styling term.",
      },
    ],
    missingDecisions: [
      {
        decision: "SSO provider",
        importance: "High",
        reason: "Not specified.",
      },
    ],
    deliverables: [
      { item: "Email confirmation flow", completed: false },
    ],
    clientQuestions: [
      {
        question: "Which SSO vendor should we use?",
        priority: "High",
        reason: "Blocks auth setup.",
      },
    ],
    draftBrief: "Booking Portal\nSSO: To be confirmed",
  };
}

function sampleEstimate() {
  return {
    complexity: {
      level: "Medium",
      explanation: "Clear core flow with open auth decision.",
      factors: ["SSO pending"],
      confidence: "Medium",
    },
    timeline: {
      minDuration: 3,
      maxDuration: 5,
      unit: "weeks",
      phases: [],
      assumptions: [],
      increaseFactors: [],
      decreaseFactors: [],
    },
    effort: {
      minHours: 60,
      maxHours: 96,
      roles: [],
      basis: "Confirmed scope plus discovery buffer.",
    },
    tasks: [
      {
        id: "TASK-1",
        title: "Lock SSO choice",
        description: "Resolve vendor.",
        minHours: 6,
        maxHours: 10,
        linkedRequirementIds: ["DEC-M1"],
        linkedDeliverableIds: [],
        dependsOn: [],
        priority: "High",
        confidence: "Low",
      },
      {
        id: "TASK-2",
        title: "Build email confirmations",
        description: "Send booking emails.",
        minHours: 16,
        maxHours: 24,
        linkedRequirementIds: ["REQ-C1"],
        linkedDeliverableIds: ["DEL-1"],
        dependsOn: ["TASK-1"],
        priority: "High",
        confidence: "Medium",
      },
      {
        id: "TASK-3",
        title: "Regression QA for notifications",
        description: "Verify templates and delivery.",
        minHours: 8,
        maxHours: 12,
        linkedRequirementIds: [],
        linkedDeliverableIds: [],
        dependsOn: ["TASK-2"],
        priority: "Medium",
        confidence: "Medium",
      },
    ],
    assumptionsAndRisks: {
      confirmedFacts: ["Email confirmations required."],
      estimationAssumptions: ["Standard email API."],
      unresolvedDecisions: ["SSO vendor pending."],
      risks: [],
    },
    warnings: [
      {
        severity: "High",
        message: "SSO provider missing.",
        relatedIds: ["DEC-M1"],
      },
    ],
    disclaimer: "Planning estimate range, not a contractual quote.",
  };
}

describe("Phase 9D: estimation helpers and traceability integration", () => {
  it("builds payload preserving traceIds, user clarifications, and null evidence for missing items", () => {
    const analysis = sampleAnalysis();
    const hydrated = hydrateReviewState(analysis, SOURCE);
    const moved = moveReviewItem(
      hydrated.reviewItems,
      "confirmed-0",
      "missing"
    );

    const payload = buildEstimatePayload({
      analysisResult: analysis,
      submittedRequest: SOURCE,
      reviewItems: moved.items,
      deliverables: hydrated.deliverables,
      checkedDeliverables: { "deliverable-0": true },
    });

    assert.equal(payload.projectTitle, "Booking Portal");
    assert.equal(payload.originalRequest, SOURCE);
    assert.equal(payload.confirmedRequirements.length, 0);
    assert.equal(payload.missingDecisions.length, 2);

    const movedMissing = payload.missingDecisions.find(
      (d) => d.traceId === "REQ-C1"
    );
    assert.ok(movedMissing);
    assert.equal(movedMissing.evidence, null);
    assert.equal(movedMissing.isUserCorrected, true);
    assert.equal(payload.deliverables[0].completed, true);
    assert.equal(payload.deliverables[0].traceId, "DEL-1");
  });

  it("detects stale estimates after classification changes, notes, or deliverable toggles", () => {
    const hydrated = hydrateReviewState(sampleAnalysis(), SOURCE);
    const baseline = computeEstimateInputSignature({
      submittedRequest: SOURCE,
      reviewItems: hydrated.reviewItems,
      deliverables: hydrated.deliverables,
      checkedDeliverables: hydrated.checkedDeliverables,
    });

    assert.equal(isEstimateStale(baseline, baseline), false);
    assert.equal(isEstimateStale("", baseline), false);

    // Reclassification triggers stale state
    const moved = moveReviewItem(hydrated.reviewItems, "confirmed-0", "unclear");
    const afterMove = computeEstimateInputSignature({
      submittedRequest: SOURCE,
      reviewItems: moved.items,
      deliverables: hydrated.deliverables,
      checkedDeliverables: hydrated.checkedDeliverables,
    });
    assert.equal(isEstimateStale(baseline, afterMove), true);

    // Deliverable toggle triggers stale state
    const afterCheck = computeEstimateInputSignature({
      submittedRequest: SOURCE,
      reviewItems: hydrated.reviewItems,
      deliverables: hydrated.deliverables,
      checkedDeliverables: { "deliverable-0": true },
    });
    assert.equal(isEstimateStale(baseline, afterCheck), true);
  });

  it("connects TASK-* items and dependsOn edges into Phase 9C deterministic impact analysis", () => {
    const hydrated = hydrateReviewState(sampleAnalysis(), SOURCE);
    const tasks = extractTraceableTasks(sampleEstimate());

    const graph = buildTraceabilityGraph({
      reviewItems: hydrated.reviewItems,
      deliverables: hydrated.deliverables,
      questions: hydrated.questions,
      tasks,
    });

    // Changing REQ-C1 directly hits TASK-2 and indirectly hits TASK-3 via dependsOn
    const reqC1 = hydrated.reviewItems.find((i) => i.traceId === "REQ-C1");
    const impacts = analyzeChangeImpact(reqC1, graph);
    const directTask = impacts.find(
      (i) => i.elementType === "task" && i.elementId === "TASK-2"
    );
    const indirectTask = impacts.find(
      (i) => i.elementType === "task" && i.elementId === "TASK-3"
    );

    assert.equal(directTask?.impactType, "direct");
    assert.equal(indirectTask?.impactType, "indirect");

    // Existing review state remains untouched
    assert.equal(reqC1.status, "confirmed");
  });

  it("formats numeric ranges cleanly", () => {
    assert.equal(formatRange(4, 6, "weeks"), "4–6 weeks");
    assert.equal(formatRange(10, 10, "hrs"), "10 hrs");
    assert.equal(formatRange(1.5, 2.5, "weeks"), "1.5–2.5 weeks");
  });
});

describe("Phase 9D: estimateApi client", () => {
  it("normalizes VITE_API_BASE_URL without double slashes and falls back to relative path", () => {
    assert.equal(resolveEstimateEndpoint(""), "/api/estimate");
    assert.equal(resolveEstimateEndpoint(undefined), "/api/estimate");
    assert.equal(
      resolveEstimateEndpoint("https://briefready.onrender.com///"),
      "https://briefready.onrender.com/api/estimate"
    );
    assert.equal(
      resolveEstimateEndpoint("  https://briefready.onrender.com  "),
      "https://briefready.onrender.com/api/estimate"
    );
  });

  it("validates estimate response shape", () => {
    assert.equal(isValidEstimateResponse(sampleEstimate()), true);
    assert.equal(isValidEstimateResponse(null), false);
    assert.equal(isValidEstimateResponse({ tasks: [] }), false);
  });

  it("handles successful POST, 429 rate-limit, 502 invalid response, and network failures safely", async () => {
    const originalFetch = globalThis.fetch;
    try {
      const expected = sampleEstimate();
      globalThis.fetch = async (url, init) => {
        assert.equal(url, "/api/estimate");
        assert.equal(init.method, "POST");
        return {
          ok: true,
          status: 200,
          json: async () => expected,
        };
      };

      const res = await generateProjectEstimateRequest({ projectTitle: "Demo" });
      assert.deepEqual(res, expected);

      globalThis.fetch = async () => ({
        ok: false,
        status: 429,
        json: async () => ({ error: { code: "RATE_LIMIT_EXCEEDED" } }),
      });
      await assert.rejects(
        () => generateProjectEstimateRequest({ projectTitle: "Demo" }),
        (err) => err.status === 429 && err.code === "RATE_LIMIT_EXCEEDED"
      );

      globalThis.fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => ({ broken: true }),
      });
      await assert.rejects(
        () => generateProjectEstimateRequest({ projectTitle: "Demo" }),
        (err) => err.status === 502 && err.code === "INVALID_AI_RESPONSE"
      );

      globalThis.fetch = async () => {
        throw new TypeError("fetch failed");
      };
      await assert.rejects(
        () => generateProjectEstimateRequest({ projectTitle: "Demo" }),
        (err) => err.status === 0 && err.code === "NETWORK_ERROR"
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
