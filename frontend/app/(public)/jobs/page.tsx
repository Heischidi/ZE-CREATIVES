"use client";

import React, { useState, useEffect, Suspense, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  MapPin,
  Briefcase,
  SlidersHorizontal,
  X,
  RefreshCw,
  AlertCircle,
  Palette,
  PenTool,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/GlassCard";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  OpportunityRowCard,
  OpportunityRowJob,
} from "@/components/marketplace/OpportunityRowCard";
import { CreativeProjectsFeed } from "@/components/marketplace/CreativeProjectsFeed";
import { ExploreWriteupsFeed } from "@/components/marketplace/ExploreWriteupsFeed";
import { publicApi } from "@/lib/api";

interface CategoryItem {
  id: string;
  name: string;
  slug?: string;
}

const EMPLOYMENT_TYPES = [
  { label: "All Types", value: "" },
  { label: "Full-Time", value: "full_time" },
  { label: "Contract", value: "contract" },
  { label: "Freelance", value: "freelance" },
  { label: "Part-Time", value: "part_time" },
  { label: "Internship", value: "internship" },
];

const EXPERIENCE_LEVELS = [
  { label: "Any Level", value: "" },
  { label: "Entry / Intern", value: "entry" },
  { label: "Mid-Level", value: "mid" },
  { label: "Senior", value: "senior" },
  { label: "Lead / Principal", value: "lead" },
];

const WORK_ARRANGEMENTS = [
  { label: "Any Arrangement", value: "" },
  { label: "Remote", value: "remote" },
  { label: "Hybrid", value: "hybrid" },
  { label: "On-Site", value: "on_site" },
];

function JobsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") || "opportunities";
  const activeTab: "opportunities" | "projects" | "explore" =
    rawTab === "projects" || rawTab === "explore" ? rawTab : "opportunities";
  const highlightPostId = searchParams.get("post") || undefined;
  const pendingParam = searchParams.get("pending");
  const pendingRoleParam = searchParams.get("role");

  const initialSearch = searchParams.get("search") || "";
  const initialCategory = searchParams.get("category") || "";
  const initialLocation = searchParams.get("location") || "";
  const initialRemote = searchParams.get("remote") === "true" ? "remote" : "";

  const [pendingBanner, setPendingBanner] = useState<{
    role: string;
    firstName?: string;
    email?: string;
    organisationName?: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = sessionStorage.getItem("ze_pending_approval_banner");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        setPendingBanner(parsed);
        return;
      } catch {
        // Ignore malformed banner state
      }
    }
    if (pendingParam === "1") {
      setPendingBanner({
        role: pendingRoleParam || "applicant",
      });
    }
  }, [pendingParam, pendingRoleParam]);

  const handleDismissPendingBanner = () => {
    setPendingBanner(null);
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("ze_pending_approval_banner");
    }
  };

  const handleSwitchTab = (
    nextTab: "opportunities" | "projects" | "explore"
  ) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextTab === "opportunities") {
      params.delete("tab");
      params.delete("post");
    } else {
      params.set("tab", nextTab);
      if (nextTab !== "explore") {
        params.delete("post");
      }
    }
    const qs = params.toString();
    router.replace(qs ? `/jobs?${qs}` : "/jobs", { scroll: false });
  };

  const [search, setSearch] = useState(initialSearch);
  const [selectedCategoryId, setSelectedCategoryId] = useState(initialCategory);
  const [locationFilter, setLocationFilter] = useState(initialLocation);
  const [workArrangement, setWorkArrangement] = useState(initialRemote);
  const [employmentType, setEmploymentType] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("");

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [jobs, setJobs] = useState<OpportunityRowJob[]>([]);
  const [totalJobs, setTotalJobs] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    publicApi
      .getCategories()
      .then((res) => {
        if (Array.isArray(res.data)) {
          setCategories(res.data);
        }
      })
      .catch(() => {
        setCategories([]);
      });
  }, []);

  const fetchJobs = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          selectedCategoryId
        );
      const res = await publicApi.getJobs({
        search: search.trim() || undefined,
        category_id: isUuid ? selectedCategoryId : undefined,
        work_arrangement: workArrangement || undefined,
        employment_type: employmentType || undefined,
        experience_level: experienceLevel || undefined,
        country: locationFilter.trim() || undefined,
        per_page: 50,
      });
      const items: OpportunityRowJob[] = Array.isArray(res.data?.items)
        ? res.data.items
        : [];
      const finalItems =
        selectedCategoryId && !isUuid
          ? items.filter((j) =>
            (j.category?.name || j.category_name || "")
              .toLowerCase()
              .includes(selectedCategoryId.toLowerCase())
          )
          : items;
      setJobs(finalItems);
      setTotalJobs(
        typeof res.data?.total === "number" && !selectedCategoryId
          ? res.data.total
          : finalItems.length
      );
    } catch {
      setJobs([]);
      setErrorMsg(
        "Could not load opportunities right now. Please try again in a moment."
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    search,
    selectedCategoryId,
    workArrangement,
    employmentType,
    experienceLevel,
    locationFilter,
  ]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const activeFilterCount = [
    selectedCategoryId,
    locationFilter,
    workArrangement,
    employmentType,
    experienceLevel,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearch("");
    setSelectedCategoryId("");
    setLocationFilter("");
    setWorkArrangement("");
    setEmploymentType("");
    setExperienceLevel("");
  };

  const renderFiltersPanel = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-extrabold text-[#171526] flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#7952F5]" /> Filter
          Opportunities
        </h2>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-bold text-[#7952F5] hover:underline"
          >
            Reset ({activeFilterCount})
          </button>
        )}
      </div>

      {/* Category Filter */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#77738D] mb-2.5">
          Discipline / Category
        </label>
        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => setSelectedCategoryId("")}
            className={`w-full text-left px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${!selectedCategoryId
                ? "bg-[#7952F5] text-white shadow-sm"
                : "text-[#77738D] hover:bg-[#F4F0FF] hover:text-[#171526]"
              }`}
          >
            All Disciplines
          </button>
          {categories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`w-full text-left px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${active
                    ? "bg-[#7952F5] text-white shadow-sm"
                    : "text-[#77738D] hover:bg-[#F4F0FF] hover:text-[#171526]"
                  }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Location Filter */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#77738D] mb-2">
          Location / Country
        </label>
        <div className="relative">
          <MapPin className="w-4 h-4 text-[#7952F5] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            placeholder="e.g. Lagos, London, Remote"
            className="w-full pl-9 pr-3 py-2.5 rounded-2xl glass-input text-xs"
          />
        </div>
      </div>

      {/* Work Arrangement */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#77738D] mb-2">
          Work Arrangement
        </label>
        <div className="grid grid-cols-2 gap-2">
          {WORK_ARRANGEMENTS.map((item) => {
            const active = workArrangement === item.value;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => setWorkArrangement(item.value)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${active
                    ? "bg-[#EAE1FF] border-[#7952F5] text-[#7952F5]"
                    : "bg-white/65 border-[#EAE1FF] text-[#77738D] hover:text-[#171526]"
                  }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Employment Type */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#77738D] mb-2">
          Employment Type
        </label>
        <select
          value={employmentType}
          onChange={(e) => setEmploymentType(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-2xl glass-input text-xs font-medium"
        >
          {EMPLOYMENT_TYPES.map((t) => (
            <option key={t.label} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {/* Experience Level */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#77738D] mb-2">
          Experience Level
        </label>
        <select
          value={experienceLevel}
          onChange={(e) => setExperienceLevel(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-2xl glass-input text-xs font-medium"
        >
          {EXPERIENCE_LEVELS.map((lvl) => (
            <option key={lvl.label} value={lvl.value}>
              {lvl.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col ambient-mesh-bg text-[#171526]">
      <Navbar />

      <main className="flex-1 pt-[84px] sm:pt-32 pb-12 sm:pb-20">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          {/* Pending Vetting Banner for Newly Registered Creatives & Clients */}
          {pendingBanner && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6"
            >
              <div className="glass-panel-strong rounded-3xl p-5 sm:p-6 border border-emerald-200/90 bg-gradient-to-r from-emerald-50/85 via-white/90 to-[#F4F0FF]/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_12px_36px_rgba(16,185,129,0.1)]">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase tracking-wider">
                        <Clock className="w-3 h-3" /> Pending Super Admin Vetting
                      </span>
                      <span className="text-xs font-bold text-emerald-700">
                        Application Received
                      </span>
                    </div>
                    <h2 className="text-sm sm:text-base font-extrabold text-[#171526] mt-1">
                      {pendingBanner.firstName
                        ? `Welcome, ${pendingBanner.firstName}! Your ${pendingBanner.role === "client"
                          ? "Client Partner"
                          : "Creative Studio"
                        } submission is under review.`
                        : "Your registration has been received for Super Admin vetting."}
                    </h2>
                    <p className="text-xs text-[#77738D] mt-0.5 leading-relaxed">
                      {pendingBanner.email
                        ? `We will email your vetting decision to ${pendingBanner.email} once approved. `
                        : "Our Super Admin team will email you once your verification is complete. "}
                      While you wait, browse Client Opportunities, swipe through Creative Projects, or join the conversation in Explore Write-Ups.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDismissPendingBanner}
                  aria-label="Dismiss status notice"
                  className="self-end sm:self-center p-2 rounded-full hover:bg-white/80 text-[#77738D] hover:text-[#171526] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* Sticky TikTok-Style 3-Section Switcher */}
          <div className="sticky top-20 z-30 mb-6 flex justify-center">
            <div className="glass-panel-strong rounded-full p-1.5 border border-white/90 shadow-[0_12px_36px_rgba(100,75,160,0.14)] flex items-center gap-1 max-w-full overflow-x-auto">
              {(
                [
                  {
                    id: "opportunities" as const,
                    label: "Client Opportunities",
                    icon: Briefcase,
                  },
                  {
                    id: "projects" as const,
                    label: "Creative Projects",
                    icon: Palette,
                  },
                  {
                    id: "explore" as const,
                    label: "Explore Write-Ups",
                    icon: PenTool,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSwitchTab(tab.id)}
                    className={`relative px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition-colors flex items-center gap-2 ${isActive
                        ? "text-white"
                        : "text-[#77738D] hover:text-[#171526]"
                      }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="exploreHubTab"
                        transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
                        className="absolute inset-0 rounded-full bg-gradient-to-r from-[#171526] via-[#2A2444] to-[#7952F5] shadow-md"
                      />
                    )}
                    <Icon className="w-3.5 h-3.5 relative z-10 shrink-0" />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeTab === "opportunities" && (
            <>
              {/* Editorial Glass Header (compact on phones) */}
              <GlassCard
                variant="strong"
                className="p-4 sm:p-10 mb-4 sm:mb-8 rounded-2xl sm:rounded-3xl"
              >
                <Badge variant="secondary" className="hidden sm:inline-flex mb-3">
                  Client Opportunities
                </Badge>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h1 className="text-xl sm:text-4xl font-extrabold text-[#171526] tracking-tight leading-tight">
                      Explore Creative{" "}
                      <span className="gradient-text-violet">Opportunities</span>
                    </h1>
                    <p className="hidden sm:block mt-2 text-base text-[#77738D] max-w-2xl">
                      Discover verified full-time roles, project commissions, and
                      studio retainers from vetted client organisations.
                    </p>
                  </div>
                  <div className="text-[10px] sm:text-xs font-bold text-[#7952F5] bg-[#F4F0FF] border border-[#EAE1FF] px-2.5 py-1 sm:px-4 sm:py-2 rounded-full whitespace-nowrap shrink-0">
                    {jobs.length} of {totalJobs} active
                  </div>
                </div>

                {/* Search & Mobile Filter Trigger */}
                <div className="mt-3 sm:mt-6 flex flex-row items-center gap-2 sm:gap-3">
                  <div className="flex-1 relative">
                    <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7952F5] absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search role, discipline, keyword..."
                      className="w-full pl-9 sm:pl-11 pr-3 sm:pr-4 py-2 sm:py-3 rounded-full glass-input text-xs sm:text-sm"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="glass"
                    size="sm"
                    onClick={() => setMobileFiltersOpen(true)}
                    className="lg:hidden shrink-0 px-3 py-2 text-xs"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#7952F5]" />
                    Filters
                    {activeFilterCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#7952F5] text-white text-[10px] font-bold">
                        {activeFilterCount}
                      </span>
                    )}
                  </Button>
                </div>
              </GlassCard>

              {/* Desktop 2-Column Layout: Left Glass Filter Sidebar + Right Listings */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 sticky top-36">
                  <GlassCard className="p-6">{renderFiltersPanel()}</GlassCard>
                </aside>

                <div className="lg:col-span-8 xl:col-span-9 space-y-4">
                  {errorMsg && (
                    <GlassCard className="p-5 border-rose-200 bg-rose-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs font-semibold text-rose-700">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={fetchJobs}
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Retry
                      </Button>
                    </GlassCard>
                  )}

                  {isLoading ? (
                    <div className="grid grid-cols-2 sm:grid-cols-1 gap-3 sm:gap-4">
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className="glass-panel rounded-2xl sm:rounded-3xl p-3 sm:p-6 h-36 sm:h-32 animate-pulse flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4"
                        >
                          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4 flex-1">
                            <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-[#EAE1FF]/80 shrink-0" />
                            <div className="space-y-2 flex-1 w-full max-w-md">
                              <div className="h-3 w-3/4 sm:w-32 bg-[#EAE1FF]/70 rounded-full" />
                              <div className="h-4 sm:h-5 w-full sm:w-64 bg-[#EAE1FF]/90 rounded-full" />
                            </div>
                          </div>
                          <div className="hidden sm:block h-9 w-36 bg-[#EAE1FF]/80 rounded-full" />
                        </div>
                      ))}
                    </div>
                  ) : jobs.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-1 gap-3 sm:gap-4">
                      {jobs.map((job) => (
                        <OpportunityRowCard key={job.id} job={job} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={<Briefcase className="w-6 h-6" />}
                      title={
                        activeFilterCount > 0 || search
                          ? "No opportunities match your filters"
                          : "No positions published yet"
                      }
                      description={
                        activeFilterCount > 0 || search
                          ? "Try clearing one or more filters or broadening your search terms."
                          : "Check back soon or apply as a Client partner to post a verified creative opportunity."
                      }
                      actionLabel={
                        activeFilterCount > 0 || search
                          ? "Reset All Filters"
                          : "Apply as a Client"
                      }
                      onAction={
                        activeFilterCount > 0 || search
                          ? resetFilters
                          : undefined
                      }
                      actionHref={
                        activeFilterCount > 0 || search
                          ? undefined
                          : "/apply/client"
                      }
                    />
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === "projects" && <CreativeProjectsFeed />}

          {activeTab === "explore" && (
            <ExploreWriteupsFeed highlightPostId={highlightPostId} />
          )}
        </div>
      </main>

      {/* Mobile Slide-Out Filter Drawer */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileFiltersOpen(false)}
            className="fixed inset-0 z-50 bg-[#171526]/45 backdrop-blur-sm lg:hidden flex justify-end"
          >
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
              className="w-full max-w-sm h-full glass-panel-strong rounded-none rounded-l-3xl p-6 overflow-y-auto flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#EAE1FF]">
                  <span className="text-sm font-extrabold text-[#171526]">
                    Filter Opportunities
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(false)}
                    className="p-2 rounded-full hover:bg-[#F4F0FF] text-[#77738D]"
                    aria-label="Close filters"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {renderFiltersPanel()}
              </div>

              <div className="pt-5 mt-6 border-t border-[#EAE1FF]">
                <Button
                  type="button"
                  variant="navy"
                  size="lg"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="w-full"
                >
                  Show {jobs.length} Opportunities
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Footer />
    </div>
  );
}

export default function JobsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center ambient-mesh-bg text-sm font-semibold text-[#77738D]">
          Loading opportunities...
        </div>
      }
    >
      <JobsPageContent />
    </Suspense>
  );
}
