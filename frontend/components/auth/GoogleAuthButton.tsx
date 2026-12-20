"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Briefcase, Building2, X, Clock, ArrowRight } from "lucide-react";
import { useAuthStore, getDashboardRoute } from "@/store/auth";
import { useOnboardingStore } from "@/store/onboarding";
import { authApi } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

declare global {
  interface Window {
    google?: any;
  }
}

export interface GoogleProfileInfo {
  email: string;
  first_name: string;
  last_name: string;
  avatar_url?: string | null;
}

interface GoogleAuthButtonProps {
  defaultRole?: "creative" | "client";
  label?: string;
  onError?: (msg: string) => void;
  onGoogleVerified?: (info: GoogleProfileInfo) => void;
}

export function GoogleAuthButton({
  defaultRole,
  label = "Continue with Google",
  onError,
  onGoogleVerified,
}: GoogleAuthButtonProps) {
  const router = useRouter();
  const { loginWithGoogle } = useAuthStore();
  const { openWizard } = useOnboardingStore();

  const [clientId, setClientId] = useState<string>(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ""
  );
  const [isLoading, setIsLoading] = useState(false);

  // Onboarding role-picker modal (ONLY redirects to vetting form, never creates an account)
  const [pendingUserInfo, setPendingUserInfo] = useState<GoogleProfileInfo | null>(null);
  const [selectedRole, setSelectedRole] = useState<"creative" | "client">(
    defaultRole || "creative"
  );

  // Pending vetting modal if user has already submitted an application awaiting Super Admin approval
  const [vettingNotice, setVettingNotice] = useState<{
    email: string;
    first_name: string;
    status: string;
    message: string;
  } | null>(null);

  // Client ID helper modal if GOOGLE_CLIENT_ID is not yet set
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [tempClientIdInput, setTempClientIdInput] = useState("");

  useEffect(() => {
    const storedId =
      typeof window !== "undefined" ? localStorage.getItem("ze_google_client_id") || "" : "";
    if (!clientId && storedId) {
      setClientId(storedId);
    }

    authApi
      .getGoogleConfig()
      .then((res) => {
        if (res.data?.client_id) {
          setClientId(res.data.client_id);
        }
      })
      .catch(() => {
        // Ignore if offline
      });

    if (typeof window !== "undefined") {
      if (window.google?.accounts?.oauth2) {
        return;
      }
      const existingScript = document.getElementById("google-gsi-script");
      if (existingScript) {
        return;
      }
      const script = document.createElement("script");
      script.id = "google-gsi-script";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }, []);

  const handleGoogleTokenResponse = async (accessToken: string) => {
    setIsLoading(true);
    if (onError) onError("");

    try {
      const result = await loginWithGoogle({
        access_token: accessToken,
      });

      if (result.pending_vetting) {
        setVettingNotice({
          email: result.email,
          first_name: result.first_name,
          status: result.application_status || "pending",
          message:
            result.message ||
            "Your application is currently being vetted by our Super Admin team. You will receive an email once your vetting results are ready.",
        });
        setIsLoading(false);
        return;
      }

      if (result.needs_onboarding) {
        const googleInfo: GoogleProfileInfo = {
          email: result.email,
          first_name: result.first_name,
          last_name: result.last_name,
          avatar_url: result.avatar_url,
        };
        if (typeof window !== "undefined") {
          sessionStorage.setItem("ze_google_onboarding", JSON.stringify(googleInfo));
        }

        if (onGoogleVerified) {
          onGoogleVerified(googleInfo);
          setIsLoading(false);
          return;
        }

        if (defaultRole) {
          router.push(defaultRole === "creative" ? "/apply/creative?google=1" : "/apply/client?google=1");
          setIsLoading(false);
          return;
        }

        // Open the guided onboarding flowchart modal pre-filled with Google info
        openWizard({ googlePrefill: googleInfo });
        setIsLoading(false);
        return;
      }

      // Approved user logged in!
      const user = useAuthStore.getState().user;
      if (user) {
        router.push(getDashboardRoute(user.role));
      } else {
        router.push("/");
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        "Google authentication failed. Please try again.";
      if (onError) onError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const launchGooglePopup = (activeClientId: string) => {
    if (!window.google?.accounts?.oauth2) {
      if (onError) {
        onError("Google Identity Services is still loading. Please try again in a moment.");
      }
      return;
    }

    setIsLoading(true);
    try {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: activeClientId.trim(),
        scope: "openid email profile",
        callback: (tokenResponse: any) => {
          if (tokenResponse?.error) {
            setIsLoading(false);
            if (onError) onError(`Google Sign-In error: ${tokenResponse.error}`);
            return;
          }
          if (tokenResponse?.access_token) {
            handleGoogleTokenResponse(tokenResponse.access_token);
          } else {
            setIsLoading(false);
          }
        },
        error_callback: () => {
          setIsLoading(false);
        },
      });
      tokenClient.requestAccessToken({ prompt: "select_account" });
    } catch {
      setIsLoading(false);
      if (onError) {
        onError("Could not initialize Google Sign-In. Verify your Google OAuth Client ID.");
      }
    }
  };

  const handleClick = () => {
    const activeClientId =
      clientId ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      (typeof window !== "undefined" ? localStorage.getItem("ze_google_client_id") || "" : "");

    if (!activeClientId) {
      setShowConfigModal(true);
      return;
    }

    launchGooglePopup(activeClientId);
  };

  const handleSaveTempClientId = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tempClientIdInput.trim();
    if (!cleaned) return;
    if (typeof window !== "undefined") {
      localStorage.setItem("ze_google_client_id", cleaned);
    }
    setClientId(cleaned);
    setShowConfigModal(false);
    launchGooglePopup(cleaned);
  };

  const handleProceedToVettingForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUserInfo) return;
    if (typeof window !== "undefined") {
      sessionStorage.setItem("ze_google_onboarding", JSON.stringify(pendingUserInfo));
    }
    setPendingUserInfo(null);
    router.push(selectedRole === "creative" ? "/apply/creative?google=1" : "/apply/client?google=1");
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={isLoading}
        className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-full bg-white border border-[#EEEAF5] hover:border-[#7957F5] hover:bg-[#FCFAFF] text-sm font-bold text-[#171526] shadow-sm transition-all disabled:opacity-60"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        <span>{isLoading ? "Connecting to Google..." : label}</span>
      </button>

      {/* Role Picker Modal for New Google Sign-Ups -> Redirects to Full KYC & Portfolio Vetting Form */}
      {pendingUserInfo && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-8 shadow-2xl border border-[#EEEAF5] my-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                {pendingUserInfo.avatar_url ? (
                  <img
                    src={pendingUserInfo.avatar_url}
                    alt={pendingUserInfo.first_name}
                    className="w-11 h-11 rounded-full object-cover border border-[#EEEAF5]"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-[#E9DFFF] text-[#7957F5] flex items-center justify-center font-bold">
                    {pendingUserInfo.first_name[0] || "G"}
                  </div>
                )}
                <div>
                  <h3 className="text-base font-extrabold text-[#171526]">
                    Welcome, {pendingUserInfo.first_name}!
                  </h3>
                  <p className="text-xs text-[#777386]">{pendingUserInfo.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingUserInfo(null)}
                className="text-[#777386] hover:text-[#171526]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#777386] leading-relaxed mb-5">
              Every member on <strong className="text-[#171526]">ZE: Creatives</strong> is
              manually vetted by our Super Admin before a workspace is created. Choose your role to
              complete your verification details, former projects, and ID upload:
            </p>

            <form onSubmit={handleProceedToVettingForm} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedRole("creative")}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    selectedRole === "creative"
                      ? "bg-[#E9DFFF]/50 border-[#7957F5] ring-2 ring-[#7957F5]/20"
                      : "bg-[#FCFAFF] border-[#EEEAF5] hover:border-[#7957F5]"
                  }`}
                >
                  <Briefcase className="w-5 h-5 text-[#7957F5] mb-2" />
                  <p className="text-xs font-extrabold text-[#171526]">Creative Talent</p>
                  <p className="text-[11px] text-[#777386] mt-0.5">
                    Submit portfolio, past projects & ID for vetting
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedRole("client")}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    selectedRole === "client"
                      ? "bg-[#E9DFFF]/50 border-[#7957F5] ring-2 ring-[#7957F5]/20"
                      : "bg-[#FCFAFF] border-[#EEEAF5] hover:border-[#7957F5]"
                  }`}
                >
                  <Building2 className="w-5 h-5 text-[#7957F5] mb-2" />
                  <p className="text-xs font-extrabold text-[#171526]">Client / Employer</p>
                  <p className="text-[11px] text-[#777386] mt-0.5">
                    Submit company brief, projects & ID for vetting
                  </p>
                </button>
              </div>

              <Button type="submit" size="lg" className="w-full rounded-full shadow-md">
                Continue to Vetting Application <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* Pending Vetting Modal */}
      {vettingNotice && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-8 shadow-2xl border border-[#EEEAF5] my-auto text-center">
            <div className="w-14 h-14 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4">
              <Clock className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-extrabold text-[#171526] mb-2">
              Application Under Vetting Review
            </h3>
            <p className="text-xs text-[#777386] leading-relaxed mb-4">
              Hi <strong>{vettingNotice.first_name}</strong> ({vettingNotice.email}),{" "}
              {vettingNotice.message}
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 uppercase mb-6">
              Current Status: {vettingNotice.status.replace("_", " ")}
            </div>
            <Button
              type="button"
              size="lg"
              onClick={() => setVettingNotice(null)}
              className="w-full rounded-full"
            >
              Got It
            </Button>
          </div>
        </div>
      )}

      {/* Setup Helper Modal if GOOGLE_CLIENT_ID is not yet configured */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-8 shadow-2xl border border-[#EEEAF5] my-auto">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-extrabold text-[#171526] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#7957F5]" /> Connect Google OAuth
              </h3>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="text-[#777386] hover:text-[#171526]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#777386] leading-relaxed mb-4">
              To activate Google Sign-Up & Login, enter your Google Cloud OAuth 2.0 Web Client ID (
              <code className="text-[#7957F5] font-semibold">*.apps.googleusercontent.com</code>).
            </p>
            <form onSubmit={handleSaveTempClientId} className="space-y-4">
              <Input
                label="Google OAuth Client ID"
                value={tempClientIdInput}
                onChange={(e) => setTempClientIdInput(e.target.value)}
                placeholder="1234567890-abcdefg.apps.googleusercontent.com"
                required
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowConfigModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" className="rounded-full px-6">
                  Save & Continue with Google
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
