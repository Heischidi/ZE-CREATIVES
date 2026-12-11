import React from "react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: any[]) {
  return twMerge(clsx(inputs));
}

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "primary" | "secondary" | "subtle" | "success" | "warning" | "danger" | "neutral" | "glass";
  size?: "sm" | "md";
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = "subtle",
  size = "md",
  children,
  ...props
}) => {
  const base = "inline-flex items-center font-semibold rounded-full transition-colors";

  const variants = {
    primary: "bg-[#7952F5] text-white",
    secondary: "bg-[#EAE1FF] text-[#7952F5]",
    subtle: "bg-[#F4F0FF] text-[#7952F5] border border-[#EAE1FF]",
    success: "bg-emerald-50/90 text-emerald-700 border border-emerald-200",
    warning: "bg-amber-50/90 text-amber-700 border border-amber-200",
    danger: "bg-rose-50/90 text-rose-700 border border-rose-200",
    neutral: "bg-[#F4F0FF] text-[#77738D] border border-[#EAE1FF]",
    glass: "bg-white/70 backdrop-blur-md border border-white/80 text-[#171526] shadow-sm",
  };

  const sizes = {
    sm: "text-[11px] px-2.5 py-0.5",
    md: "text-xs px-3 py-1",
  };

  return (
    <span className={cn(base, variants[variant], sizes[size], className)} {...props}>
      {children}
    </span>
  );
};
