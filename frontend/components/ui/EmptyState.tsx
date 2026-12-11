import React from "react";
import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  secondaryHref?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  secondaryLabel,
  secondaryHref,
  onSecondaryAction,
  className = "",
}: EmptyStateProps) {
  return (
    <GlassCard className={`p-10 sm:p-14 text-center ${className}`}>
      <div className="w-14 h-14 rounded-2xl bg-[#F4F0FF] border border-[#EAE1FF] text-[#7952F5] flex items-center justify-center mx-auto mb-4 shadow-sm">
        {icon}
      </div>
      <h3 className="text-lg font-extrabold text-[#171526]">{title}</h3>
      <p className="text-xs sm:text-sm text-[#77738D] mt-1.5 max-w-md mx-auto leading-relaxed">
        {description}
      </p>

      {(actionLabel || secondaryLabel) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {actionLabel &&
            (actionHref ? (
              <Link href={actionHref}>
                <Button variant="primary" size="md">
                  {actionLabel}
                </Button>
              </Link>
            ) : (
              <Button variant="primary" size="md" onClick={onAction}>
                {actionLabel}
              </Button>
            ))}

          {secondaryLabel &&
            (secondaryHref ? (
              <Link href={secondaryHref}>
                <Button variant="glass" size="md">
                  {secondaryLabel}
                </Button>
              </Link>
            ) : (
              <Button variant="glass" size="md" onClick={onSecondaryAction}>
                {secondaryLabel}
              </Button>
            ))}
        </div>
      )}
    </GlassCard>
  );
}
