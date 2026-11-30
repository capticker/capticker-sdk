# CapTicker SDK

**CapTicker** ([capticker.com](https://capticker.com)) is a free crypto market data site and API. It shows live prices aggregated from 13 exchanges, market cap from verified supply, and a plain answer to why each coin moved: the whole market, its sector, or the coin itself. It also tracks the biggest whale positions with their liquidation prices, spot ETF flows from the issuers' own fund data, funding rates, token unlocks and a fear & greed index with every input shown.

This repository holds the official, dependency-free clients for the CapTicker `/v1` API, and the setup for CapTicker's MCP server for AI assistants.

- Website: https://capticker.com
- API reference: https://capticker.com/developers
- Telegram: https://t.me/captickerhq
- X: https://x.com/capticker

## No key needed

The API is free. Without a key you get 20 requests a minute; with a free key (from [capticker.com/developers](https://capticker.com/developers)) you get 120.

```bash
curl https://capticker.com/v1/coins/BTC
```

## TypeScript / JavaScript

Node 18+, Deno, Bun or the browser. Copy [`typescript/capticker.ts`](typescript/capticker.ts) into your project.

```ts
import { CapTicker } from "./capticker";

const cp = new CapTicker({ apiKey: process.env.CAPTICKER_API_KEY }); // key optional
const btc = await cp.coin("BTC");
console.log(btc.price_usd, btc.change_24h);
```

## Python

Python 3.8+, standard library only. Copy [`python/capticker.py`](python/capticker.py) into your project.

```python
from capticker import CapTicker

cp = CapTicker()  # or CapTicker(api_key="...")
btc = cp.coin("BTC")
print(btc["price_usd"], btc["change_24h"])
```

Both clients retry on 429 and 5xx responses with backoff, expose the last rate-limit headers, and raise a typed error carrying the API's error code.

## MCP server (Claude, Cursor and other AI assistants)

CapTicker runs a public MCP server, so an AI assistant can answer questions like "why is SOL down today?" or "where do Bitcoin longs get liquidated?" from live data.

Server URL: `https://capticker.com/mcp` (streamable HTTP, no key needed)

Claude Code:

```bash
claude mcp add --transport http capticker https://capticker.com/mcp
```

Other clients that take a JSON config:

```json
{
  "mcpServers": {
    "capticker": { "url": "https://capticker.com/mcp" }
  }
}
```

## What the API covers

| Data | Example endpoint |
|---|---|
| Live price, 1h / 4h / 24h change, market cap, supply | `/v1/coins/BTC` |
| Why a coin moved: market vs sector vs the coin itself | `/v1/coins/SOL/why` |
| Biggest whale positions and liquidation prices | `/v1/positions?coin=BTC` |
| Spot Bitcoin, Ethereum, Solana and XRP ETF flows | `/v1/etf/btc` |
| Fear & greed with every input | `/v1/fear-greed` |
| Tokenized stocks and gold vs the real price | `/v1/tokenized` |
| Token unlocks measured on chain | `/v1/unlocks` |

Full list: https://capticker.com/developers

## License

MIT. See [LICENSE](LICENSE).
