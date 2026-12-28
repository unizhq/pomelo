import type { BadgeTone } from "@/components/ui/badge";

export type Submission = {
  branch: string;
  status: string | null;
  note: string | null;
  subjects: number;
};

export const STATUS_LABEL: Record<string, { label: string; tone: BadgeTone }> = {
  HOD_DRAFT: { label: "Draft with HOD", tone: "neutral" },
  DEAN_REVIEW: { label: "Dean review", tone: "warning" },
  COE_REVIEW: { label: "COE review", tone: "warning" },
  WEBADMIN_REVIEW: { label: "Ready to publish", tone: "warning" },
  PUBLISHED: { label: "Published", tone: "success" },
  SENT_BACK: { label: "Sent back", tone: "error" },
};

/** The stage each reviewer acts on. */
export const REVIEW_STAGE: Record<string, string> = {
  dean: "DEAN_REVIEW",
  coe: "COE_REVIEW",
  webadmin: "WEBADMIN_REVIEW",
};

export const ROLE_META: Record<string, string> = {
  hod: "Upload your branch's subjects for each semester, check them, then send them to the Dean.",
  dean: "Check each branch's subjects, then send them to the COE.",
  coe: "Check each branch's subjects, then send them to webadmin.",
  webadmin: "Publish the branches the COE has cleared. Students get a push notification.",
};
