import axios, { type AxiosResponse } from "axios";

const DEFAULT_API_URL =
  process.env.NODE_ENV === "production"
    ? "https://ze-creatives.onrender.com"
    : "http://localhost:8000";
const RAW_API_URL = (process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL)
  .trim()
  .replace(/^['"]+|['"]+$/g, "")
  .replace(/\/+$/, "")
  .replace(/\/api\/v1$/, "");
const API_URL = RAW_API_URL || DEFAULT_API_URL;
export { API_URL };

export const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
  headers: { "Content-Type": "application/json" },
  withCredentials: false,
});

// ─── Per-Tab Token Helpers (prevents multi-tab logins from overwriting each other) ──
const ACCESS_TOKEN_KEY = "ze_access_token";
const REFRESH_TOKEN_KEY = "ze_refresh_token";

export function getTabAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const tabToken = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (tabToken) return tabToken;
    const sharedToken = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (sharedToken) {
      sessionStorage.setItem(ACCESS_TOKEN_KEY, sharedToken);
      const sharedRefresh = localStorage.getItem(REFRESH_TOKEN_KEY);
      if (sharedRefresh && !sessionStorage.getItem(REFRESH_TOKEN_KEY)) {
        sessionStorage.setItem(REFRESH_TOKEN_KEY, sharedRefresh);
      }
      return sharedToken;
    }
  } catch {
    try {
      return localStorage.getItem(ACCESS_TOKEN_KEY);
    } catch {
      return null;
    }
  }
  return null;
}

export function getTabRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const tabRefresh = sessionStorage.getItem(REFRESH_TOKEN_KEY);
    if (tabRefresh) return tabRefresh;
    const sharedRefresh = localStorage.getItem(REFRESH_TOKEN_KEY);
    if (sharedRefresh) {
      sessionStorage.setItem(REFRESH_TOKEN_KEY, sharedRefresh);
      return sharedRefresh;
    }
  } catch {
    try {
      return localStorage.getItem(REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  }
  return null;
}

export function setTabTokens(
  access: string,
  refresh: string,
  mirrorToLocal = true
): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(ACCESS_TOKEN_KEY, access);
    sessionStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  } catch {
    // Ignore sessionStorage errors
  }
  if (mirrorToLocal) {
    try {
      localStorage.setItem(ACCESS_TOKEN_KEY, access);
      localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
    } catch {
      // Ignore localStorage errors
    }
  }
}

export function clearTabTokens(): void {
  if (typeof window === "undefined") return;
  let currentTabToken: string | null = null;
  try {
    currentTabToken = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch {
    // Ignore sessionStorage errors
  }
  try {
    const sharedToken = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (!currentTabToken || sharedToken === currentTabToken) {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    // Ignore localStorage errors
  }
}

// Request interceptor — attach this tab's isolated JWT
api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = getTabAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Response interceptor — handle 401 / token refresh per tab
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = getTabRefreshToken();
      if (refreshToken) {
        try {
          const res = await axios.post(`${API_URL}/api/v1/auth/refresh`, {
            refresh_token: refreshToken,
          });
          const { access_token, refresh_token } = res.data;
          let belongsToShared = false;
          try {
            belongsToShared =
              localStorage.getItem(REFRESH_TOKEN_KEY) === refreshToken;
          } catch {
            belongsToShared = false;
          }
          setTabTokens(access_token, refresh_token, belongsToShared);
          originalRequest.headers.Authorization = `Bearer ${access_token}`;
          return api(originalRequest);
        } catch {
          // Refresh failed — clear this tab's tokens and redirect to login
          clearTabTokens();
          window.location.href = "/sign-in";
        }
      } else {
        clearTabTokens();
        window.location.href = "/sign-in";
      }
    }
    return Promise.reject(error);
  }
);

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const authApi = {
  login: (email: string, password: string) =>
    api.post("/auth/login", { email, password }),
  getGoogleConfig: () => api.get("/auth/google/config"),
  googleAuth: (data: {
    credential?: string;
    access_token?: string;
    role?: "creative" | "client";
    organisation_name?: string;
    professional_headline?: string;
  }) => api.post("/auth/google", data),
  refresh: (refresh_token: string) =>
    api.post("/auth/refresh", { refresh_token }),
  activate: (
    tokenOrData: string | { token: string; password: string; confirm_password?: string },
    password?: string,
    confirm_password?: string
  ) => {
    if (typeof tokenOrData === "object") {
      return api.post("/auth/activate", {
        token: tokenOrData.token,
        password: tokenOrData.password,
        confirm_password: tokenOrData.confirm_password || tokenOrData.password,
      });
    }
    return api.post("/auth/activate", {
      token: tokenOrData,
      password: password || "",
      confirm_password: confirm_password || password || "",
    });
  },
  forgotPassword: (email: string) =>
    api.post("/auth/forgot-password", { email }),
  resetPassword: (
    tokenOrData: string | { token: string; new_password: string; confirm_password?: string },
    new_password?: string,
    confirm_password?: string
  ) => {
    if (typeof tokenOrData === "object") {
      return api.post("/auth/reset-password", {
        token: tokenOrData.token,
        new_password: tokenOrData.new_password,
        confirm_password: tokenOrData.confirm_password || tokenOrData.new_password,
      });
    }
    return api.post("/auth/reset-password", {
      token: tokenOrData,
      new_password: new_password || "",
      confirm_password: confirm_password || new_password || "",
    });
  },
  changePassword: (current_password: string, new_password: string, confirm_password: string) =>
    api.post("/auth/change-password", { current_password, new_password, confirm_password }),
  me: () => api.get("/auth/me"),
};

// ─── Public ───────────────────────────────────────────────────────────────────
// 5-minute in-memory cache for /public/categories so pages & modals share one fetch
let _categoriesCache: {
  expiresAt: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  promise: Promise<AxiosResponse<any>>;
} | null = null;

export const publicApi = {
  getHome: () => api.get("/public/home"),
  getJobs: (params?: Record<string, unknown>) =>
    api.get("/public/jobs", { params }),
  getJob: (id: string) => api.get(`/public/jobs/${id}`),
  getCreatives: (params?: Record<string, unknown>) =>
    api.get("/public/creatives", { params }),
  getCreative: (id: string) => api.get(`/public/creatives/${id}`),
  getProjects: (params?: Record<string, unknown>) =>
    api.get("/public/projects", { params }),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getCategories: (): Promise<AxiosResponse<any>> => {
    const now = Date.now();
    if (_categoriesCache && _categoriesCache.expiresAt > now) {
      return _categoriesCache.promise;
    }
    const promise = api.get("/public/categories").catch((err) => {
      _categoriesCache = null;
      throw err;
    });
    _categoriesCache = { expiresAt: now + 5 * 60 * 1000, promise };
    return promise;
  },
  getSubscriptionPlans: () => api.get("/public/subscription-plans"),
  getAnnouncements: (role?: string) =>
    api.get("/public/announcements", { params: role ? { role } : undefined }),
  checkUsername: (username: string) =>
    api.get("/public/check-username", { params: { username } }),
  verifyCreative: (id: string) =>
    api.get(`/public/verify/${encodeURIComponent(id)}`),
  getCreativeQrUrl: (id: string) =>
    `${API_URL}/api/v1/public/creatives/${encodeURIComponent(id)}/qr.svg`,
};

// ─── Creative Applications ────────────────────────────────────────────────────
export const creativeApplicationApi = {
  submit: (data: Record<string, unknown>) =>
    api.post("/creative-applications", data),
  // Admin only below
  list: (params?: Record<string, unknown>) =>
    api.get("/creative-applications", { params }),
  get: (id: string) => api.get(`/creative-applications/${id}`),
  review: (id: string, data: Record<string, unknown>) =>
    api.post(`/creative-applications/${id}/review`, data),
  delete: (id: string) => api.delete(`/creative-applications/${id}`),
};
export const creativeApplicationsApi = creativeApplicationApi;

// ─── Client Applications ──────────────────────────────────────────────────────
export const clientApplicationApi = {
  submit: (data: Record<string, unknown>) =>
    api.post("/client-applications", data),
  list: (params?: Record<string, unknown>) =>
    api.get("/client-applications", { params }),
  get: (id: string) => api.get(`/client-applications/${id}`),
  review: (id: string, data: Record<string, unknown>) =>
    api.post(`/client-applications/${id}/review`, data),
  delete: (id: string) => api.delete(`/client-applications/${id}`),
};
export const clientApplicationsApi = clientApplicationApi;

// ─── Admin ────────────────────────────────────────────────────────────────────
export const adminApi = {
  getDashboard: () => api.get("/admin/dashboard"),
  createUser: (data: Record<string, unknown>) => api.post("/admin/users", data),
  listUsers: (params?: Record<string, unknown>) =>
    api.get("/admin/users", { params }),
  getUser: (id: string) => api.get(`/admin/users/${id}`),
  updateUserStatus: (id: string, data: Record<string, unknown>) =>
    api.post(`/admin/users/${id}/status`, data),
  resendInvitation: (id: string) =>
    api.post(`/admin/users/${id}/resend-invitation`),
  deleteUser: (id: string) => api.delete(`/admin/users/${id}`),
  createAdmin: (data: Record<string, unknown>) =>
    api.post("/admin/admins", data),
  getAuditLogs: (params?: Record<string, unknown>) =>
    api.get("/admin/audit-logs", { params }),
  getSettings: () => api.get("/admin/settings"),
  updateSetting: (key: string, data: Record<string, unknown>) =>
    api.put(`/admin/settings/${key}`, data),
  createAnnouncement: (data: Record<string, unknown>) =>
    api.post("/admin/announcements", data),
  listAnnouncements: () => api.get("/admin/announcements"),
  getCreatives: () => api.get("/admin/creatives"),
  updateCreative: (userId: string, data: Record<string, unknown>) =>
    api.patch(`/admin/creatives/${userId}`, data),
  getClients: () => api.get("/admin/clients"),
  updateClient: (userId: string, data: Record<string, unknown>) =>
    api.patch(`/admin/clients/${userId}`, data),
  getJobs: () => api.get("/admin/jobs"),
  moderateJob: (jobId: string, data: Record<string, unknown>) =>
    api.patch(`/admin/jobs/${jobId}`, data),
};

// ─── Jobs (client) ────────────────────────────────────────────────────────────
export const jobsApi = {
  list: (params?: Record<string, unknown>) => api.get("/jobs/client", { params }),
  get: (id: string) => api.get(`/jobs/${id}`),
  create: (data: Record<string, unknown>) => api.post("/jobs", data),
  update: (id: string, data: Record<string, unknown>) =>
    api.patch(`/jobs/${id}`, data),
  updateStatus: (id: string, status: string) =>
    api.post(`/jobs/${id}/status`, { status }),
  publish: (id: string) => api.post(`/jobs/${id}/publish`),
  close: (id: string) => api.post(`/jobs/${id}/close`),
  delete: (id: string) => api.delete(`/jobs/${id}`),
  getApplications: (id: string, params?: Record<string, unknown>) =>
    api.get(`/job-applications/job/${id}`, { params }),
};

// ─── Job Applications (creative & client) ─────────────────────────────────────
export const jobApplicationsApi = {
  apply: (jobIdOrData: string | Record<string, unknown>, data?: Record<string, unknown>) => {
    if (typeof jobIdOrData === "string") {
      return api.post(`/job-applications/jobs/${jobIdOrData}/apply`, data || {});
    }
    return api.post("/job-applications", jobIdOrData);
  },
  listMyApplications: () => api.get("/job-applications/creative/me"),
  listClientApplicants: (params?: Record<string, unknown>) =>
    api.get("/job-applications/client", { params }),
  listJobApplicants: (jobId: string) =>
    api.get(`/job-applications/job/${jobId}`),
  updateStatus: (id: string, data: { status: string; notes?: string }) =>
    api.post(`/job-applications/${id}/status`, data),
  saveJob: (jobId: string) => api.post(`/jobs/${jobId}/save`),
  unsaveJob: (jobId: string) => api.delete(`/jobs/${jobId}/save`),
};

// ─── Creative Profile & Portfolio ─────────────────────────────────────────────
export const creativeProfileApi = {
  get: () => api.get("/creative-profiles/me"),
  update: (data: Record<string, unknown>) =>
    api.patch("/creative-profiles/me", data),
  setCategories: (categoryIds: string[]) =>
    api.post("/creative-profiles/me/categories", categoryIds),
  addExperience: (data: Record<string, unknown>) =>
    api.post("/creative-profiles/me/work-experience", data),
  deleteExperience: (id: string) =>
    api.delete(`/creative-profiles/me/work-experience/${id}`),
  addEducation: (data: Record<string, unknown>) =>
    api.post("/creative-profiles/me/education", data),
  deleteEducation: (id: string) =>
    api.delete(`/creative-profiles/me/education/${id}`),
  listPortfolioProjects: () => api.get("/portfolio"),
  addPortfolioProject: (data: Record<string, unknown>) =>
    api.post("/portfolio", data),
  updatePortfolioProject: (id: string, data: Record<string, unknown>) =>
    api.patch(`/portfolio/${id}`, data),
  deletePortfolioProject: (id: string) =>
    api.delete(`/portfolio/${id}`),
};

// ─── Client Profile ───────────────────────────────────────────────────────────
export const clientProfileApi = {
  get: () => api.get("/client-profiles/me"),
  update: (data: Record<string, unknown>) =>
    api.patch("/client-profiles/me", data),
  inviteCreative: (data: {
    creative_profile_id: string;
    job_id?: string;
    message?: string;
  }) => api.post("/client-profiles/invite-creative", data),
};

// ─── Messaging ────────────────────────────────────────────────────────────────
export const messagingApi = {
  listConversations: () => api.get("/messaging/conversations"),
  createConversation: (data: {
    recipient_user_id: string;
    subject?: string;
    initial_message: string;
  }) => api.post("/messaging/conversations", data),
  getMessages: (conversationId: string) =>
    api.get(`/messaging/conversations/${conversationId}/messages`),
  sendMessage: (conversationId: string, content: string) =>
    api.post(`/messaging/conversations/${conversationId}/messages`, { content }),
  adminListConversations: (params?: { search?: string; limit?: number }) =>
    api.get("/messaging/admin/conversations", { params }),
  adminGetConversationMessages: (conversationId: string) =>
    api.get(`/messaging/admin/conversations/${conversationId}/messages`),
  adminListAllMessages: (params?: {
    search?: string;
    role?: string;
    limit?: number;
  }) => api.get("/messaging/admin/messages", { params }),
  adminDeleteMessage: (messageId: string) =>
    api.delete(`/messaging/admin/messages/${messageId}`),
};

// ─── Notifications ────────────────────────────────────────────────────────────
export const notificationsApi = {
  list: (params?: Record<string, unknown>) =>
    api.get("/notifications", { params }),
  markRead: (id: string) => api.post(`/notifications/${id}/read`),
  markAllRead: () => api.post("/notifications/read-all"),
};

// ─── Community Write-Ups ──────────────────────────────────────────────────────
export const communityApi = {
  listPosts: (params?: Record<string, unknown>) =>
    api.get("/community/posts", { params }),
  createPost: (data: Record<string, unknown>) =>
    api.post("/community/posts", data),
  toggleLike: (postId: string, visitor_id?: string) =>
    api.post(`/community/posts/${postId}/like`, { visitor_id }),
  listComments: (postId: string) =>
    api.get(`/community/posts/${postId}/comments`),
  addComment: (postId: string, data: Record<string, unknown>) =>
    api.post(`/community/posts/${postId}/comments`, data),
  deletePost: (postId: string) => api.delete(`/community/posts/${postId}`),
  deleteComment: (postId: string, commentId: string) =>
    api.delete(`/community/posts/${postId}/comments/${commentId}`),
};

// ─── Agreements & Two-Stream Paystack Payments ────────────────────────────────
export const paymentsApi = {
  getConfig: () => api.get("/payments/config"),
  listBanks: () => api.get("/payments/banks"),
  resolveAccount: (account_number: string, bank_code: string) =>
    api.get("/payments/resolve-account", {
      params: { account_number, bank_code },
    }),
  getPayoutAccount: () => api.get("/payments/payout-account"),
  savePayoutAccount: (data: {
    bank_name: string;
    bank_code: string;
    account_number: string;
    account_name: string;
  }) => api.put("/payments/payout-account", data),
  getConversationAgreement: (conversationId: string) =>
    api.get(`/payments/conversations/${conversationId}/agreement`),
  agreeOnConversation: (
    conversationId: string,
    data: {
      title?: string;
      deliverables?: string;
      work_funds_amount?: number;
      main_pay_amount?: number;
      confirm_existing?: boolean;
    }
  ) => api.post(`/payments/conversations/${conversationId}/agree`, data),
  initializePayment: (
    agreementId: string,
    payment_type: "work_funds" | "main_pay" | "both"
  ) =>
    api.post(`/payments/agreements/${agreementId}/initialize`, {
      payment_type,
    }),
  verifyPayment: (reference: string) => api.post(`/payments/verify/${reference}`),
  adminListAgreements: () => api.get("/payments/admin/agreements"),
  adminDisburseAgreement: (
    agreementId: string,
    data: {
      payment_type: "work_funds" | "main_pay";
      mode: "paystack" | "manual";
      notes?: string;
    }
  ) => api.post(`/payments/admin/agreements/${agreementId}/disburse`, data),
  adminCompleteAgreement: (agreementId: string) =>
    api.patch(`/payments/admin/agreements/${agreementId}/complete`),
};
