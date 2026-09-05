"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";

import AppShell from "@/components/AppShell";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/context/ProfileContext";
import { createProfileWithUsername, normalizeUsername } from "@/lib/profile";
import { cuCatalog } from "@/src/data/cuCatalog";
import { db } from "@/lib/firebase";

type CourseOption = {
  label: string;
  value: string;
  collegeName: string;
};

const LEVELS = ["100", "200", "300", "400", "500"] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { profile } = useProfile();
  const [username, setUsername] = useState("");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("100");
  const [courseSearch, setCourseSearch] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    state: "idle" | "checking" | "available" | "taken";
    message: string;
  }>({ state: "idle", message: "" });

  const options = useMemo(() => {
    const flattened: CourseOption[] = [];
    for (const college of cuCatalog) {
      for (const course of college.courses) {
        flattened.push({
          label: course.label,
          value: course.value,
          collegeName: college.collegeName,
        });
      }
    }
    return flattened;
  }, []);

  const filteredCatalog = useMemo(() => {
    const query = courseSearch.trim().toLowerCase();
    if (!query) {
      return cuCatalog;
    }
    return cuCatalog
      .map((college) => ({
        ...college,
        courses: college.courses.filter((course) =>
          course.label.toLowerCase().includes(query)
        ),
      }))
      .filter((college) => college.courses.length > 0);
  }, [courseSearch]);

  useEffect(() => {
    if (profile) {
      router.replace("/dashboard");
    }
  }, [profile, router]);

  useEffect(() => {
    const cleaned = normalizeUsername(username);
    if (!cleaned) {
      setUsernameStatus({ state: "idle", message: "" });
      return;
    }
    setUsernameStatus({ state: "checking", message: "Checking availability..." });
    const handle = window.setTimeout(async () => {
      try {
        const usernameRef = doc(db, "usernames", cleaned);
        const snapshot = await getDoc(usernameRef);
        if (snapshot.exists()) {
          setUsernameStatus({
            state: "taken",
            message: "Username is already taken.",
          });
        } else {
          setUsernameStatus({
            state: "available",
            message: "Username is available.",
          });
        }
      } catch {
        setUsernameStatus({
          state: "idle",
          message: "",
        });
      }
    }, 400);

    return () => window.clearTimeout(handle);
  }, [username]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!user) {
      setError("You must be logged in to complete onboarding.");
      return;
    }
    if (!username.trim()) {
      setError("Please choose a username.");
      return;
    }
    if (!selectedCourse) {
      setError("Please select your course of study.");
      return;
    }

    const course = options.find((option) => option.value === selectedCourse);
    if (!course) {
      setError("Selected course is invalid.");
      return;
    }

    try {
      setLoading(true);
      await createProfileWithUsername({
        uid: user.uid,
        email: user.email ?? "",
        username: username.trim(),
        level,
        college: course.collegeName,
        courseOfStudy: course.label,
      });
      router.push("/dashboard");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Onboarding failed.";
      if (message.toLowerCase().includes("username")) {
        setError("Username is already taken. Please choose another.");
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div>
          <h1 className="text-2xl font-semibold text-ink dark:text-white">
            Complete your PrepEasier profile
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Tell us about your course of study so we can personalize your dashboard.
          </p>
        </div>
        <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Choose a unique username"
              required
            />
            {usernameStatus.state !== "idle" ? (
              <div
                className={[
                  "text-xs font-medium",
                  usernameStatus.state === "taken"
                    ? "text-red-600"
                    : usernameStatus.state === "available"
                      ? "text-emerald-600"
                      : "text-slate-500",
                ].join(" ")}
              >
                {usernameStatus.message}
              </div>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="level">Level</Label>
            <select
              id="level"
              className="h-10 w-full rounded-md border border-vault/20 bg-white px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault dark:border-white/10 dark:bg-slate-900 dark:text-white"
              value={level}
              onChange={(event) => setLevel(event.target.value as (typeof LEVELS)[number])}
            >
              {LEVELS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="course-search">Course of study</Label>
            <Input
              id="course-search"
              value={courseSearch}
              onChange={(event) => setCourseSearch(event.target.value)}
              placeholder="Search courses"
            />
            <select
              id="course"
              className="h-12 w-full rounded-md border border-vault/20 bg-white px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault dark:border-white/10 dark:bg-slate-900 dark:text-white"
              value={selectedCourse}
              onChange={(event) => setSelectedCourse(event.target.value)}
              required
            >
              <option value="" disabled>
                Select your course
              </option>
              {filteredCatalog.map((college) => (
                <optgroup key={college.collegeCode} label={college.collegeName}>
                  {college.courses.map((course) => (
                    <option key={course.value} value={course.value}>
                      {course.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          {error ? (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          ) : null}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Saving profile..." : "Continue to dashboard"}
          </Button>
        </form>
      </AppShell>
    </ProtectedRoute>
  );
}

