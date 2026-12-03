# PrepEasier

**Full-stack EdTech platform for structured university assessment preparation.**

[View the live production application](https://www.prepeasier.com)

This is the public portfolio edition of PrepEasier. It contains application source and synthetic sample questions, without production question banks, student records, credentials, or the production repository's Git history. Use your own development Firebase project to run it.

PrepEasier helps Covenant University students prepare for TMC and DLD assessments through course-specific question banks, randomized timed quizzes, detailed answer review, study notes, progress history, and competitive leaderboards.

## Engineering at a glance

- Built with **Next.js 16**, **React 19**, **TypeScript**, and **Tailwind CSS**.
- Uses **Firebase Authentication** with protected routes, onboarding, and role-based administrator workflows.
- Persists application data in **Cloud Firestore** and PDF course material in **Firebase Storage**.
- Delivers randomized question sets through an authenticated **Next.js server route** backed by the Firestore REST API.
- Runs trusted leaderboard, email, rate-limiting, and scheduled workflows with **Firebase Cloud Functions**.
- Protects backend resources with **Firebase Security Rules** and supports **Firebase App Check**.
- Uses a real-time Firestore subscription to keep the authenticated student profile synchronized across the application.
- Deploys the web application to production with **Vercel** and validates changes through **GitHub Actions**.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS |
| Identity and data | Firebase Authentication, Cloud Firestore, Firebase Storage |
| Backend | Next.js route handlers, Firebase Cloud Functions, Firebase Admin SDK, Resend |
| Security | Firebase App Check, Firestore Rules, Storage Rules, server-side rate limiting |
| Operations | Vercel, Vercel Analytics, GitHub Actions, ESLint |

## Overview

PrepEasier brings lecture material, question banks, and practice workflows into one responsive application. Students create an account, complete academic onboarding, choose a supported course, take randomized assessments, review their answers, and track results over time.

Firebase Authentication manages identity. Firestore persists profiles, questions, attempts, answer reviews, notes metadata, feedback, and rankings. Firebase Cloud Functions handle trusted workflows such as leaderboard updates, scheduled cleanup, and email notifications.

## Key features

- Email/password and Google authentication, email verification, and password reset
- Protected routes with profile onboarding and role-aware admin navigation
- Course-specific TMC and DLD question banks with multiple assessment formats
- Randomized timed quizzes, automatic scoring, and detailed answer review
- Persistent attempt history, dashboard summaries, and per-course leaderboards
- PDF study notes with administrator-managed uploads
- Admin tools for questions, notes, and feedback review
- Responsive light/dark interface with loading and error states
- Firebase App Check support, security rules, rate limiting, and production headers
- Vercel Analytics

## Architecture

```text
Browser / Next.js UI
        |
        +--> Firebase Authentication --> protected application routes
        +--> Cloud Firestore ---------> profiles, questions, attempts, notes,
        |                              feedback and rankings
        +--> Firebase Storage --------> PDF course notes
        +--> Cloud Functions ---------> trusted mutations, email, scheduled jobs,
                                       rate limiting, and leaderboard updates
```

The browser uses Firebase client SDKs for authenticated, rules-protected operations. A Next.js route handler provides authenticated randomized question delivery. Privileged and event-driven workflows run in Cloud Functions with the Firebase Admin SDK. See [the architecture guide](../docs/architecture.md).

## Project structure

```text
PrepEasier/
|-- app/                    # App Router pages and route handlers
|-- components/             # Shared layout, navigation, and UI
|-- context/                # Authentication, profile, and theme providers
|-- functions/              # Firebase Cloud Functions project
|-- lib/                    # Firebase clients and domain utilities
|-- public/                 # Public icons and brand assets
|-- scripts/                # Import, reporting, and maintenance tools
|-- seed/                   # Question and note seed data
|-- src/data/               # University course catalogue
|-- docs/                   # Architecture and setup documentation
|-- firebase.json           # Firebase service configuration
|-- firestore.rules         # Firestore authorization rules
|-- storage.rules           # Storage authorization rules
`-- package.json
```

## Authentication and authorization

Firebase Authentication supports email/password and Google sign-in. Shared React contexts expose the session and profile. Protected pages redirect unauthenticated visitors, while Firestore and Storage rules enforce access independently of the UI. Administrator capabilities come from the authenticated profile and are verified by backend rules or callable functions.

## Database

The active application uses Firestore entities including `profiles`, `usernames`, `questions`, `attempts`, `attemptAnswers`, `courseNotes`, `reviews`, and `leaderboards`. Leaderboard entries are stored in course-specific subcollections. Rules restrict personal data to its owner and content management to administrators.

## Application flow

```text
Sign up / sign in -> Complete profile -> Choose course and practice mode
-> Complete timed assessment -> Store score and review
-> View history, progress, and leaderboard position
```

## Local installation

Requirements: Node.js 22 and npm.

```bash
git clone https://github.com/Toluwanimi12356/PrepEasier-Portfolio.git
cd PrepEasier-Portfolio
npm install
copy .env.example .env.local
npm --prefix functions install
copy functions\.env.example functions\.env
npm run dev
```

Open `http://localhost:3000`. Use `cp` instead of `copy` on macOS or Linux. Detailed Firebase setup is in [docs/setup.md](../docs/setup.md).

## Environment variables

The root app uses `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_ALLOWED_EMAIL_DOMAIN`, the six standard `NEXT_PUBLIC_FIREBASE_*` web configuration fields, and optional App Check site-key/debug-token fields. Maintenance scripts additionally use `FIREBASE_IMPORT_EMAIL` and `FIREBASE_IMPORT_PASSWORD`.

Cloud Functions use `APP_URL`, `AUTH_ACTION_URL`, `RESEND_FROM`, `EXAM_START_DATE`, and `EXAM_END_DATE`. Copy the example files and keep actual values outside source control.

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js locally |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript without emitting files |
| `npm run import:questions -- --course=COURSE_ID` | Validate and import questions |
| `npm run backfill:leaderboards` | Recompute rankings from attempts |
| `npm run harden:distractors` | Audit stored MCQ distractors |
| `npm --prefix functions run build` | Compile Cloud Functions |

Operational scripts can alter production data. Review arguments and use a least-privileged maintenance account.

## Screenshots

No screenshots are currently committed. Add current production captures using the filenames below; image links will be added only after the files exist.

| View | Expected file | Status |
| --- | --- | --- |
| Landing page | `docs/screenshots/landing-page.png` | Missing |
| Student dashboard | `docs/screenshots/dashboard.png` | Missing |
| Quiz interface | `docs/screenshots/quiz.png` | Missing |
| Leaderboard | `docs/screenshots/leaderboard.png` | Missing |

A Real-Time Quiz Battle screenshot is intentionally excluded because Battle Room is not an active PrepEasier feature.

## Engineering highlights

- Separates UI, application contexts, domain utilities, route handlers, and serverless workflows.
- Enforces authorization through Firebase rules as well as client route guards.
- Supports multiple question schemas, randomized delivery, timing, answer persistence, and rankings.
- Uses backend triggers and callable functions for trusted application workflows.
- Includes App Check integration, security headers, responsive states, and maintenance tooling.

## Engineering decisions

- Firebase supplies managed identity, real-time state, persistence, storage, and event-driven functions.
- An authenticated Next.js route serves randomized question sets. Current Firestore rules also permit authenticated question reads; answer keys are not confidential to signed-in users.
- Backend functions materialize rankings from completed attempts. Scores are currently calculated by the client; server-side grading and stricter attempt validation are future integrity improvements.
- Administrative scripts remain separate from runtime code and require explicit local credentials.

## Future improvements

- Add unit and integration coverage for scoring and question normalization.
- Add Firebase Emulator Suite tests for Firestore and Storage rules.
- Evaluate server-verifiable session middleware for sensitive routes.
- Add structured production error monitoring and performance budgets.
- Replace maintenance-user passwords with short-lived administrative credentials.

## Author

**Toluwanimi Sowunmi**  
Full Stack Developer

- [GitHub](https://github.com/Toluwanimi12356)
- [PrepEasier](https://www.prepeasier.com)

## License

No open-source license is currently granted. Public visibility would allow source viewing, but would not automatically permit reuse, modification, or redistribution.

## System overview

```mermaid
flowchart LR
  Student[Student interface] --> Auth[Firebase Authentication]
  Student --> Web[Next.js server routes]
  Web --> DB[Firestore]
  Student --> Trusted[Cloud Functions]
  Trusted --> DB
  Student --> Notes[Firebase Storage]
```

The public edition is a separate demonstration snapshot. Current production features may differ. See [architecture](../docs/architecture.md) and [public edition boundaries](../docs/public-edition.md) before adapting it. Production records and question banks are excluded from this portfolio workflow.
