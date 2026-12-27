import { apiClient } from "./apiClient";
import { GET_GRIEVANCES_LIST } from "./endpoints";

const PAGE_SIZE = 100;

/**
 * The list endpoint is paged (20 by default). Search, category tabs and totals
 * run in the browser, so they need every page.
 */
export async function fetchAllGrievances<T extends { id: string }>(): Promise<T[]> {
  const byId = new Map<string, T>();
  for (let page = 1; ; page += 1) {
    const rows = await apiClient<T[]>(GET_GRIEVANCES_LIST, {
      method: "GET",
      params: { page, limit: PAGE_SIZE },
    });
    if (!Array.isArray(rows)) throw new Error("Could not load grievances");
    // A submission made while paging shifts rows onto the next page.
    for (const row of rows) byId.set(row.id, row);
    if (rows.length < PAGE_SIZE) return [...byId.values()];
  }
}
