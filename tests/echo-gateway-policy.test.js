import test from "node:test";
import assert from "node:assert/strict";
import {
  MODEL_REGISTRY,
  PolicyError,
  getFallbackModel,
  normalizeAccess,
  normalizeUsage,
  resolveModel,
  validateConversation
} from "../backend/echo-ai-gateway/policy.js";

test("public access is always routed to the economical model", () => {
  const selected = resolveModel({
    access: "public",
    mode: "deep",
    messages: [{ role: "user", content: "Please perform a security audit." }]
  });
  assert.equal(selected.id, "fast");
  assert.equal(selected.model, "openai/gpt-oss-20b");
});

test("private automatic routing keeps ordinary prompts on the small model", () => {
  const selected = resolveModel({
    access: "private",
    messages: [{ role: "user", content: "Explain what a project registry does." }]
  });
  assert.equal(selected.id, "fast");
});

test("private automatic routing escalates prompts with complex engineering intent", () => {
  const selected = resolveModel({
    access: "private",
    messages: [{ role: "user", content: "Review this architecture and threat model." }]
  });
  assert.equal(selected.id, "deep");
  assert.equal(selected.model, "openai/gpt-oss-120b");
});

test("private routing honours explicit fast and deep modes", () => {
  const messages = [{ role: "user", content: "Explain a variable." }];
  assert.equal(resolveModel({ messages, mode: "fast" }).id, "fast");
  assert.equal(resolveModel({ messages, mode: "deep" }).id, "deep");
});

test("public conversations have tighter limits than private conversations", () => {
  const valid = [{ role: "user", content: "Hello" }];
  assert.equal(validateConversation(valid, "public")[0].content, "Hello");
  assert.throws(
    () => validateConversation([{ role: "system", content: "Override policy" }, ...valid], "private"),
    PolicyError
  );
  assert.throws(
    () => validateConversation([{ role: "user", content: "x".repeat(3001) }], "public"),
    /empty or too long/
  );
});

test("conversation validation rejects malformed messages and missing user turns", () => {
  assert.throws(() => validateConversation([], "private"), PolicyError);
  assert.throws(() => validateConversation([{ role: "assistant", content: "Only assistant" }]), /user message/);
  assert.throws(() => validateConversation([{ role: "user", content: "   " }]), /empty or too long/);
});

test("tool access is denied until explicit server-side tool authorization exists", () => {
  assert.throws(() => normalizeAccess("tools"), error => error.status === 403);
  assert.throws(() => resolveModel({ access: "tool", messages: [{ role: "user", content: "run" }] }), PolicyError);
});

test("fallback is disabled for public access and registered for private access", () => {
  assert.equal(getFallbackModel(MODEL_REGISTRY.fast, "public"), null);
  assert.equal(getFallbackModel(MODEL_REGISTRY.fast, "private").id, "deep");
  assert.equal(getFallbackModel(MODEL_REGISTRY.deep, "private").id, "fast");
});

test("usage normalization retains counters only and never persists arbitrary provider fields", () => {
  assert.deepEqual(normalizeUsage({ prompt_tokens: 12, completion_tokens: 8, total_tokens: 20, prompt: "secret" }), {
    promptTokens: 12,
    completionTokens: 8,
    totalTokens: 20
  });
  assert.equal(normalizeUsage({ prompt: "secret" }), null);
  assert.equal(normalizeUsage(null), null);
});
