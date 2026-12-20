"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  MapPin,
  ShieldCheck,
  Globe,
  ExternalLink,
  MessageSquare,
  Briefcase,
  GraduationCap,
  Film,
  Image as ImageIcon,
  Maximize2,
  ArrowLeft,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CreativeQrCard } from "@/components/creative/CreativeQrCard";
import { useAuthStore } from "@/store/auth";
import { publicApi, messagingApi } from "@/lib/api";
import { getCurrencySymbol } from "@/lib/currency";
import { detectContactInfoViolation } from "@/lib/contactFilter";

interface ProjectItem {
  id: string;
  title: string;
  category: string;
  mediaType: "image" | "video";
  mediaUrl: string;
  posterUrl?: string;
  description: string;
  tools: string[];
  externalCaseStudyUrl?: string;
}

export default function CreativeProfileDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [creative, setCreative] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeMediaTab, setActiveMediaTab] = useState<"all" | "pictures" | "videos">("all");
  const [activeImageModal, setActiveImageModal] = useState<string | null>(null);

  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [sentSuccess, setSentSuccess] = useState(false);
  const [sendError, setSendError] = useState("");
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    const rawId = typeof params.id === "string" ? params.id : Array.isArray(params.id) ? params.id[0] : "";
    if (!rawId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    publicApi
      .getCreative(rawId)
      .then((res) => {
        const d = res.data;
        if (!d) {
          setCreative(null);
          return;
        }
        const mappedProjects: ProjectItem[] = Array.isArray(d.portfolio_projects)
          ? d.portfolio_projects.map((p: any) => ({
              id: p.id,
              title: p.title,
              category: d.category_name || "Creative Craft",
              mediaType: p.video_url ? ("video" as const) : ("image" as const),
              mediaUrl:
                p.video_url ||
                p.cover_image_url ||
                (Array.isArray(p.media_urls) && p.media_urls[0]) ||
                "/images/hero-sculpture.jpg",
              posterUrl: p.cover_image_url || undefined,
              description: p.description || "",
              tools: Array.isArray(p.tools_used) ? p.tools_used : [],
              externalCaseStudyUrl: p.project_url || undefined,
            }))
          : [];

        const mappedSkills = Array.isArray(d.skills)
          ? d.skills.map((s: any) => ({
              name: s.name,
              level: s.proficiency_level || 5,
            }))
          : [];

        const mappedExp = Array.isArray(d.work_experiences)
          ? d.work_experiences.map((w: any) => ({
              role: w.job_title,
              company: w.company_name,
              period: `${w.start_date || ""} — ${w.is_current ? "Present" : w.end_date || "Present"}`,
              desc: w.description || "",
            }))
          : [];

        const mappedEdu = Array.isArray(d.educations)
          ? d.educations.map((ed: any) => ({
              degree: ed.degree
                ? `${ed.degree}${ed.field_of_study ? ` in ${ed.field_of_study}` : ""}`
                : "Creative Studies",
              school: ed.institution_name,
              year: ed.graduation_year ? String(ed.graduation_year) : "",
            }))
          : [];

        const availLabel =
          d.availability_status === "available"
            ? "Available Immediately"
            : d.availability_status === "open_to_offers"
            ? "Open to Select Offers"
            : "Booked / Unavailable";

        setCreative({
          id: d.id,
          user_id: d.user_id || "",
          username: d.username || null,
          member_id: d.member_id || null,
          name: `${d.first_name || ""} ${d.last_name || ""}`.trim() || "Creative",
          headline: d.professional_headline || d.headline || "Verified Creative Professional",
          location: d.location || "Remote",
          hourlyRate: d.hourly_rate
            ? `${getCurrencySymbol(d.currency)}${Number(d.hourly_rate).toLocaleString()} / hr`
            : "Contact for Rate",
          projectRate: d.project_rate_min
            ? `From ${getCurrencySymbol(d.currency)}${Number(d.project_rate_min).toLocaleString()} / project`
            : "",
          availability: availLabel,
          portfolioWebsite: d.portfolio_url || "",
          behanceUrl: d.behance_url || "",
          dribbbleUrl: d.dribbble_url || "",
          bio: d.bio || "No bio added yet.",
          avatar: d.avatar_url || "",
          cover: d.cover_image_url || "/images/hero-sculpture.jpg",
          skills: mappedSkills,
          projects: mappedProjects,
          experience: mappedExp,
          education: mappedEdu,
        });
      })
      .catch(() => {
        setCreative(null);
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
          <p className="text-sm font-semibold text-[#777386]">Loading creative profile...</p>
        </main>
        <Footer />
      </div>
    );
  }

  if (!creative) {
    return (
      <div className="min-h-screen flex flex-col bg-[#FCFAFF]">
        <Navbar />
        <main className="flex-1 flex flex-col items-center justify-center pt-24 pb-20 px-4 text-center">
          <h2 className="text-2xl font-extrabold text-[#171526]">Creative Profile Not Found</h2>
          <p className="text-xs text-[#777386] mt-2 max-w-md">
            This creative profile does not exist or is currently set to private.
          </p>
          <Link href="/creatives" className="mt-6">
            <Button className="rounded-full px-6">
              <ArrowLeft className="w-4 h-4 mr-2" /> Back to Creatives Directory
            </Button>
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const filteredProjects: ProjectItem[] = creative.projects.filter((p: ProjectItem) => {
    if (activeMediaTab === "pictures") return p.mediaType === "image";
    if (activeMediaTab === "videos") return p.mediaType === "video";
    return true;
  });

  const pictureCount = creative.projects.filter((p: ProjectItem) => p.mediaType === "image").length;
  const videoCount = creative.projects.filter((p: ProjectItem) => p.mediaType === "video").length;

  const isAdmin = user?.role === "admin" || user?.role === "super_admin";
  const contactViolation = !isAdmin
    ? detectContactInfoViolation(messageText)
    : null;

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      router.push("/sign-in");
      return;
    }
    if (user?.id && creative.user_id && user.id === creative.user_id) {
      setSendError("You cannot send a direct message to your own profile.");
      return;
    }
    if (contactViolation) {
      setSendError(contactViolation);
      return;
    }
    setIsSending(true);
    setSendError("");
    try {
      if (creative.user_id) {
        await messagingApi.createConversation({
          recipient_user_id: creative.user_id,
          subject: `Direct Portfolio Inquiry — ${creative.name}`,
          initial_message: messageText,
        });
      }
      setSentSuccess(true);
      setTimeout(() => {
        setSentSuccess(false);
        setContactModalOpen(false);
        setMessageText("");
        setSendError("");
      }, 1500);
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setSendError(
        typeof detail === "string"
          ? detail
          : "Could not send your message right now. Please try again."
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col ambient-mesh-bg">
      <Navbar />

      <main className="flex-1 pt-24 pb-20">
        {/* Cover Photo */}
        <div className="h-64 sm:h-80 w-full relative overflow-hidden bg-[#171526]">
          <img
            src={creative.cover}
            alt="Cover"
            className="w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#171526]/75 via-transparent to-transparent" />
        </div>

        {/* Profile Card Header */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative -mt-20 p-8 rounded-3xl glass-panel-strong flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
              {creative.avatar ? (
                <img
                  src={creative.avatar}
                  alt={creative.name}
                  className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl border-4 border-white object-cover shadow-lg bg-white"
                />
              ) : (
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl border-4 border-white bg-[#7957F5] text-white flex items-center justify-center font-black text-4xl shadow-lg">
                  {creative.name[0]}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[#171526]">
                    {creative.name}
                  </h1>
                  <ShieldCheck className="w-6 h-6 text-[#7957F5]" />
                  <Badge variant="subtle" size="sm">
                    Verified Creative
                  </Badge>
                  {creative.username && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#E9DFFF] text-[#7957F5] text-xs font-bold">
                      @{creative.username}
                    </span>
                  )}
                  {creative.member_id && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FCFAFF] border border-[#EEEAF5] text-[#171526] text-[11px] font-mono font-bold">
                      {creative.member_id}
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-[#171526]">{creative.headline}</p>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-[#777386]">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#7957F5]" /> {creative.location}
                  </span>
                  <span>•</span>
                  <span className="text-emerald-700 font-semibold">{creative.availability}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <div className="text-left sm:text-right mr-2">
                <span className="text-xs text-[#777386] block">Verified Rate</span>
                <span className="text-xl font-black text-[#7957F5]">{creative.hourlyRate}</span>
              </div>
              <Button
                size="lg"
                onClick={() => setContactModalOpen(true)}
                className="rounded-full shadow-lg bg-[#7957F5] hover:bg-[#6844E2]"
              >
                <MessageSquare className="w-4 h-4 mr-2" /> Inquire & Book
              </Button>
            </div>
          </div>

          {/* Direct Portfolio Link Banner */}
          {(creative.portfolioWebsite || creative.behanceUrl || creative.dribbbleUrl) && (
            <div className="mt-6 p-5 rounded-2xl bg-gradient-to-r from-[#E9DFFF]/60 via-[#FCFAFF] to-white border border-[#E9DFFF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#7957F5] text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#171526]">
                    Personal Portfolio & Direct Channels
                  </h4>
                  <p className="text-xs text-[#777386]">
                    View live interactive case studies, published client work, and high-res video reels.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {creative.portfolioWebsite && (
                  <a
                    href={creative.portfolioWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#7957F5] text-white text-xs font-bold hover:bg-[#6844E2] transition-colors shadow-sm"
                  >
                    <Globe className="w-3.5 h-3.5" /> Visit External Portfolio ↗
                  </a>
                )}
                {creative.behanceUrl && (
                  <a
                    href={creative.behanceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-white border border-[#EEEAF5] text-xs font-semibold text-[#171526] hover:bg-[#FCFAFF] transition-colors"
                  >
                    Behance ↗
                  </a>
                )}
                {creative.dribbbleUrl && (
                  <a
                    href={creative.dribbbleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-white border border-[#EEEAF5] text-xs font-semibold text-[#171526] hover:bg-[#FCFAFF] transition-colors"
                  >
                    Dribbble ↗
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Profile Content */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mt-10">
            {/* Left 2 Cols: Bio & Portfolio Showcase */}
            <div className="lg:col-span-2 space-y-10">
              {/* About Bio */}
              <div className="p-8 rounded-3xl bg-white border border-[#EEEAF5] shadow-sm">
                <h2 className="text-lg font-bold text-[#171526] mb-4">About the Creative</h2>
                <p className="text-sm text-[#777386] leading-relaxed whitespace-pre-line">
                  {creative.bio}
                </p>
              </div>

              {/* Portfolio Showcase */}
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                  <div>
                    <h2 className="text-xl font-bold text-[#171526]">Curated Work & Media</h2>
                    <p className="text-xs text-[#777386] mt-0.5">
                      Explore picture galleries, live motion reels, and verified project deliverables.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 p-1 rounded-full bg-[#FCFAFF] border border-[#EEEAF5]">
                    <button
                      onClick={() => setActiveMediaTab("all")}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                        activeMediaTab === "all"
                          ? "bg-[#7957F5] text-white shadow-sm"
                          : "text-[#777386] hover:text-[#171526]"
                      }`}
                    >
                      All Works ({creative.projects.length})
                    </button>
                    <button
                      onClick={() => setActiveMediaTab("pictures")}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 transition-all ${
                        activeMediaTab === "pictures"
                          ? "bg-[#7957F5] text-white shadow-sm"
                          : "text-[#777386] hover:text-[#171526]"
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" /> Pictures ({pictureCount})
                    </button>
                    <button
                      onClick={() => setActiveMediaTab("videos")}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 transition-all ${
                        activeMediaTab === "videos"
                          ? "bg-[#7957F5] text-white shadow-sm"
                          : "text-[#777386] hover:text-[#171526]"
                      }`}
                    >
                      <Film className="w-3.5 h-3.5" /> Video Reels ({videoCount})
                    </button>
                  </div>
                </div>

                {filteredProjects.length > 0 ? (
                  <div className="space-y-6">
                    {filteredProjects.map((proj) => (
                      <div
                        key={proj.id}
                        className="rounded-3xl overflow-hidden bg-white border border-[#EEEAF5] hover:border-[#7957F5] transition-all group shadow-sm"
                      >
                        {proj.mediaType === "video" ? (
                          <div className="relative h-72 sm:h-80 w-full overflow-hidden bg-black flex items-center justify-center">
                            <video
                              controls
                              poster={proj.posterUrl}
                              preload="metadata"
                              className="w-full h-full object-cover"
                            >
                              <source src={proj.mediaUrl} type="video/mp4" />
                              Your browser does not support the video tag.
                            </video>
                          </div>
                        ) : (
                          <div className="relative h-64 sm:h-72 w-full overflow-hidden bg-zinc-100">
                            <img
                              src={proj.mediaUrl}
                              alt={proj.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                            <button
                              onClick={() => setActiveImageModal(proj.mediaUrl)}
                              className="absolute bottom-4 right-4 p-2 rounded-full bg-white/90 text-[#171526] hover:bg-white shadow-md transition-transform hover:scale-110"
                              title="Expand High-Res Picture"
                            >
                              <Maximize2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}

                        <div className="p-6">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <Badge variant="secondary" size="sm">
                              {proj.category}
                            </Badge>
                            {proj.externalCaseStudyUrl && (
                              <a
                                href={proj.externalCaseStudyUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-bold text-[#7957F5] hover:underline flex items-center gap-1"
                              >
                                External Case Study <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>

                          <h3 className="text-lg font-bold text-[#171526] mb-2">{proj.title}</h3>
                          <p className="text-xs text-[#777386] leading-relaxed mb-4">
                            {proj.description}
                          </p>

                          {proj.tools.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[#EEEAF5]">
                              <span className="text-[11px] text-[#777386] font-semibold mr-1">
                                Tools:
                              </span>
                              {proj.tools.map((t) => (
                                <span
                                  key={t}
                                  className="px-2.5 py-0.5 rounded-full bg-[#FCFAFF] border border-[#EEEAF5] text-[11px] font-medium text-[#171526]"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-10 rounded-3xl bg-white border border-[#EEEAF5] text-center">
                    <p className="text-xs text-[#777386]">No portfolio projects published yet.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Right Sidebar */}
            <div className="space-y-8">
              {creative.member_id && (
                <CreativeQrCard
                  memberId={creative.member_id}
                  username={creative.username}
                  fullName={creative.name}
                  headline={creative.headline}
                  avatarUrl={creative.avatar}
                  profileId={creative.id}
                  compact
                />
              )}

              {/* Skills */}
              <div className="p-6 rounded-3xl bg-white border border-[#EEEAF5] shadow-sm">
                <h3 className="text-sm font-bold text-[#171526] mb-4">Core Skills & Mastery</h3>
                {creative.skills.length > 0 ? (
                  <div className="space-y-3">
                    {creative.skills.map((s: any) => (
                      <div key={s.name}>
                        <div className="flex justify-between text-xs font-semibold text-[#171526] mb-1">
                          <span>{s.name}</span>
                          <span className="text-[#7957F5]">{s.level} / 5</span>
                        </div>
                        <div className="w-full bg-[#EEEAF5] h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-[#7957F5] h-full rounded-full"
                            style={{ width: `${(s.level / 5) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#777386]">No skills listed yet.</p>
                )}
              </div>

              {/* Work Experience */}
              <div className="p-6 rounded-3xl bg-white border border-[#EEEAF5] shadow-sm">
                <h3 className="text-sm font-bold text-[#171526] mb-4 flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#7957F5]" /> Experience History
                </h3>
                {creative.experience.length > 0 ? (
                  <div className="space-y-4">
                    {creative.experience.map((exp: any, i: number) => (
                      <div key={i} className="border-l-2 border-[#EEEAF5] pl-4">
                        <p className="text-xs font-bold text-[#171526]">{exp.role}</p>
                        <p className="text-xs text-[#7957F5] font-medium">{exp.company}</p>
                        <p className="text-[11px] text-[#777386] mb-1">{exp.period}</p>
                        <p className="text-xs text-[#777386]">{exp.desc}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#777386]">No experience entries added yet.</p>
                )}
              </div>

              {/* Education */}
              <div className="p-6 rounded-3xl bg-white border border-[#EEEAF5] shadow-sm">
                <h3 className="text-sm font-bold text-[#171526] mb-4 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#7957F5]" /> Education
                </h3>
                {creative.education.length > 0 ? (
                  <div className="space-y-3">
                    {creative.education.map((edu: any, i: number) => (
                      <div key={i}>
                        <p className="text-xs font-bold text-[#171526]">{edu.degree}</p>
                        <p className="text-xs text-[#7957F5]">{edu.school}</p>
                        <p className="text-[11px] text-[#777386]">{edu.year}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#777386]">No education entries added yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* High-Res Image Lightbox Modal */}
        {activeImageModal && (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setActiveImageModal(null)}
          >
            <div className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center">
              <button
                onClick={() => setActiveImageModal(null)}
                className="absolute -top-12 right-0 text-white font-bold text-sm bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-full"
              >
                ✕ Close
              </button>
              <img
                src={activeImageModal}
                alt="High Res Preview"
                className="max-h-[85vh] w-auto rounded-2xl shadow-2xl object-contain border border-white/10"
              />
            </div>
          </div>
        )}

        {/* Contact / Inquire Modal */}
        {contactModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
            <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-8 shadow-2xl border border-[#EEEAF5] my-auto">
              <h3 className="text-xl font-bold text-[#171526] mb-1">
                Inquire with {creative.name}
              </h3>
              <p className="text-xs text-[#777386] mb-6">
                Start a direct collaboration, request custom deliverables, or send a contract offer.
              </p>

              {sentSuccess ? (
                <div className="py-8 text-center text-emerald-700 font-semibold text-sm">
                  Message sent! {creative.name} will be notified directly in their studio inbox.
                </div>
              ) : (
                <form onSubmit={handleSendMessage} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#171526] uppercase tracking-wider mb-2">
                      Project Scope & Message
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder={`Hi ${creative.name.split(" ")[0]}, we love your portfolio and would like to discuss an upcoming brief...`}
                      className="w-full rounded-2xl bg-[#FCFAFF] border border-[#EEEAF5] p-4 text-sm text-[#171526] outline-none focus:border-[#7957F5] transition-colors"
                    />
                  </div>

                  {contactViolation && (
                    <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                      {contactViolation}
                    </p>
                  )}

                  {sendError && sendError !== contactViolation && (
                    <p className="text-xs font-semibold text-rose-600">{sendError}</p>
                  )}

                  <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#EEEAF5]">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setSendError("");
                        setContactModalOpen(false);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      isLoading={isSending}
                      disabled={Boolean(contactViolation)}
                      className="rounded-full px-6 bg-[#7957F5] hover:bg-[#6844E2]"
                    >
                      Send Inquiry
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
