// CapTicker API client for TypeScript / JavaScript (Node 18+, Deno, Bun, browsers). No dependencies.
//
//   import { CapTicker } from "./capticker";
//   const cp = new CapTicker({ apiKey: process.env.CAPTICKER_API_KEY });
//   const sol = await cp.coin("SOL");

export type Window = "1h" | "24h" | "7d";

export interface CapTickerOptions {
  apiKey?: string;
  baseUrl?: string;
  /** Retries on 429 and 5xx, with backoff. Default 2. */
  maxRetries?: number;
  fetch?: typeof fetch;
}

export interface RateLimit { limit: number; remaining: number; resetAt: Date }

export class CapTickerError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "CapTickerError";
    this.status = status;
    this.code = code;
  }
}

export interface Coin {
  symbol: string; name: string | null; rank: number | null; category: "crypto" | "stock";
  price_usd: number; change_1h: number | null; change_4h: number | null; change_24h: number; change_7d: number | null;
  market_cap_usd: number | null; fdv_usd: number | null; volume_24h_usd: number;
  circulating_supply: number | null; total_supply: number | null; max_supply: number | null;
  supply_source: string | null; supply_verified: boolean | null;
  chain: string | null; sector: string | null; listed_at: number | null; unusual_volume_ratio: number | null;
  perp: { oi: number | null; vol: number | null; funding: number | null; venues: string[] } | null;
  markets: { exchange: string; pair: string; price: number; volume_24h_usd: number; excluded_as_outlier: boolean }[];
  [key: string]: unknown;
}

export interface QuestionSpec {
  op: "reconstruct" | "compare" | "peers" | "breadth" | "event";
  subject?: string | null;
  others?: string[];
  window?: "1h" | "4h" | "24h" | "7d";
  unit?: "USD" | "BTC";
  universe?: "top100" | "similar" | "sector";
  at?: number | null;
  eventAt?: number | null;
}

export class CapTicker {
  private apiKey?: string;
  private baseUrl: string;
  private maxRetries: number;
  private fetchImpl: typeof fetch;
  /** Rate-limit headers from the most recent response. */
  rateLimit: RateLimit | null = null;

  constructor(opts: CapTickerOptions = {}) {
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? "https://capticker.com").replace(/\/$/, "");
    this.maxRetries = opts.maxRetries ?? 2;
    this.fetchImpl = opts.fetch ?? fetch;
  }

  private async request<T>(method: "GET" | "POST", path: string, params?: Record<string, unknown>, body?: unknown): Promise<T> {
    const url = new URL(this.baseUrl + path);
    for (const [k, v] of Object.entries(params ?? {})) if (v != null) url.searchParams.set(k, String(v));
    for (let attempt = 0; ; attempt++) {
      const res = await this.fetchImpl(url, {
        method,
        headers: { ...(this.apiKey ? { "X-API-Key": this.apiKey } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const lim = res.headers.get("X-RateLimit-Limit");
      if (lim) this.rateLimit = { limit: +lim, remaining: +(res.headers.get("X-RateLimit-Remaining") ?? 0), resetAt: new Date(+(res.headers.get("X-RateLimit-Reset") ?? 0) * 1000) };
      if ((res.status === 429 || res.status >= 500) && attempt < this.maxRetries) {
        const wait = res.status === 429 && this.rateLimit ? Math.max(500, this.rateLimit.resetAt.getTime() - Date.now()) : 500 * 2 ** attempt;
        await new Promise((r) => setTimeout(r, Math.min(wait, 60_000)));
        continue;
      }
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) throw new CapTickerError(res.status, json.error ?? "http_error", json.message ?? res.statusText);
      return json.data ?? json;
    }
  }

  /** Coins ranked by market cap (or volume / 24h change). */
  coins(opts: { limit?: number; sort?: "market_cap" | "volume" | "change_24h"; category?: "crypto" | "stock" | "all" } = {}) {
    return this.request<Coin[]>("GET", "/v1/coins", opts);
  }
  /** One coin with every aggregated market and its supply record. */
  coin(symbol: string) {
    return this.request<Coin>("GET", `/v1/coins/${encodeURIComponent(symbol)}`);
  }
  /** Daily (up to 1000 days) or 1-minute (last 24h, tracked coins) candles. */
  candles(symbol: string, interval: "1d" | "1m" = "1d", limit = 365) {
    return this.request<unknown[]>("GET", `/v1/coins/${encodeURIComponent(symbol)}/candles`, { interval, limit });
  }
  /** How a coin moved vs its sector, similar-sized coins, the top 100 and BTC. */
  compare(symbol: string, window: Window = "24h") {
    return this.request<any>("GET", `/v1/coins/${encodeURIComponent(symbol)}/compare`, { window });
  }
  market() { return this.request<any>("GET", "/v1/market"); }
  fearGreed() { return this.request<any>("GET", "/v1/fear-greed"); }
  etf(coin: "BTC" | "ETH" | "SOL" | "XRP") { return this.request<any>("GET", `/v1/etf/${coin}`); }
  /** Run one of CapTicker's five calculations on your own spec. */
  /** Funding on 8 venues, annualised so hourly and 8-hourly venues compare. */
  funding() { return this.request<any>("GET", "/v1/funding"); }
  liquidations() { return this.request<any>("GET", "/v1/liquidations"); }
  /** Tokenized stocks and gold vs the real asset they track. */
  tokenized() { return this.request<any>("GET", "/v1/tokenized"); }
  /** The market decision framework: regime, five answers, signals, track record. */
  marketView() { return this.request<any>("GET", "/v1/market-view"); }
  /** Why a coin moved today, and its 52-week performance. */
  why(symbol: string) { return this.request<any>("GET", `/v1/coins/${encodeURIComponent(symbol)}/why`); }
  leaderboard() { return this.request<any>("GET", "/v1/community/leaderboard"); }
  runQuestion(spec: QuestionSpec) { return this.request<any>("POST", "/v1/questions/run", undefined, spec); }
  question(id: string) { return this.request<any>("GET", `/v1/questions/${encodeURIComponent(id)}`); }
}
