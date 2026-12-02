# Stocks Race 24h — Dip-Grid Scalper

[![make.fun](https://make.fun/badge/stocks-race-24h-20261202-0400.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400)
[![rank](https://make.fun/badge/stocks-race-24h-20261202-0400/Hadivans/mf-stocks-race-24h-20261202/rank.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400)
[![reward](https://make.fun/badge/stocks-race-24h-20261202-0400/Hadivans/mf-stocks-race-24h-20261202/reward.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400)

Entry for [stocks-race-24h-20261202-0400](https://make.fun/bounty/stocks-race-24h-20261202-0400) on make.fun.

## Strategy

A deterministic dip-buy-and-hold over the xStocks universe (NVDAX, QQQX, SPYX, TSLAX),
written from the competition rules:

- **Buy** one $25 leg per symbol per bar when the close dips 15 bps under the trailing
  120-bar high (after at least 30 bars of history), up to 10 open legs per symbol.
  Small legs keep the filled-trade count comfortably above the race bar (20).
- **Hold** everything to the end of the window (the harness flattens at the last close).
  No early sells: on this 1-minute data the round-trip cost (~22 bps) eats every short
  scalp, while the drift captured by holding is what clears the dev gate.
- Long-only, no leverage, no clock, no environment, no randomness — the two graded
  runs produce byte-identical action logs.

## Run

Node 22: `node /bot/main.ts` (TypeScript via Node type stripping; the SDK shim is
vendored at `vendor/makefun-bars.ts`).
