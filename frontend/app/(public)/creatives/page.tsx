"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Search,
  MapPin,
  ShieldCheck,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { publicApi } from "@/lib/api";

const categories = [
  "All Disciplines",
  "Brand & Identity",
  "UI / UX Design",
  "3D & Motion",
  "Art Direction",
  "Illustration",
  "Photography & Film",
];

export default function CreativesDirectoryPage() {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All Disciplines");
  const [creatives, setCreatives] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setIsLoading(true);
    publicApi
      .getCreatives()
      .then((res) => {
        const items = res.data?.items;
        if (Array.isArray(items) && items.length > 0) {
          const mappedLive = items.map((c: any) => {
            const fullName = `${c.first_name || ""} ${c.last_name || ""}`.trim() || "Creative";
            const projs = Array.isArray(c.portfolio_projects) ? c.portfolio_projects : [];
            const hasVideo = projs.some((p: any) => Boolean(p.video_url));
            return {
              id: c.id,
              name: fullName,
              username: c.username || null,
              member_id: c.member_id || null,
              headline: c.professional_headline || c.headline || "Verified Creative Specialist",
              category: c.category_name || "Creative Craft",
              location: c.location || "Remote",
              rate: c.hourly_rate ? `$${c.hourly_rate}/hr` : "Contact for Rate",
              avatar: c.avatar_url || "",
              cover: c.cover_image_url || "/images/hero-sculpture.jpg",
              tags:
                Array.isArray(c.skills) && c.skills.length > 0
                  ? c.skills.map((s: any) => s.name).slice(0, 4)
                  : [],
              availability:
                c.availability_status === "available"
                  ? "Available Now"
                  : c.availability_status === "open_to_offers"
                  ? "Taking Inquiries"
                  : "Booked",
              portfolioUrl: c.portfolio_url || "",
              hasVideoReel: hasVideo,
              photoCount: projs.length,
            };
          });
          setCreatives(mappedLive);
        } else {
          setCreatives([]);
        }
      })
      .catch(() => {
        setCreatives([]);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  const filteredCreatives = creatives.filter((cr) => {
    if (
      search &&
      !cr.name.toLowerCase().includes(search.toLowerCase()) &&
      !cr.headline.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    if (
      selectedCategory !== "All Disciplines" &&
      !cr.category.toLowerCase().includes(selectedCategory.split(" ")[0].toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#FCFAFF]">
      <Navbar />

      <main className="flex-1 pt-24 pb-20">
        {/* Banner */}
        <section className="bg-white border-b border-[#EEEAF5] py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <Badge variant="secondary" className="mb-3">
              Elite Talent Roster
            </Badge>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#171526]">
              Discover Vetted Creative Minds
            </h1>
            <p className="mt-2 text-base text-[#777386] max-w-2xl">
              Every creative on Ze: is individually vetted for technical craft, storytelling, and professional delivery.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <div className="flex-1 relative">
                <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777386]" />
                <input
                  type="text"
                  placeholder="Search by name, headline, or specialism..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-[#FCFAFF] border border-[#EEEAF5] rounded-xl text-sm text-[#171526] outline-none focus:border-[#7957F5] focus:bg-white transition-all"
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-4 py-3 bg-[#FCFAFF] border border-[#EEEAF5] rounded-xl text-sm text-[#171526] outline-none focus:border-[#7957F5]"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Directory Grid */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
          <p className="text-sm font-semibold text-[#777386] mb-6">
            Showing <span className="text-[#171526]">{filteredCreatives.length}</span> verified creatives
          </p>

          {filteredCreatives.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredCreatives.map((cr) => (
                <div
                  key={cr.id}
                  className="rounded-3xl overflow-hidden bg-white border border-[#EEEAF5] hover:border-[#7957F5] hover:shadow-xl transition-all duration-300 flex flex-col"
                >
                  {/* Cover Image */}
                  <div className="h-44 w-full relative overflow-hidden bg-zinc-100">
                    <img
                      src={cr.cover}
                      alt={cr.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-3 right-3">
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/90 backdrop-blur-md text-emerald-700 shadow-sm">
                        {cr.availability}
                      </span>
                    </div>
                  </div>

                  {/* Profile Card Body */}
                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-3 -mt-12 mb-3 relative">
                        {cr.avatar ? (
                          <img
                            src={cr.avatar}
                            alt={cr.name}
                            className="w-16 h-16 rounded-full border-4 border-white object-cover shadow-md bg-white"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-full border-4 border-white bg-[#7957F5] text-white flex items-center justify-center font-extrabold text-xl shadow-md">
                            {cr.name[0]}
                          </div>
                        )}
                        <div className="pt-6">
                          <h3 className="font-bold text-[#171526] text-base flex items-center gap-1.5">
                            {cr.name}
                            <ShieldCheck className="w-4 h-4 text-[#7957F5]" />
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {cr.username && (
                              <span className="text-[11px] font-bold text-[#7957F5]">
                                @{cr.username}
                              </span>
                            )}
                            {cr.member_id && (
                              <span className="text-[10px] font-mono font-semibold text-[#777386]">
                                • {cr.member_id}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[#777386] flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {cr.location}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs font-semibold text-[#171526] mb-1">{cr.headline}</p>
                      <p className="text-xs text-[#7957F5] font-medium mb-3">{cr.category}</p>

                      {cr.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-3">
                          {cr.tags.map((tag: string) => (
                            <span
                              key={tag}
                              className="px-2.5 py-0.5 rounded-md bg-[#FCFAFF] border border-[#EEEAF5] text-[10px] text-[#777386]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Media & External Portfolio Badges */}
                      <div className="pt-2 border-t border-[#EEEAF5]/60 mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {cr.hasVideoReel && (
                            <span className="flex items-center gap-1 text-[10px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                              <Film className="w-3 h-3" /> Video Reel
                            </span>
                          )}
                          <span className="flex items-center gap-1 text-[10px] font-semibold text-zinc-700 bg-zinc-100 px-2 py-0.5 rounded-md">
                            <ImageIcon className="w-3 h-3" /> {cr.photoCount} Works
                          </span>
                        </div>

                        {cr.portfolioUrl && (
                          <a
                            href={cr.portfolioUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-[11px] font-bold text-[#7957F5] hover:underline flex items-center gap-1"
                          >
                            Portfolio <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#EEEAF5] flex items-center justify-between">
                      <div>
                        <span className="text-xs text-[#777386] block">Starting at</span>
                        <span className="text-base font-extrabold text-[#7957F5]">{cr.rate}</span>
                      </div>
                      <Link href={`/creatives/${cr.id}`}>
                        <Button size="sm" variant="secondary" className="rounded-full">
                          View Portfolio
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-16 bg-white rounded-3xl border border-[#EEEAF5]">
              <Users className="w-12 h-12 text-[#777386]/40 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-[#171526]">
                {isLoading ? "Loading verified creatives..." : "No creatives published yet"}
              </h3>
              <p className="text-xs text-[#777386] mt-1 max-w-md mx-auto">
                Sign up or apply as a Creative to publish your verified portfolio on the ZE:creatives directory.
              </p>
              <div className="mt-5">
                <Link href="/apply/creative">
                  <Button size="sm" className="rounded-full px-6">
                    Apply as a Creative
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
