import { useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { adminCardClass, adminInputClass, adminLabelClass, adminTextareaClass } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/cn";
import { ConfirmDialog } from "./database/ConfirmDialog";
import { isSiteDate, missingAddresses } from "./websiteEntries";

type Link = { label?: string; url?: string | null };
type Entry = { title?: string; date?: string; links?: Link[]; [key: string]: unknown };

export function WebsiteEntryList({
  entries,
  onChange,
}: {
  entries: Entry[];
  onChange: (next: Entry[]) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [removing, setRemoving] = useState<number | null>(null);
  const needle = query.trim().toLowerCase();
  const shown = entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry, index }) => !needle || index === open || `${entry.title ?? ""} ${entry.date ?? ""}`.toLowerCase().includes(needle));

  const update = (index: number, patch: Partial<Entry>) =>
    onChange(entries.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)));

  function add() {
    setQuery("");
    setOpen(0);
    onChange([{ title: "", date: "", links: [{ label: "", url: "" }] }, ...entries]);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          className={cn(adminInputClass, "min-w-0 flex-1")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by title or date"
          aria-label="Search entries"
        />
        <Button type="button" onClick={add}>
          <Plus size={16} aria-hidden /> Add entry
        </Button>
      </div>
      <p className="text-caption text-text-2">
        {needle ? `${shown.length} of ${entries.length}` : entries.length} {entries.length === 1 ? "entry" : "entries"}
      </p>

      {shown.map(({ entry, index }) => {
        const expanded = open === index;
        const links = entry.links ?? [];
        const missing = missingAddresses(links);
        const date = entry.date ?? "";
        return (
          <article key={index} className={cn(adminCardClass, "overflow-hidden")}>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpen(expanded ? null : index)}
              className="flex min-h-11 w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-2"
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-body font-medium text-head">{entry.title || "Untitled entry"}</span>
                <span className="mt-1 block text-caption text-text-2">
                  {date || "No date"} · {links.length} {links.length === 1 ? "link" : "links"}
                  {missing > 0 ? <span className="text-error"> · {missing} without an address</span> : null}
                </span>
              </span>
              <ChevronDown size={18} aria-hidden className={cn("mt-1 shrink-0 text-text-3", expanded && "rotate-180")} />
            </button>

            {expanded ? (
              <div className="space-y-4 border-t border-border p-4">
                <label className="block">
                  <span className={adminLabelClass}>Title</span>
                  <textarea
                    className={adminTextareaClass}
                    rows={3}
                    value={entry.title ?? ""}
                    onChange={(event) => update(index, { title: event.target.value })}
                  />
                </label>
                <label className="block sm:max-w-xs">
                  <span className={adminLabelClass}>Date</span>
                  <input
                    className={adminInputClass}
                    value={date}
                    placeholder="DD-MM-YYYY"
                    onChange={(event) => update(index, { date: event.target.value })}
                  />
                  {date && !isSiteDate(date) ? (
                    <span className="mt-1 block text-caption text-text-2">Use DD-MM-YYYY, like 02-02-2026.</span>
                  ) : null}
                </label>

                <fieldset className="space-y-2">
                  <legend className={adminLabelClass}>Links</legend>
                  {links.map((link, linkIndex) => {
                    const setLink = (patch: Link) =>
                      update(index, { links: links.map((item, i) => (i === linkIndex ? { ...item, ...patch } : item)) });
                    return (
                      <div key={linkIndex} className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 p-3">
                        <div className="grid min-w-0 flex-1 gap-2 md:grid-cols-[1fr_2fr]">
                          <input
                            className={adminInputClass}
                            value={link.label ?? ""}
                            placeholder="Link text"
                            aria-label={`Link ${linkIndex + 1} text`}
                            onChange={(event) => setLink({ label: event.target.value })}
                          />
                          <input
                            className={cn(adminInputClass, "font-mono text-small")}
                            value={link.url ?? ""}
                            placeholder="PDF or page address"
                            aria-label={`Link ${linkIndex + 1} address`}
                            onChange={(event) => setLink({ url: event.target.value || null })}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove link ${linkIndex + 1}`}
                          onClick={() => update(index, { links: links.filter((_, i) => i !== linkIndex) })}
                        >
                          <Trash2 size={16} aria-hidden />
                        </Button>
                      </div>
                    );
                  })}
                  <Button type="button" variant="outline" size="compact" onClick={() => update(index, { links: [...links, { label: "", url: "" }] })}>
                    <Plus size={14} aria-hidden /> Add link
                  </Button>
                </fieldset>

                <div className="flex justify-end border-t border-border pt-3">
                  <Button type="button" variant="ghost" size="compact" onClick={() => setRemoving(index)}>
                    <Trash2 size={14} aria-hidden /> Delete entry
                  </Button>
                </div>
              </div>
            ) : null}
          </article>
        );
      })}
      {shown.length === 0 ? (
        <p className="py-6 text-center text-small text-text-2">
          {needle ? "No entry matches the search." : "Nothing here yet. Add the first entry."}
        </p>
      ) : null}

      {removing !== null ? (
        <ConfirmDialog
          title="Delete this entry?"
          body={`"${entries[removing]?.title || "Untitled entry"}" is removed from the website when you publish.`}
          confirmLabel="Delete entry"
          onConfirm={() => {
            onChange(entries.filter((_, i) => i !== removing));
            setOpen(null);
            setRemoving(null);
          }}
          onClose={() => setRemoving(null)}
        />
      ) : null}
    </div>
  );
}
