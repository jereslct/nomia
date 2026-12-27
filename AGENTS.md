# Security architecture

- Keep authorization helpers in `app_private`; authorize every privileged operation by organization, not a global role alone, to isolate tenants.
- Route HR binary uploads through the authenticated validating upload function; client validation is only an early error, never the security boundary.
- Verified attendance uses a service-only atomic database operation after HMAC validation; preserve manual administrative attendance separately.
- Use service-only shared quotas and restricted audit events for sensitive operations; never store document contents, passwords or tokens in events.
- Keep the existing declarative BrowserRouter API on patched React Router 7; this closes advisories without changing routing architecture.
- Use patched Vite 6 and Vitest 4 with the existing React/Tailwind SPA structure; the upgrades close development-tool advisories without changing the application framework.
