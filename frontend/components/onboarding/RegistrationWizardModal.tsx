"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Palette,
  Briefcase,
  Compass,
  GraduationCap,
  CheckCircle2,
  Check,
  X,
  Building2,
  ShieldCheck,
  Users,
  Layers,
  Clock,
  MessageSquare,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { ZeLogo } from "@/components/ui/ZeLogo";
import { Button } from "@/components/ui/Button";
import {
  CREATIVE_INDUSTRY_CATEGORIES,
  MAJOR_CREATIVE_CATEGORY_NAMES,
} from "@/lib/creativeCategories";
import {
  useOnboardingStore,
  REGISTRATION_ONBOARDING_STORAGE_KEY,
  CreativeStage,
  CreativeOnboardingPayload,
  ClientOnboardingPayload,
} from "@/store/onboarding";

type WizardStep =
  | "welcome"
  | "intent"
  | "creative_stage"
  | "creative_field"
  | "creative_questions"
  | "creative_summary"
  | "client_need"
  | "client_questions"
  | "client_summary"
  | "explore";

const INTERN_EXPERIENCE_OPTIONS = [
  { label: "Student / Just starting (0 yrs)", years: 0 },
  { label: "Early learner (1 yr)", years: 1 },
  { label: "Junior / Apprentice (1–2 yrs)", years: 2 },
];

const READY_EXPERIENCE_OPTIONS = [
  { label: "Mid-level (2–4 yrs)", years: 3 },
  { label: "Senior (5–7 yrs)", years: 5 },
  { label: "Lead / Director (8+ yrs)", years: 8 },
];

const INTERN_GOALS = [
  "Hands-on mentorship & internships",
  "Building my first real portfolio",
  "Shadowing senior creatives & studios",
];

const READY_GOALS = [
  "Freelance & project contracts",
  "Full-time / remote studio roles",
  "Direct brand collaborations",
];

const PORTFOLIO_READINESS_OPTIONS = [
  "I have a live portfolio / Behance / Dribbble",
  "I have sample projects to upload",
  "Still putting my best pieces together",
];

const HIRE_CREATIVE_OR_INTERN_TITLE = "Hire a Vetted Creative or Intern";

const CLIENT_NEEDS = [
  {
    title: HIRE_CREATIVE_OR_INTERN_TITLE,
    desc: "Post a role or hire a specialist or intern directly",
    icon: Briefcase,
  },
  {
    title: "Full Creative Project",
    desc: "End-to-end brand, product, film, or campaign delivery",
    icon: Layers,
  },
  {
    title: "Ongoing Studio / Retainer",
    desc: "Dedicated creative support month-to-month",
    icon: Users,
  },
  {
    title: "Creative Consultation",
    desc: "Strategy session to scope your brief and talent plan",
    icon: MessageSquare,
  },
];

const CLIENT_INDUSTRIES = [
  "Tech & SaaS",
  "Fashion & Luxury",
  "Media & Entertainment",
  "Consumer Goods",
  "Agency / Studio",
  "Other",
];

const CLIENT_COMPANY_SIZES = [
  "1-10 employees",
  "11-50 employees",
  "51-200 employees",
  "200+ employees",
];

const CLIENT_TIMELINES = [
  "Immediately (within 2 weeks)",
  "This month",
  "1–3 months",
  "Flexible / Exploring",
];

export function RegistrationWizardModal() {
  const router = useRouter();
  const { isOpen, googlePrefill, closeWizard } = useOnboardingStore();

  const [step, setStep] = useState<WizardStep>("welcome");

  // Creative branch answers
  const [creativeStage, setCreativeStage] = useState<CreativeStage>("ready");
  const [creativeFields, setCreativeFields] = useState<string[]>([]);
  const [creativeSubcategories, setCreativeSubcategories] = useState<string[]>([]);
  const [showSubcategories, setShowSubcategories] = useState<boolean>(true);
  const [yearsExperience, setYearsExperience] = useState<number>(3);
  const [experienceLabel, setExperienceLabel] = useState<string>(
    "Mid-level (2–4 yrs)"
  );
  const [creativeGoal, setCreativeGoal] = useState<string>(
    "Freelance & project contracts"
  );
  const [portfolioReadiness, setPortfolioReadiness] = useState<string>(
    "I have a live portfolio / Behance / Dribbble"
  );

  // Client branch answers
  const [serviceNeed, setServiceNeed] = useState<string>(
    HIRE_CREATIVE_OR_INTERN_TITLE
  );
  const [clientDisciplines, setClientDisciplines] = useState<string[]>([]);
  const [industry, setIndustry] = useState<string>("");
  const [companySize, setCompanySize] = useState<string>("11-50 employees");
  const [timeline, setTimeline] = useState<string>(
    "Immediately (within 2 weeks)"
  );

  // Reset wizard whenever opened
  useEffect(() => {
    if (isOpen) {
      setStep("welcome");
      setCreativeStage("ready");
      setCreativeFields([]);
      setCreativeSubcategories([]);
      setShowSubcategories(true);
      setYearsExperience(3);
      setExperienceLabel("Mid-level (2–4 yrs)");
      setCreativeGoal("Freelance & project contracts");
      setPortfolioReadiness("I have a live portfolio / Behance / Dribbble");
      setServiceNeed(HIRE_CREATIVE_OR_INTERN_TITLE);
      setClientDisciplines([]);
      setIndustry("");
      setCompanySize("11-50 employees");
      setTimeline("Immediately (within 2 weeks)");
    }
  }, [isOpen]);

  // Escape key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeWizard();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeWizard]);

  const progressPercent = (() => {
    switch (step) {
      case "welcome":
        return 16;
      case "intent":
        return 32;
      case "creative_stage":
        return 48;
      case "creative_field":
        return 66;
      case "creative_questions":
        return 84;
      case "creative_summary":
        return 100;
      case "client_need":
        return 55;
      case "client_questions":
        return 80;
      case "client_summary":
        return 100;
      case "explore":
        return 100;
      default:
        return 20;
    }
  })();

  const handleBack = () => {
    switch (step) {
      case "intent":
        setStep("welcome");
        break;
      case "creative_stage":
      case "client_need":
      case "explore":
        setStep("intent");
        break;
      case "creative_field":
        setStep("creative_stage");
        break;
      case "creative_questions":
        setStep("creative_field");
        break;
      case "creative_summary":
        setStep("creative_questions");
        break;
      case "client_questions":
        setStep("client_need");
        break;
      case "client_summary":
        setStep("client_questions");
        break;
    }
  };

  const toggleCreativeField = (field: string) => {
    setCreativeFields((prev) => {
      const exists = prev.includes(field);
      if (exists) {
        const category = CREATIVE_INDUSTRY_CATEGORIES.find(
          (cat) => cat.name === field
        );
        if (category) {
          setCreativeSubcategories((subs) =>
            subs.filter((sub) => !category.subcategories.includes(sub))
          );
        }
        return prev.filter((f) => f !== field);
      }
      return [...prev, field];
    });
  };

  const toggleCreativeSubcategory = (subcategory: string) => {
    setCreativeSubcategories((prev) =>
      prev.includes(subcategory)
        ? prev.filter((s) => s !== subcategory)
        : [...prev, subcategory]
    );
  };

  const toggleClientDiscipline = (disc: string) => {
    setClientDisciplines((prev) =>
      prev.includes(disc) ? prev.filter((d) => d !== disc) : [...prev, disc]
    );
  };

  const selectCreativeStage = (stage: CreativeStage) => {
    setCreativeStage(stage);
    if (stage === "intern") {
      setYearsExperience(0);
      setExperienceLabel("Student / Just starting (0 yrs)");
      setCreativeGoal("Hands-on mentorship & internships");
    } else {
      setYearsExperience(3);
      setExperienceLabel("Mid-level (2–4 yrs)");
      setCreativeGoal("Freelance & project contracts");
    }
    setStep("creative_field");
  };

  const handleCompleteCreativeWizard = () => {
    const payload: CreativeOnboardingPayload = {
      role: "creative",
      stage: creativeStage,
      pathLabel:
        creativeStage === "intern" ? "Zë Intern Path" : "Zë Creative Path",
      categories: creativeFields,
      subcategories: creativeSubcategories,
      yearsExperience,
      experienceLabel,
      goal: creativeGoal,
      portfolioReadiness,
    };
    if (typeof window !== "undefined") {
      sessionStorage.setItem(
        REGISTRATION_ONBOARDING_STORAGE_KEY,
        JSON.stringify(payload)
      );
      if (googlePrefill) {
        sessionStorage.setItem(
          "ze_google_onboarding",
          JSON.stringify(googlePrefill)
        );
      }
    }
    closeWizard();
    router.push(
      googlePrefill
        ? "/apply/creative?onboarding=1&google=1"
        : "/apply/creative?onboarding=1"
    );
  };

  const handleCompleteClientWizard = () => {
    const payload: ClientOnboardingPayload = {
      role: "client",
      serviceNeed,
      disciplines: clientDisciplines,
      industry: industry.trim(),
      companySize,
      timeline,
    };
    if (typeof window !== "undefined") {
      sessionStorage.setItem(
        REGISTRATION_ONBOARDING_STORAGE_KEY,
        JSON.stringify(payload)
      );
      if (googlePrefill) {
        sessionStorage.setItem(
          "ze_google_onboarding",
          JSON.stringify(googlePrefill)
        );
      }
    }
    closeWizard();
    router.push(
      googlePrefill
        ? "/apply/client?onboarding=1&google=1"
        : "/apply/client?onboarding=1"
    );
  };

  const handleExploreNavigate = (href?: string) => {
    closeWizard();
    if (href) {
      router.push(href);
    }
  };

  const expOptions =
    creativeStage === "intern"
      ? INTERN_EXPERIENCE_OPTIONS
      : READY_EXPERIENCE_OPTIONS;
  const goalOptions =
    creativeStage === "intern" ? INTERN_GOALS : READY_GOALS;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={closeWizard}
          className="fixed inset-0 z-[100] bg-[#171526]/55 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            className="relative w-full max-w-xl bg-white rounded-3xl border border-[#EEEAF5] shadow-[0_24px_64px_rgba(23,21,38,0.22)] overflow-hidden my-auto"
          >
            {/* Progress Track */}
            <div className="h-1.5 w-full bg-[#EEEAF5]">
              <div
                className="h-full bg-[#7957F5] transition-all duration-300 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Modal Top Bar */}
            <div className="flex items-center justify-between px-6 sm:px-8 pt-5 pb-2">
              {step !== "welcome" ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#777386] hover:text-[#171526] transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E9DFFF]/70 text-[#7957F5] text-[10px] font-bold uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" /> Guided Setup
                </span>
              )}

              <button
                type="button"
                onClick={closeWizard}
                aria-label="Close registration wizard"
                className="p-2 rounded-full text-[#777386] hover:text-[#171526] hover:bg-[#FCFAFF] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step Body */}
            <div className="px-6 sm:px-8 pb-8 pt-2 max-h-[82vh] overflow-y-auto">
              <AnimatePresence mode="wait">
                {/* ─── STEP 1: WELCOME SCREEN ─────────────────────────────── */}
                {step === "welcome" && (
                  <motion.div
                    key="welcome"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="text-center py-4"
                  >
                    <div className="flex justify-center mb-5">
                      <ZeLogo size="md" />
                    </div>

                    {googlePrefill && (
                      <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#FCFAFF] border border-[#EEEAF5] mb-4">
                        {googlePrefill.avatar_url ? (
                          <img
                            src={googlePrefill.avatar_url}
                            alt={googlePrefill.first_name}
                            className="w-6 h-6 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-[#E9DFFF] text-[#7957F5] flex items-center justify-center text-[11px] font-bold">
                            {googlePrefill.first_name[0] || "G"}
                          </div>
                        )}
                        <span className="text-xs font-semibold text-[#171526]">
                          {googlePrefill.email}
                        </span>
                      </div>
                    )}

                    <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171526] tracking-tight">
                      {googlePrefill
                        ? `Welcome to Zë, ${googlePrefill.first_name}!`
                        : "Welcome to Zë | Creatives Studio"}
                    </h2>
                    <p className="mt-2.5 text-sm text-[#777386] max-w-md mx-auto leading-relaxed">
                      Answer a few quick questions so we can place you on the
                      right Creative, Intern, Client, or Explorer journey before
                      registration &amp; vetting.
                    </p>

                    <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                      {[
                        {
                          icon: Palette,
                          title: "Tailored Path",
                          desc: "Intern, Creative, or Client",
                        },
                        {
                          icon: ShieldCheck,
                          title: "Super Admin Vetted",
                          desc: "Verified roster & quality",
                        },
                        {
                          icon: Clock,
                          title: "Under 60s",
                          desc: "Pre-fills your application",
                        },
                      ].map((item) => {
                        const Icon = item.icon;
                        return (
                          <div
                            key={item.title}
                            className="p-3 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5]"
                          >
                            <Icon className="w-4 h-4 text-[#7957F5] mb-1.5" />
                            <p className="text-xs font-bold text-[#171526]">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[#777386]">
                              {item.desc}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-7 space-y-3">
                      <Button
                        type="button"
                        size="lg"
                        onClick={() => setStep("intent")}
                        className="w-full rounded-full shadow-md"
                      >
                        Get Started <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>

                      <p className="text-xs text-[#777386]">
                        Already have an approved account?{" "}
                        <button
                          type="button"
                          onClick={() => {
                            closeWizard();
                            router.push("/sign-in");
                          }}
                          className="font-bold text-[#7957F5] hover:underline"
                        >
                          Sign In
                        </button>
                      </p>
                    </div>
                  </motion.div>
                )}

                {/* ─── STEP 2: WHAT BRINGS YOU TO ZE? ─────────────────────── */}
                {step === "intent" && (
                  <motion.div
                    key="intent"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="py-2"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#7957F5] mb-1">
                      Step 1 of Registration
                    </p>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
                      What brings you to Zë?
                    </h2>
                    <p className="text-xs text-[#777386] mt-1 mb-5">
                      Choose the path that best matches how you want to use the
                      platform.
                    </p>

                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => setStep("creative_stage")}
                        className="w-full p-4 sm:p-5 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] hover:bg-[#E9DFFF]/25 text-left transition-all flex items-center justify-between gap-4 group"
                      >
                        <div className="flex items-start gap-3.5">
                          <div className="w-11 h-11 rounded-2xl bg-[#E9DFFF] text-[#7957F5] flex items-center justify-center shrink-0">
                            <Palette className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-sm font-extrabold text-[#171526]">
                              I&apos;m a Creative
                            </p>
                            <p className="text-xs text-[#777386] mt-0.5">
                              Showcase work, grow via mentorship, or take on
                              vetted client opportunities.
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#777386] group-hover:text-[#7957F5] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setStep("client_need")}
                        className="w-full p-4 sm:p-5 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] hover:bg-[#E9DFFF]/25 text-left transition-all flex items-center justify-between gap-4 group"
                      >
                        <div className="flex items-start gap-3.5">
                          <div className="w-11 h-11 rounded-2xl bg-[#E9DFFF] text-[#7957F5] flex items-center justify-center shrink-0">
                            <Briefcase className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-sm font-extrabold text-[#171526]">
                              I need a service
                            </p>
                            <p className="text-xs text-[#777386] mt-0.5">
                              Hire vetted creative talent, launch a project, or
                              book a studio consultation.
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#777386] group-hover:text-[#7957F5] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setStep("explore")}
                        className="w-full p-4 sm:p-5 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] hover:bg-[#E9DFFF]/25 text-left transition-all flex items-center justify-between gap-4 group"
                      >
                        <div className="flex items-start gap-3.5">
                          <div className="w-11 h-11 rounded-2xl bg-[#E9DFFF] text-[#7957F5] flex items-center justify-center shrink-0">
                            <Compass className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-sm font-extrabold text-[#171526]">
                              Just exploring
                            </p>
                            <p className="text-xs text-[#777386] mt-0.5">
                              Browse the public creative directory and open
                              opportunities with zero commitment.
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#777386] group-hover:text-[#7957F5] shrink-0" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* ─── CREATIVE BRANCH: STAGE ─────────────────────────────── */}
                {step === "creative_stage" && (
                  <motion.div
                    key="creative_stage"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="py-2"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#7957F5] mb-1">
                      Creative Onboarding
                    </p>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
                      What&apos;s your professional stage?
                    </h2>
                    <p className="text-xs text-[#777386] mt-1 mb-5">
                      We tailor your registration &amp; assessment questions
                      around where you are in your journey.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <button
                        type="button"
                        onClick={() => selectCreativeStage("intern")}
                        className="p-5 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] hover:bg-[#E9DFFF]/30 text-left transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-[#E9DFFF] text-[#7957F5] flex items-center justify-center">
                              <GraduationCap className="w-5 h-5" />
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#E9DFFF] text-[#7957F5] text-[10px] font-bold">
                              Zë Intern Path
                            </span>
                          </div>
                          <h3 className="text-sm font-extrabold text-[#171526]">
                            Still learning
                          </h3>
                          <p className="text-xs text-[#777386] mt-1 leading-relaxed">
                            Student, apprentice, or building my core portfolio
                            with mentorship.
                          </p>
                        </div>
                        <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#7957F5]">
                          Choose Intern Path <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => selectCreativeStage("ready")}
                        className="p-5 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] hover:bg-[#E9DFFF]/30 text-left transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-[#E9DFFF] text-[#7957F5] flex items-center justify-center">
                              <Briefcase className="w-5 h-5" />
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#171526] text-white text-[10px] font-bold">
                              Zë Creative Path
                            </span>
                          </div>
                          <h3 className="text-sm font-extrabold text-[#171526]">
                            Ready for work
                          </h3>
                          <p className="text-xs text-[#777386] mt-1 leading-relaxed">
                            Experienced freelancer or studio talent ready for
                            vetted contracts &amp; roles.
                          </p>
                        </div>
                        <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#7957F5]">
                          Choose Creative Path{" "}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* ─── CREATIVE BRANCH: FIELD ─────────────────────────────── */}
                {step === "creative_field" && (
                  <motion.div
                    key="creative_field"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="py-2"
                  >
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E9DFFF] text-[#7957F5] text-[10px] font-bold mb-2">
                      {creativeStage === "intern"
                        ? "Zë Intern Path"
                        : "Zë Creative Path"}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
                      Select your Creative Field
                    </h2>
                    <p className="text-xs text-[#777386] mt-1 mb-4">
                      Pick one or more disciplines that best describe your work.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {CREATIVE_INDUSTRY_CATEGORIES.map((category) => {
                        const selected = creativeFields.includes(category.name);
                        return (
                          <button
                            key={category.code}
                            type="button"
                            onClick={() => toggleCreativeField(category.name)}
                            className={`p-3 rounded-2xl border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2.5 ${
                              selected
                                ? "bg-[#E9DFFF]/50 border-[#7957F5] text-[#171526] ring-1 ring-[#7957F5]/30"
                                : "bg-[#FCFAFF] border-[#EEEAF5] text-[#777386] hover:border-[#7957F5]"
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 mt-0.5 ${
                                  selected
                                    ? "bg-[#7957F5] text-white"
                                    : "bg-[#EAE1FF]/70 text-[#7952F5]"
                                }`}
                              >
                                {category.code}
                              </span>
                              <span className="leading-snug">
                                {category.name}
                              </span>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                selected
                                  ? "bg-[#7957F5] text-white"
                                  : "border border-[#EEEAF5] bg-white"
                              }`}
                            >
                              {selected && <Check className="w-3 h-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {creativeFields.length > 0 && (
                      <div className="mt-4 rounded-2xl border border-[#EAE1FF] bg-[#FCFAFF]/90 p-3.5">
                        <button
                          type="button"
                          onClick={() => setShowSubcategories((prev) => !prev)}
                          className="w-full flex items-center justify-between gap-2 text-left"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold text-[#171526]">
                              Optional Subcategories
                            </span>
                            {creativeSubcategories.length > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-[#7957F5] text-white text-[10px] font-bold">
                                {creativeSubcategories.length} selected
                              </span>
                            )}
                          </div>
                          {showSubcategories ? (
                            <ChevronUp className="w-4 h-4 text-[#777386] shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#777386] shrink-0" />
                          )}
                        </button>
                        <p className="text-[11px] text-[#777386] mt-1">
                          Optional — pick specific specialisms under your selected
                          field(s), or skip straight ahead.
                        </p>

                        {showSubcategories && (
                          <div className="mt-3 max-h-48 overflow-y-auto pr-1 space-y-3">
                            {CREATIVE_INDUSTRY_CATEGORIES.filter((cat) =>
                              creativeFields.includes(cat.name)
                            ).map((cat) => (
                              <div key={cat.code} className="space-y-1.5">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#7957F5]">
                                  {cat.fullLabel}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {cat.subcategories.map((sub) => {
                                    const subSelected =
                                      creativeSubcategories.includes(sub);
                                    return (
                                      <button
                                        key={sub}
                                        type="button"
                                        onClick={() =>
                                          toggleCreativeSubcategory(sub)
                                        }
                                        className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all ${
                                          subSelected
                                            ? "bg-[#7957F5] border-[#7957F5] text-white"
                                            : "bg-white border-[#EEEAF5] text-[#777386] hover:border-[#7957F5] hover:text-[#171526]"
                                        }`}
                                      >
                                        {sub}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-6">
                      <Button
                        type="button"
                        size="lg"
                        disabled={creativeFields.length === 0}
                        onClick={() => setStep("creative_questions")}
                        className="w-full rounded-full"
                      >
                        Continue <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </div>
                  </motion.div>
                )}

                {/* ─── CREATIVE BRANCH: RELEVANT QUESTIONS ────────────────── */}
                {step === "creative_questions" && (
                  <motion.div
                    key="creative_questions"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="py-2 space-y-5"
                  >
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E9DFFF] text-[#7957F5] text-[10px] font-bold mb-2">
                        Relevant Questions •{" "}
                        {creativeStage === "intern"
                          ? "Zë Intern Path"
                          : "Zë Creative Path"}
                      </span>
                      <h2 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
                        Tell us a bit more
                      </h2>
                    </div>

                    {/* Q1: Experience */}
                    <div>
                      <label className="block text-xs font-bold text-[#171526] mb-2">
                        1. Current Experience Level
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {expOptions.map((opt) => {
                          const active = experienceLabel === opt.label;
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => {
                                setExperienceLabel(opt.label);
                                setYearsExperience(opt.years);
                              }}
                              className={`p-2.5 rounded-xl border text-[11px] font-semibold text-left transition-all ${
                                active
                                  ? "bg-[#7957F5] border-[#7957F5] text-white"
                                  : "bg-[#FCFAFF] border-[#EEEAF5] text-[#171526] hover:border-[#7957F5]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Q2: Primary Goal */}
                    <div>
                      <label className="block text-xs font-bold text-[#171526] mb-2">
                        2. Primary Goal on Zë
                      </label>
                      <div className="space-y-2">
                        {goalOptions.map((goal) => {
                          const active = creativeGoal === goal;
                          return (
                            <button
                              key={goal}
                              type="button"
                              onClick={() => setCreativeGoal(goal)}
                              className={`w-full p-2.5 px-3.5 rounded-xl border text-xs font-semibold text-left transition-all flex items-center justify-between ${
                                active
                                  ? "bg-[#E9DFFF]/50 border-[#7957F5] text-[#171526]"
                                  : "bg-[#FCFAFF] border-[#EEEAF5] text-[#777386] hover:border-[#7957F5]"
                              }`}
                            >
                              <span>{goal}</span>
                              {active && (
                                <CheckCircle2 className="w-4 h-4 text-[#7957F5]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Q3: Portfolio Readiness */}
                    <div>
                      <label className="block text-xs font-bold text-[#171526] mb-2">
                        3. Portfolio &amp; Work Samples
                      </label>
                      <div className="space-y-2">
                        {PORTFOLIO_READINESS_OPTIONS.map((opt) => {
                          const active = portfolioReadiness === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setPortfolioReadiness(opt)}
                              className={`w-full p-2.5 px-3.5 rounded-xl border text-xs font-semibold text-left transition-all flex items-center justify-between ${
                                active
                                  ? "bg-[#E9DFFF]/50 border-[#7957F5] text-[#171526]"
                                  : "bg-[#FCFAFF] border-[#EEEAF5] text-[#777386] hover:border-[#7957F5]"
                              }`}
                            >
                              <span>{opt}</span>
                              {active && (
                                <CheckCircle2 className="w-4 h-4 text-[#7957F5]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="lg"
                      onClick={() => setStep("creative_summary")}
                      className="w-full rounded-full"
                    >
                      Review My Path <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </motion.div>
                )}

                {/* ─── CREATIVE BRANCH: REGISTRATION & ASSESSMENT ─────────── */}
                {step === "creative_summary" && (
                  <motion.div
                    key="creative_summary"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="py-2"
                  >
                    <div className="flex items-center gap-2 text-[#7957F5] text-xs font-bold mb-1">
                      <CheckCircle2 className="w-4 h-4" /> Registration &amp;
                      Assessment Ready
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
                      Your{" "}
                      {creativeStage === "intern"
                        ? "Zë Intern Path"
                        : "Zë Creative Path"}
                    </h2>
                    <p className="text-xs text-[#777386] mt-1 mb-4">
                      We&apos;ll pre-fill your onboarding answers into the
                      registration &amp; vetting form (name, @username,
                      portfolio, former projects &amp; ID check).
                    </p>

                    <div className="p-4 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] space-y-2.5 text-xs mb-6">
                      <div className="flex justify-between gap-3">
                        <span className="text-[#777386]">Selected Path:</span>
                        <span className="font-bold text-[#7957F5]">
                          {creativeStage === "intern"
                            ? "Zë Intern Path"
                            : "Zë Creative Path"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-[#777386]">Creative Field:</span>
                        <span className="font-bold text-[#171526] text-right">
                          {creativeFields.join(", ")}
                        </span>
                      </div>
                      {creativeSubcategories.length > 0 && (
                        <div className="flex justify-between gap-3">
                          <span className="text-[#777386]">Subcategories:</span>
                          <span className="font-bold text-[#171526] text-right">
                            {creativeSubcategories.join(", ")}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between gap-3">
                        <span className="text-[#777386]">Experience:</span>
                        <span className="font-bold text-[#171526]">
                          {experienceLabel}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-[#777386]">Primary Goal:</span>
                        <span className="font-bold text-[#171526] text-right">
                          {creativeGoal}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-[#777386]">Portfolio:</span>
                        <span className="font-bold text-[#171526] text-right">
                          {portfolioReadiness}
                        </span>
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="lg"
                      onClick={handleCompleteCreativeWizard}
                      className="w-full rounded-full shadow-md"
                    >
                      Continue to Registration &amp; Assessment{" "}
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </motion.div>
                )}

                {/* ─── CLIENT BRANCH: WHAT DO YOU NEED? ───────────────────── */}
                {step === "client_need" && (
                  <motion.div
                    key="client_need"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="py-2"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#7957F5] mb-1">
                      Client Onboarding
                    </p>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
                      What do you need?
                    </h2>
                    <p className="text-xs text-[#777386] mt-1 mb-5">
                      Tell us how you plan to collaborate with creatives on Zë.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {CLIENT_NEEDS.map((need) => {
                        const Icon = need.icon;
                        return (
                          <button
                            key={need.title}
                            type="button"
                            onClick={() => {
                              setServiceNeed(need.title);
                              if (need.title === HIRE_CREATIVE_OR_INTERN_TITLE) {
                                if (CLIENT_INDUSTRIES.includes(industry)) {
                                  setIndustry("");
                                }
                              } else if (
                                !industry ||
                                !CLIENT_INDUSTRIES.includes(industry)
                              ) {
                                setIndustry("Tech & SaaS");
                              }
                              setStep("client_questions");
                            }}
                            className="p-4 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] hover:bg-[#E9DFFF]/30 text-left transition-all flex flex-col justify-between"
                          >
                            <div>
                              <div className="w-9 h-9 rounded-xl bg-[#E9DFFF] text-[#7957F5] flex items-center justify-center mb-3">
                                <Icon className="w-4 h-4" />
                              </div>
                              <p className="text-xs font-extrabold text-[#171526]">
                                {need.title}
                              </p>
                              <p className="text-[11px] text-[#777386] mt-1 leading-relaxed">
                                {need.desc}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}

                {/* ─── CLIENT BRANCH: RELEVANT CLIENT QUESTIONS ───────────── */}
                {step === "client_questions" && (
                  <motion.div
                    key="client_questions"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="py-2 space-y-4"
                  >
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E9DFFF] text-[#7957F5] text-[10px] font-bold mb-2">
                        Relevant Client Questions • {serviceNeed}
                      </span>
                      <h2 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
                        Scope your service needs
                      </h2>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#171526] mb-2">
                        1. Creative Disciplines Needed *
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {MAJOR_CREATIVE_CATEGORY_NAMES.map((disc) => {
                          const active = clientDisciplines.includes(disc);
                          return (
                            <button
                              key={disc}
                              type="button"
                              onClick={() => toggleClientDiscipline(disc)}
                              className={`px-3 py-1.5 rounded-full border text-[11px] font-semibold transition-all ${
                                active
                                  ? "bg-[#7957F5] border-[#7957F5] text-white"
                                  : "bg-[#FCFAFF] border-[#EEEAF5] text-[#777386] hover:border-[#7957F5]"
                              }`}
                            >
                              {disc}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-[#171526] mb-1.5">
                          2. Industry
                        </label>
                        {serviceNeed === HIRE_CREATIVE_OR_INTERN_TITLE ? (
                          <input
                            type="text"
                            value={industry}
                            onChange={(e) => setIndustry(e.target.value)}
                            placeholder="Type your industry (e.g. Fintech, Fashion, Real Estate)..."
                            className="w-full rounded-xl bg-[#FCFAFF] border border-[#EEEAF5] px-3 py-2 text-xs text-[#171526] placeholder:text-[#777386]/70 outline-none focus:border-[#7957F5]"
                          />
                        ) : (
                          <select
                            value={industry}
                            onChange={(e) => setIndustry(e.target.value)}
                            className="w-full rounded-xl bg-[#FCFAFF] border border-[#EEEAF5] px-3 py-2 text-xs text-[#171526] outline-none focus:border-[#7957F5]"
                          >
                            {CLIENT_INDUSTRIES.map((ind) => (
                              <option key={ind} value={ind}>
                                {ind}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#171526] mb-1.5">
                          3. Company Size
                        </label>
                        <select
                          value={companySize}
                          onChange={(e) => setCompanySize(e.target.value)}
                          className="w-full rounded-xl bg-[#FCFAFF] border border-[#EEEAF5] px-3 py-2 text-xs text-[#171526] outline-none focus:border-[#7957F5]"
                        >
                          {CLIENT_COMPANY_SIZES.map((sz) => (
                            <option key={sz} value={sz}>
                              {sz}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#171526] mb-2">
                        4. Expected Timeline
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {CLIENT_TIMELINES.map((tl) => {
                          const active = timeline === tl;
                          return (
                            <button
                              key={tl}
                              type="button"
                              onClick={() => setTimeline(tl)}
                              className={`p-2 rounded-xl border text-[11px] font-semibold text-left transition-all ${
                                active
                                  ? "bg-[#E9DFFF]/50 border-[#7957F5] text-[#171526]"
                                  : "bg-[#FCFAFF] border-[#EEEAF5] text-[#777386] hover:border-[#7957F5]"
                              }`}
                            >
                              {tl}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="lg"
                      disabled={clientDisciplines.length === 0}
                      onClick={() => setStep("client_summary")}
                      className="w-full rounded-full mt-2"
                    >
                      Review Service Journey{" "}
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </motion.div>
                )}

                {/* ─── CLIENT BRANCH: CONSULTATION OR SERVICE JOURNEY ─────── */}
                {step === "client_summary" && (
                  <motion.div
                    key="client_summary"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="py-2"
                  >
                    <div className="flex items-center gap-2 text-[#7957F5] text-xs font-bold mb-1">
                      <Building2 className="w-4 h-4" /> Consultation or Service
                      Journey
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
                      Your Client Onboarding Plan
                    </h2>
                    <p className="text-xs text-[#777386] mt-1 mb-4">
                      Next, complete your organisation profile &amp; KYC
                      verification so our Super Admin can approve your Client
                      Workspace.
                    </p>

                    <div className="p-4 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] space-y-2.5 text-xs mb-6">
                      <div className="flex justify-between gap-3">
                        <span className="text-[#777386]">Service Need:</span>
                        <span className="font-bold text-[#7957F5]">
                          {serviceNeed}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-[#777386]">Disciplines:</span>
                        <span className="font-bold text-[#171526] text-right">
                          {clientDisciplines.join(", ")}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-[#777386]">Industry:</span>
                        <span className="font-bold text-[#171526]">
                          {industry.trim() || "Not specified"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-[#777386]">Team Size:</span>
                        <span className="font-bold text-[#171526]">
                          {companySize}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-[#777386]">Timeline:</span>
                        <span className="font-bold text-[#171526]">
                          {timeline}
                        </span>
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="lg"
                      onClick={handleCompleteClientWizard}
                      className="w-full rounded-full shadow-md"
                    >
                      Continue to Client Registration{" "}
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </motion.div>
                )}

                {/* ─── EXPLORE BRANCH: EXPLORE PUBLIC CONTENT ─────────────── */}
                {step === "explore" && (
                  <motion.div
                    key="explore"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="py-2 text-center"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-[#E9DFFF] text-[#7957F5] flex items-center justify-center mx-auto mb-3">
                      <Compass className="w-6 h-6" />
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#7957F5]">
                      Explore Zë
                    </p>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#171526] mt-1">
                      Explore Public Content
                    </h2>
                    <p className="text-xs text-[#777386] mt-1 mb-6 max-w-md mx-auto">
                      No account required to discover vetted creatives and live
                      creative opportunities across the studio network.
                    </p>

                    <div className="space-y-3 text-left">
                      <button
                        type="button"
                        onClick={() => handleExploreNavigate("/jobs")}
                        className="w-full p-4 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] transition-all flex items-center justify-between"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#171526]">
                            Client Opportunities
                          </p>
                          <p className="text-xs text-[#777386]">
                            View active roles, briefs, and remote commissions
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#7957F5]" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleExploreNavigate("/jobs?tab=projects")
                        }
                        className="w-full p-4 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] transition-all flex items-center justify-between"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#171526]">
                            Creative Projects Stream
                          </p>
                          <p className="text-xs text-[#777386]">
                            Browse curated studio portfolios and case studies
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#7957F5]" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleExploreNavigate("/jobs?tab=explore")
                        }
                        className="w-full p-4 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] transition-all flex items-center justify-between"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#171526]">
                            THE BLOG &amp; Discussions
                          </p>
                          <p className="text-xs text-[#777386]">
                            Read, write, like, and discuss creative essays
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#7957F5]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExploreNavigate("/creatives")}
                        className="w-full p-4 rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] hover:border-[#7957F5] transition-all flex items-center justify-between"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#171526]">
                            Browse Vetted Creatives
                          </p>
                          <p className="text-xs text-[#777386]">
                            Discover verified creative profiles and QR passes
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#7957F5]" />
                      </button>

                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => handleExploreNavigate()}
                        className="w-full rounded-full mt-2"
                      >
                        Continue Browsing Homepage
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
