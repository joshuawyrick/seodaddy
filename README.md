# SEODaddy

Single-owner search research dashboard. Node.js 22, native browser modules and no third-party runtime packages.

## Replit setup

1. Open [Replit Import](https://replit.com/import) and import this ZIP or the GitHub repository. Keep the root files together, including the hidden .replit file. Choose a server deployment such as Autoscale.
2. Open Secrets. Set the following values once, keeping them out of the editor, Git, chat and client code. Use the [DataForSEO API access page](https://app.dataforseo.com/api-access) to find the first two.

| Secret | Value |
| --- | --- |
| DATAFORSEO_LOGIN | API login |
| DATAFORSEO_PASSWORD | API password, which may differ from your dashboard password |
| APP_PASSWORD | A separate long random app password of 16 or more characters |

3. Run npm test. Run npm start to serve on PORT or 3000. No build step is needed. Open the app in its own HTTPS tab, select DataForSEO, and enter only APP_PASSWORD. For local development use http://localhost:3000 with environment variables already set.
4. When publishing, check that all three deployment secrets are present. Use npm start as the run command. Keep access private where possible. Open the published URL directly if the embedded preview blocks cookies.
5. Try one domain with Organic and Top 100. Review the estimate before approving. Verify a known result in the provider dashboard before using a large report. Account restrictions, API credits and IP allowlists can affect access.

The ChatGPT connection does not supply credentials to Replit. No provider calls happen at startup. The server uses Basic authentication over HTTPS to a fixed DataForSEO API host. Server credentials are never written to project files. The app password signs a 30-day session cookie. Rotate it and restart to invalidate prior sessions. Anyone with that password can incur charges. Use a private device, a unique high-entropy password and provider-side spending controls. The per-process login throttle and UI estimates are not an account-wide budget.

## Research tools

Choose the report from the selector in the blue banner. A is the primary site. B is optional. Domain reports strip paths and leading www. For subdomains, supply the intended hostname.

- Domain research returns organic and observed paid placements, monthly traffic estimates, intent, CPC, difficulty, search volume and landing pages. Click a keyword to review monthly demand and absolute rank changes. Ad landing pages group loaded paid terms, with observed titles and ad descriptions where available. Estimated value does not disclose spend, bids or conversions.
- Keyword gaps compare A-only, B-only and B-ahead terms. Missing coverage and partial reports can produce false gaps. The table merges repeated terms by best rank per site. Export all preserves the individual records.
- Opportunities weight demand, ease, intent and A's current position. This score is a prioritization heuristic, not a prediction. Keyword ideas expands a seed phrase.
- Competitor discovery compares intersecting keywords and domain metrics. Backlink intelligence shows referring pages, anchor text and link attributes. Both request up to 100 records per target. Check separate Backlinks access requirements before use.
- Historical rankings requests up to 12 calendar months of domain metrics. Keyword tracking compares your most recent 30 saved domain reports for that market. Run searches again to add snapshots. There is no background schedule.
- Google Maps lists local positions for a query using the provider's exact location format, such as Bakersfield,California,United States. Search the rows for your business. Up to 100 results.
- Technical audit checks one supplied URL per input through Instant Pages. Click the page for complete check flags. Uses HTML without JS rendering. It does not crawl every link.
- AI visibility looks for domain citations in provider-indexed Google AI Overviews or ChatGPT responses, up to 100 per target. ChatGPT requires US English. This uses the documented legacy LLM Mentions search route, subject to availability. Open individual questions for source and answer details. Coverage varies.

## Cost review and export

All keywords checks the total by buying one result per site and selected channel. Approve this initial estimate first. The second estimate uses the returned counts and excludes the already retrieved first row. Closing it preserves the first rows. The remaining requests run sequentially in pages of up to 1,000. You can pause after a request and review the remaining cost from the saved report. If the provider reports higher charges than estimated, subsequent requests pause. A timeout may still incur charges. Check the provider ledger before retrying.

Standard rates as reviewed December 29, 2026. Rates in public/engine.js are estimates in millionths of a US dollar. Check the links before large runs or after pricing changes.

| Report | USD pricing basis |
| --- | --- |
| [Ranked keywords, ideas, competitors](https://dataforseo.com/pricing/dataforseo-labs/dataforseo-google-api) | 0.012 per call + 0.00012 per row |
| Historical domain overview | 0.12 per call + 0.0012 per month |
| [Backlinks](https://dataforseo.com/pricing/backlinks/backlinks) | 0.024 per call + 0.000036 per row |
| [Maps live](https://dataforseo.com/pricing/google-serp/google-maps-serp-api) | 0.002 per 100 results |
| [Instant Pages](https://dataforseo.com/pricing/on-page/onpage-api) | 0.00015 per basic page |
| [LLM Mentions](https://dataforseo.com/pricing/ai-optimization/llm-mentions) | 0.10 per call + 0.001 per row |

For 2,129 organic results on one site, the initial estimate is $0.01212. The next 2,128 rows cost an estimated $0.29136 in three requests. Total estimate is $0.30348. Hosting and separate access fees are excluded.

Keep the tab open during retrieval. All means every available result in the selected DataForSEO database and market at lookup time. Coverage can differ from other tools. Index changes during pagination can create duplicates or omissions. Very large domains can exceed browser memory, storage quotas or host limits. Start with a capped search if unsure.

History uses IndexedDB and stars use local storage on this browser and origin. They remain after sign-out and do not sync across devices. Clearing site data removes them. Export all CSV saves every loaded result across both domains and channels, including structured fields, raw item JSON and summary rows with provider metadata and request costs in microdollars. The totalCostUSD column repeats the report total, so do not sum it. View CSV saves the filtered table across all pages. Spreadsheet programs may truncate long JSON cells. Preserve the original CSV.

## Checks

Run npm test for the offline suite. Tests use simulated responses and do not spend API credits. They cover authentication, quoting, pagination, comparisons, export and supported request shapes. After deployment verify provider access with a small approved query. Never enter a real account secret into a test file.
