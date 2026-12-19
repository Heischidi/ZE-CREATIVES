"use client";

import Link from "next/link";
import { Globe, Mail, Phone, Share2, Compass, ShieldCheck } from "lucide-react";
import { ZeLogo } from "@/components/ui/ZeLogo";
import { SERVICES_BY_ZE_CONTACT } from "@/lib/servicesByZe";

const footerLinks = {
  Discover: [
    { label: "Homepage", href: "/" },
    { label: "Opportunities", href: "/jobs" },
    { label: "Services by Zë", href: "/services" },
    { label: "Creatives Directory", href: "/creatives" },
    { label: "THE BLOG", href: "/jobs?tab=explore" },
  ],
  "For Creatives": [
    { label: "Apply as a Creative", href: "/apply/creative" },
    { label: "Creative Sign In", href: "/sign-in" },
    { label: "QR Verification Pass", href: "/creatives" },
  ],
  "For Clients": [
    { label: "Apply & Hire Talent", href: "/apply/client" },
    { label: "Services by Zë", href: "/services" },
    { label: "Explore Talent", href: "/creatives" },
    { label: "Client Sign In", href: "/sign-in" },
  ],
  Platform: [
    { label: "How It Works", href: "/#how-it-works" },
    { label: "Trust & Vetting", href: "/#for-clients" },
    { label: "Sign In", href: "/sign-in" },
  ],
};

const mobileQuickLinks = [
  { label: "Opportunities", href: "/jobs" },
  { label: "Services", href: "/services" },
  { label: "Creatives", href: "/creatives" },
  { label: "THE BLOG", href: "/jobs?tab=explore" },
  { label: "Apply Creative", href: "/apply/creative" },
  { label: "Hire Talent", href: "/apply/client" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "Sign In", href: "/sign-in" },
];

export function Footer() {
  return (
    <footer className="relative bg-gradient-to-b from-[#FCFAFF] to-[#F4F0FF] border-t border-[#EAE1FF] text-[#171526]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 md:py-14 lg:py-16">
        <div className="glass-panel rounded-2xl md:rounded-3xl p-4 md:p-8 lg:p-10">
          {/* Drastically Compact Mobile Footer (< md) */}
          <div className="md:hidden">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EAE1FF]">
              <Link href="/" className="inline-flex items-center">
                <ZeLogo size="sm" />
              </Link>
              <div className="flex items-center gap-1.5">
                {[
                  { Icon: Globe, href: "/", label: "Platform" },
                  { Icon: Share2, href: "/creatives", label: "Creatives" },
                  { Icon: Compass, href: "/jobs", label: "Opportunities" },
                  {
                    Icon: Mail,
                    href: `mailto:${SERVICES_BY_ZE_CONTACT.email}`,
                    label: "Email Zë",
                  },
                ].map(({ Icon, href, label }) => (
                  <Link
                    key={label}
                    href={href}
                    aria-label={label}
                    className="w-7 h-7 rounded-full bg-white/80 border border-[#EAE1FF] hover:border-[#7952F5] hover:text-[#7952F5] transition-colors flex items-center justify-center text-[#77738D]"
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </Link>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-x-1.5 gap-y-2 py-3 text-center">
              {mobileQuickLinks.map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  className="text-[10px] font-semibold text-[#77738D] hover:text-[#7952F5] leading-tight truncate transition-colors"
                >
                  {link.label}
                </Link>
              ))}
            </div>

            <div className="border-t border-[#EAE1FF] pt-2 pb-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] font-semibold text-[#77738D]">
              <a
                href={`mailto:${SERVICES_BY_ZE_CONTACT.email}`}
                className="inline-flex items-center gap-1 hover:text-[#7952F5]"
              >
                <Mail className="w-3 h-3 text-[#7952F5]" />
                {SERVICES_BY_ZE_CONTACT.email}
              </a>
              <a
                href={SERVICES_BY_ZE_CONTACT.phoneHref}
                className="inline-flex items-center gap-1 hover:text-[#7952F5]"
              >
                <Phone className="w-3 h-3 text-[#7952F5]" />
                {SERVICES_BY_ZE_CONTACT.phone}
              </a>
            </div>

            <div className="border-t border-[#EAE1FF] pt-2.5 flex items-center justify-between gap-2 text-[10px] text-[#77738D]">
              <p>© {new Date().getFullYear()} Zë | Creatives Studio</p>
              <p className="font-semibold text-[#7952F5]">Vetted Talent</p>
            </div>
          </div>

          {/* Full Desktop / Tablet Footer (>= md) */}
          <div className="hidden md:block">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-10 mb-10">
              {/* Brand & Identity */}
              <div className="md:col-span-4">
                <Link href="/" className="inline-flex items-center mb-3.5">
                  <ZeLogo size="sm" />
                </Link>
                <p className="text-xs sm:text-sm text-[#77738D] leading-relaxed max-w-xs mb-5">
                  Africa&apos;s curated creative talent hub connecting vetted creatives
                  and visionary studios through verified credentials.
                </p>
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[#7952F5] mb-4">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Every Creative &amp; Client is manually vetted</span>
                </div>
                <div className="space-y-1.5 mb-5 text-xs font-semibold text-[#171526]">
                  <a
                    href={`mailto:${SERVICES_BY_ZE_CONTACT.email}`}
                    className="flex items-center gap-2 hover:text-[#7952F5] transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#7952F5] shrink-0" />
                    <span>{SERVICES_BY_ZE_CONTACT.email}</span>
                  </a>
                  <a
                    href={SERVICES_BY_ZE_CONTACT.phoneHref}
                    className="flex items-center gap-2 hover:text-[#7952F5] transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#7952F5] shrink-0" />
                    <span>{SERVICES_BY_ZE_CONTACT.phone}</span>
                  </a>
                </div>
                <div className="flex gap-2.5">
                  {[
                    { Icon: Globe, href: "/", label: "Platform" },
                    { Icon: Share2, href: "/creatives", label: "Creatives" },
                    { Icon: Compass, href: "/jobs", label: "Opportunities" },
                    {
                      Icon: Mail,
                      href: `mailto:${SERVICES_BY_ZE_CONTACT.email}`,
                      label: "Email Zë",
                    },
                  ].map(({ Icon, href, label }) => (
                    <Link
                      key={label}
                      href={href}
                      aria-label={label}
                      className="w-9 h-9 rounded-full bg-white/80 border border-[#EAE1FF] hover:border-[#7952F5] hover:text-[#7952F5] transition-colors flex items-center justify-center text-[#77738D] shadow-sm"
                    >
                      <Icon className="w-4 h-4" />
                    </Link>
                  ))}
                </div>
              </div>

              {/* Navigation Columns */}
              <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-6">
                {Object.entries(footerLinks).map(([category, links]) => (
                  <div key={category}>
                    <h4 className="font-bold text-[#171526] mb-3.5 text-xs uppercase tracking-wider">
                      {category}
                    </h4>
                    <ul className="space-y-2.5">
                      {links.map((link) => (
                        <li key={link.label}>
                          <Link
                            href={link.href}
                            className="text-[#77738D] hover:text-[#7952F5] text-xs font-medium transition-colors"
                          >
                            {link.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Bar */}
            <div className="border-t border-[#EAE1FF] pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#77738D]">
              <p>© {new Date().getFullYear()} Zë | Creatives Studio. All rights reserved.</p>
              <p className="font-medium text-[#7952F5]">
                Vetted Talent • Verified Opportunities
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
