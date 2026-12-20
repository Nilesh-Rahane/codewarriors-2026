import { GoogleGenAI } from "@google/genai";
import { env } from "./env.js";
import { AppError } from "../utils/AppError.js";

let cachedClient = null;
let cachedKey = null;

export function isGeminiConfigured() {
  return Boolean(env.geminiApiKey);
}

export function getGeminiClient() {
  if (!env.geminiApiKey) {
    throw new AppError(
      503,
      "GEMINI_NOT_CONFIGURED",
      "Gemini API key is not configured on the server. Set GEMINI_API_KEY in server/.env."
    );
  }

  if (!cachedClient || cachedKey !== env.geminiApiKey) {
    cachedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
    cachedKey = env.geminiApiKey;
  }

  return cachedClient;
}
