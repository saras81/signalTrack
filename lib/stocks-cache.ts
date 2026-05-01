import { createClient } from "@/lib/supabase/server";

const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000;

function parseMaybeDate(value: unknown): Date | null {
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (value instanceof Date) return value;
  return null;
}

export type StocksCacheRow = {
  ticker: string;
  price: number | null;
  sentiment: string | null;
  last_updated: string | null;
};

async function selectRowByTicker(
  ticker: string,
): Promise<{ row: StocksCacheRow | null; error: unknown | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stocks_cache")
    .select("ticker,price,sentiment,last_updated")
    .eq("ticker", ticker)
    .maybeSingle();

  return { row: (data as StocksCacheRow | null) ?? null, error: (error as unknown) ?? null };
}

export type StocksCacheUpsert = {
  ticker: string;
  price: number | null;
  sentiment: string | null;
};

async function upsertRow(value: StocksCacheUpsert): Promise<void> {
  const supabase = await createClient();
  // last_updated defaults to now() in the DB; we let the DB set it.
  await supabase.from("stocks_cache").upsert(value, { onConflict: "ticker" });
}

export type StocksCacheEntry = {
  isFresh: boolean;
  timestamp: Date | null;
  row: StocksCacheRow | null;
};

export async function getStocksCache(ticker: string, opts?: { ttlMs?: number }): Promise<StocksCacheEntry> {
  const normalized = ticker.trim().toUpperCase();
  const { row } = await selectRowByTicker(normalized);

  if (!row) {
    return { isFresh: false, timestamp: null, row: null };
  }

  const timestamp = parseMaybeDate(row.last_updated);
  const ttlMs = opts?.ttlMs ?? DEFAULT_TTL_MS;
  const isFresh = timestamp ? Date.now() - timestamp.getTime() < ttlMs : false;

  return { isFresh, timestamp, row };
}

export async function setStocksCache(value: StocksCacheUpsert): Promise<void> {
  const normalized = value.ticker.trim().toUpperCase();
  await upsertRow({ ...value, ticker: normalized });
}

