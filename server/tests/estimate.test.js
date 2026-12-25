import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import {
  estimateJsonSchema,
  estimateRequestSchema,
  validateEstimationOutput,
} from "../src/validators/estimateSchema.js";
import { generateProjectEstimate } from "../src/services/projectEstimationService.js";
import { createRateLimiter } from "../src/middleware/rateLimiter.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import estimateRoutes from "../src/routes/estimateRoutes.js";
import healthRoutes from "../src/routes/healthRoutes.js";

function sampleInput(overrides = {}) {
  return {
    projectTitle: "Clinic Booking Portal",
    summary: "Online appointment booking portal with reminders.",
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
        whyUnclear: "No design system or KPI criteria defined.",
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
        reason: "Authentication vendor is not selected.",
        userNote: "Reviewer noted client may pick Okta.",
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
    ...overrides,
  };
}

function sampleEstimate(overrides = {}) {
  return {
    complexity: {
      level: "Medium",
      explanation: "Core booking and email workflow is clear, but SSO and dashboard scope remain open.",
      factors: ["Email workflow integration", "Unresolved SSO provider"],
      confidence: "Medium",
    },
    timeline: {
      minDuration: 4,
      maxDuration: 6,
      unit: "weeks",
      phases: [
        {
          name: "Discovery & Auth Confirmation",
          minDuration: 1,
          maxDuration: 1.5,
          description: "Resolve SSO and dashboard targets.",
        },
        {
          name: "Build & QA",
          minDuration: 3,
          maxDuration: 4.5,
          description: "Implement booking and confirmation workflow.",
        },
      ],
      assumptions: ["Client responds to open questions within 3 business days."],
      increaseFactors: ["Adding enterprise SSO federation"],
      decreaseFactors: ["Launching without custom dashboard theming"],
    },
    effort: {
      minHours: 90,
      maxHours: 140,
      roles: [
        {
          role: "Full-Stack Developer",
          minHours: 70,
          maxHours: 105,
          focus: "Booking flow and email service",
        },
        {
          role: "QA Engineer",
          minHours: 20,
          maxHours: 35,
          focus: "End-to-end testing",
        },
      ],
      basis: "Estimated from confirmed email flow plus bounded discovery buffer.",
    },
    tasks: [
      {
        id: "TASK-1",
        title: "Confirm SSO and dashboard criteria",
        description: "Align on authentication provider and dashboard KPIs.",
        minHours: 10,
        maxHours: 16,
        linkedRequirementIds: ["REQ-U1", "DEC-M1"],
        linkedDeliverableIds: [],
        dependsOn: [],
        priority: "High",
        confidence: "Low",
      },
      {
        id: "TASK-2",
        title: "Implement booking email confirmations",
        description: "Send transactional confirmation emails on booking.",
        minHours: 24,
        maxHours: 40,
        linkedRequirementIds: ["REQ-C1"],
        linkedDeliverableIds: ["DEL-1"],
        dependsOn: ["TASK-1"],
        priority: "High",
        confidence: "Medium",
      },
    ],
    assumptionsAndRisks: {
      confirmedFacts: ["Booking portal must send email confirmations (REQ-C1)."],
      estimationAssumptions: ["Single transactional email provider is sufficient."],
      unresolvedDecisions: ["SSO provider selection (DEC-M1) remains open."],
      risks: [
        {
          risk: "SSO vendor choice could expand security scope.",
          impact: "High",
          mitigation: "Lock vendor choice before sprint 2.",
        },
      ],
    },
    warnings: [
      {
        severity: "High",
        message: "Missing SSO provider decision reduces authentication estimate reliability.",
        relatedIds: ["DEC-M1", "TASK-1"],
      },
    ],
    disclaimer:
      "This is a planning estimate range, not a contractual quote or guaranteed deadline.",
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
        if (next instanceof Error) {
          throw next;
        }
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

describe("Phase 9D: AI Project Estimation Engine", () => {
  it("generates a Gemini-compatible JSON Schema without $schema keyword", () => {
    assert.equal(estimateJsonSchema.$schema, undefined);
    assert.equal(estimateJsonSchema.type, "object");
    assert.ok(estimateJsonSchema.properties.tasks);
    assert.ok(estimateJsonSchema.properties.warnings);
  });

  it("returns a valid estimation response, sets store:false, disables SDK retries, and separates user clarifications from quotes", async () => {
    const input = sampleInput();
    const expected = sampleEstimate();
    const client = createMockClient([
      { output_text: JSON.stringify(expected) },
    ]);

    const result = await generateProjectEstimate(input, { client });
    assert.deepEqual(result, expected);
    assert.equal(client.calls.length, 1);

    const { params, options } = client.calls[0];
    assert.equal(params.store, false);
    assert.deepEqual(options.retries, { strategy: "none" });
    assert.match(params.input, /"originalRequestQuote": null/);
    assert.match(
      params.input,
      /"userClarificationNote": "Reviewer noted client may pick Okta\."/
    );
  });

  it("validates request bodies and rejects empty, duplicate traceId, zero-item, and oversized payloads", () => {
    assert.equal(estimateRequestSchema.safeParse(sampleInput()).success, true);

    assert.equal(
      estimateRequestSchema.safeParse(sampleInput({ originalRequest: "   " }))
        .success,
      false
    );

    const duplicate = sampleInput({
      deliverables: [{ traceId: "REQ-C1", item: "Dup ID", completed: false }],
    });
    assert.equal(estimateRequestSchema.safeParse(duplicate).success, false);

    const emptyItems = sampleInput({
      confirmedRequirements: [],
      unclearRequirements: [],
      missingDecisions: [],
      deliverables: [],
    });
    assert.equal(estimateRequestSchema.safeParse(emptyItems).success, false);

    const huge = sampleInput({
      summary: "x".repeat(25000),
    });
    assert.equal(estimateRequestSchema.safeParse(huge).success, false);
  });

  it("rejects fabricated requirement/deliverable IDs and retries once", async () => {
    const input = sampleInput();
    const badEstimate = sampleEstimate({
      tasks: [
        {
          id: "TASK-1",
          title: "Fake task",
          description: "Links nonexistent requirement.",
          minHours: 4,
          maxHours: 8,
          linkedRequirementIds: ["REQ-999"],
          linkedDeliverableIds: ["DEL-999"],
          dependsOn: [],
          priority: "Low",
          confidence: "Low",
        },
      ],
    });
    const goodEstimate = sampleEstimate();
    const client = createMockClient([
      { output_text: JSON.stringify(badEstimate) },
      { output_text: JSON.stringify(goodEstimate) },
    ]);

    const result = await generateProjectEstimate(input, { client });
    assert.equal(client.calls.length, 2);
    assert.match(client.calls[1].params.input, /REQ-999/);
    assert.match(client.calls[1].params.input, /DEL-999/);
    assert.deepEqual(result.tasks, goodEstimate.tasks);
  });

  it("rejects unknown dependencies, self-dependencies, circular dependencies, and inverted ranges", () => {
    const input = sampleInput();

    const unknownDep = sampleEstimate({
      tasks: [
        {
          id: "TASK-1",
          title: "Bad dep",
          description: "Depends on missing task.",
          minHours: 4,
          maxHours: 8,
          linkedRequirementIds: ["REQ-C1"],
          linkedDeliverableIds: [],
          dependsOn: ["TASK-99"],
          priority: "Low",
          confidence: "Low",
        },
      ],
    });
    assert.equal(validateEstimationOutput(input, unknownDep).ok, false);

    const selfDep = sampleEstimate({
      tasks: [
        {
          id: "TASK-1",
          title: "Self dep",
          description: "Self dependency.",
          minHours: 4,
          maxHours: 8,
          linkedRequirementIds: [],
          linkedDeliverableIds: [],
          dependsOn: ["TASK-1"],
          priority: "Low",
          confidence: "Low",
        },
      ],
    });
    assert.equal(validateEstimationOutput(input, selfDep).ok, false);

    const cycle = sampleEstimate({
      tasks: [
        {
          id: "TASK-1",
          title: "A",
          description: "A depends on B",
          minHours: 4,
          maxHours: 8,
          linkedRequirementIds: [],
          linkedDeliverableIds: [],
          dependsOn: ["TASK-2"],
          priority: "Medium",
          confidence: "Low",
        },
        {
          id: "TASK-2",
          title: "B",
          description: "B depends on A",
          minHours: 4,
          maxHours: 8,
          linkedRequirementIds: [],
          linkedDeliverableIds: [],
          dependsOn: ["TASK-1"],
          priority: "Medium",
          confidence: "Low",
        },
      ],
    });
    assert.equal(validateEstimationOutput(input, cycle).ok, false);

    const invertedRange = sampleEstimate({
      effort: {
        minHours: 200,
        maxHours: 100,
        roles: [],
        basis: "Invalid inverted range.",
      },
    });
    assert.equal(validateEstimationOutput(input, invertedRange).ok, false);
  });

  it("throws 502 INVALID_AI_RESPONSE when Gemini keeps returning malformed JSON", async () => {
    const client = createMockClient([
      { output_text: "{not json" },
      { output_text: "{still broken" },
    ]);

    await assert.rejects(
      () => generateProjectEstimate(sampleInput(), { client, maxRetries: 1 }),
      (err) => err.statusCode === 502 && err.code === "INVALID_AI_RESPONSE"
    );
  });

  it("maps upstream Gemini 429, 503, and timeout errors safely without leaking secrets", async () => {
    const err429 = Object.assign(new Error("RESOURCE_EXHAUSTED quota"), {
      status: 429,
    });
    const err503 = Object.assign(new Error("service_unavailable high demand"), {
      status: 503,
    });
    const errTimeout = Object.assign(new Error("Request timed out"), {
      name: "AbortError",
    });

    await assert.rejects(
      () =>
        generateProjectEstimate(sampleInput(), {
          client: createMockClient([err429]),
        }),
      (err) => err.statusCode === 429 && err.code === "AI_QUOTA_EXCEEDED"
    );
    await assert.rejects(
      () =>
        generateProjectEstimate(sampleInput(), {
          client: createMockClient([err503]),
        }),
      (err) => err.statusCode === 503 && err.code === "AI_SERVICE_UNAVAILABLE"
    );
    await assert.rejects(
      () =>
        generateProjectEstimate(sampleInput(), {
          client: createMockClient([errTimeout]),
        }),
      (err) => err.statusCode === 504 && err.code === "AI_TIMEOUT"
    );
  });

  it("validates POST /api/estimate HTTP errors and rate limiting while keeping /api/health unthrottled", async () => {
    const app = express();
    app.use(express.json());
    const limiter = createRateLimiter({ windowMs: 60000, maxRequests: 1 });
    app.use("/api/health", healthRoutes);
    app.use("/api/estimate", limiter, estimateRoutes);
    app.use(errorHandler);

    await withServer(app, async (baseUrl) => {
      const badRes = await fetch(`${baseUrl}/api/estimate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(badRes.status, 400);

      const throttledRes = await fetch(`${baseUrl}/api/estimate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(throttledRes.status, 429);
      const throttledBody = await throttledRes.json();
      assert.equal(throttledBody.error.code, "RATE_LIMIT_EXCEEDED");

      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
    });
  });

  it("preserves warning relatedIds validation against input and task IDs", () => {
    const input = sampleInput();
    const badWarning = sampleEstimate({
      warnings: [
        {
          severity: "Medium",
          message: "Bad reference.",
          relatedIds: ["DEC-DOES-NOT-EXIST"],
        },
      ],
    });
    assert.equal(validateEstimationOutput(input, badWarning).ok, false);
  });
});
