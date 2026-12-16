"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuthStore, getDashboardRoute } from "@/store/auth";
import { useOnboardingStore } from "@/store/onboarding";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { ZeLogo } from "@/components/ui/ZeLogo";

export default function SignInPage() {
  const router = useRouter();
  const { login } = useAuthStore();
  const { openWizard } = useOnboardingStore();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      await login(email, password);
      const user = useAuthStore.getState().user;
      if (user) {
        router.push(getDashboardRoute(user.role));
      } else {
        router.push("/jobs");
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.detail ||
        (err.request && !err.response
          ? "Cannot reach the API server. Check NEXT_PUBLIC_API_URL in Vercel and wait 30–60s if Render is waking up."
          : "Invalid credentials or account pending review.");
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center ambient-mesh-bg px-4 py-12">
      {/* Brand Logo */}
      <Link href="/" className="inline-flex items-center mb-8 group">
        <ZeLogo size="lg" />
      </Link>

      {/* Main Card */}
      <div className="w-full max-w-md p-8 sm:p-10 rounded-3xl glass-panel-strong">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-extrabold text-[#171526]">Welcome to Zë | Creatives Studio</h1>
          <p className="text-xs text-[#777386] mt-1.5">
            Approved members sign straight in — new Google accounts will be guided to our vetting application first.
          </p>
        </div>

        {error && (
          <div
            className={`p-3.5 mb-6 rounded-2xl border text-xs font-semibold space-y-2 ${
              error.toLowerCase().includes("pending") || error.toLowerCase().includes("vetting")
                ? "bg-[#F4F0FF] border-[#EAE1FF] text-[#171526]"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            <p>{error}</p>
            {(error.toLowerCase().includes("pending") || error.toLowerCase().includes("vetting")) && (
              <Link
                href="/jobs?pending=1"
                className="inline-block text-[#7952F5] font-bold hover:underline"
              >
                Explore Opportunities While You Wait →
              </Link>
            )}
          </div>
        )}

        {/* Google Sign-In / Sign-Up Button */}
        <div className="mb-6">
          <GoogleAuthButton
            label="Continue with Google"
            onError={(msg) => setError(msg)}
          />
        </div>

        {/* Divider */}
        <div className="relative flex items-center justify-center mb-6">
          <div className="w-full border-t border-[#EEEAF5]" />
          <span className="bg-white px-3 text-[10px] font-bold uppercase tracking-widest text-[#777386] whitespace-nowrap">
            Or continue with email
          </span>
          <div className="w-full border-t border-[#EEEAF5]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <Input
            label="Email Address"
            type="email"
            required
            leftIcon={<Mail className="w-4 h-4" />}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@domain.com"
          />

          <div>
            <Input
              label="Password"
              type={showPassword ? "text" : "password"}
              required
              leftIcon={<Lock className="w-4 h-4" />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="focus:outline-none"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
            />
            <div className="flex justify-end mt-1.5">
              <Link
                href="/forgot-password"
                className="text-[11px] font-medium text-[#7957F5] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          </div>

          <Button
            type="submit"
            size="lg"
            isLoading={isLoading}
            className="w-full rounded-full shadow-md"
          >
            Sign In to Platform
          </Button>
        </form>

        {/* Sign up / Apply links */}
        <div className="mt-8 pt-6 border-t border-[#EEEAF5] text-center space-y-3">
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => openWizard()}
            className="w-full rounded-full"
          >
            Sign Up / Register →
          </Button>
          <p className="text-xs text-[#777386]">
            New to Zë | Creatives Studio?{" "}
            <Link href="/apply/creative" className="font-semibold text-[#7957F5] hover:underline">
              Join as a Creative
            </Link>{" "}
            or{" "}
            <Link href="/apply/client" className="font-semibold text-[#7957F5] hover:underline">
              Join as a Client
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
