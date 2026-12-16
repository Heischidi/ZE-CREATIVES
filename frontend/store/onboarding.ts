import { create } from "zustand";

export type CreativeStage = "intern" | "ready";

export interface OnboardingGooglePrefill {
  email: string;
  first_name: string;
  last_name: string;
  avatar_url?: string | null;
}

export interface CreativeOnboardingPayload {
  role: "creative";
  stage: CreativeStage;
  pathLabel: "Zë Intern Path" | "Zë Creative Path";
  categories: string[];
  subcategories?: string[];
  yearsExperience: number;
  experienceLabel: string;
  goal: string;
  portfolioReadiness: string;
}

export interface ClientOnboardingPayload {
  role: "client";
  serviceNeed: string;
  disciplines: string[];
  industry: string;
  companySize: string;
  timeline: string;
}

export type RegistrationOnboardingData =
  | CreativeOnboardingPayload
  | ClientOnboardingPayload;

export const REGISTRATION_ONBOARDING_STORAGE_KEY =
  "ze_registration_onboarding";

interface OnboardingState {
  isOpen: boolean;
  googlePrefill: OnboardingGooglePrefill | null;
  openWizard: (options?: {
    googlePrefill?: OnboardingGooglePrefill | null;
  }) => void;
  closeWizard: () => void;
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  isOpen: false,
  googlePrefill: null,
  openWizard: (options) =>
    set({
      isOpen: true,
      googlePrefill: options?.googlePrefill ?? null,
    }),
  closeWizard: () =>
    set({
      isOpen: false,
    }),
}));
