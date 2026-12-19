"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

export interface GuidedTourStep {
  id: string;
  target?: string; // matches [data-tour="<target>"]
  tabId?: string;
  badge?: string;
  title: string;
  description: string;
}

interface WorkspaceGuidedTourProps {
  storageKey: string;
  steps: GuidedTourStep[];
  isOpen: boolean;
  onClose: () => void;
  onSwitchTab?: (tabId: string) => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function WorkspaceGuidedTour({
  storageKey,
  steps,
  isOpen,
  onClose,
  onSwitchTab,
}: WorkspaceGuidedTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });

  const currentStep = steps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  // Reset to step 0 each time the tour opens
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  const finishAndPersist = useCallback(
    (returnToOverview = false) => {
      try {
        localStorage.setItem(storageKey, "done");
      } catch {
        // Ignore storage restrictions
      }
      if (returnToOverview && onSwitchTab) {
        onSwitchTab("overview");
      }
      onClose();
    },
    [storageKey, onClose, onSwitchTab]
  );

  const measureTarget = useCallback(() => {
    if (typeof window === "undefined" || !isOpen || !currentStep) return;
    setViewport({ width: window.innerWidth, height: window.innerHeight });

    if (!currentStep.target) {
      setTargetRect(null);
      return;
    }

    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>(
        `[data-tour="${currentStep.target}"]`
      )
    );
    const visibleEl = candidates.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });

    if (!visibleEl) {
      setTargetRect(null);
      return;
    }

    const r = visibleEl.getBoundingClientRect();
    setTargetRect({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
    });
  }, [isOpen, currentStep]);

  // Switch tab, scroll target into view, and measure rectangle
  useEffect(() => {
    if (!isOpen || !currentStep) return;
    if (currentStep.tabId && onSwitchTab) {
      onSwitchTab(currentStep.tabId);
    }

    const scrollAndMeasure = () => {
      if (currentStep.target) {
        const candidates = Array.from(
          document.querySelectorAll<HTMLElement>(
            `[data-tour="${currentStep.target}"]`
          )
        );
        const visibleEl = candidates.find((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });
        if (visibleEl) {
          visibleEl.scrollIntoView({
            behavior: "smooth",
            block: "nearest",
            inline: "center",
          });
        }
      }
      measureTarget();
    };

    scrollAndMeasure();
    const timer = window.setTimeout(measureTarget, 220);

    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [isOpen, currentStep, onSwitchTab, measureTarget]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        finishAndPersist(false);
      } else if (e.key === "ArrowRight") {
        if (isLast) finishAndPersist(true);
        else setStepIndex((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        if (!isFirst) setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, isFirst, isLast, steps.length, finishAndPersist]);

  if (!isOpen || !currentStep) return null;

  const isMobile = viewport.width < 640;
  const pad = 6;
  const cardWidth = Math.min(360, viewport.width - 32);

  // Compute smart tooltip position on desktop/tablet
  const tooltipStyle: React.CSSProperties = {};
  if (targetRect && !isMobile) {
    const spotRight = targetRect.left + targetRect.width + pad;
    const spotBottom = targetRect.top + targetRect.height + pad;
    const spaceRight = viewport.width - spotRight;
    const spaceBelow = viewport.height - spotBottom;
    const spaceAbove = targetRect.top - pad;

    if (spaceRight >= cardWidth + 20) {
      // Place beside sidebar / target on the right
      tooltipStyle.left = spotRight + 16;
      tooltipStyle.top = Math.max(
        16,
        Math.min(viewport.height - 270, targetRect.top - 12)
      );
      tooltipStyle.width = cardWidth;
    } else if (spaceBelow >= 230) {
      // Place below target
      tooltipStyle.left = Math.max(
        16,
        Math.min(viewport.width - cardWidth - 16, targetRect.left - 8)
      );
      tooltipStyle.top = spotBottom + 14;
      tooltipStyle.width = cardWidth;
    } else if (spaceAbove >= 230) {
      // Place above target
      tooltipStyle.left = Math.max(
        16,
        Math.min(viewport.width - cardWidth - 16, targetRect.left - 8)
      );
      tooltipStyle.bottom = viewport.height - targetRect.top + pad + 14;
      tooltipStyle.width = cardWidth;
    } else {
      tooltipStyle.left = "50%";
      tooltipStyle.top = "50%";
      tooltipStyle.transform = "translate(-50%, -50%)";
      tooltipStyle.width = cardWidth;
    }
  }

  const progressPct = Math.round(((stepIndex + 1) / steps.length) * 100);

  return (
    <div
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label="Workspace guided tour"
    >
      {/* Dimmed Overlay or Spotlight Cutout */}
      {targetRect ? (
        <>
          {/* Clickable dim shield to skip tour only via explicit controls */}
          <div className="fixed inset-0 z-[70]" />
          <div
            className="fixed z-[71] pointer-events-none rounded-2xl border-2 border-[#9B55FF] transition-all duration-300 ease-out"
            style={{
              top: Math.max(4, targetRect.top - pad),
              left: Math.max(4, targetRect.left - pad),
              width: Math.min(viewport.width - 8, targetRect.width + pad * 2),
              height: Math.min(viewport.height - 8, targetRect.height + pad * 2),
              boxShadow:
                "0 0 0 9999px rgba(23, 21, 38, 0.62), 0 0 0 6px rgba(155, 85, 255, 0.22)",
            }}
          />
        </>
      ) : (
        <div className="fixed inset-0 z-[70] bg-[#171526]/65 backdrop-blur-[2px]" />
      )}

      {/* Guided Tour Card */}
      <div
        className={`fixed z-[75] glass-panel-strong bg-white/95 rounded-3xl p-5 sm:p-6 shadow-2xl border border-[#EAE1FF] space-y-4 transition-all duration-300 ${
          !targetRect
            ? "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-md"
            : isMobile
            ? "bottom-4 left-4 right-4"
            : ""
        }`}
        style={targetRect && !isMobile ? tooltipStyle : undefined}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F0FF] border border-[#EAE1FF] text-[10.5px] font-extrabold uppercase tracking-wider text-[#7952F5]">
              <Sparkles className="w-3 h-3" />
              {currentStep.badge || `Step ${stepIndex + 1} of ${steps.length}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => finishAndPersist(false)}
            aria-label="Close tour"
            className="p-1.5 rounded-full hover:bg-[#F4F0FF] text-[#77738D] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base sm:text-lg font-extrabold text-[#171526] leading-snug">
            {currentStep.title}
          </h3>
          <p className="text-xs sm:text-[13px] text-[#77738D] leading-relaxed">
            {currentStep.description}
          </p>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-[#F4F0FF] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#7952F5] to-[#9B55FF] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10.5px] font-bold text-[#77738D]">
            <span>
              {stepIndex + 1} of {steps.length}
            </span>
            <button
              type="button"
              onClick={() => finishAndPersist(false)}
              className="hover:text-[#7952F5] transition-colors"
            >
              Skip Tour
            </button>
          </div>
        </div>

        {/* Navigation Controls */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isFirst}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            className="rounded-full"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back
          </Button>

          {isLast ? (
            <Button
              type="button"
              size="sm"
              onClick={() => finishAndPersist(true)}
              className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-5"
            >
              <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Finish Tour
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
              className="rounded-full bg-[#7952F5] hover:bg-[#5F3BD9] text-white px-5"
            >
              Next <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
