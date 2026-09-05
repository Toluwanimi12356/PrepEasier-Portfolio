# Local development setup

## Prerequisites

- Node.js 22 and npm
- A Firebase project with Authentication, Firestore, Storage, and Functions
- Firebase CLI when deploying backend resources

## Install

```bash
npm install
npm --prefix functions install
```

Copy `.env.example` to `.env.local` and `functions/.env.example` to `functions/.env`. Replace placeholders with your own project configuration. Never commit local env files.

## Firebase configuration

1. Enable Email/Password and Google authentication providers.
2. Add `localhost` and the production hostname to authorized domains.
3. Create Firestore and enable Storage and App Check.
4. Review and deploy `firestore.rules`, `storage.rules`, and `firestore.indexes.json`.
5. Configure Functions runtime values and the Resend credential through the deployment environment or secret management.

Profiles use Firebase UIDs as document IDs. Administrator access uses the `isAdmin` profile field and is enforced by rules and backend checks.

## Run and validate

```bash
npm run dev
npm run lint
npm run typecheck
npm run build
npm --prefix functions run build
```

The local URL is `http://localhost:3000`.

## Seed and maintenance tools

The public edition includes only synthetic questions; see [seed instructions](../seed/README.md). Production question banks, private reporting tools, and course PDFs are excluded. Use a dedicated development Firebase project and administrator account. Never import demo data into production.

## Deployment

The Next.js app targets Vercel; Firebase configuration manages Firestore, Storage, and Cloud Functions. Configure public Firebase variables in Vercel and backend-only values in the Functions environment. Validate production builds locally first.

## Troubleshooting

- Missing Firebase variables: confirm `.env.local` and restart Next.js.
- Google sign-in domain error: add the hostname in Authentication settings.
- Permission denied: check the user's profile, role, and deployed rules.
- Missing index: deploy `firestore.indexes.json`.
