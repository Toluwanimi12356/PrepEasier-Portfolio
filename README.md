![PrepEasier engineering case study](docs/assets/banner.svg)

# PrepEasier

**An education product built from learning workflow to verified paid access.**

PrepEasier brings course discovery, signed-in study material, timed assessment practice, answer review, and learning history into a responsive university study workspace. Its recent monetization uses **Korapay hosted checkout** with trusted server verification and assessment-access decisions.

[Payment engineering case study](docs/monetization-case-study.md) · [Run the original reliability lab](payment-lab/README.md) · [Developer portfolio](https://toluwanimi-sowunmi.vercel.app/)

**Role:** Toluwanimi Sowunmi — product interface design and full-stack engineering. The public source here is an earlier synthetic-data edition. The current private product is described through sanitized documentation and interface captures; its source and payment implementation are not copied into this repository.

### A connected learning experience

Students authenticate, complete a learning profile, find relevant courses, read published notes, practise timed questions, and review their answers. Paid assessment access is a distinct product workflow: server-verified payment outcomes connect to the correct learner and eligible practice scope. A browser redirect cannot activate access.

- Email/password and Google sign-in, verification and recovery workflows.
- Academic onboarding and protected, role-aware navigation.
- Course-specific practice, timed quizzes, scoring, answer review, and attempt history.
- Signed-in notes and PDF learning material, with administrative content workflows.
- Responsive interfaces with loading, empty, recovery, and error states.
- Trusted payment verification, ownership checks, repeated-event handling, and reconciliation in the reviewed private implementation.

### Actual interface, fictional data

These are current product components rendered in an isolated local harness. The learner, questions, course, and services are fictional; the payment amount label is redacted. No live backend, checkout, or provider request was used. The private fixture source and compiled bundles are excluded from this repository.

![Actual practice workspace using original synthetic questions](docs/screenshots/practice-desktop.png)

<details><summary>Mobile practice workspace</summary>

<img src="docs/screenshots/practice-mobile.png" alt="Actual mobile practice component with fictional questions" width="390" />

</details>

### Architecture

```mermaid
flowchart LR
  Learner[Student interface] --> Web[Next.js and React]
  Web --> Auth[Firebase Authentication]
  Web --> Learning[Trusted learning services]
  Learning --> Data[Firestore]
  Learning --> Notes[Protected PDF delivery]
  Notes --> Storage[Firebase Storage]
  Web --> Checkout[Trusted checkout service]
  Checkout --> Kora[Korapay hosted checkout]
  Kora --> Verification[Server verification and reconciliation]
  Verification --> Access[Assessment access decision]
  Access --> Learning
```

| Area | Reviewed implementation |
| --- | --- |
| Web | Next.js App Router, React, TypeScript, responsive Tailwind/CSS interfaces |
| Identity | Firebase Authentication, profile onboarding, role-aware workflows |
| Backend | Trusted Cloud Functions and server routes, typed validation and domain logic |
| Data and media | Firestore, Firebase Storage, protected learning-material delivery |
| Payments | Server-only Korapay integration, verification, transaction-coordinated access and recovery |
| Quality | Pure domain tests, Firebase emulator tests, browser checks, isolated release validation |

### Engineering decisions

**Separate content from presentation.** Typed learning contracts and server-owned answer/scoring logic let the interface explain progress without becoming the authority for results or access.

**Preserve useful recovery states.** Pending payments, interrupted sessions, unavailable material, and saved quiz state are meaningful product states. They require explicit next actions rather than generic success messages.

**Protect the boundary between payment and access.** Provider evidence must be checked independently. Ownership, purchase scope, repeated notifications, and concurrent transitions belong on the server.

**Keep the public edition honest.** This source snapshot remains separate from the current private product. The original lab illustrates reliability principles with an injected fake provider; it is not a drop-in production adapter.

### Product milestones, with evidence levels

| Milestone | Evidence |
| --- | --- |
| University study and assessment workflows | Confirmed by code review and public edition. |
| Korapay monetization implementation | Confirmed by private server/domain/test source review. |
| Public checkout rollout, 27 November 2026 | Recorded historical rollout and read-back evidence. |
| Successful live purchase | Owner-confirmed historical acceptance; financial records were not inspected for this case study. |
| Subsequent payment-readiness checks | Historical 28 November report records mixed application unit/emulator verification; see the case study for scope and limits. |
| Executable public reliability example | Twelve new tests cover ownership, response loss, concurrent initialization, delayed confirmation, forged signals, and duplicate activation attempts. |

No revenue, conversion, active-user, transaction-volume, or uptime claim is made. This task did not charge a customer or certify current provider availability.

### Run the public work

The reliability lab needs only Node.js 22+:

```sh
node --test payment-lab/coordinator.test.mjs
node payment-lab/demo.mjs
```

For the existing synthetic-data application, follow [setup](docs/setup.md), [public-edition boundaries](docs/public-edition.md), and the [preserved application README](docs/public-edition-setup.md). Use an independently configured development Firebase project. Never configure this public checkout as the production application or copy live environment files into it. The lab itself requires no environment values or external connection.

### Explore the source

- `app/`: public-edition routes and server boundaries.
- `components/`, `context/`, `lib/`: public-edition interface, session state and adapters.
- `functions/`: earlier public-edition backend, separate from current private payment code.
- `payment-lab/`: original, tested fake-provider demonstration.
- `docs/`: architecture, setup, sanitized case study, and synthetic captures.

### Privacy and rights

No production credentials, student records, question banks, financial records, signed content URLs, merchant identifiers, private callback endpoints, or current proprietary source are included in this update. Synthetic questions are original software-engineering examples. Third-party dependencies retain their own licenses; this case study grants no rights to the private product or its protected learning material.
