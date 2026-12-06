# REWORK — Tidepool / The Exit Ledger

## Concept

Tidepool now presents itself as an independent broadsheet rather than a dashboard: **The Exit Ledger**, a black-ink, red-warning publication about Solana exit liquidity. The editorial line is one sentence — **a quote is not a door** — and the page is built as an argument, not a feature list.

The front page runs in the order a print story would:

1. **The provocation.** A masthead, the date, a sample line, and **UNEXITABLE.** set as large as the paper allows. The number that makes the claim is in the deck, set in body type, not hidden in a card.
2. **The exhibit.** “The tape is not the door.” A full-width black 24h-volume bar sits above a red sliver of 10%-impact exit depth. **Pull the tape** slides the volume away and leaves the door. The ratio, the absolute numbers and the cents-per-dollar are printed together.
3. **The evidence.** A raw evidence board ranked by reported 24h volume, with the door/tape sliver in every row, verdict stamps and a watch action.
4. **The exceptions.** The few clean/workable exits, kept as a small table so they cannot be mistaken for the rule.
5. **The full ledger.** The existing scored board, restyled as index cards with hard rules and red tabs.
6. **The arithmetic and the receipt.** The constant-product formula, the limitations link, and a tear-off ticket with the sample, depth-per-dollar, ratio and fetch time.
7. **The method and receipts.** A separate method page laid out as a broadsheet section: formulas, score weights, risk rules, source table, limitations, reproducibility, attribution.

The share artifact is now a **protest poster**, not a dashboard card: paper ground, black masthead, red verdict, one giant number, a black sentence bar (“THERE IS NO EXIT AT SIZE.”), risk lines, and attribution/QR printed inside the frame. It is generated from the same report data as the token page.

## What changed

- **Identity.** Tidepool is framed as *The Exit Ledger*; the tagline is “A quote is not a door.” The old teal/violet dark-dashboard identity is gone.
- **Design system.** A single print vocabulary: newsprint paper, black ink, one warning red; condensed display type, typewriter data/body labels, newspaper serif body; 2–4px rules; offset hard shadows; no border radius; no gradients; no glass, glow or floating cards.
- **Typography.** Display: compressed grotesque stack (Fira Sans Compressed / Arial Narrow / Liberation Sans Narrow / Impact). Data: Courier/DejaVu mono with tabular figures. Body: Times/Liberation Serif. System fonts only; no new dependency.
- **Layout.** Sticky black masthead with numbered sections; full-bleed black exhibits; raw tables with black header rows and row-invert hover; verdict stamps; redaction bars; ticket/receipt blocks; poster stage.
- **New interaction.** `src/components/tape-door.tsx` — the tape/door exhibit described above. It is data-driven (`totalVolume24hUsd`, `totalExitDepth10Usd`, ratio, sample size), not decorative, and works with live, cached or mock data.
- **Home page.** Rebuilt around the provocation → exhibit → evidence → exceptions → ledger → arithmetic narrative. All existing stats and links are preserved. Every thin/trap row in the evidence board carries a black **EXIT REDACTED** bar tag, so the motif is attached to the tokens, not just the headline.
- **Case file (token page).** Rebuilt as an exit report: case number, giant verdict, black verdict card with paper score block, ledger-style metrics, exit ladder as a printed table, risk flags as stamps, Solana mint state, provenance list, and a poster action.
- **Share card.** `src/lib/brief.ts` rewritten as a 1200×640 paper poster: black header, `TIDEPOOL`, poster number/date, symbol, verdict, the required “A $10k sell moves this market …” line, a black verdict bar, risk lines, a black numbers panel, QR and all attribution. Mock mode is labelled in the poster header and footer.
- **Method, watchlist, poster pages.** All restyled and re-copied to match the editorial voice; every existing function (scan, export, rules, baselines, alerts, PNG/SVG/JSON) is intact.
- **Screenshots.** Four live-mode assets, captured from the production build: `home.png`, `mirage-board.png`, `token-report.png`, `share-card.png`. The poster is saved as the exact server-rendered PNG.
- **Docs.** README, DEMO_SCRIPT and SUBMISSION rewritten for the new identity, flow and screenshots.

## Why it is original and human, not AI-template

- **One idea, one typographic system.** The page does not use the current AI-default furniture: no purple/teal gradients, no rounded glass cards, no generic hero pill, no icon row of features, no “empower your workflow” copy. It uses a newspaper/broadsheet grammar that is specific to the claim.
- **The design carries the argument.** The tape/door bar is a physical demonstration of the thesis, not an illustration. The redaction bars, verdict stamps and “receipt” ticket all point at the same fact: reported volume is not exit depth.
- **Copy is declarative and sourced.** “A quote is not a door.” “The tape is not the door.” “Big tape. No door.” “The price is a promise. The exit is the fact.” Numbers are always paired with sample size, timestamp and model caveat.
- **Asymmetry and imperfection are deliberate.** Rotated stamps, double rules, mixed display/mono/serif, offset shadows and full-width black bands are composed like print, not generated from a component kit.
- **The poster is a media object.** It has a masthead, issue/date, a verdict, a physical sentence bar and attribution inside the frame — it reads as something you would paste on a wall, not a social card with a logo corner.

## Integration notes

- **No data or API changes.** The exit math (`src/lib/exit.ts`), scoring, risk, providers, cache, store, alerts and all route handlers are untouched. The UI reads the same `DiscoveryResult`, `TokenSummary` and `TokenDetail` shapes.
- **Routes preserved.** `/`, `/token/[address]`, `/watchlist`, `/method`, `/card/[address]` and `/api/{discover,token,brief,watchlist,alerts,export,health}` all remain. `npm run build` lists the same application routes.
- **Live / mock / cached modes preserved.** Mock mode is labelled in the header pill, a red page banner, the case-file masthead and the poster header/footer. Cached snapshots are labelled. No mock value is ever presented as live.
- **Attribution preserved.** “Data provided by CoinGecko” (plus “Powered by CoinGecko API” or “On-chain data provided by GeckoTerminal”) remains in the footer, on the token page and inside every poster. Solana RPC and RugCheck are credited.
- **Existing behavior preserved.** Watch/unwatch, scan, alert rules, baseline reset, CSV/JSON export, PNG/SVG/JSON poster endpoints, refresh, source health and all deep links still work.
- **Fonts/dependencies.** System font stacks only; no package added. `@resvg/resvg-js` and `qrcode` continue to render the poster.
- **Tests updated only where the contract changed.** The poster test still asserts `TIDEPOOL`, the verdict, the “$10k sell moves this market” line, XML escaping and a valid PNG; the poster implementation changed, the contract did not.

## Verification

Run against the isolated copy at `/mnt/ext4_drive/bounty/superteam/rework-brutalist` (port 3203):

- `npm test` — **9 files, 61 tests passed**.
- `npm run typecheck` — clean.
- `npm run build` — production build, 12 application routes, compiled successfully.
- Live checks — `/api/discover` 200 (37 tokens / 160 pool records), `/api/token/<mint>` 200, `/api/brief/<mint>?format=png` 200 (1200×640), `/`, `/method`, `/watchlist`, `/card/<mint>` rendered with no page errors.
- Screenshots — captured from the production build in live mode at 1440px (poster at its native 1200×640).

No deployment, commit or push was performed.
