import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createRateLimiter } from "../src/middleware/rateLimiter.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import app from "../src/app.js";

function listen(expressApp) {
  return new Promise((resolve) => {
    const server = expressApp.listen(0, () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function close(server) {
  return new Promise((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve()))
  );
}

describe("Phase 9B: In-memory AI rate limiter & health bypass", () => {
  let testApp;
  let limiter;
  let server;
  let baseUrl;

  before(async () => {
    testApp = express();
    limiter = createRateLimiter({
      windowMs: 600,
      maxRequests: 2,
      keyGenerator: (req) => req.headers["x-test-client"] || "default",
      message: "Rate limit hit.",
    });

    testApp.get("/api/health", (_req, res) =>
      res.status(200).json({ status: "healthy" })
    );
    testApp.post("/api/ai", limiter, (_req, res) =>
      res.status(200).json({ ok: true })
    );
    testApp.use(errorHandler);

    ({ server, baseUrl } = await listen(testApp));
  });

  after(async () => {
    limiter.stop();
    await close(server);
  });

  it("allows requests within limit, emits RateLimit headers, and returns 429 when exceeded", async () => {
    limiter.reset();

    const r1 = await fetch(`${baseUrl}/api/ai`, {
      method: "POST",
      headers: { "x-test-client": "client-a" },
    });
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get("ratelimit-limit"), "2");
    assert.equal(r1.headers.get("ratelimit-remaining"), "1");

    const r2 = await fetch(`${baseUrl}/api/ai`, {
      method: "POST",
      headers: { "x-test-client": "client-a" },
    });
    assert.equal(r2.status, 200);
    assert.equal(r2.headers.get("ratelimit-remaining"), "0");

    const r3 = await fetch(`${baseUrl}/api/ai`, {
      method: "POST",
      headers: { "x-test-client": "client-a" },
    });
    assert.equal(r3.status, 429);
    assert.ok(Number(r3.headers.get("retry-after")) >= 1);
    const body = await r3.json();
    assert.equal(body.error.code, "RATE_LIMIT_EXCEEDED");
    assert.equal(body.error.message, "Rate limit hit.");

    // Independent client keeps its own quota
    const otherClient = await fetch(`${baseUrl}/api/ai`, {
      method: "POST",
      headers: { "x-test-client": "client-b" },
    });
    assert.equal(otherClient.status, 200);

    // Health endpoint stays unaffected even while client-a is throttled
    const health = await fetch(`${baseUrl}/api/health`, {
      headers: { "x-test-client": "client-a" },
    });
    assert.equal(health.status, 200);
  });

  it("resets quota after the configured window expires", async () => {
    limiter.reset();
    await fetch(`${baseUrl}/api/ai`, {
      method: "POST",
      headers: { "x-test-client": "client-c" },
    });
    await fetch(`${baseUrl}/api/ai`, {
      method: "POST",
      headers: { "x-test-client": "client-c" },
    });
    const blocked = await fetch(`${baseUrl}/api/ai`, {
      method: "POST",
      headers: { "x-test-client": "client-c" },
    });
    assert.equal(blocked.status, 429);

    await new Promise((r) => setTimeout(r, 650));

    const allowedAgain = await fetch(`${baseUrl}/api/ai`, {
      method: "POST",
      headers: { "x-test-client": "client-c" },
    });
    assert.equal(allowedAgain.status, 200);
  });

  it("verifies real app mounts /api/health without RateLimit headers and /api/analyze with RateLimit headers", async () => {
    const { server: appServer, baseUrl: appUrl } = await listen(app);
    try {
      const h = await fetch(`${appUrl}/api/health`);
      assert.equal(h.status, 200);
      assert.equal(h.headers.get("ratelimit-limit"), null);

      const a = await fetch(`${appUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: "" }),
      });
      assert.equal(a.status, 400);
      assert.ok(a.headers.get("ratelimit-limit"));
    } finally {
      await close(appServer);
    }
  });
});
