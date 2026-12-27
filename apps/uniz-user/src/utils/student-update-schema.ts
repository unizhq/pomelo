import { z } from "zod";

/** Fields a student may blank out from their own profile page. */
const CLEARABLE_BY_STUDENT: ReadonlySet<string> = new Set([
  "address",
  "bloodGroup",
  "fatherName",
  "motherName",
  "fatherOccupation",
  "motherOccupation",
  "fatherEmail",
  "motherEmail",
  "fatherAddress",
  "motherAddress",
]);

const PHONE_MESSAGE = "Enter a phone number with 10 to 15 digits.";
const phoneField = z
  .string()
  .min(10, PHONE_MESSAGE)
  .max(15, PHONE_MESSAGE)
  .optional();

const orEmpty = <T extends z.ZodType>(schema: T) =>
  z.union([z.literal(""), schema]).optional();

// Drop empty strings and nulls so untouched blank inputs don't fail .min()
// checks. Keys in keepEmpty survive as "" so the value can be cleared.
const cleanData = (data: any, keepEmpty: ReadonlySet<string>) => {
  if (!data || typeof data !== "object") return data;
  const clean: any = {};
  for (const key in data) {
    const value = data[key];
    if (value === undefined || value === null) continue;
    if (value === "" && !keepEmpty.has(key)) continue;
    clean[key] = value;
  }
  return clean;
};

const studentSchema = (keepEmpty: ReadonlySet<string>) =>
  z.preprocess(
    (data) => cleanData(data, keepEmpty),
    z
      .object({
      name: z.string().min(2).max(100).optional(),
      email: z.string().email().optional(),
      gender: z.enum(["M", "F", "Other"]).optional(),
      phone: phoneField,
      phoneNumber: phoneField,
      phone_number: phoneField,
      address: z.string().max(500).optional(),
      bloodGroup: z.string().max(5).optional(),
      blood_group: z.string().max(5).optional(),
      dateOfBirth: z.coerce.date().optional(),
      date_of_birth: z.coerce.date().optional(),
      profileUrl: z.string().url().optional(),
      profile_url: z.string().url().optional(),
      fatherName: orEmpty(z.string().min(2).max(100)),
      father_name: z.string().min(2).max(100).optional(),
      motherName: orEmpty(z.string().min(2).max(100)),
      mother_name: z.string().min(2).max(100).optional(),
      fatherOccupation: z.string().max(100).optional(),
      father_occupation: z.string().max(100).optional(),
      motherOccupation: z.string().max(100).optional(),
      mother_occupation: z.string().max(100).optional(),
      fatherEmail: orEmpty(z.string().email()),
      father_email: z.string().email().optional(),
      motherEmail: orEmpty(z.string().email()),
      mother_email: z.string().email().optional(),
      fatherAddress: z.string().max(500).optional(),
      father_address: z.string().max(500).optional(),
      motherAddress: z.string().max(500).optional(),
      mother_address: z.string().max(500).optional(),
      roomno: z.string().max(20).optional(),
      room_number: z.string().max(20).optional(),
      branch: z.string().max(50).optional(),
      year: z.string().max(10).optional(),
      semester: z.string().max(10).optional(),
      section: z.string().max(10).optional(),
      batch: z.string().max(20).optional(),
      campus: z.string().max(50).optional(),
      category: z.string().max(50).optional(),
      cgpa: z.coerce.number().optional(),
      totalBacklogs: z.coerce.number().int().optional(),
      total_backlogs: z.coerce.number().int().optional(),
      isPresentInCampus: z.boolean().optional(),
      is_in_campus: z.boolean().optional(),
      isApplicationPending: z.boolean().optional(),
      has_pending_requests: z.boolean().optional(),
      isSuspended: z.boolean().optional(),
      is_suspended: z.boolean().optional(),
    })
    .transform((data: any) => {
      const mapped: any = { ...data };

      // Map aliases
      if (data.phoneNumber !== undefined) {
        mapped.phone = data.phoneNumber;
        delete mapped.phoneNumber;
      }
      if (data.phone_number) {
        mapped.phone = data.phone_number;
        delete mapped.phone_number;
      }
      if (data.blood_group) {
        mapped.bloodGroup = data.blood_group;
        delete mapped.blood_group;
      }
      if (data.date_of_birth) {
        mapped.dateOfBirth = data.date_of_birth;
        delete mapped.date_of_birth;
      }
      if (data.profile_url) {
        mapped.profileUrl = data.profile_url;
        delete mapped.profile_url;
      }
      if (data.father_name) {
        mapped.fatherName = data.father_name;
        delete mapped.father_name;
      }
      if (data.mother_name) {
        mapped.motherName = data.mother_name;
        delete mapped.mother_name;
      }
      if (data.father_occupation) {
        mapped.fatherOccupation = data.father_occupation;
        delete mapped.father_occupation;
      }
      if (data.mother_occupation) {
        mapped.motherOccupation = data.mother_occupation;
        delete mapped.mother_occupation;
      }
      if (data.father_email) {
        mapped.fatherEmail = data.father_email;
        delete mapped.father_email;
      }
      if (data.mother_email) {
        mapped.motherEmail = data.mother_email;
        delete mapped.mother_email;
      }
      if (data.father_address) {
        mapped.fatherAddress = data.father_address;
        delete mapped.father_address;
      }
      if (data.mother_address) {
        mapped.motherAddress = data.mother_address;
        delete mapped.mother_address;
      }
      if (data.room_number) {
        mapped.roomno = data.room_number;
        delete mapped.room_number;
      }
      if (data.is_in_campus !== undefined) {
        if (mapped.isPresentInCampus === undefined) {
          mapped.isPresentInCampus = data.is_in_campus;
        }
        delete mapped.is_in_campus;
      }
      if (data.has_pending_requests !== undefined) {
        if (mapped.isApplicationPending === undefined) {
          mapped.isApplicationPending = data.has_pending_requests;
        }
        delete mapped.has_pending_requests;
      }
      if (data.total_backlogs !== undefined) {
        if (mapped.totalBacklogs === undefined) {
          mapped.totalBacklogs = data.total_backlogs;
        }
        delete mapped.total_backlogs;
      }
      if (data.is_suspended !== undefined) {
        if (mapped.isSuspended === undefined) {
          mapped.isSuspended = data.is_suspended;
        }
        delete mapped.is_suspended;
      }

      return mapped;
    }),
);

export const StudentUpdateSchema = studentSchema(
  new Set([...CLEARABLE_BY_STUDENT, "phone", "phoneNumber"]),
);

// Admin edit forms post every input, so blanks there still mean "leave as is".
export const AdminUpdateStudentSchema = studentSchema(new Set());
