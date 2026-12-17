"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Search,
  Palette,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  MapPin,
  ExternalLink,
  Share2,
  Check,
  ArrowUpRight,
  RefreshCw,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { publicApi } from "@/lib/api";
import { CREATIVE_INDUSTRY_CATEGORIES } from "@/lib/creativeCategories";

export interface PublicProjectItem {
  id: string;
  title: string;
  description?: string | null;
  cover_image_url?: string | null;
  project_url?: string | null;
  tools_used: string[];
  is_featured: boolean;
  created_at?: string | null;
  category_name?: string | null;
  creative_id?: string | null;
  creator_name: string;
  creator_username?: string | null;
  creator_member_id?: string | null;
  creator_avatar_url?: string | null;
  creator_headline?: string | null;
  creator_location?: string | null;
  creator_categories: string[];
}

export function CreativeProjectsFeed() {
  const [projects, setProjects] = useState<PublicProjectItem[]>([]);
  const [totalProjects, setTotalProjects] = useState(0);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [viewMode, setViewMode] = useState<"stream" | "grid">("stream");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchProjects = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const res = await publicApi.getProjects({
        search: search.trim() || undefined,
        category: selectedCategory || undefined,
        per_page: 40,
      });
      const items: PublicProjectItem[] = Array.isArray(res.data?.items)
        ? res.data.items
        : [];
      setProjects(items);
      setTotalProjects(
        typeof res.data?.total === "number" ? res.data.total : items.length
      );
    } catch {
      setProjects([]);
      setErrorMsg(
        "Could not load creative projects right now. Please try again shortly."
      );
    } finally {
      setIsLoading(false);
    }
  }, [search, selectedCategory]);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setViewMode("grid");
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleCopyShare = (proj: PublicProjectItem) => {
    if (typeof window === "undefined") return;
    const targetUrl = proj.creative_id
      ? `${window.location.origin}/creatives/${proj.creative_id}`
      : `${window.location.origin}/jobs?tab=projects`;
    navigator.clipboard?.writeText(targetUrl).catch(() => undefined);
    setCopiedId(proj.id);
    setTimeout(() => {
      setCopiedId((prev) => (prev === proj.id ? null : prev));
    }, 1800);
  };

  return (
    <div className="space-y-6">
      {/* Control Bar: Search + Feed/Grid View Switcher */}
      <GlassCard variant="strong" className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#7952F5] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search creative projects, case studies, or creator @username..."
              className="w-full pl-11 pr-4 py-2.5 rounded-full glass-input text-sm"
            />
          </div>

          <div className="flex items-center justify-between md:justify-end gap-2.5 shrink-0">
            <span className="text-xs font-bold text-[#7952F5] bg-[#F4F0FF] border border-[#EAE1FF] px-3.5 py-2 rounded-full">
              {totalProjects} {totalProjects === 1 ? "project" : "projects"}
            </span>
            <div className="inline-flex items-center p-1 rounded-full glass-pill">
              <button
                type="button"
                onClick={() => setViewMode("stream")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                  viewMode === "stream"
                    ? "bg-[#171526] text-white shadow-sm"
                    : "text-[#77738D] hover:text-[#171526]"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Stream
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                  viewMode === "grid"
                    ? "bg-[#171526] text-white shadow-sm"
                    : "text-[#77738D] hover:text-[#171526]"
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                Grid
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Category Filter Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory("")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition-all ${
              !selectedCategory
                ? "bg-[#7952F5] border-[#7952F5] text-white shadow-sm"
                : "bg-white/75 border-[#EAE1FF] text-[#77738D] hover:text-[#171526] hover:border-[#7952F5]"
            }`}
          >
            All Fields
          </button>
          {CREATIVE_INDUSTRY_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.name;
            return (
              <button
                key={cat.code}
                type="button"
                onClick={() =>
                  setSelectedCategory(active ? "" : cat.name)
                }
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-all ${
                  active
                    ? "bg-[#7952F5] border-[#7952F5] text-white shadow-sm"
                    : "bg-white/75 border-[#EAE1FF] text-[#77738D] hover:text-[#171526] hover:border-[#7952F5]"
                }`}
              >
                {cat.code}. {cat.name}
              </button>
            );
          })}
        </div>
      </GlassCard>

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
            onClick={fetchProjects}
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </Button>
        </GlassCard>
      )}

      {isLoading ? (
        <div
          className={
            viewMode === "stream"
              ? "max-w-2xl mx-auto space-y-6"
              : "grid grid-cols-4 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-6"
          }
        >
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className={
                viewMode === "stream"
                  ? "glass-panel rounded-[2rem] overflow-hidden h-[420px] animate-pulse"
                  : "glass-panel rounded-2xl sm:rounded-3xl overflow-hidden h-28 sm:h-80 animate-pulse"
              }
            >
              <div
                className={
                  viewMode === "stream"
                    ? "h-64 bg-[#EAE1FF]/80"
                    : "h-16 sm:h-48 bg-[#EAE1FF]/80"
                }
              />
              <div className="p-2 sm:p-6 space-y-1.5 sm:space-y-3">
                <div className="h-2.5 sm:h-4 w-full sm:w-48 bg-[#EAE1FF]/90 rounded-full" />
                <div className="h-2 sm:h-3 w-3/4 sm:w-full bg-[#EAE1FF]/70 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<Palette className="w-6 h-6" />}
          title={
            search || selectedCategory
              ? "No creative projects match your filter"
              : "Creative Project Showcase Growing"
          }
          description={
            search || selectedCategory
              ? "Try clearing your search or choosing a different creative field."
              : "As verified Zë Creatives publish portfolio case studies, their visual work appears in this stream. Browse verified studios or share a thought in Explore Write-Ups."
          }
          actionLabel={
            search || selectedCategory ? "Reset Filters" : "Browse Creatives"
          }
          onAction={
            search || selectedCategory
              ? () => {
                  setSearch("");
                  setSelectedCategory("");
                }
              : undefined
          }
          actionHref={search || selectedCategory ? undefined : "/creatives"}
        />
      ) : viewMode === "stream" ? (
        /* TikTok-Inspired Focused Vertical Editorial Stream (No Video) */
        <div className="max-w-2xl mx-auto space-y-8 snap-y snap-mandatory">
          {projects.map((proj, index) => {
            const initials = proj.creator_name
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            const isCopied = copiedId === proj.id;

            return (
              <motion.article
                key={proj.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(index * 0.05, 0.25) }}
                className="snap-start glass-panel-strong rounded-[2rem] overflow-hidden border border-white/85 shadow-[0_24px_64px_rgba(100,75,160,0.12)]"
              >
                {/* Creator Header */}
                <div className="px-5 sm:px-6 pt-5 pb-4 flex items-center justify-between gap-3">
                  <Link
                    href={
                      proj.creative_id
                        ? `/creatives/${proj.creative_id}`
                        : "/creatives"
                    }
                    className="flex items-center gap-3 min-w-0 group"
                  >
                    <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#7952F5] to-[#9B55FF] text-white font-extrabold text-xs flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                      {proj.creator_avatar_url ? (
                        <img
                          src={proj.creator_avatar_url}
                          alt={proj.creator_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initials || "Zë"
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-extrabold text-[#171526] group-hover:text-[#7952F5] transition-colors truncate">
                          {proj.creator_name}
                        </span>
                        <ShieldCheck className="w-3.5 h-3.5 text-[#7952F5] shrink-0" />
                        {proj.creator_username && (
                          <span className="text-xs font-semibold text-[#77738D]">
                            @{proj.creator_username}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#77738D] truncate flex items-center gap-1.5">
                        <span>{proj.creator_headline || "Verified Zë Creative"}</span>
                        {proj.creator_location && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="w-3 h-3 text-[#7952F5]" />
                              {proj.creator_location}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </Link>

                  <div className="flex items-center gap-2 shrink-0">
                    {proj.is_featured && (
                      <Badge variant="primary" className="gap-1">
                        <Sparkles className="w-3 h-3" /> Featured
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Project Showcase Visual + Floating Right Action Rail */}
                <div className="relative mx-4 sm:mx-6 rounded-3xl overflow-hidden bg-gradient-to-br from-[#F4F0FF] via-[#EAE1FF]/80 to-[#DCD0FF] border border-white/80">
                  {proj.cover_image_url ? (
                    <div className="relative aspect-[16/11] w-full overflow-hidden">
                      <img
                        src={proj.cover_image_url}
                        alt={proj.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#171526]/45 via-transparent to-transparent" />
                    </div>
                  ) : (
                    <div className="p-8 sm:p-10 min-h-[240px] flex flex-col justify-between bg-gradient-to-br from-[#F4F0FF] via-[#EAE1FF] to-[#DFD2FF]">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="secondary">
                          {proj.category_name || "Studio Case Study"}
                        </Badge>
                        {proj.creator_member_id && (
                          <span className="text-[10px] font-mono font-bold text-[#7952F5] bg-white/80 px-2.5 py-1 rounded-full border border-white">
                            {proj.creator_member_id}
                          </span>
                        )}
                      </div>
                      <div className="mt-8">
                        <h3 className="text-2xl sm:text-3xl font-extrabold text-[#171526] leading-tight">
                          {proj.title}
                        </h3>
                      </div>
                    </div>
                  )}

                  {/* TikTok-style Floating Action Rail on the Right */}
                  <div className="absolute right-3 bottom-3 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyShare(proj)}
                      title="Copy project link"
                      className="w-10 h-10 rounded-full bg-white/85 backdrop-blur-md border border-white shadow-md flex items-center justify-center text-[#171526] hover:text-[#7952F5] transition-colors"
                    >
                      {isCopied ? (
                        <Check className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Share2 className="w-4 h-4" />
                      )}
                    </button>
                    {proj.project_url && (
                      <a
                        href={proj.project_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open live case study"
                        className="w-10 h-10 rounded-full bg-white/85 backdrop-blur-md border border-white shadow-md flex items-center justify-center text-[#171526] hover:text-[#7952F5] transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Editorial Details */}
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {proj.category_name && (
                      <Badge variant="secondary">{proj.category_name}</Badge>
                    )}
                    {(proj.tools_used || []).slice(0, 4).map((tool) => (
                      <span
                        key={tool}
                        className="px-2.5 py-0.5 rounded-full bg-[#F4F0FF] border border-[#EAE1FF] text-[11px] font-semibold text-[#77738D]"
                      >
                        {tool}
                      </span>
                    ))}
                  </div>

                  <div>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
                      {proj.title}
                    </h3>
                    {proj.description && (
                      <p className="mt-2 text-sm text-[#77738D] leading-relaxed">
                        {proj.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#EAE1FF]/80 flex flex-wrap items-center justify-between gap-3">
                    <Link
                      href={
                        proj.creative_id
                          ? `/creatives/${proj.creative_id}`
                          : "/creatives"
                      }
                    >
                      <Button variant="navy" size="sm">
                        View Studio Profile <ArrowUpRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>

                    {proj.project_url && (
                      <a
                        href={proj.project_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7952F5] hover:underline"
                      >
                        Open Project Link <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      ) : (
        /* Grid Gallery Mode (4-per-line compact tiles on phones, 2-3 cols on larger screens) */
        <div className="grid grid-cols-4 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-6">
          {projects.map((proj) => (
            <React.Fragment key={proj.id}>
              {/* Mobile 4-up compact tile */}
              <Link
                href={
                  proj.creative_id
                    ? `/creatives/${proj.creative_id}`
                    : "/creatives"
                }
                className="sm:hidden glass-panel rounded-2xl p-1.5 flex flex-col items-center text-center gap-1.5 h-full active:scale-[0.98] transition-transform"
              >
                <div className="w-full aspect-square rounded-xl overflow-hidden bg-gradient-to-br from-[#F4F0FF] to-[#EAE1FF]">
                  {proj.cover_image_url ? (
                    <img
                      src={proj.cover_image_url}
                      alt={proj.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-1 text-center">
                      <span className="text-[9px] font-extrabold text-[#7952F5] line-clamp-2">
                        {proj.title}
                      </span>
                    </div>
                  )}
                </div>
                <p className="text-[10px] font-extrabold text-[#171526] leading-tight line-clamp-1 w-full">
                  {proj.title}
                </p>
                <p className="text-[8.5px] font-semibold text-[#7952F5] leading-tight line-clamp-1 w-full">
                  {proj.creator_username ? `@${proj.creator_username}` : proj.creator_name}
                </p>
              </Link>

              {/* Desktop / Tablet Grid Card */}
              <GlassCard
                interactive
                className="hidden sm:flex overflow-hidden flex-col justify-between"
              >
                <div>
                  <div className="aspect-[16/10] w-full bg-gradient-to-br from-[#F4F0FF] to-[#EAE1FF] overflow-hidden relative">
                    {proj.cover_image_url ? (
                      <img
                        src={proj.cover_image_url}
                        alt={proj.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-5 text-center">
                        <span className="text-sm font-extrabold text-[#7952F5]">
                          {proj.title}
                        </span>
                      </div>
                    )}
                    {proj.category_name && (
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm text-[10px] font-bold text-[#7952F5]">
                        {proj.category_name}
                      </span>
                    )}
                  </div>

                  <div className="p-5 space-y-2.5">
                    <h3 className="text-base font-extrabold text-[#171526] line-clamp-1">
                      {proj.title}
                    </h3>
                    {proj.description && (
                      <p className="text-xs text-[#77738D] line-clamp-2 leading-relaxed">
                        {proj.description}
                      </p>
                    )}
                    <p className="text-xs font-bold text-[#7952F5]">
                      By {proj.creator_name}
                      {proj.creator_username ? ` (@${proj.creator_username})` : ""}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-2 border-t border-[#EAE1FF]/60">
                  <Link
                    href={
                      proj.creative_id
                        ? `/creatives/${proj.creative_id}`
                        : "/creatives"
                    }
                    className="text-xs font-bold text-[#171526] hover:text-[#7952F5] inline-flex items-center gap-1"
                  >
                    View Creator <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                  {proj.project_url && (
                    <a
                      href={proj.project_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-[#77738D] hover:text-[#7952F5] inline-flex items-center gap-1"
                    >
                      Live <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </GlassCard>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
