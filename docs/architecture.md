# Architecture

PrepEasier is a Next.js application backed by managed Firebase services and a separate Cloud Functions package.

## Application layers

1. **Presentation:** App Router pages in `app/` compose shared components and Tailwind styles.
2. **Client state:** React contexts expose authentication, profile, and theme state.
3. **Domain and data access:** `lib/` centralizes Firebase setup and application utilities.
4. **Server route:** `app/api/questions/[courseId]/route.ts` verifies a Firebase ID token and returns a randomized, bounded question set.
5. **Backend workflows:** `functions/src/index.ts` contains callable, Firestore-triggered, Auth-triggered, and scheduled functions using the Admin SDK.
6. **Platform policy:** Firestore and Storage rules enforce authorization; indexes support production queries.

## Authentication flow

```text
Credentials or Google sign-in -> Firebase Authentication -> AuthContext
-> Profile subscription at profiles/{uid} -> Onboarding gate / application shell
```

Client guards improve navigation but are not the security boundary. Firebase rules validate ownership or administrator status. Callable functions validate the authenticated request before privileged work.

## Main data flows

**Quiz attempts:** the authenticated client requests a question set, records the completed attempt and review data, and a Firestore trigger updates the user's materialized leaderboard entry.

**Course notes:** students query active metadata and read referenced PDFs. Administrators create metadata and upload or delete files in the controlled `course-notes/` Storage path.

**Email and scheduled work:** Cloud Functions send verification, password-reset, and score email through Resend and remove stale operational records on a schedule.

## Trust boundaries

- Browser input is untrusted; rules and functions validate identity, role, ownership, and allowed fields.
- `NEXT_PUBLIC_*` Firebase web configuration is public app configuration, not an administrative secret. Authentication, App Check, and rules provide access control.
- Maintenance credentials and App Check debug tokens are local-only secrets.
- Firebase Admin credentials come from the Cloud Functions runtime and must never be embedded in source.
