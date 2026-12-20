import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import {
  analysisJsonSchema,
  analysisResponseSchema,
  validateEvidenceQuotations,
} from "../src/validators/analysisSchema.js";
import {
  analyzeProjectRequest,
  normalizeEscapedNewlines,
} from "../src/services/requirementAnalysisService.js";
import { parseAllowedOrigins } from "../src/config/env.js";
import { AppError } from "../src/utils/AppError.js";

function createMockClient(handler) {
  let calls = 0;
  return {
    get callCount() {
      return calls;
    },
    interactions: {
      async create(params, opts) {
        calls += 1;
        return handler(params, opts, calls);
      },
    },
  };
}

describe("Phase 4: BriefReady Requirement Analysis", () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    }
  });

  // 0. Health endpoint unchanged + JSON schema sanity
  it("preserves GET /api/health unchanged", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.application, "BriefReady");
    assert.equal(body.status, "healthy");
    assert.ok(body.timestamp);
    assert.ok(body.environment);
  });

  it("generates a valid Gemini JSON Schema without $schema keyword", () => {
    assert.equal(analysisJsonSchema.type, "object");
    assert.equal(analysisJsonSchema.$schema, undefined);
    assert.ok(Array.isArray(analysisJsonSchema.required));
    for (const key of [
      "projectTitle",
      "summary",
      "confirmedRequirements",
      "unclearRequirements",
      "missingDecisions",
      "deliverables",
      "clientQuestions",
      "draftBrief",
    ]) {
      assert.ok(analysisJsonSchema.required.includes(key));
    }
  });

  // 1. Empty request
  it("rejects empty request with 400", async () => {
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "" }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error.code, "VALIDATION_ERROR");
  });

  // 2. Whitespace-only request
  it("rejects whitespace-only request with 400", async () => {
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "   \n\t   " }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error.code, "VALIDATION_ERROR");
  });

  // 10. Invalid request body cases
  it("rejects missing, non-object, non-string, oversized, and malformed request bodies", async () => {
    const rMissingField = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(rMissingField.status, 400);

    const rArray = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(["not an object"]),
    });
    assert.equal(rArray.status, 400);

    const rNumber = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: 12345 }),
    });
    assert.equal(rNumber.status, 400);

    const rTooLong = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "a".repeat(5001) }),
    });
    assert.equal(rTooLong.status, 400);
    const tooLongBody = await rTooLong.json();
    assert.equal(tooLongBody.error.code, "VALIDATION_ERROR");

    const rMalformed = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    assert.equal(rMalformed.status, 400);
    const malformedBody = await rMalformed.json();
    assert.equal(malformedBody.error.code, "INVALID_JSON");
  });

  // 8. Missing API key (live HTTP call when GEMINI_API_KEY is unset)
  it("returns 503 GEMINI_NOT_CONFIGURED when GEMINI_API_KEY is missing", async (t) => {
    if (process.env.GEMINI_API_KEY) {
      t.skip("GEMINI_API_KEY is set in environment.");
      return;
    }
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request: "Build a landing page with a contact form.",
      }),
    });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.error.code, "GEMINI_NOT_CONFIGURED");
  });

  // 3. Vague project request (mocked SDK unit test — not live AI)
  it("processes a vague project request with mocked Gemini SDK (sets store: false)", async () => {
    const raw =
      "We need a modern, attractive, user-friendly website ASAP. Something simple.";
    const mockOutput = {
      projectTitle: "Website Redesign (To be confirmed)",
      summary: "Client requested a modern, user-friendly website delivered ASAP.",
      confirmedRequirements: [],
      unclearRequirements: [
        {
          requirement: "Modern and attractive visual design",
          evidence: "modern, attractive, user-friendly website",
          whyUnclear: "Subjective design adjectives without brand guidelines or examples.",
        },
        {
          requirement: "Urgent timeline",
          evidence: "ASAP",
          whyUnclear: "No concrete launch date or milestone specified.",
        },
      ],
      missingDecisions: [
        {
          decision: "Target launch date",
          importance: "High",
          reason: "ASAP cannot be scheduled or staffed without a date.",
        },
      ],
      deliverables: [],
      clientQuestions: [
        {
          question: "What is the target launch date and core list of pages?",
          priority: "High",
          reason: "Defines delivery scope and staffing immediately.",
        },
      ],
      draftBrief: "Timeline: To be confirmed. Budget: To be confirmed.",
    };

    const mockClient = createMockClient((params, opts) => {
      assert.equal(params.store, false);
      assert.equal(params.response_format.type, "text");
      assert.equal(params.response_format.mime_type, "application/json");
      assert.ok(opts.timeout_ms > 0);
      return { output_text: JSON.stringify(mockOutput) };
    });

    const result = await analyzeProjectRequest(raw, { client: mockClient });
    assert.equal(mockClient.callCount, 1);
    assert.deepEqual(result, mockOutput);
  });

  // 4. Detailed project request + 5. Missing requirements (mocked SDK unit test)
  it("validates a detailed project request and permits empty arrays", async () => {
    const raw =
      "Build a web dashboard with login and PDF export for monthly invoices.\nInclude an admin role.";
    const mockOutput = {
      projectTitle: "Invoice Dashboard",
      summary: "Web dashboard for monthly invoice PDF exports with login and admin role.",
      confirmedRequirements: [
        {
          requirement: "User authentication via login",
          evidence: "web dashboard with login",
          priority: "High",
        },
        {
          requirement: "PDF export for monthly invoices",
          evidence: "PDF export for monthly invoices",
          priority: "High",
        },
        {
          requirement: "Admin role support",
          evidence: "Include an admin role.",
          priority: "Medium",
        },
      ],
      unclearRequirements: [],
      missingDecisions: [
        {
          decision: "Authentication method (email/password vs SSO)",
          importance: "High",
          reason: "Determines security architecture and effort.",
        },
      ],
      deliverables: [
        { item: "Invoice dashboard UI", completed: false },
        { item: "PDF export workflow", completed: false },
      ],
      clientQuestions: [
        {
          question: "Which login method should be supported?",
          priority: "High",
          reason: "Blocks authentication design.",
        },
      ],
      draftBrief: "Confirmed: login, PDF export, admin role. Timeline: To be confirmed.",
    };

    const mockClient = createMockClient(() => ({
      output_text: JSON.stringify(mockOutput),
    }));

    const result = await analyzeProjectRequest(raw, { client: mockClient });
    assert.equal(result.confirmedRequirements.length, 3);
    assert.equal(result.unclearRequirements.length, 0);
    assert.equal(result.deliverables[0].completed, false);
  });

  // 6. Exact quotation validation
  it("accepts exact quotes (including whitespace wrap) and rejects paraphrased quotes", () => {
    const source = "We need a mobile app\nwith offline mode and push alerts.";
    const validSample = {
      projectTitle: "Mobile App",
      summary: "Offline mobile app",
      confirmedRequirements: [
        {
          requirement: "Offline mode",
          evidence: "mobile app with offline mode",
          priority: "High",
        },
      ],
      unclearRequirements: [],
      missingDecisions: [],
      deliverables: [],
      clientQuestions: [],
      draftBrief: "Timeline: To be confirmed.",
    };
    assert.equal(validateEvidenceQuotations(source, validSample).valid, true);

    const invalidSample = {
      ...validSample,
      confirmedRequirements: [
        {
          requirement: "Offline mode",
          evidence: "supports offline syncing everywhere",
          priority: "High",
        },
      ],
    };
    const check = validateEvidenceQuotations(source, invalidSample);
    assert.equal(check.valid, false);
    assert.equal(check.invalidQuotes.length, 1);
    assert.equal(check.invalidQuotes[0].section, "confirmedRequirements");
  });

  // 7. Invalid AI output (schema mismatch, malformed JSON, retry exhaustion)
  it("retries once on invalid quotation or malformed JSON and rejects with 502 if still invalid", async () => {
    const raw = "Create a booking form for studio rooms.";

    // Schema check rejects non-boolean completed and invalid priority
    assert.equal(
      analysisResponseSchema.safeParse({
        projectTitle: "Booking",
        summary: "Booking form",
        confirmedRequirements: [{ requirement: "x", evidence: "y", priority: "Urgent" }],
        unclearRequirements: [],
        missingDecisions: [],
        deliverables: [{ item: "Form", completed: "false" }],
        clientQuestions: [],
        draftBrief: "To be confirmed.",
      }).success,
      false
    );

    // Malformed first attempt -> valid second attempt succeeds
    const retryMock = createMockClient((_p, _o, attempt) => {
      if (attempt === 1) {
        return { output_text: "not valid json {{" };
      }
      return {
        output_text: JSON.stringify({
          projectTitle: "Studio Booking Form",
          summary: "Booking form for studio rooms.",
          confirmedRequirements: [
            {
              requirement: "Booking form for studio rooms",
              evidence: "booking form for studio rooms",
              priority: "High",
            },
          ],
          unclearRequirements: [],
          missingDecisions: [],
          deliverables: [{ item: "Booking form", completed: false }],
          clientQuestions: [],
          draftBrief: "Timeline: To be confirmed.",
        }),
      };
    });

    const recovered = await analyzeProjectRequest(raw, {
      client: retryMock,
      maxRetries: 1,
    });
    assert.equal(retryMock.callCount, 2);
    assert.equal(recovered.projectTitle, "Studio Booking Form");

    // Exhausted retries -> throws 502 INVALID_AI_RESPONSE, never fabricated fallback
    const badQuoteMock = createMockClient(() => ({
      output_text: JSON.stringify({
        projectTitle: "Studio Booking Form",
        summary: "Booking form.",
        confirmedRequirements: [
          {
            requirement: "Calendar sync",
            evidence: "fabricated quote not in input",
            priority: "High",
          },
        ],
        unclearRequirements: [],
        missingDecisions: [],
        deliverables: [],
        clientQuestions: [],
        draftBrief: "To be confirmed.",
      }),
    }));

    await assert.rejects(
      () => analyzeProjectRequest(raw, { client: badQuoteMock, maxRetries: 1 }),
      (err) => err instanceof AppError && err.statusCode === 502 && err.code === "INVALID_AI_RESPONSE"
    );
    assert.equal(badQuoteMock.callCount, 2);
  });

  // 9. Gemini API failure mappings (quota, timeout, auth, generic)
  it("maps Gemini API failures to appropriate HTTP codes without leaking secrets", async () => {
    const raw = "Build an inventory tracker.";

    const quotaClient = createMockClient(() => {
      const e = new Error("RESOURCE_EXHAUSTED: quota exceeded");
      e.status = 429;
      throw e;
    });
    await assert.rejects(
      () => analyzeProjectRequest(raw, { client: quotaClient }),
      (err) => err.statusCode === 429 && err.code === "AI_QUOTA_EXCEEDED"
    );

    const timeoutClient = createMockClient(() => {
      const e = new Error("Request timed out");
      e.name = "RequestTimeoutError";
      throw e;
    });
    await assert.rejects(
      () => analyzeProjectRequest(raw, { client: timeoutClient }),
      (err) => err.statusCode === 504 && err.code === "AI_TIMEOUT"
    );

    const authClient = createMockClient(() => {
      const e = new Error("API_KEY_INVALID AIzaSySECRETVALUE123");
      e.status = 403;
      throw e;
    });
    await assert.rejects(
      () => analyzeProjectRequest(raw, { client: authClient }),
      (err) =>
        err.statusCode === 502 &&
        err.code === "AI_AUTH_ERROR" &&
        !err.message.includes("AIzaSySECRETVALUE123")
    );

    const genericClient = createMockClient(() => {
      throw new Error("Upstream connection reset");
    });
    await assert.rejects(
      () => analyzeProjectRequest(raw, { client: genericClient }),
      (err) => err.statusCode === 502 && err.code === "AI_SERVICE_ERROR"
    );
  });

  // Regression tests for Phase 6A findings
  it("disables SDK internal retry to prevent Request.clone() masking and maps 503 service_unavailable", async () => {
    const raw = "Build an appointment booking app.";
    const logged = [];
    const originalConsoleError = console.error;
    console.error = (...args) => logged.push(args.join(" "));

    try {
      const unavailableClient = createMockClient((params, opts) => {
        assert.equal(params.store, false);
        assert.deepEqual(opts.retries, { strategy: "none" });
        const err = new Error(
          "503 gemini-4-hydrogen is currently experiencing high demand."
        );
        err.status = 503;
        err.error = {
          error: {
            code: "service_unavailable",
            message:
              "gemini-4-hydrogen is currently experiencing high demand.",
          },
        };
        throw err;
      });

      await assert.rejects(
        () => analyzeProjectRequest(raw, { client: unavailableClient }),
        (err) =>
          err.statusCode === 503 && err.code === "AI_SERVICE_UNAVAILABLE"
      );

      assert.equal(logged.length, 1);
      assert.ok(logged[0].includes('"upstreamStatus":503'));
      assert.ok(logged[0].includes('"upstreamCode":"service_unavailable"'));
      assert.ok(logged[0].includes('"appCode":"AI_SERVICE_UNAVAILABLE"'));
      assert.ok(!logged[0].includes(raw));
    } finally {
      console.error = originalConsoleError;
    }
  });

  it("extracts deep cause error code (e.g. TLS failure) and redacts secrets in diagnostic logs", async () => {
    const raw = "Sensitive client project details here.";
    const logged = [];
    const originalConsoleError = console.error;
    console.error = (...args) => logged.push(args.join(" "));

    try {
      const tlsClient = createMockClient(() => {
        const rootCause = new Error(
          "unable to verify the first certificate Bearer secretToken123 AQ.Ab8FakeSecretTokenValue999"
        );
        rootCause.code = "UNABLE_TO_VERIFY_LEAF_SIGNATURE";
        const fetchErr = new TypeError("fetch failed", { cause: rootCause });
        const sdkErr = new Error("Unable to make request: TypeError: fetch failed", {
          cause: fetchErr,
        });
        sdkErr.name = "APIConnectionError";
        throw sdkErr;
      });

      await assert.rejects(
        () => analyzeProjectRequest(raw, { client: tlsClient }),
        (err) => err.statusCode === 502 && err.code === "AI_SERVICE_ERROR"
      );

      assert.equal(logged.length, 1);
      assert.ok(logged[0].includes('"upstreamCode":"UNABLE_TO_VERIFY_LEAF_SIGNATURE"'));
      assert.ok(!logged[0].includes("secretToken123"));
      assert.ok(!logged[0].includes("AQ.Ab8FakeSecretTokenValue999"));
      assert.ok(!logged[0].includes(raw));
    } finally {
      console.error = originalConsoleError;
    }
  });

  // Phase 7J-A: Escaped newline normalization in draftBrief only
  it("normalizeEscapedNewlines converts literal \\n and \\r\\n while preserving actual newlines and non-strings", () => {
    assert.equal(normalizeEscapedNewlines("Line 1\\nLine 2\\n- Item"), "Line 1\nLine 2\n- Item");
    assert.equal(normalizeEscapedNewlines("Line 1\\r\\nLine 2"), "Line 1\nLine 2");
    assert.equal(normalizeEscapedNewlines("Mixed\\r\\nReal\nEscaped\\nEnd"), "Mixed\nReal\nEscaped\nEnd");
    assert.equal(normalizeEscapedNewlines("Already\nformatted\nlines"), "Already\nformatted\nlines");
    assert.equal(normalizeEscapedNewlines(null), null);
    assert.equal(normalizeEscapedNewlines(undefined), undefined);
    assert.equal(normalizeEscapedNewlines(42), 42);
    const obj = { a: 1 };
    assert.equal(normalizeEscapedNewlines(obj), obj);
  });

  it("normalizes escaped newlines only in draftBrief and leaves evidence and other fields untouched", async () => {
    const raw = 'Include literal \\n marker in the docs export.';
    const mockOutput = {
      projectTitle: "Docs Export\\nTitle",
      summary: "Summary with\\nliteral marker.",
      confirmedRequirements: [
        {
          requirement: "Include literal marker in docs export",
          evidence: "literal \\n marker",
          priority: "High",
        },
      ],
      unclearRequirements: [],
      missingDecisions: [],
      deliverables: [{ item: "Export\\nfeature", completed: false }],
      clientQuestions: [
        {
          question: "Should export keep\\nmarkers?",
          priority: "Low",
          reason: "Clarifies formatting\\nrules.",
        },
      ],
      draftBrief: "# Brief\\r\\n\\n## Scope\\n- Docs export\\n## Timeline\\nTo be confirmed",
    };

    const mockClient = createMockClient(() => ({
      output_text: JSON.stringify(mockOutput),
    }));

    const result = await analyzeProjectRequest(raw, { client: mockClient });
    assert.equal(
      result.draftBrief,
      "# Brief\n\n## Scope\n- Docs export\n## Timeline\nTo be confirmed"
    );
    assert.equal(result.confirmedRequirements[0].evidence, "literal \\n marker");
    assert.equal(result.projectTitle, "Docs Export\\nTitle");
    assert.equal(result.summary, "Summary with\\nliteral marker.");
    assert.equal(result.deliverables[0].item, "Export\\nfeature");
    assert.equal(result.clientQuestions[0].question, "Should export keep\\nmarkers?");
    assert.equal(result.clientQuestions[0].reason, "Clarifies formatting\\nrules.");
  });

  // Phase 8B: CORS allowed-origin normalization and hardening
  it("parseAllowedOrigins normalizes trailing slashes, handles multiple origins, and rejects invalid/wildcard values", () => {
    assert.deepEqual(parseAllowedOrigins(undefined), ["http://localhost:5173"]);
    assert.deepEqual(parseAllowedOrigins(""), ["http://localhost:5173"]);
    assert.deepEqual(parseAllowedOrigins("  ,  "), ["http://localhost:5173"]);
    assert.deepEqual(parseAllowedOrigins("https://briefready.vercel.app"), [
      "https://briefready.vercel.app",
    ]);
    assert.deepEqual(parseAllowedOrigins("https://briefready.vercel.app/"), [
      "https://briefready.vercel.app",
    ]);
    assert.deepEqual(
      parseAllowedOrigins(
        " https://briefready.vercel.app/ , http://localhost:5173 , https://briefready.vercel.app "
      ),
      ["https://briefready.vercel.app", "http://localhost:5173"]
    );
    assert.throws(() => parseAllowedOrigins("*"), /Wildcard/);
    assert.throws(() => parseAllowedOrigins("not-a-url"), /Invalid CLIENT_URL/);
    assert.throws(
      () => parseAllowedOrigins("ftp://briefready.vercel.app"),
      /Only http and https/
    );
  });
});
