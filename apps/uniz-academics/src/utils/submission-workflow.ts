/**
 * Who may move a branch's subject list to which stage.
 * HOD uploads and submits, then Dean, then COE, then webadmin publishes.
 */
export const SUBMISSION_STATUSES = [
  "HOD_DRAFT",
  "DEAN_REVIEW",
  "COE_REVIEW",
  "WEBADMIN_REVIEW",
  "PUBLISHED",
  "SENT_BACK",
] as const;

export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];
export type SubmissionAction =
  | "upload"
  | "submit"
  | "forward"
  | "send_back"
  | "publish";

export type Transition =
  | { ok: true; next: SubmissionStatus }
  | { ok: false; status: 403 | 409; error: string };

const STAGE_OWNER: Partial<Record<SubmissionStatus, string>> = {
  DEAN_REVIEW: "dean",
  COE_REVIEW: "coe",
  WEBADMIN_REVIEW: "webadmin",
};

export const STAGE_LABEL: Record<SubmissionStatus, string> = {
  HOD_DRAFT: "with the HOD",
  DEAN_REVIEW: "with the Dean",
  COE_REVIEW: "with the COE",
  WEBADMIN_REVIEW: "with webadmin",
  PUBLISHED: "published",
  SENT_BACK: "sent back to the HOD",
};

const AUTHORS = ["hod", "webadmin"];

export function nextSubmissionStatus(
  action: SubmissionAction,
  role: string,
  current: SubmissionStatus | null,
): Transition {
  const forbidden = (error: string): Transition => ({
    ok: false,
    status: 403,
    error,
  });
  const conflict = (): Transition => ({
    ok: false,
    status: 409,
    error: current
      ? `This branch is ${STAGE_LABEL[current]}, so that action is not available. Refresh to see the latest state.`
      : "Upload this branch's subjects first.",
  });

  switch (action) {
    case "upload":
      if (!AUTHORS.includes(role)) return forbidden("Only the HOD can upload subjects.");
      return current === null || current === "HOD_DRAFT" || current === "SENT_BACK"
        ? { ok: true, next: "HOD_DRAFT" }
        : conflict();
    case "submit":
      if (!AUTHORS.includes(role)) return forbidden("Only the HOD can send to the Dean.");
      return current === "HOD_DRAFT" ? { ok: true, next: "DEAN_REVIEW" } : conflict();
    case "forward":
      if (role !== "dean" && role !== "coe") {
        return forbidden("Only the Dean or the COE can forward subjects.");
      }
      if (role === "dean" && current === "DEAN_REVIEW") return { ok: true, next: "COE_REVIEW" };
      if (role === "coe" && current === "COE_REVIEW") return { ok: true, next: "WEBADMIN_REVIEW" };
      return conflict();
    case "send_back":
      if (role !== "dean" && role !== "coe" && role !== "webadmin") {
        return forbidden("You cannot send subjects back.");
      }
      return current && STAGE_OWNER[current] === role
        ? { ok: true, next: "SENT_BACK" }
        : conflict();
    case "publish":
      if (role !== "webadmin") return forbidden("Only webadmin can publish registration.");
      return current === "WEBADMIN_REVIEW" ? { ok: true, next: "PUBLISHED" } : conflict();
    default:
      return forbidden("Unknown action.");
  }
}
