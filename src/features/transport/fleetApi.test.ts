import { campusHttpClient } from "@/lib/httpClient";
import { getFleetDashboard, listExpenses, createFuel } from "./fleetApi";

vi.mock("@/lib/httpClient", () => ({
  campusHttpClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  extractApiErrorMessage: (e: unknown) => (e instanceof Error ? e.message : "error"),
}));

const http = campusHttpClient as unknown as { get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn> };

afterEach(() => vi.clearAllMocks());

describe("fleet api", () => {
  it("sends only the dashboard filters that are set", async () => {
    http.get.mockResolvedValue({ data: { vehicles: [] } });
    await getFleetDashboard({ from: "2026-01-01", to: "2026-01-31", routeId: "", fuelType: "Diesel", busId: undefined });
    expect(http.get).toHaveBeenCalledWith("/api/fleet/dashboard", { params: { from: "2026-01-01", to: "2026-01-31", fuelType: "Diesel" } });
  });

  it("filters the expense list by vehicle", async () => {
    http.get.mockResolvedValue({ data: [] });
    await listExpenses({ busId: "b1" });
    expect(http.get).toHaveBeenCalledWith("/api/vehicle-expenses", { params: { busId: "b1" } });
  });

  it("posts a fuel entry to the fuel endpoint and surfaces server errors", async () => {
    http.post.mockRejectedValueOnce(new Error("An identical fuel entry already exists"));
    await expect(createFuel({ busId: "b1", date: "2026-01-01", litres: 10, totalCost: 900, fullTank: true, paymentMode: "Cash" })).rejects.toThrow("identical fuel entry");
    expect(http.post).toHaveBeenCalledWith("/api/fuel-entries", expect.objectContaining({ busId: "b1", litres: 10 }));
  });
});
