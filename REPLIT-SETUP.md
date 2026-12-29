# SEODaddy 2.2 setup

Keep the existing Node app, persistent PostgreSQL data, logo, report engine, DataForSEO secrets and spending controls. Use the app directory for commands. Node 22.16 or newer is required.

1. Install dependencies with npm install. Use npm test to exercise the offline suite. Keep DATABASE_URL, DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD in Secrets.
2. Keep APP_PIN if set. Otherwise request four digits through Secrets only. Never log, commit or share secrets.
3. The app no longer uses Replit Auth, REPL_ID, OWNER_REPLIT_ID, APP_ORIGIN or an OAuth callback. Keep the in-app PIN session checks on every private route. No first-visitor enrollment or anonymous API calls.
4. Run npm run preflight and npm start. Verify in a separate HTTPS tab. Check the login page, denied anonymous dashboard and API access, and offline test results. The owner will enter secrets and test the real unlock privately. Preserve existing deployment and database adjustments.
5. Prepare a single Reserved VM. Do not publish, change access settings, start billable searches, crawls or schedules without explicit approval. For access outside Replit the owner can later choose Public publishing with the in-app login enabled. Invite Only adds a Replit account gate. Enter the PIN at the published URL.
