"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ShieldCheck,
  XCircle,
  MapPin,
  Briefcase,
  Globe,
  ExternalLink,
  Calendar,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { ZeLogo } from "@/components/ui/ZeLogo";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { publicApi } from "@/lib/api";

interface VerifyResponse {
  verified: boolean;
  status: string;
  badge_label: string;
  member_id?: string | null;
  username?: string | null;
  profile_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  avatar_url?: string | null;
  headline?: string | null;
  bio?: string | null;
  location?: string | null;
  availability?: string | null;
  portfolio_url?: string | null;
  is_public: boolean;
  member_since?: string | null;
  verification_url: string;
  qr_svg_url: string;
  categories: string[];
  skills: string[];
}

export default function VerifyCreativePage() {
  const params = useParams();
  const rawId = typeof params.id === "string" ? params.id : Array.isArray(params.id) ? params.id[0] : "";

  const [data, setData] = useState<VerifyResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!rawId) {
      setIsLoading(false);
      setNotFound(true);
      return;
    }

    setIsLoading(true);
    publicApi
      .verifyCreative(rawId)
      .then((res) => {
        setData(res.data);
        setNotFound(false);
      })
      .catch(() => {
        setNotFound(true);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [rawId]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FCFAFF]">
      <Navbar />

      <main className="flex-1 pt-28 pb-20 px-4">
        <div className="max-w-2xl mx-auto">
          {isLoading ? (
            <div className="p-12 rounded-3xl bg-white border border-[#EEEAF5] text-center shadow-sm">
              <ZeLogo size="md" className="mb-4" />
              <p className="text-sm font-semibold text-[#777386]">
                Verifying Zë | Creatives Studio credential...
              </p>
            </div>
          ) : notFound || !data ? (
            <div className="p-10 rounded-3xl bg-white border border-rose-200 text-center shadow-sm">
              <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
                <XCircle className="w-8 h-8" />
              </div>
              <ZeLogo size="sm" className="mb-4" />
              <h1 className="text-2xl font-extrabold text-[#171526]">
                Credential Not Found
              </h1>
              <p className="text-xs text-[#777386] mt-2 max-w-md mx-auto">
                No verified Zë | Creatives Studio member matches code{" "}
                <strong className="text-[#171526]">{rawId}</strong>.
              </p>
              <div className="mt-6">
                <Link href="/creatives">
                  <Button className="rounded-full px-6">Browse Verified Directory</Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl bg-white border border-[#EEEAF5] shadow-xl overflow-hidden">
              {/* Top Verification Banner */}
              <div
                className={`px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  data.verified
                    ? "bg-gradient-to-r from-[#3A3347] via-[#4D3B6E] to-[#7957B8] text-white"
                    : "bg-rose-700 text-white"
                }`}
              >
                <ZeLogo size="sm" theme="dark" />
                <div
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold ${
                    data.verified
                      ? "bg-emerald-400/20 text-emerald-100 border border-emerald-300/40"
                      : "bg-black/25 text-white border border-white/25"
                  }`}
                >
                  {data.verified ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-200" />
                  )}
                  {data.badge_label}
                </div>
              </div>

              {/* Member Identity Header */}
              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-[#EEEAF5]">
                  <div className="flex items-center gap-4">
                    {data.avatar_url ? (
                      <img
                        src={data.avatar_url}
                        alt={data.full_name}
                        className="w-20 h-20 rounded-2xl object-cover border-2 border-[#EEEAF5] shadow-sm"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-2xl bg-[#7957B8] text-white flex items-center justify-center font-extrabold text-2xl shadow-sm">
                        {data.first_name?.[0] || "Z"}
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl font-extrabold text-[#171526]">
                          {data.full_name}
                        </h1>
                        {data.verified && (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        )}
                      </div>
                      <p className="text-xs font-bold text-[#7957B8] mt-0.5">
                        {data.headline || "Verified Zë Creative Professional"}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        {data.username && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#E9DFFF] text-[#7957B8] text-xs font-bold">
                            @{data.username}
                          </span>
                        )}
                        {data.member_id && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FCFAFF] border border-[#EEEAF5] text-[#3A3347] text-xs font-mono font-bold">
                            {data.member_id}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Embedded Live QR Code */}
                  <div className="self-start sm:self-center bg-[#FCFAFF] border border-[#EEEAF5] p-2.5 rounded-2xl text-center shrink-0">
                    <img
                      src={publicApi.getCreativeQrUrl(data.member_id || data.profile_id)}
                      alt="Live Member QR"
                      className="w-24 h-24 mx-auto rounded-lg"
                    />
                    <span className="text-[10px] font-mono text-[#777386] block mt-1">
                      Authentic QR
                    </span>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5]">
                    <p className="text-[10px] font-bold uppercase text-[#777386] mb-1">
                      Location
                    </p>
                    <p className="font-bold text-[#171526] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#7957B8]" />
                      {data.location || "Global / Remote"}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5]">
                    <p className="text-[10px] font-bold uppercase text-[#777386] mb-1">
                      Availability
                    </p>
                    <p className="font-bold text-emerald-700 capitalize flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5" />
                      {String(data.availability || "available").replace(/_/g, " ")}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5]">
                    <p className="text-[10px] font-bold uppercase text-[#777386] mb-1">
                      Member Since
                    </p>
                    <p className="font-bold text-[#171526] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#7957B8]" />
                      {data.member_since
                        ? new Date(data.member_since).toLocaleDateString()
                        : "Verified"}
                    </p>
                  </div>
                </div>

                {data.bio && (
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#777386] mb-1.5">
                      Verified Profile Summary
                    </h2>
                    <p className="text-xs text-[#171526] leading-relaxed bg-[#FCFAFF] p-4 rounded-2xl border border-[#EEEAF5]">
                      {data.bio}
                    </p>
                  </div>
                )}

                {data.skills.length > 0 && (
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#777386] mb-2">
                      Verified Craft &amp; Skills
                    </h2>
                    <div className="flex flex-wrap gap-1.5">
                      {data.skills.map((s) => (
                        <Badge key={s} variant="secondary" size="sm">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="pt-4 border-t border-[#EEEAF5] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-[#777386]">
                    Live Registry Check • {new Date().toLocaleDateString()}
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {data.portfolio_url && (
                      <a
                        href={data.portfolio_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#EEEAF5] text-xs font-bold text-[#171526] hover:border-[#7957B8]"
                      >
                        <Globe className="w-3.5 h-3.5 text-[#7957B8]" />
                        External Site <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {data.is_public && data.verified && (
                      <Link href={`/creatives/${data.profile_id}`}>
                        <Button size="sm" className="rounded-full px-5">
                          View Full Zë Portfolio <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
