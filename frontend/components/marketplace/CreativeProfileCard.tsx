import React from "react";
import Link from "next/link";
import { MapPin, ShieldCheck, ArrowRight, Image as ImageIcon } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { getCurrencySymbol } from "@/lib/currency";

export interface CreativeCardData {
  id: string;
  name: string;
  username?: string | null;
  member_id?: string | null;
  headline: string;
  discipline: string;
  location: string;
  availabilityLabel: string;
  availabilityKey?: string | null;
  rateLabel?: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  thumbnails?: string[];
  tags?: string[];
  workCount?: number;
}

export function mapApiCreativeToCard(c: any): CreativeCardData {
  const fullName =
    c.full_name ||
    `${c.first_name || ""} ${c.last_name || ""}`.trim() ||
    "Verified Creative";
  const primaryCat =
    Array.isArray(c.categories) && c.categories.length > 0
      ? (c.categories.find((cat: any) => cat.is_primary) || c.categories[0])
          ?.name
      : c.category_name;
  const availKey = c.availability || c.availability_status || "available";
  const availabilityLabel =
    availKey === "available"
      ? "Available Now"
      : availKey === "open_to_offers"
      ? "Open to Offers"
      : "Booked";
  const sym = getCurrencySymbol(c.currency);
  const rateLabel = c.hourly_rate_min
    ? `${sym}${Number(c.hourly_rate_min).toLocaleString()}/hr`
    : c.hourly_rate
    ? `${sym}${Number(c.hourly_rate).toLocaleString()}/hr`
    : "Contact for Rate";
  const projs = Array.isArray(c.portfolio_projects) ? c.portfolio_projects : [];
  const thumbs = projs
    .map((p: any) => p.cover_image_url)
    .filter(Boolean)
    .slice(0, 3);
  const tags = Array.isArray(c.skills)
    ? c.skills
        .map((s: any) => (typeof s === "string" ? s : s.name || s.custom || ""))
        .filter(Boolean)
    : [];

  return {
    id: c.id,
    name: fullName,
    username: c.username || null,
    member_id: c.member_id || null,
    headline: c.professional_headline || c.headline || "Verified Creative Specialist",
    discipline: primaryCat || "Multidisciplinary Creative",
    location: c.location || c.country || "Remote",
    availabilityLabel,
    availabilityKey: availKey,
    rateLabel,
    avatarUrl: c.avatar_url || null,
    coverUrl: c.cover_image_url || thumbs[0] || "/images/hero-sculpture.jpg",
    thumbnails: thumbs,
    tags,
    workCount: projs.length,
  };
}

export function CreativeProfileCard({ creative }: { creative: CreativeCardData }) {
  const thumbs = (creative.thumbnails || []).filter(Boolean).slice(0, 3);
  const coverSrc = creative.coverUrl || thumbs[0] || "/images/hero-sculpture.jpg";

  const availStyle =
    creative.availabilityKey === "available"
      ? "bg-emerald-50/95 text-emerald-700 border-emerald-200"
      : creative.availabilityKey === "open_to_offers"
      ? "bg-[#F4F0FF]/95 text-[#7952F5] border-[#EAE1FF]"
      : "bg-white/90 text-[#77738D] border-[#EAE1FF]";

  return (
    <>
      {/* Mobile Compact 2-Up Grid Card (< sm) */}
      <Link
        href={`/creatives/${creative.id}`}
        className="sm:hidden glass-panel rounded-2xl p-2.5 flex flex-col gap-2 h-full active:scale-[0.98] transition-transform"
      >
        <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-gradient-to-br from-[#F4F0FF] to-[#EAE1FF]">
          {creative.avatarUrl || coverSrc ? (
            <img
              src={creative.avatarUrl || coverSrc}
              alt={creative.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-lg font-extrabold text-[#7952F5]">
              {creative.name[0] || "C"}
            </div>
          )}
          <span
            title="Verified Creative"
            className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 backdrop-blur-sm text-[9px] font-bold text-[#171526] shadow-sm"
          >
            <ShieldCheck className="w-2.5 h-2.5 text-[#7952F5]" />
            Verified
          </span>
          <span
            className={`absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full border-2 border-white shadow-sm ${
              creative.availabilityKey === "available"
                ? "bg-emerald-500"
                : creative.availabilityKey === "open_to_offers"
                ? "bg-[#7952F5]"
                : "bg-[#77738D]"
            }`}
          />
        </div>
        <div className="space-y-0.5 text-left">
          <p className="text-xs font-extrabold text-[#171526] leading-tight line-clamp-1">
            {creative.name}
          </p>
          <p className="text-[10.5px] font-semibold text-[#7952F5] leading-tight line-clamp-1">
            {creative.discipline}
          </p>
          <p className="text-[10px] text-[#77738D] leading-tight line-clamp-1">
            {creative.username ? `@${creative.username}` : creative.location}
          </p>
        </div>
      </Link>

      {/* Tablet / Desktop Full Card (>= sm) */}
      <GlassCard interactive className="hidden sm:flex overflow-hidden flex-col group">
        {/* Consistent 16:10 Portfolio Cover Visual */}
        <Link
          href={`/creatives/${creative.id}`}
          className="relative block h-48 w-full overflow-hidden bg-[#F4F0FF]"
        >
          <img
            src={coverSrc}
            alt={creative.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#171526]/45 via-transparent to-transparent" />

          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/85 backdrop-blur-md text-[10px] font-bold text-[#171526] shadow-sm">
              <ShieldCheck className="w-3 h-3 text-[#7952F5]" />
              Verified Creative
            </span>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border backdrop-blur-md shadow-sm ${availStyle}`}
            >
              {creative.availabilityLabel}
            </span>
          </div>

          {/* Real Portfolio Thumbnails Strip (if uploaded) */}
          {thumbs.length > 0 && (
            <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
              {thumbs.map((thumb, idx) => (
                <div
                  key={idx}
                  className="w-9 h-9 rounded-lg overflow-hidden border border-white/85 shadow-sm bg-white"
                >
                  <img
                    src={thumb}
                    alt={`${creative.name} work ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </Link>

        {/* Card Body */}
        <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between">
          <div>
            {/* Avatar + Identity */}
            <div className="flex items-start gap-3.5 -mt-11 mb-3.5 relative z-10">
              <div className="w-16 h-16 rounded-2xl border-[3px] border-white bg-gradient-to-br from-[#7952F5] to-[#9B55FF] text-white flex items-center justify-center font-extrabold text-xl shadow-md overflow-hidden shrink-0">
                {creative.avatarUrl ? (
                  <img
                    src={creative.avatarUrl}
                    alt={creative.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{creative.name[0] || "C"}</span>
                )}
              </div>

              <div className="pt-6 min-w-0">
                <Link
                  href={`/creatives/${creative.id}`}
                  className="text-base font-extrabold text-[#171526] hover:text-[#7952F5] transition-colors flex items-center gap-1.5 truncate"
                >
                  <span className="truncate">{creative.name}</span>
                  <ShieldCheck className="w-4 h-4 text-[#7952F5] shrink-0" />
                </Link>
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                  {creative.username && (
                    <span className="text-[11px] font-bold text-[#7952F5]">
                      @{creative.username}
                    </span>
                  )}
                  {creative.member_id && (
                    <span className="text-[10px] font-mono text-[#77738D]">
                      • {creative.member_id}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <p className="text-xs font-bold text-[#171526] line-clamp-1 mb-0.5">
              {creative.headline}
            </p>
            <p className="text-xs font-semibold text-[#7952F5] mb-2.5">
              {creative.discipline}
            </p>

            <div className="flex items-center justify-between text-[11px] text-[#77738D] mb-3">
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 text-[#7952F5]" />
                {creative.location}
              </span>
              {typeof creative.workCount === "number" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F4F0FF] text-[#171526] font-semibold">
                  <ImageIcon className="w-3 h-3 text-[#7952F5]" />
                  {creative.workCount} Works
                </span>
              )}
            </div>

            {creative.tags && creative.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-4">
                {creative.tags.slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-0.5 rounded-full bg-white/80 border border-[#EAE1FF] text-[10px] font-semibold text-[#77738D]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3.5 border-t border-[#EAE1FF] flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase tracking-wider font-bold text-[#77738D] block">
                Rate
              </span>
              <span className="text-sm font-extrabold text-[#171526]">
                {creative.rateLabel || "Contact for Rate"}
              </span>
            </div>
            <Link href={`/creatives/${creative.id}`}>
              <Button variant="secondary" size="sm" className="px-4">
                View Portfolio <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </GlassCard>
    </>
  );
}
