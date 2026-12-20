"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  MessageSquare,
  Search,
  RefreshCw,
  Trash2,
  Eye,
  Clock,
  Users,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { messagingApi } from "@/lib/api";

interface AdminParticipant {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  member_id?: string | null;
  role: string;
  avatar_url?: string | null;
}

interface AdminConversationItem {
  id: string;
  subject?: string | null;
  created_at?: string | null;
  last_message_at?: string | null;
  message_count: number;
  agreement_status?: string | null;
  participants: AdminParticipant[];
  last_message?: {
    content: string;
    sender_name: string;
    sender_role: string;
    created_at?: string | null;
    is_deleted?: boolean;
  } | null;
}

interface AdminTranscriptMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_email: string;
  sender_username?: string | null;
  sender_role: string;
  content: string;
  created_at?: string | null;
  is_deleted: boolean;
}

interface AdminGlobalMessageItem {
  id: string;
  conversation_id: string;
  conversation_subject?: string | null;
  sender: AdminParticipant | null;
  recipients: AdminParticipant[];
  content: string;
  created_at?: string | null;
  is_deleted: boolean;
}

interface SuperAdminMessagesMonitorProps {
  onNotify?: (message: string, type?: "success" | "warning" | "error") => void;
  onSummaryChange?: (summary: {
    total_conversations: number;
    total_messages: number;
    active_today: number;
  }) => void;
}

export function SuperAdminMessagesMonitor({
  onNotify,
  onSummaryChange,
}: SuperAdminMessagesMonitorProps) {
  const [viewMode, setViewMode] = useState<"threads" | "feed">("threads");
  const [summary, setSummary] = useState({
    total_conversations: 0,
    total_messages: 0,
    active_today: 0,
  });

  // Threads view state
  const [conversations, setConversations] = useState<AdminConversationItem[]>([]);
  const [threadSearch, setThreadSearch] = useState("");
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [mobileThreadOpen, setMobileThreadOpen] = useState(false);
  const [selectedConvMeta, setSelectedConvMeta] = useState<{
    subject?: string | null;
    participants: AdminParticipant[];
  } | null>(null);
  const [transcript, setTranscript] = useState<AdminTranscriptMessage[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingTranscript, setLoadingTranscript] = useState(false);

  // Global message feed state
  const [feedMessages, setFeedMessages] = useState<AdminGlobalMessageItem[]>([]);
  const [feedSearch, setFeedSearch] = useState("");
  const [feedRole, setFeedRole] = useState<"all" | "client" | "creative">("all");
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadConversations = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingThreads(true);
      try {
        const res = await messagingApi.adminListConversations({
          search: threadSearch.trim() || undefined,
          limit: 200,
        });
        const items: AdminConversationItem[] = Array.isArray(res.data?.items)
          ? res.data.items
          : [];
        setConversations(items);
        if (res.data?.summary) {
          setSummary(res.data.summary);
          onSummaryChange?.(res.data.summary);
        }
        if (items.length > 0 && !selectedConvId) {
          setSelectedConvId(items[0].id);
        }
      } catch (err: any) {
        if (!silent) {
          onNotify?.(
            err?.response?.data?.detail || "Could not load platform conversations.",
            "warning"
          );
        }
      } finally {
        if (!silent) setLoadingThreads(false);
      }
    },
    [threadSearch, selectedConvId, onNotify, onSummaryChange]
  );

  const loadTranscript = useCallback(
    async (convId: string, silent = false) => {
      if (!silent) setLoadingTranscript(true);
      try {
        const res = await messagingApi.adminGetConversationMessages(convId);
        setSelectedConvMeta(res.data?.conversation || null);
        setTranscript(Array.isArray(res.data?.messages) ? res.data.messages : []);
      } catch {
        if (!silent) setTranscript([]);
      } finally {
        if (!silent) setLoadingTranscript(false);
      }
    },
    []
  );

  const loadFeed = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingFeed(true);
      try {
        const res = await messagingApi.adminListAllMessages({
          search: feedSearch.trim() || undefined,
          role: feedRole === "all" ? undefined : feedRole,
          limit: 250,
        });
        setFeedMessages(Array.isArray(res.data?.items) ? res.data.items : []);
      } catch (err: any) {
        if (!silent) {
          onNotify?.(
            err?.response?.data?.detail || "Could not load global message stream.",
            "warning"
          );
        }
      } finally {
        if (!silent) setLoadingFeed(false);
      }
    },
    [feedSearch, feedRole, onNotify]
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (selectedConvId) {
      loadTranscript(selectedConvId);
    }
  }, [selectedConvId, loadTranscript]);

  useEffect(() => {
    if (viewMode === "feed") {
      loadFeed();
    }
  }, [viewMode, loadFeed]);

  // Silent 10s live polling while visible
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      loadConversations(true);
      if (viewMode === "threads" && selectedConvId) {
        loadTranscript(selectedConvId, true);
      } else if (viewMode === "feed") {
        loadFeed(true);
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [viewMode, selectedConvId, loadConversations, loadTranscript, loadFeed]);

  const handleDeleteMessage = async (messageId: string) => {
    const confirmed = window.confirm(
      "Remove this message for moderation? It will be hidden from participants and logged in Audit Logs."
    );
    if (!confirmed) return;
    setDeletingId(messageId);
    try {
      await messagingApi.adminDeleteMessage(messageId);
      onNotify?.("Message removed for moderation.", "success");
      if (selectedConvId) await loadTranscript(selectedConvId, true);
      if (viewMode === "feed") await loadFeed(true);
      await loadConversations(true);
    } catch (err: any) {
      onNotify?.(
        err?.response?.data?.detail || "Could not remove message.",
        "warning"
      );
    } finally {
      setDeletingId(null);
    }
  };

  const openThreadFromFeed = (conversationId: string) => {
    setSelectedConvId(conversationId);
    setViewMode("threads");
  };

  const roleBadgeClass = (role?: string) => {
    const r = (role || "").toLowerCase();
    if (r === "client") return "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (r === "creative") return "bg-[#F4F0FF] text-[#7952F5] border-[#EAE1FF]";
    return "bg-[#171526] text-white border-[#171526]";
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <GlassCard variant="strong" className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#77738D]">Total Conversations</p>
            <Users className="w-4 h-4 text-[#7952F5]" />
          </div>
          <p className="text-2xl font-extrabold text-[#171526] mt-2">
            {summary.total_conversations}
          </p>
          <p className="text-[11px] text-[#77738D] mt-0.5">
            All client ↔ creative &amp; platform threads
          </p>
        </GlassCard>

        <GlassCard variant="strong" className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#77738D]">Total Messages Sent</p>
            <MessageSquare className="w-4 h-4 text-[#7952F5]" />
          </div>
          <p className="text-2xl font-extrabold text-[#7952F5] mt-2">
            {summary.total_messages}
          </p>
          <p className="text-[11px] text-[#77738D] mt-0.5">
            Read-only audit • never marks chats read
          </p>
        </GlassCard>

        <GlassCard variant="strong" className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#77738D]">Messages Today (UTC)</p>
            <Clock className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 mt-2">
            {summary.active_today}
          </p>
          <p className="text-[11px] text-[#77738D] mt-0.5">
            Live sync every 10 seconds
          </p>
        </GlassCard>
      </div>

      {/* Mode Switcher & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/80 border border-[#EAE1FF] shadow-sm">
          <button
            type="button"
            onClick={() => setViewMode("threads")}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
              viewMode === "threads"
                ? "bg-[#7952F5] text-white shadow-sm"
                : "text-[#77738D] hover:text-[#171526]"
            }`}
          >
            All Conversations ({conversations.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode("feed")}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
              viewMode === "feed"
                ? "bg-[#7952F5] text-white shadow-sm"
                : "text-[#77738D] hover:text-[#171526]"
            }`}
          >
            Every Single Message ({summary.total_messages})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#7952F5] bg-[#F4F0FF] border border-[#EAE1FF] px-3 py-1.5 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" /> Super Admin Oversight
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              loadConversations();
              if (selectedConvId) loadTranscript(selectedConvId);
              if (viewMode === "feed") loadFeed();
            }}
            className="rounded-full"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
          </Button>
        </div>
      </div>

      {/* VIEW 1: SPLIT-PANE ALL CONVERSATIONS */}
      {viewMode === "threads" && (
        <div className="rounded-3xl glass-panel overflow-hidden h-[calc(100dvh-250px)] min-h-[500px] max-h-[720px] lg:h-[620px] lg:max-h-none">
          <div
            className={`flex w-[200%] lg:w-full h-full transition-transform duration-300 ease-out lg:transition-none lg:translate-x-0 lg:grid lg:grid-cols-12 ${
              mobileThreadOpen && selectedConvId
                ? "-translate-x-1/2"
                : "translate-x-0"
            }`}
          >
          {/* Sidebar List */}
          <div className="w-1/2 lg:w-auto lg:col-span-4 h-full border-r border-[#EAE1FF] bg-[#FCFAFF]/70 flex flex-col min-w-0">
            <div className="p-4 border-b border-[#EAE1FF] space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#77738D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Search user, email, subject, text..."
                  className="w-full pl-9 pr-3 py-2 rounded-full bg-white border border-[#EAE1FF] text-xs text-[#171526] outline-none focus:border-[#7952F5]"
                />
              </div>
            </div>

            {loadingThreads ? (
              <div className="p-10 text-center text-xs text-[#77738D]">
                Loading conversations...
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-10 text-center my-auto space-y-2">
                <MessageSquare className="w-7 h-7 text-[#7952F5] mx-auto" />
                <p className="text-xs font-bold text-[#171526]">
                  No conversations found
                </p>
                <p className="text-[11px] text-[#77738D]">
                  Any chat started between a client and creative appears here immediately.
                </p>
              </div>
            ) : (
              <div className="flex-1 min-h-0 divide-y divide-[#EAE1FF] overflow-y-auto">
                {conversations.map((c) => {
                  const isSelected = selectedConvId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedConvId(c.id);
                        setMobileThreadOpen(true);
                      }}
                      className={`w-full text-left p-4 transition-colors space-y-1.5 ${
                        isSelected
                          ? "bg-[#EAE1FF]/60 border-l-4 border-[#7952F5]"
                          : "hover:bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#171526] truncate">
                            {c.participants.map((p) => p.name).join(" ↔ ") || "Conversation"}
                          </p>
                          {c.subject && (
                            <p className="text-[11px] font-semibold text-[#7952F5] truncate">
                              {c.subject}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#EAE1FF] text-[10px] font-extrabold text-[#171526]">
                            {c.message_count}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#77738D]/70 lg:hidden" />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {c.participants.map((p) => (
                          <span
                            key={p.id}
                            className={`px-1.5 py-0.5 rounded-full border text-[9px] font-bold uppercase ${roleBadgeClass(
                              p.role
                            )}`}
                          >
                            {p.role}
                          </span>
                        ))}
                        {c.agreement_status && (
                          <Badge
                            variant={
                              ["mutually_agreed", "in_progress", "completed"].includes(
                                c.agreement_status
                              )
                                ? "success"
                                : "warning"
                            }
                            size="sm"
                          >
                            {c.agreement_status.replace(/_/g, " ")}
                          </Badge>
                        )}
                      </div>

                      {c.last_message && (
                        <p className="text-[11px] text-[#77738D] line-clamp-2">
                          <strong className="text-[#171526]">
                            {c.last_message.sender_name}:
                          </strong>{" "}
                          {c.last_message.is_deleted
                            ? "[Removed for moderation]"
                            : c.last_message.content}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Pane Transcript */}
          <div className="w-1/2 lg:w-auto lg:col-span-8 h-full flex flex-col bg-white min-w-0">
            {selectedConvId ? (
              <>
                <div className="shrink-0 max-h-[40%] overflow-y-auto p-4 sm:p-5 border-b border-[#EAE1FF] bg-[#FCFAFF]/50 space-y-2">
                  <button
                    type="button"
                    onClick={() => setMobileThreadOpen(false)}
                    className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4F0FF] border border-[#EAE1FF] text-xs font-bold text-[#7952F5] mb-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> All chats
                  </button>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[#171526]">
                      {selectedConvMeta?.subject || "Full Conversation Transcript"}
                    </h3>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#77738D]">
                      <Eye className="w-3.5 h-3.5 text-[#7952F5]" /> Read-only audit view
                    </span>
                  </div>
                  {selectedConvMeta?.participants && (
                    <div className="flex flex-wrap gap-2">
                      {selectedConvMeta.participants.map((p) => (
                        <div
                          key={p.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#EAE1FF] text-[11px]"
                        >
                          <span className="font-extrabold text-[#171526]">{p.name}</span>
                          <span className="text-[#77738D]">({p.email})</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full border text-[9px] font-bold uppercase ${roleBadgeClass(
                              p.role
                            )}`}
                          >
                            {p.role}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-h-0 p-4 sm:p-5 space-y-3 overflow-y-auto">
                  {loadingTranscript ? (
                    <p className="text-xs text-[#77738D] text-center py-10">
                      Loading messages...
                    </p>
                  ) : transcript.length === 0 ? (
                    <p className="text-xs text-[#77738D] text-center py-10">
                      No messages in this thread yet.
                    </p>
                  ) : (
                    transcript.map((m) => (
                      <div
                        key={m.id}
                        className={`p-4 rounded-2xl border text-xs space-y-1.5 ${
                          m.is_deleted
                            ? "bg-rose-50/60 border-rose-200"
                            : m.sender_role === "client"
                            ? "bg-emerald-50/40 border-emerald-200/80"
                            : "bg-[#FCFAFF] border-[#EAE1FF]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold text-[#171526]">
                              {m.sender_name}
                            </span>
                            <span className="text-[#77738D]">({m.sender_email})</span>
                            <span
                              className={`px-1.5 py-0.5 rounded-full border text-[9px] font-bold uppercase ${roleBadgeClass(
                                m.sender_role
                              )}`}
                            >
                              {m.sender_role}
                            </span>
                            {m.is_deleted && (
                              <Badge variant="danger" size="sm">
                                Removed
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {m.created_at && (
                              <span className="text-[10.5px] text-[#77738D]">
                                {new Date(m.created_at).toLocaleString()}
                              </span>
                            )}
                            {!m.is_deleted && (
                              <button
                                type="button"
                                disabled={deletingId === m.id}
                                onClick={() => handleDeleteMessage(m.id)}
                                className="p-1.5 rounded-full hover:bg-rose-100 text-[#77738D] hover:text-rose-600 transition-colors"
                                title="Remove message for moderation"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-[#171526] leading-relaxed whitespace-pre-wrap">
                          {m.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="m-auto p-10 text-center space-y-2">
                <MessageSquare className="w-8 h-8 text-[#7952F5] mx-auto" />
                <p className="text-sm font-extrabold text-[#171526]">
                  Select a conversation to inspect every message
                </p>
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* VIEW 2: GLOBAL STREAM OF EVERY SINGLE MESSAGE */}
      {viewMode === "feed" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl glass-panel flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#77738D] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={feedSearch}
                onChange={(e) => setFeedSearch(e.target.value)}
                placeholder="Search any message text, sender, recipient, or subject..."
                className="w-full pl-9 pr-4 py-2 rounded-full bg-white border border-[#EAE1FF] text-xs text-[#171526] outline-none focus:border-[#7952F5]"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(["all", "client", "creative"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setFeedRole(r)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize border transition-all ${
                    feedRole === r
                      ? "bg-[#7952F5] text-white border-[#7952F5]"
                      : "bg-white text-[#77738D] border-[#EAE1FF] hover:text-[#171526]"
                  }`}
                >
                  {r === "all" ? "All Senders" : `${r}s`}
                </button>
              ))}
            </div>
          </div>

          {loadingFeed ? (
            <GlassCard variant="strong" className="p-12 text-center text-xs text-[#77738D]">
              Loading every message sent on Zë...
            </GlassCard>
          ) : feedMessages.length === 0 ? (
            <GlassCard variant="strong" className="p-12 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-[#7952F5] mx-auto" />
              <p className="text-sm font-extrabold text-[#171526]">No messages match your filter</p>
            </GlassCard>
          ) : (
            <div className="space-y-3">
              {feedMessages.map((m) => (
                <GlassCard
                  key={m.id}
                  variant="strong"
                  className={`p-4 space-y-2 ${m.is_deleted ? "border-rose-200 bg-rose-50/30" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-[#171526]">
                        {m.sender?.name || "Unknown"}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full border text-[9px] font-bold uppercase ${roleBadgeClass(
                          m.sender?.role
                        )}`}
                      >
                        {m.sender?.role || "user"}
                      </span>
                      <ArrowRight className="w-3 h-3 text-[#77738D]" />
                      <span className="font-bold text-[#171526]">
                        {m.recipients.map((r) => r.name).join(", ") || "—"}
                      </span>
                      {m.conversation_subject && (
                        <span className="text-[11px] font-semibold text-[#7952F5]">
                          • {m.conversation_subject}
                        </span>
                      )}
                      {m.is_deleted && (
                        <Badge variant="danger" size="sm">
                          Removed
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {m.created_at && (
                        <span className="text-[10.5px] text-[#77738D]">
                          {new Date(m.created_at).toLocaleString()}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => openThreadFromFeed(m.conversation_id)}
                        className="px-2.5 py-1 rounded-full bg-[#F4F0FF] border border-[#EAE1FF] text-[10.5px] font-bold text-[#7952F5] hover:bg-[#EAE1FF]"
                      >
                        View Full Thread →
                      </button>
                      {!m.is_deleted && (
                        <button
                          type="button"
                          disabled={deletingId === m.id}
                          onClick={() => handleDeleteMessage(m.id)}
                          className="p-1.5 rounded-full hover:bg-rose-100 text-[#77738D] hover:text-rose-600"
                          title="Remove message for moderation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-[#171526] leading-relaxed whitespace-pre-wrap">
                    {m.content}
                  </p>
                </GlassCard>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
