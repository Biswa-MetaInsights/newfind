import { apiClient } from "./client";

/** The admin console (`/admin`). The gateway refuses every call unless the
 *  signed-in account holds the admin role in the auth database right now.
 *  Every change takes a written `reason` (10+ characters), kept in the audit log. */

export interface AdminPage<T> {
  total: number;
  items: T[];
}

export interface AdminAccount {
  id: string;
  email: string;
  role: "user" | "organizer" | "admin";
  /** Deleted = archived: kept and marked deleted, hidden from the app, restorable. */
  state: "active" | "suspended" | "deleted";
  is_active: boolean;
  is_verified: boolean;
  created_at: string | null;
  deleted_at: string | null;
}

export interface AdminEvent {
  id: string;
  title: string;
  organizer_id: string;
  status: string;
  visibility?: string;
  source: string;
  start_date: string;
  tickets_sold: number;
  capacity: number;
  deleted_at: string | null;
  deleted_reason: string | null;
  created_at: string;
}

export interface AuditEntry {
  id: string;
  created_at: string;
  actor_id: string;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  reason: string;
  details: Record<string, unknown>;
}

export type ContentKey = "announcement" | "home_hero" | "featured_events" | "footer" | "page_about" | "page_help";

export interface ContentSlot {
  key: ContentKey;
  value: Record<string, unknown> | null;
  version: number;
  updated_by: string;
  updated_at: string | null;
}

export interface ContentVersion {
  version: number;
  value: Record<string, unknown>;
  updated_by: string;
  reason: string;
  created_at: string;
}

export const adminApi = {
  users: (params: { q?: string; role?: string; state?: "all" | "active" | "suspended" | "deleted"; limit?: number; offset?: number }) =>
    apiClient.get<AdminPage<AdminAccount>>("/auth/admin/users", { params }),

  setUserStatus: (userId: string, action: "suspend" | "reactivate" | "delete" | "restore", reason: string) =>
    apiClient.post<AdminAccount>(`/auth/admin/users/${userId}/status`, { action, reason }),

  events: (params: { q?: string; status?: string; state?: "all" | "live" | "deleted"; source?: string; limit?: number; offset?: number }) =>
    apiClient.get<AdminPage<AdminEvent>>("/event/admin/events", { params }),

  moderateEvent: (eventId: string, action: "delete" | "restore", reason: string) =>
    apiClient.post<AdminEvent>(`/event/admin/events/${eventId}/moderation`, { action, reason }),

  audit: (params: { target_type?: string; target_id?: string; limit?: number; offset?: number }) =>
    apiClient.get<AuditEntry[]>("/user/admin/audit", { params }),

  content: () => apiClient.get<ContentSlot[]>("/user/admin/content"),

  saveContent: (key: ContentKey, value: Record<string, unknown>, reason: string) =>
    apiClient.put<ContentSlot>(`/user/admin/content/${key}`, { value, reason }),

  contentHistory: (key: ContentKey) => apiClient.get<ContentVersion[]>(`/user/admin/content/${key}/history`),
};

/** Public: every content slot an admin has set. Unset slots are absent, and the
 *  site keeps the copy built into its components. */
export const siteContentApi = {
  get: () => apiClient.get<Partial<Record<ContentKey, Record<string, unknown>>>>("/user/content"),
};
