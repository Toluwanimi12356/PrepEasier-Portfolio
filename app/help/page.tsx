"use client";

import Link from "next/link";
import { useState } from "react";
import { httpsCallable } from "firebase/functions";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/context/ProfileContext";
import { AppIconTile, type AppIconName } from "@/components/AppIcon";
import { functions } from "@/lib/firebase";

const SUPPORT_EMAIL = "support@prepeasier.com";

const quickActions = [
  {
    title: "Review an attempt",
    description: "Open a completed session and check missed answers.",
    href: "/attempts",
    icon: "attempts",
  },
  {
    title: "Start practice",
    description: "Go to courses and begin a fresh timed quiz.",
    href: "/courses",
    icon: "plus",
  },
  {
    title: "Read notes",
    description: "Open lecture slides from the course notes section.",
    href: "/courses",
    icon: "notes",
  },
  {
    title: "Update settings",
    description: "Manage theme, account details, and session options.",
    href: "/settings",
    icon: "settings",
  },
  {
    title: "Admin reviews",
    description: "Review user feedback and support notes.",
    href: "/admin/reviews",
    icon: "reviews",
  },
] satisfies Array<{ title: string; description: string; href: string; icon: AppIconName }>;

const faqs = [
  {
    question: "Where are the courses and notes?",
    answer:
      "Open Courses to choose a TMC or DLD course. Each course card has Start practice for quizzes and Notes / Slides for lecture PDFs.",
  },
  {
    question: "How do I read lecture slides?",
    answer:
      "Open Courses, choose Notes / Slides for your course, then select Read Now on any lecture. Large PDFs may take a few seconds to load.",
  },
  {
    question: "Can I download notes?",
    answer:
      "Yes. Open a lecture with Read Now, then use the Download button on the reader page to open or save the PDF.",
  },
  {
    question: "Are my attempts safe?",
    answer:
      "Yes. Your account, profile, attempts, scores, and answer reviews are kept in your history.",
  },
  {
    question: "How do I review missed answers?",
    answer:
      "Open Attempt History, choose any completed attempt, then use the review page to inspect your answers.",
  },
  {
    question: "How do I reset my password?",
    answer:
      "Open Settings and use Password Reset. A recovery link will be sent to your account email.",
  },
  {
    question: "Why is Google sign-in not working locally?",
    answer:
      "Firebase only allows Google sign-in from authorized domains. Add localhost or 127.0.0.1 in Firebase Authentication settings for local testing.",
  },
];

function StatusPill({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-emerald-300/40 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
      {children}
    </span>
  );
}

export default function HelpPage() {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const visibleQuickActions = quickActions.filter((action) => {
    if (action.href.startsWith("/admin")) {
      return Boolean(profile?.isAdmin);
    }
    return true;
  });

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmitReview = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!user) {
      setSubmitError("Please log in first to submit feedback.");
      return;
    }

    const trimmed = message.trim();
    if (trimmed.length < 10) {
      setSubmitError("Please write at least 10 characters.");
      return;
    }
    if (trimmed.length > 500) {
      setSubmitError("Please keep your feedback under 500 characters.");
      return;
    }

    try {
      setSubmitting(true);
      const submitReview = httpsCallable(functions, "submitReview");
      await submitReview({ rating, message: trimmed });
      setMessage("");
      setRating(5);
      setSubmitSuccess("Feedback submitted. Thanks for helping improve PrepEasier.");
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unable to submit feedback.";
      setSubmitError(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="pv-reveal flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">
                Help & Support
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Quick answers, app status, and ways to report issues.
              </p>
            </div>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="rounded-full border border-vault/20 px-4 py-2 text-sm font-semibold text-vault transition hover:-translate-y-0.5 hover:bg-vault/10 dark:border-white/10 dark:text-vaultLight dark:hover:bg-white/10"
            >
              Email support
            </a>
          </div>

          <div className="mt-6 rounded-3xl border border-cyan-300/25 bg-cyan-50/70 p-5 shadow-sm dark:border-cyan-300/15 dark:bg-cyan-300/[0.045]">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="text-lg font-semibold text-ink dark:text-white">App status</div>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Courses, timed practice, lecture notes, attempts, and leaderboards are available.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusPill>Courses live</StatusPill>
                <StatusPill>Notes live</StatusPill>
                <StatusPill>Attempts live</StatusPill>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {visibleQuickActions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="group rounded-2xl border border-vault/10 bg-white/85 p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-vault/25 hover:shadow-lg dark:border-white/10 dark:bg-slate-900/75 dark:hover:border-white/20"
              >
                <div className="flex items-start gap-3">
                  <AppIconTile name={action.icon} tone={action.href.startsWith("/admin") ? "amber" : "vault"} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink dark:text-white">{action.title}</div>
                    <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{action.description}</p>
                  </div>
                </div>
                <div className="mt-4 text-xs font-semibold text-vault transition group-hover:translate-x-1 dark:text-vaultLight">
                  Open
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-6 grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
            <div className="rounded-3xl border border-vault/10 bg-white/85 p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/75">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">FAQs</div>
              <div className="mt-4 grid gap-3">
                {faqs.map((faq) => (
                  <div
                    key={faq.question}
                    className="rounded-2xl border border-vault/10 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-slate-950/35"
                  >
                    <div className="text-sm font-semibold text-ink dark:text-white">{faq.question}</div>
                    <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{faq.answer}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-3xl border border-vault/10 bg-white/85 p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/75">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Contact</div>
                <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Email support for account issues, question errors, or course-question concerns.
                </p>
                <div className="mt-4 rounded-2xl border border-vault/10 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-slate-950/35">
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="block truncate text-sm font-semibold text-ink hover:text-vault dark:text-white dark:hover:text-vaultLight"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="rounded-full border border-vault/20 px-3 py-1.5 text-xs font-semibold text-vault transition hover:bg-vault/10 dark:border-white/10 dark:text-vaultLight dark:hover:bg-white/10"
                      onClick={handleCopyEmail}
                    >
                      {copied ? "Copied" : "Copy email"}
                    </button>
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="rounded-full bg-vault px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-vault/90 dark:bg-vaultLight dark:text-slate-950"
                    >
                      Send email
                    </a>
                  </div>
                </div>
                <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  We typically respond within 24 hours on weekdays.
                </div>
              </div>

              <div className="rounded-3xl border border-vault/10 bg-white/85 p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/75">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Report issue</div>
                <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  If a question has a wrong answer or typo, include the course code and screenshot when you email support.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-3xl border border-vault/10 bg-white/85 p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/75">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Share feedback</div>
                <h2 className="mt-2 text-lg font-semibold text-ink dark:text-white">Help improve PrepEasier</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Tell us what feels confusing, slow, broken, or useful.
                </p>
              </div>
              <span className="rounded-full border border-vault/10 px-3 py-1 text-xs font-semibold text-slate-500 dark:border-white/10">
                {message.length}/500
              </span>
            </div>

            <form className="mt-5 space-y-4" onSubmit={handleSubmitReview}>
              <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Rating
                  </label>
                  <select
                    className="w-full rounded-xl border border-vault/10 bg-white px-3 py-3 text-sm font-semibold text-ink outline-none transition focus:border-vault/40 dark:border-white/10 dark:bg-slate-950/40 dark:text-white"
                    value={rating}
                    onChange={(event) => setRating(Number(event.target.value))}
                  >
                    <option value={5}>5 - Excellent</option>
                    <option value={4}>4 - Good</option>
                    <option value={3}>3 - Okay</option>
                    <option value={2}>2 - Needs work</option>
                    <option value={1}>1 - Poor</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Feedback
                  </label>
                  <textarea
                    className="min-h-32 w-full rounded-2xl border border-vault/10 bg-white px-4 py-3 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-vault/40 dark:border-white/10 dark:bg-slate-950/40 dark:text-white"
                    placeholder="Example: The review page is clear, but the course cards need more detail."
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    maxLength={500}
                  />
                </div>
              </div>

              {submitError ? (
                <div className="rounded-xl border border-rose-300/40 bg-rose-400/10 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {submitError}
                </div>
              ) : null}
              {submitSuccess ? (
                <div className="rounded-xl border border-emerald-300/40 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {submitSuccess}
                </div>
              ) : null}

              <button
                type="submit"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-vault px-5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-vault/90 disabled:pointer-events-none disabled:opacity-60 dark:bg-vaultLight dark:text-slate-950 dark:hover:bg-cyan-200 sm:w-auto"
                disabled={submitting}
              >
                {submitting ? "Submitting..." : "Submit feedback"}
              </button>
            </form>
          </div>
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
