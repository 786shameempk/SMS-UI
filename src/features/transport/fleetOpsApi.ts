import { campusHttpClient, extractApiErrorMessage } from "@/lib/httpClient";
import type { PaymentMode } from "./fleetApi";

export type MaintenanceType = "Preventive" | "Corrective" | "Inspection" | "Accident";
export type DocumentType = "Insurance" | "RegistrationCertificate" | "Puc" | "Fitness" | "Permit" | "RoadTax" | "Other";
export type Lifecycle = "Available" | "Assigned" | "InOperation" | "UnderMaintenance" | "TemporarilyUnavailable" | "AccidentRepair" | "Retired";
export type CrewRole = "Driver" | "Attendant";
export type DueState = "OnTrack" | "DueSoon" | "Overdue";
export type DocStatus = "NoExpiry" | "Valid" | "ExpiringSoon" | "Expired";

export const MAINTENANCE_TYPES: MaintenanceType[] = ["Preventive", "Corrective", "Inspection", "Accident"];
export const DOCUMENT_TYPES: DocumentType[] = ["Insurance", "RegistrationCertificate", "Puc", "Fitness", "Permit", "RoadTax", "Other"];
export const LIFECYCLES: Lifecycle[] = ["Available", "Assigned", "InOperation", "UnderMaintenance", "TemporarilyUnavailable", "AccidentRepair", "Retired"];

export interface MaintenanceRecord {
  id: string; busId: string; busReg: string; scheduleId: string | null; date: string; type: MaintenanceType; title: string; description: string | null;
  odometerKm: number | null; cost: number; vendor: string | null; paymentMode: PaymentMode; receiptKey: string | null;
}
export interface MaintenanceInput {
  busId: string; scheduleId?: string | null; date: string; type: MaintenanceType; title: string; description?: string; odometerKm?: number | null;
  cost: number; vendor?: string; paymentMode: PaymentMode; receiptKey?: string | null;
}
export interface Schedule {
  id: string; busId: string; busReg: string; name: string; intervalDays: number | null; intervalKm: number | null; lastDoneDate: string | null; lastDoneKm: number | null;
  nextDueDate: string | null; nextDueKm: number | null; active: boolean; notes: string | null; state: DueState; daysRemaining: number | null; kmRemaining: number | null; reason: string;
}
export interface ScheduleInput {
  busId: string; name: string; intervalDays?: number | null; intervalKm?: number | null; lastDoneDate?: string | null; lastDoneKm?: number | null;
  nextDueDate?: string | null; nextDueKm?: number | null; active: boolean; notes?: string;
}
export interface VehicleDocument {
  id: string; busId: string; busReg: string; type: DocumentType; number: string | null; issuer: string | null; issueDate: string | null; expiryDate: string | null;
  fileKey: string | null; notes: string | null; status: DocStatus; daysToExpiry: number | null;
}
export interface DocumentInput {
  busId: string; type: DocumentType; number?: string; issuer?: string; issueDate?: string | null; expiryDate?: string | null; fileKey?: string | null; notes?: string;
}
export interface CrewAssignment { id: string; busId: string; busReg: string; role: CrewRole; staffId: string; fromDate: string; toDate: string | null; notes: string | null }
export interface StatusHistory { id: string; from: Lifecycle; to: Lifecycle; reason: string | null; changedBy: string | null; changedAt: string }
export interface Assignability { allowed: boolean; blockers: { code: string; message: string }[] }
export interface FleetSettings { blockOnExpiredDocuments: boolean; blockOnExpiredLicence: boolean; criticalDocuments: DocumentType[]; dueSoonDays: number; dueSoonKm: number }
export interface ComplianceItem { kind: string; subject: string; busId: string; busReg: string; name: string; dueDate: string | null; daysRemaining: number | null; state: string }

async function unwrap<T>(request: Promise<{ data: T }>): Promise<T> {
  try {
    return (await request).data;
  } catch (err) {
    throw new Error(extractApiErrorMessage(err));
  }
}
const clean = <T extends object>(p: T) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== "" && v !== null && v !== false));

export const listMaintenance = (p: { busId?: string; from?: string; to?: string } = {}) => unwrap(campusHttpClient.get<MaintenanceRecord[]>("/api/maintenance-records", { params: clean(p) }));
export const createMaintenance = (v: MaintenanceInput) => unwrap(campusHttpClient.post<MaintenanceRecord>("/api/maintenance-records", v));
export const deleteMaintenance = (id: string) => unwrap(campusHttpClient.delete(`/api/maintenance-records/${id}`));

export const listSchedules = (p: { busId?: string; dueOnly?: boolean } = {}) => unwrap(campusHttpClient.get<Schedule[]>("/api/maintenance-schedules", { params: clean(p) }));
export const createSchedule = (v: ScheduleInput) => unwrap(campusHttpClient.post<Schedule>("/api/maintenance-schedules", v));
export const updateSchedule = (id: string, v: ScheduleInput) => unwrap(campusHttpClient.put<Schedule>(`/api/maintenance-schedules/${id}`, v));
export const deleteSchedule = (id: string) => unwrap(campusHttpClient.delete(`/api/maintenance-schedules/${id}`));
export const completeSchedule = (id: string, v: { date: string; odometerKm?: number | null; cost: number; vendor?: string; paymentMode: PaymentMode; description?: string; receiptKey?: string | null }) =>
  unwrap(campusHttpClient.post<MaintenanceRecord>(`/api/maintenance-schedules/${id}/complete`, v));

export const listDocuments = (busId?: string) => unwrap(campusHttpClient.get<VehicleDocument[]>("/api/vehicle-documents", { params: clean({ busId }) }));
export const createDocument = (v: DocumentInput) => unwrap(campusHttpClient.post<VehicleDocument>("/api/vehicle-documents", v));
export const updateDocument = (id: string, v: DocumentInput) => unwrap(campusHttpClient.put<VehicleDocument>(`/api/vehicle-documents/${id}`, v));
export const deleteDocument = (id: string) => unwrap(campusHttpClient.delete(`/api/vehicle-documents/${id}`));
export async function uploadDocumentFile(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  return (await unwrap(campusHttpClient.post<{ key: string }>("/api/vehicle-documents/upload", form))).key;
}

export const getCompliance = () => unwrap(campusHttpClient.get<ComplianceItem[]>("/api/fleet/compliance"));

export const getCrewHistory = (busId: string) => unwrap(campusHttpClient.get<CrewAssignment[]>(`/api/vehicles/${busId}/crew`));
export const assignCrew = (busId: string, v: { role: CrewRole; staffId: string; fromDate?: string; notes?: string }) => unwrap(campusHttpClient.post<CrewAssignment>(`/api/vehicles/${busId}/crew`, v));
export const endCrewAssignment = (id: string) => unwrap(campusHttpClient.post<CrewAssignment>(`/api/crew-assignments/${id}/end`));

export const getStatusHistory = (busId: string) => unwrap(campusHttpClient.get<StatusHistory[]>(`/api/vehicles/${busId}/status-history`));
export const getAssignability = (busId: string) => unwrap(campusHttpClient.get<Assignability>(`/api/vehicles/${busId}/assignability`));
export const changeStatus = (busId: string, to: Lifecycle, reason?: string) => unwrap(campusHttpClient.post<{ lifecycle: Lifecycle }>(`/api/vehicles/${busId}/status`, { to, reason }));

export const getFleetSettings = () => unwrap(campusHttpClient.get<FleetSettings>("/api/fleet/settings"));
export const updateFleetSettings = (v: FleetSettings) => unwrap(campusHttpClient.put<FleetSettings>("/api/fleet/settings", v));

// ── Alerts (Phase 3) ──────────────────────────────────────────────────────

export type AlertType = "MaintenanceDue" | "DocumentExpiry" | "LicenceExpiry";
export type OverdueFrequency = "Daily" | "Weekly" | "Once";
export type AlertDeliveryStatus = "Pending" | "Sent" | "Failed" | "Skipped";
export const ALERT_TYPES: AlertType[] = ["MaintenanceDue", "DocumentExpiry", "LicenceExpiry"];

export interface AlertRule {
  type: AlertType;
  enabled: boolean;
  thresholdDays: number[];
  notifyOverdue: boolean;
  overdueFrequency: OverdueFrequency;
  recipientStaffIds: string[];
  notifyAssignedDriver: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
}
export interface AlertLogEntry {
  id: string; type: AlertType; busId: string | null; busReg: string | null; title: string; message: string; dueDate: string | null; thresholdKey: string;
  recipientStaffId: string; channel: "Email" | "Push"; status: AlertDeliveryStatus; attempts: number; error: string | null; createdAt: string; sentAt: string | null;
}

export const getAlertRules = () => unwrap(campusHttpClient.get<AlertRule[]>("/api/fleet/alert-rules"));
export const saveAlertRule = (rule: AlertRule) => unwrap(campusHttpClient.put<AlertRule>("/api/fleet/alert-rules", rule));
export const getAlertHistory = (p: { type?: AlertType; status?: AlertDeliveryStatus } = {}) => unwrap(campusHttpClient.get<AlertLogEntry[]>("/api/fleet/alerts", { params: clean(p) }));
export const runAlertScan = () => unwrap(campusHttpClient.post<{ created: number; sent: number; failed: number; skipped: number; duplicates: number }>("/api/fleet/alerts/run"));
