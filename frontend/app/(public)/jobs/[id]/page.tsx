"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  MapPin,
  CheckCircle,
  ArrowLeft,
  Building,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useAuthStore } from "@/store/auth";
import { jobApplicationsApi, publicApi } from "@/lib/api";
import { formatCurrencyRange } from "@/lib/currency";

export default function JobDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [job, setJob] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isApplying, setIsApplying] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [appliedSuccess, setAppliedSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const rawId = typeof params.id === "string" ? params.id : Array.isArray(params.id) ? params.id[0] : "";
    if (!rawId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    publicApi
      .getJob(rawId)
      .then((res) => {
        const d = res.data;
        if (!d) {
          setJob(null);
          return;
        }

        const respList = d.responsibilities
          ? String(d.responsibilities)
              .split(/\r?\n|;/)
              .map((line: string) => line.replace(/^[-•*]\s*/, "").trim())
              .filter(Boolean)
          : [];

        const reqList = d.requirements
          ? String(d.requirements)
              .split(/\r?\n|;/)
              .map((line: string) => line.replace(/^[-•*]\s*/, "").trim())
              .filter(Boolean)
          : [];

        const skillsList =
          Array.isArray(d.skills) && d.skills.length > 0
            ? d.skills
                .map((s: any) =>
                  typeof s === "string" ? s : s?.name || s?.custom || ""
                )
                .filter(Boolean)
            : Array.isArray(d.preferred_skills) && d.preferred_skills.length > 0
            ? d.preferred_skills
                .map((s: any) => String(s || "").trim())
                .filter(Boolean)
            : typeof d.preferred_skills === "string" && d.preferred_skills.trim()
            ? d.preferred_skills
                .split(/[,;\n]+/)
                .map((s: string) => s.trim())
                .filter(Boolean)
            : [];

        const salaryLabel = formatCurrencyRange(
          d.salary_min,
          d.salary_max,
          d.currency,
          {
            disclosed: d.is_salary_disclosed,
            fallback: "Competitive Disclosed Rate",
          }
        );

        setJob({
          id: d.id,
          title: d.title,
          company: d.company_name || d.client_name || "Verified Client",
          location: d.location || "Remote",
          arrangement: String(d.work_arrangement || "remote").replace("_", " "),
          type: String(d.employment_type || "contract").replace("_", " "),
          experience: String(d.experience_level || "senior"),
          salary: salaryLabel,
          category: d.category?.name || d.category_name || "Creative",
          postedDate: d.created_at ? new Date(d.created_at).toLocaleDateString() : "Recently",
          deadline: d.application_deadline
            ? new Date(d.application_deadline).toLocaleDateString()
            : "Open until filled",
          description: d.description || "",
          responsibilities: respList,
          requirements: reqList,
          skills: skillsList,
          customQuestions: Array.isArray(d.custom_questions) ? d.custom_questions : [],
        });
      })
      .catch(() => {
        setJob(null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [params.id]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-[#FCFAFF]">
        <Navbar />
        <main className="flex-1 flex items-center justify-center pt-24 pb-20">
          <p className="text-sm font-semibold text-[#777386]">Loading job details...</p>
        </main>
        <Footer />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen flex flex-col bg-[#FCFAFF]">
        <Navbar />
        <main className="flex-1 flex flex-col items-center justify-center pt-24 pb-20 px-4 text-center">
          <h2 className="text-2xl font-extrabold text-[#171526]">Job Not Found</h2>
          <p className="text-xs text-[#777386] mt-2 max-w-md">
            This job listing is no longer active or does not exist.
          </p>
          <Link href="/jobs" className="mt-6">
            <Button className="rounded-full px-6">
              <ArrowLeft className="w-4 h-4 mr-2" /> Back to Jobs Directory
            </Button>
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      router.push("/sign-in");
      return;
    }
    if (user && user.role !== "creative") {
      setErrorMessage(
        `Only verified Creative accounts can apply for opportunities. You are currently signed in as a ${user.role.replace(
          "_",
          " "
        )}.`
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");
    try {
      await jobApplicationsApi.apply(job.id, {
        cover_letter: coverLetter,
        custom_answers: Object.keys(customAnswers).length > 0 ? customAnswers : undefined,
      });
      setAppliedSuccess(true);
      setIsApplying(false);
    } catch (err: any) {
      const rawDetail = err?.response?.data?.detail;
      const detail =
        typeof rawDetail === "string"
          ? rawDetail
          : Array.isArray(rawDetail) && rawDetail[0]?.msg
          ? String(rawDetail[0].msg)
          : "";
      if (detail && detail.toLowerCase().includes("already applied")) {
        setAppliedSuccess(true);
        setIsApplying(false);
      } else if (
        err?.response?.status === 401 ||
        err?.response?.status === 403
      ) {
        setErrorMessage(
          detail || "Please sign in with a verified Creative account to apply."
        );
      } else {
        setErrorMessage(
          detail ||
            "Could not submit your application right now. Please try again."
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col ambient-mesh-bg">
      <Navbar />

      <main className="flex-1 pt-28 pb-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Breadcrumb */}
          <Link
            href="/jobs"
            className="inline-flex items-center text-xs font-semibold text-[#77738D] hover:text-[#7952F5] mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to all opportunities
          </Link>

          {/* Job Header Card */}
          <div className="p-8 rounded-3xl glass-panel-strong mb-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-bold text-[#7957F5] uppercase tracking-wider">
                    {job.category}
                  </span>
                  <span className="text-[#EEEAF5]">•</span>
                  <Badge variant="subtle" size="sm">
                    Verified Employer
                  </Badge>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#171526]">
                  {job.title}
                </h1>
                <p className="text-sm font-semibold text-[#777386] mt-1 flex items-center gap-2">
                  <Building className="w-4 h-4 text-[#7957F5]" /> {job.company}
                  <span>•</span>
                  <MapPin className="w-4 h-4 text-[#7957F5]" /> {job.location} ({job.arrangement})
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                {appliedSuccess ? (
                  <div className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-sm border border-emerald-200">
                    <CheckCircle className="w-4 h-4" /> Application Submitted
                  </div>
                ) : (
                  <Button
                    size="lg"
                    onClick={() => {
                      if (!isAuthenticated) {
                        router.push("/sign-in");
                        return;
                      }
                      setErrorMessage("");
                      setIsApplying(true);
                    }}
                    className="rounded-full shadow-lg"
                  >
                    Apply for Position
                  </Button>
                )}
              </div>
            </div>

            {/* Quick Specs Grid */}
            <div className="mt-8 pt-8 border-t border-[#EEEAF5] grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3">
                <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">Disclosed Pay</p>
                <p className="text-sm font-extrabold text-emerald-900 mt-1">{job.salary}</p>
              </div>
              <div className="bg-[#FCFAFF] border border-[#EEEAF5] rounded-2xl p-3">
                <p className="text-[11px] font-bold text-[#777386] uppercase tracking-wider">Employment Type</p>
                <p className="text-sm font-bold text-[#171526] mt-1 capitalize">{job.type}</p>
              </div>
              <div className="bg-[#FCFAFF] border border-[#EEEAF5] rounded-2xl p-3">
                <p className="text-[11px] font-bold text-[#777386] uppercase tracking-wider">Experience Level</p>
                <p className="text-sm font-bold text-[#171526] mt-1 capitalize">{job.experience}</p>
              </div>
              <div className="bg-[#FCFAFF] border border-[#EEEAF5] rounded-2xl p-3">
                <p className="text-[11px] font-bold text-[#777386] uppercase tracking-wider">Application Deadline</p>
                <p className="text-sm font-bold text-[#171526] mt-1">{job.deadline}</p>
              </div>
            </div>
          </div>

          {/* Job Content & Details */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-8">
              <div className="p-8 rounded-3xl glass-panel">
                <div className="flex items-center gap-2 mb-3 text-[#7952F5]">
                  <Sparkles className="w-5 h-5" />
                  <h2 className="text-lg font-extrabold text-[#171526]">Role Overview & Scope</h2>
                </div>
                <p className="text-sm text-[#77738D] leading-relaxed whitespace-pre-line">
                  {job.description}
                </p>
              </div>

              {job.responsibilities.length > 0 && (
                <div className="p-8 rounded-3xl glass-panel">
                  <h2 className="text-lg font-bold text-[#171526] mb-4">Key Responsibilities</h2>
                  <ul className="space-y-3">
                    {job.responsibilities.map((r: string, i: number) => (
                      <li key={i} className="flex items-start text-sm text-[#77738D] leading-relaxed">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#7952F5] mt-2 mr-3 flex-shrink-0" />
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {job.requirements.length > 0 && (
                <div className="p-8 rounded-3xl glass-panel">
                  <h2 className="text-lg font-bold text-[#171526] mb-4">Candidate Requirements</h2>
                  <ul className="space-y-3">
                    {job.requirements.map((req: string, i: number) => (
                      <li key={i} className="flex items-start text-sm text-[#77738D] leading-relaxed">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#7952F5] mt-2 mr-3 flex-shrink-0" />
                        {req}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Sidebar */}
            <div className="space-y-6">
              {job.skills.length > 0 && (
                <div className="p-6 rounded-3xl glass-panel">
                  <h3 className="text-sm font-bold text-[#171526] mb-3">Required Tools & Skills</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {job.skills.map((s: string) => (
                      <span
                        key={s}
                        className="px-3 py-1 rounded-full bg-white/80 border border-[#EAE1FF] text-xs font-medium text-[#171526]"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-6 rounded-3xl glass-panel">
                <div className="flex items-center gap-2 mb-2 text-[#7957F5]">
                  <Sparkles className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Zë Quality Guarantee
                  </span>
                </div>
                <p className="text-xs text-[#777386] leading-relaxed">
                  All contracts created through Zë Creatives benefit from verified employer briefs,
                  prompt client feedback, and platform governance.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Application Modal */}
        {isApplying && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
            <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-8 shadow-2xl border border-[#EEEAF5] my-auto max-h-[90vh] overflow-y-auto">
              <h3 className="text-xl font-bold text-[#171526] mb-1">
                Apply for {job.title}
              </h3>
              <p className="text-xs text-[#777386] mb-6">
                Your verified Zë profile and portfolio will be attached automatically.
              </p>

              <form onSubmit={handleApply} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#171526] uppercase tracking-wider mb-2">
                    Cover Note / Relevant Case Study Highlights
                  </label>
                  <textarea
                    rows={5}
                    value={coverLetter}
                    onChange={(e) => setCoverLetter(e.target.value)}
                    placeholder="Briefly explain why you're a great fit and highlight any relevant project from your portfolio..."
                    required
                    className="w-full rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] p-4 text-sm text-[#171526] outline-none focus:border-[#7957F5] focus:bg-white transition-all"
                  />
                </div>

                {job.customQuestions.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <p className="text-xs font-bold text-[#171526] uppercase tracking-wider">
                      Client Screening Questions
                    </p>
                    {job.customQuestions.map((q: string, idx: number) => (
                      <div key={idx}>
                        <label className="block text-xs font-medium text-[#171526] mb-1">
                          {q}
                        </label>
                        <input
                          type="text"
                          required
                          value={customAnswers[q] || ""}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({ ...prev, [q]: e.target.value }))
                          }
                          className="w-full rounded-xl bg-[#FCFAFF] border border-[#EEEAF5] px-3.5 py-2.5 text-xs text-[#171526] outline-none focus:border-[#7957F5]"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {errorMessage && (
                  <p className="text-xs text-red-500 font-medium">{errorMessage}</p>
                )}

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#EEEAF5]">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setIsApplying(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" isLoading={isSubmitting} className="rounded-full px-6">
                    Submit Application
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
