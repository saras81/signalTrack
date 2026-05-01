const FMP_BASE_URL = "https://financialmodelingprep.com/stable";

export type FmpSearchSymbolResult = {
  symbol?: string;
  name?: string;
  exchange?: string;
  exchangeShortName?: string;
  currency?: string;
  stockExchange?: string;
};

export async function fetchFmp<T>(path: string, opts?: { revalidateSeconds?: number }): Promise<T | null> {
  const apiKey = process.env.FMP_API_KEY;

  if (!apiKey) {
    console.warn("[FMP] Missing FMP_API_KEY env var.");
    return null;
  }

  const urlWithoutKey = `${FMP_BASE_URL}${path}`;
  const urlWithKey = `${urlWithoutKey}${path.includes("?") ? "&" : "?"}apikey=${apiKey}`;

  const response = await fetch(urlWithKey, {
    next: { revalidate: opts?.revalidateSeconds ?? 60 * 30 },
  });

  if (!response.ok) {
    let bodySnippet = "";
    try {
      bodySnippet = (await response.text()).slice(0, 300);
    } catch {
      bodySnippet = "";
    }

    console.warn(`[FMP] Request failed: ${response.status} ${response.statusText} (${urlWithoutKey})`, bodySnippet);
    return null;
  }

  try {
    return (await response.json()) as T;
  } catch (error) {
    console.warn(`[FMP] Failed to parse JSON (${urlWithoutKey})`, error);
    return null;
  }
}

export type FmpFetchError =
  | { kind: "missing_api_key" }
  | { kind: "rate_limited"; status: 429; messageSnippet: string }
  | { kind: "http_error"; status: number; statusText: string; messageSnippet: string }
  | { kind: "invalid_json"; messageSnippet: string };

export async function fetchFmpQuoteStable(
  symbol: string,
  opts?: { revalidateSeconds?: number },
): Promise<{ data: unknown[] | null; error: FmpFetchError | null }> {
  const apiKey = process.env.FMP_API_KEY;

  if (!apiKey) {
    return { data: null, error: { kind: "missing_api_key" } };
  }

  const path = `/quote/${encodeURIComponent(symbol)}`;
  const urlWithoutKey = `${FMP_BASE_URL}${path}`;
  const urlWithKey = `${urlWithoutKey}?apikey=${apiKey}`;

  const response = await fetch(urlWithKey, {
    next: { revalidate: opts?.revalidateSeconds ?? 60 * 15 },
  });

  let bodyText = "";
  try {
    bodyText = await response.text();
  } catch {
    bodyText = "";
  }

  const bodySnippet = bodyText.slice(0, 400);

  // Handle 429 "Limit Reach" explicitly.
  if (response.status === 429) {
    const lower = bodyText.toLowerCase();
    const isLimitReach = lower.includes("limit reach") || lower.includes("limit reached") || lower.includes("too many");
    return {
      data: null,
      error: { kind: "rate_limited", status: 429, messageSnippet: isLimitReach ? bodySnippet : bodySnippet },
    };
  }

  if (!response.ok) {
    return {
      data: null,
      error: {
        kind: "http_error",
        status: response.status,
        statusText: response.statusText,
        messageSnippet: bodySnippet,
      },
    };
  }

  try {
    const parsed = JSON.parse(bodyText) as unknown;
    return { data: Array.isArray(parsed) ? (parsed as unknown[]) : null, error: null };
  } catch {
    return { data: null, error: { kind: "invalid_json", messageSnippet: bodySnippet } };
  }
}

export async function searchFmpSymbols(query: string): Promise<FmpSearchSymbolResult[]> {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    return [];
  }

  const results = await fetchFmp<FmpSearchSymbolResult[]>(
    `/search-symbol?query=${encodeURIComponent(normalizedQuery)}`,
    { revalidateSeconds: 60 * 60 },
  );

  return results ?? [];
}

