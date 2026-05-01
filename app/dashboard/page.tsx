import { redirect } from "next/navigation";
import { BarChart3, LogOut, WalletCards } from "lucide-react";

import { logout } from "@/app/auth/actions";
import { deleteStock } from "@/app/dashboard/actions";
import { AddStockForm } from "@/components/add-stock-form";
import { createClient } from "@/lib/supabase/server";
import { getSignalStrength } from "@/lib/signals";
import type { EnrichedPortfolioRow, PortfolioRow, SignalStrength } from "@/types/portfolio";

type DashboardPageProps = {
  searchParams?: Promise<{
    message?: string;
  }>;
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const numberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 4,
});

function formatCurrency(value: number | null) {
  return value === null ? "Unavailable" : currencyFormatter.format(value);
}

function signalClassName(signal: SignalStrength) {
  if (signal === "Strong Buy") {
    return "bg-emerald-100 text-emerald-800 ring-emerald-200";
  }

  if (signal === "Medium Buy") {
    return "bg-yellow-100 text-yellow-800 ring-yellow-200";
  }

  return "bg-slate-100 text-slate-700 ring-slate-200";
}

async function getPortfolioRows(userId: string): Promise<EnrichedPortfolioRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("portfolios")
    .select("id,user_id,ticker,unit_cost,shares,hold_horizon,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return Promise.all(
    ((data ?? []) as PortfolioRow[]).map(async (row) => {
      const signalDetails = await getSignalStrength(row.ticker, row.hold_horizon);
      const totalValue =
        signalDetails.currentPrice === null ? null : signalDetails.currentPrice * Number(row.shares);

      return {
        ...row,
        currentPrice: signalDetails.currentPrice,
        fairValue: signalDetails.fairValue,
        signal: signalDetails.signal,
        totalValue,
      };
    }),
  );
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  const rows = await getPortfolioRows(user.id);
  const portfolioValue = rows.reduce((total, row) => total + (row.totalValue ?? 0), 0);

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-lg bg-slate-950 text-white">
              <BarChart3 className="size-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-950">SignalTrack</h1>
              <p className="text-sm text-slate-500">{user.email}</p>
            </div>
          </div>

          <form action={logout}>
            <button
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              type="submit"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </button>
          </form>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-slate-500">Portfolio</p>
            <h2 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">
              {currencyFormatter.format(portfolioValue)}
            </h2>
          </div>
          <AddStockForm />
        </div>

        {params?.message ? (
          <p className="mb-5 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {params.message}
          </p>
        ) : null}

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          {rows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ticker</th>
                    <th className="px-4 py-3 font-semibold">Signal</th>
                    <th className="px-4 py-3 font-semibold">Shares</th>
                    <th className="px-4 py-3 font-semibold">Unit Cost</th>
                    <th className="px-4 py-3 font-semibold">Current Price</th>
                    <th className="px-4 py-3 font-semibold">Fair Value</th>
                    <th className="px-4 py-3 font-semibold">Horizon</th>
                    <th className="px-4 py-3 font-semibold">Total Value</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {rows.map((row) => (
                    <tr className="transition hover:bg-slate-50" key={row.id}>
                      <td className="px-4 py-4 font-semibold text-slate-950">{row.ticker}</td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${signalClassName(
                            row.signal,
                          )}`}
                        >
                          {row.signal}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-slate-700">{numberFormatter.format(row.shares)}</td>
                      <td className="px-4 py-4 text-slate-700">{formatCurrency(row.unit_cost)}</td>
                      <td className="px-4 py-4 text-slate-700">{formatCurrency(row.currentPrice)}</td>
                      <td className="px-4 py-4 text-slate-700">{formatCurrency(row.fairValue)}</td>
                      <td className="px-4 py-4 text-slate-700">{row.hold_horizon}</td>
                      <td className="px-4 py-4 font-semibold text-slate-950">{formatCurrency(row.totalValue)}</td>
                      <td className="px-4 py-4 text-right">
                        <form action={deleteStock}>
                          <input name="id" type="hidden" value={row.id} />
                          <button
                            className="rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                            type="submit"
                          >
                            Delete
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-4 flex size-12 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                <WalletCards className="size-6" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-semibold text-slate-950">No stocks yet</h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Add your first position to see current value and buy signal strength.
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
