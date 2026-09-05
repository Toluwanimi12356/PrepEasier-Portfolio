# Public portfolio edition

This independent source snapshot demonstrates PrepEasier's engineering. It is not a clone or fork of the production Git repository and contains no production Git objects.

Excluded from this snapshot: full question banks and course-note metadata, environment values, production Firebase CLI project binding, local backups, extracted lectures, account lookup/reporting/deletion scripts, unused brand archives, and the unrelated GitHub profile draft.

Real screenshots are still needed. Capture the landing page and use a synthetic demo account for dashboard, quiz, and leaderboard captures. Do not expose student details or production question content. Battle Room is not an active feature and has no screenshot requirement.

The existing application implementation is preserved. In particular, authenticated users can read question documents, and attempts contain client-calculated scores. Treat this as a practice application, not a tamper-resistant examination service. Server-side grading and tighter rules need separate implementation and tests.

The previous review found dependency advisories in the separate Functions package. That package has not been upgraded as part of this source export. Review its audit and test upgrades before deploying.

No screenshots have been fabricated and no open-source license has been added.
