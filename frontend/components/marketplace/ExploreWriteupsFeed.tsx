"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  PenTool,
  Heart,
  MessageSquare,
  Share2,
  Send,
  Clock,
  Search,
  X,
  Check,
  ShieldCheck,
  Trash2,
  RefreshCw,
  AlertCircle,
  Sparkles,
  FileText,
  Plus,
} from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { communityApi } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { MAJOR_CREATIVE_CATEGORY_NAMES } from "@/lib/creativeCategories";

export interface CommunityPostItem {
  id: string;
  title: string;
  subtitle?: string | null;
  body: string;
  topic: string;
  tags: string[];
  read_time_minutes: number;
  likes_count: number;
  comments_count: number;
  liked_by_me: boolean;
  can_delete: boolean;
  is_pinned: boolean;
  author_name: string;
  author_handle?: string | null;
  author_role: string;
  author_avatar_url?: string | null;
  is_verified_author: boolean;
  created_at?: string | null;
}

export interface CommunityCommentItem {
  id: string;
  post_id: string;
  author_name: string;
  author_handle?: string | null;
  author_role: string;
  is_verified_author: boolean;
  can_delete?: boolean;
  content: string;
  created_at?: string | null;
}

const WRITEUP_TOPICS = [
  "Creative Essay",
  "Industry Insight",
  "Behind the Craft",
  "Career & Pricing",
  "Open Discussion",
  "Showcase Note",
  ...MAJOR_CREATIVE_CATEGORY_NAMES,
];

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return "Just now";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Just now";
  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 60) return "Just now";
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;
  if (diffSeconds < 604800) return `${Math.floor(diffSeconds / 86400)}d ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getRoleBadgeLabel(role: string, isVerified: boolean): string {
  if (role === "super_admin" || role === "admin") return "Zë Editorial";
  if (role === "creative") return isVerified ? "Verified Creative" : "Creative";
  if (role === "client") return isVerified ? "Verified Client" : "Client Partner";
  if (role === "pending_applicant") return "Pending Applicant";
  return "Community Writer";
}

function getOrCreateVisitorToken(): string {
  if (typeof window === "undefined") return "";
  const existing = localStorage.getItem("ze_visitor_token");
  if (existing) return existing;
  const generated =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `ze-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem("ze_visitor_token", generated);
  return generated;
}

function extractApiError(err: any, fallback: string): string {
  const detail = err?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  return fallback;
}

async function withTransientRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const statusCode = err?.response?.status;
      const isTransient = !err?.response || statusCode >= 500;
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, 1500 * (attempt + 1))
      );
    }
  }
  throw lastError;
}

export function ExploreWriteupsFeed({
  highlightPostId,
}: {
  highlightPostId?: string;
}) {
  const { isAuthenticated, user } = useAuthStore();
  const isAdmin =
    isAuthenticated &&
    (user?.role === "admin" || user?.role === "super_admin");

  const [visitorId, setVisitorId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestRole, setGuestRole] = useState<"community" | "pending_applicant">(
    "community"
  );

  const [posts, setPosts] = useState<CommunityPostItem[]>([]);
  const [totalPosts, setTotalPosts] = useState(0);
  const [search, setSearch] = useState("");
  const [topicFilter, setTopicFilter] = useState("All");
  const [sortBy, setSortBy] = useState<"latest" | "top" | "discussed">("latest");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // Expanded long essays and open comment threads
  const [expandedBodyIds, setExpandedBodyIds] = useState<Record<string, boolean>>({});
  const [openCommentsIds, setOpenCommentsIds] = useState<Record<string, boolean>>({});
  const [commentsByPost, setCommentsByPost] = useState<
    Record<string, CommunityCommentItem[]>
  >({});
  const [loadingComments, setLoadingComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [submittingComment, setSubmittingComment] = useState<
    Record<string, boolean>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Composer Modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [postTitle, setPostTitle] = useState("");
  const [postSubtitle, setPostSubtitle] = useState("");
  const [postTopic, setPostTopic] = useState("Creative Essay");
  const [postTags, setPostTags] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postAuthorHandle, setPostAuthorHandle] = useState("");
  const [composerError, setComposerError] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);

  useEffect(() => {
    setVisitorId(getOrCreateVisitorToken());
    if (typeof window !== "undefined") {
      const savedGuest = localStorage.getItem("ze_guest_author_name");
      if (savedGuest) setGuestName(savedGuest);

      const pendingRaw = sessionStorage.getItem("ze_pending_approval_banner");
      if (pendingRaw) {
        try {
          const parsed = JSON.parse(pendingRaw);
          if (parsed?.firstName && !savedGuest) {
            setGuestName(parsed.firstName);
          }
          setGuestRole("pending_applicant");
        } catch {
          // Ignore malformed banner state
        }
      }
    }
  }, []);

  const fetchPosts = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const vId = visitorId || getOrCreateVisitorToken();
      const res = await communityApi.listPosts({
        search: search.trim() || undefined,
        topic: topicFilter !== "All" ? topicFilter : undefined,
        sort: sortBy,
        visitor_id: vId || undefined,
        per_page: 30,
      });
      const items: CommunityPostItem[] = Array.isArray(res.data?.items)
        ? res.data.items
        : [];
      setPosts(items);
      setTotalPosts(
        typeof res.data?.total === "number" ? res.data.total : items.length
      );
    } catch {
      setPosts([]);
      setErrorMsg(
        "Could not load community write-ups right now. Please try again shortly."
      );
    } finally {
      setIsLoading(false);
    }
  }, [search, topicFilter, sortBy, visitorId]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const loadCommentsForPost = useCallback(async (postId: string) => {
    setLoadingComments((prev) => ({ ...prev, [postId]: true }));
    try {
      const res = await communityApi.listComments(postId);
      const items: CommunityCommentItem[] = Array.isArray(res.data?.items)
        ? res.data.items
        : [];
      setCommentsByPost((prev) => ({ ...prev, [postId]: items }));
    } catch {
      setCommentsByPost((prev) => ({ ...prev, [postId]: prev[postId] || [] }));
    } finally {
      setLoadingComments((prev) => ({ ...prev, [postId]: false }));
    }
  }, []);

  useEffect(() => {
    if (highlightPostId) {
      setExpandedBodyIds((prev) => ({ ...prev, [highlightPostId]: true }));
      setOpenCommentsIds((prev) => ({ ...prev, [highlightPostId]: true }));
      loadCommentsForPost(highlightPostId);
    }
  }, [highlightPostId, loadCommentsForPost]);

  const handleToggleComments = (postId: string) => {
    const nextOpen = !openCommentsIds[postId];
    setOpenCommentsIds((prev) => ({ ...prev, [postId]: nextOpen }));
    if (nextOpen && !commentsByPost[postId]) {
      loadCommentsForPost(postId);
    }
  };

  const handleToggleLike = async (post: CommunityPostItem) => {
    const vId = visitorId || getOrCreateVisitorToken();
    const optimisticLiked = !post.liked_by_me;
    const optimisticCount = Math.max(
      0,
      post.likes_count + (optimisticLiked ? 1 : -1)
    );

    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, liked_by_me: optimisticLiked, likes_count: optimisticCount }
          : p
      )
    );

    try {
      const res = await communityApi.toggleLike(post.id, vId);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                liked_by_me: Boolean(res.data?.liked),
                likes_count:
                  typeof res.data?.likes_count === "number"
                    ? res.data.likes_count
                    : optimisticCount,
              }
            : p
        )
      );
    } catch {
      // Revert optimistic update on failure
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                liked_by_me: post.liked_by_me,
                likes_count: post.likes_count,
              }
            : p
        )
      );
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposerError("");

    if (postTitle.trim().length < 3) {
      setComposerError("Please enter a headline of at least 3 characters.");
      return;
    }
    if (postBody.trim().length < 10) {
      setComposerError("Please write at least 10 characters in your write-up.");
      return;
    }
    if (!isAuthenticated && !guestName.trim()) {
      setComposerError("Please enter your display name before publishing.");
      return;
    }

    if (!isAuthenticated && guestName.trim() && typeof window !== "undefined") {
      localStorage.setItem("ze_guest_author_name", guestName.trim());
    }

    const parsedTags = postTags
      .split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean)
      .slice(0, 8);

    const fallbackAuthorName =
      isAuthenticated && user
        ? `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
          user.email
        : guestName.trim();
    const fallbackAuthorHandle =
      isAuthenticated && user
        ? user.username || undefined
        : postAuthorHandle.trim() || undefined;
    const fallbackAuthorRole =
      isAuthenticated && user ? user.role : guestRole;

    setIsPublishing(true);
    try {
      const res = await withTransientRetry(() =>
        communityApi.createPost({
          title: postTitle.trim(),
          subtitle: postSubtitle.trim() || undefined,
          body: postBody.trim(),
          topic: postTopic,
          tags: parsedTags,
          author_name: fallbackAuthorName,
          author_handle: fallbackAuthorHandle,
          author_role: fallbackAuthorRole,
        })
      );
      const created = res.data as CommunityPostItem;
      setPosts((prev) => [created, ...prev]);
      setTotalPosts((prev) => prev + 1);
      setPostTitle("");
      setPostSubtitle("");
      setPostTags("");
      setPostBody("");
      setComposerOpen(false);
    } catch (err: any) {
      setComposerError(
        extractApiError(
          err,
          "Could not publish your write-up. Please try again."
        )
      );
    } finally {
      setIsPublishing(false);
    }
  };

  const handleAddComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const content = (commentDrafts[postId] || "").trim();
    if (!content) return;
    if (!isAuthenticated && !guestName.trim()) {
      setErrorMsg("Please enter your display name inside the comment box to reply.");
      return;
    }

    if (!isAuthenticated && guestName.trim() && typeof window !== "undefined") {
      localStorage.setItem("ze_guest_author_name", guestName.trim());
    }

    const fallbackAuthorName =
      isAuthenticated && user
        ? `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
          user.email
        : guestName.trim();
    const fallbackAuthorHandle =
      isAuthenticated && user ? user.username || undefined : undefined;
    const fallbackAuthorRole =
      isAuthenticated && user ? user.role : guestRole;

    setSubmittingComment((prev) => ({ ...prev, [postId]: true }));
    try {
      const res = await withTransientRetry(() =>
        communityApi.addComment(postId, {
          content,
          author_name: fallbackAuthorName,
          author_handle: fallbackAuthorHandle,
          author_role: fallbackAuthorRole,
        })
      );
      const createdComment = res.data?.comment as CommunityCommentItem | undefined;
      const newCount = res.data?.comments_count;
      if (createdComment) {
        setCommentsByPost((prev) => ({
          ...prev,
          [postId]: [...(prev[postId] || []), createdComment],
        }));
      }
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments_count:
                  typeof newCount === "number" ? newCount : p.comments_count + 1,
              }
            : p
        )
      );
      setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
    } catch (err: any) {
      setErrorMsg(
        extractApiError(err, "Could not post your comment right now.")
      );
    } finally {
      setSubmittingComment((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const handleDeletePost = async (postId: string, title?: string) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Remove this blog write-up${title ? ` ("${title}")` : ""} permanently?`
      )
    ) {
      return;
    }
    try {
      await communityApi.deletePost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setTotalPosts((prev) => Math.max(0, prev - 1));
    } catch {
      setErrorMsg("Could not delete that post.");
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Remove this comment permanently?")
    ) {
      return;
    }
    try {
      const res = await communityApi.deleteComment(postId, commentId);
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).filter((c) => c.id !== commentId),
      }));
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments_count:
                  typeof res.data?.comments_count === "number"
                    ? res.data.comments_count
                    : Math.max(0, p.comments_count - 1),
              }
            : p
        )
      );
    } catch {
      setErrorMsg("Could not delete that comment.");
    }
  };

  const handleSharePost = (postId: string) => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/jobs?tab=explore&post=${postId}`;
    navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedId(postId);
    setTimeout(() => {
      setCopiedId((prev) => (prev === postId ? null : prev));
    }, 1800);
  };

  const draftWordCount = postBody.trim() ? postBody.trim().split(/\s+/).length : 0;
  const draftReadMinutes = Math.max(1, Math.round(draftWordCount / 200));

  return (
    <div className="space-y-6">
      {/* Substack / Reddit Style Editorial Bar */}
      <GlassCard variant="strong" className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant="secondary" className="gap-1">
                <PenTool className="w-3 h-3" /> THE BLOG • Editorial &amp; Community Feed
              </Badge>
              <span className="text-xs font-bold text-[#7952F5]">
                {totalPosts} {totalPosts === 1 ? "write-up" : "write-ups"}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#171526]">
              Essays, Field Notes &amp; Open Creative Discussions
            </h2>
            <p className="text-xs text-[#77738D] mt-0.5">
              Publish long-form thoughts, industry breakdowns, or questions for the Zë community. Like and discuss underneath any post.
            </p>
          </div>

          <Button
            type="button"
            variant="navy"
            size="md"
            onClick={() => setComposerOpen(true)}
            className="shrink-0"
          >
            <Plus className="w-4 h-4" /> Write a Post
          </Button>
        </div>

        {/* Search & Sort Controls */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#7952F5] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search write-ups, essays, topics, or authors..."
              className="w-full pl-11 pr-4 py-2.5 rounded-full glass-input text-sm"
            />
          </div>

          <div className="inline-flex items-center p-1 rounded-full glass-pill self-start sm:self-auto">
            {(
              [
                { key: "latest", label: "Latest" },
                { key: "top", label: "Top Liked" },
                { key: "discussed", label: "Most Discussed" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSortBy(opt.key)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                  sortBy === opt.key
                    ? "bg-[#171526] text-white shadow-sm"
                    : "text-[#77738D] hover:text-[#171526]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Topic Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {["All", ...WRITEUP_TOPICS].map((topic) => {
            const active = topicFilter === topic;
            return (
              <button
                key={topic}
                type="button"
                onClick={() => setTopicFilter(topic)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-all ${
                  active
                    ? "bg-[#7952F5] border-[#7952F5] text-white shadow-sm"
                    : "bg-white/75 border-[#EAE1FF] text-[#77738D] hover:text-[#171526] hover:border-[#7952F5]"
                }`}
              >
                {topic}
              </button>
            );
          })}
        </div>
      </GlassCard>

      {errorMsg && (
        <GlassCard className="p-4 border-rose-200 bg-rose-50/85 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={fetchPosts}>
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </Button>
        </GlassCard>
      )}

      {/* Main Feed Column (Substack / Reddit editorial width) */}
      <div className="max-w-3xl mx-auto space-y-5">
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="glass-panel rounded-3xl p-6 space-y-3 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#EAE1FF]/80" />
                  <div className="h-3.5 w-40 bg-[#EAE1FF]/80 rounded-full" />
                </div>
                <div className="h-6 w-3/4 bg-[#EAE1FF]/90 rounded-full" />
                <div className="h-3.5 w-full bg-[#EAE1FF]/60 rounded-full" />
                <div className="h-3.5 w-5/6 bg-[#EAE1FF]/60 rounded-full" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <EmptyState
            icon={<FileText className="w-6 h-6" />}
            title={
              search || topicFilter !== "All"
                ? "No write-ups match your search"
                : "Start the First Zë Write-Up"
            }
            description={
              search || topicFilter !== "All"
                ? "Try switching topics or clearing your search query."
                : "Share a creative essay, project breakdown, industry question, or advice for fellow creatives and clients."
            }
            actionLabel={
              search || topicFilter !== "All" ? "Reset Filters" : "Write a Post"
            }
            onAction={
              search || topicFilter !== "All"
                ? () => {
                    setSearch("");
                    setTopicFilter("All");
                  }
                : () => setComposerOpen(true)
            }
          />
        ) : (
          posts.map((post) => {
            const isLong = post.body.length > 420 || post.body.split("\n").length > 5;
            const isExpanded = Boolean(expandedBodyIds[post.id]);
            const displayBody =
              isLong && !isExpanded
                ? `${post.body.slice(0, 420).trimEnd()}...`
                : post.body;
            const commentsOpen = Boolean(openCommentsIds[post.id]);
            const comments = commentsByPost[post.id] || [];
            const initials = post.author_name
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            const isHighlighted = highlightPostId === post.id;

            return (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className={`glass-panel-strong rounded-3xl p-6 sm:p-8 border transition-all ${
                  isHighlighted
                    ? "border-[#7952F5] ring-2 ring-[#7952F5]/20"
                    : "border-white/80 hover:border-[#EAE1FF]"
                }`}
              >
                {/* Author Header & Topic */}
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#7952F5] to-[#9B55FF] text-white font-extrabold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                      {post.author_avatar_url ? (
                        <img
                          src={post.author_avatar_url}
                          alt={post.author_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initials || "Zë"
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-extrabold text-[#171526]">
                          {post.author_name}
                        </span>
                        {post.is_verified_author && (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#7952F5] shrink-0" />
                        )}
                        {post.author_handle && (
                          <span className="text-xs font-semibold text-[#77738D]">
                            @{post.author_handle}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-[#F4F0FF] border border-[#EAE1FF] text-[10px] font-bold text-[#7952F5]">
                          {getRoleBadgeLabel(
                            post.author_role,
                            post.is_verified_author
                          )}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-[#77738D] mt-0.5">
                        <span>{formatRelativeTime(post.created_at)}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#7952F5]" />
                          {post.read_time_minutes} min read
                        </span>
                      </div>
                    </div>
                  </div>

                  <Badge variant="secondary">{post.topic}</Badge>
                </div>

                {/* Editorial Write-Up Content */}
                <div className="space-y-2.5">
                  <h3 className="text-xl sm:text-2xl font-extrabold text-[#171526] leading-snug">
                    {post.title}
                  </h3>
                  {post.subtitle && (
                    <p className="text-sm sm:text-base italic text-[#77738D] leading-relaxed">
                      {post.subtitle}
                    </p>
                  )}
                  <div className="pt-1 text-sm sm:text-[15px] text-[#171526]/90 leading-relaxed whitespace-pre-line">
                    {displayBody}
                  </div>
                  {isLong && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBodyIds((prev) => ({
                          ...prev,
                          [post.id]: !isExpanded,
                        }))
                      }
                      className="text-xs font-extrabold text-[#7952F5] hover:underline pt-1"
                    >
                      {isExpanded ? "Show less" : "Read full write-up"}
                    </button>
                  )}
                </div>

                {/* Tags */}
                {post.tags && post.tags.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {post.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-full bg-[#F4F0FF] border border-[#EAE1FF] text-[11px] font-semibold text-[#77738D]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Engagement Bar: Like, Comment, Share, Delete */}
                <div className="mt-5 pt-4 border-t border-[#EAE1FF] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(post)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold transition-all ${
                        post.liked_by_me
                          ? "bg-[#EAE1FF] border-[#7952F5] text-[#7952F5]"
                          : "bg-white/80 border-[#EAE1FF] text-[#77738D] hover:border-[#7952F5] hover:text-[#171526]"
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5" />
                      <span>{post.likes_count}</span>
                      <span>{post.likes_count === 1 ? "Like" : "Likes"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleComments(post.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold transition-all ${
                        commentsOpen
                          ? "bg-[#171526] border-[#171526] text-white"
                          : "bg-white/80 border-[#EAE1FF] text-[#77738D] hover:border-[#7952F5] hover:text-[#171526]"
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{post.comments_count}</span>
                      <span>
                        {post.comments_count === 1 ? "Comment" : "Comments"}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSharePost(post.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 border border-[#EAE1FF] text-xs font-semibold text-[#77738D] hover:text-[#171526] hover:border-[#7952F5] transition-all"
                    >
                      {copiedId === post.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Share</span>
                        </>
                      )}
                    </button>

                    {(post.can_delete || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => handleDeletePost(post.id, post.title)}
                        title={isAdmin ? "Remove post as Admin" : "Delete write-up"}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50/80 border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-100 hover:border-rose-300 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isAdmin ? "Remove Post" : "Delete"}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Comment Thread (Reddit / Substack style) */}
                <AnimatePresence>
                  {commentsOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-5 pt-5 border-t border-[#EAE1FF]/80 space-y-4">
                        {loadingComments[post.id] ? (
                          <p className="text-xs text-[#77738D]">
                            Loading discussion...
                          </p>
                        ) : comments.length === 0 ? (
                          <p className="text-xs text-[#77738D]">
                            No comments yet. Start the discussion below.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            {comments.map((comment) => (
                              <div
                                key={comment.id}
                                className="p-3.5 rounded-2xl bg-[#FCFAFF]/90 border border-[#EAE1FF]"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-extrabold text-[#171526]">
                                      {comment.author_name}
                                    </span>
                                    {comment.is_verified_author && (
                                      <ShieldCheck className="w-3 h-3 text-[#7952F5]" />
                                    )}
                                    {comment.author_handle && (
                                      <span className="text-[11px] text-[#77738D]">
                                        @{comment.author_handle}
                                      </span>
                                    )}
                                    <span className="px-2 py-0.5 rounded-full bg-[#F4F0FF] text-[10px] font-bold text-[#7952F5]">
                                      {getRoleBadgeLabel(
                                        comment.author_role,
                                        comment.is_verified_author
                                      )}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-[#77738D]">
                                      {formatRelativeTime(comment.created_at)}
                                    </span>
                                    {(comment.can_delete || isAdmin) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDeleteComment(post.id, comment.id)
                                        }
                                        title={
                                          isAdmin
                                            ? "Remove comment as Admin"
                                            : "Delete comment"
                                        }
                                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <p className="text-xs sm:text-sm text-[#171526]/90 whitespace-pre-line leading-relaxed">
                                  {comment.content}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Comment Composer */}
                        <form
                          onSubmit={(e) => handleAddComment(post.id, e)}
                          className="p-3.5 rounded-2xl glass-pill space-y-3"
                        >
                          {!isAuthenticated && (
                            <input
                              type="text"
                              value={guestName}
                              onChange={(e) => setGuestName(e.target.value)}
                              placeholder="Your display name *"
                              required
                              className="w-full px-3.5 py-2 rounded-xl glass-input text-xs font-medium"
                            />
                          )}
                          <div className="flex flex-col sm:flex-row gap-2">
                            <textarea
                              rows={2}
                              value={commentDrafts[post.id] || ""}
                              onChange={(e) =>
                                setCommentDrafts((prev) => ({
                                  ...prev,
                                  [post.id]: e.target.value,
                                }))
                              }
                              placeholder={
                                isAuthenticated
                                  ? `Reply as ${user?.first_name || "member"}...`
                                  : "Add a thoughtful comment..."
                              }
                              className="flex-1 rounded-2xl glass-input p-3 text-xs sm:text-sm resize-none"
                              required
                            />
                            <Button
                              type="submit"
                              variant="navy"
                              size="sm"
                              disabled={
                                Boolean(submittingComment[post.id]) ||
                                !(commentDrafts[post.id] || "").trim()
                              }
                              className="self-end shrink-0"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {submittingComment[post.id] ? "Posting..." : "Reply"}
                            </Button>
                          </div>
                        </form>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.article>
            );
          })
        )}
      </div>

      {/* Substack-Style Write-Up Composer Modal */}
      <AnimatePresence>
        {composerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setComposerOpen(false)}
            className="fixed inset-0 z-50 bg-[#171526]/50 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.18 }}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
              className="w-full max-w-2xl glass-panel-strong rounded-3xl p-5 sm:p-8 shadow-[0_24px_80px_rgba(23,21,38,0.28)] my-auto"
            >
              <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-[#EAE1FF]">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#7952F5]">
                    <Sparkles className="w-3.5 h-3.5" /> Publish to THE BLOG
                  </span>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-[#171526] mt-0.5">
                    Share an Essay, Reflection, or Discussion
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="p-2 rounded-full hover:bg-[#F4F0FF] text-[#77738D]"
                  aria-label="Close write-up composer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {composerError && (
                <div className="p-3.5 mb-4 rounded-2xl bg-rose-50/90 border border-rose-200 text-xs font-semibold text-rose-700">
                  {composerError}
                </div>
              )}

              <form onSubmit={handlePublishPost} className="space-y-4">
                {!isAuthenticated ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF]">
                    <Input
                      label="Your Display Name"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Chidi Ejikonye"
                    />
                    <Input
                      label="Preferred @handle (Optional)"
                      value={postAuthorHandle}
                      onChange={(e) =>
                        setPostAuthorHandle(
                          e.target.value.replace(/^@+/, "").toLowerCase()
                        )
                      }
                      placeholder="e.g. chidi_studio"
                    />
                  </div>
                ) : (
                  <div className="px-4 py-2.5 rounded-2xl glass-pill text-xs text-[#77738D] flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#7952F5] shrink-0" />
                    <span>
                      Publishing as{" "}
                      <strong className="text-[#171526]">
                        {user?.first_name} {user?.last_name}
                      </strong>
                      {user?.username ? ` (@${user.username})` : ""}
                    </span>
                  </div>
                )}

                <Input
                  label="Headline / Title"
                  required
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="e.g. Why Intentional Creative Briefs Unlock Better Work"
                />

                <Input
                  label="Subtitle or Standfirst (Optional)"
                  value={postSubtitle}
                  onChange={(e) => setPostSubtitle(e.target.value)}
                  placeholder="A one-sentence hook that appears beneath your headline..."
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[#171526] uppercase tracking-wider mb-1.5">
                      Topic / Category
                    </label>
                    <select
                      value={postTopic}
                      onChange={(e) => setPostTopic(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-2xl glass-input text-xs font-semibold"
                    >
                      {WRITEUP_TOPICS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Input
                    label="Tags (Optional, comma-separated)"
                    value={postTags}
                    onChange={(e) => setPostTags(e.target.value)}
                    placeholder="branding, pricing, lagos, essay"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] font-bold text-[#171526] uppercase tracking-wider">
                      Write-Up Body *
                    </label>
                    <span className="text-[11px] font-semibold text-[#77738D]">
                      {draftWordCount} words • ~{draftReadMinutes} min read
                    </span>
                  </div>
                  <textarea
                    rows={7}
                    required
                    value={postBody}
                    onChange={(e) => setPostBody(e.target.value)}
                    placeholder="Share your perspective, case breakdown, creative lessons, or open question for the community..."
                    className="w-full rounded-2xl glass-input p-4 text-sm leading-relaxed"
                  />
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                  <Button
                    type="button"
                    variant="glass"
                    size="md"
                    onClick={() => setComposerOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="navy"
                    size="md"
                    disabled={isPublishing}
                  >
                    <PenTool className="w-4 h-4" />
                    {isPublishing ? "Publishing..." : "Publish Write-Up"}
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
