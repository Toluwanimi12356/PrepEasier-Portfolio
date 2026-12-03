# Payment reliability lab

An original, dependency-free executable illustration of uncertain checkout outcomes, independent verification, ownership checks, and repeated notifications. This is **not** PrepEasier's production payment code or an SDK for Korapay.

```sh
node --test payment-lab/coordinator.test.mjs
node payment-lab/demo.mjs
```

Requires Node.js 22+. All orders, amounts, and provider responses are fictional. No environment file, credential, provider account, or network access is needed.

An intent is stable per fictional learner/purchase. Initialization is marked before transport; a lost response cannot initiate a second charge. A notification—even an authenticated one—only requests an independent status query. Amount, currency, and reference must match before access is granted. Concurrent processing is serialized per order.

The lab intentionally uses in-memory state and an injected fake provider. Its process-local locks are not distributed transactions, and restart recovery is not implemented. A real system requires durable storage, atomic access grants, bounded retries, authenticated callbacks, operational reconciliation and reviewed provider-specific contracts. No checkout endpoint, production payload, merchant identifier, or secret is included.
