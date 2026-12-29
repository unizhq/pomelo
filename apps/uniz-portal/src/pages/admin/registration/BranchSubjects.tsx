import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  Send,
  StopCircle,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import { apiRequest, downloadFile } from "../../../api/apiClient";
import { CREATE_SEMESTER, DELETE_SEMESTER, UPDATE_SEMESTER_STATUS } from "../../../api/endpoints";
import RegistrationTracking from "../Webadmin/RegistrationTracking";
import {
  BRANCH_FORWARD,
  BRANCH_PUBLISH,
  BRANCH_SEND_BACK,
  BRANCH_SUBMISSION,
  BRANCH_SUBMISSIONS,
  BRANCH_SUBMIT,
  BRANCH_TEMPLATE,
  BRANCH_UPLOAD,
} from "../../../api/branchSubjects";
import { AdminDialog } from "../../../components/admin/AdminDialog";
import {
  adminCardClass,
  adminInputClass,
  adminLabelClass,
  adminPageWrapClass,
  adminSectionTitleClass,
  adminTextareaClass,
} from "../../../components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";
import { toast } from "@/utils/toast-ref";
import SubjectTable, { type SubjectLine } from "./SubjectTable";
import {
  FLOW_STEPS,
  REVIEW_STAGE,
  ROLE_META,
  ROLE_STEPS,
  STATUS_LABEL,
  type Submission,
} from "./branchStages";

type Semester = {
  id: string;
  name: string;
  status: string;
  registrationStart?: string | null;
  registrationEnd?: string | null;
  submissions: Submission[];
};

type Overview = { branches: string[]; semesters: Semester[] };
type Target = { semester: Semester; submission: Submission };

export default function BranchSubjects({ role }: { role: string }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Target | null>(null);
  const [creating, setCreating] = useState(false);
  const [tracking, setTracking] = useState<Semester | null>(null);

  const load = useCallback(async () => {
    const result = await apiRequest<Overview>(BRANCH_SUBMISSIONS);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const semesters = result.data?.semesters;
    if (!Array.isArray(semesters) || !semesters.every((s) => Array.isArray(s?.submissions))) {
      setError("The semesters could not be read.");
      return;
    }
    setError(null);
    setOverview(result.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (url: string, body: unknown, done: string) => {
    setBusy(true);
    const result = await apiRequest<{ notified?: boolean }>(url, {
      method: "POST",
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.message);
    } else {
      toast.success(done);
      if (result.data?.notified === false) {
        toast.warning("Saved, but the push notification could not be sent.");
      }
      setOpen(null);
    }
    await load();
    return result.ok;
  };

  const manage = async (url: string, method: "PATCH" | "DELETE", body: unknown, done: string) => {
    setBusy(true);
    const result = await apiRequest(url, { method, body: body ? JSON.stringify(body) : undefined });
    setBusy(false);
    if (!result.ok) toast.error(result.message);
    else toast.success(done);
    await load();
  };

  const reviewStage = REVIEW_STAGE[role];

  if (tracking) {
    return <RegistrationTracking semester={tracking} onBack={() => setTracking(null)} />;
  }

  return (
    <div className={adminPageWrapClass}>
      <PageHeader
        title="Semester registration"
        meta={ROLE_META[role]}
        action={
          role === "webadmin" ? (
            <Button type="button" onClick={() => setCreating(true)}>
              <Plus size={16} aria-hidden /> Start new semester
            </Button>
          ) : undefined
        }
      />

      <ol className={cn(adminCardClass, "grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3")} aria-label="Registration steps">
        {FLOW_STEPS.map((step, index) => {
          const mine = ROLE_STEPS[role]?.includes(index);
          return (
            <li key={step} className={cn("text-dense", mine ? "font-semibold text-head" : "text-text-2")}>
              {index + 1}. {step}
              {mine ? " (your step)" : ""}
            </li>
          );
        })}
      </ol>

      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-body text-error">
          {error}
          <Button type="button" variant="outline" onClick={load}>
            Try again
          </Button>
        </div>
      ) : !overview ? (
        <p className="flex items-center gap-2 text-body text-text-2" role="status">
          <Loader2 size={16} className="animate-spin" aria-hidden /> Loading semesters
        </p>
      ) : overview.semesters.length === 0 ? (
        <EmptyState
          title="No semester has been started"
          body={
            role === "webadmin"
              ? "Press Start new semester. All HODs are then asked to upload their subjects."
              : "Webadmin starts the semester first. It will appear here."
          }
        />
      ) : (
        <div className="space-y-6">
          {overview.semesters.map((semester) => {
            const ready = semester.submissions.filter((s) => s.status === reviewStage);
            const branches = ready.map((s) => s.branch);
            const waiting = semester.submissions
              .filter((s) => s.status !== reviewStage && s.status !== "PUBLISHED")
              .map((s) => s.branch);
            return (
              <section key={semester.id} className={cn(adminCardClass, "space-y-4 p-5")}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className={cn(adminSectionTitleClass, "min-w-0 break-words")}>{semester.name}</h2>
                  {reviewStage && ready.length > 0 ? (
                    <Button
                      type="button"
                      className="min-h-11"
                      disabled={busy}
                      onClick={() => {
                        if (role === "webadmin") {
                          const later = waiting.length
                            ? ` Not ready yet: ${waiting.join(", ")}. You can publish them later.`
                            : "";
                          if (!window.confirm(`Open registration to students of ${branches.join(", ")}?${later}`)) return;
                          act(BRANCH_PUBLISH(semester.id), { branches }, "Registration is open");
                        } else {
                          act(
                            BRANCH_FORWARD(semester.id),
                            { branches },
                            role === "dean" ? "Sent to the COE" : "Sent to webadmin",
                          );
                        }
                      }}
                    >
                      <Send size={16} aria-hidden />
                      {role === "webadmin" ? "Publish" : role === "dean" ? "Send to COE" : "Send to webadmin"}{" "}
                      ({ready.length})
                    </Button>
                  ) : null}
                </div>

                <ul className="divide-y divide-border">
                  {semester.submissions.map((submission) => {
                    const meta = submission.status ? STATUS_LABEL[submission.status] : null;
                    return (
                      <li key={submission.branch} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="text-body font-semibold text-head">{submission.branch}</p>
                          <p className="text-small text-text-2">{submission.subjects} subjects</p>
                          {submission.note ? (
                            <p className="mt-1 break-words text-small text-error">Sent back: {submission.note}</p>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={meta?.tone ?? "neutral"}>{meta?.label ?? "Not uploaded"}</Badge>
                          <Button
                            type="button"
                            variant="outline"
                            className="min-h-11"
                            onClick={() => setOpen({ semester, submission })}
                            aria-label={`Open ${submission.branch} subjects for ${semester.name}`}
                          >
                            Open
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {role === "webadmin" ? (
                  <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                    {semester.status === "REGISTRATION_OPEN" || semester.status === "REGISTRATION_CLOSED" ? (
                      <Button type="button" variant="outline" className="min-h-11" onClick={() => setTracking(semester)}>
                        <BarChart3 size={16} aria-hidden /> See who registered
                      </Button>
                    ) : null}
                    {semester.status === "REGISTRATION_OPEN" ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        disabled={busy}
                        onClick={() => {
                          if (!window.confirm(`Close registration for "${semester.name}"? Students can no longer register.`)) return;
                          manage(
                            UPDATE_SEMESTER_STATUS(semester.id),
                            "PATCH",
                            { status: "REGISTRATION_CLOSED" },
                            "Registration closed",
                          );
                        }}
                      >
                        <StopCircle size={16} aria-hidden /> Close registration
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="destructive"
                      className="min-h-11"
                      disabled={busy}
                      onClick={() => {
                        if (!window.confirm(`Delete "${semester.name}" and its registrations? This cannot be undone.`)) return;
                        manage(DELETE_SEMESTER(semester.id), "DELETE", null, "Semester deleted");
                      }}
                    >
                      <Trash2 size={16} aria-hidden /> Delete semester
                    </Button>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {open ? (
        <BranchDialog
          key={`${open.semester.id}-${open.submission.branch}`}
          role={role}
          target={open}
          busy={busy}
          act={act}
          onSaved={load}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {creating ? (
        <NewSemesterDialog
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            load();
          }}
        />
      ) : null}
    </div>
  );
}

type Preview = {
  valid: boolean;
  subjects: SubjectLine[];
  errors: Array<{ row?: number; message: string }>;
  errorCount: number;
};

function BranchDialog({
  role,
  target,
  busy,
  act,
  onSaved,
  onClose,
}: {
  role: string;
  target: Target;
  busy: boolean;
  act: (url: string, body: unknown, done: string) => Promise<boolean>;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const { semester, submission } = target;
  const { branch } = submission;
  const [status, setStatus] = useState(submission.status);
  const [saved, setSaved] = useState<SubjectLine[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const result = await apiRequest<{ subjects: SubjectLine[] }>(BRANCH_SUBMISSION(semester.id, branch));
    if (!result.ok) {
      setLoadError(result.message);
      return;
    }
    if (!Array.isArray(result.data?.subjects)) {
      setLoadError("The subjects could not be read.");
      return;
    }
    setSaved(result.data.subjects);
  }, [semester.id, branch]);

  useEffect(() => {
    load();
  }, [load]);

  const canUpload =
    (role === "hod" || role === "webadmin") &&
    (status === null || status === "HOD_DRAFT" || status === "SENT_BACK");
  const canSubmit = (role === "hod" || role === "webadmin") && status === "HOD_DRAFT" && !preview;
  const canSendBack = !!status && status === REVIEW_STAGE[role];

  const upload = async (chosen: File, dryRun: boolean) => {
    setWorking(true);
    const body = new FormData();
    body.append("file", chosen);
    body.append("dryRun", String(dryRun));
    const result = await apiRequest<Preview>(BRANCH_UPLOAD(semester.id, branch), { method: "POST", body });
    setWorking(false);
    if (!result.ok) {
      const errors = result.errors?.length ? result.errors : [{ message: result.message }];
      setPreview({ valid: false, subjects: [], errors, errorCount: result.errorCount ?? errors.length });
      return;
    }
    if (dryRun) {
      if (!Array.isArray(result.data?.subjects) || !Array.isArray(result.data?.errors)) {
        toast.error("The preview could not be read. Try again.");
        return;
      }
      setPreview(result.data);
      return;
    }
    toast.success("Subjects saved. Check them, then send to the Dean.");
    setPreview(null);
    setFile(null);
    setStatus("HOD_DRAFT");
    await Promise.all([load(), onSaved()]);
  };

  return (
    <AdminDialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={`${branch} subjects`}
      description={semester.name}
      maxWidth="max-w-5xl"
      className="max-h-[90vh] overflow-y-auto [&>div]:min-w-0"
    >
      <div className="space-y-5">
        {canUpload ? (
          <section className="space-y-3">
            <p className="text-dense text-text-2">
              Download this branch's template, fill it in Excel, then upload it. Uploading again replaces the whole
              list.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() =>
                  downloadFile(BRANCH_TEMPLATE(semester.id, branch), `subjects-${branch.replace("/", "-")}.xlsx`)
                }
              >
                <Download size={16} aria-hidden /> Download template
              </Button>
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border bg-surface-2 px-4 text-dense font-medium text-text hover:bg-tint focus-within:ring-2 focus-within:ring-ring">
                <FileSpreadsheet size={16} aria-hidden /> Choose filled template
                <input
                  type="file"
                  accept=".xlsx"
                  className="sr-only"
                  onChange={(event) => {
                    const chosen = event.target.files?.[0] || null;
                    event.target.value = "";
                    setFile(chosen);
                    setPreview(null);
                    if (chosen) upload(chosen, true);
                  }}
                />
              </label>
              <span className="min-w-0 break-all text-small text-text-2">{file?.name}</span>
            </div>
          </section>
        ) : null}

        {working ? (
          <p className="flex items-center gap-2 text-dense text-text-2" role="status">
            <Loader2 size={16} className="animate-spin" aria-hidden /> Checking the file
          </p>
        ) : null}

        {preview && !preview.valid ? (
          <div role="alert" className="rounded-md border border-border p-4">
            <p className="text-dense font-semibold text-error">
              Nothing was saved. Fix {preview.errorCount === 1 ? "this problem" : `these ${preview.errorCount} problems`}{" "}
              and upload again.
            </p>
            <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-dense text-text">
              {preview.errors.map((e, index) => (
                <li key={index} className="break-words">
                  {e.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {preview?.valid ? (
          <section className="space-y-3">
            <h3 className="text-body font-semibold text-head">Preview: {preview.subjects.length} subjects</h3>
            <SubjectTable subjects={preview.subjects} />
            <Button type="button" className="min-h-11" disabled={working || !file} onClick={() => file && upload(file, false)}>
              <Upload size={16} aria-hidden /> Save subjects
            </Button>
          </section>
        ) : (
          <section className="space-y-3">
            {loadError ? (
              <p role="alert" className="text-dense text-error">
                {loadError}
              </p>
            ) : !saved ? (
              <p className="text-dense text-text-2" role="status">
                Loading subjects
              </p>
            ) : saved.length === 0 ? (
              <p className="text-dense text-text-2">No subjects yet.</p>
            ) : (
              <SubjectTable subjects={saved} />
            )}
          </section>
        )}

        {canSubmit ? (
          <Button
            type="button"
            className="min-h-11"
            disabled={busy || !saved?.length}
            onClick={() => act(BRANCH_SUBMIT(semester.id, branch), {}, "Sent to the Dean")}
          >
            <Send size={16} aria-hidden /> Send to Dean
          </Button>
        ) : null}

        {canSendBack ? (
          <section className="space-y-2 border-t border-border pt-4">
            <label className="block">
              <span className={adminLabelClass}>What should the HOD change?</span>
              <textarea
                className={adminTextareaClass}
                value={note}
                maxLength={500}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy || !note.trim()}
              onClick={() => act(BRANCH_SEND_BACK(semester.id, branch), { note }, "Sent back to the HOD")}
            >
              <Undo2 size={16} aria-hidden /> Send back
            </Button>
          </section>
        ) : null}
      </div>
    </AdminDialog>
  );
}

const SEMESTER_FIELDS = [
  { key: "name", label: "Semester name", type: "text", required: true, placeholder: "AY 2026-27 SEM-2" },
  { key: "academicYear", label: "Academic year", type: "text", required: true, placeholder: "AY 2026-27" },
  { key: "batch", label: "Batch (leave empty for all years)", type: "text", required: false, placeholder: "O24" },
  { key: "registrationStart", label: "Registration opens", type: "datetime-local", required: true, placeholder: "" },
  { key: "registrationEnd", label: "Registration closes", type: "datetime-local", required: true, placeholder: "" },
] as const;

function NewSemesterDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (form.registrationEnd <= form.registrationStart) {
      setError("Registration must close after it opens.");
      return;
    }
    setSaving(true);
    const result = await apiRequest(CREATE_SEMESTER, {
      method: "POST",
      body: JSON.stringify({ ...form, batch: form.batch?.trim().toUpperCase() || undefined }),
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    toast.success("Semester started. HODs can now upload their subjects.");
    onCreated();
  };

  return (
    <AdminDialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Start new semester"
      description="All HODs are asked to upload their subjects. Students see nothing until you publish."
    >
      <form onSubmit={submit} className="space-y-4">
        {SEMESTER_FIELDS.map((field) => (
          <label key={field.key} className="block">
            <span className={adminLabelClass}>{field.label}</span>
            <input
              className={adminInputClass}
              type={field.type}
              required={field.required}
              placeholder={field.placeholder}
              value={form[field.key] || ""}
              onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
            />
          </label>
        ))}
        {error ? (
          <p role="alert" className="text-dense text-error">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="min-h-11" disabled={saving}>
          {saving ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
          Start semester
        </Button>
      </form>
    </AdminDialog>
  );
}
