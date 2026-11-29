import type { ComponentProps } from "react";

export function Button({ variant = "primary", className = "", type = "button", ...props }: ComponentProps<"button"> & {
  variant?: "primary" | "outline" | "plain";
}) {
  return <button className={`button button--${variant} ${className}`} type={type} {...props} />;
}
