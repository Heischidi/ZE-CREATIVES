"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ShieldCheck,
  UploadCloud,
  Plus,
  Trash2,
  Image as ImageIcon,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { clientApplicationsApi, publicApi } from "@/lib/api";
import { compressImageToDataUrl } from "@/lib/imageUpload";
import { GoogleAuthButton, GoogleProfileInfo } from "@/components/auth/GoogleAuthButton";
import {
  REGISTRATION_ONBOARDING_STORAGE_KEY,
  ClientOnboardingPayload,
  useOnboardingStore,
} from "@/store/onboarding";

interface FormerProjectDraft {
  title: string;
  role: string;
  link: string;
  description: string;
  image_url: string;
}

export default function ClientApplicationPage() {
  const { openWizard } = useOnboardingStore();
  const [googleVerified, setGoogleVerified] = useState(false);
  const [onboardingPath, setOnboardingPath] = useState<ClientOnboardingPayload | null>(null);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    username: "",
    phone: "",
    organisationName: "",
    industry: "Tech & SaaS",
    companySize: "11-50 employees",
    website: "",
    portfolioLink: "",
    location: "",
    intendedUse: "",
  });

  const [formerProjects, setFormerProjects] = useState<FormerProjectDraft[]>([
    { title: "", role: "", link: "", description: "", image_url: "" },
  ]);

  const [idType, setIdType] = useState("Driver's License");
  const [idFrontDoc, setIdFrontDoc] = useState<{ filename: string; data_url: string } | null>(null);
  const [idBackDoc, setIdBackDoc] = useState<{ filename: string; data_url: string } | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    reason?: string | null;
  }>({ checking: false, available: null });

  useEffect(() => {
    const clean = formData.username.trim().replace(/^@+/, "").toLowerCase();
    if (!clean || clean.length < 3) {
      setUsernameStatus({ checking: false, available: null });
      return;
    }
    setUsernameStatus({ checking: true, available: null });
    const timer = setTimeout(async () => {
      try {
        const res = await publicApi.checkUsername(clean);
        setUsernameStatus({
          checking: false,
          available: Boolean(res.data?.available),
          reason: res.data?.reason || null,
        });
      } catch {
        setUsernameStatus({ checking: false, available: null });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [formData.username]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = sessionStorage.getItem("ze_google_onboarding");
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as GoogleProfileInfo;
        setFormData((prev) => ({
          ...prev,
          firstName: parsed.first_name || prev.firstName,
          lastName: parsed.last_name || prev.lastName,
          email: parsed.email || prev.email,
        }));
        setGoogleVerified(true);
      } catch {
        // Ignore malformed storage
      }
    }

    const rawOnboarding = sessionStorage.getItem(REGISTRATION_ONBOARDING_STORAGE_KEY);
    if (rawOnboarding) {
      try {
        const parsed = JSON.parse(rawOnboarding) as ClientOnboardingPayload;
        if (parsed?.role === "client") {
          setOnboardingPath(parsed);
          setFormData((prev) => ({
            ...prev,
            industry: parsed.industry || prev.industry,
            companySize: parsed.companySize || prev.companySize,
            intendedUse:
              prev.intendedUse ||
              `Service Needed: ${parsed.serviceNeed}. Creative Disciplines: ${parsed.disciplines.join(", ")}. Expected Timeline: ${parsed.timeline}.`,
          }));
        }
      } catch {
        // Ignore malformed onboarding storage
      }
    }
  }, []);

  const handleGooglePrefill = (info: GoogleProfileInfo) => {
    setFormData((prev) => ({
      ...prev,
      firstName: info.first_name || prev.firstName,
      lastName: info.last_name || prev.lastName,
      email: info.email || prev.email,
    }));
    setGoogleVerified(true);
  };

  const handleProjectChange = (
    idx: number,
    field: keyof FormerProjectDraft,
    value: string
  ) => {
    setFormerProjects((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p))
    );
  };

  const handleProjectImageUpload = async (idx: number, file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 1000, 0.8);
      handleProjectChange(idx, "image_url", dataUrl);
    } catch {
      setError("Could not process project image.");
    }
  };

  const handleIdUpload = async (side: "front" | "back", file?: File) => {
    if (!file) return;
    setIsUploadingDoc(true);
    setError("");
    try {
      const dataUrl = await compressImageToDataUrl(file, 1200, 0.82);
      if (side === "front") {
        setIdFrontDoc({ filename: file.name, data_url: dataUrl });
      } else {
        setIdBackDoc({ filename: file.name, data_url: dataUrl });
      }
    } catch {
      setError("Could not process the identification picture. Please upload a JPG or PNG image.");
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanUsername = formData.username.trim().replace(/^@+/, "").toLowerCase();
    if (!cleanUsername || cleanUsername.length < 3) {
      setError("Please choose a username (at least 3 characters).");
      return;
    }
    if (usernameStatus.available === false) {
      setError(usernameStatus.reason || "That username is unavailable. Please choose another.");
      return;
    }

    if (!idFrontDoc) {
      setError(
        "Please upload a picture of your Means of Identification (Driver's License, International Passport, or NIN) before submitting."
      );
      return;
    }

    const validFormerProjects = formerProjects.filter(
      (p) => p.title.trim() || p.description.trim() || p.link.trim()
    );

    const supportingDocs = [
      {
        id_type: idType,
        side: "front",
        filename: idFrontDoc.filename,
        data_url: idFrontDoc.data_url,
      },
      ...(idBackDoc
        ? [
            {
              id_type: idType,
              side: "back",
              filename: idBackDoc.filename,
              data_url: idBackDoc.data_url,
            },
          ]
        : []),
    ];

    setIsSubmitting(true);
    try {
      await clientApplicationsApi.submit({
        first_name: formData.firstName,
        last_name: formData.lastName,
        email: formData.email,
        username: cleanUsername,
        phone: formData.phone,
        organisation_name: formData.organisationName,
        industry: formData.industry,
        website: formData.website || undefined,
        company_size: formData.companySize,
        location: formData.location || undefined,
        portfolio_links: [formData.website, formData.portfolioLink].filter(Boolean),
        former_projects: validFormerProjects,
        supporting_documents: supportingDocs,
        intended_use: formData.intendedUse || undefined,
      });
      if (typeof window !== "undefined") {
        sessionStorage.removeItem("ze_google_onboarding");
        sessionStorage.removeItem(REGISTRATION_ONBOARDING_STORAGE_KEY);
      }
      setIsSubmitted(true);
    } catch (err: any) {
      setError(
        err?.response?.data?.detail ||
          "Could not submit your client application. Please check your details and try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FCFAFF]">
      <Navbar />

      <main className="flex-1 pt-24 pb-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="text-center max-w-2xl mx-auto mb-10">
            <Badge variant="secondary" className="mb-3">
              Client &amp; Employer Vetting
            </Badge>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#171526]">
              Apply as a Client / Employer
            </h1>
            <p className="mt-2 text-sm text-[#777386]">
              Submit your company details, portfolio/past campaigns, and representative ID picture
              for Super Admin vetting. Your Client Hiring Workspace will be created only once
              approved.
            </p>
          </div>

          {isSubmitted ? (
            <div className="p-10 rounded-3xl bg-white border border-[#EEEAF5] text-center shadow-sm">
              <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-bold text-[#171526]">
                Request Received for Vetting
              </h2>
              <p className="mt-3 text-sm text-[#777386] max-w-lg mx-auto leading-relaxed">
                Thank you, <strong>{formData.firstName}</strong>! We have sent a confirmation
                email to <strong>{formData.email}</strong>. Our Super Admin team will vet{" "}
                <strong>{formData.organisationName}</strong>, your former projects, and
                identification document, then email you back with the results.
              </p>
              <div className="mt-8">
                <Link href="/">
                  <Button variant="primary" className="rounded-full px-8">
                    Return to Homepage
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="p-8 sm:p-10 rounded-3xl bg-white border border-[#EEEAF5] shadow-sm">
              {/* Guided Onboarding Path Banner */}
              {onboardingPath && (
                <div className="mb-6 p-4 rounded-2xl bg-[#FCFAFF] border border-[#7957F5]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#7957F5] text-white text-[10px] font-bold">
                        {onboardingPath.serviceNeed}
                      </span>
                      <span className="text-[11px] font-semibold text-[#777386]">
                        {onboardingPath.timeline}
                      </span>
                    </div>
                    <p className="text-xs text-[#171526] font-semibold">
                      Disciplines: {onboardingPath.disciplines.join(", ")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openWizard()}
                    className="self-start sm:self-center px-3.5 py-1.5 rounded-full border border-[#EEEAF5] bg-white text-xs font-bold text-[#7957F5] hover:border-[#7957F5] transition-colors shrink-0"
                  >
                    Retake Quiz
                  </button>
                </div>
              )}

              {/* Google Pre-fill Banner or Button */}
              {googleVerified ? (
                <div className="mb-8 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-emerald-900">
                        Google Account Connected ({formData.email})
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Complete your organisation profile, past projects, and ID verification below
                        to submit for Super Admin vetting.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mb-8">
                  <GoogleAuthButton
                    defaultRole="client"
                    label="Continue with Google to Pre-fill Details"
                    onError={(msg) => setError(msg)}
                    onGoogleVerified={handleGooglePrefill}
                  />
                  <div className="relative flex items-center justify-center mt-6">
                    <div className="w-full border-t border-[#EEEAF5]" />
                    <span className="bg-white px-3 text-[10px] font-bold uppercase tracking-widest text-[#777386] whitespace-nowrap">
                      Client Vetting Application
                    </span>
                    <div className="w-full border-t border-[#EEEAF5]" />
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3.5 mb-6 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-8">
                {/* 1. Representative Details */}
                <div>
                  <h3 className="text-sm font-bold text-[#171526] uppercase tracking-wider mb-4 pb-2 border-b border-[#EEEAF5]">
                    1. Contact Representative
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="First Name"
                      required
                      value={formData.firstName}
                      onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                      placeholder="First name"
                    />
                    <Input
                      label="Last Name"
                      required
                      value={formData.lastName}
                      onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                      placeholder="Last name"
                    />
                    <Input
                      label="Work Email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="you@yourcompany.com"
                    />
                    <Input
                      label="Phone Number"
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+234 800 000 0000"
                    />
                  </div>

                  {/* Chosen Username & Unique Client ID Preview */}
                  <div className="mt-4 p-4 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] space-y-2">
                    <Input
                      label="Choose Your Username (@handle)"
                      required
                      value={formData.username}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          username: e.target.value.replace(/^@+/, "").toLowerCase(),
                        })
                      }
                      placeholder="e.g. apex_studios"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      {usernameStatus.checking ? (
                        <span className="text-[#777386]">Checking username availability...</span>
                      ) : usernameStatus.available === true ? (
                        <span className="font-bold text-emerald-700">
                          ✓ @{formData.username} is available!
                        </span>
                      ) : usernameStatus.available === false ? (
                        <span className="font-bold text-rose-600">
                          ✕ {usernameStatus.reason || "Username unavailable"}
                        </span>
                      ) : (
                        <span className="text-[#777386]">
                          3–30 chars (lowercase letters, numbers, dots, underscores, hyphens)
                        </span>
                      )}
                      <span className="text-[#7957F5] font-semibold">
                        Unique Client ID (e.g. ZEC-CL-XXXXXX) assigned upon approval
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Organisation Details */}
                <div>
                  <h3 className="text-sm font-bold text-[#171526] uppercase tracking-wider mb-4 pb-2 border-b border-[#EEEAF5]">
                    2. Organisation &amp; Portfolio Details
                  </h3>
                  <div className="space-y-4">
                    <Input
                      label="Company / Studio Name"
                      required
                      value={formData.organisationName}
                      onChange={(e) =>
                        setFormData({ ...formData, organisationName: e.target.value })
                      }
                      placeholder="Company or studio name"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#171526] uppercase tracking-wider mb-1.5">
                          Industry / Domain
                        </label>
                        <select
                          value={formData.industry}
                          onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                          className="w-full rounded-2xl bg-white border border-[#EEEAF5] px-4 py-3 text-sm text-[#171526] outline-none focus:border-[#7957F5]"
                        >
                          <option value="Tech & SaaS">Tech &amp; SaaS</option>
                          <option value="Design & Creative Agency">Design &amp; Creative Agency</option>
                          <option value="Fashion & Luxury">Fashion &amp; Luxury</option>
                          <option value="Fintech & Web3">Fintech &amp; Web3</option>
                          <option value="Media & Publishing">Media &amp; Publishing</option>
                          <option value="Entertainment & Gaming">Entertainment &amp; Gaming</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#171526] uppercase tracking-wider mb-1.5">
                          Company Size
                        </label>
                        <select
                          value={formData.companySize}
                          onChange={(e) => setFormData({ ...formData, companySize: e.target.value })}
                          className="w-full rounded-2xl bg-white border border-[#EEEAF5] px-4 py-3 text-sm text-[#171526] outline-none focus:border-[#7957F5]"
                        >
                          <option value="1-10 employees">1-10 employees</option>
                          <option value="11-50 employees">11-50 employees</option>
                          <option value="51-200 employees">51-200 employees</option>
                          <option value="201-500 employees">201-500 employees</option>
                          <option value="500+ employees">500+ employees</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Website / Portfolio URL"
                        type="url"
                        required
                        value={formData.website}
                        onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                        placeholder="https://yourcompany.com"
                      />
                      <Input
                        label="Company Showcase Link (Optional)"
                        type="url"
                        value={formData.portfolioLink}
                        onChange={(e) =>
                          setFormData({ ...formData, portfolioLink: e.target.value })
                        }
                        placeholder="https://behance.net/yourstudio"
                      />
                    </div>

                    <Input
                      label="Headquarters Location"
                      required
                      value={formData.location}
                      onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                      placeholder="City, Country"
                    />

                    <div>
                      <label className="block text-xs font-semibold text-[#171526] uppercase tracking-wider mb-2">
                        What creative talents or roles are you looking to hire?
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={formData.intendedUse}
                        onChange={(e) => setFormData({ ...formData, intendedUse: e.target.value })}
                        placeholder="Briefly describe your upcoming project, disciplines needed, and timeline..."
                        className="w-full rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] p-4 text-sm text-[#171526] outline-none focus:border-[#7957F5] focus:bg-white transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Former Projects / Past Campaigns */}
                <div>
                  <h3 className="text-sm font-bold text-[#171526] uppercase tracking-wider mb-4 pb-2 border-b border-[#EEEAF5]">
                    3. Former Projects &amp; Past Campaigns
                  </h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#777386]">
                        Share past projects or brand campaigns your company has shipped.
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormerProjects((prev) => [
                            ...prev,
                            { title: "", role: "", link: "", description: "", image_url: "" },
                          ])
                        }
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#7957F5] hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Project
                      </button>
                    </div>

                    {formerProjects.map((proj, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#171526]">
                            Project #{idx + 1}
                          </span>
                          {formerProjects.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setFormerProjects((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-rose-500 hover:text-rose-700 text-xs flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Remove
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <Input
                            label="Project / Campaign Name"
                            value={proj.title}
                            onChange={(e) => handleProjectChange(idx, "title", e.target.value)}
                            placeholder="e.g. Product Launch Campaign"
                          />
                          <Input
                            label="Project Link (Optional)"
                            type="url"
                            value={proj.link}
                            onChange={(e) => handleProjectChange(idx, "link", e.target.value)}
                            placeholder="https://yourcompany.com/work"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#171526] uppercase tracking-wider mb-1">
                            Description
                          </label>
                          <textarea
                            rows={2}
                            value={proj.description}
                            onChange={(e) =>
                              handleProjectChange(idx, "description", e.target.value)
                            }
                            placeholder="Brief overview of the project..."
                            className="w-full rounded-xl bg-white border border-[#EEEAF5] p-3 text-xs text-[#171526] outline-none focus:border-[#7957F5]"
                          />
                        </div>

                        <div className="flex items-center gap-3">
                          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#EEEAF5] hover:border-[#7957F5] text-xs font-semibold text-[#171526] cursor-pointer">
                            <ImageIcon className="w-3.5 h-3.5 text-[#7957F5]" />
                            {proj.image_url ? "Replace Image" : "Upload Project Image (Optional)"}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleProjectImageUpload(idx, e.target.files?.[0])}
                            />
                          </label>
                          {proj.image_url && (
                            <img
                              src={proj.image_url}
                              alt="Project preview"
                              className="h-12 w-20 object-cover rounded-lg border border-[#EEEAF5]"
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Means of Identification (KYC Picture Upload) */}
                <div>
                  <h3 className="text-sm font-bold text-[#171526] uppercase tracking-wider mb-4 pb-2 border-b border-[#EEEAF5]">
                    4. Means of Identification (KYC Picture Upload)
                  </h3>
                  <div className="p-5 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#171526] uppercase tracking-wider mb-1.5">
                        Select Representative Identification Type
                      </label>
                      <select
                        value={idType}
                        onChange={(e) => setIdType(e.target.value)}
                        className="w-full rounded-2xl bg-white border border-[#EEEAF5] px-4 py-3 text-sm text-[#171526] outline-none focus:border-[#7957F5]"
                      >
                        <option value="Driver's License">Driver&apos;s License</option>
                        <option value="International Passport">International Passport</option>
                        <option value="National Identification Number (NIN)">
                          National Identification Number (NIN)
                        </option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 rounded-2xl bg-white border border-dashed border-[#7957F5]/40 text-center">
                        <p className="text-xs font-bold text-[#171526] mb-1">
                          Front of {idType} *
                        </p>
                        <p className="text-[11px] text-[#777386] mb-3">
                          Clear photo (JPG/PNG) showing photo &amp; details
                        </p>
                        {idFrontDoc ? (
                          <div className="space-y-2">
                            <img
                              src={idFrontDoc.data_url}
                              alt="ID Front Preview"
                              className="w-full h-36 object-cover rounded-xl border border-[#EEEAF5]"
                            />
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-emerald-700 font-semibold truncate max-w-[140px]">
                                {idFrontDoc.filename}
                              </span>
                              <button
                                type="button"
                                onClick={() => setIdFrontDoc(null)}
                                className="text-rose-600 font-bold hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label className="inline-flex flex-col items-center justify-center w-full py-5 cursor-pointer hover:bg-[#FCFAFF] rounded-xl transition-colors">
                            <UploadCloud className="w-7 h-7 text-[#7957F5] mb-1.5" />
                            <span className="text-xs font-bold text-[#7957F5]">
                              {isUploadingDoc ? "Processing..." : "Upload Front Picture"}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleIdUpload("front", e.target.files?.[0])}
                            />
                          </label>
                        )}
                      </div>

                      <div className="p-4 rounded-2xl bg-white border border-dashed border-[#EEEAF5] text-center">
                        <p className="text-xs font-bold text-[#171526] mb-1">
                          Back of {idType} (Optional)
                        </p>
                        <p className="text-[11px] text-[#777386] mb-3">
                          Upload if your ID has details on the back
                        </p>
                        {idBackDoc ? (
                          <div className="space-y-2">
                            <img
                              src={idBackDoc.data_url}
                              alt="ID Back Preview"
                              className="w-full h-36 object-cover rounded-xl border border-[#EEEAF5]"
                            />
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-emerald-700 font-semibold truncate max-w-[140px]">
                                {idBackDoc.filename}
                              </span>
                              <button
                                type="button"
                                onClick={() => setIdBackDoc(null)}
                                className="text-rose-600 font-bold hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label className="inline-flex flex-col items-center justify-center w-full py-5 cursor-pointer hover:bg-[#FCFAFF] rounded-xl transition-colors">
                            <UploadCloud className="w-7 h-7 text-[#777386] mb-1.5" />
                            <span className="text-xs font-bold text-[#171526]">
                              Upload Back Picture
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleIdUpload("back", e.target.files?.[0])}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  isLoading={isSubmitting}
                  className="w-full rounded-full shadow-lg"
                >
                  Request Client Membership &amp; Submit ID for Vetting
                </Button>
              </form>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
