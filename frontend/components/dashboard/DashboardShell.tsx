"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";

export interface DashboardNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number | string;
  section?: string;
  showZeroBadge?: boolean;
}

interface DashboardShellProps {
  title: string;
  subtitle?: string | null;
  roleLabel: string;
  avatarUrl?: string | null;
  initials: string;
  username?: string | null;
  memberId?: string | null;
  navItems: DashboardNavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  sidebarFooter?: React.ReactNode;
  headerActions?: React.ReactNode;
  banner?: React.ReactNode;
  hideFooter?: boolean;
  children: React.ReactNode;
}

export function DashboardShell({
  title,
  subtitle,
  roleLabel,
  avatarUrl,
  initials,
  username,
  memberId,
  navItems,
  activeTab,
  onTabChange,
  sidebarFooter,
  headerActions,
  banner,
  hideFooter = false,
  children,
}: DashboardShellProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const handleSelectTab = (id: string) => {
    onTabChange(id);
    setMobileDrawerOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between gap-6">
      <div className="space-y-6">
        {/* Identity Summary Block */}
        <div className="p-4 rounded-2xl bg-[#F4F0FF]/80 border border-[#EAE1FF]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7952F5] to-[#9B55FF] text-white flex items-center justify-center font-extrabold text-sm shadow-sm overflow-hidden shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#171526] truncate">
                {title}
              </p>
              <p className="text-[11px] font-bold text-[#7952F5] flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 shrink-0" />
                {roleLabel}
              </p>
            </div>
          </div>

          {(username || memberId) && (
            <div className="mt-3 pt-2.5 border-t border-[#EAE1FF] flex flex-wrap items-center gap-1.5">
              {username && (
                <span className="px-2 py-0.5 rounded-full bg-white/90 text-[#7952F5] text-[10px] font-bold border border-[#EAE1FF]">
                  @{username}
                </span>
              )}
              {memberId && (
                <span className="px-2 py-0.5 rounded-full bg-white/90 text-[#171526] text-[10px] font-mono font-bold border border-[#EAE1FF]">
                  {memberId}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1.5">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const prevSection = idx > 0 ? navItems[idx - 1].section : undefined;
            const showSectionHeader =
              Boolean(item.section) && item.section !== prevSection;
            return (
              <React.Fragment key={item.id}>
                {showSectionHeader && (
                  <p
                    className={`px-3 text-[10px] font-extrabold uppercase tracking-wider text-[#77738D]/80 ${
                      idx > 0 ? "pt-3 pb-1" : "pb-1"
                    }`}
                  >
                    {item.section}
                  </p>
                )}
                <button
                  type="button"
                  data-tour={`nav-${item.id}`}
                  onClick={() => handleSelectTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all ${
                    active
                      ? "bg-gradient-to-r from-[#7952F5] to-[#9B55FF] text-white shadow-[0_6px_18px_rgba(121,82,245,0.28)]"
                      : "text-[#77738D] hover:bg-[#F4F0FF] hover:text-[#171526]"
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? "text-white" : "text-[#7952F5]"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined &&
                    (item.showZeroBadge || Number(item.badge) > 0) && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                          active
                            ? "bg-white/25 text-white"
                            : "bg-[#EAE1FF] text-[#7952F5]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      {sidebarFooter && (
        <div className="pt-4 border-t border-[#EAE1FF]">{sidebarFooter}</div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col ambient-mesh-bg text-[#171526]">
      <Navbar />

      {/* Fixed Desktop Glass Sidebar — permanently pinned, independent internal scroll */}
      <aside className="hidden lg:flex lg:flex-col fixed top-[84px] left-0 bottom-0 w-[280px] z-30 p-4 pt-5">
        <GlassCard
          variant="strong"
          className="p-4 flex-1 overflow-y-auto scrollbar-hide"
        >
          {renderSidebarContent()}
        </GlassCard>
      </aside>

      {/* Main Content + Footer offset by fixed sidebar width on lg+ */}
      <div className="flex-1 flex flex-col lg:pl-[280px] min-w-0">
        <main className="flex-1 pt-24 lg:pt-28 pb-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            {banner}

            {/* Mobile Sticky Workspace Quick-Nav Bar (stays pinned on scroll) */}
            <div className="lg:hidden sticky top-[76px] z-30 glass-panel-strong rounded-2xl p-2 flex items-center gap-2 shadow-md">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open workspace navigation"
                className="p-2 rounded-xl bg-[#F4F0FF] border border-[#EAE1FF] text-[#7952F5] shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="flex overflow-x-auto gap-1.5 scrollbar-hide flex-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-tour={`nav-${item.id}`}
                      onClick={() => handleSelectTab(item.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-all ${
                        active
                          ? "bg-[#7952F5] border-[#7952F5] text-white shadow-sm"
                          : "bg-white/80 border-[#EAE1FF] text-[#77738D]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                      {item.badge !== undefined &&
                        (item.showZeroBadge || Number(item.badge) > 0) && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                              active
                                ? "bg-white/25 text-white"
                                : "bg-[#EAE1FF] text-[#7952F5]"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Workspace Top Header Card */}
            <GlassCard
              variant="strong"
              className="p-5 sm:p-7 flex flex-col xl:flex-row xl:items-center justify-between gap-5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-xl sm:text-2xl font-extrabold text-[#171526] break-words sm:truncate">
                        {title}
                      </h1>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                        {roleLabel}
                      </span>
                    </div>
                    {subtitle && (
                      <p className="text-xs text-[#77738D] mt-1 break-words sm:truncate">
                        {subtitle}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {headerActions && (
                <div className="flex flex-wrap items-center gap-2.5">
                  {headerActions}
                </div>
              )}
            </GlassCard>

            {children}
          </div>
        </main>

        {!hideFooter && <Footer />}
      </div>

      {/* Mobile Slide-Out Sidebar Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 z-50 bg-[#171526]/45 backdrop-blur-sm lg:hidden flex justify-start"
          >
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
              className="w-72 h-full glass-panel-strong rounded-none rounded-r-3xl p-5 overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#EAE1FF]">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#7952F5]">
                  Workspace Menu
                </span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-1.5 rounded-full hover:bg-[#F4F0FF] text-[#77738D]"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSidebarContent()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
