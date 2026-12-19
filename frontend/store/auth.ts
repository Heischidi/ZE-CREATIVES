import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { authApi, clearTabTokens, setTabTokens } from "@/lib/api";

const tabAuthStorage: StateStorage = {
  getItem: (name: string): string | null => {
    if (typeof window === "undefined") return null;
    try {
      const tabVal = sessionStorage.getItem(name);
      if (tabVal) return tabVal;
      const sharedVal = localStorage.getItem(name);
      if (sharedVal) {
        sessionStorage.setItem(name, sharedVal);
        const sharedAccess = localStorage.getItem("ze_access_token");
        const sharedRefresh = localStorage.getItem("ze_refresh_token");
        if (sharedAccess && !sessionStorage.getItem("ze_access_token")) {
          sessionStorage.setItem("ze_access_token", sharedAccess);
        }
        if (sharedRefresh && !sessionStorage.getItem("ze_refresh_token")) {
          sessionStorage.setItem("ze_refresh_token", sharedRefresh);
        }
        return sharedVal;
      }
    } catch {
      try {
        return localStorage.getItem(name);
      } catch {
        return null;
      }
    }
    return null;
  },
  setItem: (name: string, value: string): void => {
    if (typeof window === "undefined") return;
    try {
      sessionStorage.setItem(name, value);
    } catch {
      // Ignore sessionStorage errors
    }
    try {
      localStorage.setItem(name, value);
    } catch {
      // Ignore localStorage errors
    }
  },
  removeItem: (name: string): void => {
    if (typeof window === "undefined") return;
    let tabVal: string | null = null;
    try {
      tabVal = sessionStorage.getItem(name);
      sessionStorage.removeItem(name);
    } catch {
      // Ignore sessionStorage errors
    }
    try {
      const sharedVal = localStorage.getItem(name);
      if (!tabVal || sharedVal === tabVal) {
        localStorage.removeItem(name);
      }
    } catch {
      // Ignore localStorage errors
    }
  },
};

interface AuthUser {
  id: string;
  email: string;
  username?: string | null;
  member_id?: string | null;
  first_name: string;
  last_name: string;
  role: "super_admin" | "admin" | "client" | "creative";
  status: string;
  avatar_url: string | null;
}

export interface GoogleAuthResult {
  needs_onboarding: boolean;
  pending_vetting?: boolean;
  application_status?: string | null;
  message?: string | null;
  email: string;
  first_name: string;
  last_name: string;
  avatar_url?: string | null;
  role?: string;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (payload: {
    credential?: string;
    access_token?: string;
    role?: "creative" | "client";
    organisation_name?: string;
    professional_headline?: string;
  }) => Promise<GoogleAuthResult>;
  logout: () => void;
  setTokens: (access: string, refresh: string) => void;
  fetchMe: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      isLoading: false,

      login: async (email, password) => {
        set({ isLoading: true });
        try {
          const res = await authApi.login(email, password);
          const data = res.data;
          setTabTokens(data.access_token, data.refresh_token, true);
          set({
            accessToken: data.access_token,
            refreshToken: data.refresh_token,
            isAuthenticated: true,
            user: {
              id: data.user_id,
              email: data.email,
              username: data.username,
              member_id: data.member_id,
              first_name: data.first_name,
              last_name: data.last_name,
              role: data.role,
              status: data.status,
              avatar_url: data.avatar_url,
            },
          });
        } finally {
          set({ isLoading: false });
        }
      },

      loginWithGoogle: async (payload) => {
        set({ isLoading: true });
        try {
          const res = await authApi.googleAuth(payload);
          const data = res.data;
          if (data.pending_vetting) {
            return {
              needs_onboarding: false,
              pending_vetting: true,
              application_status: data.application_status,
              message: data.message,
              email: data.email,
              first_name: data.first_name,
              last_name: data.last_name,
              avatar_url: data.avatar_url,
            };
          }

          if (data.needs_onboarding) {
            return {
              needs_onboarding: true,
              pending_vetting: false,
              application_status: data.application_status,
              email: data.email,
              first_name: data.first_name,
              last_name: data.last_name,
              avatar_url: data.avatar_url,
            };
          }

          setTabTokens(data.access_token, data.refresh_token, true);
          set({
            accessToken: data.access_token,
            refreshToken: data.refresh_token,
            isAuthenticated: true,
            user: {
              id: data.user_id,
              email: data.email,
              username: data.username,
              member_id: data.member_id,
              first_name: data.first_name,
              last_name: data.last_name,
              role: data.role,
              status: data.status,
              avatar_url: data.avatar_url,
            },
          });
          return {
            needs_onboarding: false,
            pending_vetting: false,
            email: data.email,
            first_name: data.first_name,
            last_name: data.last_name,
            avatar_url: data.avatar_url,
            role: data.role,
          };
        } finally {
          set({ isLoading: false });
        }
      },

      logout: () => {
        const currentUserId = get().user?.id;
        clearTabTokens();
        if (typeof window !== "undefined") {
          try {
            sessionStorage.removeItem("ze-auth");
          } catch {
            // Ignore sessionStorage errors
          }
          try {
            const rawShared = localStorage.getItem("ze-auth");
            if (rawShared) {
              const parsed = JSON.parse(rawShared);
              const sharedUserId = parsed?.state?.user?.id;
              if (!currentUserId || !sharedUserId || sharedUserId === currentUserId) {
                localStorage.removeItem("ze-auth");
              }
            }
          } catch {
            localStorage.removeItem("ze-auth");
          }
        }
        set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false });
        window.location.href = "/sign-in";
      },

      setTokens: (access, refresh) => {
        setTabTokens(access, refresh, true);
        set({ accessToken: access, refreshToken: refresh });
      },

      fetchMe: async () => {
        try {
          const res = await authApi.me();
          set({ user: res.data, isAuthenticated: true });
        } catch {
          get().logout();
        }
      },
    }),
    {
      name: "ze-auth",
      storage: createJSONStorage(() => tabAuthStorage),
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

// Route guards
export function getDashboardRoute(role: string): string {
  switch (role) {
    case "super_admin":
    case "admin":
      return "/admin";
    case "client":
      return "/client";
    case "creative":
      return "/creative";
    default:
      return "/";
  }
}
