export type FacultyRole = {
  id: string;
  label: string;
  /** Pages this role gets after signing in. Keep in step with the dashboards. */
  access: string[];
};

export const FACULTY_ROLES: FacultyRole[] = [
  {
    id: "teacher",
    label: "Teacher",
    access: [
      "Own profile",
      "Students in their branch",
      "Password and sign-in security",
    ],
  },
  {
    id: "hod",
    label: "HOD",
    access: ["Student details in their branch", "Semester registration for their branch"],
  },
  {
    id: "dean",
    label: "Dean",
    access: [
      "Student details and bulk actions",
      "Attendance, grades and subjects",
      "Semester registration and approvals",
      "Banners, campus updates and push alerts",
      "Faculty management, system and logs",
    ],
  },
  {
    id: "coe",
    label: "COE",
    access: [
      "Student details and bulk actions",
      "Attendance, grades and subjects",
      "Semester registration and completed semesters",
      "Banners, campus updates and push alerts",
      "Faculty management, system and logs",
    ],
  },
  {
    id: "results_editor",
    label: "Results editor",
    access: ["Attendance upload", "Grades upload", "Completed semesters"],
  },
  { id: "swo", label: "SWO", access: ["Student grievances"] },
  { id: "ao", label: "AO", access: [] },
];

/** Roles only the webadmin may assign. Mirrors the API's staff-access rules. */
const WEBADMIN_ONLY = ["dean", "coe", "results_editor"];

export function canAssignRole(
  role: string,
  requester: { webadmin: boolean; hod: boolean },
): boolean {
  if (requester.webadmin) return true;
  if (requester.hod) return role === "teacher";
  return !WEBADMIN_ONLY.includes(role);
}
