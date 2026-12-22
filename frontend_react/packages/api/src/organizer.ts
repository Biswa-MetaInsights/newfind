import { apiClient } from "./client";
import type { OrganizerProfile, PublicOrganizerProfile, VerificationStatus } from "@eventmind/types";

export interface OrganizerProfileCreate {
  full_name: string;
  contact_email: string;
  company_name: string;
  company_address: string;
  company_email: string;
  company_website?: string;
  country: string;
  registration_number: string;
  bank_name: string;
  /** Separators stripped before it is sent — see `normaliseAccount` on
   *  `/organizer/onboarding`, the only thing that calls this. */
  bank_account_number: string;
}

export const organizerApi = {
  publicProfile: (userId: string) =>
    apiClient.get<PublicOrganizerProfile>(`/user/${userId}/organizer/public`),

  get: (userId: string) =>
    apiClient.get<OrganizerProfile>(`/user/${userId}/organizer`),

  submit: (userId: string, data: OrganizerProfileCreate) =>
    apiClient.post<OrganizerProfile>(`/user/${userId}/organizer`, data),
};

/** The admin approval page (`/admin/organizers`). The gateway refuses every
 *  call unless the signed-in account holds the admin role right now. */
export const adminOrganizerApi = {
  list: (status: VerificationStatus = "pending") =>
    apiClient.get<OrganizerProfile[]>("/user/admin/organizers", { params: { status } }),

  decide: (userId: string, verification_status: "verified" | "unverified", reason: string) =>
    apiClient.put<OrganizerProfile>(`/user/admin/organizers/${userId}`, { verification_status, reason }),
};
