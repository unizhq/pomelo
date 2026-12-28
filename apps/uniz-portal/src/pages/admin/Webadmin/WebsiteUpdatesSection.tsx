/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Home,
  BookOpen,
  Info,
  Users,
  Bell,
  Search,
  LayoutGrid,
} from "lucide-react";
import { toast } from "@/utils/toast-ref";
import { Skeleton } from "@/components/ui/Skeleton";
import { LANDING_API_URL } from "../../../api/endpoints";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs } from "@/components/ui/tabs";
import { WebsitePublishBar } from "@/components/admin/WebsitePublishBar";
import {
  adminCardClass,
  adminLabelClass,
  adminGhostButtonClass,
  adminInputClass,
} from "../../../components/admin/admin-ui";
import { cn } from "../../../utils/cn";
import { DeptStaffEditor } from "./DeptStaffEditor";
import { WebsiteLiveEditor } from "./WebsiteLiveEditor";
import { uploadImage } from "../../../api/uploadImage";
import { WebsiteEditorLink } from "./WebsiteEditorLink";
import { ConfirmDialog } from "./database/ConfirmDialog";

const PAGE_LABELS: Record<string, string> = {
  aboutrgukt: "About RGUKT",
  campuslife: "Campus Life",
  edusys: "Education System",
  govcouncil: "Governing Council",
  rtiinfo: "RTI Information",
  scst: "SC/ST Cell",
  AcademicPrograms: "Academic Programs",
  AcademicCalender: "Academic Calendar",
  AcademicRegulations: "Academic Regulations",
  curicula: "Curricula",
  careers: "Careers",
  news_updates: "News Updates",
  tenders: "Tenders",
};

const formatPageLabel = (page: string) =>
  PAGE_LABELS[page] ||
  page.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");

const SECTIONS = [
  {
    id: "home",
    label: "Home",
    description: "Hero, highlights, and primary landing metrics.",
    icon: Home,
    endpoint: "/api/home/",
    pages: null,
  },
  {
    id: "institute",
    label: "Institute",
    description: "Campus life, governance, and university history.",
    icon: Info,
    endpoint: "/api/institute/",
    pages: [
      "aboutrgukt",
      "campuslife",
      "edusys",
      "govcouncil",
      "rtiinfo",
      "scst",
    ],
  },
  {
    id: "academics",
    label: "Academics",
    description: "Regulations, calendars, curricula, and programs.",
    icon: BookOpen,
    endpoint: "/api/academics/",
    pages: [
      "AcademicPrograms",
      "AcademicCalender",
      "AcademicRegulations",
      "curicula",
    ],
  },
  {
    id: "departments",
    label: "Dept Staff",
    description: "Faculty directories across all branches.",
    icon: Users,
    endpoint: "/api/departments/",
    pages: [
      "BIOLOGY",
      "CHEMISTRY",
      "CIVIL",
      "CSE",
      "ECE",
      "EEE",
      "ENGLISH",
      "IT",
      "LIB",
      "MANAGEMENT",
      "MATHEMATICS",
      "ME",
      "PED",
      "PHYSICS",
      "TELUGU",
      "YOGA",
    ],
  },
  {
    id: "notifications",
    label: "Notifications",
    description: "News, careers, and official tenders.",
    icon: Bell,
    endpoint: "/api/notifications/",
    pages: ["careers", "news_updates", "tenders"],
  },
];

const contentVariants = {
  initial: { opacity: 0, y: 12 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
  },
  exit: { opacity: 0, y: -8, transition: { duration: 0.18 } },
};

const getAuthToken = () => {
  const rawToken = localStorage.getItem("admin_token");
  if (!rawToken) return "";
  try {
    return JSON.parse(rawToken);
  } catch {
    return rawToken;
  }
};

export default function WebsiteUpdatesSection() {
  const [activeSectionId, setActiveSectionId] = useState("home");
  const [activePage, setActivePage] = useState<string | null>(null);
  const [pageSearch, setPageSearch] = useState("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [contentVersion, setContentVersion] = useState(0);
  const savedSnapshotRef = useRef<string>("");
  const [leaving, setLeaving] = useState<(() => void) | null>(null);

  const activeSection = SECTIONS.find((s) => s.id === activeSectionId)!;
  const isDeptStaff = activeSectionId === "departments";

  const filteredPages = useMemo(() => {
    if (!activeSection.pages) return [];
    const q = pageSearch.trim().toLowerCase();
    if (!q) return activeSection.pages;
    return activeSection.pages.filter(
      (p) =>
        p.toLowerCase().includes(q) ||
        formatPageLabel(p).toLowerCase().includes(q),
    );
  }, [activeSection.pages, pageSearch]);

  useEffect(() => {
    setData(null);
    setPageSearch("");
    setContentVersion((v) => v + 1);
    if (activeSection.pages?.length) {
      setActivePage(activeSection.pages[0]);
    } else {
      setActivePage(null);
    }
  }, [activeSectionId]);

  useEffect(() => {
    setContentVersion((v) => v + 1);
  }, [activePage]);

  const fetchData = useCallback(async () => {
    const isReady =
      (activeSection.pages === null && activePage === null) ||
      (activeSection.pages !== null &&
        activePage !== null &&
        activeSection.pages.includes(activePage));

    if (!isReady) return;

    setLoading(true);
    try {
      const base = activeSection.endpoint;
      let url = `${LANDING_API_URL}${base.endsWith("/") ? base : base + "/"}`;
      if (activeSectionId === "notifications" && activePage) {
        url += `?type=${activePage}`;
      } else if (activePage) {
        url += activePage;
      }
      url += (url.includes("?") ? "&" : "?") + "v=" + Date.now();
      const res = await fetch(url.replace(/([^:]\/)\/+/g, "$1"));
      if (!res.ok) throw new Error("Failed to fetch data");
      const json = await res.json();
      setData(json);
      savedSnapshotRef.current = JSON.stringify(json);
    } catch (err: any) {
      toast.error(err.message || "Connection refused");
      setData(null);
      savedSnapshotRef.current = "";
    } finally {
      setLoading(false);
    }
  }, [activeSection, activeSectionId, activePage]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const isDirty = !!data && JSON.stringify(data) !== savedSnapshotRef.current;

  const handleCloudinaryUpload = async (file: File): Promise<string | null> => {
    try {
      return await uploadImage(file, "website");
    } catch {
      toast.error("Image upload failed");
      return null;
    }
  };

  const handleSave = useCallback(
    async () => {
      if (!data || saving) return;
      setSaving(true);
      try {
        const token = getAuthToken();
        const base = activeSection.endpoint;
        let url = `${LANDING_API_URL}${base.endsWith("/") ? base : base + "/"}`;
        if (activeSectionId === "notifications" && activePage) {
          url += `?type=${activePage}`;
        } else if (activePage) {
          url += activePage;
        }
        url += (url.includes("?") ? "&" : "?") + "v=" + Date.now();

        const res = await fetch(url.replace(/([^:]\/)\/+/g, "$1"), {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(data),
        });

        if (!res.ok) throw new Error("Save failed");
        const saved = await res.json().catch(() => data);
        setData(saved);
        savedSnapshotRef.current = JSON.stringify(saved);
        toast.success("Published to the website");
      } catch (err: any) {
        toast.error(err.message || "Server error occurred");
      } finally {
        setSaving(false);
      }
    },
    [activePage, activeSection.endpoint, activeSectionId, data, saving],
  );

  // Nothing reaches the public site until Publish, so warn before losing edits.
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const guard = (action: () => void) => {
    if (isDirty) setLeaving(() => action);
    else action();
  };

  const updateNestedData = (path: string[], value: any) => {
    setData((prev: any) => {
      if (!prev) return prev;
      const root = Array.isArray(prev) ? [...prev] : { ...prev };
      let current = root;
      for (let i = 0; i < path.length - 1; i++) {
        const key = path[i];
        current[key] = Array.isArray(current[key])
          ? [...current[key]]
          : { ...current[key] };
        current = current[key];
      }
      current[path[path.length - 1]] = value;
      return root;
    });
  };

  const deleteArrayItem = (path: string[], index: number) => {
    setData((prev: any) => {
      if (!prev) return prev;
      const newData = JSON.parse(JSON.stringify(prev));
      let current: any = newData;
      for (let i = 0; i < path.length; i++) {
        if (current == null) return prev;
        current = current[path[i]];
      }
      if (!Array.isArray(current)) return prev;
      current.splice(index, 1);
      return newData;
    });
  };

  const addArrayItem = (path: string[], template: any) => {
    setData((prev: any) => {
      if (!prev) return prev;
      const newData = JSON.parse(JSON.stringify(prev));
      let current: any = newData;
      for (let i = 0; i < path.length; i++) {
        if (current == null) return prev;
        current = current[path[i]];
      }
      if (!Array.isArray(current)) return prev;
      current.push(JSON.parse(JSON.stringify(template)));
      return newData;
    });
  };

  const pageLabel = activePage
    ? formatPageLabel(activePage)
    : activeSection.label;

  const liveUrl = `https://rguktong.in/${activeSectionId === "home" ? "" : `${activeSectionId}/${activePage ?? ""}`}`;

  const SkeletonLoader = () => (
    <div className="space-y-5">
      {[1, 2, 3].map((i) => (
        <div key={i} className={cn(adminCardClass, "p-6 space-y-3")}>
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col bg-surface min-[821px]:h-[calc(100vh-140px)] min-[821px]:overflow-hidden">
      <div className="px-6 md:px-8 pt-6 pb-4 shrink-0">
        <PageHeader
          title="Website content"
          meta="Edit the public RGUKT website. Changes go live when you publish."
        />
        <WebsiteEditorLink />
        <Tabs
          label="Website sections"
          value={activeSectionId}
          onChange={(id: string) => guard(() => setActiveSectionId(id))}
          tabs={SECTIONS.map((section) => ({ id: section.id, label: section.label }))}
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col border-t border-border min-[821px]:flex-row">
        {activeSection.pages && sidebarOpen && (
        <aside
          className="flex w-full shrink-0 flex-col border-border bg-surface min-[821px]:w-[280px] min-[821px]:border-r"
        >
          {activeSection.pages && (
            <div className="flex flex-col space-y-3 border-b border-border p-4 min-[821px]:min-h-0 min-[821px]:flex-1 min-[821px]:border-b-0">
              <p className={cn(adminLabelClass, "px-1")}>
                {activeSectionId === "departments" ? "Department" : "Page"}
              </p>
              {activeSection.pages.length > 6 && (
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-text-3"
                  />
                  <input
                    type="text"
                    value={pageSearch}
                    onChange={(e) => setPageSearch(e.target.value)}
                    placeholder="Filter…"
                    className={cn(adminInputClass, "pl-9 h-9 text-[12px]")}
                  />
                </div>
              )}
              <div className="custom-sidebar-scroll flex gap-1 overflow-x-auto min-[821px]:block min-[821px]:flex-1 min-[821px]:space-y-1 min-[821px]:overflow-y-auto">
                {filteredPages.map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => page !== activePage && guard(() => setActivePage(page))}
                    title={formatPageLabel(page)}
                    className={cn(
                      "min-h-11 shrink-0 whitespace-nowrap text-left min-[821px]:w-full min-[821px]:truncate px-3 py-2 rounded-lg text-small font-medium transition-[color,background-color,border-color,opacity,transform,box-shadow] duration-150",
                      activePage === page
                        ? "bg-surface-2 text-text"
                        : "text-text-2 hover:bg-surface-2 hover:text-text",
                    )}
                  >
                    {formatPageLabel(page)}
                  </button>
                ))}
                {filteredPages.length === 0 && (
                  <p className="text-caption text-text-3 px-2 py-4 text-center">
                    No matches
                  </p>
                )}
              </div>
            </div>
          )}
        </aside>
        )}

        <main className="flex min-w-0 flex-1 flex-col bg-surface">
          <header className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-4 py-3 sm:px-5">
            {activeSection.pages ? (
              <button
                type="button"
                onClick={() => setSidebarOpen((o) => !o)}
                className={cn(adminGhostButtonClass, "w-11 shrink-0 px-0 min-[821px]:hidden")}
                aria-label={sidebarOpen ? "Hide page list" : "Show page list"}
              >
                <LayoutGrid size={16} />
              </button>
            ) : null}
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-serif text-[22px] font-normal leading-7 text-head">{pageLabel}</h2>
              <p className="truncate text-caption text-text-2">{activeSection.description}</p>
            </div>
            <a
              aria-label="View page on the website"
              href={liveUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-small font-medium text-head hover:underline"
            >
              <ExternalLink size={16} aria-hidden /> <span className="hidden sm:inline">View page</span>
            </a>
            <button
              type="button"
              onClick={() => guard(() => void fetchData())}
              className={cn(adminGhostButtonClass, "w-11 px-0")}
              aria-label="Reload from the website"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto custom-sidebar-scroll">
            <div className={cn("mx-auto px-5 py-8", "max-w-5xl")}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${activeSectionId}-${activePage ?? "root"}-${contentVersion}`}
                  variants={contentVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                >
                  {loading ? (
                    <SkeletonLoader />
                  ) : !data ? (
                    <EmptyState
                      tone="error"
                      icon={AlertTriangle}
                      title="Could not load content"
                      body={`Ensure the gateway and landing CMS are running. API: ${LANDING_API_URL}`}
                      action={
                        <Button type="button" variant="outline" onClick={fetchData}>
                          <RefreshCw size={14} /> Retry
                        </Button>
                      }
                    />
                  ) : isDeptStaff && activePage ? (
                    <DeptStaffEditor
                      data={data}
                      deptCode={activePage}
                      onChange={setData}
                      onRefresh={fetchData}
                      onUpload={handleCloudinaryUpload}
                    />
                  ) : (
                    <WebsiteLiveEditor
                      sectionId={activeSectionId}
                      pageKey={activePage}
                      data={data}
                      updateList={setData}
                      updateNestedData={updateNestedData}
                      addArrayItem={addArrayItem}
                      deleteArrayItem={deleteArrayItem}
                      onUpload={handleCloudinaryUpload}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </main>
      </div>

      <WebsitePublishBar
        visible={(isDirty || saving) && !loading}
        saving={saving}
        subtitle={saving ? "Saving to the website…" : `${pageLabel} has changes that are not on the website yet`}
        onDiscard={() => void fetchData()}
        onPublish={() => void handleSave()}
      />
      {leaving ? (
        <ConfirmDialog
          title="Discard unpublished changes?"
          body={`Your changes to ${pageLabel} have not been published and will be lost.`}
          confirmLabel="Discard changes"
          onConfirm={() => {
            savedSnapshotRef.current = JSON.stringify(data);
            leaving();
            setLeaving(null);
          }}
          onClose={() => setLeaving(null)}
        />
      ) : null}
    </div>
  );
}
