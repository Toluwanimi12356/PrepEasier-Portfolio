"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";

import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import ThemeToggle from "@/components/ThemeToggle";

export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();

  const appRoutes = [
    "/dashboard",
    "/courses",
    "/attempts",
    "/leaderboard",
    "/profile",
    "/settings",
    "/help",
    "/admin",
    "/battle",
    "/quiz",
    "/onboarding",
  ];

  if (appRoutes.some((route) => pathname.startsWith(route))) {
    return null;
  }

  const isLoginPage = pathname === "/auth/login" || pathname === "/login";
  const isSignupPage = pathname === "/auth/signup" || pathname === "/signup";

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  return (
    <nav className="w-full border-b border-vault/10 bg-white/80 backdrop-blur dark:border-white/10 dark:bg-slate-900/80">
      <div className="container-wide flex min-h-16 items-center justify-between gap-2 py-2">
        <Link href="/" className="inline-flex min-w-0 items-center gap-2 text-base font-semibold text-vault dark:text-vaultLight min-[380px]:text-lg">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-950/90 p-0.5 dark:bg-slate-900">
            <Image
              src="/brand/p-mark-512.png"
              alt="PrepEasier"
              width={512}
              height={512}
              className="h-full w-full rounded object-cover"
            />
          </span>
          <span className="truncate">PrepEasier</span>
        </Link>
        <div className="flex shrink-0 items-center gap-1.5 text-sm sm:gap-2">
          <ThemeToggle />
          {loading ? (
            <span className="hidden text-slate-500 sm:inline">Checking session...</span>
          ) : user ? (
            <>
              <span className="hidden text-slate-600 dark:text-slate-300 sm:inline">
                {user.email}
              </span>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                Logout
              </Button>
            </>
          ) : isLoginPage || isSignupPage ? (
            null
          ) : (
            <>
              {!isLoginPage ? (
                <Link
                  href="/auth/login"
                  className="hidden h-10 items-center justify-center rounded-full px-4 font-medium text-vault transition hover:bg-vault/10 hover:text-vault dark:text-cyan-200 dark:hover:bg-white/10 dark:hover:text-white sm:inline-flex"
                >
                  Log in
                </Link>
              ) : null}
              {!isSignupPage ? (
                <Link
                  href="/auth/signup"
                  className="hidden h-10 items-center justify-center rounded-full bg-vault px-5 font-semibold text-white shadow-sm shadow-vault/20 transition hover:-translate-y-0.5 hover:bg-[#0a7285] hover:shadow-lg hover:shadow-vault/25 active:translate-y-0 active:scale-[0.97] dark:bg-cyan-500/20 dark:text-cyan-100 dark:ring-1 dark:ring-cyan-300/20 dark:hover:bg-cyan-400/25 sm:inline-flex"
                >
                  {pathname === "/" ? "Get started" : "Sign up"}
                </Link>
              ) : null}
            </>
          )}
        </div>
      </div>
    </nav>
  );
}

