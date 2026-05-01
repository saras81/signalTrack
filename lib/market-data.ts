import { GoogleGenerativeAI } from "@google/generative-ai";

import { fetchFmpQuoteStable } from "@/lib/fmp";
import { getStocksCache, setStocksCache } from "@/lib/stocks-cache";

export type PriceSource = "cache" | "fmp" | "gemini" | "unavailable";

export type PriceResult = {
  price: number | null;
  sentiment: string | null;
  source: PriceSource;
};

const GEMINI_DEBUG = process.env.LOG_GEMINI === "1";

function truncate(text: string, max = 1000) {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…(truncated)`;
}

function coerceNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

async function fetchPriceFromGemini(symbol: string): Promise<{ price: number | null; sentiment: string | null }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { price: null, sentiment: null };

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: "gemini-3-flash-preview" });

  const prompt = [
    `You are helping a stock portfolio app.`,
    `Return ONLY valid JSON with keys: price (number), sentiment (string).`,
    `Ticker: ${symbol}`,
    `Task: Provide the best estimate of the current trading price in USD and a brief sentiment (Bullish/Neutral/Bearish + 5-10 words).`,
    `If unsure, set price to null and sentiment to "Unknown".`,
  ].join("\n");

  try {
    if (GEMINI_DEBUG) {
      console.info("[Gemini] request", { symbol, prompt: truncate(prompt, 1200) });
    }

    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();

    if (GEMINI_DEBUG) {
      console.info("[Gemini] response", { symbol, text: truncate(text, 2000) });
    }

    const jsonStart = text.indexOf("{");
    const jsonEnd = text.lastIndexOf("}");
    const slice = jsonStart >= 0 && jsonEnd >= 0 ? text.slice(jsonStart, jsonEnd + 1) : text;
    const parsed = JSON.parse(slice) as { price?: unknown; sentiment?: unknown };
    return {
      price: coerceNumber(parsed.price),
      sentiment: typeof parsed.sentiment === "string" ? parsed.sentiment : null,
    };
  } catch (error) {
    if (GEMINI_DEBUG) {
      console.info("[Gemini] error", { symbol, error: String(error) });
    }
    return { price: null, sentiment: null };
  }
}

export async function getCurrentPriceWithFailover(symbol: string): Promise<PriceResult> {
  const normalized = symbol.trim().toUpperCase();

  // Layer 1: Supabase cache (6 hours).
  const cache = await getStocksCache(normalized, { ttlMs: 6 * 60 * 60 * 1000 });
  const cachedPrice = cache.isFresh ? coerceNumber(cache.row?.price) : null;
  const cachedSentiment = cache.row?.sentiment ?? null;

  if (cachedPrice !== null) {
    if (GEMINI_DEBUG) console.info("[Price] source=cache", { symbol: normalized, price: cachedPrice });
    return { price: cachedPrice, sentiment: cachedSentiment, source: "cache" };
  }

  // Layer 2: FMP stable quote endpoint with 429 handling.
  const fmp = await fetchFmpQuoteStable(normalized, { revalidateSeconds: 60 * 15 });
  const fmpPrice = coerceNumber((fmp.data?.[0] as any)?.price);

  if (fmpPrice !== null) {
    await setStocksCache({ ticker: normalized, price: fmpPrice, sentiment: cachedSentiment });
    if (GEMINI_DEBUG) console.info("[Price] source=fmp", { symbol: normalized, price: fmpPrice });
    return { price: fmpPrice, sentiment: cachedSentiment, source: "fmp" };
  }

  // Layer 3: Gemini failover (esp. when rate-limited).
  if (fmp.error?.kind === "rate_limited" || fmp.error) {
    const g = await fetchPriceFromGemini(normalized);
    if (g.price !== null || g.sentiment !== null) {
      await setStocksCache({ ticker: normalized, price: g.price, sentiment: g.sentiment });
      if (GEMINI_DEBUG) console.info("[Price] source=gemini", { symbol: normalized, price: g.price });
      return { price: g.price, sentiment: g.sentiment, source: "gemini" };
    }
  }

  if (GEMINI_DEBUG) {
    console.info("[Price] source=unavailable", {
      symbol: normalized,
      fmpErrorKind: fmp.error?.kind ?? null,
    });
  }
  return { price: null, sentiment: null, source: "unavailable" };
}

