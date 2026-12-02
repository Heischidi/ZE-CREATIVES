import React from "react";
import { clsx } from "clsx";

interface ZeLogoProps {
  size?: "sm" | "md" | "lg";
  theme?: "light" | "dark";
  className?: string;
}

const SIZE_MAP = {
  sm: {
    ze: "text-[28px]",
    divider: "h-7",
    creatives: "text-[11px]",
    studio: "text-[10.5px] tracking-[0.29em]",
    gap: "gap-2.5",
  },
  md: {
    ze: "text-[34px]",
    divider: "h-8",
    creatives: "text-[13px]",
    studio: "text-[12.5px] tracking-[0.30em]",
    gap: "gap-3",
  },
  lg: {
    ze: "text-[44px]",
    divider: "h-11",
    creatives: "text-[16px]",
    studio: "text-[15.5px] tracking-[0.31em]",
    gap: "gap-3.5",
  },
};

/**
 * Official Zë | CREATIVES STUDIO brand lockup:
 * High-contrast serif `Zë`, thin vertical hairline, and stacked `CREATIVES` / `STUDIO` wordmark.
 */
export function ZeLogo({ size = "md", theme = "light", className }: ZeLogoProps) {
  const s = SIZE_MAP[size];
  const primaryColor = theme === "dark" ? "text-white" : "text-[#3A3347]";
  const violetColor = theme === "dark" ? "text-[#B89EFF]" : "text-[#7957B8]";
  const dividerColor = theme === "dark" ? "bg-white/40" : "bg-[#5A5268]";

  return (
    <span
      className={clsx("inline-flex items-center select-none leading-none", s.gap, className)}
      aria-label="Zë | Creatives Studio"
    >
      <span
        className={clsx(
          "font-medium leading-none tracking-[-0.02em]",
          s.ze,
          primaryColor
        )}
        style={{ fontFamily: "var(--font-serif-brand), Georgia, 'Times New Roman', serif" }}
      >
        Zë
      </span>
      <span className={clsx("w-[1.5px] shrink-0 rounded-full", s.divider, dividerColor)} />
      <span className="inline-flex flex-col justify-center leading-none">
        <span
          className={clsx(
            "font-bold uppercase tracking-[0.04em] leading-[1.08]",
            s.creatives,
            violetColor
          )}
        >
          CREATIVES
        </span>
        <span
          className={clsx(
            "font-bold uppercase leading-[1.12] -mr-[0.29em]",
            s.studio,
            primaryColor
          )}
        >
          STUDIO
        </span>
      </span>
    </span>
  );
}
