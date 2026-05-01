import type { Horizon, SignalStrength } from "@/types/portfolio";
import { fetchFmp } from "@/lib/fmp";
import { getStocksCache, setStocksCache } from "@/lib/stocks-cache";
import { getCurrentPriceWithFailover } from "@/lib/market-data";

type FmpDcf = {
  dcf?: number;
};

type FmpProfile = {
  isEtf?: boolean;
  // FMP sometimes returns this in different shapes; keep it loose.
  assetType?: string;
};

type FmpInsiderTrade = {
  transactionType?: string;
  securitiesTransacted?: number;
};

type FmpRsi = {
  rsi?: number;
};

type FmpSma = {
  sma?: number;
};

type SignalDetails = {
  signal: SignalStrength;
  currentPrice: number | null;
  fairValue: number | null;
  rsi: number | null;
  hasRecentInsiderBuying: boolean;
};

function signalFromInputs({
  assetType,
  currentPrice,
  fairValue,
  movingAverage200,
  rsi,
  hasRecentInsiderBuying,
}: Omit<SignalDetails, "signal"> & {
  assetType: "ETF" | "Stock" | "Unknown";
  movingAverage200: number | null;
}): SignalStrength {
  // Updated logic to reduce FMP calls + avoid DCF-based ETF signals.
  if (assetType === "ETF") {
    if (currentPrice === null || movingAverage200 === null) return "Weak Buy";
    return currentPrice < movingAverage200 ? "Strong Buy" : "Weak Buy";
  }

  // Individual stocks: Strong Buy when price < 80% of DCF.
  if (currentPrice === null || fairValue === null) return "Weak Buy";
  return currentPrice < fairValue * 0.8 ? "Strong Buy" : "Weak Buy";
}

export async function getSignalStrength(ticker: string, _horizon: Horizon): Promise<SignalDetails> {
  const normalizedTicker = ticker.trim().toUpperCase();
  const cache = await getStocksCache(normalizedTicker, { ttlMs: 6 * 60 * 60 * 1000 });

  const priceResult = await getCurrentPriceWithFailover(normalizedTicker);
  const cachedPrice = priceResult.price;
  const cachedDcf = null;
  const cachedMa200 = null;

  const [profile, dcf, insiderTrades, rsiValues, sma200Values] = await Promise.all([
    // Profile is used to decide ETF vs stock.
    fetchFmp<FmpProfile[]>(`/profile?symbol=${encodeURIComponent(normalizedTicker)}`, {
      revalidateSeconds: 60 * 60 * 24,
    }),

    // DCF: served from Supabase cache if < 24h old.
    cachedDcf !== null
      ? null
      : fetchFmp<FmpDcf[]>(`/discounted-cash-flow?symbol=${encodeURIComponent(normalizedTicker)}`, {
          revalidateSeconds: 60 * 60 * 24,
        }),

    // Keep existing additional inputs (not cached for now).
    fetchFmp<FmpInsiderTrade[]>(
      `/insider-trading/search?symbol=${encodeURIComponent(normalizedTicker)}&limit=20`,
    ),
    fetchFmp<FmpRsi[]>(
      `/technical-indicators/rsi?symbol=${encodeURIComponent(normalizedTicker)}&periodLength=14&timeframe=1day`,
    ),

    // MA200 for ETFs (only fetched if missing from cache; we may still need it after we know asset type).
    cachedMa200 !== null
      ? null
      : fetchFmp<FmpSma[]>(
          `/technical-indicators/sma?symbol=${encodeURIComponent(normalizedTicker)}&periodLength=200&timeframe=1day`,
          { revalidateSeconds: 60 * 60 * 24 },
        ),
  ]);

  const resolvedAssetType: "ETF" | "Stock" | "Unknown" = (() => {
    const p = profile?.[0];
    if (p?.isEtf === true) return "ETF";
    if (typeof p?.assetType === "string" && p.assetType.toUpperCase() === "ETF") return "ETF";
    if (p) return "Stock";
    return "Unknown";
  })();

  const currentPrice = cachedPrice ?? null;
  const fairValue = cachedDcf ?? dcf?.[0]?.dcf ?? null;
  const rsi = rsiValues?.[0]?.rsi ?? null;
  const movingAverage200 = cachedMa200 ?? sma200Values?.[0]?.sma ?? null;
  const hasRecentInsiderBuying =
    insiderTrades?.some((trade) => {
      const transactionType = trade.transactionType?.toLowerCase() ?? "";
      return transactionType.includes("buy") || (trade.securitiesTransacted ?? 0) > 0;
    }) ?? false;

  // Persist refreshed values to Supabase cache (single row per ticker).
  if (!cache.isFresh) {
    await setStocksCache({ ticker: normalizedTicker, price: currentPrice, sentiment: priceResult.sentiment });
  }

  const signal = signalFromInputs({
    assetType: resolvedAssetType,
    currentPrice,
    fairValue,
    movingAverage200,
    rsi,
    hasRecentInsiderBuying,
  });

  return {
    signal,
    currentPrice,
    fairValue,
    rsi,
    hasRecentInsiderBuying,
  };
}
