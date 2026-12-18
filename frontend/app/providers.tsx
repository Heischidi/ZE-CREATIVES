"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { RegistrationWizardModal } from "@/components/onboarding/RegistrationWizardModal";
import { API_URL } from "@/lib/api";

const WARMUP_STORAGE_KEY = "ze_api_warmed_at";
const WARMUP_INTERVAL_MS = 5 * 60 * 1000;

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 2 * 60 * 1000,
            gcTime: 10 * 60 * 1000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  // Silent non-blocking API warm-up ping once every 5 minutes per browser session
  useEffect(() => {
    try {
      const last = Number(sessionStorage.getItem(WARMUP_STORAGE_KEY) || "0");
      if (Date.now() - last < WARMUP_INTERVAL_MS) return;
      sessionStorage.setItem(WARMUP_STORAGE_KEY, String(Date.now()));
    } catch {
      // sessionStorage may be blocked; still fire a best-effort ping
    }

    fetch(`${API_URL}/health`, {
      method: "GET",
      mode: "cors",
      keepalive: true,
    }).catch(() => {});
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <RegistrationWizardModal />
    </QueryClientProvider>
  );
}
