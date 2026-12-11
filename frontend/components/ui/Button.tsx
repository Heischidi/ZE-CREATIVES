"use client";

import React from "react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: any[]) {
  return twMerge(clsx(inputs));
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "gradient" | "navy" | "glass";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", isLoading, children, disabled, ...props }, ref) => {
    const baseStyles =
      "inline-flex items-center justify-center font-semibold transition-all duration-200 rounded-full focus:outline-none focus:ring-2 focus:ring-[#7952F5]/40 disabled:opacity-50 disabled:cursor-not-allowed select-none";

    const variants = {
      primary: "bg-[#7952F5] hover:bg-[#5F3BD9] text-white shadow-[0_6px_20px_rgba(121,82,245,0.28)] hover:shadow-[0_10px_26px_rgba(121,82,245,0.38)] hover:-translate-y-0.5",
      secondary: "bg-[#EAE1FF] hover:bg-[#DFD2FF] text-[#7952F5]",
      outline: "border border-[#EAE1FF] hover:border-[#7952F5] text-[#171526] hover:text-[#7952F5] bg-white/80 backdrop-blur-md",
      ghost: "text-[#77738D] hover:text-[#171526] hover:bg-[#F4F0FF]",
      danger: "bg-red-500 hover:bg-red-600 text-white",
      gradient: "bg-gradient-to-r from-[#7952F5] to-[#9B55FF] text-white shadow-[0_8px_24px_rgba(121,82,245,0.3)] hover:shadow-[0_12px_30px_rgba(155,85,255,0.4)] hover:-translate-y-0.5",
      navy: "bg-[#171526] hover:bg-[#24203B] text-white shadow-[0_8px_24px_rgba(23,21,38,0.2)] hover:shadow-[0_12px_30px_rgba(23,21,38,0.28)] hover:-translate-y-0.5",
      glass: "bg-white/65 backdrop-blur-xl border border-white/75 text-[#171526] hover:text-[#7952F5] hover:border-[#7952F5]/40 shadow-[0_8px_28px_rgba(100,75,160,0.08)] hover:-translate-y-0.5",
    };

    const sizes = {
      sm: "text-xs px-3.5 py-2 gap-1.5",
      md: "text-sm px-5 py-2.5 gap-2",
      lg: "text-sm sm:text-base px-7 py-3.5 gap-2.5",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {isLoading && (
          <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
