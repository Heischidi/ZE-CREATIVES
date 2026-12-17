"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Sparkles,
  Palette,
  Megaphone,
  Calendar,
  Layers,
  Boxes,
  Code,
  Mail,
  Phone,
  Copy,
  Check,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Briefcase,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/GlassCard";
import {
  SERVICES_BY_ZE_CATEGORIES,
  SERVICES_BY_ZE_CONTACT,
  SERVICES_BY_ZE_INTRO,
} from "@/lib/servicesByZe";

const CATEGORY_ICONS = [
  Sparkles,
  Palette,
  Megaphone,
  Calendar,
  Layers,
  Boxes,
  Code,
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Share Your Brief",
    desc: "Reach out directly by email or phone with your goals, timeline, and the service category that fits your project.",
  },
  {
    step: "02",
    title: "Strategy & Scope",
    desc: "Zë Creative Studio aligns the right strategic, creative, production, or digital roadmap around your objectives.",
  },
  {
    step: "03",
    title: "Curated Execution",
    desc: "Our studio coordinates vetted specialists, vendors, sourcing, and production leads under clear milestones.",
  },
  {
    step: "04",
    title: "Delivery & Launch",
    desc: "From brand rollouts and live events to digital builds, we manage delivery through final handover.",
  },
];

export default function ServicesByZePage() {
  const [copiedField, setCopiedField] = useState<"email" | "phone" | null>(null);
  const [mobileActiveServiceCode, setMobileActiveServiceCode] = useState<string>("01");

  const activeMobileService =
    SERVICES_BY_ZE_CATEGORIES.find(
      (cat) => cat.code === mobileActiveServiceCode
    ) || SERVICES_BY_ZE_CATEGORIES[0];

  const handleCopy = (field: "email" | "phone", value: string) => {
    if (typeof window === "undefined") return;
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedField(field);
    setTimeout(() => {
      setCopiedField((prev) => (prev === field ? null : prev));
    }, 1800);
  };

  return (
    <div className="min-h-screen flex flex-col ambient-mesh-bg text-[#171526]">
      <Navbar />

      <main className="flex-1 pt-[84px] sm:pt-32 pb-12 sm:pb-20">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 space-y-6 sm:space-y-10">
          {/* Hero / Editorial Overview */}
          <GlassCard variant="strong" className="p-5 sm:p-11 relative overflow-hidden">
            <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-[#9B55FF]/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-[#EAE1FF]/80 blur-3xl" />

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
              <div className="max-w-3xl">
                <Badge variant="secondary" className="mb-3.5 gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Zë Creative Studio • Services Classification
                </Badge>
                <h1 className="text-3xl sm:text-5xl font-extrabold text-[#171526] tracking-tight leading-tight">
                  Services by{" "}
                  <span className="gradient-text-violet">Zë</span>
                </h1>
                <p className="mt-4 text-sm sm:text-base text-[#77738D] leading-relaxed">
                  {SERVICES_BY_ZE_INTRO}
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <a href="#contact-services">
                    <Button variant="navy" size="lg">
                      Contact Services Team <ArrowRight className="w-4 h-4" />
                    </Button>
                  </a>
                  <a
                    href={`mailto:${SERVICES_BY_ZE_CONTACT.email}?subject=${encodeURIComponent(
                      "Services by Zë — Project Inquiry"
                    )}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full glass-pill text-xs sm:text-sm font-bold text-[#171526] hover:border-[#7952F5] transition-all"
                  >
                    <Mail className="w-4 h-4 text-[#7952F5]" />
                    {SERVICES_BY_ZE_CONTACT.email}
                  </a>
                  <a
                    href={SERVICES_BY_ZE_CONTACT.phoneHref}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full glass-pill text-xs sm:text-sm font-bold text-[#171526] hover:border-[#7952F5] transition-all"
                  >
                    <Phone className="w-4 h-4 text-[#7952F5]" />
                    {SERVICES_BY_ZE_CONTACT.phone}
                  </a>
                </div>
              </div>

              <div className="glass-panel rounded-3xl p-5 border border-white/85 shrink-0 lg:min-w-[260px]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#7952F5]">
                  Service Scope
                </p>
                <p className="text-3xl font-extrabold text-[#171526] mt-1">
                  7 Pillars
                </p>
                <p className="text-xs text-[#77738D] mt-1 leading-relaxed">
                  End-to-end brand, creative, media, events, production, sourcing, and digital capabilities.
                </p>
              </div>
            </div>

            {/* Quick-Jump Category Pills */}
            <div className="relative z-10 mt-7 pt-6 border-t border-[#EAE1FF] flex items-center gap-2 overflow-x-auto pb-1">
              {SERVICES_BY_ZE_CATEGORIES.map((cat) => (
                <a
                  key={cat.code}
                  href={`#service-${cat.code}`}
                  className="px-3.5 py-1.5 rounded-full bg-white/80 border border-[#EAE1FF] hover:border-[#7952F5] hover:text-[#7952F5] text-xs font-semibold text-[#171526] whitespace-nowrap transition-all"
                >
                  {cat.code}. {cat.title}
                </a>
              ))}
            </div>
          </GlassCard>

          {/* Service Categories & Scopes (7 Pillars) */}
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7952F5] block mb-1.5">
                  SERVICE CATEGORIES &amp; SCOPE
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171526] tracking-tight">
                  Capabilities Built for End-to-End Delivery
                </h2>
              </div>
              <Link
                href="/jobs"
                className="text-xs font-bold text-[#7952F5] hover:underline inline-flex items-center gap-1"
              >
                Looking for Open Roles Instead? Explore Opportunities{" "}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Mobile 2-Per-Line Service Grid + Selected Detail Drawer (< sm) */}
            <div className="sm:hidden space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                {SERVICES_BY_ZE_CATEGORIES.map((cat, idx) => {
                  const Icon = CATEGORY_ICONS[idx % CATEGORY_ICONS.length];
                  const isActive = cat.code === activeMobileService.code;
                  return (
                    <button
                      key={cat.code}
                      type="button"
                      onClick={() => setMobileActiveServiceCode(cat.code)}
                      className={`p-3 rounded-2xl border text-left flex flex-col justify-between gap-2 transition-all ${
                        isActive
                          ? "bg-[#EAE1FF] border-[#7952F5] text-[#171526] ring-1 ring-[#7952F5]/30 shadow-sm"
                          : "glass-panel border-white/80 text-[#77738D]"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                            isActive
                              ? "bg-[#7952F5] text-white"
                              : "bg-[#F4F0FF] text-[#7952F5]"
                          }`}
                        >
                          {cat.code}
                        </span>
                        <Icon className="w-4 h-4 text-[#7952F5] shrink-0" />
                      </div>
                      <span className="text-xs font-extrabold leading-snug line-clamp-2 text-[#171526]">
                        {cat.title}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Mobile Service Scope Card */}
              <GlassCard variant="strong" className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#7952F5] text-white text-[10px] font-extrabold">
                    {activeMobileService.code}
                  </span>
                  <span className="text-[10px] font-bold text-[#77738D]">
                    {activeMobileService.scopes.length} capabilities
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#171526]">
                  {activeMobileService.title}
                </h3>
                <p className="text-xs text-[#77738D] leading-relaxed">
                  {activeMobileService.summary}
                </p>
                <ul className="pt-3 border-t border-[#EAE1FF] grid grid-cols-1 gap-2">
                  {activeMobileService.scopes.map((scope) => (
                    <li
                      key={scope}
                      className="flex items-start gap-2 text-xs font-medium text-[#171526]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#7952F5] shrink-0 mt-0.5" />
                      <span>{scope}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-3 border-t border-[#EAE1FF]/80 flex items-center justify-between">
                  <a
                    href={`mailto:${SERVICES_BY_ZE_CONTACT.email}?subject=${encodeURIComponent(
                      `Services by Zë Inquiry: ${activeMobileService.code}. ${activeMobileService.title}`
                    )}`}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-[#7952F5]"
                  >
                    Inquire via Email <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href="#contact-services"
                    className="text-[11px] font-semibold text-[#77738D]"
                  >
                    Contact ↓
                  </a>
                </div>
              </GlassCard>
            </div>

            {/* Tablet / Desktop 2-Column Service Cards (>= sm) */}
            <div className="hidden sm:grid sm:grid-cols-2 gap-6">
              {SERVICES_BY_ZE_CATEGORIES.map((cat, idx) => {
                const Icon = CATEGORY_ICONS[idx % CATEGORY_ICONS.length];
                const isLastOdd = idx === SERVICES_BY_ZE_CATEGORIES.length - 1;
                return (
                  <motion.div
                    key={cat.code}
                    id={`service-${cat.code}`}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ duration: 0.25, delay: Math.min(idx * 0.04, 0.2) }}
                    className={`scroll-mt-28 ${isLastOdd ? "md:col-span-2" : ""}`}
                  >
                    <GlassCard
                      interactive
                      className="h-full p-6 sm:p-8 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-4 mb-4">
                          <div className="flex items-center gap-3">
                            <span className="px-2.5 py-1 rounded-xl bg-[#7952F5] text-white text-xs font-extrabold tracking-wider">
                              {cat.code}
                            </span>
                            <div className="w-10 h-10 rounded-2xl bg-[#F4F0FF] border border-[#EAE1FF] text-[#7952F5] flex items-center justify-center">
                              <Icon className="w-5 h-5" />
                            </div>
                          </div>
                          <span className="text-[11px] font-bold text-[#77738D] bg-white/80 border border-[#EAE1FF] px-3 py-1 rounded-full">
                            {cat.scopes.length} capabilities
                          </span>
                        </div>

                        <h3 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
                          {cat.title}
                        </h3>
                        <p className="mt-1.5 text-sm text-[#77738D] leading-relaxed">
                          {cat.summary}
                        </p>

                        <ul
                          className={`mt-5 pt-4 border-t border-[#EAE1FF] gap-2.5 ${
                            isLastOdd
                              ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
                              : "grid grid-cols-1 sm:grid-cols-2"
                          }`}
                        >
                          {cat.scopes.map((scope) => (
                            <li
                              key={scope}
                              className="flex items-start gap-2 text-xs font-medium text-[#171526]"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#7952F5] shrink-0 mt-0.5" />
                              <span className="leading-snug">{scope}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-6 pt-4 border-t border-[#EAE1FF]/80 flex items-center justify-between gap-3">
                        <a
                          href={`mailto:${SERVICES_BY_ZE_CONTACT.email}?subject=${encodeURIComponent(
                            `Services by Zë Inquiry: ${cat.code}. ${cat.title}`
                          )}`}
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#7952F5] hover:underline"
                        >
                          Inquire about {cat.title}{" "}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href="#contact-services"
                          className="text-[11px] font-semibold text-[#77738D] hover:text-[#171526]"
                        >
                          Contact info ↓
                        </a>
                      </div>
                    </GlassCard>
                  </motion.div>
                );
              })}
            </div>
          </section>

          {/* How Services by Zë Works */}
          <GlassCard variant="tinted" className="p-7 sm:p-11">
            <div className="max-w-2xl mb-8">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7952F5] block mb-2">
                HOW SERVICES BY ZË WORKS
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171526] tracking-tight">
                From Idea to Managed Execution
              </h2>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
              {HOW_IT_WORKS_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="glass-panel rounded-2xl sm:rounded-3xl p-4 sm:p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#7952F5] to-[#9B55FF] text-white font-extrabold text-xs flex items-center justify-center mb-3 sm:mb-4 shadow-sm">
                      {item.step}
                    </div>
                    <h3 className="text-xs sm:text-base font-extrabold text-[#171526] mb-1.5">
                      {item.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[#77738D] leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>

          {/* Direct Contact Panel (Email & Phone) */}
          <section id="contact-services" className="scroll-mt-28">
            <GlassCard variant="strong" className="p-7 sm:p-11 relative overflow-hidden">
              <div className="pointer-events-none absolute -top-20 right-0 w-72 h-72 rounded-full bg-[#7952F5]/12 blur-3xl" />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-6 space-y-3">
                  <Badge variant="primary">Direct Studio Desk</Badge>
                  <h2 className="text-2xl sm:text-4xl font-extrabold text-[#171526] tracking-tight">
                    Start a Project with{" "}
                    <span className="gradient-text-violet">Services by Zë</span>
                  </h2>
                  <p className="text-sm text-[#77738D] leading-relaxed">
                    Ready to build a brand, produce an event, source vendors, or launch a digital product? Reach our Services desk directly by email or phone.
                  </p>
                  <div className="pt-2 flex flex-wrap gap-3">
                    <Link href="/apply/client">
                      <Button variant="glass" size="md">
                        <Briefcase className="w-4 h-4 text-[#7952F5]" /> Apply as a Client Partner
                      </Button>
                    </Link>
                    <Link href="/jobs">
                      <Button variant="outline" size="md">
                        Explore Opportunities
                      </Button>
                    </Link>
                  </div>
                </div>

                <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Email Contact Card */}
                  <div className="p-5 rounded-3xl bg-white/85 border border-[#EAE1FF] shadow-sm flex flex-col justify-between gap-4">
                    <div>
                      <div className="w-10 h-10 rounded-2xl bg-[#F4F0FF] text-[#7952F5] flex items-center justify-center mb-3">
                        <Mail className="w-5 h-5" />
                      </div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#77738D]">
                        Email Us
                      </p>
                      <a
                        href={`mailto:${SERVICES_BY_ZE_CONTACT.email}?subject=${encodeURIComponent(
                          "Services by Zë — New Brief"
                        )}`}
                        className="mt-1 block text-sm font-extrabold text-[#171526] hover:text-[#7952F5] break-all transition-colors"
                      >
                        {SERVICES_BY_ZE_CONTACT.email}
                      </a>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={`mailto:${SERVICES_BY_ZE_CONTACT.email}`}
                        className="px-3.5 py-1.5 rounded-full bg-[#171526] text-white text-xs font-bold hover:bg-[#24203B] transition-colors"
                      >
                        Send Email
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy("email", SERVICES_BY_ZE_CONTACT.email)
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#EAE1FF] text-xs font-semibold text-[#77738D] hover:text-[#171526] hover:border-[#7952F5]"
                      >
                        {copiedField === "email" ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Phone Contact Card */}
                  <div className="p-5 rounded-3xl bg-white/85 border border-[#EAE1FF] shadow-sm flex flex-col justify-between gap-4">
                    <div>
                      <div className="w-10 h-10 rounded-2xl bg-[#F4F0FF] text-[#7952F5] flex items-center justify-center mb-3">
                        <Phone className="w-5 h-5" />
                      </div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#77738D]">
                        Call / WhatsApp
                      </p>
                      <a
                        href={SERVICES_BY_ZE_CONTACT.phoneHref}
                        className="mt-1 block text-sm font-extrabold text-[#171526] hover:text-[#7952F5] transition-colors"
                      >
                        {SERVICES_BY_ZE_CONTACT.phone}
                      </a>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={SERVICES_BY_ZE_CONTACT.phoneHref}
                        className="px-3.5 py-1.5 rounded-full bg-[#7952F5] text-white text-xs font-bold hover:bg-[#6644E0] transition-colors"
                      >
                        Call Number
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy("phone", SERVICES_BY_ZE_CONTACT.phone)
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#EAE1FF] text-xs font-semibold text-[#77738D] hover:text-[#171526] hover:border-[#7952F5]"
                      >
                        {copiedField === "phone" ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </GlassCard>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
