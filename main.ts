// Stocks Race 24h — dip-buy and hold (fresh, written from the competition rules).
// Universe: NVDAX, QQQX, SPYX, TSLAX. Long-only, $50 legs, buy 15 bps dips under the
// trailing 120-bar high, up to 10 open legs per symbol, and hold everything to the
// end of the window (the harness flattens at the last close). No early sells: on this
// 1-minute data the round-trip cost (~22 bps) eats every short scalp, while the
// drift captured by holding is what clears the dev gate. Deterministic: no clock,
// no environment, no Math.random.
import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const BPS = 10000n;
const LEG_NOTIONAL = 50_000_000n; // 50 USDC in raw quote units (quote_scale 6)
const DIP_BPS = 15n;
const TRAIL_BARS = 120;
const MIN_HISTORY = 30;
const MAX_LEGS = 10;
const MAX_SLIPPAGE_BPS = 100;

const closes = new Map<string, bigint[]>();
const bought = new Map<string, number>();

function trailHigh(symbol: string): bigint | null {
  const h = closes.get(symbol);
  if (!h || h.length === 0) return null;
  let m = h[0]!;
  for (const c of h) if (c > m) m = c;
  return m;
}

function onBatch(state: BarsState, batch: Batch): OrderInput[] {
  for (const b of batch.bars) {
    const h = closes.get(b.symbol) ?? [];
    h.push(BigInt(b.c));
    if (h.length > TRAIL_BARS) h.shift();
    closes.set(b.symbol, h);
  }
  if (state.warmingUp) return [];
  const orders: OrderInput[] = [];
  let spent = 0n;
  for (const sym of state.symbols.keys()) {
    const close = state.close(sym);
    if (close === null) continue;
    const hist = closes.get(sym) ?? [];
    if (hist.length < MIN_HISTORY) continue;
    const high = trailHigh(sym);
    const nLegs = bought.get(sym) ?? 0;
    if (high !== null && close * BPS <= high * (BPS - DIP_BPS) && nLegs < MAX_LEGS) {
      const room = state.weightRoom(sym);
      if (room >= LEG_NOTIONAL && state.cash - spent >= LEG_NOTIONAL) {
        orders.push({ side: 'buy', symbol: sym, notional_quote_units: LEG_NOTIONAL, max_slippage_bps: MAX_SLIPPAGE_BPS });
        spent += LEG_NOTIONAL;
        bought.set(sym, nLegs + 1);
      }
    }
  }
  return orders;
}

await runBars({ onBatch });
