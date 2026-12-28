import { NextFunction, Request, Response } from "express";
import axios from "axios";
import { resolveHodBranch } from "@uniz/shared";
import { AuthenticatedRequest } from "./auth.middleware";
import { sameBranch } from "../utils/branch.util";
import { userServiceUrl } from "../utils/notify.util";

/** A HOD may open records of students in their own branch only. */
export async function hodOwnStudentOnly(req: Request, res: Response, next: NextFunction) {
  const user = (req as AuthenticatedRequest).user;
  if (user?.role !== "hod") return next();

  const studentId = String(req.query.studentId || req.params.studentId || "")
    .trim()
    .toUpperCase();
  if (!studentId || studentId === String(user.username).toUpperCase()) return next();

  try {
    const result = await axios.post(
      `${userServiceUrl()}/internal/bulk-profiles`,
      { usernames: [studentId] },
      {
        headers: { "x-internal-secret": (process.env.INTERNAL_SECRET || "uniz-core").trim() },
        timeout: 8000,
      },
    );
    const student = result.data?.students?.[0];
    if (student && sameBranch(student.branch, resolveHodBranch(user as any))) return next();
    return res.status(403).json({
      success: false,
      message: "HODs can only view students in their department",
    });
  } catch (e: any) {
    console.warn("[Academics] HOD scope check failed:", e?.message);
    return res.status(503).json({
      success: false,
      message: "Could not confirm the student's department. Try again.",
    });
  }
}
