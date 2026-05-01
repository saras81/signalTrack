import { NextResponse } from "next/server";

import { searchFmpSymbols } from "@/lib/fmp";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query") ?? "";

  // If no API key is configured, return empty results (keeps client UX smooth).
  const results = await searchFmpSymbols(query);

  return NextResponse.json({
    results: results.map((result) => ({
      symbol: result.symbol ?? "",
      name: result.name ?? "",
      exchange: result.exchangeShortName ?? result.exchange ?? "",
      currency: result.currency ?? "",
    })),
  });
}

