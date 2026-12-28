import { createInternalNotice } from "../controllers/cms.controller";
import {
  AdminUpdateStudentSchema,
  StudentUpdateSchema,
} from "../utils/student-update-schema";
import { Router, Request, Response, NextFunction } from "express";
import {
  getStudentProfile,
  getStudentBootstrap,
  internalInvalidateStudentCache,
  getInternalStaff,
  updateStudentProfile,
  adminUpdateStudentProfile,
  getAdminProfile,
  getFacultyProfile,
  searchStudents,
  createFacultyProfile,
  updateStudentPresence,
  getBulkProfiles,
  toggleUserSuspension,
  searchFaculty,
  updateFacultyProfile,
  deleteFacultyProfile,
  deleteStudentProfile,
  bulkDeleteStudents,
  getTargetingData,
  updateFacultyProfileSelf,
  updateAdminProfile,
  bulkCreateFaculty,
  bulkUpdateFaculty,
  bulkDeleteFaculty,
  getAvailableBatches,
  internalSyncStudentStats,
  createIndividualStudent,
  promoteCohort,
  resetCampusPresence,
  getCampusPresenceStats,
  bulkStudentCohortAction,
  resolveLoginByEmail,
} from "../controllers/profile.controller";
import {
  getAdminOnboardingStudents,
  getAdminOverviewSummary,
  getPublicStudentCount,
  getStudentHomeSummary,
} from "../controllers/overview-summary.controller";
import {
  addAdmin,
  assignAdminRole,
  deleteAdmin,
  getAdminRoles,
  getAdmins,
  searchAdmins,
  updateAdminRolePermissions,
} from "../controllers/admin-directory.controller";

import {
  checkFacultyWorkbook,
  downloadFacultyTemplate,
  importFacultyWorkbook,
} from "../controllers/faculty-import.controller";
import multer from "multer";

const upload = multer({ storage: multer.memoryStorage() });

import { authMiddleware } from "../middlewares/auth.middleware";
import { z, ZodSchema } from "zod";
import { ErrorCode } from "../shared/error-codes";
import {
  getStudentsTemplate,
  getUploadProgress,
  uploadStudents,
  exportStudentsSelective,
  getUploadHistory,
  recordExternalUpload,
} from "../controllers/bulk.controller";
import { routerRateLimiter } from "../middlewares/router-limiter";

const validateRequest =
  (schema: ZodSchema<any>) =>
  (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          code: ErrorCode.VALIDATION_ERROR,
          message: error.issues[0]?.message || "Validation failed",
        });
      }
      next(error);
    }
  };

const router = Router();
router.use(routerRateLimiter);

const FacultyCreateSchema = z.object({
  username: z.string(),
  name: z.string(),
  email: z.string().email(),
  department: z.string(),
  designation: z.string(),
  role: z.string().optional(),
});

router.get("/student/me", authMiddleware, getStudentProfile);
router.get("/student/bootstrap", authMiddleware, getStudentBootstrap);
router.get("/student/home-summary", authMiddleware, getStudentHomeSummary);

// Bulk Import Routes
router.get("/admin/student/template", authMiddleware, getStudentsTemplate);
router.post(
  "/admin/student/upload",
  authMiddleware,
  upload.single("file"),
  uploadStudents,
);
router.get("/admin/student/upload/progress", authMiddleware, getUploadProgress);
router.get("/admin/student/export", authMiddleware, exportStudentsSelective);
router.get("/admin/upload-history", authMiddleware, getUploadHistory);
router.post("/internal/upload-history", recordExternalUpload);
router.post("/internal/bulk-profiles", getBulkProfiles);
router.post("/internal/targeting", getTargetingData);
router.post("/internal/notices", createInternalNotice);
router.get("/internal/staff/:username", getInternalStaff);
router.post("/internal/sync-student-stats", internalSyncStudentStats);
router.post(
  "/internal/invalidate-student-cache",
  internalInvalidateStudentCache,
);
router.get("/internal/resolve-login", resolveLoginByEmail);

router.get("/admin/student/:username", authMiddleware, getStudentProfile);
router.put(
  "/student/update",
  authMiddleware,
  validateRequest(StudentUpdateSchema),
  updateStudentProfile,
);
router.put(
  "/admin/student/:username",
  authMiddleware,
  validateRequest(AdminUpdateStudentSchema),
  adminUpdateStudentProfile,
);
router.delete("/admin/student/bulk-delete", authMiddleware, bulkDeleteStudents);
router.delete("/admin/student/:username", authMiddleware, deleteStudentProfile);
router.post("/student/search", authMiddleware, searchStudents);
router.put(
  "/admin/student/:username/suspend",
  authMiddleware,
  toggleUserSuspension,
);
router.post(
  "/admin/student/create",
  authMiddleware,
  validateRequest(AdminUpdateStudentSchema),
  createIndividualStudent,
);

router.post("/admin/student/promote", authMiddleware, promoteCohort);
router.post(
  "/admin/student/reset-campus-presence",
  authMiddleware,
  resetCampusPresence,
);
router.get(
  "/admin/analytics/campus-presence",
  authMiddleware,
  getCampusPresenceStats,
);
router.post(
  "/admin/student/cohort-action",
  authMiddleware,
  bulkStudentCohortAction,
);

router.get("/faculty/me", authMiddleware, getFacultyProfile);
router.post(
  "/faculty/create",
  authMiddleware,
  validateRequest(FacultyCreateSchema),
  createFacultyProfile,
);
router.post("/faculty/search", authMiddleware, searchFaculty);
router.get("/admin/faculty/template", authMiddleware, downloadFacultyTemplate);
router.post(
  "/admin/faculty/check",
  authMiddleware,
  upload.single("file"),
  checkFacultyWorkbook,
);
router.post(
  "/admin/faculty/import",
  authMiddleware,
  upload.single("file"),
  importFacultyWorkbook,
);
router.post("/admin/faculty/bulk-create", authMiddleware, bulkCreateFaculty);
router.put("/admin/faculty/bulk-update", authMiddleware, bulkUpdateFaculty);
router.delete("/admin/faculty/bulk-delete", authMiddleware, bulkDeleteFaculty);
router.get("/admin/faculty/:username", authMiddleware, getFacultyProfile);
router.put("/admin/faculty/:username", authMiddleware, updateFacultyProfile);
router.delete("/admin/faculty/:username", authMiddleware, deleteFacultyProfile);
router.get("/admin/admin/:username", authMiddleware, getAdminProfile);
router.put("/faculty/me/update", authMiddleware, updateFacultyProfileSelf);
router.put("/admin/me/update", authMiddleware, updateAdminProfile);
router.put(
  "/admin/faculty/:username/suspend",
  authMiddleware,
  toggleUserSuspension,
);
router.put("/student/status", authMiddleware, updateStudentPresence);
router.post("/student/status", authMiddleware, updateStudentPresence); // Support legacy POST calls from portal

router.get("/public/student-count", getPublicStudentCount);

router.get("/admin/overview-summary", authMiddleware, getAdminOverviewSummary);
router.get(
  "/admin/onboarding-students",
  authMiddleware,
  getAdminOnboardingStudents,
);
router.get("/admin/me", authMiddleware, getAdminProfile);
router.get("/admin/batches", authMiddleware, getAvailableBatches);

// Role management. Gateway already proxies /api/v1/profile/* here.
router.get("/admin/roles", authMiddleware, getAdminRoles);
router.put(
  "/admin/roles/:role/permissions",
  authMiddleware,
  updateAdminRolePermissions,
);
router.get("/admin/getadmins", authMiddleware, getAdmins);
router.get("/admin/searchadmin", authMiddleware, searchAdmins);
router.post("/admin/addadmin", authMiddleware, addAdmin);
router.delete("/admin/deleteadmin/:username", authMiddleware, deleteAdmin);
router.put("/admin/assign-role", authMiddleware, assignAdminRole);

export default router;
