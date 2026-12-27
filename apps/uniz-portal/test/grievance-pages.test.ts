import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/apiClient";
import { fetchAllGrievances } from "../src/api/grievances";

vi.mock("../src/api/apiClient", () => ({ apiClient: vi.fn() }));

const rows = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: String(from + i) }));

describe("fetchAllGrievances", () => {
  beforeEach(() => vi.mocked(apiClient).mockReset());

  it("reads every page and drops repeated rows", async () => {
    vi.mocked(apiClient)
      .mockResolvedValueOnce(rows(0, 100))
      .mockResolvedValueOnce(rows(99, 31));

    expect(await fetchAllGrievances()).toHaveLength(130);
    expect(apiClient).toHaveBeenCalledTimes(2);
  });

  it("fails instead of returning a partial list", async () => {
    vi.mocked(apiClient)
      .mockResolvedValueOnce(rows(0, 100))
      .mockResolvedValueOnce(null);

    await expect(fetchAllGrievances()).rejects.toThrow();
  });
});
