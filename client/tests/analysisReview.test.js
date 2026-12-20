import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  countUserCorrections,
  formatBriefForCopy,
  formatChecklistForCopy,
  formatQuestionsForCopy,
  getVisibleEvidence,
  groupReviewItems,
  hasChecklistChanges,
  hydrateReviewState,
  moveReviewItem,
  requiresClarificationNote,
  restoreAiReviewState,
} from "../src/utils/analysisReview.js";

function makeSampleAnalysis() {
  return {
    projectTitle: "Sample Studio Booking App",
    summary: "Web app for booking studio rooms with vague styling request.",
    confirmedRequirements: [
      {
        requirement: "Online booking form",
        evidence: "online booking form for studio rooms",
        priority: "High",
      },
    ],
    unclearRequirements: [
      {
        requirement: "Modern aesthetic",
        evidence: "needs to look modern",
        whyUnclear: "No style references or brand guide supplied.",
      },
    ],
    missingDecisions: [
      {
        decision: "Target launch date",
        importance: "High",
        reason: "Needed to plan schedule and sprint capacity.",
      },
    ],
    deliverables: [
      { item: "Studio booking form UI", completed: false },
      { item: "Room availability view", completed: false },
    ],
    clientQuestions: [
      {
        question: "What is the target launch date?",
        priority: "High",
        reason: "Determines delivery schedule.",
      },
      {
        question: "Do you have reference websites for the visual style?",
        priority: "Medium",
        reason: "Clarifies the meaning of modern.",
      },
    ],
    draftBrief: "Scope: Online booking form.\nLaunch Date: To be confirmed.",
  };
}

describe("Phase 7H-C: analysisReview helper unit tests", () => {
  it("hydrates stable client-side IDs without mutating raw AI result", () => {
    const raw = makeSampleAnalysis();
    const snapshot = JSON.stringify(raw);
    const hydrated = hydrateReviewState(raw);

    assert.equal(hydrated.reviewItems.length, 3);
    assert.deepEqual(
      hydrated.reviewItems.map((i) => i.id),
      ["confirmed-0", "unclear-0", "missing-0"]
    );
    assert.deepEqual(
      hydrated.deliverables.map((d) => d.id),
      ["deliverable-0", "deliverable-1"]
    );
    assert.deepEqual(hydrated.checkedDeliverables, {
      "deliverable-0": false,
      "deliverable-1": false,
    });
    assert.equal(JSON.stringify(raw), snapshot);
  });

  it("supports Confirmed -> Unclear and Unclear -> Confirmed without requiring a note", () => {
    const { reviewItems } = hydrateReviewState(makeSampleAnalysis());

    const r1 = moveReviewItem(reviewItems, "confirmed-0", "unclear");
    assert.equal(r1.ok, true);
    assert.equal(r1.items.length, 3);
    assert.equal(r1.movedItem.id, "confirmed-0");
    assert.equal(r1.movedItem.status, "unclear");
    assert.equal(r1.movedItem.originalStatus, "confirmed");
    assert.equal(r1.movedItem.isUserCorrected, true);
    assert.equal(
      getVisibleEvidence(r1.movedItem),
      "online booking form for studio rooms"
    );

    const r2 = moveReviewItem(r1.items, "unclear-0", "confirmed");
    assert.equal(r2.ok, true);
    assert.equal(r2.items.length, 3);
    assert.equal(r2.movedItem.status, "confirmed");
    assert.equal(r2.movedItem.originalStatus, "unclear");
    assert.equal(r2.movedItem.isUserCorrected, true);
    assert.equal(getVisibleEvidence(r2.movedItem), "needs to look modern");
    assert.equal(countUserCorrections(r2.items), 2);
  });

  it("supports Confirmed -> Missing and Unclear -> Missing and hides source quotes in Missing", () => {
    const { reviewItems } = hydrateReviewState(makeSampleAnalysis());

    const r1 = moveReviewItem(reviewItems, "confirmed-0", "missing");
    assert.equal(r1.ok, true);
    assert.equal(r1.movedItem.status, "missing");
    assert.equal(r1.movedItem.isUserCorrected, true);
    // Active Missing view must NEVER display a source quotation
    assert.equal(getVisibleEvidence(r1.movedItem), null);
    // Original AI quote stays preserved internally strictly for audit/restoration
    assert.equal(
      r1.movedItem.evidence,
      "online booking form for studio rooms"
    );

    const r2 = moveReviewItem(r1.items, "unclear-0", "missing");
    assert.equal(r2.ok, true);
    assert.equal(r2.movedItem.status, "missing");
    assert.equal(getVisibleEvidence(r2.movedItem), null);
    assert.equal(r2.movedItem.evidence, "needs to look modern");

    const grouped = groupReviewItems(r2.items);
    assert.equal(grouped.confirmed.length, 0);
    assert.equal(grouped.unclear.length, 0);
    assert.equal(grouped.missing.length, 3);
  });

  it("enforces non-empty user clarification note for genuinely Missing -> Confirmed/Unclear", () => {
    const { reviewItems } = hydrateReviewState(makeSampleAnalysis());
    const missingItem = reviewItems.find((i) => i.id === "missing-0");

    assert.equal(requiresClarificationNote(missingItem, "confirmed"), true);
    assert.equal(requiresClarificationNote(missingItem, "unclear"), true);

    // Empty and whitespace-only notes rejected
    assert.equal(
      moveReviewItem(reviewItems, "missing-0", "confirmed", "").ok,
      false
    );
    assert.equal(
      moveReviewItem(reviewItems, "missing-0", "unclear", "   \n\t ").ok,
      false
    );

    // Valid clarification note succeeds and stays separate from original evidence
    const rConfirm = moveReviewItem(
      reviewItems,
      "missing-0",
      "confirmed",
      "Client confirmed March 15 launch on follow-up call."
    );
    assert.equal(rConfirm.ok, true);
    assert.equal(rConfirm.movedItem.status, "confirmed");
    assert.equal(rConfirm.movedItem.originalStatus, "missing");
    assert.equal(rConfirm.movedItem.isUserCorrected, true);
    assert.equal(
      rConfirm.movedItem.userNote,
      "Client confirmed March 15 launch on follow-up call."
    );
    // Must NEVER fabricate original client-request quotation
    assert.equal(rConfirm.movedItem.evidence, null);
    assert.equal(getVisibleEvidence(rConfirm.movedItem), null);

    // Missing -> Unclear with note
    const rUnclear = moveReviewItem(
      reviewItems,
      "missing-0",
      "unclear",
      "Client mentioned Q2 tentatively."
    );
    assert.equal(rUnclear.ok, true);
    assert.equal(rUnclear.movedItem.status, "unclear");
    assert.equal(rUnclear.movedItem.evidence, null);
    assert.equal(rUnclear.movedItem.userNote, "Client mentioned Q2 tentatively.");
  });

  it("regression: allows Confirmed -> Missing -> Confirmed restore without redundant note while keeping other Missing moves strict", () => {
    const { reviewItems } = hydrateReviewState(makeSampleAnalysis());

    const toMissing = moveReviewItem(reviewItems, "confirmed-0", "missing");
    assert.equal(toMissing.ok, true);
    assert.equal(getVisibleEvidence(toMissing.movedItem), null);

    // Moving a quoted item back to its exact original status skips note requirement
    assert.equal(
      requiresClarificationNote(toMissing.movedItem, "confirmed"),
      false
    );
    const backToConfirmed = moveReviewItem(
      toMissing.items,
      "confirmed-0",
      "confirmed"
    );
    assert.equal(backToConfirmed.ok, true);
    assert.equal(backToConfirmed.movedItem.status, "confirmed");
    assert.equal(backToConfirmed.movedItem.isUserCorrected, false);
    assert.equal(backToConfirmed.movedItem.userNote, null);
    assert.equal(
      getVisibleEvidence(backToConfirmed.movedItem),
      "online booking form for studio rooms"
    );

    // Moving that same Missing-status item to a DIFFERENT non-original bucket still requires a note
    assert.equal(
      requiresClarificationNote(toMissing.movedItem, "unclear"),
      true
    );
    assert.equal(
      moveReviewItem(toMissing.items, "confirmed-0", "unclear", "   ").ok,
      false
    );
  });

  it("rejects invalid item IDs and invalid target statuses without altering items or creating duplicates", () => {
    const { reviewItems } = hydrateReviewState(makeSampleAnalysis());

    const badId = moveReviewItem(reviewItems, "non-existent-id", "unclear");
    assert.equal(badId.ok, false);
    assert.deepEqual(badId.items, reviewItems);

    const badStatus = moveReviewItem(reviewItems, "confirmed-0", "archived");
    assert.equal(badStatus.ok, false);
    assert.deepEqual(badStatus.items, reviewItems);

    // Same-status move is a safe no-op with zero duplicates
    const sameStatus = moveReviewItem(reviewItems, "confirmed-0", "confirmed");
    assert.equal(sameStatus.ok, true);
    assert.equal(sameStatus.items.length, 3);
    assert.equal(
      new Set(sameStatus.items.map((i) => i.id)).size,
      sameStatus.items.length
    );
  });

  it("restores original AI classifications, evidence, and checklist state without duplicates", () => {
    const raw = makeSampleAnalysis();
    const initial = hydrateReviewState(raw);

    let items = moveReviewItem(initial.reviewItems, "confirmed-0", "missing").items;
    items = moveReviewItem(
      items,
      "missing-0",
      "confirmed",
      "Confirmed on call."
    ).items;
    const editedChecks = { ...initial.checkedDeliverables, "deliverable-0": true };

    assert.equal(countUserCorrections(items), 2);
    assert.equal(hasChecklistChanges(initial.deliverables, editedChecks), true);

    const restored = restoreAiReviewState(raw);
    assert.equal(countUserCorrections(restored.reviewItems), 0);
    assert.equal(
      hasChecklistChanges(restored.deliverables, restored.checkedDeliverables),
      false
    );
    assert.equal(restored.reviewItems.length, 3);
    assert.equal(
      getVisibleEvidence(
        restored.reviewItems.find((i) => i.id === "confirmed-0")
      ),
      "online booking form for studio rooms"
    );
    assert.equal(
      restored.reviewItems.find((i) => i.id === "missing-0").userNote,
      null
    );
  });

  it("formats Copy Brief, Copy Checklist, and Copy Questions accurately and guards empty inputs", () => {
    // Brief
    assert.equal(formatBriefForCopy(""), "");
    assert.equal(formatBriefForCopy("   \n\t  "), "");
    assert.equal(
      formatBriefForCopy("Edited project brief\nTimeline: May 1"),
      "Edited project brief\nTimeline: May 1"
    );

    // Checklist
    const { deliverables } = hydrateReviewState(makeSampleAnalysis());
    assert.equal(formatChecklistForCopy([], {}), "");
    const checklistText = formatChecklistForCopy(deliverables, {
      "deliverable-0": true,
      "deliverable-1": false,
    });
    assert.equal(
      checklistText,
      "- [x] Studio booking form UI\n- [ ] Room availability view"
    );

    // Questions
    assert.equal(formatQuestionsForCopy([]), "");
    const questionsText = formatQuestionsForCopy(
      makeSampleAnalysis().clientQuestions
    );
    assert.ok(questionsText.includes("1. [High] What is the target launch date?"));
    assert.ok(
      questionsText.includes("   Why it matters: Determines delivery schedule.")
    );
    assert.ok(
      questionsText.includes(
        "2. [Medium] Do you have reference websites for the visual style?"
      )
    );
  });
});
