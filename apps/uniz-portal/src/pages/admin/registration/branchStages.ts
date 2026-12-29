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
  hod: "Open your branch, download the template, fill it, upload it, then send it to the Dean.",
  dean: "Check each branch's subjects, then send them to the COE.",
  coe: "Check each branch's subjects, then send them to webadmin.",
  webadmin: "Publish the branches the COE has cleared. Students get a push notification.",
};

/** The whole flow in order, shown at the top of the page to every role. */
export const FLOW_STEPS = [
  "Webadmin starts the semester",
  "HOD uploads subjects",
  "Dean checks",
  "COE checks",
  "Webadmin publishes",
  "Students register",
];

export const ROLE_STEPS: Record<string, number[]> = {
  webadmin: [0, 4],
  hod: [1],
  dean: [2],
  coe: [3],
};
