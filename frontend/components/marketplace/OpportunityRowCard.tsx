import React from "react";
import Link from "next/link";
import { MapPin, Briefcase, Clock, ArrowRight, Sparkles } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export interface OpportunityRowJob {
  id: string;
  title: string;
  company_name?: string | null;
  client_name?: string | null;
  company_logo?: string | null;
  client_logo_url?: string | null;
  category?: { id?: string; name?: string | null } | null;
  category_name?: string | null;
  location?: string | null;
  country?: string | null;
  work_arrangement?: string | null;
  employment_type?: string | null;
  experience_level?: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  currency?: string | null;
  is_salary_disclosed?: boolean;
  is_featured?: boolean;
  preferred_skills?: string[] | string | null;
  skills?: Array<string | { name?: string | null; custom?: string | null }>;
}

function formatEnumLabel(val?: string | null) {
  if (!val) return "";
  return val
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatSalary(job: OpportunityRowJob) {
  if (job.is_salary_disclosed === false) return "Competitive";
  const cur = job.currency || "USD";
  const sym =
    cur === "USD" ? "$" : cur === "EUR" ? "€" : cur === "GBP" ? "£" : `${cur} `;
  if (job.salary_min && job.salary_max) {
    return `${sym}${Number(job.salary_min).toLocaleString()} – ${sym}${Number(
      job.salary_max
    ).toLocaleString()}`;
  }
  if (job.salary_min) return `From ${sym}${Number(job.salary_min).toLocaleString()}`;
  if (job.salary_max) return `Up to ${sym}${Number(job.salary_max).toLocaleString()}`;
  return "Competitive";
}

export function OpportunityRowCard({ job }: { job: OpportunityRowJob }) {
  const company = job.company_name || job.client_name || "Verified Client";
  const logoUrl = job.company_logo || job.client_logo_url;
  const categoryLabel = job.category?.name || job.category_name;
  const initials = company
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();

  const preferredSkillsList: string[] = Array.isArray(job.preferred_skills)
    ? job.preferred_skills.map((s) => String(s || "").trim()).filter(Boolean)
    : typeof job.preferred_skills === "string"
    ? job.preferred_skills
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const skillLabels: string[] = (
    Array.isArray(job.skills) && job.skills.length > 0
      ? job.skills
          .map((s) => (typeof s === "string" ? s : s?.name || s?.custom || ""))
          .filter(Boolean)
      : preferredSkillsList
  ).slice(0, 4);

  const locationText =
    job.location || job.country || "Remote / Global";

  return (
    <>
      {/* Mobile Compact 2-Up Grid Card (< sm) */}
      <Link
        href={`/jobs/${job.id}`}
        className="sm:hidden glass-panel rounded-2xl p-3 flex flex-col justify-between gap-2 h-full active:scale-[0.98] transition-transform"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F4F0FF] to-[#EAE1FF] border border-white/80 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={company}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xs font-extrabold text-[#7952F5]">
                  {initials || "Zë"}
                </span>
              )}
            </div>
            {job.work_arrangement && (
              <span className="px-2 py-0.5 rounded-full bg-[#F4F0FF] text-[#7952F5] font-bold text-[9px] truncate">
                {formatEnumLabel(job.work_arrangement)}
              </span>
            )}
          </div>
          <p className="text-xs font-extrabold text-[#171526] leading-snug line-clamp-2">
            {job.title}
          </p>
          <p className="text-[10.5px] font-semibold text-[#7952F5] leading-tight line-clamp-1">
            {company}
          </p>
        </div>
        <p className="text-[10px] font-bold text-[#171526] pt-1.5 border-t border-[#EAE1FF]/70 line-clamp-1">
          {formatSalary(job)}
        </p>
      </Link>

      {/* Tablet / Desktop Horizontal Row (>= sm) */}
      <GlassCard
        interactive
        className="hidden sm:flex p-5 sm:p-6 flex-col lg:flex-row lg:items-center justify-between gap-5"
      >
        {/* Left: Company Logo + Title + Metadata */}
        <div className="flex items-start gap-4 flex-1 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#F4F0FF] to-[#EAE1FF] border border-white/80 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={company}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-sm font-extrabold text-[#7952F5]">
                {initials || "Zë"}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-xs font-bold text-[#77738D]">{company}</span>
              {categoryLabel && (
                <Badge variant="subtle" size="sm">
                  {categoryLabel}
                </Badge>
              )}
              {job.is_featured && (
                <Badge variant="primary" size="sm" className="gap-1">
                  <Sparkles className="w-2.5 h-2.5" /> Featured
                </Badge>
              )}
            </div>

            <Link
              href={`/jobs/${job.id}`}
              className="text-base sm:text-lg font-extrabold text-[#171526] hover:text-[#7952F5] transition-colors block truncate"
            >
              {job.title}
            </Link>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-xs text-[#77738D]">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#7952F5]" />
                {locationText}
              </span>
              {job.work_arrangement && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F4F0FF] text-[#7952F5] font-semibold text-[11px]">
                  {formatEnumLabel(job.work_arrangement)}
                </span>
              )}
              {job.employment_type && (
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 text-[#77738D]" />
                  {formatEnumLabel(job.employment_type)}
                </span>
              )}
              {job.experience_level && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#77738D]" />
                  {formatEnumLabel(job.experience_level)}
                </span>
              )}
            </div>

            {skillLabels.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {skillLabels.map((label) => (
                  <span
                    key={label}
                    className="px-2.5 py-0.5 rounded-full bg-white/80 border border-[#EAE1FF] text-[11px] font-medium text-[#77738D]"
                  >
                    {label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Salary & View Opportunity CTA */}
        <div className="flex sm:flex-row lg:flex-col items-center lg:items-end justify-between gap-3 pt-4 lg:pt-0 border-t lg:border-t-0 border-[#EAE1FF] shrink-0">
          <div className="text-left lg:text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#77738D] block">
              Compensation
            </span>
            <p className="text-sm sm:text-base font-extrabold text-[#171526]">
              {formatSalary(job)}
            </p>
          </div>

          <Link href={`/jobs/${job.id}`}>
            <Button variant="navy" size="sm" className="px-4 py-2">
              View Opportunity <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>
      </GlassCard>
    </>
  );
}
