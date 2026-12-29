import "server-only";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

function provider() {
  const env = process.env;
  // 凭据按一整组选用，避免把另一家的密钥发给不匹配的网关。
  if (env.EXAM_AI_BASE_URL || env.EXAM_AI_API_KEY || env.EXAM_AI_MODEL)
    return { base: env.EXAM_AI_BASE_URL, key: env.EXAM_AI_API_KEY, model: env.EXAM_AI_MODEL };
  if (env.AIHUBMIX_API_KEY)
    return { base: "https://aihubmix.com/v1", key: env.AIHUBMIX_API_KEY, model: "deepseek-v4.1-flash-1214" };
  return { base: env.AI_BASE_URL, key: env.AI_API_KEY, model: env.AI_MODEL };
}
export function examCapabilities() {
  const { base, model, key } = provider();
  const url = base && URL.parse(base);
  if (!url || !model || !key || !["http:", "https:"].includes(url.protocol) || url.username || url.password)
    return { model: "", vision: "", host: "" };
  return { model, vision: process.env.EXAM_VISION_MODEL || "", host: url.host };
}

export function teachingModel(vision = false) {
  const { base, key } = provider(),
    config = examCapabilities();
  const name = vision ? config.vision : config.model;
  if (!base || !key || !name) throw Error("unconfigured");
  return createOpenAICompatible({
    name: "bxx-teaching",
    baseURL: base.replace(/\/+$/, ""),
    apiKey: key,
    fetch: (url, init) => fetch(String(url), { ...init, cache: "no-store", redirect: "error" }),
  }).chatModel(name);
}
