import { useRef } from "react";
import { Camera, Check, Loader2, Users, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/cn";
import {
  adminInputClass,
  adminLabelClass,
  adminModalCloseClass,
  adminModalDescClass,
  adminModalShellClass,
  adminModalTitleClass,
  adminSelectClass,
} from "../../../components/admin/admin-ui";
import { FACULTY_ROLES, canAssignRole } from "./facultyRoles";

export type FacultyForm = {
  username: string;
  name: string;
  email: string;
  department: string;
  role: string;
  designation: string;
  contact: string;
  profileUrl: string;
};

type Props = {
  open: boolean;
  editMode: boolean;
  value: FacultyForm;
  onChange: (next: FacultyForm) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  submitting: boolean;
  uploading: boolean;
  onPhoto: (e: React.ChangeEvent<HTMLInputElement>) => void;
  departments: string[];
  departmentLocked?: boolean;
  deptRestrict?: string;
  webadmin: boolean;
};

const sectionTitleClass = "text-body font-semibold text-head";
const fieldClass = "flex flex-col gap-2";

export default function FacultyFormDialog({
  open,
  editMode,
  value,
  onChange,
  onClose,
  onSubmit,
  submitting,
  uploading,
  onPhoto,
  departments,
  departmentLocked,
  deptRestrict,
  webadmin,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<FacultyForm>) => onChange({ ...value, ...patch });

  const selectedId = value.role === "faculty" ? "teacher" : value.role;
  const selected = FACULTY_ROLES.find((r) => r.id === selectedId);
  const requester = { webadmin, hod: Boolean(deptRestrict) };
  const customAllowed = webadmin || !deptRestrict;

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent
        className={cn(
          "flex max-h-[92dvh] max-w-2xl flex-col gap-0 overflow-hidden p-0 max-[639px]:p-0",
          adminModalShellClass,
        )}
      >
        <AlertDialogHeader className="relative border-b border-border px-6 py-5 pr-16 text-left">
          <AlertDialogTitle className={adminModalTitleClass}>
            {editMode ? "Edit faculty member" : "Add faculty member"}
          </AlertDialogTitle>
          <AlertDialogDescription className={adminModalDescClass}>
            {editMode
              ? "Update their details and role."
              : "A one-time password is generated when you save."}
          </AlertDialogDescription>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className={adminModalCloseClass}
          >
            <X size={20} />
          </button>
        </AlertDialogHeader>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-6 py-6">
            <section className="space-y-4" aria-labelledby="faculty-details">
              <h3 id="faculty-details" className={sectionTitleClass}>
                Details
              </h3>
              <div className="flex items-center gap-4">
                <span className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface-2 text-text-3">
                  {value.profileUrl ? (
                    <img
                      src={value.profileUrl}
                      alt="Profile photo preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Users size={24} aria-hidden />
                  )}
                  {uploading ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-surface/80">
                      <Loader2 className="h-5 w-5 animate-spin text-text" />
                    </span>
                  ) : null}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="compact"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                >
                  <Camera size={16} />
                  {value.profileUrl ? "Change photo" : "Add photo"}
                </Button>
                <input
                  type="file"
                  ref={fileRef}
                  className="hidden"
                  accept="image/*"
                  onChange={onPhoto}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className={fieldClass}>
                  <span className={adminLabelClass}>Username</span>
                  <input
                    required
                    disabled={editMode}
                    autoComplete="off"
                    autoCapitalize="none"
                    value={value.username}
                    onChange={(e) =>
                      set({ username: e.target.value.toLowerCase() })
                    }
                    className={adminInputClass}
                    placeholder="e.g. jdoe"
                  />
                </label>
                <label className={fieldClass}>
                  <span className={adminLabelClass}>Full name</span>
                  <input
                    required
                    value={value.name}
                    onChange={(e) => set({ name: e.target.value })}
                    className={adminInputClass}
                    placeholder="e.g. Dr. Anitha Rao"
                  />
                </label>
                <label className={cn(fieldClass, "sm:col-span-2")}>
                  <span className={adminLabelClass}>University email</span>
                  <input
                    required
                    type="email"
                    disabled={editMode && !webadmin}
                    value={value.email}
                    onChange={(e) => set({ email: e.target.value })}
                    className={adminInputClass}
                    placeholder="name@rguktong.ac.in"
                  />
                </label>
                {!deptRestrict ? (
                  <label className={fieldClass}>
                    <span className={adminLabelClass}>Department</span>
                    <select
                      disabled={departmentLocked}
                      aria-describedby={
                        departmentLocked ? "department-locked" : undefined
                      }
                      value={value.department}
                      onChange={(e) => set({ department: e.target.value })}
                      className={adminSelectClass}
                    >
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    {departmentLocked ? (
                      <span id="department-locked" className={adminModalDescClass}>
                        A HOD account stays with its department.
                      </span>
                    ) : null}
                  </label>
                ) : null}
                <label className={fieldClass}>
                  <span className={adminLabelClass}>Designation</span>
                  <input
                    required
                    value={value.designation}
                    onChange={(e) => set({ designation: e.target.value })}
                    className={adminInputClass}
                    placeholder="e.g. Assistant Professor"
                  />
                </label>
              </div>
            </section>

            <fieldset className="space-y-4">
              <legend className={cn(sectionTitleClass, "mb-4")}>
                Role and access
              </legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ...FACULTY_ROLES,
                  { id: "", label: "Custom", access: [] },
                ].map((role) => {
                  const checked = role.id
                    ? selected?.id === role.id
                    : !selected;
                  const allowed = role.id
                    ? canAssignRole(role.id, requester)
                    : customAllowed;
                  return (
                    <label
                      key={role.id || "custom"}
                      className={cn(
                        "relative flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-dense font-medium has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
                        checked
                          ? "border-primary bg-tint text-head"
                          : "border-border text-text hover:bg-surface-2",
                        !allowed && !checked && "cursor-not-allowed opacity-50",
                      )}
                    >
                      <input
                        type="radio"
                        name="faculty-role"
                        className="sr-only"
                        checked={checked}
                        disabled={!allowed}
                        onChange={() => set({ role: role.id })}
                      />
                      {role.label}
                      {checked ? <Check size={16} aria-hidden /> : null}
                    </label>
                  );
                })}
              </div>

              {!selected ? (
                <label className={fieldClass}>
                  <span className={adminLabelClass}>Custom role name</span>
                  <input
                    required
                    value={value.role}
                    onChange={(e) =>
                      set({ role: e.target.value.toLowerCase() })
                    }
                    className={adminInputClass}
                    placeholder="e.g. registrar"
                  />
                </label>
              ) : null}

              <div
                className="rounded-md border border-border bg-surface-2 p-4"
                aria-live="polite"
              >
                <p className="text-dense font-semibold text-head">
                  What this role can open
                </p>
                {selected?.access.length ? (
                  <ul className="mt-2 space-y-1">
                    {selected.access.map((item) => (
                      <li
                        key={item}
                        className="flex gap-2 text-dense text-text"
                      >
                        <Check
                          size={16}
                          className="mt-0.5 shrink-0 text-text-2"
                          aria-hidden
                        />
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-dense text-text-2">
                    No admin tools yet. They can sign in and manage their own
                    account.
                  </p>
                )}
              </div>
              {!webadmin ? (
                <p className="text-small text-text-2">
                  Greyed-out roles can only be assigned by webadmin.
                </p>
              ) : null}
            </fieldset>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-border px-6 py-4 pb-[calc(16px+env(safe-area-inset-bottom))] sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || uploading}>
              {submitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : null}
              {submitting
                ? "Saving..."
                : editMode
                  ? "Save changes"
                  : "Add faculty member"}
            </Button>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
