# From study workflow to paid product

PrepEasier combines free signed-in learning material with paid assessment practice. The payment integration connects an educational access decision to independently verified provider evidence. It is not simply a checkout button.

## Product boundaries

Students authenticate, complete their learning profile, discover available material, practise timed assessments, and review answers. A paid practice pass adds access to eligible assessment workflows. Notes and slides remain a distinct signed-in learning path. Product coverage, availability, and access expiry are server decisions; the interface explains the current state.

## Architecture

```mermaid
flowchart TD
  Learner[Authenticated learner] --> Interface[Next.js learning interface]
  Interface --> Identity[Firebase Authentication]
  Interface --> Content[Protected learning services]
  Interface --> Order[Trusted checkout service]
  Order --> Provider[Korapay hosted checkout]
  Provider --> Signal[Authenticated provider notification]
  Signal --> Verify[Independent server verification]
  Verify --> Grant[Atomic access decision]
  Grant --> Practice[Eligible assessment workspace]
  Verify --> Recover[Pending state and reconciliation]
```

The browser presents state; it cannot declare settlement or grant access. Hosted checkout keeps payment entry with the provider. The trusted backend handles authorization, order ownership, provider verification, access activation, and recovery.

## Engineering decisions

**A redirect is a navigation event.** Returning to the application does not prove a payment completed. The backend verifies the authoritative provider result before changing access.

**Unknown outcomes need recovery.** An initialization timeout may follow a successful provider request. Blindly creating another charge could duplicate a purchase. Stable intent handling and status recovery are safer than treating every timeout as failure.

**Repeated events are normal.** Provider notifications, retries, workers, and manual status checks can overlap. The implementation uses trusted state transitions and transactional updates to prevent repeated access activation.

**Access has an owner and a scope.** A payment must match the intended purchase and beneficiary. A third-party payer does not become the student receiving assessment access. Later profile edits must not silently restart or extend a purchased entitlement.

**Commercial and learning concerns remain separate.** Authentication, onboarding, support, payment recovery, and free-note access remain useful outside the paid assessment workspace. Closing new checkout should preserve recovery for existing purchases.

## Interface evidence

The following are actual product components rendered locally with mocked services. The learner, course, questions, and displayed price label are fictional or redacted. No live provider or production backend was contacted. These captures demonstrate interface design, not a real transaction.

![Actual checkout component with synthetic services and redacted price](screenshots/checkout-desktop.png)

<details><summary>Mobile checkout</summary>

<img src="screenshots/checkout-mobile.png" alt="Synthetic mobile checkout interface" width="390" />

</details>

## What is verified

| Milestone | Evidence and limitation |
| --- | --- |
| Assessment product implemented | Source review confirms authentication, learning profiles, quizzes, answer review, notes, history, and role-aware administration. |
| Korapay integration implemented | Reviewed server-only provider adapter, domain validation, order/verification logic, transactional access updates, and recovery tests. |
| Public checkout rollout recorded, 27 November 2026 | The internal rollout record reports completed runtime read-back checks. This is historical release evidence, not a fresh production configuration audit. |
| Successful live purchase | Owner-confirmed historical acceptance, also referenced in the later payment readiness report. Financial records were not accessed for this case study. |
| Subsequent payment-readiness verification, 28 November 2026 | Historical report records 100 unit and 94 emulator checks across multiple application areas. Those are historical mixed-suite counts, not results from this showcase run or payment-only counts. |
| Public reliability demonstration | New independently written mock-provider lab runs locally with automated tests; it is separate from production source. |

No revenue, active-user total, conversion rate, transaction volume, uptime, or performance outcome is claimed. Local and historical evidence is labelled to avoid implying an independent financial audit. Current provider availability and every live payment path were not tested in this portfolio task.

## Run the original demonstration

```sh
node --test payment-lab/coordinator.test.mjs
node payment-lab/demo.mjs
```

The [payment reliability lab](../payment-lab/README.md) covers ownership, concurrent initialization, lost responses, delayed confirmation, mismatched amounts/currencies/references, forged signals, and repeated activation attempts. It has no credentials or external I/O. Its in-memory storage is deliberately unsuitable for production and does not claim distributed exactly-once delivery.

## Public disclosure boundary

This document does not include production source, merchant identifiers, provider credentials, callback endpoints, live payloads, financial records, user information, operational switches, or internal infrastructure identifiers. Private evidence stays outside the public repository. The existing public application remains an earlier synthetic-data edition; publishing this case study does not update it to production payment functionality.
