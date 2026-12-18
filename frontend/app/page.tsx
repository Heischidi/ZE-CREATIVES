"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Search,
  MapPin,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Briefcase,
  Users,
  Palette,
  Building2,
  UserPlus,
  FileCheck,
  QrCode,
  Compass,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";
import { MotionSection } from "@/components/ui/MotionSection";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  OpportunityRowCard,
  OpportunityRowJob,
} from "@/components/marketplace/OpportunityRowCard";
import {
  CreativeProfileCard,
  CreativeCardData,
  mapApiCreativeToCard,
} from "@/components/marketplace/CreativeProfileCard";
import { publicApi } from "@/lib/api";
import { useOnboardingStore } from "@/store/onboarding";

const howItWorksSteps = [
  {
    step: "01",
    title: "Create Your Account",
    desc: "Start with our guided onboarding flow as a vetted creative or hiring client.",
    icon: UserPlus,
  },
  {
    step: "02",
    title: "Complete Verification",
    desc: "Submit your portfolio, past work, and government ID for Super Admin vetting.",
    icon: FileCheck,
  },
  {
    step: "03",
    title: "Build Your Profile",
    desc: "Publish your studio showcase and unlock a live scannable Zë verification pass.",
    icon: QrCode,
  },
  {
    step: "04",
    title: "Discover Opportunities",
    desc: "Connect directly with visionary brands, studio retainers, and curated roles.",
    icon: Compass,
  },
];

export default function HomePage() {
  const router = useRouter();
  const { openWizard } = useOnboardingStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [locationQuery, setLocationQuery] = useState("");

  const [featuredJobs, setFeaturedJobs] = useState<OpportunityRowJob[]>([]);
  const [featuredCreatives, setFeaturedCreatives] = useState<CreativeCardData[]>([]);
  const [liveStats, setLiveStats] = useState<{
    jobsTotal: number | null;
    creativesCount: number | null;
    categoriesCount: number | null;
  }>({
    jobsTotal: null,
    creativesCount: null,
    categoriesCount: null,
  });
  const [isLoadingData, setIsLoadingData] = useState(true);

  useEffect(() => {
    const CACHE_KEY = "ze_home_cache_v1";
    const CACHE_TTL_MS = 5 * 60 * 1000;
    let cancelled = false;
    let hydratedFromCache = false;

    // Hydrate immediately from recent sessionStorage cache to eliminate skeleton flash
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          typeof parsed.ts === "number" &&
          Date.now() - parsed.ts < CACHE_TTL_MS &&
          parsed.data
        ) {
          setFeaturedJobs(
            Array.isArray(parsed.data.jobs) ? parsed.data.jobs : []
          );
          setFeaturedCreatives(
            Array.isArray(parsed.data.creatives) ? parsed.data.creatives : []
          );
          setLiveStats({
            jobsTotal:
              typeof parsed.data.jobsTotal === "number"
                ? parsed.data.jobsTotal
                : null,
            creativesCount:
              typeof parsed.data.creativesCount === "number"
                ? parsed.data.creativesCount
                : null,
            categoriesCount:
              typeof parsed.data.categoriesCount === "number"
                ? parsed.data.categoriesCount
                : null,
          });
          setIsLoadingData(false);
          hydratedFromCache = true;
        }
      }
    } catch {
      // Ignore storage access or parse errors
    }

    async function loadLiveMarketplace() {
      if (!hydratedFromCache) setIsLoadingData(true);
      try {
        let nextJobs: OpportunityRowJob[] = [];
        let nextCreatives: CreativeCardData[] = [];
        let jobsTotal: number | null = null;
        let creativesCount: number | null = null;
        let categoriesCount: number | null = null;

        try {
          const homeRes = await publicApi.getHome();
          const data = homeRes.data;
          nextJobs = Array.isArray(data?.jobs) ? data.jobs.slice(0, 5) : [];
          const rawCreatives = Array.isArray(data?.creatives)
            ? data.creatives.slice(0, 6)
            : [];
          nextCreatives = rawCreatives.map(mapApiCreativeToCard);
          jobsTotal =
            typeof data?.jobs_total === "number"
              ? data.jobs_total
              : nextJobs.length;
          creativesCount =
            typeof data?.creatives_total === "number"
              ? data.creatives_total
              : nextCreatives.length;
          categoriesCount =
            typeof data?.categories_count === "number"
              ? data.categories_count
              : null;
        } catch {
          // Graceful fallback during rollout if /public/home isn't deployed yet
          const [jobsRes, creativesRes, catsRes] = await Promise.allSettled([
            publicApi.getJobs({ per_page: 5 }),
            publicApi.getCreatives({ per_page: 6 }),
            publicApi.getCategories(),
          ]);

          if (jobsRes.status === "fulfilled") {
            const items = Array.isArray(jobsRes.value.data?.items)
              ? jobsRes.value.data.items
              : [];
            nextJobs = items.slice(0, 5);
            jobsTotal =
              typeof jobsRes.value.data?.total === "number"
                ? jobsRes.value.data.total
                : items.length;
          }

          if (creativesRes.status === "fulfilled") {
            const items = Array.isArray(creativesRes.value.data?.items)
              ? creativesRes.value.data.items
              : [];
            nextCreatives = items.slice(0, 6).map(mapApiCreativeToCard);
            creativesCount = items.length;
          }

          if (catsRes.status === "fulfilled") {
            const cats = Array.isArray(catsRes.value.data)
              ? catsRes.value.data
              : [];
            categoriesCount = cats.length;
          }
        }

        if (cancelled) return;
        setFeaturedJobs(nextJobs);
        setFeaturedCreatives(nextCreatives);
        setLiveStats({
          jobsTotal,
          creativesCount,
          categoriesCount,
        });

        try {
          sessionStorage.setItem(
            CACHE_KEY,
            JSON.stringify({
              ts: Date.now(),
              data: {
                jobs: nextJobs,
                creatives: nextCreatives,
                jobsTotal,
                creativesCount,
                categoriesCount,
              },
            })
          );
        } catch {
          // Ignore quota errors
        }
      } catch {
        // Keep clean empty states when offline or empty
      } finally {
        if (!cancelled) setIsLoadingData(false);
      }
    }

    loadLiveMarketplace();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    if (locationQuery.trim()) params.set("location", locationQuery.trim());
    const qs = params.toString();
    router.push(qs ? `/jobs?${qs}` : "/jobs");
  };

  const hasVerifiedCounts =
    (liveStats.jobsTotal ?? 0) > 0 || (liveStats.creativesCount ?? 0) > 0;

  return (
    <div className="min-h-screen flex flex-col ambient-mesh-bg text-[#171526] relative overflow-x-hidden">
      {/* Ambient Lavender Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="blob-1 absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#EAE1FF]/60 blur-3xl" />
        <div className="blob-2 absolute top-1/3 -right-32 w-[28rem] h-[28rem] rounded-full bg-[#9B55FF]/10 blur-3xl" />
      </div>

      <Navbar />

      <main className="relative z-10 flex-1 pt-28 sm:pt-32 pb-20">
        {/* ─── HERO SECTION ─────────────────────────────────────────────────── */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Column: Editorial Headline + Search */}
            <MotionSection className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full glass-pill text-[#7952F5] text-[11px] font-bold uppercase tracking-[0.14em] mb-6 shadow-sm">
                <Sparkles className="w-3.5 h-3.5" />
                AFRICA&apos;S CREATIVE TALENT HUB
              </div>

              <h1 className="text-4xl sm:text-6xl xl:text-[68px] font-semibold text-[#171526] tracking-tight leading-[1.04] mb-6">
                Connecting{" "}
                <span className="gradient-text-violet italic font-medium">Creatives,</span>{" "}
                Clients &amp; Ideas.
              </h1>

              <p className="text-base sm:text-lg text-[#77738D] leading-relaxed max-w-xl mb-8">
                Discover exceptional creative talent, explore opportunities and
                build meaningful professional connections.
              </p>

              {/* Hero CTAs */}
              <div className="flex flex-wrap items-center gap-3.5 mb-8">
                <Link href="/jobs">
                  <Button variant="navy" size="lg">
                    Explore Opportunities <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="glass"
                  size="lg"
                  onClick={() => openWizard()}
                >
                  Join Zë
                </Button>
              </div>

              {/* Floating Translucent Search Container */}
              <form
                onSubmit={handleHeroSearch}
                className="glass-panel-strong rounded-3xl sm:rounded-full p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-2xl"
              >
                <div className="flex items-center gap-2.5 px-4 py-2.5 flex-1">
                  <Search className="w-4 h-4 text-[#7952F5] shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Role, creative skill, or studio..."
                    className="w-full text-sm text-[#171526] placeholder-[#77738D]/75 bg-transparent outline-none"
                  />
                </div>

                <div className="hidden sm:block w-px h-7 bg-[#EAE1FF]" />

                <div className="flex items-center gap-2 px-4 py-2.5 sm:w-44">
                  <MapPin className="w-4 h-4 text-[#7952F5] shrink-0" />
                  <input
                    type="text"
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    placeholder="Lagos, Abuja, Remote..."
                    className="w-full text-sm text-[#171526] placeholder-[#77738D]/75 bg-transparent outline-none"
                  />
                </div>

                <Button type="submit" variant="primary" size="md" className="shrink-0">
                  Search <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </form>

              <div className="mt-6 flex flex-wrap items-center gap-4 text-xs font-medium text-[#77738D]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#7952F5]" />
                  Manually vetted creatives &amp; clients
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-[#7952F5]" />
                  Scannable Zë verified member passes
                </span>
              </div>
            </MotionSection>

            {/* Right Column: Sculptural 3D Floral Visual + Floating Translucent Stats Panel */}
            <MotionSection delay={0.1} className="lg:col-span-5 relative flex justify-center">
              <div className="relative w-full max-w-[490px]">
                <div className="glass-panel p-3 sm:p-4 rounded-[2rem] shadow-[0_24px_64px_rgba(100,75,160,0.16)]">
                  <div className="relative aspect-[4/4.2] w-full rounded-[1.5rem] overflow-hidden bg-gradient-to-br from-[#F4F0FF] to-[#EAE1FF]">
                    <Image
                      src="/images/hero-sculpture.jpg"
                      alt="Sculptural 3D floral art in lavender and violet"
                      fill
                      priority
                      sizes="(max-width: 1024px) 100vw, 490px"
                      className="object-cover scale-[1.03] hover:scale-105 transition-transform duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#171526]/20 via-transparent to-transparent" />
                  </div>
                </div>

                {/* Floating Top-Right Verification Pill */}
                <div className="hidden sm:flex glass-panel-strong rounded-2xl px-4 py-2.5 items-center gap-2.5 absolute -top-4 -right-3 animate-float">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#7952F5] to-[#9B55FF] text-white flex items-center justify-center shadow-sm">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold text-[#171526]">
                      Super Admin Vetted
                    </p>
                    <p className="text-[10px] text-[#77738D]">
                      Identity &amp; portfolio verified
                    </p>
                  </div>
                </div>

                {/* Floating Translucent Statistics / Live Network Panel (Strict Verified DB Data Only) */}
                <div className="glass-panel-strong rounded-2xl p-4 sm:p-5 sm:absolute sm:-bottom-6 sm:-left-6 sm:right-8 mt-4 sm:mt-0">
                  {hasVerifiedCounts ? (
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#77738D]">
                          Live Roles
                        </p>
                        <p className="text-xl sm:text-2xl font-extrabold text-[#7952F5] mt-0.5">
                          {liveStats.jobsTotal ?? 0}
                        </p>
                      </div>
                      <div className="border-x border-[#EAE1FF]">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#77738D]">
                          Creatives
                        </p>
                        <p className="text-xl sm:text-2xl font-extrabold text-[#171526] mt-0.5">
                          {liveStats.creativesCount ?? 0}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#77738D]">
                          Disciplines
                        </p>
                        <p className="text-xl sm:text-2xl font-extrabold text-[#171526] mt-0.5">
                          {liveStats.categoriesCount ?? 0}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-[10px] font-bold tracking-wider text-[#7952F5]">
                          Zë | CREATIVES STUDIO
                        </p>
                        <p className="text-xs sm:text-sm font-extrabold text-[#171526] mt-0.5">
                          Curated Creative Roster &amp; Hiring Hub
                        </p>
                        <p className="text-[11px] text-[#77738D] mt-0.5">
                          {liveStats.categoriesCount && liveStats.categoriesCount > 0
                            ? `${liveStats.categoriesCount} active creative disciplines • Live KYC vetting`
                            : "Live KYC vetting • Verified member passes"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openWizard()}
                        className="shrink-0"
                      >
                        Get Started
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </MotionSection>
          </div>
        </section>

        {/* ─── CREATIVE & CLIENT GLASS FEATURE PANELS ───────────────────────── */}
        <section
          id="for-clients"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14"
        >
          <MotionSection className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
            {/* For Creatives */}
            <GlassCard
              interactive
              className="relative overflow-hidden p-8 sm:p-10 min-h-[340px] flex flex-col justify-between"
            >
              <div className="absolute inset-0 z-0">
                <Image
                  src="/images/job_ribbons.jpg"
                  alt="Creative visual showcase"
                  fill
                  loading="lazy"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover opacity-20"
                />
                <div className="absolute inset-0 bg-gradient-to-br from-[#F4F0FF]/95 via-white/85 to-[#EAE1FF]/80" />
              </div>

              <div className="relative z-10">
                <Badge variant="secondary" className="mb-4 gap-1.5">
                  <Palette className="w-3.5 h-3.5" /> For Creatives
                </Badge>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-[#171526] tracking-tight mb-3">
                  Build. Showcase. Grow.
                </h2>
                <p className="text-sm sm:text-base text-[#77738D] leading-relaxed max-w-md">
                  Publish curated portfolio case studies, receive a live
                  scannable Zë credential QR pass, apply to vetted roles, and
                  connect directly with visionary brands.
                </p>
              </div>

              <div className="relative z-10 mt-8 flex flex-wrap items-center gap-3">
                <Link href="/apply/creative">
                  <Button variant="primary" size="md">
                    Join as a Creative <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link
                  href="/creatives"
                  className="text-xs font-bold text-[#171526] hover:text-[#7952F5] px-3 py-2 transition-colors"
                >
                  View Directory ➔
                </Link>
              </div>
            </GlassCard>

            {/* For Clients */}
            <GlassCard
              interactive
              className="relative overflow-hidden p-8 sm:p-10 min-h-[340px] flex flex-col justify-between"
            >
              <div className="absolute inset-0 z-0">
                <Image
                  src="/images/job_camera.jpg"
                  alt="Creative studio production"
                  fill
                  loading="lazy"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover opacity-20"
                />
                <div className="absolute inset-0 bg-gradient-to-br from-white/92 via-[#F4F0FF]/88 to-[#EAE1FF]/85" />
              </div>

              <div className="relative z-10">
                <Badge variant="glass" className="mb-4 gap-1.5 text-[#7952F5]">
                  <Building2 className="w-3.5 h-3.5" /> For Clients
                </Badge>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-[#171526] tracking-tight mb-3">
                  Find Top Creative Talent.
                </h2>
                <p className="text-sm sm:text-base text-[#77738D] leading-relaxed max-w-md">
                  Discover ID-verified and portfolio-vetted creatives, publish
                  full-time or project opportunities, manage structured
                  applicant pipelines, and assemble standout teams.
                </p>
              </div>

              <div className="relative z-10 mt-8 flex flex-wrap items-center gap-3">
                <Link href="/apply/client">
                  <Button variant="navy" size="md">
                    Hire Talent <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link
                  href="/jobs"
                  className="text-xs font-bold text-[#171526] hover:text-[#7952F5] px-3 py-2 transition-colors"
                >
                  Browse Roles ➔
                </Link>
              </div>
            </GlassCard>
          </MotionSection>
        </section>

        {/* ─── FEATURED OPPORTUNITIES ───────────────────────────────────────── */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <MotionSection>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7952F5] block mb-2">
                  FEATURED OPPORTUNITIES
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171526] tracking-tight">
                  Curated roles from verified studios
                </h2>
              </div>
              <Link
                href="/jobs"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#7952F5] hover:text-[#5F3BD9] transition-colors"
              >
                Explore all opportunities <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {isLoadingData ? (
              <div className="grid grid-cols-2 sm:grid-cols-1 gap-3 sm:gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="glass-panel rounded-2xl sm:rounded-3xl p-3 sm:p-6 h-36 sm:h-28 animate-pulse flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4"
                  >
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4 flex-1">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-[#EAE1FF]/80 shrink-0" />
                      <div className="space-y-2 flex-1 w-full max-w-md">
                        <div className="h-3 w-3/4 sm:w-28 bg-[#EAE1FF]/80 rounded-full" />
                        <div className="h-4 sm:h-5 w-full sm:w-64 bg-[#EAE1FF]/90 rounded-full" />
                      </div>
                    </div>
                    <div className="hidden sm:block h-9 w-32 bg-[#EAE1FF]/80 rounded-full" />
                  </div>
                ))}
              </div>
            ) : featuredJobs.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-1 gap-3 sm:gap-4">
                {featuredJobs.map((job) => (
                  <OpportunityRowCard key={job.id} job={job} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Briefcase className="w-6 h-6" />}
                title="No open opportunities published yet"
                description="Verified studios and client partners publish roles here once onboarded. Apply as a Client to list your first creative brief."
                actionLabel="Hire Talent"
                actionHref="/apply/client"
                secondaryLabel="Join as a Creative"
                secondaryHref="/apply/creative"
              />
            )}
          </MotionSection>
        </section>

        {/* ─── FEATURED CREATIVES DIRECTORY PREVIEW ─────────────────────────── */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <MotionSection>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7952F5] block mb-2">
                  FEATURED CREATIVES
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171526] tracking-tight">
                  Portfolio-first talent roster
                </h2>
              </div>
              <Link
                href="/creatives"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#7952F5] hover:text-[#5F3BD9] transition-colors"
              >
                Explore creative directory <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {isLoadingData ? (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 lg:gap-8">
                {[1, 2, 3, 4].map((n) => (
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
            ) : featuredCreatives.length > 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 lg:gap-8">
                {featuredCreatives.map((creative) => (
                  <CreativeProfileCard key={creative.id} creative={creative} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Users className="w-6 h-6" />}
                title="Curated Creative Roster Opening Soon"
                description="Apply through our vetting pipeline to claim your @handle, Zë Creative ID, and scannable QR verification pass."
                actionLabel="Join as a Creative"
                onAction={() => openWizard()}
                secondaryLabel="Explore Opportunities"
                secondaryHref="/jobs"
              />
            )}
          </MotionSection>
        </section>

        {/* ─── HOW IT WORKS (4-STEP HORIZONTAL GLASS SECTION) ───────────────── */}
        <section
          id="how-it-works"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16"
        >
          <MotionSection>
            <GlassCard variant="tinted" className="p-8 sm:p-12">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7952F5] block mb-2">
                    HOW IT WORKS
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171526] tracking-tight">
                    From application to verified collaboration
                  </h2>
                </div>
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={() => openWizard()}
                >
                  Start Guided Onboarding <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>

              <div className="relative grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
                {/* Connecting Gradient Line on Desktop */}
                <div className="hidden lg:block absolute top-8 left-[12%] right-[12%] h-0.5 bg-gradient-to-r from-[#7952F5]/20 via-[#9B55FF]/50 to-[#7952F5]/20 z-0" />

                {howItWorksSteps.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.step}
                      className="relative z-10 glass-panel rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-3 sm:mb-5">
                          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-gradient-to-br from-[#7952F5] to-[#9B55FF] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center shadow-[0_8px_20px_rgba(121,82,245,0.28)]">
                            {item.step}
                          </div>
                          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl sm:rounded-2xl bg-[#F4F0FF] border border-[#EAE1FF] text-[#7952F5] flex items-center justify-center">
                            <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          </div>
                        </div>
                        <h3 className="text-xs sm:text-base font-extrabold text-[#171526] mb-1.5 sm:mb-2">
                          {item.title}
                        </h3>
                        <p className="text-[11px] sm:text-xs text-[#77738D] leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </GlassCard>
          </MotionSection>
        </section>

        {/* ─── FINAL CLOSING CTA SECTION ────────────────────────────────────── */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8">
          <MotionSection>
            <div className="relative overflow-hidden rounded-[2.25rem] p-8 sm:p-14 text-center glass-panel-strong border border-white/85 shadow-[0_24px_64px_rgba(100,75,160,0.14)]">
              <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-[#9B55FF]/15 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 -left-20 w-72 h-72 rounded-full bg-[#EAE1FF]/80 blur-3xl" />

              <div className="relative z-10 max-w-2xl mx-auto">
                <Badge variant="secondary" className="mb-4">
                  Join the Verified Creative Network
                </Badge>
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#171526] tracking-tight leading-tight">
                  Ready to step into your next{" "}
                  <span className="gradient-text-violet italic">extraordinary</span>{" "}
                  chapter?
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#77738D] leading-relaxed">
                  Whether you are showcasing world-class creative work or hiring
                  verified specialists, Zë | Creatives Studio brings trusted
                  talent and ambitious teams together.
                </p>

                <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
                  <Button
                    type="button"
                    variant="navy"
                    size="lg"
                    onClick={() => openWizard()}
                  >
                    Join Zë <ArrowRight className="w-4 h-4" />
                  </Button>
                  <Link href="/jobs">
                    <Button variant="glass" size="lg">
                      Explore Opportunities
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </MotionSection>
        </section>
      </main>

      <Footer />
    </div>
  );
}
