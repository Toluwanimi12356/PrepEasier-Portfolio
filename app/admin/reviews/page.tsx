"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, getDocs, orderBy, query, Timestamp } from "firebase/firestore";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/context/ProfileContext";
import { db } from "@/lib/firebase";
import { cn } from "@/lib/utils";

type ReviewRow = {
  id: string;
  userId: string;
  username: string;
  rating: number;
  message: string;
  createdAt?: Timestamp;
};

type SortMode = "newest" | "oldest" | "highest" | "lowest";

function ratingTone(rating: number) {
  if (rating >= 5) {
    return "border-emerald-300/40 bg-emerald-400/10 text-emerald-700 dark:text-emerald-300";
  }
  if (rating >= 4) {
    return "border-cyan-300/40 bg-cyan-400/10 text-cyan-700 dark:text-cyan-300";
  }
  if (rating >= 3) {
    return "border-amber-300/40 bg-amber-400/10 text-amber-700 dark:text-amber-300";
  }
  return "border-rose-300/40 bg-rose-400/10 text-rose-700 dark:text-rose-300";
}

function sentimentLabel(rating: number) {
  if (rating >= 5) return "Excellent";
  if (rating >= 4) return "Positive";
  if (rating >= 3) return "Needs attention";
  return "Critical";
}

function formatDate(value?: Timestamp) {
  const ms = value?.toMillis?.();
  if (!ms) {
    return "-";
  }
  return new Date(ms).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getTime(value?: Timestamp) {
  return value?.toMillis?.() ?? 0;
}

export default function AdminReviewsPage() {
  const { profile } = useProfile();
  const isAdmin = Boolean(profile?.isAdmin);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ratingFilter, setRatingFilter] = useState<"ALL" | string>("ALL");
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    const fetchReviews = async () => {
      setLoading(true);
      setError(null);
      const reviewsRef = collection(db, "reviews");
      const q = query(reviewsRef, orderBy("createdAt", "desc"));
      const snapshot = await getDocs(q);
      const rows = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<ReviewRow, "id">),
      }));
      setReviews(rows);
      setLoading(false);
    };

    fetchReviews().catch(() => {
      setError("Unable to load reviews.");
      setLoading(false);
    });
  }, [isAdmin]);

  const averageRating = useMemo(() => {
    if (!reviews.length) {
      return 0;
    }
    const total = reviews.reduce((sum, row) => sum + (row.rating || 0), 0);
    return Math.round((total / reviews.length) * 10) / 10;
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const term = search.trim().toLowerCase();
    return reviews
      .filter((review) => ratingFilter === "ALL" || String(review.rating) === ratingFilter)
      .filter((review) => {
        if (!term) return true;
        return (
          (review.username ?? "").toLowerCase().includes(term) ||
          (review.message ?? "").toLowerCase().includes(term) ||
          (review.userId ?? "").toLowerCase().includes(term)
        );
      })
      .sort((a, b) => {
        if (sortMode === "oldest") return getTime(a.createdAt) - getTime(b.createdAt);
        if (sortMode === "highest") return (b.rating ?? 0) - (a.rating ?? 0);
        if (sortMode === "lowest") return (a.rating ?? 0) - (b.rating ?? 0);
        return getTime(b.createdAt) - getTime(a.createdAt);
      });
  }, [reviews, ratingFilter, search, sortMode]);

  const stats = useMemo(() => {
    const fiveStar = reviews.filter((review) => review.rating === 5).length;
    const needsAttention = reviews.filter((review) => review.rating <= 3).length;
    const mostRecent = [...reviews].sort((a, b) => getTime(b.createdAt) - getTime(a.createdAt))[0];
    return {
      total: reviews.length,
      average: averageRating,
      fiveStar,
      needsAttention,
      mostRecent: mostRecent ? formatDate(mostRecent.createdAt) : "-",
    };
  }, [reviews, averageRating]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  };

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">Feedback Inbox</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Review user feedback and prioritize issues from the Help page.
              </p>
            </div>
            <div className="rounded-full border border-amber-300/40 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold uppercase text-amber-700 dark:text-amber-300">
              Admin reviews
            </div>
          </div>

          {!isAdmin ? (
            <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              Admin access required.
            </div>
          ) : loading ? (
            <div className="mt-6 space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : error ? (
            <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: "Total reviews", value: stats.total, helper: "Submitted feedback" },
                  { label: "Average rating", value: `${stats.average}/5`, helper: "Overall sentiment" },
                  { label: "5-star reviews", value: stats.fiveStar, helper: "Strong positive signals" },
                  { label: "Needs attention", value: stats.needsAttention, helper: "Rating 3 or below" },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-vault/10 bg-white/85 p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/75"
                  >
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{stat.label}</div>
                    <div className="mt-2 text-2xl font-semibold text-ink dark:text-white">{stat.value}</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{stat.helper}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-3xl border border-vault/10 bg-white/85 p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/75">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-ink dark:text-white">Triage controls</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Most recent: {stats.mostRecent}
                    </div>
                  </div>
                  <span className="rounded-full border border-vault/10 px-3 py-2 text-xs font-semibold text-slate-500 dark:border-white/10">
                    {filteredReviews.length} visible
                  </span>
                </div>
                <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_180px_180px]">
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search username, message, or user ID"
                    className="rounded-xl py-6"
                  />
                  <select
                    className="rounded-xl border border-vault/10 bg-white px-3 py-3 text-sm font-semibold text-ink outline-none transition focus:border-vault/40 dark:border-white/10 dark:bg-slate-950/40 dark:text-white"
                    value={ratingFilter}
                    onChange={(event) => setRatingFilter(event.target.value)}
                  >
                    <option value="ALL">All ratings</option>
                    <option value="5">5 stars</option>
                    <option value="4">4 stars</option>
                    <option value="3">3 stars</option>
                    <option value="2">2 stars</option>
                    <option value="1">1 star</option>
                  </select>
                  <select
                    className="rounded-xl border border-vault/10 bg-white px-3 py-3 text-sm font-semibold text-ink outline-none transition focus:border-vault/40 dark:border-white/10 dark:bg-slate-950/40 dark:text-white"
                    value={sortMode}
                    onChange={(event) => setSortMode(event.target.value as SortMode)}
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="highest">Highest rating</option>
                    <option value="lowest">Lowest rating</option>
                  </select>
                </div>
              </div>

              {reviews.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-vault/20 bg-white/70 p-8 text-center dark:border-white/10 dark:bg-slate-900/60">
                  <div className="text-lg font-semibold text-ink dark:text-white">No feedback yet</div>
                  <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600 dark:text-slate-300">
                    Reviews submitted from the Help page will appear here.
                  </p>
                </div>
              ) : filteredReviews.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-vault/20 bg-white/70 p-8 text-center dark:border-white/10 dark:bg-slate-900/60">
                  <div className="text-lg font-semibold text-ink dark:text-white">No matching reviews</div>
                  <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600 dark:text-slate-300">
                    Clear the search or change the rating filter to see more feedback.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredReviews.map((review) => {
                    const copyUserKey = `${review.id}:user`;
                    const copyMessageKey = `${review.id}:message`;
                    const needsAttention = review.rating <= 3;
                    return (
                      <div
                        key={review.id}
                        className={cn(
                          "rounded-2xl border bg-white/85 p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg dark:bg-slate-900/80",
                          needsAttention
                            ? "border-amber-300/35 dark:border-amber-300/20"
                            : "border-vault/10 dark:border-white/10"
                        )}
                      >
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="text-base font-semibold text-ink dark:text-white">@{review.username}</div>
                              <span className={cn("rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase", ratingTone(review.rating))}>
                                {sentimentLabel(review.rating)}
                              </span>
                              <span className={cn("rounded-full border px-2.5 py-1 text-xs font-semibold", ratingTone(review.rating))}>
                                {"★".repeat(Math.max(1, Math.min(5, review.rating)))} {review.rating}/5
                              </span>
                            </div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{formatDate(review.createdAt)}</div>
                            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-200">
                              {review.message}
                            </p>
                            <div className="mt-4 rounded-xl border border-vault/10 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-slate-950/35">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">User ID</div>
                              <div className="mt-1 break-all text-xs text-slate-600 dark:text-slate-300">{review.userId}</div>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2 lg:w-36 lg:flex-col">
                            <button
                              type="button"
                              className="rounded-full border border-vault/20 px-3 py-2 text-xs font-semibold text-vault transition hover:bg-vault/10 dark:border-white/10 dark:text-vaultLight dark:hover:bg-white/10"
                              onClick={() => handleCopy(copyUserKey, review.userId)}
                            >
                              {copied === copyUserKey ? "Copied" : "Copy user ID"}
                            </button>
                            <button
                              type="button"
                              className="rounded-full border border-vault/20 px-3 py-2 text-xs font-semibold text-vault transition hover:bg-vault/10 dark:border-white/10 dark:text-vaultLight dark:hover:bg-white/10"
                              onClick={() => handleCopy(copyMessageKey, review.message)}
                            >
                              {copied === copyMessageKey ? "Copied" : "Copy message"}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
