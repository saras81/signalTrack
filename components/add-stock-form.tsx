"use client";

import { useEffect, useId, useState } from "react";
import { Plus, X } from "lucide-react";

import { addStock } from "@/app/dashboard/actions";

type SearchSymbolResult = {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
};

export function AddStockForm() {
  const [isOpen, setIsOpen] = useState(false);
  const [ticker, setTicker] = useState("");
  const [searchResults, setSearchResults] = useState<SearchSymbolResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const datalistId = useId();

  useEffect(() => {
    const query = ticker.trim();

    if (!isOpen || query.length < 1) {
      setSearchResults([]);
      return;
    }

    const handle = window.setTimeout(async () => {
      setIsSearching(true);

      try {
        const response = await fetch(`/api/fmp/search-symbol?query=${encodeURIComponent(query)}`);
        if (!response.ok) {
          setSearchResults([]);
          return;
        }

        const json = (await response.json()) as { results?: SearchSymbolResult[] };
        setSearchResults(Array.isArray(json.results) ? json.results.slice(0, 12) : []);
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => window.clearTimeout(handle);
  }, [ticker, isOpen]);

  return (
    <>
      <button
        className="inline-flex items-center gap-2 rounded-md bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-4 focus:ring-slate-200"
        type="button"
        onClick={() => setIsOpen(true)}
      >
        <Plus className="size-4" aria-hidden="true" />
        Add Stock
      </button>

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 py-6">
          <section className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-950">Add stock</h2>
                <p className="text-sm text-slate-500">Track cost basis, share count, and horizon.</p>
              </div>
              <button
                className="rounded-md p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-950"
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <form action={addStock} className="grid gap-4 sm:grid-cols-2" onSubmit={() => setIsOpen(false)}>
              <label className="block sm:col-span-2">
                <span className="mb-2 block text-sm font-medium text-slate-700">Ticker</span>
                <input
                  className="w-full rounded-md border border-slate-300 px-3 py-2.5 uppercase outline-none transition focus:border-slate-950 focus:ring-4 focus:ring-slate-100"
                  name="ticker"
                  placeholder="AAPL"
                  required
                  value={ticker}
                  onChange={(event) => setTicker(event.target.value.toUpperCase())}
                  list={datalistId}
                  autoComplete="off"
                />
                <datalist id={datalistId}>
                  {searchResults.map((result) => (
                    <option key={`${result.symbol}-${result.exchange}`} value={result.symbol}>
                      {result.name ? `${result.symbol} — ${result.name}` : result.symbol}
                    </option>
                  ))}
                </datalist>
                <p className="mt-2 text-xs text-slate-500">
                  {isSearching ? "Searching symbols…" : "Start typing to search FMP symbols (e.g. AAPL)."}
                </p>
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Unit Cost</span>
                <input
                  className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none transition focus:border-slate-950 focus:ring-4 focus:ring-slate-100"
                  name="unit_cost"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Shares</span>
                <input
                  className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none transition focus:border-slate-950 focus:ring-4 focus:ring-slate-100"
                  name="shares"
                  type="number"
                  min="0"
                  step="0.0001"
                  required
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-2 block text-sm font-medium text-slate-700">Hold Horizon</span>
                <select
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-950 focus:ring-4 focus:ring-slate-100"
                  name="hold_horizon"
                  defaultValue="1yr"
                  required
                >
                  <option value="1yr">1yr</option>
                  <option value="2yr">2yr</option>
                  <option value="3yr">3yr</option>
                  <option value="5yr">5yr</option>
                </select>
              </label>

              <button
                className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 sm:col-span-2"
                type="submit"
              >
                <Plus className="size-4" aria-hidden="true" />
                Save stock
              </button>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
