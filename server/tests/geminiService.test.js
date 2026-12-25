import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  generateStructuredJson,
  normalizeEscapedNewlines,
  sanitizeErrorMessage,
  toGeminiJsonSchema,
} from "../src/services/geminiService.js";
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

const sampleSchema = z.object({
  title: z.string().min(1),
  estimateWeeks: z.number().int().positive(),
  linkedIds: z.array(z.string()),
});

describe("Phase 9B: Shared geminiService unit tests", () => {
  it("toGeminiJsonSchema strips $schema and preserves required fields", () => {
    const jsonSchema = toGeminiJsonSchema(sampleSchema);
    assert.equal(jsonSchema.$schema, undefined);
    assert.equal(jsonSchema.type, "object");
    assert.deepEqual(
      jsonSchema.required.sort(),
      ["estimateWeeks", "linkedIds", "title"]
    );
  });

  it("calls Gemini with store: false, retries: none, and configurable token/timeout caps", async () => {
    const client = createMockClient((params, opts) => {
      assert.equal(params.store, false);
      assert.equal(params.model, "gemini-3.5-flash-lite");
      assert.equal(params.response_format.type, "text");
      assert.equal(params.response_format.mime_type, "application/json");
      assert.equal(params.generation_config.max_output_tokens, 6144);
      assert.equal(opts.timeout_ms, 45000);
      assert.deepEqual(opts.retries, { strategy: "none" });
      return {
        output_text: JSON.stringify({
          title: "Portal Estimate",
          estimateWeeks: 6,
          linkedIds: ["confirmed-0"],
        }),
      };
    });

    const result = await generateStructuredJson({
      systemInstruction: "Return valid JSON.",
      prompt: "Estimate the portal.",
      schema: sampleSchema,
      client,
      model: "gemini-3.5-flash-lite",
      timeoutMs: 45000,
      maxOutputTokens: 6144,
      maxRetries: 1,
    });

    assert.equal(client.callCount, 1);
    assert.deepEqual(result, {
      title: "Portal Estimate",
      estimateWeeks: 6,
      linkedIds: ["confirmed-0"],
    });
  });

  it("retries on malformed JSON and schema errors, then succeeds on valid output", async () => {
    const client = createMockClient((_params, _opts, attempt) => {
      if (attempt === 1) return { output_text: "{not-json" };
      if (attempt === 2) {
        return {
          output_text: JSON.stringify({
            title: "Bad Weeks",
            estimateWeeks: -2,
            linkedIds: [],
          }),
        };
      }
      return {
        output_text: JSON.stringify({
          title: "Recovered",
          estimateWeeks: 4,
          linkedIds: ["confirmed-0"],
        }),
      };
    });

    const result = await generateStructuredJson({
      systemInstruction: "Return valid JSON.",
      prompt: "Estimate.",
      schema: sampleSchema,
      client,
      maxRetries: 2,
    });

    assert.equal(client.callCount, 3);
    assert.equal(result.title, "Recovered");
  });

  it("enforces optional domain validateResult hook and rejects with 502 after retries", async () => {
    const allowedIds = new Set(["confirmed-0"]);
    const client = createMockClient(() => ({
      output_text: JSON.stringify({
        title: "Hallucinated ID",
        estimateWeeks: 5,
        linkedIds: ["confirmed-999"],
      }),
    }));

    await assert.rejects(
      () =>
        generateStructuredJson({
          systemInstruction: "Return valid JSON.",
          prompt: "Estimate.",
          schema: sampleSchema,
          validateResult: (data) => {
            const unknown = data.linkedIds.filter((id) => !allowedIds.has(id));
            return unknown.length === 0
              ? { ok: true }
              : {
                  ok: false,
                  code: "UNKNOWN_REQUIREMENT_ID",
                  feedback: `Unknown IDs: ${unknown.join(", ")}`,
                };
          },
          client,
          maxRetries: 1,
        }),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 502 &&
        err.code === "INVALID_AI_RESPONSE"
    );

    assert.equal(client.callCount, 2);
  });

  it("handles empty response safely and obeys maxRetries: 0", async () => {
    const client = createMockClient(() => ({ output_text: "   " }));

    await assert.rejects(
      () =>
        generateStructuredJson({
          systemInstruction: "Return valid JSON.",
          prompt: "Estimate.",
          schema: sampleSchema,
          client,
          maxRetries: 0,
        }),
      (err) => err.statusCode === 502 && err.code === "INVALID_AI_RESPONSE"
    );

    assert.equal(client.callCount, 1);
  });

  it("maps timeout and provider errors cleanly without leaking secret patterns", async () => {
    const originalConsoleError = console.error;
    const logs = [];
    console.error = (...args) => logs.push(args.join(" "));

    try {
      const timeoutClient = createMockClient(() => {
        const err = new Error("Operation timed out");
        err.name = "AbortError";
        throw err;
      });
      await assert.rejects(
        () =>
          generateStructuredJson({
            systemInstruction: "s",
            prompt: "p",
            schema: sampleSchema,
            client: timeoutClient,
          }),
        (err) => err.statusCode === 504 && err.code === "AI_TIMEOUT"
      );

      const authClient = createMockClient(() => {
        const err = new Error("Invalid key ?key=mySecretParamValue Bearer abcDEF123456");
        err.status = 401;
        throw err;
      });
      await assert.rejects(
        () =>
          generateStructuredJson({
            systemInstruction: "s",
            prompt: "p",
            schema: sampleSchema,
            client: authClient,
          }),
        (err) => err.statusCode === 502 && err.code === "AI_AUTH_ERROR"
      );

      const joinedLogs = logs.join("\n");
      assert.ok(!joinedLogs.includes("mySecretParamValue"));
      assert.ok(!joinedLogs.includes("abcDEF123456"));
    } finally {
      console.error = originalConsoleError;
    }

    assert.equal(
      sanitizeErrorMessage("fail ?key=topsecret", "topsecret"),
      "fail ?key=[REDACTED]"
    );
    assert.equal(normalizeEscapedNewlines("a\\nb"), "a\nb");
    assert.equal(normalizeEscapedNewlines(123), 123);
  });
});
