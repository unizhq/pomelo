import { useState } from "react";
import { createPortal } from "react-dom";
import { adminInputClass, adminLabelClass, adminModalShellClass, adminModalTitleClass } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import type { ColumnInfo } from "./databaseApi";

export function BulkEditDialog({
  columns,
  count,
  busy,
  onApply,
  onClose,
}: {
  columns: ColumnInfo[];
  count: number;
  busy: boolean;
  onApply: (column: string, value: unknown) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(columns[0]?.name ?? "");
  const [value, setValue] = useState("");
  const [empty, setEmpty] = useState(false);
  const column = columns.find((item) => item.name === name);
  const choices = column?.input === "boolean" ? ["true", "false"] : (column?.enumValues ?? null);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" className="absolute inset-0 bg-overlay" aria-label="Close" onClick={onClose} />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="db-bulk-title"
        className={`${adminModalShellClass} relative z-10 w-full max-w-md space-y-4 p-6`}
        onSubmit={(event) => {
          event.preventDefault();
          onApply(name, empty ? null : value);
        }}
      >
        <h2 id="db-bulk-title" className={adminModalTitleClass}>
          Set a value on {count} {count === 1 ? "record" : "records"}
        </h2>
        <label className="block">
          <span className={adminLabelClass}>Column</span>
          <select
            className={adminInputClass}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setValue("");
              setEmpty(false);
            }}
          >
            {columns.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={adminLabelClass}>New value</span>
          {choices ? (
            <select className={adminInputClass} value={value} disabled={empty} required={!empty} onChange={(event) => setValue(event.target.value)}>
              <option value="">Choose a value</option>
              {choices.map((choice) => (
                <option key={choice} value={choice}>
                  {choice}
                </option>
              ))}
            </select>
          ) : (
            <input className={adminInputClass} value={value} disabled={empty} onChange={(event) => setValue(event.target.value)} />
          )}
        </label>
        {column?.nullable ? (
          <label className="flex min-h-11 items-center gap-2 text-small text-text">
            <input type="checkbox" checked={empty} onChange={(event) => setEmpty(event.target.checked)} />
            Set to NULL
          </label>
        ) : null}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="ghost" size="compact" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" size="compact" isLoading={busy} disabled={!name}>
            Update {count} {count === 1 ? "record" : "records"}
          </Button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
