# Enterprise architecture
Status: target architecture, not production certification.
Use a modular monolith first: Nuxt/Vue/TypeScript SSR, domain modules with explicit interfaces, separate server-only adapters. Extract services only when operational demand warrants it.
Public marketing: DE/EN localized routes, canonical/hreflang, sitemap, accessible design system, no authentication dependency.
Platform: isolated tenant context derived from verified identity and membership; deny by default; RBAC; tenant-scoped data and storage; audit events; server-side entitlement checks. Never trust tenant IDs supplied by clients.
Modules: document intelligence, data harmonizer, margin intelligence, configurable white-label UI. Separate synthetic demo data from production. Versioned APIs and validated input/output.
Infrastructure: separate development, staging and production; dedicated Modularium database, never reuse LEAFerservice production. Secrets server-only. Billing adapter with signed webhooks and idempotency. No payment activation before approval.
Operations: structured redacted logs, error monitoring, backup restore drills, incident runbook, rate limiting, dependency scanning, accessibility WCAG 2.2 AA target. Define SLOs after load tests.
Delivery gates: reproducible locked dependencies, lint/typecheck/unit/integration/E2E tests, cross-tenant negative tests, security review, preview QA, legal/contact review, approved production release.
