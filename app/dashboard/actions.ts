"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { searchFmpSymbols } from "@/lib/fmp";
import type { Horizon } from "@/types/portfolio";

const allowedHorizons = new Set<Horizon>(["1yr", "2yr", "3yr", "5yr"]);

export async function addStock(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const ticker = String(formData.get("ticker") ?? "").trim().toUpperCase();
  const unitCost = Number(formData.get("unit_cost"));
  const shares = Number(formData.get("shares"));
  const holdHorizon = String(formData.get("hold_horizon") ?? "") as Horizon;

  if (!ticker || !Number.isFinite(unitCost) || !Number.isFinite(shares) || !allowedHorizons.has(holdHorizon)) {
    redirect("/dashboard?message=Please enter a valid stock position.");
  }

  const tickerMatches = await searchFmpSymbols(ticker);
  const hasExactSymbolMatch = tickerMatches.some((match) => (match.symbol ?? "").toUpperCase() === ticker);

  if (!hasExactSymbolMatch) {
    redirect("/dashboard?message=Unknown ticker symbol. Please choose a valid symbol (e.g. AAPL).");
  }

  const { error } = await supabase.from("portfolios").insert({
    ticker,
    unit_cost: unitCost,
    shares,
    hold_horizon: holdHorizon,
    user_id: user.id,
  });

  if (error) {
    redirect(`/dashboard?message=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/dashboard");
}

export async function deleteStock(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const id = String(formData.get("id") ?? "").trim();

  if (!id) {
    redirect("/dashboard?message=Missing position id.");
  }

  const { error } = await supabase.from("portfolios").delete().eq("id", id).eq("user_id", user.id);

  if (error) {
    redirect(`/dashboard?message=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/dashboard");
}
