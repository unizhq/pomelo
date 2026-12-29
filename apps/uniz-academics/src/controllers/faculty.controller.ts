import { Request, Response } from "express";
import {
  webadminAssignmentRejection,
  normalizeAccountEmail,
  WEBADMIN_EMAIL,
  WEBADMIN_PROTECTED_MESSAGE,
  resolveHodBranch,
} from "@uniz/shared";
import { sameBranch } from "../utils/branch.util";
import prisma from "../utils/prisma.util";
import {
  FACULTY_ADMIN_ROLES,
  canEditFacultyEntry,
  hasRole,
} from "../utils/route-access";

// Get all faculty
export const getFaculties = async (req: Request, res: Response) => {
  try {
    const { department } = req.query;
    const filter: any = {};
    if (department && department !== "all") {
      filter.department = department as string;
    }

    const faculties = await prisma.faculty.findMany({
      where: filter,
      orderBy: { name: "asc" },
    });
    res.json(faculties);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// Get single faculty profile
export const getFacultyProfile = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const faculty = await prisma.faculty.findUnique({
      where: { id },
    });
    if (!faculty) return res.status(404).json({ error: "Faculty not found" });
    res.json(faculty);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// Create faculty (Webadmin or HOD for their dept)
export const createFaculty = async (req: any, res: Response) => {
  try {
    const { name, email, department, photo, bio, role, designation } = req.body;
    const user = req.user;

    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const grantError = webadminAssignmentRejection(
      { email, username: String(email || "").split("@")[0] },
      role,
    );
    if (grantError) return res.status(403).json({ error: grantError });

    // HODs can only create teaching staff in their own department
    if (user.role === "hod") {
      const teaching = ["FACULTY", "TEACHER"].includes(String(role || "FACULTY").toUpperCase());
      if (!teaching || !sameBranch(department, resolveHodBranch(user))) {
        return res.status(403).json({ error: "Permission denied" });
      }
    } else if (user.role !== "webadmin" && user.role !== "dean") {
      return res.status(403).json({ error: "Permission denied" });
    }

    const faculty = await prisma.faculty.create({
      data: {
        name,
        email: email.toLowerCase(),
        department: department.toUpperCase(),
        photo,
        bio: bio || {},
        designation: designation || "Assistant Professor",
        role: role || "FACULTY",
      },
    });
    res.status(201).json(faculty);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// Update faculty (Webadmin, HOD, or Self)
export const updateFaculty = async (req: any, res: Response) => {
  try {
    const { id } = req.params;
    const { name, photo, bio, department, role, designation } = req.body;
    const user = req.user;

    const existing = await prisma.faculty.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: "Faculty not found" });

    const grantError = webadminAssignmentRejection(
      { email: existing.email, username: existing.email.split("@")[0] },
      role,
    );
    if (grantError) return res.status(403).json({ error: grantError });

    if (!canEditFacultyEntry(user, existing.email)) {
      return res.status(403).json({ error: "Permission denied" });
    }
    // A HOD edits their own department only, and cannot move people out of it.
    if (user.role === "hod") {
      const branch = resolveHodBranch(user);
      if (!sameBranch(existing.department, branch) || (department && !sameBranch(department, branch))) {
        return res.status(403).json({ error: "Permission denied" });
      }
    }
    // A HOD account stays with its department, whoever edits it.
    if (
      String(existing.role).toLowerCase() === "hod" &&
      department &&
      existing.department &&
      !["GENERAL", "ALL"].includes(existing.department.toUpperCase()) &&
      !sameBranch(existing.department, department)
    ) {
      return res.status(400).json({
        error:
          "A HOD account's department cannot be changed. Create a new HOD account for the other department.",
      });
    }
    // Editing your own entry must not change your role.
    if (
      role !== undefined &&
      role !== existing.role &&
      !hasRole(user.role, FACULTY_ADMIN_ROLES)
    ) {
      return res.status(403).json({ error: "Permission denied" });
    }

    const faculty = await prisma.faculty.update({
      where: { id },
      data: {
        name,
        photo,
        bio,
        department: department?.toUpperCase(),
        designation,
        role,
      },
    });
    res.json(faculty);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// Delete faculty (Webadmin only)
export const deleteFaculty = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await prisma.faculty.findUnique({ where: { id } });
    if (existing && normalizeAccountEmail(existing.email) === WEBADMIN_EMAIL) {
      return res.status(403).json({ error: WEBADMIN_PROTECTED_MESSAGE });
    }
    await prisma.faculty.delete({
      where: { id },
    });
    res.json({ message: "Faculty deleted successfully" });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// Update Role (Webadmin only)
export const updateFacultyRole = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { role } = req.body; // "FACULTY", "DEAN", "WEBADMIN"
    const existing = await prisma.faculty.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: "Faculty not found" });
    const grantError = webadminAssignmentRejection(
      { email: existing.email, username: existing.email.split("@")[0] },
      role,
    );
    if (grantError) return res.status(403).json({ error: grantError });
    if (
      normalizeAccountEmail(existing.email) === WEBADMIN_EMAIL &&
      String(role).toUpperCase() !== "WEBADMIN"
    ) {
      return res.status(403).json({ error: WEBADMIN_PROTECTED_MESSAGE });
    }

    const faculty = await prisma.faculty.update({
      where: { id },
      data: { role },
    });
    res.json(faculty);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
