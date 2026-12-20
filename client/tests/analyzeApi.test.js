import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  AnalysisApiError,
  MAX_REQUEST_LENGTH,
  analyzeProjectRequest,
  resolveAnalyzeEndpoint,
} from "../src/services/analyzeApi.js";

const originalFetch = globalThis.fetch;

function mockFetchOnce(handler) {
  globalThis.fetch = async (url, options) => handler(url, options);
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("Phase 5: analyzeApi client (mocked fetch)", () => {
  it("rejects empty input without calling fetch", async () => {
    let called = false;
    mockFetchOnce(() => {
      called = true;
    });
    await assert.rejects(
      () => analyzeProjectRequest(""),
      (err) =>
        err instanceof AnalysisApiError &&
        err.status === 400 &&
        err.code === "VALIDATION_ERROR"
    );
    assert.equal(called, false);
  });

  it("rejects whitespace-only input without calling fetch", async () => {
    let called = false;
    mockFetchOnce(() => {
      called = true;
    });
    await assert.rejects(
      () => analyzeProjectRequest("   \n\t  "),
      (err) =>
        err instanceof AnalysisApiError &&
        err.status === 400 &&
        err.code === "VALIDATION_ERROR"
    );
    assert.equal(called, false);
  });

  it("rejects requests exceeding 5,000 characters without calling fetch", async () => {
    let called = false;
    mockFetchOnce(() => {
      called = true;
    });
    await assert.rejects(
      () => analyzeProjectRequest("a".repeat(MAX_REQUEST_LENGTH + 1)),
      (err) =>
        err instanceof AnalysisApiError &&
        err.status === 400 &&
        err.code === "VALIDATION_ERROR"
    );
    assert.equal(called, false);
  });

  it("sends POST /api/analyze with JSON Content-Type and exact body shape", async () => {
    const sample = {
      projectTitle: "Vague Website Request",
      summary: "Client wants a modern website ASAP.",
      confirmedRequirements: [],
      unclearRequirements: [
        {
          requirement: "Modern design",
          evidence: "modern website",
          whyUnclear: "No style references provided.",
        },
      ],
      missingDecisions: [
        {
          decision: "Launch date",
          importance: "High",
          reason: "ASAP is not schedulable.",
        },
      ],
      deliverables: [],
      clientQuestions: [
        {
          question: "What is the target launch date?",
          priority: "High",
          reason: "Determines schedule.",
        },
      ],
      draftBrief: "Timeline: To be confirmed.",
    };

    let capturedUrl;
    let capturedOptions;
    mockFetchOnce((url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return new Response(JSON.stringify(sample), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const input = "We need a modern website ASAP.";
    const result = await analyzeProjectRequest(input);

    assert.equal(capturedUrl, "/api/analyze");
    assert.equal(capturedOptions.method, "POST");
    assert.equal(capturedOptions.headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(capturedOptions.body), { request: input });
    assert.deepEqual(result, sample);
  });

  it("accepts a successful response with all empty arrays", async () => {
    const emptyArraysResponse = {
      projectTitle: "Untitled Project",
      summary: "Insufficient detail provided.",
      confirmedRequirements: [],
      unclearRequirements: [],
      missingDecisions: [],
      deliverables: [],
      clientQuestions: [],
      draftBrief: "Scope: To be confirmed.",
    };

    mockFetchOnce(
      () =>
        new Response(JSON.stringify(emptyArraysResponse), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
    );

    const result = await analyzeProjectRequest("Hello, we need help.");
    assert.deepEqual(result, emptyArraysResponse);
  });

  it("accepts a detailed response with all sections populated", async () => {
    const fullResponse = {
      projectTitle: "Invoice Portal",
      summary: "Web portal for invoice PDF downloads.",
      confirmedRequirements: [
        {
          requirement: "PDF invoice downloads",
          evidence: "PDF invoice downloads",
          priority: "High",
        },
      ],
      unclearRequirements: [
        {
          requirement: "Fast UI",
          evidence: "fast UI",
          whyUnclear: "No latency target specified.",
        },
      ],
      missingDecisions: [
        {
          decision: "SSO provider",
          importance: "High",
          reason: "Blocks authentication design.",
        },
      ],
      deliverables: [{ item: "Invoice dashboard", completed: false }],
      clientQuestions: [
        {
          question: "Which SSO provider will be used?",
          priority: "High",
          reason: "Determines auth integration.",
        },
      ],
      draftBrief: "Confirmed: PDF invoice downloads. SSO: To be confirmed.",
    };

    mockFetchOnce(
      () =>
        new Response(JSON.stringify(fullResponse), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
    );

    const result = await analyzeProjectRequest(
      "Build a portal with PDF invoice downloads and a fast UI."
    );
    assert.equal(result.confirmedRequirements.length, 1);
    assert.equal(result.deliverables[0].completed, false);
  });

  it("maps 400 validation errors clearly", async () => {
    mockFetchOnce(
      () =>
        new Response(
          JSON.stringify({
            error: {
              code: "VALIDATION_ERROR",
              message: "Project request cannot be empty or whitespace-only.",
            },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        )
    );

    await assert.rejects(
      () => analyzeProjectRequest("Valid text"),
      (err) =>
        err.status === 400 &&
        err.code === "VALIDATION_ERROR" &&
        err.message.includes("cannot be empty")
    );
  });

  it("maps 503 missing GEMINI_API_KEY without exposing internals", async () => {
    mockFetchOnce(
      () =>
        new Response(
          JSON.stringify({
            error: {
              code: "GEMINI_NOT_CONFIGURED",
              message: "internal detail",
              stack: "SECRET STACK",
            },
          }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        )
    );

    await assert.rejects(
      () => analyzeProjectRequest("Build a dashboard."),
      (err) =>
        err.status === 503 &&
        err.code === "GEMINI_NOT_CONFIGURED" &&
        !err.message.includes("SECRET STACK") &&
        err.message.includes("GEMINI_API_KEY")
    );
  });

  it("maps 429 quota, 504 timeout, and 502 AI errors to user-friendly messages", async () => {
    mockFetchOnce(
      () =>
        new Response(
          JSON.stringify({ error: { code: "AI_QUOTA_EXCEEDED" } }),
          { status: 429, headers: { "Content-Type": "application/json" } }
        )
    );
    await assert.rejects(
      () => analyzeProjectRequest("Build an app."),
      (err) => err.status === 429 && /quota|rate limit/i.test(err.message)
    );

    mockFetchOnce(
      () =>
        new Response(
          JSON.stringify({ error: { code: "AI_TIMEOUT" } }),
          { status: 504, headers: { "Content-Type": "application/json" } }
        )
    );
    await assert.rejects(
      () => analyzeProjectRequest("Build an app."),
      (err) => err.status === 504 && /timed out/i.test(err.message)
    );

    mockFetchOnce(
      () =>
        new Response(
          JSON.stringify({
            error: { code: "INVALID_AI_RESPONSE", stack: "sensitive trace" },
          }),
          { status: 502, headers: { "Content-Type": "application/json" } }
        )
    );
    await assert.rejects(
      () => analyzeProjectRequest("Build an app."),
      (err) =>
        err.status === 502 &&
        !err.message.includes("sensitive trace") &&
        /incomplete|unverifiable/i.test(err.message)
    );
  });

  it("rejects malformed 200 JSON responses and handles network errors", async () => {
    mockFetchOnce(
      () =>
        new Response(JSON.stringify({ unexpected: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
    );
    await assert.rejects(
      () => analyzeProjectRequest("Build an app."),
      (err) => err.status === 502 && err.code === "INVALID_AI_RESPONSE"
    );

    mockFetchOnce(() => {
      throw new TypeError("Failed to fetch");
    });
    await assert.rejects(
      () => analyzeProjectRequest("Build an app."),
      (err) =>
        err.status === 0 &&
        err.code === "NETWORK_ERROR" &&
        !/localhost|5000/i.test(err.message)
    );
  });

  it("resolveAnalyzeEndpoint handles configured base URL, trailing slashes, and missing fallback", () => {
    assert.equal(resolveAnalyzeEndpoint(undefined), "/api/analyze");
    assert.equal(resolveAnalyzeEndpoint(""), "/api/analyze");
    assert.equal(resolveAnalyzeEndpoint("   "), "/api/analyze");
    assert.equal(
      resolveAnalyzeEndpoint("https://briefready.onrender.com"),
      "https://briefready.onrender.com/api/analyze"
    );
    assert.equal(
      resolveAnalyzeEndpoint("https://briefready.onrender.com/"),
      "https://briefready.onrender.com/api/analyze"
    );
    assert.equal(
      resolveAnalyzeEndpoint("  https://briefready.onrender.com///  "),
      "https://briefready.onrender.com/api/analyze"
    );
    assert.ok(
      !resolveAnalyzeEndpoint("https://briefready.onrender.com//").includes("//api/")
    );
  });
});
