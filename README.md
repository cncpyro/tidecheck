# Tidecheck

**How much of an order actually fits at your price?** Tidecheck simulates a buy or sale on Sui’s DeepBook V3. See the first fill that would cross your limit, try a smaller quantity on the same book, and save the evidence. No wallet, order placement, account or API key.

[Open the interactive replay](https://cncpyro.github.io/tidecheck/) · [Watch the 3:34 demo with transcript](https://cncpyro.github.io/tidecheck/demo/) · [Download the cases](https://cncpyro.github.io/tidecheck/study.csv)

[![A recorded DEEP/USDC order in Tidecheck. Open the simulator.](assets/cover.png)](https://cncpyro.github.io/tidecheck/)

## Try it in 30 seconds

1. Open the [100,000 DEEP replay](https://cncpyro.github.io/tidecheck/). At the best ask of 0.01 USDC, the order looks like it should cost 1,000 USDC. **View fills** shows that just 600 DEEP are available at that price.
2. The next 50,000 cost 0.01001 each. Level three starts at 0.01008, above the 0.01003995 ceiling. Taking the full order across twelve levels costs **1,012.37 USDC** before fees. The last fill is 7.91% above midpoint.
3. Press **Try 50,600 DEEP**. Now every fill fits within 0.50% of midpoint, at a total of 506.50 USDC. Use **Undo** to compare. The smaller order buys fewer tokens. The 12.37 USDC difference on the original order measures the cost above the best ask.

The [source book](samples/20261225T234518Z.json) stays fixed while you change the size. To inspect a new snapshot, choose **Live book**.

| Other replays | What to look for |
| --- | --- |
| [Sell 100,000 SUI](https://cncpyro.github.io/tidecheck/?market=SUI&side=sell&qty=100000&limit=0.50) | The floor works in reverse. Only 38,550.7 SUI fit at or above it. |
| [Wide spread](https://cncpyro.github.io/tidecheck/?market=NS&side=buy&qty=20000&limit=0.50) | Even the first ask breaches the ceiling. Reducing size cannot fix that spread. |
| [Missing depth](https://cncpyro.github.io/tidecheck/?market=WAL&side=buy&qty=3500000&limit=0.50) | The visible asks run out with 995,992.5 WAL still unpriced. The full cost stays unknown. |

## What the best price missed

We recorded five rounds of SUI, DEEP, NS and WAL books against USDC on December 25, 2026 between 23:45 and 23:50 UTC. We removed identical bid and ask ladders within each market. That left 13 distinct books. For each, we simulated both sides at four sizes equivalent to approximately 100, 1,000, 10,000 and 25,000 USDC at midpoint, rounded down to a whole lot.

| 0.50% from midpoint | All simulated orders | Orders whose first price passed |
| --- | ---: | ---: |
| Every fill fit | 71 | 71 |
| A fill breached the limit | 25 | 21 |
| Too little visible depth to price in full | 8 | 4 |
| Total | 104 | 96 |

A check of the first price alone would have missed **21 breaches in 96 passes** and four cases with insufficient depth. These are related simulations over a few minutes. They cannot establish typical market conditions, realized savings or future fill rates.

[Raw books](samples/) · [All 104 results](study.csv) · [Summary](study.json) · [Independent decimal verifier](scripts/independent.py)

## Method

- Fetch [DeepBook V3 indexer](https://docs.sui.io/standards/deepbookv3-indexer) [pool definitions](https://deepbook-indexer.mainnet.mystenlabs.com/get_pools) and an [aggregated order book](https://deepbook-indexer.mainnet.mystenlabs.com/orderbook/DEEP_USDC?level=2&depth=100). Check the pool and asset IDs, decimals, lot size and minimum size against the reference snapshot. Read up to 50 price levels per side. Reject empty, unordered, locked, crossed or malformed books.
- Compute the midpoint as the mean of the best bid and ask. For a tolerance of 0.50%, a buy allows prices up to midpoint × 1.005 and a sale allows prices down to midpoint × 0.995. Equality passes. Add the available quantities inside the boundary to find the visible capacity.
- Walk asks from low to high for buys and bids from high to low for sales. Each level contributes its price times the smaller of available and remaining quantity. Check every fill against the boundary. If visible depth runs out, report the unpriced remainder and withhold the full total. The best-price comparison uses the first ask or bid times quantity.
- [The engine](engine.mjs) compares integer prices and sizes scaled by 10⁹, sums products at scale 10¹⁸ and uses twice the midpoint to preserve half ticks. Conversion for display follows classification.
- Live readings expire after 15 seconds. A source time more than two seconds ahead of the local clock also fails. A failed live request leaves the replay available by explicit selection.
- **Save evidence** downloads the book, pool data, settings and result. Under **Source & replay**, open the JSON locally to recompute the result from the ladder. Imported files are unverified. A changed stored total cannot override the calculation. The raw input itself could have been edited.

This is a single-pool estimate before trading fees, network costs and settlement rounding. Liquidity can move before execution. A thin book can distort the midpoint. Tidecheck cannot assess fair value, token safety, routing elsewhere or actual execution.

## Run and verify

Use Node.js 20 or newer. No dependency installation is needed. Run from the repository root.

```sh
npm test
npm run audit
python -B scripts/independent.py
npm start
```

Open [localhost](http://127.0.0.1:4568/). The default replay, study and demo work without an upstream connection. The optional Python 3 check uses the standard library and verifies sizes, capacities, outcomes and gross amounts to within one millionth of a USDC. The audit compares the regenerated CSV and counts against the committed files. To capture a new public sample separately, run `npm run capture`. It writes to `recordings/` and leaves the study unchanged.

[Interface](app.mjs) · [Depth chart](chart.mjs) · [Engine tests](test/engine.test.mjs) · [Study script](scripts/audit.mjs) · [MP4](demo/tidecheck.mp4)

Built for the Sui CLAY III hackathon by [@cncpyro](https://github.com/cncpyro) with AI assistance. The demo uses synthetic narration, open captions and historical market data. DM Sans is bundled under its [SIL Open Font License](assets/DM-Sans-LICENSE.txt).
