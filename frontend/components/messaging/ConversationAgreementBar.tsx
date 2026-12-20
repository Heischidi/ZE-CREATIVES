"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Handshake,
  CheckCircle2,
  Banknote,
  Wallet,
  CreditCard,
  AlertCircle,
  RefreshCw,
  Edit,
  X,
  ShieldCheck,
  Clock,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { paymentsApi } from "@/lib/api";
import { detectContactInfoViolation } from "@/lib/contactFilter";

export interface ProjectAgreementData {
  id: string;
  conversation_id: string;
  client_user_id: string;
  creative_user_id: string;
  proposed_by_user_id: string;
  title: string;
  deliverables?: string | null;
  currency: string;
  work_funds_amount: number;
  main_pay_amount: number;
  total_amount: number;
  client_agreed: boolean;
  client_agreed_at?: string | null;
  creative_agreed: boolean;
  creative_agreed_at?: string | null;
  status: string;
  super_admin_notified_at?: string | null;
  work_funds_status: string;
  work_funds_paystack_ref?: string | null;
  work_funds_paid_at?: string | null;
  work_funds_transfer_code?: string | null;
  work_funds_disbursed_at?: string | null;
  main_pay_status: string;
  main_pay_paystack_ref?: string | null;
  main_pay_paid_at?: string | null;
  main_pay_transfer_code?: string | null;
  main_pay_disbursed_at?: string | null;
  admin_notes?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  client?: {
    user_id: string;
    name: string;
    email: string;
    organisation_name?: string | null;
  } | null;
  creative?: {
    user_id: string;
    name: string;
    email: string;
    username?: string | null;
    member_id?: string | null;
    has_payout_account?: boolean;
    payout_bank_name?: string | null;
    payout_bank_code?: string | null;
    payout_account_number?: string | null;
    payout_account_name?: string | null;
    has_recipient_code?: boolean;
  } | null;
}

interface ConversationAgreementBarProps {
  conversationId: string;
  conversationSubject?: string | null;
  counterpartyName?: string | null;
  userRole: "client" | "creative";
  onAgreementUpdated?: () => void;
  onSetupPayoutAccount?: () => void;
  onNotify?: (notice: {
    type: "success" | "warning" | "info";
    text: string;
  }) => void;
}

const formatNgn = (amount?: number | null) =>
  `₦${Number(amount || 0).toLocaleString()}`;

const streamBadge = (status: string) => {
  switch (status) {
    case "disbursed":
      return { label: "✓ Disbursed to Creative", variant: "success" as const };
    case "paid":
      return { label: "Paid • Pending Disbursement", variant: "secondary" as const };
    case "not_required":
      return { label: "Not Required", variant: "neutral" as const };
    default:
      return { label: "Awaiting Payment", variant: "warning" as const };
  }
};

export function ConversationAgreementBar({
  conversationId,
  conversationSubject,
  counterpartyName,
  userRole,
  onAgreementUpdated,
  onSetupPayoutAccount,
  onNotify,
}: ConversationAgreementBarProps) {
  const [agreement, setAgreement] = useState<ProjectAgreementData | null>(null);
  const [paystackConfigured, setPaystackConfigured] = useState(false);
  const [creativeHasPayout, setCreativeHasPayout] = useState(false);
  const [payoutSummary, setPayoutSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [titleInput, setTitleInput] = useState("");
  const [deliverablesInput, setDeliverablesInput] = useState("");
  const [workFundsInput, setWorkFundsInput] = useState("0");
  const [mainPayInput, setMainPayInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [payingStream, setPayingStream] = useState<
    "work_funds" | "main_pay" | "both" | null
  >(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const onNotifyRef = useRef(onNotify);

  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  const loadAgreement = useCallback(
    async (silent = false) => {
      if (!conversationId) return;
      try {
        const res = await paymentsApi.getConversationAgreement(conversationId);
        const nextAgreement: ProjectAgreementData | null =
          res.data?.agreement || null;
        const nextStatus = nextAgreement?.status || null;

        // Auto-prompt client into Paystack checkout the moment agreement transitions to mutually_agreed
        if (
          userRole === "client" &&
          prevStatusRef.current === "awaiting_counterparty" &&
          nextStatus === "mutually_agreed" &&
          nextAgreement &&
          (nextAgreement.work_funds_status === "unpaid" ||
            nextAgreement.main_pay_status === "unpaid")
        ) {
          setCheckoutError(null);
          setIsCheckoutModalOpen(true);
          onNotifyRef.current?.({
            type: "success",
            text: "Both parties agreed! Proceed to Paystack payment below.",
          });
        }
        prevStatusRef.current = nextStatus;

        setAgreement(nextAgreement);
        setPaystackConfigured(Boolean(res.data?.paystack_configured));
        setCreativeHasPayout(Boolean(res.data?.creative_has_payout_account));
        setPayoutSummary(res.data?.creative_payout_summary || null);
      } catch {
        if (!silent) setAgreement(null);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [conversationId, userRole]
  );

  // Reset transition tracker and clear stale data only when switching conversations
  useEffect(() => {
    prevStatusRef.current = null;
    setAgreement(null);
    setIsCheckoutModalOpen(false);
    setShowDetails(false);
    setCheckoutError(null);
    setLoading(true);
    loadAgreement(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // Live 5s polling while awaiting counterparty confirmation or payment
  useEffect(() => {
    if (!conversationId) return;
    if (agreement?.status === "completed") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadAgreement(true);
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [conversationId, agreement?.status, loadAgreement]);

  const myAgreed = agreement
    ? userRole === "client"
      ? agreement.client_agreed
      : agreement.creative_agreed
    : false;
  const isMutual =
    agreement &&
    ["mutually_agreed", "in_progress", "completed"].includes(agreement.status);
  const awaitingMyConfirmation =
    agreement?.status === "awaiting_counterparty" && !myAgreed;
  const workFundsUnpaid = Boolean(
    agreement &&
      agreement.work_funds_amount > 0 &&
      agreement.work_funds_status === "unpaid"
  );
  const mainPayUnpaid = Boolean(
    agreement &&
      agreement.main_pay_amount > 0 &&
      agreement.main_pay_status === "unpaid"
  );
  const hasUnpaidStream = workFundsUnpaid || mainPayUnpaid;
  const canPayBoth = workFundsUnpaid && mainPayUnpaid;

  const openModal = () => {
    setLocalError(null);
    setTitleInput(agreement?.title || conversationSubject || "Creative Project");
    setDeliverablesInput(agreement?.deliverables || "");
    setWorkFundsInput(
      agreement ? String(agreement.work_funds_amount || 0) : "0"
    );
    setMainPayInput(
      agreement && agreement.main_pay_amount > 0
        ? String(agreement.main_pay_amount)
        : ""
    );
    setIsModalOpen(true);
  };

  const titleViolation = detectContactInfoViolation(titleInput);
  const deliverablesViolation = detectContactInfoViolation(deliverablesInput);

  const handleSubmitTerms = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (titleViolation) {
      setLocalError(titleViolation);
      return;
    }
    if (deliverablesViolation) {
      setLocalError(deliverablesViolation);
      return;
    }

    const workFunds = Math.max(0, Number(workFundsInput || 0) || 0);
    const mainPay = Math.max(0, Number(mainPayInput || 0) || 0);
    if (workFunds + mainPay <= 0) {
      setLocalError("Please enter an amount greater than ₦0 for Work Funds or Main Pay.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await paymentsApi.agreeOnConversation(conversationId, {
        title: titleInput.trim() || "Creative Project",
        deliverables: deliverablesInput.trim() || undefined,
        work_funds_amount: workFunds,
        main_pay_amount: mainPay,
        confirm_existing: false,
      });
      setAgreement(res.data?.agreement || null);
      setIsModalOpen(false);
      onNotify?.({
        type: "success",
        text: res.data?.message || "Agreement updated.",
      });
      onAgreementUpdated?.();
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail || "Could not submit agreement terms.";
      setLocalError(typeof detail === "string" ? detail : "Could not submit agreement terms.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmExisting = async () => {
    setSubmitting(true);
    try {
      const res = await paymentsApi.agreeOnConversation(conversationId, {
        confirm_existing: true,
      });
      const updatedAgreement: ProjectAgreementData | null =
        res.data?.agreement || null;
      if (updatedAgreement) {
        prevStatusRef.current = updatedAgreement.status;
      }
      setAgreement(updatedAgreement);
      onNotify?.({
        type: "success",
        text:
          res.data?.message ||
          "Agreement confirmed! Super Admin has been notified.",
      });
      // Immediately prompt the client into Paystack checkout once both parties agree
      if (
        userRole === "client" &&
        res.data?.just_mutually_agreed &&
        updatedAgreement &&
        (updatedAgreement.work_funds_status === "unpaid" ||
          updatedAgreement.main_pay_status === "unpaid")
      ) {
        setCheckoutError(null);
        setIsCheckoutModalOpen(true);
      }
      onAgreementUpdated?.();
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail || "Could not confirm agreement.";
      onNotify?.({
        type: "warning",
        text: typeof detail === "string" ? detail : "Could not confirm agreement.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayWithPaystack = async (
    stream: "work_funds" | "main_pay" | "both"
  ) => {
    if (!agreement) return;
    setCheckoutError(null);
    setPayingStream(stream);
    try {
      const res = await paymentsApi.initializePayment(agreement.id, stream);
      const authUrl = res.data?.authorization_url;
      if (authUrl) {
        window.location.href = authUrl;
      } else {
        const msg =
          "Paystack did not return a checkout link. Please try again.";
        setCheckoutError(msg);
        onNotify?.({ type: "warning", text: msg });
      }
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail ||
        "Could not start Paystack checkout. Please try again.";
      const msg =
        typeof detail === "string"
          ? detail
          : "Could not start Paystack checkout.";
      setCheckoutError(msg);
      onNotify?.({ type: "warning", text: msg });
    } finally {
      setPayingStream(null);
    }
  };

  const parsedWf = Math.max(0, Number(workFundsInput || 0) || 0);
  const parsedMp = Math.max(0, Number(mainPayInput || 0) || 0);

  return (
    <div className="space-y-3">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0 w-full sm:w-auto">
          {!loading && isMutual ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-extrabold shadow-sm">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Agreed
              </span>
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className="sm:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 text-[11px] font-bold text-emerald-800"
              >
                {showDetails ? "Hide Details" : "Pay Details"}
                {showDetails ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
              {userRole === "client" && hasUnpaidStream && (
                <Button
                  size="sm"
                  onClick={() => {
                    setCheckoutError(null);
                    setIsCheckoutModalOpen(true);
                  }}
                  className="rounded-full bg-[#7952F5] hover:bg-[#5F3BD9] text-white shadow-sm w-full sm:w-auto justify-center"
                >
                  <CreditCard className="w-3.5 h-3.5 mr-1.5" />
                  <span className="sm:hidden">Pay via Paystack</span>
                  <span className="hidden sm:inline">Proceed to Paystack Payment</span>
                  <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              )}
            </>
          ) : !loading && awaitingMyConfirmation ? (
            <Button
              size="sm"
              disabled={submitting}
              onClick={handleConfirmExisting}
              className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
            >
              {submitting ? (
                <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              ) : (
                <Handshake className="w-3.5 h-3.5 mr-1.5" />
              )}
              Confirm Agreed
            </Button>
          ) : !loading && agreement?.status === "awaiting_counterparty" ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
              <Clock className="w-3.5 h-3.5" />
              Awaiting {counterpartyName?.split(" ")[0] || "Partner"}
            </span>
          ) : (
            <Button
              size="sm"
              disabled={loading}
              onClick={openModal}
              className="rounded-full bg-[#171526] hover:bg-[#7952F5] text-white shadow-sm"
            >
              <Handshake className="w-3.5 h-3.5 mr-1.5" />
              Agreed
            </Button>
          )}

          {!loading && agreement?.status === "awaiting_counterparty" && (
            <button
              type="button"
              onClick={openModal}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#EAE1FF] bg-white text-[11px] font-bold text-[#77738D] hover:text-[#7952F5] hover:border-[#7952F5]"
            >
              <Edit className="w-3 h-3" /> Edit Terms
            </button>
          )}
        </div>

        {!loading && agreement && (
          <span className="text-[11px] font-bold text-[#77738D]">
            Work Funds: <strong className="text-[#7952F5]">{formatNgn(agreement.work_funds_amount)}</strong>
            {" • "}
            Main Pay: <strong className="text-emerald-700">{formatNgn(agreement.main_pay_amount)}</strong>
          </span>
        )}
      </div>

      {/* Proposal Banner (awaiting confirmation) */}
      {agreement?.status === "awaiting_counterparty" && (
        <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-amber-900">
              Proposed Terms: {agreement.title}
            </span>
            <Badge variant="warning" size="sm">
              1 of 2 Agreed
            </Badge>
          </div>
          {agreement.deliverables && (
            <p className="text-amber-900/80 line-clamp-2">{agreement.deliverables}</p>
          )}
          <p className="text-[11px] text-amber-800">
            {awaitingMyConfirmation
              ? "Press 'Confirm Agreed' above to lock these terms and notify the Super Admin."
              : `You agreed. Waiting for ${counterpartyName || "the other party"} to press Agreed so Super Admin is notified.`}
          </p>
        </div>
      )}

      {/* Mutually Agreed + Two-Stream Paystack Payment Panel */}
      {isMutual && agreement && (
        <div
          className={`p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 via-white to-[#F4F0FF]/80 border border-emerald-200 space-y-3 ${
            showDetails ? "block" : "hidden sm:block"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-emerald-900 truncate">
                  Mutually Agreed • Super Admin Notified
                </p>
                <p className="text-[11px] text-[#77738D] truncate">
                  {agreement.title}
                  {agreement.deliverables ? ` — ${agreement.deliverables}` : ""}
                </p>
              </div>
            </div>
            <Badge variant="success" size="sm">
              Total {formatNgn(agreement.total_amount)}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Stream 1: Work Funds */}
            {(() => {
              const b = streamBadge(agreement.work_funds_status);
              const canPay =
                userRole === "client" &&
                agreement.work_funds_amount > 0 &&
                agreement.work_funds_status === "unpaid";
              return (
                <div className="p-3 rounded-2xl bg-white border border-[#EAE1FF] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#7952F5]">
                      <Wallet className="w-3.5 h-3.5" /> Work Funds
                    </span>
                    <Badge variant={b.variant} size="sm">
                      {b.label}
                    </Badge>
                  </div>
                  <p className="text-base sm:text-lg font-extrabold text-[#171526]">
                    {formatNgn(agreement.work_funds_amount)}
                  </p>
                  <p className="text-[10.5px] text-[#77738D]">
                    Project execution funding sent directly to the creative&apos;s bank account.
                  </p>
                  {canPay && (
                    <Button
                      size="sm"
                      disabled={payingStream !== null}
                      onClick={() => handlePayWithPaystack("work_funds")}
                      className="w-full rounded-full bg-[#7952F5] hover:bg-[#5F3BD9] text-white text-xs"
                    >
                      {payingStream === "work_funds" ? (
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <CreditCard className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      {payingStream === "work_funds"
                        ? "Redirecting..."
                        : "Pay Work Funds (Paystack)"}
                    </Button>
                  )}
                </div>
              );
            })()}

            {/* Stream 2: Main Pay */}
            {(() => {
              const b = streamBadge(agreement.main_pay_status);
              const canPay =
                userRole === "client" &&
                agreement.main_pay_amount > 0 &&
                agreement.main_pay_status === "unpaid";
              return (
                <div className="p-3 rounded-2xl bg-white border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                      <Banknote className="w-3.5 h-3.5" /> Main Pay
                    </span>
                    <Badge variant={b.variant} size="sm">
                      {b.label}
                    </Badge>
                  </div>
                  <p className="text-base sm:text-lg font-extrabold text-[#171526]">
                    {formatNgn(agreement.main_pay_amount)}
                  </p>
                  <p className="text-[10.5px] text-[#77738D]">
                    Creative&apos;s service fee / compensation (separate from Work Funds).
                  </p>
                  {canPay && (
                    <Button
                      size="sm"
                      disabled={payingStream !== null}
                      onClick={() => handlePayWithPaystack("main_pay")}
                      className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                    >
                      {payingStream === "main_pay" ? (
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <CreditCard className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      {payingStream === "main_pay"
                        ? "Redirecting..."
                        : "Pay Main Pay (Paystack)"}
                    </Button>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Payout account prompt for creatives */}
          {userRole === "creative" && !creativeHasPayout && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                Add your Nigerian bank account so Work Funds &amp; Main Pay can be disbursed to you via Paystack.
              </span>
              {onSetupPayoutAccount && (
                <Button
                  size="sm"
                  onClick={onSetupPayoutAccount}
                  className="rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[11px]"
                >
                  Add Bank Account
                </Button>
              )}
            </div>
          )}

          {userRole === "creative" && creativeHasPayout && payoutSummary && (
            <p className="text-[11px] font-semibold text-emerald-800">
              Payout destination on file: <strong>{payoutSummary}</strong>
            </p>
          )}

          {!paystackConfigured && userRole === "client" && (
            <p className="text-[11px] font-semibold text-amber-800">
              Note: Paystack checkout activates once the Super Admin adds live/test Paystack keys in Render.
            </p>
          )}
        </div>
      )}

      {/* Proceed to Paystack Payment Modal (auto-opens once both parties agree) */}
      {isCheckoutModalOpen && agreement && isMutual && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="glass-panel-strong rounded-3xl max-w-lg w-full p-5 sm:p-8 shadow-2xl border border-[#EAE1FF] my-auto space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[#EAE1FF] pb-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold uppercase tracking-wider">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Both Parties Agreed • Super Admin Notified
                </span>
                <h3 className="text-xl font-extrabold text-[#171526] mt-2">
                  Proceed to Paystack Payment
                </h3>
                <p className="text-xs text-[#77738D] mt-0.5">
                  {agreement.title}
                  {agreement.deliverables ? ` — ${agreement.deliverables}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCheckoutModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#F4F0FF] text-[#77738D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checkoutError && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {checkoutError}
              </div>
            )}

            <div className="space-y-3">
              {/* Stream 1: Work Funds */}
              {agreement.work_funds_amount > 0 && (
                <div className="p-4 rounded-2xl bg-[#F4F0FF]/70 border border-[#EAE1FF] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#7952F5]">
                      <Wallet className="w-4 h-4" /> Work Funds (Direct Funding)
                    </span>
                    <Badge variant={streamBadge(agreement.work_funds_status).variant} size="sm">
                      {streamBadge(agreement.work_funds_status).label}
                    </Badge>
                  </div>
                  <p className="text-xl font-extrabold text-[#171526]">
                    {formatNgn(agreement.work_funds_amount)}
                  </p>
                  <p className="text-[11px] text-[#77738D]">
                    Sent directly to the creative&apos;s bank account so they can fund and execute the project.
                  </p>
                  {workFundsUnpaid && (
                    <Button
                      size="sm"
                      disabled={payingStream !== null}
                      onClick={() => handlePayWithPaystack("work_funds")}
                      className="w-full rounded-full bg-[#7952F5] hover:bg-[#5F3BD9] text-white"
                    >
                      {payingStream === "work_funds" ? (
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <CreditCard className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      {payingStream === "work_funds"
                        ? "Redirecting to Paystack..."
                        : `Pay Work Funds (${formatNgn(agreement.work_funds_amount)})`}
                    </Button>
                  )}
                </div>
              )}

              {/* Stream 2: Main Pay */}
              {agreement.main_pay_amount > 0 && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                      <Banknote className="w-4 h-4" /> Main Pay (Creative Fee)
                    </span>
                    <Badge variant={streamBadge(agreement.main_pay_status).variant} size="sm">
                      {streamBadge(agreement.main_pay_status).label}
                    </Badge>
                  </div>
                  <p className="text-xl font-extrabold text-[#171526]">
                    {formatNgn(agreement.main_pay_amount)}
                  </p>
                  <p className="text-[11px] text-[#77738D]">
                    The creative&apos;s service compensation, tracked separately from Work Funds.
                  </p>
                  {mainPayUnpaid && (
                    <Button
                      size="sm"
                      disabled={payingStream !== null}
                      onClick={() => handlePayWithPaystack("main_pay")}
                      className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      {payingStream === "main_pay" ? (
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <CreditCard className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      {payingStream === "main_pay"
                        ? "Redirecting to Paystack..."
                        : `Pay Main Pay (${formatNgn(agreement.main_pay_amount)})`}
                    </Button>
                  )}
                </div>
              )}

              {/* Pay Both Together CTA */}
              {canPayBoth && (
                <div className="pt-2 border-t border-[#EAE1FF] space-y-2">
                  <Button
                    size="md"
                    disabled={payingStream !== null}
                    onClick={() => handlePayWithPaystack("both")}
                    className="w-full rounded-full bg-[#171526] hover:bg-[#7952F5] text-white"
                  >
                    {payingStream === "both" ? (
                      <RefreshCw className="w-4 h-4 mr-1.5 animate-spin" />
                    ) : (
                      <CreditCard className="w-4 h-4 mr-1.5" />
                    )}
                    {payingStream === "both"
                      ? "Redirecting to Paystack..."
                      : `Pay Both Together via Paystack (${formatNgn(agreement.total_amount)})`}
                  </Button>
                  <p className="text-[10.5px] text-center text-[#77738D]">
                    Work Funds and Main Pay stay tracked and disbursed as two separate streams.
                  </p>
                </div>
              )}
            </div>

            {!paystackConfigured && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                Paystack keys are not configured on the server yet. Once added in Render, clicking any button above redirects straight to secure Paystack checkout.
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-[#EAE1FF]">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsCheckoutModalOpen(false)}
              >
                Pay Later
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Terms Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="glass-panel-strong rounded-3xl max-w-lg w-full p-5 sm:p-8 shadow-2xl border border-[#EAE1FF] my-auto space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[#EAE1FF] pb-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7952F5]">
                  Zë Agreement &amp; Two-Stream Paystack Setup
                </p>
                <h3 className="text-xl font-extrabold text-[#171526] mt-0.5">
                  Confirm Project Terms
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#F4F0FF] text-[#77738D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {localError && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                {localError}
              </div>
            )}

            <form onSubmit={handleSubmitTerms} className="space-y-4">
              <Input
                label="Project / Role Title"
                required
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="e.g. Brand Identity & Launch Campaign"
              />

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171526] mb-1.5">
                  Agreed Deliverables &amp; Timeline
                </label>
                <textarea
                  rows={3}
                  value={deliverablesInput}
                  onChange={(e) => setDeliverablesInput(e.target.value)}
                  placeholder="Summarize what was agreed in chat (milestones, revisions, delivery date)..."
                  className="w-full rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF] p-3 text-xs text-[#171526] outline-none focus:border-[#7952F5]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-[#F4F0FF]/70 border border-[#EAE1FF] space-y-1.5">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#7952F5]">
                    Work Funds (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={workFundsInput}
                    onChange={(e) => setWorkFundsInput(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-xl bg-white border border-[#EAE1FF] px-3 py-2 text-sm font-bold text-[#171526] outline-none focus:border-[#7952F5]"
                  />
                  <p className="text-[10.5px] text-[#77738D]">
                    Direct project funds sent to the creative&apos;s account to build/execute the work. Enter 0 if not needed.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                    Main Pay (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={mainPayInput}
                    onChange={(e) => setMainPayInput(e.target.value)}
                    placeholder="e.g. 250000"
                    className="w-full rounded-xl bg-white border border-emerald-200 px-3 py-2 text-sm font-bold text-[#171526] outline-none focus:border-emerald-500"
                  />
                  <p className="text-[10.5px] text-[#77738D]">
                    Creative&apos;s separate service fee / compensation for the project.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF] flex items-center justify-between text-xs">
                <span className="font-semibold text-[#77738D]">
                  Combined Agreement Total
                </span>
                <span className="text-base font-extrabold text-[#171526]">
                  {formatNgn(parsedWf + parsedMp)}
                </span>
              </div>

              <p className="text-[11px] text-[#77738D]">
                Once both you and {counterpartyName || "the other party"} press <strong>Agreed</strong>, the Super Admin receives an instant alert &amp; email with both profiles and the separate Work Funds &amp; Main Pay amounts.
              </p>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#EAE1FF]">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="rounded-full bg-[#7952F5] hover:bg-[#5F3BD9] px-6"
                >
                  {submitting ? (
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Handshake className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  {submitting ? "Saving..." : "Confirm & Press Agreed"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
