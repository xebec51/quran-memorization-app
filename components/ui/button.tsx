import type { ButtonHTMLAttributes, ComponentProps } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

function buttonClass(variant: ButtonVariant, className?: string) {
  return cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55",
    variant === "primary" &&
      "bg-[var(--primary)] text-white hover:bg-[#0b5a42] active:bg-[#094a36]",
    variant === "secondary" &&
      "border border-[var(--border)] bg-white text-[var(--foreground)] hover:border-[var(--sheet-rule)] hover:bg-[var(--subtle)]",
    variant === "ghost" &&
      "text-[var(--foreground)] hover:bg-[var(--primary-soft)]",
    variant === "danger" && "bg-[var(--danger)] text-white hover:brightness-95",
    className
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
};

export function Button({
  className,
  variant = "primary",
  ...props
}: ButtonProps) {
  return <button className={buttonClass(variant, className)} {...props} />;
}

/** A link that looks like a button, without nesting a button in an anchor. */
export function ButtonLink({
  className,
  variant = "primary",
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}
