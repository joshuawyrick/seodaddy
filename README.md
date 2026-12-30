# SEODaddy 2.2

A single-owner SEO research app for Replit, with PostgreSQL storage, background jobs and server-side DataForSEO calls. The browser does not hold API credentials. The included image is the supplied SEODaddy logo.

**Start with [REPLIT-SETUP.md](REPLIT-SETUP.md).** Paste its contents into Replit Agent after importing this ZIP or repository. No new feature development is required for the setup workflow.

## Environment

Use an always-on Replit Reserved VM with one application process. Default app port 3000. Install with npm install, run npm test, then npm run preflight and npm start. Node 22.16+ is required for the offline SQLite test harness. Production requires PostgreSQL. There is no fallback database or authentication bypass.

| Setting | Value |
| --- | --- |
| DATABASE_URL | Dedicated PostgreSQL connection supplied by the deployment |
| APP_PIN | Exactly four digits, including any leading zero |
| DATAFORSEO_LOGIN | [DataForSEO API login](https://app.dataforseo.com/api-access) |
| DATAFORSEO_PASSWORD | API password kept in Replit Secrets |

## Independent browser access

Set APP_PIN in Secrets and restart the app. Open the HTTPS URL directly and enter the PIN on any browser. No Replit account or extra password is required by the app. Each browser stays signed in for up to 90 days. Settings → Lock ends that browser's session. Changing APP_PIN and restarting stops sessions using the previous PIN from working while the new PIN is active.

Keep the PIN private and out of Git and chat. Four digits allow only 10,000 possibilities. Anyone with the PIN can view reports and spend API credits. Five failed attempts block new logins across all browsers for 15 minutes, even across restarts. Existing sessions remain active.

Preview and published URLs have separate cookies. Replit private publishing adds an independent platform login. For standalone use, after owner approval publish to a public HTTPS URL with the in-app gate enabled and working. Only the sign-in shell is intended for visitors. Use separate development and production secrets and databases. Preserve the existing owner database.
 
Server startup applies versioned migrations under a PostgreSQL advisory lock. Use a dedicated database and standard provider backups. Never share exports or the database publicly. Credentials are only needed in Secrets. Browser-only history from v1 remains in the original browser and is not automatically uploaded. Back up any v1 reports via CSV before retiring that environment.

## Using the dashboard

- Domain research opens with one website and Organic selected. Enter a URL and select Review cost. Use Compare sites to add a second URL. Remove comparison clears the second website. Historical rankings shows monthly totals. Find current keywords on a single-site history report fills the search form without starting a lookup. Paths and leading www are stripped for domain searches. Use Page audit for individual paths. The market selector offers English in the US, Canada, UK and Australia.
- Choose organic, paid, both, or lost organic results. Choose a cap, custom quantity up to 10 million per channel, or All keywords. All uses provider counts, with no fixed total row limit. The report covers the provider's available index. Rankings, estimated clicks, traffic values, CPC and monthly demand can differ from analytics. An observed ad cannot establish bids, conversions or actual spend.
- The first all-keywords quote buys at most one row per domain and channel. Once the count check completes, review the remaining cost on the report. The next approved phase retrieves the balance in pages of at most 1,000. A capped search quotes its requested ceiling in advance. You can pause, cancel or resume between requests. Provider-side changes during offset pagination may cause overlaps or omissions. An empty page stops retrieval. Use History to reopen reports free of charge or explicitly refresh.
- Compare results side by side. Gaps show site-exclusive terms or B outranking A. Overlap compares organic and paid positions for A. Top pages and ad landing pages aggregate loaded results. Click an ad for its available title, copy and URL. Rank change uses absolute positions. Trends in individual records use saved snapshots. See the organic scoring notes below.
- Keyword research retrieves ideas and related keywords. The 3+ words filter approximates long-tail phrases. Competitors lists up to 100 intersecting domains. Backlinks combines summary metrics, 30-day changes and up to 100 referring links per site. Link prospects are unique referring domains in B's retrieved links that are absent from A's sample. Separate Backlinks access may be required.
- Historical rankings compares domain metrics by calendar month since October 2020, subject to provider coverage. Select A or B to isolate the chart. Rank tracking retrieves live top 100 Google results for a plain phrase and locates the domain. Maps accepts an exact provider location such as Bakersfield,California,United States. An optional business name highlights matching rows. Select a result to see the stored observations.
- Star keywords into named folders. Track fills the rank form. Projects save website pairs. Approved monitoring is optional and limited to rank and Maps checks once every 1, 7 or 30 days. The first run is after one interval. Each scheduled run debits its estimated ceiling from a separately approved lifetime allowance. Skipped intervals do not accumulate. Stop future checks under API costs. Stop already-created jobs in History.
- Page audit checks one supplied URL per input. Site crawl submits a separate basic HTML crawl per domain, capped at the approved page count. No JavaScript or paid resource rendering. Inspect the prioritized recommendations, redirect, canonical, heading, indexability, link, performance, image and structured-data flags when available. These are provider findings, not a complete schema validator or guarantee of indexing. An accepted remote crawl may continue after local cancellation. Long-running polls pause for review.
- AI visibility shows observed Google AI Overview or US English ChatGPT citations. Supply an optional brand for a separate answer-mention search. Expand questions for source URLs. The integration uses the documented legacy LLM Mentions search endpoint. Availability and coverage depend on the provider.
- Export all CSV includes complete fetched records, parameters, summaries, raw JSON and one column per returned month. View CSV uses all matching rows, independent of pagination. Select up to 1,000 individual rows for a subset. Aggregate tables support view exports. Saved terms and usage have separate CSVs. Export URLs require owner authentication, expire in two minutes and work once. Preserve original CSVs because spreadsheets may truncate long JSON cells. Values in costUSD repeat the report total. Never sum that column.

## Spending and operations

Defaults are $5 per search and $10 per UTC day. Set either to zero to block new paid work. The initial validation budget is a separate $1 instruction in the setup prompt. Only the owner can authorize charges. Test connection and price review request the account balance. Existing reports do not trigger fresh SEO calls. No schedules are enabled by default.

The worker serializes claims and records a reservation before calling the provider. Submitted requests cannot be withdrawn. Unknown outcomes remain reserved and are not retried automatically. Inspect the DataForSEO ledger before an explicit fresh search. When an asynchronous crawl returns zero at submission, its approved maximum remains a conservative reservation. Balance after a quote is estimated and other clients may spend from the same account. Reported spend includes only charges returned to this app. Limits cannot reverse charges or guarantee provider pricing. Deleting reports keeps the spending ledger. There is no automatic report pruning.

| Standard price reference | USD basis used in code |
| --- | --- |
| [Labs](https://dataforseo.com/pricing/dataforseo-labs/dataforseo-google-api) | 0.012 per call plus 0.00012 per row. Historical overview 0.12 plus 0.0012 per month |
| [Backlinks](https://dataforseo.com/pricing/backlinks/backlinks) | 0.024 plus 0.000036 per row |
| [Google Maps](https://dataforseo.com/pricing/google-serp/google-maps-serp-api) | 0.002 for 100 results |
| [Live Google organic](https://dataforseo.com/pricing/google-serp/google-organic-serp-api) | 0.004 for first 10 plus 0.002 per subsequent 10 |
| [OnPage](https://dataforseo.com/pricing/on-page/onpage-api) | 0.00015 per basic page |
| [LLM Mentions](https://dataforseo.com/pricing/ai-optimization/llm-mentions) | 0.10 plus 0.001 per row |

The 2,129-row example for one organic domain is $0.01212 for the first row and $0.29136 for the balance. Estimates use millionths of a dollar internally. Review rates in provider.js and public/engine.js before large campaigns. [Replit's published pricing](https://docs.replit.com/billing/deployment-pricing) listed $15 per month for the shared 0.5 vCPU / 2 GB VM when checked. Allow separately for database compute and storage, transfer, subscription, Agent and API usage. The worker backs off to hourly checks when idle. A continuously running database can affect the bill. Check the account estimate before publishing.

## Verification

npm test runs offline. npm run check:postgres runs migrations, inserts temporary comparison rows inside a rolled-back transaction and checks the result. npm run preflight checks dependencies, PIN configuration and PostgreSQL without SEO charges. Neither command proves PIN sign-in or paid endpoint access. Validate those in the configured environment. The app intentionally fails closed if identity setup is incomplete. Never switch to an unauthenticated preview server to work around missing configuration.

## Organic keyword scores

Open any saved organic report to see these scores for free. They use the report snapshot and require no new API calls. Cost review shows the extra $0.00 separately from DataForSEO row charges. A count check still requires approval before retrieving remaining rows.

- KD is the unmodified DataForSEO value. PKD and Opportunity are SEODaddy heuristics on a 0–100 scale, not calibrated probabilities. No independent backlink, content, brand ownership or competitor audits are included.
- Personalized Keyword Difficulty (PKD) is 40% of KD plus 0.9 points per position below the top 10, capped at 45 position points. Navigational intent outside the top 10 adds 15 points as a proxy for brand preference. Lower is easier. A top-10 site already meets the target.
- Keyword Opportunity Score favors improvements. Demand contributes 35 × monthly volume / (volume + 500), ease adds 30% of (100 − PKD), and intent adds 20 transactional, 17 commercial, 11 informational, 6 navigational or 10 unknown. Positions 11–20 add 15, 21–40 add 9, and lower placements add 3. Top-10 rows receive no position bonus and retain 65% of the total, or 25% for positions 1–3. Higher is better. Both scores round to the nearest integer.
- No observed organic rank or no KD means no personalized scores. Missing volume also suppresses Opportunity. Zero is a valid value. Unobserved ranks can reflect partial coverage.
- Each organic row and full CSV use the listed domain. In merged comparisons, pkd and opportunity refer to A, pkdB and opportunityB to B. The Opportunities tab prioritizes A. SEO / ads overlap uses only organic rank. Nonorganic reports retain their original generic Score.

## Keyword competition and SDKD

Choose **Keyword competition** for one phrase, or open an organic report. In the SDKD column, Analyze prices one term. Analyze competition uses all loaded organic rows, across both sites, ignoring filters. Tick up to 1,000 rows to use Analyze selected instead. The whole-report action does not have that selection limit. Finish loading a report first if you want every available term. Plain queries only, up to 160 characters. Colons, percent signs and control characters are excluded to avoid billed operator queries. Review the unique phrase count and price before approval.

- Advanced requests Google desktop results for the selected English market, then checks up to three calendar months of available historical SERPs. It compares visible organic positions only. Titles can be rewritten by Google. A snapshot match means the same URL appeared in the historical top ten, regardless of position. Historical link observations may be stale.
- Deep additionally checks up to ten result URLs with Instant Pages, without JavaScript or external resources. It uses observed page titles when available. Blocked or unrendered content can affect observations. Optional Backlinks API access adds a bulk page summary request. Successful metrics replace historical equivalents where available.
- Current standard estimates in USD for each unique term are $0.00436 Advanced, $0.00586 Deep and $0.03022 Deep with links. These include $0.004 for live results, up to 3 × $0.00012 for history, 10 × $0.00015 for optional page checks and $0.024 + 10 × $0.000036 for optional links. Account pricing and availability can vary. The server tracks actual charges in the ledger and stops before another request if a cost exceeds the estimate. Rates are in competition.js. Check [Google](https://dataforseo.com/pricing/google-serp/google-organic-serp-api), [history](https://dataforseo.com/pricing/dataforseo-labs/dataforseo-google-api), [pages](https://dataforseo.com/pricing/on-page/onpage-api) and [links](https://dataforseo.com/pricing/backlinks/backlinks) before changing them.
- Open past reports from History for free. A matching prior query offers a free reopen before a refresh. Overlapping batches may incur charges for previously analyzed phrases. Source reports show the latest saved SDKD in that market. Tap the score to see the evidence. The full competition CSV includes the saved evidence in providerItem, including the ranking URLs and the components of the score.
- SDKD is an experimental competition estimate, not a probability, personalized prediction or replacement for KD. See competition.js for weights and normalization. Coverage is the sum of each factor weight multiplied by its fraction of ten observed results. The score averages measured factor scores weighted by that coverage. A score requires at least five organic results and 15 coverage points. High confidence requires 80 points, medium 55. Confidence describes evidence completeness only. Compare similar levels, markets and dates. Titles, headings and URL matches do not capture all wording variants, intent or brand preference. Word count is only a depth proxy. Search result totals are excluded from scoring.
