---
'slf-sentry': patch
---

Create the Sentry handler once per `createSlfSentryDebugDriver` call and reuse it for subsequent log events.
