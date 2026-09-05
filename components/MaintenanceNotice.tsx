import { MAINTENANCE_COPY } from "@/lib/maintenance";

export default function MaintenanceNotice() {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-cyan-300/30 bg-gradient-to-br from-cyan-50 via-white to-slate-50 p-6 shadow-sm dark:border-cyan-300/15 dark:from-cyan-300/10 dark:via-slate-950 dark:to-slate-900 sm:p-8">
      <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-cyan-300/25 blur-3xl dark:bg-cyan-300/10" />
      <div className="relative max-w-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-white/70 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-cyan-700 dark:border-cyan-300/20 dark:bg-white/5 dark:text-cyan-200">
          <span className="h-2 w-2 rounded-full bg-cyan-400" />
          {MAINTENANCE_COPY.eyebrow}
        </div>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
          {MAINTENANCE_COPY.title}
        </h1>
        <p className="mt-4 text-base leading-7 text-slate-600 dark:text-slate-300 sm:text-lg">
          {MAINTENANCE_COPY.body}
        </p>
        <div className="mt-6 grid gap-3 text-sm text-slate-600 dark:text-slate-300 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="font-semibold text-slate-950 dark:text-white">New questions</div>
            <div className="mt-1">TMC and DLD are being refreshed.</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="font-semibold text-slate-950 dark:text-white">Cleaner app</div>
            <div className="mt-1">Old course data is being cleared.</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="font-semibold text-slate-950 dark:text-white">Accounts safe</div>
            <div className="mt-1">Profiles and attempts are not wiped.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
