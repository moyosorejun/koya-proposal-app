import Link from "next/link";
import { useId, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-white shadow-button hover:bg-primary-ink",
  secondary: "border border-line bg-surface text-ink hover:border-field hover:bg-page",
  ghost: "text-primary-ink hover:bg-tint",
  danger: "bg-bad-ink text-white hover:brightness-95",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-[15px]",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    fullWidth && "w-full",
    className,
  );
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  /** 08: a disabled button always says why. Setting this disables the button and shows the reason next to it. */
  disabledReason?: string | null;
  /** Shows the pending label and disables the button while an action runs. */
  pending?: boolean;
  pendingLabel?: string;
  icon?: ReactNode;
};

export function Button({
  variant,
  size,
  fullWidth,
  disabledReason,
  pending = false,
  pendingLabel,
  icon,
  className,
  children,
  type = "button",
  disabled,
  ...rest
}: ButtonProps) {
  const reasonId = useId();
  const blocked = Boolean(disabledReason);
  const button = (
    <button
      type={type}
      disabled={disabled || blocked || pending}
      aria-describedby={blocked ? reasonId : undefined}
      aria-busy={pending || undefined}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...rest}
    >
      {icon}
      {pending ? (pendingLabel ?? children) : children}
    </button>
  );

  if (!blocked) return button;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-3 gap-y-1", fullWidth && "w-full")}>
      {button}
      <span id={reasonId} className="text-sm text-faint">
        {disabledReason}
      </span>
    </span>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
};

/** A link that looks like a button (navigation, not an action). */
export function ButtonLink({ variant, size, fullWidth, className, ...rest }: ButtonLinkProps) {
  return <Link className={buttonClasses({ variant, size, fullWidth, className })} {...rest} />;
}
