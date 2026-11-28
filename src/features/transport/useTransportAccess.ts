import { useAuthStore } from "@/store/authStore";

export interface TransportAccess {
  /** The office view: routes, buses, drivers, assignments, live tracking and setup. */
  office: boolean;
  /** May share a trip from this device (the driver's own bus). */
  drive: boolean;
  /** See vehicle income, expenses, fuel cost and per-km figures. */
  viewFinancials: boolean;
  /** Record fuel, expenses and income, and upload receipts. */
  addFinancials: boolean;
  /** Change or delete financial records and allocate income. */
  editFinancials: boolean;
  /** Approve or reject expenses entered by others. */
  approveExpenses: boolean;
  /** See maintenance history, schedules and vehicle documents. */
  viewMaintenance: boolean;
  manageMaintenance: boolean;
  manageSchedules: boolean;
  manageDocuments: boolean;
  configureAlerts: boolean;
  manageSettings: boolean;
}

/**
 * What the signed-in user may do in Transport, from the staff actions in their session. A session from before staff
 * actions existed (no "Staff.Managed" marker) is judged by the module alone, as the server does, so nothing changes
 * until the user next signs in.
 */
export function useTransportAccess(): TransportAccess {
  const permissions = useAuthStore((s) => s.modulePermissions);
  if (!permissions?.transport) return { office: false, drive: false, viewFinancials: false, addFinancials: false, editFinancials: false, approveExpenses: false, viewMaintenance: false, manageMaintenance: false, manageSchedules: false, manageDocuments: false, configureAlerts: false, manageSettings: false };
  const managed = Boolean(permissions["Staff.Managed"]);
  const can = (action: string) => (managed ? Boolean(permissions[action]) : true);
  return {
    office: can("Transport.Manage"),
    drive: can("Transport.DriveTrip"),
    viewFinancials: can("Transport.ViewFinancials"),
    addFinancials: can("Transport.AddFinancials"),
    editFinancials: can("Transport.EditFinancials"),
    approveExpenses: can("Transport.ApproveExpenses"),
    viewMaintenance: can("Transport.ViewMaintenance"),
    manageMaintenance: can("Transport.ManageMaintenance"),
    manageSchedules: can("Transport.ManageSchedules"),
    manageDocuments: can("Transport.ManageDocuments"),
    configureAlerts: can("Transport.ConfigureAlerts"),
    manageSettings: can("Transport.ManageSettings"),
  };
}
