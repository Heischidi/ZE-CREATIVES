"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  QrCode,
  ShieldCheck,
  Download,
  Copy,
  Check,
  ExternalLink,
} from "lucide-react";
import { publicApi } from "@/lib/api";
import { ZeLogo } from "@/components/ui/ZeLogo";
import { Button } from "@/components/ui/Button";

interface CreativeQrCardProps {
  memberId: string;
  username?: string | null;
  fullName: string;
  headline?: string | null;
  avatarUrl?: string | null;
  profileId?: string | null;
  compact?: boolean;
}

export function CreativeQrCard({
  memberId,
  username,
  fullName,
  headline,
  compact = false,
}: CreativeQrCardProps) {
  const [copied, setCopied] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const qrSvgUrl = publicApi.getCreativeQrUrl(memberId);
  const verifyUrl =
    typeof window !== "undefined" && !window.location.origin.includes("localhost")
      ? `${window.location.origin}/verify/${memberId}`
      : `https://ze-creatives.vercel.app/verify/${memberId}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(verifyUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadSvg = async () => {
    try {
      const resp = await fetch(qrSvgUrl);
      const svgText = await resp.text();
      const blob = new Blob([svgText], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Ze-Creative-QR-${memberId}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      window.open(qrSvgUrl, "_blank");
    }
  };

  const handleDownloadPngPass = async () => {
    setDownloadingPng(true);
    try {
      const resp = await fetch(qrSvgUrl);
      const svgText = await resp.text();
      const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      const svgObjUrl = URL.createObjectURL(svgBlob);

      const qrImg = new window.Image();
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = () => reject(new Error("QR load failed"));
        qrImg.src = svgObjUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 960;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Outer background
      ctx.fillStyle = "#FCFAFF";
      ctx.fillRect(0, 0, 720, 960);

      // Card container
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#EEEAF5";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(40, 40, 640, 880, 36);
      ctx.fill();
      ctx.stroke();

      // Top purple accent strip
      ctx.fillStyle = "#7957B8";
      ctx.fillRect(40, 40, 640, 14);

      // Brand wordmark rendered crisply on pass
      ctx.fillStyle = "#3A3347";
      ctx.font = "600 44px Georgia, serif";
      ctx.textAlign = "right";
      ctx.fillText("Zë", 288, 128);

      ctx.fillStyle = "#5A5268";
      ctx.fillRect(306, 92, 2, 46);

      ctx.textAlign = "left";
      ctx.fillStyle = "#7957B8";
      ctx.font = "700 18px Inter, Arial, sans-serif";
      ctx.fillText("CREATIVES", 324, 113);
      ctx.fillStyle = "#3A3347";
      ctx.font = "700 17px Inter, Arial, sans-serif";
      ctx.fillText("S T U D I O", 324, 136);

      // Verified badge pill
      ctx.fillStyle = "#ECFDF5";
      ctx.beginPath();
      ctx.roundRect(210, 166, 300, 36, 18);
      ctx.fill();
      ctx.fillStyle = "#047857";
      ctx.textAlign = "center";
      ctx.font = "700 13px Inter, Arial, sans-serif";
      ctx.fillText("✓ OFFICIAL VERIFIED CREATIVE", 360, 189);

      // QR frame + code
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#EEEAF5";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(150, 232, 420, 420, 28);
      ctx.fill();
      ctx.stroke();

      ctx.drawImage(qrImg, 178, 260, 364, 364);
      URL.revokeObjectURL(svgObjUrl);

      // Creative Identity Details
      ctx.fillStyle = "#171526";
      ctx.font = "800 30px Inter, Arial, sans-serif";
      ctx.fillText(fullName, 360, 712);

      if (headline) {
        ctx.fillStyle = "#777386";
        ctx.font = "500 17px Inter, Arial, sans-serif";
        ctx.fillText(headline.slice(0, 52), 360, 744);
      }

      if (username) {
        ctx.fillStyle = "#7957B8";
        ctx.font = "700 22px Inter, Arial, sans-serif";
        ctx.fillText(`@${username}`, 360, 788);
      }

      ctx.fillStyle = "#3A3347";
      ctx.font = "700 20px monospace";
      ctx.fillText(memberId, 360, 826);

      ctx.fillStyle = "#777386";
      ctx.font = "500 13px Inter, Arial, sans-serif";
      ctx.fillText("Scan to verify authenticity anytime • ze-creatives.vercel.app", 360, 884);

      const pngUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = `Ze-Creative-Pass-${memberId}.png`;
      a.click();
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-[#EEEAF5] shadow-sm overflow-hidden">
      <div className="h-1.5 w-full bg-gradient-to-r from-[#3A3347] via-[#7957B8] to-[#9B7CF7]" />
      <div className={compact ? "p-5" : "p-6 sm:p-7"}>
        <div className="flex items-center justify-between gap-2 mb-4">
          <ZeLogo size="sm" />
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
            <ShieldCheck className="w-3 h-3" /> Verified Pass
          </span>
        </div>

        <div className="bg-[#FCFAFF] border border-[#EEEAF5] rounded-2xl p-4 flex flex-col items-center text-center">
          <div className="bg-white p-3 rounded-2xl border border-[#EEEAF5] shadow-sm">
            <img
              src={qrSvgUrl}
              alt={`Verification QR for ${fullName}`}
              className={compact ? "w-36 h-36" : "w-48 h-48"}
            />
          </div>

          <p className="text-sm font-extrabold text-[#171526] mt-3">{fullName}</p>
          {headline && !compact && (
            <p className="text-xs text-[#777386] mt-0.5 line-clamp-1">{headline}</p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2">
            {username && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#E9DFFF] text-[#7957B8] text-[11px] font-bold">
                @{username}
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#EEEAF5] text-[#3A3347] text-[11px] font-mono font-bold">
              {memberId}
            </span>
          </div>

          <p className="text-[11px] text-[#777386] mt-2">
            Scan anytime with any camera to verify Zë Creatives Studio membership
          </p>
        </div>

        <div className="mt-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              size="sm"
              variant="primary"
              isLoading={downloadingPng}
              onClick={handleDownloadPngPass}
              className="rounded-full text-xs"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" /> PNG Pass
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDownloadSvg}
              className="rounded-full text-xs"
            >
              <QrCode className="w-3.5 h-3.5 mr-1.5" /> QR SVG
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] text-xs font-semibold text-[#171526] transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#7957F5]" /> Copy Link
                </>
              )}
            </button>
            <Link
              href={`/verify/${memberId}`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] text-xs font-semibold text-[#7957F5] transition-colors"
            >
              Live Verify <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
