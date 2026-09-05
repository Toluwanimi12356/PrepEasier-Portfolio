"use client";

type ToastProps = {
  message: string;
  variant?: "info" | "error" | "success";
  onDismiss?: () => void;
};

export default function Toast({ message, variant = "info", onDismiss }: ToastProps) {
  const styles =
    variant === "error"
      ? "border-red-200 bg-red-50 text-red-700"
      : variant === "success"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : "border-vault/20 bg-vault/5 text-slate-700";

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${styles}`}
      role="status"
    >
      <span>{message}</span>
      {onDismiss ? (
        <button
          type="button"
          className="text-xs font-semibold text-vault hover:underline"
          onClick={onDismiss}
        >
          Dismiss
        </button>
      ) : null}
    </div>
  );
}
