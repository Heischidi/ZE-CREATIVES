"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  ShieldCheck,
  UploadCloud,
  Plus,
  Trash2,
  Image as ImageIcon,
  ArrowRight,
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Lock,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { GlassCard } from "@/components/ui/GlassCard";
import { clientApplicationsApi, publicApi } from "@/lib/api";
import { compressImageToDataUrl } from "@/lib/imageUpload";
import {
  GoogleAuthButton,
  GoogleProfileInfo,
} from "@/components/auth/GoogleAuthButton";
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

const STEPS = [
  { num: 1, label: "Representative & @Handle" },
  { num: 2, label: "Organisation Profile" },
  { num: 3, label: "Past Projects & Brief" },
  { num: 4, label: "ID Verification" },
];

export default function ClientApplicationPage() {
  const router = useRouter();
  const { openWizard } = useOnboardingStore();
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [googleVerified, setGoogleVerified] = useState(false);
  const [onboardingPath, setOnboardingPath] =
    useState<ClientOnboardingPayload | null>(null);

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    username: "",
    password: "",
    confirmPassword: "",
    phone: "",
    organisationName: "",
    industry: "Tech & SaaS",
    companySize: "11-50 employees",
    website: "",
    portfolioLink: "",
    location: "",
    intendedUse: "",
  });
  const [showPassword, setShowPassword] = useState(false);

  const [formerProjects, setFormerProjects] = useState<FormerProjectDraft[]>([
    { title: "", role: "", link: "", description: "", image_url: "" },
  ]);

  const [idType, setIdType] = useState("Driver's License");
  const [idFrontDoc, setIdFrontDoc] = useState<{
    filename: string;
    data_url: string;
  } | null>(null);
  const [idBackDoc, setIdBackDoc] = useState<{
    filename: string;
    data_url: string;
  } | null>(null);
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

    const rawOnboarding = sessionStorage.getItem(
      REGISTRATION_ONBOARDING_STORAGE_KEY
    );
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
              `Service Needed: ${parsed.serviceNeed}. Creative Disciplines: ${parsed.disciplines.join(
                ", "
              )}. Expected Timeline: ${parsed.timeline}.`,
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
      setError(
        "Could not process the identification picture. Please upload a JPG or PNG image."
      );
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const validateStep = (step: number): boolean => {
    setError("");
    if (step === 1) {
      if (
        !formData.firstName.trim() ||
        !formData.lastName.trim() ||
        !formData.email.trim() ||
        !formData.phone.trim()
      ) {
        setError(
          "Please fill in the representative first name, last name, work email, and phone number."
        );
        return false;
      }
      const cleanUsername = formData.username
        .trim()
        .replace(/^@+/, "")
        .toLowerCase();
      if (!cleanUsername || cleanUsername.length < 3) {
        setError("Please choose a username (at least 3 characters).");
        return false;
      }
      if (usernameStatus.available === false) {
        setError(
          usernameStatus.reason ||
            "That username is unavailable. Please choose another."
        );
        return false;
      }
      if (!googleVerified) {
        if (!formData.password || formData.password.length < 8) {
          setError(
            "Please create a password (at least 8 characters) so you can log in once approved."
          );
          return false;
        }
        if (formData.password !== formData.confirmPassword) {
          setError("Password and Confirm Password do not match.");
          return false;
        }
      } else if (formData.password) {
        if (formData.password.length < 8) {
          setError("Your password must be at least 8 characters.");
          return false;
        }
        if (formData.password !== formData.confirmPassword) {
          setError("Password and Confirm Password do not match.");
          return false;
        }
      }
    }

    if (step === 2) {
      if (
        !formData.organisationName.trim() ||
        !formData.website.trim() ||
        !formData.location.trim()
      ) {
        setError(
          "Please provide your organisation name, website/portfolio URL, and headquarters location."
        );
        return false;
      }
    }

    if (step === 3) {
      if (!formData.intendedUse.trim()) {
        setError(
          "Please describe the creative talents or roles you are looking to hire."
        );
        return false;
      }
    }

    return true;
  };

  const handleNextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(4, prev + 1) as 1 | 2 | 3 | 4);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 120, behavior: "smooth" });
      }
    }
  };

  const handleStepClick = (targetStep: 1 | 2 | 3 | 4) => {
    if (targetStep < currentStep) {
      setError("");
      setCurrentStep(targetStep);
      return;
    }
    if (targetStep === currentStep + 1 && validateStep(currentStep)) {
      setCurrentStep(targetStep);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) {
      return;
    }

    const cleanUsername = formData.username
      .trim()
      .replace(/^@+/, "")
      .toLowerCase();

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
        password: formData.password || undefined,
        phone: formData.phone,
        organisation_name: formData.organisationName,
        industry: formData.industry,
        website: formData.website || undefined,
        company_size: formData.companySize,
        location: formData.location || undefined,
        portfolio_links: [formData.website, formData.portfolioLink].filter(
          Boolean
        ),
        former_projects: validFormerProjects,
        supporting_documents: supportingDocs,
        intended_use: formData.intendedUse || undefined,
      });
      if (typeof window !== "undefined") {
        sessionStorage.removeItem("ze_google_onboarding");
        sessionStorage.removeItem(REGISTRATION_ONBOARDING_STORAGE_KEY);
        sessionStorage.setItem(
          "ze_pending_approval_banner",
          JSON.stringify({
            role: "client",
            firstName: formData.firstName,
            email: formData.email,
            organisationName: formData.organisationName,
            submittedAt: new Date().toISOString(),
          })
        );
      }
      setIsSubmitted(true);
      router.push("/jobs?pending=1&role=client");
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
    <div className="min-h-screen flex flex-col ambient-mesh-bg text-[#171526]">
      <Navbar />

      <main className="flex-1 pt-28 sm:pt-32 pb-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="text-center max-w-2xl mx-auto mb-8">
            <Badge variant="secondary" className="mb-3">
              Client &amp; Employer Vetting
            </Badge>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#171526] tracking-tight">
              Apply as a{" "}
              <span className="gradient-text-violet">Client / Employer</span>
            </h1>
            <p className="mt-2 text-sm text-[#77738D]">
              Submit your company details, portfolio/past campaigns, and
              representative ID picture for Super Admin vetting. Your Client
              Hiring Workspace will be created only once approved.
            </p>
          </div>

          {isSubmitted ? (
            <GlassCard variant="strong" className="p-10 text-center">
              <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4 border border-emerald-200">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-extrabold text-[#171526]">
                Request Received for Vetting
              </h2>
              <p className="mt-3 text-sm text-[#77738D] max-w-lg mx-auto leading-relaxed">
                Thank you, <strong>{formData.firstName}</strong>! We have sent
                a confirmation email to <strong>{formData.email}</strong>. Our
                Super Admin team will vet{" "}
                <strong>{formData.organisationName}</strong>, your former
                projects, and identification document, then email you back with
                the results.
              </p>
              <div className="mt-8">
                <Link href="/jobs?pending=1&role=client">
                  <Button variant="navy" size="lg">
                    Explore Opportunities <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            </GlassCard>
          ) : (
            <GlassCard variant="strong" className="p-6 sm:p-10">
              {/* 4-Step Interactive Progress Header */}
              <div className="mb-8">
                <div className="grid grid-cols-4 gap-2 mb-3">
                  {STEPS.map((s) => {
                    const isDone = s.num < currentStep;
                    const isActive = s.num === currentStep;
                    return (
                      <button
                        key={s.num}
                        type="button"
                        onClick={() => handleStepClick(s.num as 1 | 2 | 3 | 4)}
                        className="text-left group"
                      >
                        <div className="flex items-center gap-2 mb-1.5">
                          <span
                            className={`w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center transition-all shrink-0 ${
                              isActive
                                ? "bg-gradient-to-br from-[#7952F5] to-[#9B55FF] text-white shadow-sm"
                                : isDone
                                ? "bg-[#EAE1FF] text-[#7952F5]"
                                : "bg-[#F4F0FF] text-[#77738D] border border-[#EAE1FF]"
                            }`}
                          >
                            {isDone ? <Check className="w-3.5 h-3.5" /> : s.num}
                          </span>
                          <span
                            className={`hidden sm:inline text-[11px] font-bold truncate ${
                              isActive
                                ? "text-[#171526]"
                                : isDone
                                ? "text-[#7952F5]"
                                : "text-[#77738D]"
                            }`}
                          >
                            {s.label}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#F4F0FF] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isActive || isDone
                                ? "w-full bg-gradient-to-r from-[#7952F5] to-[#9B55FF]"
                                : "w-0"
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="sm:hidden text-xs font-bold text-[#7952F5] text-center">
                  Step {currentStep} of 4: {STEPS[currentStep - 1].label}
                </p>
              </div>

              {/* Guided Onboarding Path Banner */}
              {onboardingPath && (
                <div className="mb-6 p-4 rounded-2xl glass-pill flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#7952F5] text-white text-[10px] font-bold">
                        {onboardingPath.serviceNeed}
                      </span>
                      <span className="text-[11px] font-semibold text-[#77738D]">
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
                    className="self-start sm:self-center px-3.5 py-1.5 rounded-full border border-[#EAE1FF] bg-white/90 text-xs font-bold text-[#7952F5] hover:border-[#7952F5] transition-colors shrink-0"
                  >
                    Retake Quiz
                  </button>
                </div>
              )}

              {/* Google Pre-fill Banner or Button (Step 1) */}
              {currentStep === 1 &&
                (googleVerified ? (
                  <div className="mb-7 p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-emerald-900">
                          Google Account Connected ({formData.email})
                        </p>
                        <p className="text-[11px] text-emerald-700">
                          Complete the 4 steps below to submit for Super Admin
                          vetting.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mb-7">
                    <GoogleAuthButton
                      defaultRole="client"
                      label="Continue with Google to Pre-fill Details"
                      onError={(msg) => setError(msg)}
                      onGoogleVerified={handleGooglePrefill}
                    />
                    <div className="relative flex items-center justify-center mt-5">
                      <div className="w-full border-t border-[#EAE1FF]" />
                      <span className="bg-white/90 px-3 text-[10px] font-bold uppercase tracking-widest text-[#77738D] whitespace-nowrap rounded-full">
                        Or enter details manually
                      </span>
                      <div className="w-full border-t border-[#EAE1FF]" />
                    </div>
                  </div>
                ))}

              {error && (
                <div className="p-3.5 mb-6 rounded-2xl bg-rose-50/90 border border-rose-200 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6">
                <AnimatePresence mode="wait">
                  {/* STEP 1: Representative & @Handle */}
                  {currentStep === 1 && (
                    <motion.div
                      key="client-step1"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-5"
                    >
                      <h3 className="text-sm font-extrabold text-[#171526] uppercase tracking-wider pb-2 border-b border-[#EAE1FF]">
                        1. Contact Representative
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                          label="First Name"
                          required
                          value={formData.firstName}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              firstName: e.target.value,
                            })
                          }
                          placeholder="First name"
                        />
                        <Input
                          label="Last Name"
                          required
                          value={formData.lastName}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              lastName: e.target.value,
                            })
                          }
                          placeholder="Last name"
                        />
                        <Input
                          label="Work Email"
                          type="email"
                          required
                          value={formData.email}
                          onChange={(e) =>
                            setFormData({ ...formData, email: e.target.value })
                          }
                          placeholder="you@yourcompany.com"
                        />
                        <Input
                          label="Phone Number"
                          type="tel"
                          required
                          value={formData.phone}
                          onChange={(e) =>
                            setFormData({ ...formData, phone: e.target.value })
                          }
                          placeholder="+234 800 000 0000"
                        />
                      </div>

                      <div className="p-4 rounded-2xl glass-pill space-y-2">
                        <Input
                          label="Choose Your Username (@handle)"
                          required
                          value={formData.username}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              username: e.target.value
                                .replace(/^@+/, "")
                                .toLowerCase(),
                            })
                          }
                          placeholder="e.g. apex_studios"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          {usernameStatus.checking ? (
                            <span className="text-[#77738D]">
                              Checking username availability...
                            </span>
                          ) : usernameStatus.available === true ? (
                            <span className="font-bold text-emerald-700">
                              ✓ @{formData.username} is available!
                            </span>
                          ) : usernameStatus.available === false ? (
                            <span className="font-bold text-rose-600">
                              ✕ {usernameStatus.reason || "Username unavailable"}
                            </span>
                          ) : (
                            <span className="text-[#77738D]">
                              3–30 chars (lowercase letters, numbers, dots,
                              underscores, hyphens)
                            </span>
                          )}
                          <span className="text-[#7952F5] font-semibold">
                            Unique Client ID (e.g. ZEC-CL-XXXXXX) assigned upon
                            approval
                          </span>
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl glass-pill space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#171526]">
                            <Lock className="w-3.5 h-3.5 text-[#7952F5]" />
                            {googleVerified
                              ? "Set an Account Password (Optional)"
                              : "Create Your Account Password *"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7952F5] hover:underline"
                          >
                            {showPassword ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" /> Hide
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" /> Show
                              </>
                            )}
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <Input
                            label={
                              googleVerified
                                ? "Password (Optional, min 8 chars)"
                                : "Password (min 8 chars)"
                            }
                            type={showPassword ? "text" : "password"}
                            required={!googleVerified}
                            value={formData.password}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                password: e.target.value,
                              })
                            }
                            placeholder="••••••••"
                          />
                          <Input
                            label="Confirm Password"
                            type={showPassword ? "text" : "password"}
                            required={!googleVerified || Boolean(formData.password)}
                            value={formData.confirmPassword}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                confirmPassword: e.target.value,
                              })
                            }
                            placeholder="••••••••"
                          />
                        </div>
                        <p className="text-[11px] text-[#77738D]">
                          {googleVerified
                            ? "You verified with Google — once approved you can sign in with 1 click via 'Continue with Google', or set a backup password above to also log in with email + password."
                            : "Your password is saved securely while you wait for vetting and activates your login immediately once Super Admin approves your organisation."}
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 2: Organisation Profile */}
                  {currentStep === 2 && (
                    <motion.div
                      key="client-step2"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-5"
                    >
                      <h3 className="text-sm font-extrabold text-[#171526] uppercase tracking-wider pb-2 border-b border-[#EAE1FF]">
                        2. Organisation &amp; Portfolio Details
                      </h3>

                      <Input
                        label="Company / Studio Name"
                        required
                        value={formData.organisationName}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            organisationName: e.target.value,
                          })
                        }
                        placeholder="Company or studio name"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-[#171526] uppercase tracking-wider mb-1.5">
                            Industry / Domain
                          </label>
                          <select
                            value={formData.industry}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                industry: e.target.value,
                              })
                            }
                            className="w-full rounded-2xl glass-input px-4 py-3 text-sm"
                          >
                            <option value="Tech & SaaS">Tech &amp; SaaS</option>
                            <option value="Design & Creative Agency">
                              Design &amp; Creative Agency
                            </option>
                            <option value="Agency / Studio">
                              Agency / Studio
                            </option>
                            <option value="Fashion & Luxury">
                              Fashion &amp; Luxury
                            </option>
                            <option value="Media & Entertainment">
                              Media &amp; Entertainment
                            </option>
                            <option value="Consumer Goods">
                              Consumer Goods
                            </option>
                            <option value="Fintech & Web3">
                              Fintech &amp; Web3
                            </option>
                            <option value="Media & Publishing">
                              Media &amp; Publishing
                            </option>
                            <option value="Entertainment & Gaming">
                              Entertainment &amp; Gaming
                            </option>
                            <option value="Other">Other</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#171526] uppercase tracking-wider mb-1.5">
                            Company Size
                          </label>
                          <select
                            value={formData.companySize}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                companySize: e.target.value,
                              })
                            }
                            className="w-full rounded-2xl glass-input px-4 py-3 text-sm"
                          >
                            <option value="1-10 employees">
                              1-10 employees
                            </option>
                            <option value="11-50 employees">
                              11-50 employees
                            </option>
                            <option value="51-200 employees">
                              51-200 employees
                            </option>
                            <option value="200+ employees">200+ employees</option>
                            <option value="201-500 employees">
                              201-500 employees
                            </option>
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
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              website: e.target.value,
                            })
                          }
                          placeholder="https://yourcompany.com"
                        />
                        <Input
                          label="Company Showcase Link (Optional)"
                          type="url"
                          value={formData.portfolioLink}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              portfolioLink: e.target.value,
                            })
                          }
                          placeholder="https://behance.net/yourstudio"
                        />
                      </div>

                      <Input
                        label="Headquarters Location"
                        required
                        value={formData.location}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            location: e.target.value,
                          })
                        }
                        placeholder="City, Country"
                      />
                    </motion.div>
                  )}

                  {/* STEP 3: Past Projects & Hiring Brief */}
                  {currentStep === 3 && (
                    <motion.div
                      key="client-step3"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-5"
                    >
                      <h3 className="text-sm font-extrabold text-[#171526] uppercase tracking-wider pb-2 border-b border-[#EAE1FF]">
                        3. Hiring Brief &amp; Past Campaigns
                      </h3>

                      <div>
                        <label className="block text-[11px] font-bold text-[#171526] uppercase tracking-wider mb-2">
                          What creative talents or roles are you looking to
                          hire? *
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={formData.intendedUse}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              intendedUse: e.target.value,
                            })
                          }
                          placeholder="Briefly describe your upcoming project, disciplines needed, and timeline..."
                          className="w-full rounded-2xl glass-input p-4 text-sm"
                        />
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#171526]">
                            Past Projects &amp; Campaigns (Optional)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setFormerProjects((prev) => [
                                ...prev,
                                {
                                  title: "",
                                  role: "",
                                  link: "",
                                  description: "",
                                  image_url: "",
                                },
                              ])
                            }
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#7952F5] hover:underline"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Project
                          </button>
                        </div>

                        {formerProjects.map((proj, idx) => (
                          <div
                            key={idx}
                            className="p-4 rounded-2xl bg-[#F4F0FF]/65 border border-[#EAE1FF] space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#171526]">
                                Project #{idx + 1}
                              </span>
                              {formerProjects.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFormerProjects((prev) =>
                                      prev.filter((_, i) => i !== idx)
                                    )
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
                                onChange={(e) =>
                                  handleProjectChange(
                                    idx,
                                    "title",
                                    e.target.value
                                  )
                                }
                                placeholder="e.g. Product Launch Campaign"
                              />
                              <Input
                                label="Project Link (Optional)"
                                type="url"
                                value={proj.link}
                                onChange={(e) =>
                                  handleProjectChange(
                                    idx,
                                    "link",
                                    e.target.value
                                  )
                                }
                                placeholder="https://yourcompany.com/work"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-[#171526] uppercase tracking-wider mb-1">
                                Description
                              </label>
                              <textarea
                                rows={2}
                                value={proj.description}
                                onChange={(e) =>
                                  handleProjectChange(
                                    idx,
                                    "description",
                                    e.target.value
                                  )
                                }
                                placeholder="Brief overview of the project..."
                                className="w-full rounded-xl glass-input p-3 text-xs"
                              />
                            </div>

                            <div className="flex items-center gap-3">
                              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/85 border border-[#EAE1FF] hover:border-[#7952F5] text-xs font-semibold text-[#171526] cursor-pointer">
                                <ImageIcon className="w-3.5 h-3.5 text-[#7952F5]" />
                                {proj.image_url
                                  ? "Replace Image"
                                  : "Upload Project Image (Optional)"}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) =>
                                    handleProjectImageUpload(
                                      idx,
                                      e.target.files?.[0]
                                    )
                                  }
                                />
                              </label>
                              {proj.image_url && (
                                <img
                                  src={proj.image_url}
                                  alt="Project preview"
                                  className="h-12 w-20 object-cover rounded-lg border border-[#EAE1FF]"
                                />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 4: KYC Identification & Submit */}
                  {currentStep === 4 && (
                    <motion.div
                      key="client-step4"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-5"
                    >
                      <h3 className="text-sm font-extrabold text-[#171526] uppercase tracking-wider pb-2 border-b border-[#EAE1FF]">
                        4. Means of Identification (KYC Picture Upload)
                      </h3>

                      <div className="p-5 rounded-2xl bg-[#F4F0FF]/60 border border-[#EAE1FF] space-y-4">
                        <div>
                          <label className="block text-[11px] font-bold text-[#171526] uppercase tracking-wider mb-1.5">
                            Select Representative Identification Type
                          </label>
                          <select
                            value={idType}
                            onChange={(e) => setIdType(e.target.value)}
                            className="w-full rounded-2xl glass-input px-4 py-3 text-sm"
                          >
                            <option value="Driver's License">
                              Driver&apos;s License
                            </option>
                            <option value="International Passport">
                              International Passport
                            </option>
                            <option value="National Identification Number (NIN)">
                              National Identification Number (NIN)
                            </option>
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="p-4 rounded-2xl bg-white/85 border border-dashed border-[#7952F5]/45 text-center">
                            <p className="text-xs font-bold text-[#171526] mb-1">
                              Front of {idType} *
                            </p>
                            <p className="text-[11px] text-[#77738D] mb-3">
                              Clear photo (JPG/PNG) showing photo &amp; details
                            </p>
                            {idFrontDoc ? (
                              <div className="space-y-2">
                                <img
                                  src={idFrontDoc.data_url}
                                  alt="ID Front Preview"
                                  className="w-full h-36 object-cover rounded-xl border border-[#EAE1FF]"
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
                              <label className="inline-flex flex-col items-center justify-center w-full py-5 cursor-pointer hover:bg-[#F4F0FF]/50 rounded-xl transition-colors">
                                <UploadCloud className="w-7 h-7 text-[#7952F5] mb-1.5" />
                                <span className="text-xs font-bold text-[#7952F5]">
                                  {isUploadingDoc
                                    ? "Processing..."
                                    : "Upload Front Picture"}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) =>
                                    handleIdUpload("front", e.target.files?.[0])
                                  }
                                />
                              </label>
                            )}
                          </div>

                          <div className="p-4 rounded-2xl bg-white/85 border border-dashed border-[#EAE1FF] text-center">
                            <p className="text-xs font-bold text-[#171526] mb-1">
                              Back of {idType} (Optional)
                            </p>
                            <p className="text-[11px] text-[#77738D] mb-3">
                              Upload if your ID has details on the back
                            </p>
                            {idBackDoc ? (
                              <div className="space-y-2">
                                <img
                                  src={idBackDoc.data_url}
                                  alt="ID Back Preview"
                                  className="w-full h-36 object-cover rounded-xl border border-[#EAE1FF]"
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
                              <label className="inline-flex flex-col items-center justify-center w-full py-5 cursor-pointer hover:bg-[#F4F0FF]/50 rounded-xl transition-colors">
                                <UploadCloud className="w-7 h-7 text-[#77738D] mb-1.5" />
                                <span className="text-xs font-bold text-[#171526]">
                                  Upload Back Picture
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) =>
                                    handleIdUpload("back", e.target.files?.[0])
                                  }
                                />
                              </label>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl bg-white/75 border border-[#EAE1FF] text-xs text-[#77738D] space-y-1">
                        <p className="font-bold text-[#171526]">
                          Organisation Summary Ready
                        </p>
                        <p>
                          {formData.organisationName} ({formData.industry}) •{" "}
                          {formData.location}
                        </p>
                        <p>
                          Representative: {formData.firstName}{" "}
                          {formData.lastName} (@{formData.username})
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Step Navigation Controls */}
                <div className="pt-4 border-t border-[#EAE1FF] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  {currentStep > 1 ? (
                    <Button
                      type="button"
                      variant="glass"
                      size="lg"
                      onClick={() => {
                        setError("");
                        setCurrentStep(
                          (prev) => Math.max(1, prev - 1) as 1 | 2 | 3 | 4
                        );
                      }}
                    >
                      <ArrowLeft className="w-4 h-4" /> Previous Step
                    </Button>
                  ) : (
                    <div />
                  )}

                  {currentStep < 4 ? (
                    <Button
                      type="button"
                      variant="navy"
                      size="lg"
                      onClick={handleNextStep}
                    >
                      Continue to {STEPS[currentStep].label}{" "}
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      variant="gradient"
                      size="lg"
                      isLoading={isSubmitting}
                      className="sm:min-w-[290px]"
                    >
                      Request Client Membership &amp; Submit ID
                    </Button>
                  )}
                </div>
              </form>
            </GlassCard>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
