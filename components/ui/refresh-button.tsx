"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button, type ButtonProps } from "./button";

/** "Try again" for a failed read: reloads the page data. Safe to repeat (it only reads). */
export function RefreshButton({ children = "Try again", ...rest }: Omit<ButtonProps, "onClick">) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="secondary"
      size="sm"
      pending={pending}
      pendingLabel="Loading..."
      onClick={() => startTransition(() => router.refresh())}
      {...rest}
    >
      {children}
    </Button>
  );
}
