import React from "react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: any[]) {
  return twMerge(clsx(inputs));
}

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "strong" | "tinted";
  interactive?: boolean;
}

export function GlassCard({
  variant = "default",
  interactive = false,
  className,
  children,
  ...props
}: GlassCardProps) {
  const variantClasses = {
    default: "glass-panel",
    strong: "glass-panel-strong",
    tinted:
      "bg-gradient-to-br from-[#F4F0FF]/85 via-white/70 to-[#EAE1FF]/75 backdrop-blur-xl border border-white/80 shadow-[0_12px_40px_rgba(100,75,160,0.08)]",
  };

  return (
    <div
      className={cn(
        "rounded-3xl",
        variantClasses[variant],
        interactive &&
          "transition-all duration-300 hover:-translate-y-1 hover:border-[#7952F5]/35 hover:shadow-[0_20px_56px_rgba(100,75,160,0.14)]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
