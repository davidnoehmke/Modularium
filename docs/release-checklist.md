# Release gates
- [ ] Confirm business identity, contact, legal pages and privacy policy.
- [ ] Implement Nuxt application and lock dependencies.
- [ ] Verify mobile, keyboard, contrast and screen reader behavior.
- [ ] Validate metadata, localized routes and structured data.
- [ ] Configure isolated staging and production environments.
- [ ] Verify tenant isolation, authentication, authorization and audit events.
- [ ] Test billing signatures, replay handling and entitlement enforcement.
- [ ] Run dependency, secret and vulnerability scans.
- [ ] Establish backup/restore, monitoring and rollback procedures.
- [ ] Approve production deployment.
No claims of certification, uptime or operational readiness until independently verified.

## Current static site
- [ ] Run `node scripts/build-static.mjs`; only files listed in `scripts/public-files.mjs` may be published. Vercel uses the static Other preset from `vercel.json`.
- [ ] Run `node scripts/check-security-headers.mjs` after HTML changes. If an inline script changes, review it and use `--update` to refresh its CSP hash.
- [ ] Check the actual Preview response headers and exercise the mobile menu, demos, and White Label mailto/clipboard flow; only then verify the same on production.
- [ ] Treat the demo and Room Studio inquiry as public information, not as tenant authentication or a Stripe checkout. Do not collect customer data or enable payments until the applicable gates above pass.
- [ ] For GA4, run `node scripts/test-analytics-consent.mjs` with Playwright/Chromium available. This test mocks Google's tag and transport, serves the generated CSP, and never sends analytics to Google.
- [ ] Separately verify the existing GA4 destination G-CHVKM1HS90 in Google Analytics Admin: correct site, retention, no ads features or additional destinations, no automatic sensitive-data collection. Confirm first real consented event in DebugView or Realtime after deployment. Do not install GTM in parallel.
- [ ] **Blocking privacy check (2026-12-27):** the publicly served GTM and GA4 script configurations for the identified destination included enabled automatic user-provided data detection (email, phone, address) and enhanced measurement. Do not enable this tag in production until these settings are reviewed in the correct Google account and unnecessary automatic collection is disabled. Local mocked tests cannot establish actual vendor behavior or receipt.
