import { useState, useEffect, useRef } from "react";
import { useRecoilValue } from "recoil";
import { toast } from "@/utils/toast-ref";
import { apiClient, downloadFile } from "../../api/apiClient";
import { student, studentAuthLoading } from "../../store";
import {
  writeAcademicCache,
  readAcademicCache,
  isCacheStale,
} from "../../utils/academicCache";

import { AlertTriangle, Download } from "lucide-react";
import { GET_GRADES, DOWNLOAD_GRADES } from "../../api/endpoints";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/Skeleton";
import { RecordList, RecordRow } from "@/components/ui/record-list";
import { Table, type TableColumn } from "@/components/ui/table";
import { StatTile } from "@/components/ui/tile";
import { portalSectionTitleClass } from "@/lib/portal-ui";
import { SemesterSelect } from "@/components/academics/SemesterSelect";
import { latestSemester } from "@/utils/latestSemester";

export default function GradeHub() {
  const user = useRecoilValue(student);
  const authLoading = useRecoilValue(studentAuthLoading);
  const [selectedYear, setSelectedYear] = useState(user?.year || "E1");
  const [selectedSemester, setSelectedSemester] = useState("Sem 1");
  // False until we know which semester to open on.
  const [selectionReady, setSelectionReady] = useState(false);
  const hasPickedRef = useRef(false);

  // Read through a ref so the 60-second Recoil poll does not restart the lookup.
  const userYear = user?.year;
  const userUsername = user?.username;
  const userYearRef = useRef(userYear);
  userYearRef.current = userYear;

  const [grades, setGrades] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [resultsFetched, setResultsFetched] = useState(false);

  // Ref for auto-scrolling to results table
  const resultsRef = useRef<HTMLDivElement>(null);
  // Only the newest request may update the screen.
  const requestRef = useRef(0);

  // Open on the latest semester that has published results.
  useEffect(() => {
    if (!userUsername) return;
    let live = true;
    hasPickedRef.current = false;
    setSelectionReady(false);
    (async () => {
      const data = await apiClient<any>(
        GET_GRADES,
        { method: "GET", params: { studentId: userUsername } },
        false,
      );
      if (!live) return;
      if (!hasPickedRef.current) {
        const latest = latestSemester(
          (data?.grades || []).map((g: any) => g.semesterId || ""),
        );
        setSelectedYear(latest?.year || userYearRef.current || "E1");
        setSelectedSemester(latest?.semester === 2 ? "Sem 2" : "Sem 1");
      }
      setSelectionReady(true);
    })();
    return () => {
      live = false;
    };
  }, [userUsername]);

  // Show the selected semester: from cache if we have it, else from the server.
  useEffect(() => {
    if (!userUsername || !selectionReady) return;
    const mappedSemester = selectedSemester === "Sem 1" ? "SEM-1" : "SEM-2";
    const cached = readAcademicCache<any>(
      "grades",
      userUsername,
      selectedYear,
      mappedSemester,
      true,
    );
    setError("");
    if (cached) {
      requestRef.current += 1;
      setIsLoading(false);
      setGrades(cached);
      setResultsFetched(true);
      if (
        isCacheStale("grades", userUsername, selectedYear, mappedSemester)
      ) {
        handleFetchResults(true);
      }
    } else {
      setGrades(null);
      setResultsFetched(false);
      handleFetchResults();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear, selectedSemester, userUsername, selectionReady]);

  // Helper to map points to letter grades
  const pointToGrade = (point: number) => {
    if (point >= 10) return "Ex";
    if (point >= 9) return "A";
    if (point >= 8) return "B";
    if (point >= 7) return "C";
    if (point >= 6) return "D";
    if (point >= 5) return "E";
    return "R";
  };

  // Handle Fetch Results button click
  const handleFetchResults = async (silent = false, scroll = false) => {
    if (!userUsername) {
      toast.error("Please sign in to view grades");
      return;
    }

    if (!selectedYear || !selectedSemester) {
      toast.error("Please select both a year and a semester");
      return;
    }

    const requestId = ++requestRef.current;
    setIsLoading(!silent);
    if (!silent) setError("");

    // Map "Sem 1" -> "SEM-1" and "Sem 2" -> "SEM-2"
    const mappedSemester = selectedSemester === "Sem 1" ? "SEM-1" : "SEM-2";

    try {
      const data = await apiClient<any>(GET_GRADES, {
        method: "GET",
        params: {
          studentId: userUsername,
          semester: mappedSemester,
          year: selectedYear,
        },
      });

      if (requestId !== requestRef.current) return;

      // apiClient has already shown a toast for HTTP and network failures.
      if (!data) {
        if (!silent) {
          setError(
            "Results could not be loaded. Check your connection and try again.",
          );
        }
        return;
      }

      if (data.success && data.grades) {
        const semesterSuffix = `${selectedYear}-${mappedSemester}`;
        const gpaDataObj =
          data.gpa?.[mappedSemester] ||
          data.gpa?.[semesterSuffix] ||
          Object.entries(data.gpa || {}).find(([key]) =>
            key.endsWith(`-${semesterSuffix}`),
          )?.[1] ||
          (Object.values(data.gpa || {})[0] as any);
        const extractedGPA = gpaDataObj ? gpaDataObj.gpa : data.cgpa || 0;

        const formattedGrades = data.grades.map((g: any) => ({
          subject: g.subject.name,
          code: g.subject.code,
          credits: g.subject.credits,
          grade: pointToGrade(g.grade),
          points: g.grade,
          isRemedial: g.isRemedial,
          attemptNumber: g.attemptNumber,
          passDate: g.updatedAt,
          contribution: g.grade * g.subject.credits,
        }));

        const regularGrades = formattedGrades.filter(
          (g: any) => (g.attemptNumber ?? 1) === 1,
        );

        // Only subjects that actually have a later attempt belong in the
        // remedial table; the previous version repeated every subject here.
        const latestRemedial = new Map<string, any>();
        formattedGrades.forEach((g: any) => {
          if (!g.isRemedial && (g.attemptNumber ?? 1) <= 1) return;
          const existing = latestRemedial.get(g.subject);
          if (
            !existing ||
            (g.attemptNumber ?? 1) > (existing.attemptNumber ?? 1)
          ) {
            latestRemedial.set(g.subject, g);
          }
        });
        const remedialGrades = Array.from(latestRemedial.values());

        const transformedData = {
          success: true,
          year: selectedYear,
          semester: selectedSemester,
          semesterId: data.semesterId || `${selectedYear}-${mappedSemester}`,
          gpa: extractedGPA,
          cgpa: data.cgpa,
          totalBacklogs: data.totalBacklogs || 0,
          totalCredits: data.totalCredits,
          regular: regularGrades,
          remedial: remedialGrades,
          calculation_details: formattedGrades,
          motivational_messages: data.motivation || null,
        };

        setGrades(transformedData);
        setResultsFetched(true);
        writeAcademicCache(
          "grades",
          userUsername!,
          selectedYear,
          mappedSemester,
          transformedData,
        );

        // Auto-scroll to results table (only for manual fetches)
        if (scroll) {
          setTimeout(() => {
            resultsRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            });
          }, 100);
        }
      } else {
        setError(data.msg || "No results found for this selection.");
        setGrades(null);
      }
    } catch (err: any) {
      console.error("Fetch grades error:", err);
      if (!silent && requestId === requestRef.current) {
        setError(
          "Results could not be loaded. Check your connection and try again.",
        );
        setGrades(null);
      }
    } finally {
      if (requestId === requestRef.current) setIsLoading(false);
    }
  };

  // Skeleton Loader Component
  if (authLoading) {
    return (
      <div className="space-y-3" aria-hidden>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-5 w-72" />
        <Skeleton className="mt-4 h-11 w-full" />
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  type GradeRow = {
    id: string;
    subject: string;
    code?: string;
    credits: number;
    grade: string;
    points: number;
    attemptNumber?: number;
  };

  const gradeColumns: TableColumn<GradeRow>[] = [
    {
      id: "subject",
      header: "Subject",
      primary: true,
      cell: (row) => (
        <span className="font-medium text-head">
          {row.subject}
          <span className="mt-0.5 block text-small font-normal text-text-2 sm:hidden">
            {Number(row.credits).toFixed(1)} credits
          </span>
        </span>
      ),
    },
    {
      id: "code",
      header: "Subject code",
      cell: (row) => (
        <span className="font-mono text-small text-text-2">
          {row.code || "—"}
        </span>
      ),
    },
    {
      id: "credits",
      header: "Credits",
      numeric: true,
      cell: (row) => Number(row.credits).toFixed(1),
    },
    {
      id: "points",
      header: "Points",
      numeric: true,
      cell: (row) =>
        Number.isFinite(Number(row.points)) ? Number(row.points) : "—",
    },
    {
      id: "grade",
      header: "Grade",
      numeric: true,
      meta: true,
      cell: (row) => (
        <span
          className={
            row.grade === "R"
              ? "font-semibold text-error"
              : "font-semibold text-navy-900"
          }
        >
          {row.grade}
        </span>
      ),
    },
  ];

  const toRows = (items: any[] | undefined, prefix: string): GradeRow[] =>
    (items || []).map((item, index) => ({
      id: `${prefix}-${index}`,
      subject: item.subject,
      code: item.code,
      credits: item.credits,
      grade: item.grade,
      points: item.points,
      attemptNumber: item.attemptNumber,
    }));

  const formatGpa = (value: unknown) =>
    value !== null && value !== undefined ? Number(value).toFixed(2) : "N/A";

  const selectedSemesterId =
    grades?.semesterId ||
    `${selectedYear}-${selectedSemester === "Sem 1" ? "SEM-1" : "SEM-2"}`;

  const downloadReport = async (reportType: "REGULAR" | "REMEDIAL") => {
    if (!userUsername) return;
    const prefix = reportType === "REGULAR" ? "Full" : "Remedial";
    await downloadFile(
      DOWNLOAD_GRADES(selectedSemesterId),
      `${prefix}_Grades_${userUsername}_${selectedSemesterId}.pdf`,
      { studentId: userUsername, reportType },
    );
  };

  const semesterCredits = (grades?.regular || []).reduce(
    (sum: number, item: any) => sum + (Number(item.credits) || 0),
    0,
  );
  const semesterNumber: 1 | 2 = selectedSemester === "Sem 2" ? 2 : 1;

  const subjectCount = grades?.calculation_details
    ? new Set(grades.calculation_details.map((grade: any) => grade.subject))
        .size
    : 0;
  const activeBacklogs = Number(grades?.totalBacklogs || 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Results" meta="Semester grades, SGPA, and CGPA." />

      <section className="border-y border-border py-5">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <SemesterSelect
            id="results-semester"
            year={selectedYear}
            semester={semesterNumber}
            currentYear={userYear}
            extraYears={[selectedYear]}
            onChange={(year, semester) => {
              hasPickedRef.current = true;
              setSelectionReady(true);
              setSelectedYear(year);
              setSelectedSemester(semester === 2 ? "Sem 2" : "Sem 1");
            }}
          />
          <Button
            variant={userUsername ? "primary" : "outline"}
            onClick={() => handleFetchResults(false, true)}
            isLoading={isLoading}
            disabled={isLoading || !userUsername}
            className="w-full sm:w-auto"
          >
            {isLoading ? "Fetching…" : "Get results"}
          </Button>
        </div>
      </section>

      {(isLoading || (userUsername && !selectionReady)) && !grades ? (
        <div className="space-y-3" aria-hidden>
          <div className="grid gap-4 sm:grid-cols-2 min-[821px]:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-[148px] w-full rounded-lg" />
            ))}
          </div>
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      ) : error ? (
        <EmptyState tone="error" title="Results unavailable" body={error} />
      ) : !userUsername && !resultsFetched ? (
        <EmptyState
          title="Sign in to view results"
          body="Sign in with your university ID to see semester grades."
        />
      ) : !resultsFetched || !grades ? (
        <EmptyState
          title="Choose a semester"
          body="Pick a semester above to see its results."
        />
      ) : !grades.calculation_details ||
        grades.calculation_details.length === 0 ? (
        <EmptyState
          title="No results available"
          body="Records for this semester are not finalized yet. Check back later or contact your department."
        />
      ) : (
        <div ref={resultsRef} className="space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className={portalSectionTitleClass}>
              {grades.year} · Semester {grades.semester === "Sem 2" ? 2 : 1}
            </h2>
            <p className="text-dense text-text-2">
              {subjectCount} {subjectCount === 1 ? "subject" : "subjects"}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 min-[821px]:grid-cols-4 min-[821px]:gap-4">
            <StatTile
              label="SGPA"
              value={formatGpa(grades.gpa)}
              line="This semester"
            />
            <StatTile
              label="CGPA"
              value={formatGpa(grades.cgpa)}
              line="All semesters so far"
            />
            <StatTile
              label="Credits"
              value={
                Number.isInteger(semesterCredits)
                  ? semesterCredits
                  : semesterCredits.toFixed(1)
              }
              line="Regular subjects this semester"
            />
            <StatTile
              label="Backlogs"
              value={activeBacklogs}
              line={
                activeBacklogs > 0
                  ? "Clear these in remedial exams"
                  : "None pending"
              }
              status={activeBacklogs > 0 ? "warning" : undefined}
              icon={activeBacklogs > 0 ? AlertTriangle : undefined}
            />
          </div>

          {grades.regular?.length > 0 ? (
            <section className="overflow-hidden rounded-lg border border-navy-100 bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 px-4 py-3 sm:px-5">
                <h3 className={portalSectionTitleClass}>Regular results</h3>
                <Button
                  variant="outline"
                  size="compact"
                  onClick={() => downloadReport("REGULAR")}
                >
                  <Download size={16} aria-hidden />
                  Download PDF
                </Button>
              </div>
              <RecordList>
                {toRows(grades.regular, "regular").map((row) => (
                  <RecordRow
                    key={row.id}
                    title={row.subject}
                    sub={`${Number(row.credits).toFixed(1)} credits${row.code ? ` · ${row.code}` : ""}`}
                    value={row.grade}
                    tone={row.grade === "R" ? "error" : undefined}
                  />
                ))}
              </RecordList>
              <div className="hidden sm:block">
                <Table
                  tone="navy"
                  columns={gradeColumns}
                  rows={toRows(grades.regular, "regular")}
                  getRowId={(row) => row.id}
                />
              </div>
            </section>
          ) : null}

          {grades.remedial?.length > 0 ? (
            <section className="overflow-hidden rounded-lg border border-navy-100 bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 px-4 py-3 sm:px-5">
                <h3 className={portalSectionTitleClass}>Remedial results</h3>
                <Button
                  variant="outline"
                  size="compact"
                  onClick={() => downloadReport("REMEDIAL")}
                >
                  <Download size={16} aria-hidden />
                  Download remedial PDF
                </Button>
              </div>
              <RecordList>
                {toRows(grades.remedial, "remedial").map((row) => (
                  <RecordRow
                    key={row.id}
                    title={row.subject}
                    sub={`${Number(row.credits).toFixed(1)} credits${row.code ? ` · ${row.code}` : ""}`}
                    value={row.grade}
                    tone={row.grade === "R" ? "error" : undefined}
                  />
                ))}
              </RecordList>
              <div className="hidden sm:block">
                <Table
                  tone="navy"
                  columns={gradeColumns}
                  rows={toRows(grades.remedial, "remedial")}
                  getRowId={(row) => row.id}
                />
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
