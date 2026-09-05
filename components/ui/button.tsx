import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-full text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault focus-visible:ring-offset-2 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50 dark:focus-visible:ring-vaultLight",
  {
    variants: {
      variant: {
        default: "bg-vault text-white shadow-sm hover:bg-vault/90 hover:shadow-md",
        outline:
          "border border-vault bg-white/70 text-vault shadow-sm hover:bg-vault/10 hover:shadow-md dark:border-vaultLight dark:bg-white/5 dark:text-vaultLight dark:hover:bg-white/10",
        ghost: "text-vault hover:bg-vault/10 dark:text-vaultLight dark:hover:bg-white/10",
      },
      size: {
        default: "h-10 px-4 py-2",
        lg: "h-11 px-6 text-base",
        sm: "h-9 px-3",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      {...props}
    />
  )
);
Button.displayName = "Button";

export { Button, buttonVariants };
