"use client";

import React, { useEffect, useState } from "react";
import {
  Landmark,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { paymentsApi } from "@/lib/api";

interface BankItem {
  name: string;
  code: string;
}

interface CreativePayoutCardProps {
  onNotify?: (notice: {
    type: "success" | "warning" | "info";
    text: string;
  }) => void;
}

export function CreativePayoutCard({ onNotify }: CreativePayoutCardProps) {
  const [banks, setBanks] = useState<BankItem[]>([]);
  const [bankCode, setBankCode] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [hasRecipientCode, setHasRecipientCode] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [paystackConfigured, setPaystackConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [banksRes, acctRes] = await Promise.allSettled([
          paymentsApi.listBanks(),
          paymentsApi.getPayoutAccount(),
        ]);
        if (cancelled) return;
        if (banksRes.status === "fulfilled" && Array.isArray(banksRes.value.data)) {
          setBanks(banksRes.value.data);
        }
        if (acctRes.status === "fulfilled" && acctRes.value.data) {
          const d = acctRes.value.data;
          setPaystackConfigured(Boolean(d.paystack_configured));
          setBankCode(d.bank_code || "");
          setBankName(d.bank_name || "");
          setAccountNumber(d.account_number || "");
          setAccountName(d.account_name || "");
          setHasRecipientCode(Boolean(d.has_recipient_code));
          setIsComplete(Boolean(d.is_complete));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleBankChange = (code: string) => {
    setBankCode(code);
    const matched = banks.find((b) => b.code === code);
    setBankName(matched?.name || "");
    setErrorMsg(null);
  };

  const handleVerifyAccount = async () => {
    setErrorMsg(null);
    const cleanNum = accountNumber.replace(/\D/g, "").slice(0, 10);
    if (cleanNum.length !== 10 || !bankCode) {
      setErrorMsg("Select your bank and enter a valid 10-digit NUBAN account number.");
      return;
    }
    setResolving(true);
    try {
      const res = await paymentsApi.resolveAccount(cleanNum, bankCode);
      const resolvedName = res.data?.account_name || "";
      if (resolvedName) {
        setAccountName(resolvedName);
        onNotify?.({
          type: "success",
          text: `Bank account verified: ${resolvedName}`,
        });
      }
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail || "Could not verify account with Paystack.";
      setErrorMsg(typeof detail === "string" ? detail : "Could not verify account.");
    } finally {
      setResolving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanNum = accountNumber.replace(/\D/g, "");
    if (!bankCode || !bankName) {
      setErrorMsg("Please select your Nigerian bank.");
      return;
    }
    if (cleanNum.length !== 10) {
      setErrorMsg("Account number must be exactly 10 digits.");
      return;
    }
    if (!accountName.trim()) {
      setErrorMsg("Enter or verify your account name.");
      return;
    }

    setSaving(true);
    try {
      const res = await paymentsApi.savePayoutAccount({
        bank_name: bankName,
        bank_code: bankCode,
        account_number: cleanNum,
        account_name: accountName.trim(),
      });
      setAccountName(res.data?.account_name || accountName.trim());
      setHasRecipientCode(Boolean(res.data?.has_recipient_code));
      setIsComplete(true);
      onNotify?.({
        type: "success",
        text: res.data?.message || "Payout bank account saved.",
      });
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail || "Could not save payout bank account.";
      setErrorMsg(typeof detail === "string" ? detail : "Could not save payout bank account.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-3xl glass-panel p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Landmark className="w-4 h-4 text-[#7952F5]" />
          <h3 className="text-sm font-extrabold text-[#171526]">
            Payout Bank Account (Paystack)
          </h3>
        </div>
        {hasRecipientCode ? (
          <Badge variant="success" size="sm">
            <ShieldCheck className="w-3 h-3 mr-1" /> Paystack Verified
          </Badge>
        ) : isComplete ? (
          <Badge variant="secondary" size="sm">
            <CheckCircle2 className="w-3 h-3 mr-1" /> Saved
          </Badge>
        ) : (
          <Badge variant="warning" size="sm">
            Not Set
          </Badge>
        )}
      </div>

      <p className="text-xs text-[#77738D]">
        Your Work Funds (project funding) and Main Pay (service fee) will be disbursed to this Nigerian bank account via Paystack.
      </p>

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="py-6 text-center text-xs text-[#77738D]">
          Loading bank details...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#77738D] mb-1.5">
              Bank Name
            </label>
            <select
              value={bankCode}
              onChange={(e) => handleBankChange(e.target.value)}
              className="w-full rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF] px-3.5 py-2.5 text-xs font-semibold text-[#171526] outline-none focus:border-[#7952F5]"
            >
              <option value="">Select your bank...</option>
              {banks.map((b) => (
                <option key={`${b.code}-${b.name}`} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="Account Number (10 Digits)"
                value={accountNumber}
                onChange={(e) =>
                  setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="0123456789"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={resolving || accountNumber.length !== 10 || !bankCode}
              onClick={handleVerifyAccount}
              className="rounded-full mb-0.5 shrink-0"
              title={
                paystackConfigured
                  ? "Verify account name with Paystack"
                  : "Requires PAYSTACK_SECRET_KEY on server"
              }
            >
              {resolving ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5 mr-1" />
              )}
              {resolving ? "" : "Verify"}
            </Button>
          </div>

          <Input
            label="Account Name"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="Full name on bank account"
          />

          <Button
            type="submit"
            size="sm"
            disabled={saving}
            className="w-full rounded-full bg-[#7952F5] hover:bg-[#5F3BD9]"
          >
            {saving ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Saving...
              </>
            ) : (
              "Save Payout Bank Account"
            )}
          </Button>
        </form>
      )}
    </div>
  );
}
