/**
 * ECHO AI gateway policy primitives.
 *
 * This module is intentionally side-effect free so routing and input policy
 * can be tested without provider credentials or a live Worker deployment.
 */

export const MODEL_REGISTRY = Object.freeze({
  fast: Object.freeze({
    id: "fast",
    provider: "groq",
    model: "openai/gpt-oss-20b",
    maxOutputTokens: 650,
    access: Object.freeze(["public", "private"]),
    capabilities: Object.freeze(["conversation", "public-support", "summarization"])
  }),
  deep: Object.freeze({
    id: "deep",
    provider: "groq",
    model: "openai/gpt-oss-120b",
    maxOutputTokens: 2048,
    access: Object.freeze(["private"]),
    capabilities: Object.freeze(["conversation", "reasoning", "architecture", "debugging", "security-review"])
  })
});

const COMPLEXITY_PATTERNS = [
  /\barchitect(?:ure)?\b/i,
  /\bdebug(?:ging)?\b/i,
  /\brefactor(?:ing)?\b/i,
  /\balgorithm(?:s)?\b/i,
  /\bprove|proof|derive\b/i,
  /\bmulti[- ]step\b/i,
  /\bdeep reasoning\b/i,
  /\bcomprehensive\b/i,
  /\bevaluate|critique|trade[- ]off\b/i,
  /\bsecurity audit|threat model\b/i,
  /\bsystem design|technical design\b/i,
  /\boptimi[sz]e|root cause\b/i,
  /\bresearch|backtest|strategy\b/i,
  /\bimplementation plan\b/i
];

export class PolicyError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "PolicyError";
    this.status = status;
  }
}

/**
 * Accept only public/private access tiers. Tool access is deliberately
 * unavailable until a separately authorized tool contract is implemented.
 */
export function normalizeAccess(access) {
  if (access === "public" || access === "private") return access;
  if (access === "tool" || access === "tools") {
    throw new PolicyError("Tool-enabled requests are not available yet.", 403);
  }
  throw new PolicyError("Unknown ECHO AI access tier.", 403);
}

export function validateConversation(messages, access = "private") {
  const tier = normalizeAccess(access);
  const limits = tier === "public"
    ? { count: 10, message: 3000, total: 7000 }
    : { count: 30, message: 12000, total: 30000 };

  if (!Array.isArray(messages) || messages.length < 1 || messages.length > limits.count) {
    throw new PolicyError("Invalid conversation length.");
  }

  let total = 0;
  const normalized = messages.map(message => {
    if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string") {
      throw new PolicyError("Invalid conversation message.");
    }
    const content = message.content.trim();
    if (!content || content.length > limits.message) {
      throw new PolicyError("Message is empty or too long.");
    }
    total += content.length;
    return Object.freeze({ role: message.role, content });
  });

  if (total > limits.total) {
    throw new PolicyError("Conversation is too long. Start a new chat.", 413);
  }
  if (!normalized.some(message => message.role === "user")) {
    throw new PolicyError("A user message is required.");
  }
  return normalized;
}

export function resolveModel({ messages, access = "private", mode = "auto" }) {
  const tier = normalizeAccess(access);
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new PolicyError("A conversation is required.");
  }

  if (mode !== "auto" && mode !== "fast" && mode !== "deep") {
    throw new PolicyError("Unknown model routing mode.");
  }

  if (tier === "public") {
    return MODEL_REGISTRY.fast;
  }
  if (mode === "fast") return MODEL_REGISTRY.fast;
  if (mode === "deep") return MODEL_REGISTRY.deep;

  const text = messages.map(message => typeof message?.content === "string" ? message.content : "").join("\n");
  const needsDeepRoute = text.length > 2400 || COMPLEXITY_PATTERNS.some(pattern => pattern.test(text));
  return needsDeepRoute ? MODEL_REGISTRY.deep : MODEL_REGISTRY.fast;
}

export function getFallbackModel(primary, access = "private") {
  const tier = normalizeAccess(access);
  if (tier === "public") return null;
  if (primary?.id === MODEL_REGISTRY.fast.id) return MODEL_REGISTRY.deep;
  if (primary?.id === MODEL_REGISTRY.deep.id) return MODEL_REGISTRY.fast;
  throw new PolicyError("The selected model is not registered.");
}

/**
 * Keep only provider usage counters. Never pass prompts, completions, or
 * arbitrary provider payloads into persistent usage records.
 */
export function normalizeUsage(usage) {
  if (!usage || typeof usage !== "object") return null;
  const read = (...keys) => {
    for (const key of keys) {
      const value = Number(usage[key]);
      if (Number.isSafeInteger(value) && value >= 0) return value;
    }
    return null;
  };
  const promptTokens = read("prompt_tokens", "input_tokens");
  const completionTokens = read("completion_tokens", "output_tokens");
  const totalTokens = read("total_tokens") ?? (
    promptTokens !== null && completionTokens !== null
      ? promptTokens + completionTokens
      : null
  );
  if (promptTokens === null && completionTokens === null && totalTokens === null) return null;
  return Object.freeze({ promptTokens, completionTokens, totalTokens });
}
