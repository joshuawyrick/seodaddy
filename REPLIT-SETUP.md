# SEODaddy 2.1 setup

Keep the existing Node app, persistent PostgreSQL data, logo, report engine, DataForSEO secrets and spending controls. Use the app directory for commands. Node 22.16 or newer is required.

1. Install dependencies with npm install. Use npm test to exercise the offline suite. Keep DATABASE_URL, DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD in Secrets.
2. Request APP_PIN (four digits) and DEVICE_KEY (a random 32–128 character URL-safe value) through Secrets only. The owner needs the key to enroll the first browser. See README.md. Do not log, commit, send or hardcode either secret.
3. The app no longer uses Replit Auth, REPL_ID, OWNER_REPLIT_ID, APP_ORIGIN or an OAuth callback. Keep the in-app device and PIN checks on every private route. No first-visitor enrollment or anonymous API calls.
4. Run npm run preflight and npm start. Verify in a separate HTTPS tab. Check the login page, denied anonymous dashboard and API access, and offline test results. The owner will enter secrets and test the real unlock privately. Preserve existing deployment and database adjustments.
5. Prepare a single Reserved VM. Do not publish, change access settings, start billable searches, crawls or schedules without explicit approval. For access outside Replit the owner can later choose Public publishing with the in-app login enabled. Invite Only adds a Replit account gate. Pair the published URL separately.
