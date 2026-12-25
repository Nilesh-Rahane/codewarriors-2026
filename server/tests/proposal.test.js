import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import {
  proposalJsonSchema,
  proposalRequestSchema,
  validateProposalOutput,
} from "../src/validators/proposalSchema.js";
import { generateProjectProposal } from "../src/services/proposalGenerationService.js";
import { createRateLimiter } from "../src/middleware/rateLimiter.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import proposalRoutes from "../src/routes/proposalRoutes.js";
import healthRoutes from "../src/routes/healthRoutes.js";

function sampleEstimation() {
  return {
    complexity: {
      level: "Medium",
      explanation: "Clear booking flow with open auth decision.",
      factors: ["SSO pending"],
      confidence: "Medium",
    },
    timeline: {
      minDuration: 4,
      maxDuration: 6,
      unit: "weeks",
      phases: [
        {
          name: "Build & QA",
          minDuration: 4,
          maxDuration: 6,
          description: "Implement booking and emails.",
        },
      ],
      assumptions: ["Timely feedback."],
      increaseFactors: ["SSO federation"],
      decreaseFactors: ["Single environment"],
    },
    effort: {
      minHours: 80,
      maxHours: 120,
      roles: [
        {
          role: "Full-Stack Developer",
          minHours: 60,
          maxHours: 90,
          focus: "Core booking and email notifications",
        },
      ],
      basis: "Confirmed email flow plus discovery buffer.",
    },
    tasks: [
      {
        id: "TASK-1",
        title: "Build email confirmation service",
        description: "Send booking confirmation emails.",
        minHours: 20,
        maxHours: 32,
        linkedRequirementIds: ["REQ-C1"],
        linkedDeliverableIds: ["DEL-1"],
        dependsOn: [],
        priority: "High",
        confidence: "Medium",
      },
    ],
    assumptionsAndRisks: {
      confirmedFacts: ["Email confirmations required."],
      estimationAssumptions: ["Single email provider."],
      unresolvedDecisions: ["SSO vendor pending."],
      risks: [
        {
          risk: "SSO choice could alter scope.",
          impact: "High",
          mitigation: "Confirm before sprint 2.",
        },
      ],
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

function sampleInput(overrides = {}) {
  return {
    projectTitle: "Clinic Booking Portal",
    summary: "Online booking portal with email confirmations.",
    originalRequest:
      "We need a booking portal for our clinic with email confirmations and a modern dashboard. SSO is not decided yet.",
    confirmedRequirements: [
      {
        traceId: "REQ-C1",
        requirement: "Email confirmations for bookings",
        priority: "High",
        evidence: "email confirmations",
        userNote: null,
        isUserCorrected: false,
        originalStatus: "confirmed",
      },
    ],
    unclearRequirements: [
      {
        traceId: "REQ-U1",
        requirement: "Modern dashboard styling",
        evidence: "modern dashboard",
        whyUnclear: "Subjective styling term.",
        userNote: null,
        isUserCorrected: false,
        originalStatus: "unclear",
      },
    ],
    missingDecisions: [
      {
        traceId: "DEC-M1",
        decision: "SSO identity provider",
        importance: "High",
        reason: "Authentication vendor is undecided.",
        userNote: "Reviewer noted Okta may be preferred.",
        isUserCorrected: false,
        originalStatus: "missing",
      },
    ],
    deliverables: [
      {
        traceId: "DEL-1",
        item: "Booking email confirmation workflow",
        completed: false,
      },
    ],
    clientQuestions: [
      {
        traceId: "Q-1",
        question: "Which SSO provider should be used?",
        priority: "High",
        reason: "Blocks auth setup.",
      },
    ],
    estimation: sampleEstimation(),
    ...overrides,
  };
}

function sampleProposal(overrides = {}) {
  return {
    projectOverview: {
      projectTitle: "Clinic Booking Portal",
      executiveSummary:
        "Proposal to build a clinic booking portal focused on confirmed email confirmation workflows.",
      backgroundAndObjective:
        "Enable patients to receive timely booking confirmations while finalizing pending auth and dashboard decisions.",
    },
    projectObjectives: {
      objectives: [
        {
          statement: "Deliver reliable transactional booking confirmations.",
          measurableTarget: "100% of test bookings trigger a confirmation email payload.",
        },
      ],
      expectedOutcomes: ["Reduced manual clinic confirmation calls."],
    },
    scopeOfWork: {
      inScope: [
        {
          item: "Automated booking email confirmations",
          linkedRequirementIds: ["REQ-C1"],
        },
      ],
      outOfScope: ["Custom mobile native apps"],
      confirmedRequirements: [
        {
          traceId: "REQ-C1",
          summary: "Email confirmations for bookings",
        },
      ],
      unclearRequirementsRequiringConfirmation: [
        {
          traceId: "REQ-U1",
          summary: "Modern dashboard styling",
          confirmationNeeded: "Provide approved visual guidelines and target KPIs.",
        },
        {
          traceId: "DEC-M1",
          summary: "SSO identity provider",
          confirmationNeeded: "Select the authentication provider.",
        },
      ],
    },
    deliverables: [
      {
        deliverableId: "DEL-1",
        description: "Booking email confirmation workflow",
        linkedRequirementIds: ["REQ-C1"],
        completionExpectation: "Verified end-to-end across staging test bookings.",
      },
    ],
    implementationApproach: {
      phases: [
        {
          name: "Discovery & Alignment",
          summary: "Resolve pending SSO and dashboard styling decisions.",
        },
        {
          name: "Core Build & QA",
          summary: "Implement booking email confirmation flow and test templates.",
        },
      ],
      technicalApproach:
        "Modular backend notification service wired to booking creation events.",
      dependenciesAndPrerequisites: ["Transactional email provider credentials."],
    },
    timelineAndMilestones: {
      summary: "Estimated duration range of 4–6 weeks subject to pending decisions.",
      isEstimated: true,
      milestones: [
        {
          name: "Email confirmation milestone",
          durationRange: "2–3 weeks",
          linkedTaskIds: ["TASK-1"],
        },
      ],
    },
    effortAndResources: {
      availability: "estimated",
      summary: "Derived from Phase 9D planning estimate.",
      effortRange: "80–120 person-hours",
      roles: [
        {
          role: "Full-Stack Developer",
          range: "60–90 hrs",
          focus: "Core booking and email notifications",
        },
      ],
    },
    assumptionsAndConstraints: {
      confirmedFacts: ["Email confirmations are explicitly requested (REQ-C1)."],
      estimationAssumptions: ["Single transactional email provider is used."],
      unresolvedDecisions: ["SSO provider (DEC-M1) and dashboard criteria (REQ-U1)."],
      risksAndConstraints: ["Unresolved SSO choice may impact authentication schedule."],
    },
    acceptanceCriteria: [
      {
        id: "AC-1",
        criterion: "Submitting a booking generates and queues a confirmation email containing booking details within 30 seconds.",
        verificationMethod: "Automated integration test on staging environment",
        linkedIds: ["REQ-C1", "DEL-1"],
      },
    ],
    clientResponsibilities: {
      informationNeeded: ["Confirm SSO provider selection."],
      requiredApprovals: ["Sign off on email template wording."],
      dependencies: ["Provide email sender domain DNS verification."],
    },
    changeManagement: {
      processSummary:
        "All scope changes are logged as change events and reviewed before implementation.",
      impactReviewApproach:
        "Evaluate direct and indirect impacts across linked deliverables and tasks.",
      traceabilityReference: "Uses REQ-*, DEC-*, DEL-*, and TASK-* IDs.",
    },
    commercialInformation: {
      budget: "Not provided",
      paymentTerms: "To be agreed",
      contractualTerms:
        "To be confirmed — this draft is not a binding legal agreement.",
    },
    ...overrides,
  };
}

function createMockClient(responses) {
  const calls = [];
  let index = 0;
  return {
    calls,
    interactions: {
      async create(params, options) {
        calls.push({ params, options });
        const next = responses[Math.min(index, responses.length - 1)];
        index += 1;
        if (next instanceof Error) throw next;
        return next;
      },
    },
  };
}

async function withServer(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("Phase 9E: AI Proposal & Scope Generator", () => {
  it("generates a Gemini-compatible JSON Schema without $schema keyword", () => {
    assert.equal(proposalJsonSchema.$schema, undefined);
    assert.equal(proposalJsonSchema.type, "object");
    assert.ok(proposalJsonSchema.properties.commercialInformation);
    assert.ok(proposalJsonSchema.properties.acceptanceCriteria);
  });

  it("generates a valid 12-section proposal with store:false, retries disabled, and normalized prose newlines", async () => {
    const raw = sampleProposal();
    raw.projectOverview.executiveSummary = "Line one\\nLine two";
    const client = createMockClient([{ output_text: JSON.stringify(raw) }]);

    const result = await generateProjectProposal(sampleInput(), { client });
    assert.equal(result.projectOverview.executiveSummary, "Line one\nLine two");
    assert.equal(client.calls[0].params.store, false);
    assert.deepEqual(client.calls[0].options.retries, { strategy: "none" });
    assert.match(client.calls[0].params.input, /"originalRequestQuote": null/);
    assert.match(
      client.calls[0].params.input,
      /"userClarificationNote": "Reviewer noted Okta may be preferred\."/
    );
  });

  it("rejects invalid payloads, duplicate traceIds, and missing items", () => {
    assert.equal(proposalRequestSchema.safeParse(sampleInput()).success, true);
    assert.equal(
      proposalRequestSchema.safeParse(sampleInput({ originalRequest: "  " }))
        .success,
      false
    );
    assert.equal(
      proposalRequestSchema.safeParse(
        sampleInput({
          deliverables: [{ traceId: "REQ-C1", item: "Dup", completed: false }],
        })
      ).success,
      false
    );
    assert.equal(
      proposalRequestSchema.safeParse(
        sampleInput({
          confirmedRequirements: [],
          unclearRequirements: [],
          missingDecisions: [],
          deliverables: [],
        })
      ).success,
      false
    );
  });

  it("rejects unknown requirement, deliverable, and task references and retries once", async () => {
    const bad = sampleProposal({
      deliverables: [
        {
          deliverableId: "DEL-999",
          description: "Bad deliverable",
          linkedRequirementIds: ["REQ-999"],
          completionExpectation: "Verify.",
        },
      ],
      timelineAndMilestones: {
        summary: "Bad task ref",
        isEstimated: true,
        milestones: [
          { name: "M1", durationRange: "1–2 weeks", linkedTaskIds: ["TASK-99"] },
        ],
      },
    });
    const good = sampleProposal();
    const client = createMockClient([
      { output_text: JSON.stringify(bad) },
      { output_text: JSON.stringify(good) },
    ]);

    const result = await generateProjectProposal(sampleInput(), { client });
    assert.equal(client.calls.length, 2);
    assert.match(client.calls[1].params.input, /DEL-999/);
    assert.match(client.calls[1].params.input, /REQ-999/);
    assert.match(client.calls[1].params.input, /TASK-99/);
    assert.equal(result.deliverables[0].deliverableId, "DEL-1");
  });

  it("rejects promoting unclear/missing items into confirmed scope and duplicate in/out-of-scope entries", () => {
    const input = sampleInput();

    const promoted = sampleProposal({
      scopeOfWork: {
        inScope: [
          { item: "Dashboard styling", linkedRequirementIds: ["REQ-U1"] },
        ],
        outOfScope: [],
        confirmedRequirements: [{ traceId: "DEC-M1", summary: "SSO" }],
        unclearRequirementsRequiringConfirmation: [],
      },
    });
    assert.equal(validateProposalOutput(input, promoted).ok, false);

    const contradictory = sampleProposal({
      scopeOfWork: {
        ...sampleProposal().scopeOfWork,
        outOfScope: ["Automated booking email confirmations"],
      },
    });
    assert.equal(validateProposalOutput(input, contradictory).ok, false);
  });

  it("rejects vague acceptance criteria and missing acceptance criteria when scope exists", () => {
    const input = sampleInput();

    const vague = sampleProposal({
      acceptanceCriteria: [
        {
          id: "AC-1",
          criterion: "Works properly",
          verificationMethod: "Check it",
          linkedIds: ["REQ-C1"],
        },
      ],
    });
    assert.equal(validateProposalOutput(input, vague).ok, false);

    const empty = sampleProposal({ acceptanceCriteria: [] });
    assert.equal(validateProposalOutput(input, empty).ok, false);
  });

  it("enforces estimation-unavailable integrity when estimation data is missing", () => {
    const noEstimateInput = sampleInput({ estimation: null });

    const validNoEst = sampleProposal({
      timelineAndMilestones: {
        summary: "To be confirmed once estimation is generated.",
        isEstimated: false,
        milestones: [],
      },
      effortAndResources: {
        availability: "unavailable",
        summary: "No Phase 9D estimation has been generated yet.",
        effortRange: "To be confirmed",
        roles: [],
      },
    });
    assert.equal(validateProposalOutput(noEstimateInput, validNoEst).ok, true);

    const fakeEst = sampleProposal(); // claims isEstimated: true + TASK-1
    assert.equal(validateProposalOutput(noEstimateInput, fakeEst).ok, false);
  });

  it("handles missing sections, malformed JSON, and upstream Gemini errors safely", async () => {
    const missingSection = sampleProposal();
    delete missingSection.commercialInformation;
    await assert.rejects(
      () =>
        generateProjectProposal(sampleInput(), {
          client: createMockClient([
            { output_text: JSON.stringify(missingSection) },
            { output_text: "{broken" },
          ]),
        }),
      (err) => err.statusCode === 502 && err.code === "INVALID_AI_RESPONSE"
    );

    const err503 = Object.assign(new Error("service_unavailable"), {
      status: 503,
    });
    await assert.rejects(
      () =>
        generateProjectProposal(sampleInput(), {
          client: createMockClient([err503]),
        }),
      (err) => err.statusCode === 503 && err.code === "AI_SERVICE_UNAVAILABLE"
    );
  });

  it("validates POST /api/proposal HTTP errors and rate limiting while keeping /api/health unthrottled", async () => {
    const app = express();
    app.use(express.json());
    const limiter = createRateLimiter({ windowMs: 60000, maxRequests: 1 });
    app.use("/api/health", healthRoutes);
    app.use("/api/proposal", limiter, proposalRoutes);
    app.use(errorHandler);

    await withServer(app, async (baseUrl) => {
      const badRes = await fetch(`${baseUrl}/api/proposal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(badRes.status, 400);

      const throttledRes = await fetch(`${baseUrl}/api/proposal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(throttledRes.status, 429);
      const body = await throttledRes.json();
      assert.equal(body.error.code, "RATE_LIMIT_EXCEEDED");

      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
    });
  });

  it("includes explicit valid_id_reference_map, enforces >=8192 max_output_tokens headroom, and retries misplaced Q-* IDs", async () => {
    const misplacedQ = sampleProposal({
      acceptanceCriteria: [
        {
          id: "AC-1",
          criterion:
            "Submitting a booking generates a confirmation email containing booking details within 30 seconds.",
          verificationMethod: "Integration test on staging",
          linkedIds: ["Q-1", "REQ-C1"],
        },
      ],
    });
    const good = sampleProposal();
    const client = createMockClient([
      { output_text: JSON.stringify(misplacedQ) },
      { output_text: JSON.stringify(good) },
    ]);

    const result = await generateProjectProposal(sampleInput(), { client });
    assert.equal(client.calls.length, 2);
    assert.match(client.calls[0].params.input, /<valid_id_reference_map>/);
    assert.ok(client.calls[0].params.generation_config.max_output_tokens >= 8192);
    assert.match(client.calls[1].params.input, /client question ID "Q-1"/);
    assert.equal(result.acceptanceCriteria[0].id, "AC-1");
  });

  it("returns structured diagnostic categories and field paths for REQ, DEL, TASK, SCOPE, Q_MISPLACED, ACCEPTANCE, and ESTIMATION failures", () => {
    const input = sampleInput();
    const check = validateProposalOutput(
      input,
      sampleProposal({
        scopeOfWork: {
          inScope: [{ item: "Unresolved SSO", linkedRequirementIds: ["DEC-M1"] }],
          outOfScope: ["Unresolved SSO"],
          confirmedRequirements: [{ traceId: "REQ-999", summary: "Fake" }],
          unclearRequirementsRequiringConfirmation: [],
        },
        deliverables: [
          {
            deliverableId: "DEL-999",
            description: "Bad deliverable",
            linkedRequirementIds: ["Q-1"],
            completionExpectation: "Check.",
          },
        ],
        timelineAndMilestones: {
          summary: "Bad task",
          isEstimated: true,
          milestones: [
            { name: "M1", durationRange: "1 week", linkedTaskIds: ["TASK-99"] },
          ],
        },
        acceptanceCriteria: [
          {
            id: "AC-1",
            criterion: "Works properly",
            verificationMethod: "Manual",
            linkedIds: ["REQ-C1"],
          },
        ],
      })
    );

    assert.equal(check.ok, false);
    assert.equal(check.code, "INVALID_PROPOSAL_REFERENCES");
    assert.ok(check.categories.includes("REQ"));
    assert.ok(check.categories.includes("DEL"));
    assert.ok(check.categories.includes("TASK"));
    assert.ok(check.categories.includes("SCOPE"));
    assert.ok(check.categories.includes("Q_MISPLACED"));
    assert.ok(check.categories.includes("ACCEPTANCE"));
    assert.ok(check.paths.includes("deliverables[0].deliverableId"));
    assert.ok(
      check.paths.includes("timelineAndMilestones.milestones[0].linkedTaskIds")
    );
  });

  it("classifies truncated output cleanly and logs sanitized diagnostics without leaking request text or secrets", async () => {
    const logged = [];
    const originalError = console.error;
    console.error = (...args) => logged.push(args.join(" "));

    try {
      const secretMarker = "AIzaSyFAKEKEYFORPROPOSALDIAGTEST123456";
      const truncatedClient = createMockClient([
        {
          status: "incomplete",
          output_text: '{"projectOverview":{"projectTitle":"Clinic',
        },
      ]);

      await assert.rejects(
        () =>
          generateProjectProposal(
            sampleInput({
              originalRequest: `Secret client text ${secretMarker} booking portal`,
            }),
            { client: truncatedClient, maxRetries: 1 }
          ),
        (err) => err.statusCode === 502 && err.code === "INVALID_AI_RESPONSE"
      );

      assert.ok(logged.length >= 1);
      const diagnosticLine = logged.find((line) =>
        line.includes("[Gemini Validation Diagnostic]")
      );
      assert.ok(diagnosticLine);
      assert.match(diagnosticLine, /TRUNCATED_AI_RESPONSE/);
      assert.equal(diagnosticLine.includes(secretMarker), false);
      assert.equal(diagnosticLine.includes("Secret client text"), false);
    } finally {
      console.error = originalError;
    }
  });
});
