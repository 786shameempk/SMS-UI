import { campusHttpClient } from "@/lib/httpClient";
import { changeStatus, completeSchedule, getAlertHistory, getCompliance, listSchedules, saveAlertRule, type AlertRule } from "./fleetOpsApi";

vi.mock("@/lib/httpClient", () => ({
  campusHttpClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  extractApiErrorMessage: (e: unknown) => (e instanceof Error ? e.message : "error"),
}));

const http = campusHttpClient as unknown as { get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };

afterEach(() => vi.clearAllMocks());

describe("fleet operations api", () => {
  it("asks only for due schedules when dueOnly is set, and never sends false filters", async () => {
    http.get.mockResolvedValue({ data: [] });
    await listSchedules({ busId: "b1", dueOnly: true });
    expect(http.get).toHaveBeenCalledWith("/api/maintenance-schedules", { params: { busId: "b1", dueOnly: true } });
    await listSchedules({ dueOnly: false });
    expect(http.get).toHaveBeenLastCalledWith("/api/maintenance-schedules", { params: {} });
  });

  it("completes a schedule through its own endpoint", async () => {
    http.post.mockResolvedValue({ data: {} });
    await completeSchedule("s1", { date: "2026-06-01", cost: 100, paymentMode: "Cash", odometerKm: 12000 });
    expect(http.post).toHaveBeenCalledWith("/api/maintenance-schedules/s1/complete", expect.objectContaining({ cost: 100, odometerKm: 12000 }));
  });

  it("changes a vehicle's status with its reason and surfaces a refusal", async () => {
    http.post.mockRejectedValueOnce(new Error("Cannot put the vehicle into service: Insurance expired on 2026-05-01."));
    await expect(changeStatus("b1", "InOperation")).rejects.toThrow("Insurance expired");
    expect(http.post).toHaveBeenCalledWith("/api/vehicles/b1/status", { to: "InOperation", reason: undefined });
  });

  it("saves an alert rule and filters the history", async () => {
    const rule: AlertRule = { type: "DocumentExpiry", enabled: true, thresholdDays: [30, 7, 0], notifyOverdue: true, overdueFrequency: "Daily", recipientStaffIds: ["s1"], notifyAssignedDriver: false, emailEnabled: true, pushEnabled: false };
    http.put.mockResolvedValue({ data: rule });
    expect(await saveAlertRule(rule)).toEqual(rule);
    expect(http.put).toHaveBeenCalledWith("/api/fleet/alert-rules", rule);
    http.get.mockResolvedValue({ data: [] });
    await getAlertHistory({ type: "DocumentExpiry", status: "Failed" });
    expect(http.get).toHaveBeenCalledWith("/api/fleet/alerts", { params: { type: "DocumentExpiry", status: "Failed" } });
    await getCompliance();
    expect(http.get).toHaveBeenLastCalledWith("/api/fleet/compliance");
  });
});
