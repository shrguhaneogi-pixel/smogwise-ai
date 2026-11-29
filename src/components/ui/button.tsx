import { Slot } from "radix-ui";
import type { ComponentProps } from "react";

export function Button({ asChild, variant = "primary", className = "", type = "button", ...props }: ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "primary" | "outline" | "plain";
}) {
  const Component = asChild ? Slot.Root : "button";
  return <Component className={`button button--${variant} ${className}`} type={asChild ? undefined : type} {...props} />;
}
