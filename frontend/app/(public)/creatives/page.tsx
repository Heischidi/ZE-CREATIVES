"use client";

import React, { useState, useEffect, Suspense, useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  MapPin,
  Users,
  SlidersHorizontal,
  X,
  RefreshCw,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/GlassCard";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  CreativeProfileCard,
  CreativeCardData,
  mapApiCreativeToCard,
} from "@/components/marketplace/CreativeProfileCard";
import { publicApi } from "@/lib/api";

interface CategoryItem {
  id: string;
  name: string;
}

const AVAILABILITY_OPTIONS = [
  { label: "Any Availability", value: "" },
  { label: "Available Now", value: "available" },
  { label: "Open to Offers", value: "open_to_offers" },
  { label: "Booked", value: "not_available" },
];

function CreativesDirectoryContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") || "";

  const [search, setSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [skillFilter, setSkillFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("");

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [rawCreatives, setRawCreatives] = useState<CreativeCardData[]>([]);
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

  const fetchCreatives = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const res = await publicApi.getCreatives({
        search: search.trim() || undefined,
        availability: availabilityFilter || undefined,
        per_page: 60,
      });
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      setRawCreatives(items.map(mapApiCreativeToCard));
    } catch {
      setRawCreatives([]);
      setErrorMsg(
        "Unable to load the vetted creative directory right now. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  }, [search, availabilityFilter]);

  useEffect(() => {
    fetchCreatives();
  }, [fetchCreatives]);

  const availableSkills = useMemo(() => {
    const set = new Set<string>();
    rawCreatives.forEach((cr) => {
      (cr.tags || []).forEach((t) => {
        if (t) set.add(t);
      });
    });
    return Array.from(set).slice(0, 12);
  }, [rawCreatives]);

  const filteredCreatives = useMemo(() => {
    return rawCreatives.filter((cr) => {
      if (selectedCategory) {
        const matchCat = cr.discipline
          .toLowerCase()
          .includes(selectedCategory.toLowerCase());
        const matchHeadline = cr.headline
          .toLowerCase()
          .includes(selectedCategory.toLowerCase());
        if (!matchCat && !matchHeadline) return false;
      }
      if (skillFilter.trim()) {
        const needle = skillFilter.trim().toLowerCase();
        const inTags = (cr.tags || []).some((t) =>
          t.toLowerCase().includes(needle)
        );
        const inHeadline = cr.headline.toLowerCase().includes(needle);
        if (!inTags && !inHeadline) return false;
      }
      if (locationFilter.trim()) {
        if (
          !cr.location
            .toLowerCase()
            .includes(locationFilter.trim().toLowerCase())
        ) {
          return false;
        }
      }
      return true;
    });
  }, [rawCreatives, selectedCategory, skillFilter, locationFilter]);

  const activeFilterCount = [
    selectedCategory,
    skillFilter,
    locationFilter,
    availabilityFilter,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearch("");
    setSelectedCategory("");
    setSkillFilter("");
    setLocationFilter("");
    setAvailabilityFilter("");
  };

  const renderFiltersPanel = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-extrabold text-[#171526] flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#7952F5]" /> Directory
          Filters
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
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#77738D] mb-2">
          Discipline
        </label>
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => setSelectedCategory("")}
            className={`w-full text-left px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              !selectedCategory
                ? "bg-[#7952F5] text-white shadow-sm"
                : "text-[#77738D] hover:bg-[#F4F0FF] hover:text-[#171526]"
            }`}
          >
            All Disciplines
          </button>
          {categories.map((cat) => {
            const active = selectedCategory === cat.name;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.name)}
                className={`w-full text-left px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                  active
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

      {/* Skills Filter */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#77738D] mb-2">
          Skills &amp; Tools
        </label>
        <input
          type="text"
          value={skillFilter}
          onChange={(e) => setSkillFilter(e.target.value)}
          placeholder="e.g. Figma, Cinema 4D, Branding"
          className="w-full px-3.5 py-2.5 rounded-2xl glass-input text-xs mb-2.5"
        />
        {availableSkills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {availableSkills.map((sk) => {
              const active = skillFilter.toLowerCase() === sk.toLowerCase();
              return (
                <button
                  key={sk}
                  type="button"
                  onClick={() => setSkillFilter(active ? "" : sk)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-all ${
                    active
                      ? "bg-[#7952F5] border-[#7952F5] text-white"
                      : "bg-white/75 border-[#EAE1FF] text-[#77738D] hover:text-[#171526]"
                  }`}
                >
                  {sk}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Location Filter */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#77738D] mb-2">
          Location
        </label>
        <div className="relative">
          <MapPin className="w-4 h-4 text-[#7952F5] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            placeholder="e.g. Lagos, Abuja, Nigeria"
            className="w-full pl-9 pr-3 py-2.5 rounded-2xl glass-input text-xs"
          />
        </div>
      </div>

      {/* Availability Filter */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#77738D] mb-2">
          Availability
        </label>
        <select
          value={availabilityFilter}
          onChange={(e) => setAvailabilityFilter(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-2xl glass-input text-xs font-medium"
        >
          {AVAILABILITY_OPTIONS.map((opt) => (
            <option key={opt.label} value={opt.value}>
              {opt.label}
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
          {/* Editorial Directory Header (compact on phones so cards show higher) */}
          <GlassCard
            variant="strong"
            className="p-4 sm:p-10 mb-4 sm:mb-8 rounded-2xl sm:rounded-3xl"
          >
            <Badge variant="secondary" className="hidden sm:inline-flex mb-3 gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Exclusive Vetted Roster
            </Badge>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl sm:text-4xl font-extrabold text-[#171526] tracking-tight leading-tight">
                  Discover Vetted{" "}
                  <span className="gradient-text-violet">Creative Minds</span>
                </h1>
                <p className="hidden sm:block mt-2 text-base text-[#77738D] max-w-2xl">
                  Explore portfolio-driven specialists individually vetted for
                  technical mastery, storytelling, and studio delivery.
                </p>
              </div>
              <div className="text-[10px] sm:text-xs font-bold text-[#7952F5] bg-[#F4F0FF] border border-[#EAE1FF] px-2.5 py-1 sm:px-4 sm:py-2 rounded-full whitespace-nowrap shrink-0">
                {filteredCreatives.length} verified
              </div>
            </div>

            <div className="mt-3 sm:mt-6 flex flex-row items-center gap-2 sm:gap-3">
              <div className="flex-1 relative">
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7952F5] absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, @handle, Zë ID..."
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 sticky top-28">
              <GlassCard className="p-6">{renderFiltersPanel()}</GlassCard>
            </aside>

            <div className="lg:col-span-8 xl:col-span-9">
              {errorMsg && (
                <GlassCard className="p-5 mb-6 border-rose-200 bg-rose-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={fetchCreatives}
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry
                  </Button>
                </GlassCard>
              )}

              {isLoading ? (
                <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-6">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="glass-panel rounded-2xl sm:rounded-3xl overflow-hidden h-48 sm:h-96 animate-pulse"
                    >
                      <div className="h-28 sm:h-48 bg-[#EAE1FF]/80" />
                      <div className="p-3 sm:p-6 space-y-2 sm:space-y-3">
                        <div className="h-3 sm:h-4 w-full sm:w-36 bg-[#EAE1FF]/90 rounded-full" />
                        <div className="h-2.5 sm:h-3 w-3/4 sm:w-48 bg-[#EAE1FF]/70 rounded-full" />
                        <div className="hidden sm:block h-8 w-full bg-[#EAE1FF]/60 rounded-full mt-4" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredCreatives.length > 0 ? (
                <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-6">
                  {filteredCreatives.map((creative) => (
                    <CreativeProfileCard key={creative.id} creative={creative} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<Users className="w-6 h-6" />}
                  title={
                    activeFilterCount > 0 || search
                      ? "No creatives match your filters"
                      : "No creatives published yet"
                  }
                  description={
                    activeFilterCount > 0 || search
                      ? "Try adjusting your discipline, skill, or location filters."
                      : "Apply as a Creative to claim your @handle, Zë Creative ID, and scannable QR verification pass."
                  }
                  actionLabel={
                    activeFilterCount > 0 || search
                      ? "Reset Filters"
                      : "Apply as a Creative"
                  }
                  onAction={
                    activeFilterCount > 0 || search ? resetFilters : undefined
                  }
                  actionHref={
                    activeFilterCount > 0 || search
                      ? undefined
                      : "/apply/creative"
                  }
                />
              )}
            </div>
          </div>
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
                    Filter Creatives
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
                  Show {filteredCreatives.length} Creatives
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

export default function CreativesDirectoryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center ambient-mesh-bg text-sm font-semibold text-[#77738D]">
          Loading creative directory...
        </div>
      }
    >
      <CreativesDirectoryContent />
    </Suspense>
  );
}
