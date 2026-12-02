// Stocks Race 24h — dip-grid scalper (fresh, written from the competition rules).
// Universe: NVDAX, QQQX, SPYX, TSLAX. Long-only, $100 legs, buy 8 bps dips under the
// trailing 120-bar high, sell each leg at +22 bps over its fill price. Deterministic:
// no clock, no environment, no Math.random.
import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const BPS = 10000n;
const LEG_NOTIONAL = 100_000_000n; // 100 USDC in raw quote units (quote_scale 6)
const DIP_BPS = 8n;
const SELL_BPS = 22n;
const TRAIL_BARS = 120;
const MIN_HISTORY = 30;
const MAX_LEGS = 5;
const MAX_SLIPPAGE_BPS = 100;

interface Leg { qty: bigint; price: bigint; }

const closes = new Map<string, bigint[]>();
const legs = new Map<string, Leg[]>();

function trailHigh(symbol: string): bigint | null {
  const h = closes.get(symbol);
  if (!h || h.length === 0) return null;
  let m = h[0]!;
  for (const c of h) if (c > m) m = c;
  return m;
}

function applyFills(batch: Batch): void {
  for (const f of batch.fills) {
    if (f.status !== 'filled') continue;
    const list = legs.get(f.symbol) ?? [];
    if (f.side === 'buy') {
      list.push({ qty: BigInt(f.qty), price: BigInt(f.price) });
      legs.set(f.symbol, list);
    } else {
      let left = BigInt(f.qty);
      while (left > 0n && list.length > 0) {
        const first = list[0]!;
        if (first.qty <= left) { left -= first.qty; list.shift(); }
        else { first.qty -= left; left = 0n; }
      }
      legs.set(f.symbol, list);
    }
  }
}

function onBatch(state: BarsState, batch: Batch): OrderInput[] {
  applyFills(batch);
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
    // Sells: one per leg that cleared +22 bps over its fill price.
    const held = state.positions.get(sym)?.qty ?? 0n;
    let sold = 0n;
    const list = legs.get(sym) ?? [];
    for (const leg of list) {
      if (close * BPS >= leg.price * (BPS + SELL_BPS)) {
        const q = leg.qty <= held - sold ? leg.qty : held - sold;
        if (q > 0n) {
          orders.push({ side: 'sell', symbol: sym, qty: q, max_slippage_bps: MAX_SLIPPAGE_BPS });
          sold += q;
        }
      }
    }
    // Buy: dip under the trailing high, one $100 leg per bar per symbol.
    if (hist.length >= MIN_HISTORY) {
      const high = trailHigh(sym);
      const nLegs = list.length;
      if (high !== null && close * BPS <= high * (BPS - DIP_BPS) && nLegs < MAX_LEGS) {
        const room = state.weightRoom(sym);
        if (room >= LEG_NOTIONAL && state.cash - spent >= LEG_NOTIONAL) {
          orders.push({ side: 'buy', symbol: sym, notional_quote_units: LEG_NOTIONAL, max_slippage_bps: MAX_SLIPPAGE_BPS });
          spent += LEG_NOTIONAL;
        }
      }
    }
  }
  return orders;
}

await runBars({ onBatch });
