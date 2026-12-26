# Tidecheck

**How much of an order actually fits at your price?** Tidecheck simulates a buy or sale on Sui’s DeepBook V3. See the first fill that would cross your limit, try a smaller quantity on the same book, and save the evidence. No wallet, order placement, account or API key.

[Open the interactive replay](https://cncpyro.github.io/tidecheck/) · [Test your judgment](https://cncpyro.github.io/tidecheck/try/) · [Watch the 3:34 demo with transcript](https://cncpyro.github.io/tidecheck/demo/) · [Download the cases](https://cncpyro.github.io/tidecheck/study.csv)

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

**Does the average tell the whole story?** Of the 96 orders with enough visible depth, 84 met the limit on a quantity-weighted average basis. In **13 of those 84**, at least one fill was outside it. This matters when you want a floor or ceiling on every fill. An average-price target answers a different question. The eight incomplete orders have no average. The 96 fully priced orders and 96 passing first prices are different sets of cases.

[Replay a sale of 42,476.9 SUI](https://cncpyro.github.io/tidecheck/?market=SUI&side=sell&qty=42476.9&limit=0.50). The average was about 0.586933 USDC per SUI, above the floor of 0.585612225. The last price was 0.585400. In total, 3,926.2 SUI fell below the floor. Select **Try 38,550.7 SUI** to see the largest size that fits on that same recorded book.

[Raw books](samples/) · [All 104 results](study.csv) · [Summary](study.json) · [Independent decimal verifier](scripts/independent.py)

## Method

- Fetch [DeepBook V3 indexer](https://docs.sui.io/standards/deepbookv3-indexer) [pool definitions](https://deepbook-indexer.mainnet.mystenlabs.com/get_pools) and an [aggregated order book](https://deepbook-indexer.mainnet.mystenlabs.com/orderbook/DEEP_USDC?level=2&depth=100). Check the pool and asset IDs, decimals, lot size and minimum size against the reference snapshot. Read up to 50 price levels per side. Reject empty, unordered, locked, crossed or malformed books.
- Compute the midpoint as the mean of the best bid and ask. For a tolerance of 0.50%, a buy allows prices up to midpoint × 1.005 and a sale allows prices down to midpoint × 0.995. Equality passes. Add the available quantities inside the boundary to find the visible capacity.
- Walk asks from low to high for buys and bids from high to low for sales. Each level contributes its price times the smaller of available and remaining quantity. Check every fill against the boundary. If visible depth runs out, report the unpriced remainder and withhold the full total. The best-price comparison uses the first ask or bid times quantity.
- [The engine](engine.mjs) compares integer prices and sizes scaled by 10⁹, sums products at scale 10¹⁸ and uses twice the midpoint to preserve half ticks. Conversion for display follows classification.
- Live readings expire after 15 seconds. A source time more than two seconds ahead of the local clock also fails. A failed live request leaves the replay available by explicit selection.
- **Save evidence** downloads the book, pool data, settings and result. Under **Source & replay**, open the JSON locally to recompute the result from the ladder. Imported files are unverified. A changed stored total cannot override the calculation. The raw input itself could have been edited.

This is a single-pool estimate before trading fees, network costs and settlement rounding. Liquidity can move before execution. A thin book can distort the midpoint. Tidecheck cannot assess fair value, token safety, routing elsewhere or actual execution.

## Practice with a new book

[Try the three-order exercise](https://cncpyro.github.io/tidecheck/try/). First read a quote. Then inspect the quantities, prices and any amount left unpriced. Compare both of your answers with the calculated result. A missing total takes precedence over a price breach when both apply. “Not sure” is always available.

The exercise uses [a separate December 26 capture](try/book.json) and the same engine as the simulator. The cases were selected to teach three different outcomes. They run in shuffled order. A second look includes extra information and practice, so differences between answers cannot isolate the effect of the tool.

## Public fills

We also asked how often a real taker order traded at more than one price. We used the last full UTC hour before our December 26 review, 16:00 to 17:00 UTC. Across the same four pools, **10 of 455 observed taker order groups filled at multiple prices**.

| USDC pool | Fill events | Order groups | Multiple fills | Multiple prices |
| --- | ---: | ---: | ---: | ---: |
| SUI | 247 | 244 | 1 | 1 |
| DEEP | 150 | 130 | 18 | 6 |
| WAL | 86 | 81 | 5 | 3 |
| NS | 0 | 0 | 0 | 0 |
| Total | 483 | 455 | 24 | 10 |

Within each pool, a group is a transaction digest and taker order ID pair. Distinct prices count once per group. Several makers can supply the same price. We reject duplicate event IDs, inconsistent sides, timestamps outside the hour and any response that reaches the request cap. No wallet addresses or order identifiers are saved in the published counts.

[Aggregate counts and exact queries](try/public-fills.json) · [Reproduction script](scripts/market-check.mjs) · [DeepBook indexer](https://docs.sui.io/onchain-finance/deepbook/deepbookv3/deepbookv3-indexer)

This one-hour sample of public executions is separate from the simulated orders. It cannot tell us the traders' limits, what orders they considered, whether a different size would have helped, or whether they used Tidecheck. Same-price fills and hours with no fills are included. Run `node scripts/market-check.mjs` with an internet connection to compare the public API with the saved aggregate. Historical availability depends on the indexer.

## Feedback

Tidecheck adds no analytics trackers. It works without a wallet. [GitHub Pages hosts the site](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) and the live option requests data from the public DeepBook indexer. Your selections stay in the page until you choose to share them. You can skip the form, preview the text locally or copy it for private sharing. Selecting **Review on GitHub** sends the draft to GitHub. Filing an issue is a separate step under your public GitHub username. Please omit personal information, wallet identifiers and order details.

- **Practice** records the three pairs of choices and fixed responses about experience, usefulness and friction. These are learning exercises.
- **Live** offers a separate form after a successful live read with an edited input. It includes only whether you were exploring or checking your own plan, what you decided, your usefulness rating and the hardest part. It omits market, side, size, price and book data.
- **Review** with `node scripts/reports.mjs`. This optional command reads public GitHub issues and prints aggregate counts without names. It retains the earliest valid report per account per mode, including negative feedback, and separately counts accounts reporting their own plan on multiple UTC dates. It excludes the owner, project collaborators, bot accounts, pull requests, recognized test and moderation labels, and malformed reports. It withholds results if a page fails or pagination exceeds its bound.

Reporters opt in and can edit their own text. GitHub accounts and posting dates cannot establish unique people, real trades, verified adoption or actual savings. The sample can be biased. Counts exclude private feedback and unsent drafts. Never merge practice results, website traffic and live-use reports into a single user count.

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
