"use client";

import Link from "next/link";
import React, { useState, useRef, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Menu,
  X,
  Search,
  ChevronDown,
  ShieldCheck,
  Briefcase,
  Palette,
  LogOut,
  ArrowRight,
} from "lucide-react";
import { useAuthStore, getDashboardRoute } from "@/store/auth";
import { useOnboardingStore } from "@/store/onboarding";
import { clsx } from "clsx";
import { ZeLogo } from "@/components/ui/ZeLogo";

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchScope, setSearchScope] = useState<"jobs" | "creatives">("jobs");
  const { isAuthenticated, user, logout } = useAuthStore();
  const { openWizard } = useOnboardingStore();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [searchOpen]);

  const isAdmin =
    isAuthenticated &&
    (user?.role === "admin" || user?.role === "super_admin");
  const isClient = isAuthenticated && user?.role === "client";
  const isCreative = isAuthenticated && user?.role === "creative";

  // Strictly role-scoped navigation when authenticated; editorial links for visitors
  const navLinks = isAdmin
    ? [
        { label: "Admin Command Center", href: "/admin" },
        { label: "Creatives", href: "/creatives" },
        { label: "Opportunities", href: "/jobs" },
        { label: "Services by Zë", href: "/services" },
        { label: "THE BLOG", href: "/jobs?tab=explore" },
      ]
    : isClient
    ? [
        { label: "Client Workspace", href: "/client" },
        { label: "Creatives", href: "/creatives" },
        { label: "Opportunities", href: "/jobs" },
        { label: "Services by Zë", href: "/services" },
        { label: "THE BLOG", href: "/jobs?tab=explore" },
      ]
    : isCreative
    ? [
        { label: "Creative Studio", href: "/creative" },
        { label: "Opportunities", href: "/jobs" },
        { label: "Services by Zë", href: "/services" },
        { label: "Creatives", href: "/creatives" },
        { label: "THE BLOG", href: "/jobs?tab=explore" },
      ]
    : [
        { label: "Discover", href: "/" },
        { label: "Opportunities", href: "/jobs" },
        { label: "Services by Zë", href: "/services" },
        { label: "Creatives", href: "/creatives" },
        { label: "THE BLOG", href: "/jobs?tab=explore" },
        { label: "For Clients", href: "/#for-clients" },
      ];

  const roleLabel = isAdmin
    ? user?.role === "super_admin"
      ? "Super Admin"
      : "Admin"
    : isClient
    ? "Client"
    : isCreative
    ? "Creative"
    : "";

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const target = searchScope === "creatives" ? "/creatives" : "/jobs";
    const qs = searchQuery.trim()
      ? `?search=${encodeURIComponent(searchQuery.trim())}`
      : "";
    setSearchOpen(false);
    setMobileOpen(false);
    router.push(`${target}${qs}`);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 px-3 sm:px-6 pt-3 pointer-events-none">
      <div className="max-w-7xl mx-auto pointer-events-auto">
        <nav className="glass-nav rounded-2xl sm:rounded-full px-4 sm:px-6 h-16 sm:h-[70px] flex items-center justify-between gap-4 relative">
          {/* Left: Brand Lockup */}
          <Link
            href={isAdmin ? "/admin" : "/"}
            className="flex items-center gap-2 shrink-0 group"
          >
            <ZeLogo size="sm" />
            {isAdmin && (
              <span className="hidden sm:inline-flex ml-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#EAE1FF] text-[#7952F5] border border-[#7952F5]/20">
                Governance
              </span>
            )}
          </Link>

          {/* Centre Navigation */}
          <div className="hidden lg:flex items-center gap-5 xl:gap-7 text-sm font-medium text-[#77738D] whitespace-nowrap">
            {navLinks.map((link) => {
              const isActive =
                link.href === "/"
                  ? pathname === "/"
                  : !link.href.startsWith("/#") &&
                    !link.href.includes("?") &&
                    pathname.startsWith(link.href);
              return (
                <Link
                  key={link.label}
                  href={link.href}
                  className={clsx(
                    "relative py-1 transition-colors hover:text-[#171526]",
                    isActive && "text-[#7952F5] font-semibold"
                  )}
                >
                  {link.label}
                  {isActive && (
                    <span className="absolute -bottom-1 left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-[#7952F5] to-[#9B55FF]" />
                  )}
                </Link>
              );
            })}
          </div>

          {/* Right Controls */}
          <div className="hidden md:flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Search Popover Toggle */}
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Search Zë Creatives"
              className={clsx(
                "w-9 h-9 rounded-full flex items-center justify-center border transition-all",
                searchOpen
                  ? "bg-[#EAE1FF] border-[#7952F5]/40 text-[#7952F5]"
                  : "bg-white/70 border-[#EAE1FF] text-[#77738D] hover:text-[#171526] hover:border-[#7952F5]/40"
              )}
            >
              {searchOpen ? (
                <X className="w-4 h-4" />
              ) : (
                <Search className="w-4 h-4" />
              )}
            </button>

            {isAuthenticated && user ? (
              <div className="relative">
                <button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full border border-white/80 bg-white/80 hover:border-[#7952F5]/40 transition-colors shadow-sm"
                >
                  <div className="w-8 h-8 rounded-full bg-[#EAE1FF] flex items-center justify-center overflow-hidden">
                    {user.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt=""
                        className="w-8 h-8 rounded-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-[#7952F5]">
                        {user.first_name?.[0] || "U"}
                        {user.last_name?.[0] || ""}
                      </span>
                    )}
                  </div>
                  <div className="text-left">
                    <p className="text-xs font-bold text-[#171526] leading-tight">
                      {user.first_name} {user.last_name}
                    </p>
                    <p className="text-[10px] font-semibold text-[#7952F5] leading-tight">
                      {roleLabel}
                    </p>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[#77738D]" />
                </button>

                <AnimatePresence>
                  {userMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      transition={{ duration: 0.15 }}
                      className="glass-panel-strong absolute right-0 mt-2.5 w-64 rounded-2xl p-2 shadow-[0_20px_48px_rgba(100,75,160,0.16)]"
                    >
                      <div className="px-3 py-2 border-b border-[#EAE1FF] mb-1">
                        <p className="text-xs font-bold text-[#171526] truncate">
                          {user.first_name} {user.last_name}
                        </p>
                        {user.username && (
                          <p className="text-[11px] font-semibold text-[#7952F5] truncate">
                            @{user.username}
                          </p>
                        )}
                        {user.member_id && (
                          <p className="text-[10px] font-mono text-[#77738D] mt-0.5">
                            ID: {user.member_id}
                          </p>
                        )}
                        <p className="text-[11px] text-[#77738D] truncate">
                          {user.email}
                        </p>
                      </div>

                      {isAdmin && (
                        <Link
                          href="/admin"
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#7952F5] hover:bg-[#F4F0FF] rounded-xl transition-colors"
                          onClick={() => setUserMenuOpen(false)}
                        >
                          <ShieldCheck className="w-4 h-4" />
                          Admin Command Center
                        </Link>
                      )}

                      {isClient && (
                        <Link
                          href="/client"
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#7952F5] hover:bg-[#F4F0FF] rounded-xl transition-colors"
                          onClick={() => setUserMenuOpen(false)}
                        >
                          <Briefcase className="w-4 h-4" />
                          Client Workspace
                        </Link>
                      )}

                      {isCreative && (
                        <Link
                          href="/creative"
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#7952F5] hover:bg-[#F4F0FF] rounded-xl transition-colors"
                          onClick={() => setUserMenuOpen(false)}
                        >
                          <Palette className="w-4 h-4" />
                          Creative Studio
                        </Link>
                      )}

                      <div className="my-1 border-t border-[#EAE1FF]" />
                      <button
                        onClick={() => {
                          logout();
                          setUserMenuOpen(false);
                        }}
                        className="w-full text-left flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  className="px-3.5 py-2 text-sm font-semibold text-[#171526] hover:text-[#7952F5] transition-colors"
                >
                  Sign In
                </Link>
                <button
                  type="button"
                  onClick={() => openWizard()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#171526] text-white text-sm font-semibold hover:bg-[#24203B] transition-all shadow-[0_8px_20px_rgba(23,21,38,0.18)]"
                >
                  Join Zë <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <div className="flex md:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                setMobileOpen(false);
              }}
              aria-label="Search"
              className="p-2 rounded-full bg-white/75 border border-[#EAE1FF] text-[#77738D] hover:text-[#7952F5]"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              className="p-2 rounded-full bg-white/75 border border-[#EAE1FF] text-[#171526] hover:text-[#7952F5] transition-colors"
              onClick={() => {
                setMobileOpen(!mobileOpen);
                setSearchOpen(false);
              }}
              aria-label="Toggle menu"
            >
              {mobileOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </nav>

        {/* Quick Search Dropdown Bar */}
        <AnimatePresence>
          {searchOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className="glass-panel-strong mt-2.5 rounded-2xl p-3 sm:p-4 max-w-2xl ml-auto"
            >
              <form
                onSubmit={handleQuickSearch}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
              >
                <div className="flex items-center gap-1 p-1 rounded-full bg-[#F4F0FF] border border-[#EAE1FF] shrink-0">
                  <button
                    type="button"
                    onClick={() => setSearchScope("jobs")}
                    className={clsx(
                      "px-3 py-1 rounded-full text-xs font-semibold transition-all",
                      searchScope === "jobs"
                        ? "bg-[#7952F5] text-white shadow-sm"
                        : "text-[#77738D] hover:text-[#171526]"
                    )}
                  >
                    Opportunities
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchScope("creatives")}
                    className={clsx(
                      "px-3 py-1 rounded-full text-xs font-semibold transition-all",
                      searchScope === "creatives"
                        ? "bg-[#7952F5] text-white shadow-sm"
                        : "text-[#77738D] hover:text-[#171526]"
                    )}
                  >
                    Creatives
                  </button>
                </div>

                <div className="flex-1 relative">
                  <Search className="w-4 h-4 text-[#77738D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      searchScope === "jobs"
                        ? "Search creative roles, skills, companies..."
                        : "Search creatives by name, craft, or @handle..."
                    }
                    className="w-full pl-10 pr-4 py-2 rounded-full glass-input text-xs sm:text-sm"
                  />
                </div>

                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[#171526] text-white text-xs sm:text-sm font-semibold hover:bg-[#24203B] transition-colors shrink-0"
                >
                  Search
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile Slide-down Menu */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="lg:hidden glass-panel-strong mt-2.5 rounded-3xl p-4"
            >
              <div className="flex flex-col gap-1.5">
                {navLinks.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    className="px-3.5 py-2.5 text-sm text-[#171526] font-semibold rounded-2xl hover:bg-[#F4F0FF] hover:text-[#7952F5] transition-colors"
                    onClick={() => setMobileOpen(false)}
                  >
                    {link.label}
                  </Link>
                ))}
                <div className="mt-2 pt-3 border-t border-[#EAE1FF] flex flex-col gap-2">
                  {isAuthenticated && user ? (
                    <>
                      <Link
                        href={getDashboardRoute(user.role)}
                        className="px-4 py-2.5 text-sm font-bold text-[#7952F5] rounded-2xl bg-[#F4F0FF] text-center"
                        onClick={() => setMobileOpen(false)}
                      >
                        {isAdmin
                          ? "Admin Command Center"
                          : isClient
                          ? "Client Workspace"
                          : "Creative Studio"}
                      </Link>
                      <button
                        onClick={() => {
                          logout();
                          setMobileOpen(false);
                        }}
                        className="px-4 py-2.5 text-sm font-semibold text-left text-red-600 rounded-2xl hover:bg-red-50"
                      >
                        Sign Out
                      </button>
                    </>
                  ) : (
                    <>
                      <Link
                        href="/sign-in"
                        className="px-4 py-2.5 text-sm font-semibold text-[#171526] rounded-full border border-[#EAE1FF] bg-white/80 text-center"
                        onClick={() => setMobileOpen(false)}
                      >
                        Sign In
                      </Link>
                      <button
                        type="button"
                        className="px-4 py-2.5 text-sm font-semibold text-white bg-[#171526] rounded-full text-center"
                        onClick={() => {
                          setMobileOpen(false);
                          openWizard();
                        }}
                      >
                        Join Zë ➔
                      </button>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
