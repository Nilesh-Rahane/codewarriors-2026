import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  hydrateReviewState,
  moveReviewItem,
  restoreAiReviewState,
} from "../src/utils/analysisReview.js";
import {
  analyzeAllChangesImpact,
  analyzeChangeImpact,
  attachSourceTraceability,
  buildTraceabilityGraph,
  createChangeEvent,
  findEvidenceMatches,
  getActiveEvidenceMeta,
  getTraceabilitySummary,
  resolveEvidenceForItem,
} from "../src/utils/traceability.js";

const SAMPLE_SOURCE = [
  "We need a booking portal for our clinic.",
  "Patients must receive email confirmations after booking.",
  "The dashboard should look modern and fast.",
  "Patients must receive email confirmations for cancellations too.",
].join("\n");

function createSampleAnalysis() {
  return {
    projectTitle: "Clinic Booking Portal",
    summary: "Online booking system with notifications.",
    confirmedRequirements: [
      {
        requirement: "Email confirmation notifications for bookings",
        evidence: "Patients must receive email confirmations",
        priority: "High",
      },
      {
        requirement: "Email confirmation notifications for cancellations",
        evidence: "Patients must receive email confirmations",
        priority: "Medium",
      },
    ],
    unclearRequirements: [
      {
        requirement: "Dashboard performance and visual styling",
        evidence: "look modern and fast",
        whyUnclear: "Modern and fast lack measurable targets.",
      },
    ],
    missingDecisions: [
      {
        decision: "Authentication provider",
        importance: "High",
        reason: "No login method was specified.",
      },
    ],
    deliverables: [
      {
        item: "Booking email confirmation templates and notifications",
        completed: false,
      },
      {
        item: "Analytics CSV export module",
        completed: false,
      },
    ],
    clientQuestions: [
      {
        question: "Which email confirmations need cancellation links?",
        priority: "High",
        reason: "Affects email notification workflow scope.",
      },
      {
        question: "Should invoices support multi-currency rounding?",
        priority: "Low",
        reason: "Billing format is not defined.",
      },
    ],
    draftBrief: "Clinic Booking Portal\nStatus: To be confirmed",
  };
}

describe("traceability — IDs and source verification", () => {
  it("1. generates stable IDs and permanent traceIds preserved across moves", () => {
    const hydrated = hydrateReviewState(createSampleAnalysis(), SAMPLE_SOURCE);
    assert.equal(hydrated.reviewItems[0].id, "confirmed-0");
    assert.equal(hydrated.reviewItems[0].traceId, "REQ-C1");
    assert.equal(hydrated.reviewItems[1].traceId, "REQ-C2");
    assert.equal(hydrated.reviewItems[2].traceId, "REQ-U1");
    assert.equal(hydrated.reviewItems[3].traceId, "DEC-M1");
    assert.equal(hydrated.deliverables[0].traceId, "DEL-1");
    assert.equal(hydrated.questions[0].traceId, "Q-1");

    const moved = moveReviewItem(
      hydrated.reviewItems,
      "confirmed-0",
      "unclear"
    );
    assert.equal(moved.ok, true);
    assert.equal(moved.movedItem.id, "confirmed-0");
    assert.equal(moved.movedItem.traceId, "REQ-C1");
    assert.equal(moved.movedItem.originalStatus, "confirmed");
    assert.equal(moved.movedItem.status, "unclear");
  });

  it("2. verifies exact source phrase with character ranges, line numbers, whitespace and smart-quote normalization", () => {
    const source = "Intro line.\nClient said: \u201CPayments  must\nwork cleanly.\u201D";
    const matches = findEvidenceMatches(source, '"Payments must work cleanly."');
    assert.equal(matches.length, 1);
    assert.equal(matches[0].lineStart, 2);
    assert.equal(matches[0].lineEnd, 3);
    assert.equal(source.slice(matches[0].start, matches[0].end), "\u201CPayments  must\nwork cleanly.\u201D");

    const exact = findEvidenceMatches(SAMPLE_SOURCE, "look modern and fast");
    assert.equal(exact.length, 1);
    assert.equal(exact[0].lineStart, 3);
    assert.equal(exact[0].matchedText, "look modern and fast");
  });

  it("3. handles repeated source phrases by assigning distinct occurrences and flagging ambiguity", () => {
    const hydrated = hydrateReviewState(createSampleAnalysis(), SAMPLE_SOURCE);
    const first = hydrated.reviewItems[0].sourceEvidence;
    const second = hydrated.reviewItems[1].sourceEvidence;

    assert.equal(first.status, "ambiguous");
    assert.equal(first.totalOccurrences, 2);
    assert.equal(first.occurrenceIndex, 1);
    assert.equal(first.lineStart, 2);

    assert.equal(second.status, "ambiguous");
    assert.equal(second.totalOccurrences, 2);
    assert.equal(second.occurrenceIndex, 2);
    assert.equal(second.lineStart, 4);
    assert.notEqual(first.start, second.start);

    // Exhausted third claim still surfaces ambiguity transparently without crashing
    const claimed = [
      { start: first.start, end: first.end },
      { start: second.start, end: second.end },
    ];
    const third = resolveEvidenceForItem(
      { originalStatus: "confirmed", evidence: "Patients must receive email confirmations" },
      SAMPLE_SOURCE,
      claimed
    );
    assert.equal(third.status, "ambiguous");
    assert.equal(third.totalOccurrences, 2);
    assert.equal(third.occurrenceIndex, 1);
  });

  it("4. marks Missing items without quotes and fabricated quotes as unverified", () => {
    const hydrated = hydrateReviewState(createSampleAnalysis(), SAMPLE_SOURCE);
    const missingItem = hydrated.reviewItems[3];
    const missingMeta = getActiveEvidenceMeta(missingItem);
    assert.equal(missingMeta.status, "missing");
    assert.equal(missingMeta.label, "Not stated in request");
    assert.equal(missingMeta.meta, null);

    // Moving a quoted item to Missing must hide its quote in active evidence meta
    const movedToMissing = moveReviewItem(
      hydrated.reviewItems,
      "confirmed-0",
      "missing"
    );
    const hiddenMeta = getActiveEvidenceMeta(movedToMissing.movedItem);
    assert.equal(hiddenMeta.status, "missing");
    assert.equal(hiddenMeta.meta, null);

    // Fabricated quote not present in sourceText is explicitly marked unverified
    const unverified = attachSourceTraceability(
      [
        {
          id: "confirmed-x",
          traceId: "REQ-CX",
          status: "confirmed",
          originalStatus: "confirmed",
          text: "Invented SSO requirement",
          evidence: "Support SAML 2.0 single sign-on",
        },
      ],
      SAMPLE_SOURCE
    );
    assert.equal(unverified[0].sourceEvidence.status, "unverified");
    assert.equal(unverified[0].sourceEvidence.start, null);
    assert.equal(getActiveEvidenceMeta(unverified[0]).status, "unverified");

    // Moving genuinely Missing -> Confirmed with user note labels it user-clarification
    const clarified = moveReviewItem(
      hydrated.reviewItems,
      "missing-0",
      "confirmed",
      "Client confirmed OAuth via email."
    );
    assert.equal(clarified.ok, true);
    const clarifiedMeta = getActiveEvidenceMeta(clarified.movedItem);
    assert.equal(clarifiedMeta.status, "user-clarification");
    assert.equal(clarifiedMeta.meta, null);
  });

  it("5. preserves original request snapshot immutability", () => {
    const original = SAMPLE_SOURCE;
    const hydrated = hydrateReviewState(createSampleAnalysis(), original);
    assert.equal(original, SAMPLE_SOURCE);
    assert.equal(hydrated.reviewItems[0].sourceEvidence.lineStart, 2);
  });
});

describe("traceability — change tracking & restoration", () => {
  it("6. creates append-only change events with accurate revision and changeType", () => {
    const hydrated = hydrateReviewState(createSampleAnalysis(), SAMPLE_SOURCE);
    const moved = moveReviewItem(
      hydrated.reviewItems,
      "confirmed-0",
      "unclear"
    );
    const ev1 = createChangeEvent({
      item: moved.movedItem,
      fromStatus: "confirmed",
      toStatus: "unclear",
      note: null,
      revision: 1,
    });
    assert.equal(ev1.id, "chg-1-confirmed-0");
    assert.equal(ev1.traceId, "REQ-C1");
    assert.equal(ev1.changeType, "reclassified");
    assert.equal(ev1.fromStatus, "confirmed");
    assert.equal(ev1.toStatus, "unclear");
    assert.equal(typeof ev1.timestamp, "string");

    const reverted = moveReviewItem(moved.items, "confirmed-0", "confirmed");
    const ev2 = createChangeEvent({
      item: reverted.movedItem,
      fromStatus: "unclear",
      toStatus: "confirmed",
      revision: 2,
    });
    assert.equal(ev2.changeType, "reverted-to-original");
  });

  it("7. restores AI classifications while preserving sourceEvidence and traceId", () => {
    const analysis = createSampleAnalysis();
    const hydrated = hydrateReviewState(analysis, SAMPLE_SOURCE);
    const moved = moveReviewItem(hydrated.reviewItems, "confirmed-0", "missing");
    assert.equal(moved.movedItem.isUserCorrected, true);
    assert.equal(getActiveEvidenceMeta(moved.movedItem).status, "missing");

    const restored = restoreAiReviewState(analysis, SAMPLE_SOURCE);
    assert.equal(restored.reviewItems[0].status, "confirmed");
    assert.equal(restored.reviewItems[0].traceId, "REQ-C1");
    assert.equal(restored.reviewItems[0].isUserCorrected, false);
    assert.equal(
      restored.reviewItems[0].sourceEvidence.lineStart,
      hydrated.reviewItems[0].sourceEvidence.lineStart
    );
  });
});

describe("traceability — deterministic change impact analysis", () => {
  it("8. identifies direct impacts via explicit IDs and conservative token overlap", () => {
    const hydrated = hydrateReviewState(createSampleAnalysis(), SAMPLE_SOURCE);
    const deliverablesWithExplicit = hydrated.deliverables.map((d, idx) =>
      idx === 0 ? { ...d, linkedRequirementIds: ["REQ-C1"] } : d
    );
    const graph = buildTraceabilityGraph({
      reviewItems: hydrated.reviewItems,
      deliverables: deliverablesWithExplicit,
      questions: hydrated.questions,
    });

    const impacts = analyzeChangeImpact(hydrated.reviewItems[0], graph);
    const explicitDel = impacts.find(
      (i) => i.elementType === "deliverable" && i.elementId === "deliverable-0"
    );
    assert.ok(explicitDel);
    assert.equal(explicitDel.impactType, "direct");
    assert.equal(explicitDel.linkSource, "explicit");

    const matchedQuestion = impacts.find(
      (i) => i.elementType === "question" && i.elementId === "question-0"
    );
    assert.ok(matchedQuestion);
    assert.equal(matchedQuestion.impactType, "direct");
    assert.equal(matchedQuestion.linkSource, "keyword-match");
    assert.equal(matchedQuestion.requiresReview, true);
  });

  it("9. identifies indirect impacts across shared deliverables and task dependsOn BFS", () => {
    const hydrated = hydrateReviewState(createSampleAnalysis(), SAMPLE_SOURCE);
    const tasks = [
      {
        id: "TASK-1",
        title: "Email service integration",
        linkedRequirementIds: ["REQ-C1"],
        dependsOn: [],
      },
      {
        id: "TASK-2",
        title: "Notification QA testing",
        linkedRequirementIds: [],
        dependsOn: ["TASK-1"],
      },
      {
        id: "TASK-3",
        title: "Release readiness sign-off",
        linkedRequirementIds: [],
        dependsOn: ["TASK-2"],
      },
    ];
    const graph = buildTraceabilityGraph({
      reviewItems: hydrated.reviewItems,
      deliverables: hydrated.deliverables,
      questions: hydrated.questions,
      tasks,
    });

    const impacts = analyzeChangeImpact(hydrated.reviewItems[0], graph);
    const directTask = impacts.find((i) => i.elementId === "TASK-1");
    const indirectTask2 = impacts.find((i) => i.elementId === "TASK-2");
    const indirectTask3 = impacts.find((i) => i.elementId === "TASK-3");

    assert.equal(directTask?.impactType, "direct");
    assert.equal(indirectTask2?.impactType, "indirect");
    assert.equal(indirectTask3?.impactType, "indirect");

    // Proposal extension point also links cleanly
    const proposalGraph = buildTraceabilityGraph({
      reviewItems: hydrated.reviewItems,
      proposalSections: [
        { id: "SOW-2", title: "Scope of Work", linkedRequirementIds: ["REQ-C1"] },
      ],
    });
    const proposalImpact = analyzeChangeImpact(
      hydrated.reviewItems[0],
      proposalGraph
    ).find((i) => i.elementType === "proposal");
    assert.equal(proposalImpact?.elementId, "SOW-2");
    assert.equal(proposalImpact?.impactType, "direct");
  });

  it("10. returns explicit unknown impact entry when no link exists", () => {
    const hydrated = hydrateReviewState(createSampleAnalysis(), SAMPLE_SOURCE);
    const graph = buildTraceabilityGraph({
      reviewItems: hydrated.reviewItems,
      deliverables: hydrated.deliverables,
      questions: hydrated.questions,
    });

    const impacts = analyzeChangeImpact(hydrated.reviewItems[3], graph);
    assert.equal(impacts.length, 1);
    assert.equal(impacts[0].impactType, "unknown");
    assert.equal(impacts[0].elementType, "unknown");
    assert.equal(impacts[0].requiresReview, true);
  });

  it("11. never fabricates impacts between disjoint requirements and deliverables", () => {
    const hydrated = hydrateReviewState(createSampleAnalysis(), SAMPLE_SOURCE);
    const graph = buildTraceabilityGraph({
      reviewItems: hydrated.reviewItems,
      deliverables: hydrated.deliverables,
      questions: hydrated.questions,
    });

    const impacts = analyzeChangeImpact(hydrated.reviewItems[0], graph);
    const unrelatedDel = impacts.find((i) => i.elementId === "deliverable-1");
    const unrelatedQ = impacts.find((i) => i.elementId === "question-1");
    assert.equal(unrelatedDel, undefined);
    assert.equal(unrelatedQ, undefined);

    // analyzeAllChangesImpact returns empty before any user correction
    assert.deepEqual(analyzeAllChangesImpact(hydrated.reviewItems, graph), []);
  });

  it("12. handles empty, null, and malformed inputs gracefully", () => {
    assert.deepEqual(findEvidenceMatches(null, "abc"), []);
    assert.deepEqual(findEvidenceMatches("abc", "   "), []);
    assert.equal(resolveEvidenceForItem(null, "").status, "unverified");
    assert.equal(getActiveEvidenceMeta(null).status, "unverified");
    assert.deepEqual(attachSourceTraceability(null, ""), []);
    assert.deepEqual(analyzeChangeImpact(null, null), []);
    assert.deepEqual(analyzeAllChangesImpact(null, null), []);

    const summary = getTraceabilitySummary([]);
    assert.deepEqual(summary, {
      total: 0,
      verified: 0,
      ambiguous: 0,
      unverified: 0,
      missing: 0,
      userClarifications: 0,
      userEdited: 0,
    });

    const emptyHydrated = hydrateReviewState(null);
    assert.deepEqual(emptyHydrated.reviewItems, []);
    assert.deepEqual(emptyHydrated.deliverables, []);
    assert.deepEqual(emptyHydrated.questions, []);
  });

  it("13. remains backward-compatible with Round 2 single-argument hydrateReviewState calls", () => {
    const hydrated = hydrateReviewState(createSampleAnalysis());
    assert.equal(hydrated.reviewItems.length, 4);
    assert.equal(hydrated.deliverables.length, 2);
    assert.equal(hydrated.questions.length, 2);
    // Without submittedRequest, quotes are honestly marked unverified rather than faked
    assert.equal(hydrated.reviewItems[0].sourceEvidence.status, "unverified");
    assert.equal(hydrated.reviewItems[3].sourceEvidence.status, "missing");
  });
});
