import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Paperclip, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { LoadingState } from "@/components/ui/states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listStaff } from "@/features/staff/api";
import { formatCurrency, formatDate, formatDateTime, formatNumber } from "@/utils/format";
import { useTransportAccess } from "../../useTransportAccess";
import { PAYMENT_MODES, fetchFleetFile, uploadReceipt, type PaymentMode } from "../../fleetApi";
import {
  DOCUMENT_TYPES, LIFECYCLES, MAINTENANCE_TYPES, assignCrew, changeStatus, completeSchedule, createDocument, createMaintenance, createSchedule, deleteDocument,
  deleteMaintenance, deleteSchedule, endCrewAssignment, getAssignability, getCrewHistory, getStatusHistory, listDocuments, listMaintenance, listSchedules, uploadDocumentFile,
  type CrewRole, type DocumentType, type Lifecycle, type MaintenanceType,
} from "../../fleetOpsApi";

const today = () => new Date().toISOString().slice(0, 10);
const money = (v: number | null | undefined) => (v == null ? "—" : formatCurrency(v));
const toNum = (s: string) => (s.trim() === "" ? null : Number(s));
const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const DUE_VARIANT = { OnTrack: "success", DueSoon: "warning", Overdue: "danger" } as const;
const DOC_VARIANT = { NoExpiry: "neutral", Valid: "success", ExpiringSoon: "warning", Expired: "danger" } as const;

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function FileLink({ fileKey }: { fileKey: string | null }) {
  const { t } = useTranslation("transport");
  if (!fileKey) return null;
  return (
    <button type="button" className="inline-flex items-center gap-1 text-xs text-primary hover:underline" onClick={async () => {
      try { window.open(await fetchFleetFile(fileKey), "_blank", "noopener"); } catch { toast.error(t("Could not open the file")); }
    }}>
      <Paperclip className="h-3 w-3" />{t("File")}
    </button>
  );
}

// ───────────────────── Routes & Assignments (status, crew) ─────────────────────

export function AssignmentsPanel({ busId, lifecycle }: { busId: string; lifecycle: Lifecycle }) {
  const { t } = useTranslation("transport");
  const access = useTransportAccess();
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["transport"] });
  const { data: crew = [], isLoading } = useQuery({ queryKey: ["transport", "crew", busId], queryFn: () => getCrewHistory(busId) });
  const { data: statusHistory = [] } = useQuery({ queryKey: ["transport", "status-history", busId], queryFn: () => getStatusHistory(busId) });
  const { data: assignable } = useQuery({ queryKey: ["transport", "assignability", busId], queryFn: () => getAssignability(busId) });
  const { data: staff = [] } = useQuery({ queryKey: ["staff", "all"], queryFn: () => listStaff() });
  const name = (id: string) => { const s = staff.find((x) => x.id === id); return s ? `${s.firstName} ${s.lastName}` : id.slice(0, 8); };

  const [to, setTo] = useState<Lifecycle>(lifecycle);
  const [reason, setReason] = useState("");
  const [role, setRole] = useState<CrewRole>("Driver");
  const [staffId, setStaffId] = useState("");
  const change = useMutation({ mutationFn: () => changeStatus(busId, to, reason), onSuccess: () => { refresh(); setReason(""); toast.success(t("Status changed")); }, onError: (e) => toast.error(errText(e, t("Could not change status"))) });
  const assign = useMutation({ mutationFn: () => assignCrew(busId, { role, staffId }), onSuccess: () => { refresh(); setStaffId(""); toast.success(t("Assigned")); }, onError: (e) => toast.error(errText(e, t("Could not assign"))) });
  const end = useMutation({ mutationFn: endCrewAssignment, onSuccess: refresh, onError: (e) => toast.error(errText(e, t("Could not end assignment"))) });

  return (
    <div className="space-y-4 pt-3">
      <Card className="space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{t("Current status")}:</span>
          <Badge variant={lifecycle === "Retired" ? "neutral" : lifecycle === "Available" || lifecycle === "InOperation" || lifecycle === "Assigned" ? "success" : "warning"}>{lifecycle}</Badge>
          {assignable && !assignable.allowed && <Badge variant="danger">{t("Not assignable")}</Badge>}
        </div>
        {assignable && !assignable.allowed && <ul className="list-disc pl-5 text-sm text-destructive-strong">{assignable.blockers.map((b) => <li key={b.message}>{b.message}</li>)}</ul>}
        {access.office && lifecycle !== "Retired" && (
          <div className="grid gap-3 sm:grid-cols-[220px_1fr_auto]">
            <Field label={t("Change status to")}>
              <NativeSelect value={to} onChange={(e) => setTo(e.target.value as Lifecycle)}>{LIFECYCLES.map((l) => <option key={l} value={l}>{l}</option>)}</NativeSelect>
            </Field>
            <Field label={t("Reason (required for unavailable, accident, retired)")}><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <div className="flex items-end"><Button disabled={to === lifecycle || change.isPending} onClick={() => change.mutate()}>{t("Change status")}</Button></div>
          </div>
        )}
      </Card>

      {access.office && (
        <Card className="grid gap-3 p-3 sm:grid-cols-[160px_1fr_auto]">
          <Field label={t("Role")}><NativeSelect value={role} onChange={(e) => setRole(e.target.value as CrewRole)}><option value="Driver">{t("Driver")}</option><option value="Attendant">{t("Attendant")}</option></NativeSelect></Field>
          <Field label={t("Staff member")}>
            <NativeSelect value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              <option value="">{t("Select staff")}</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.firstName} {s.lastName} · {s.designation}</option>)}
            </NativeSelect>
          </Field>
          <div className="flex items-end"><Button disabled={!staffId || assign.isPending} onClick={() => assign.mutate()}><Plus className="mr-1 h-4 w-4" />{t("Assign")}</Button></div>
        </Card>
      )}

      <Card className="overflow-x-auto p-0">
        <Table>
          <TableHeader><TableRow><TableHead>{t("Role")}</TableHead><TableHead>{t("Person")}</TableHead><TableHead>{t("From")}</TableHead><TableHead>{t("To")}</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={5}><LoadingState /></TableCell></TableRow>}
            {!isLoading && crew.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-sm text-muted-foreground">{t("No driver or attendant has been assigned yet.")}</TableCell></TableRow>}
            {crew.map((c) => (
              <TableRow key={c.id}>
                <TableCell>{c.role}</TableCell><TableCell>{name(c.staffId)}</TableCell><TableCell>{formatDate(c.fromDate)}</TableCell>
                <TableCell>{c.toDate ? formatDate(c.toDate) : <Badge variant="success">{t("Current")}</Badge>}</TableCell>
                <TableCell className="text-right">{access.office && !c.toDate && <Button size="sm" variant="ghost" onClick={() => end.mutate(c.id)}>{t("End")}</Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Card className="overflow-x-auto p-0">
        <Table>
          <TableHeader><TableRow><TableHead>{t("When")}</TableHead><TableHead>{t("Status change")}</TableHead><TableHead>{t("Reason")}</TableHead></TableRow></TableHeader>
          <TableBody>
            {statusHistory.length === 0 && <TableRow><TableCell colSpan={3} className="text-center text-sm text-muted-foreground">{t("No status changes yet.")}</TableCell></TableRow>}
            {statusHistory.map((h) => <TableRow key={h.id}><TableCell>{formatDateTime(h.changedAt)}</TableCell><TableCell>{h.from} → {h.to}</TableCell><TableCell className="text-muted-foreground">{h.reason ?? "—"}</TableCell></TableRow>)}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

// ───────────────────────────── Maintenance ─────────────────────────────

export function MaintenancePanel({ busId }: { busId: string }) {
  const { t } = useTranslation("transport");
  const access = useTransportAccess();
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["transport"] });
  const { data = [], isLoading } = useQuery({ queryKey: ["transport", "maintenance", busId], queryFn: () => listMaintenance({ busId }) });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ date: today(), type: "Preventive" as MaintenanceType, title: "", cost: "", odo: "", vendor: "", mode: "Cash" as PaymentMode, description: "" });
  const [receipt, setReceipt] = useState<File | null>(null);
  const add = useMutation({
    mutationFn: async () => createMaintenance({ busId, date: f.date, type: f.type, title: f.title, cost: Number(f.cost || 0), odometerKm: toNum(f.odo), vendor: f.vendor, paymentMode: f.mode, description: f.description, receiptKey: receipt ? await uploadReceipt(receipt) : null }),
    onSuccess: () => { refresh(); setOpen(false); setReceipt(null); setF({ ...f, title: "", cost: "", odo: "", vendor: "", description: "" }); toast.success(t("Maintenance recorded")); },
    onError: (e) => toast.error(errText(e, t("Could not record maintenance"))),
  });
  const del = useMutation({ mutationFn: deleteMaintenance, onSuccess: () => { refresh(); toast.success(t("Record deleted")); }, onError: (e) => toast.error(errText(e, t("Could not delete record"))) });
  return (
    <div className="space-y-3 pt-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{t("Each job with a cost posts one expense to the vehicle ledger automatically.")}</p>
        {access.manageMaintenance && <Button size="sm" onClick={() => setOpen((o) => !o)}><Plus className="mr-1 h-4 w-4" />{t("Add maintenance")}</Button>}
      </div>
      {open && (
        <Card className="grid gap-3 p-3 sm:grid-cols-3">
          <Field label={t("Date")}><Input type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={t("Type")}><NativeSelect value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as MaintenanceType })}>{MAINTENANCE_TYPES.map((x) => <option key={x} value={x}>{x}</option>)}</NativeSelect></Field>
          <Field label={t("What was done")}><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label={t("Cost")}><Input type="number" min={0} value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} /></Field>
          <Field label={t("Odometer (km)")}><Input type="number" min={0} value={f.odo} onChange={(e) => setF({ ...f, odo: e.target.value })} /></Field>
          <Field label={t("Workshop / vendor")}><Input value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} /></Field>
          <Field label={t("Payment mode")}><NativeSelect value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as PaymentMode })}>{PAYMENT_MODES.map((x) => <option key={x} value={x}>{x}</option>)}</NativeSelect></Field>
          <Field label={t("Invoice / receipt")}><Input type="file" accept="image/*,application/pdf" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} /></Field>
          <Field label={t("Notes")}><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <div className="flex justify-end sm:col-span-3"><Button disabled={!f.title.trim() || add.isPending} onClick={() => add.mutate()}>{t("Save")}</Button></div>
        </Card>
      )}
      <Card className="overflow-x-auto p-0">
        <Table>
          <TableHeader><TableRow><TableHead>{t("Date")}</TableHead><TableHead>{t("Work")}</TableHead><TableHead>{t("Type")}</TableHead><TableHead className="text-right">{t("Odometer")}</TableHead><TableHead className="text-right">{t("Cost")}</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={6}><LoadingState /></TableCell></TableRow>}
            {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground">{t("No maintenance recorded yet.")}</TableCell></TableRow>}
            {data.map((m) => (
              <TableRow key={m.id}>
                <TableCell>{formatDate(m.date)}</TableCell>
                <TableCell><p className="font-medium">{m.title}</p><p className="text-xs text-muted-foreground">{[m.vendor, m.description].filter(Boolean).join(" · ")} <FileLink fileKey={m.receiptKey} /></p></TableCell>
                <TableCell>{m.type}</TableCell>
                <TableCell className="text-right tabular-nums">{m.odometerKm == null ? "—" : formatNumber(m.odometerKm)}</TableCell>
                <TableCell className="text-right tabular-nums">{money(m.cost)}</TableCell>
                <TableCell className="text-right">{access.manageMaintenance && <Button size="icon" variant="ghost" aria-label={t("Delete")} onClick={() => del.mutate(m.id)}><Trash2 className="h-4 w-4" /></Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

// ───────────────────────────── Service schedule ─────────────────────────────

export function SchedulePanel({ busId }: { busId: string }) {
  const { t } = useTranslation("transport");
  const access = useTransportAccess();
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["transport"] });
  const { data = [], isLoading } = useQuery({ queryKey: ["transport", "schedules", busId], queryFn: () => listSchedules({ busId }) });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", days: "", km: "", lastDate: "", lastKm: "", nextDate: "", nextKm: "" });
  const [completing, setCompleting] = useState<string | null>(null);
  const [c, setC] = useState({ date: today(), odo: "", cost: "", vendor: "" });
  const add = useMutation({
    mutationFn: () => createSchedule({ busId, name: f.name, intervalDays: toNum(f.days), intervalKm: toNum(f.km), lastDoneDate: f.lastDate || null, lastDoneKm: toNum(f.lastKm), nextDueDate: f.nextDate || null, nextDueKm: toNum(f.nextKm), active: true }),
    onSuccess: () => { refresh(); setOpen(false); setF({ name: "", days: "", km: "", lastDate: "", lastKm: "", nextDate: "", nextKm: "" }); toast.success(t("Schedule added")); },
    onError: (e) => toast.error(errText(e, t("Could not add schedule"))),
  });
  const del = useMutation({ mutationFn: deleteSchedule, onSuccess: refresh, onError: (e) => toast.error(errText(e, t("Could not delete schedule"))) });
  const complete = useMutation({
    mutationFn: (id: string) => completeSchedule(id, { date: c.date, odometerKm: toNum(c.odo), cost: Number(c.cost || 0), vendor: c.vendor, paymentMode: "Cash" }),
    onSuccess: () => { refresh(); setCompleting(null); toast.success(t("Service marked complete; next due date updated")); },
    onError: (e) => toast.error(errText(e, t("Could not complete service"))),
  });
  return (
    <div className="space-y-3 pt-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{t("Due by date, by kilometres, or whichever comes first.")}</p>
        {access.manageSchedules && <Button size="sm" onClick={() => setOpen((o) => !o)}><Plus className="mr-1 h-4 w-4" />{t("Add schedule")}</Button>}
      </div>
      {open && (
        <Card className="grid gap-3 p-3 sm:grid-cols-4">
          <Field label={t("Service name")} className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label={t("Every (days)")}><Input type="number" min={1} value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} /></Field>
          <Field label={t("Every (km)")}><Input type="number" min={1} value={f.km} onChange={(e) => setF({ ...f, km: e.target.value })} /></Field>
          <Field label={t("Last done on")}><Input type="date" value={f.lastDate} onChange={(e) => setF({ ...f, lastDate: e.target.value })} /></Field>
          <Field label={t("Last done at (km)")}><Input type="number" min={0} value={f.lastKm} onChange={(e) => setF({ ...f, lastKm: e.target.value })} /></Field>
          <Field label={t("Next due date (optional)")}><Input type="date" value={f.nextDate} onChange={(e) => setF({ ...f, nextDate: e.target.value })} /></Field>
          <Field label={t("Next due km (optional)")}><Input type="number" min={0} value={f.nextKm} onChange={(e) => setF({ ...f, nextKm: e.target.value })} /></Field>
          <div className="flex justify-end sm:col-span-4"><Button disabled={!f.name.trim() || add.isPending} onClick={() => add.mutate()}>{t("Save schedule")}</Button></div>
        </Card>
      )}
      <Card className="overflow-x-auto p-0">
        <Table>
          <TableHeader><TableRow><TableHead>{t("Service")}</TableHead><TableHead>{t("Next due")}</TableHead><TableHead>{t("Status")}</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={4}><LoadingState /></TableCell></TableRow>}
            {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-sm text-muted-foreground">{t("No service schedules yet.")}</TableCell></TableRow>}
            {data.map((s) => (
              <TableRow key={s.id}>
                <TableCell><p className="font-medium">{s.name}</p><p className="text-xs text-muted-foreground">{[s.intervalDays && t("every {{n}} days", { n: s.intervalDays }), s.intervalKm && t("every {{n}} km", { n: formatNumber(s.intervalKm) })].filter(Boolean).join(" / ")}</p></TableCell>
                <TableCell className="text-sm">{s.nextDueDate ? formatDate(s.nextDueDate) : "—"}{s.nextDueKm ? ` · ${formatNumber(s.nextDueKm)} km` : ""}</TableCell>
                <TableCell><Badge variant={DUE_VARIANT[s.state]}>{s.reason}</Badge></TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  {access.manageMaintenance && s.active && <Button size="sm" variant="outline" onClick={() => setCompleting(completing === s.id ? null : s.id)}><CheckCircle2 className="mr-1 h-4 w-4" />{t("Mark complete")}</Button>}
                  {access.manageSchedules && <Button size="icon" variant="ghost" aria-label={t("Delete")} onClick={() => del.mutate(s.id)}><Trash2 className="h-4 w-4" /></Button>}
                  {completing === s.id && (
                    <div className="mt-2 grid gap-2 text-left sm:grid-cols-4">
                      <Input type="date" max={today()} value={c.date} onChange={(e) => setC({ ...c, date: e.target.value })} aria-label={t("Date")} />
                      <Input type="number" placeholder={t("Odometer km")} value={c.odo} onChange={(e) => setC({ ...c, odo: e.target.value })} />
                      <Input type="number" placeholder={t("Cost")} value={c.cost} onChange={(e) => setC({ ...c, cost: e.target.value })} />
                      <Button disabled={complete.isPending} onClick={() => complete.mutate(s.id)}>{t("Save")}</Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

// ───────────────────────────── Documents ─────────────────────────────

export function DocumentsPanel({ busId }: { busId: string }) {
  const { t } = useTranslation("transport");
  const access = useTransportAccess();
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["transport"] });
  const { data = [], isLoading } = useQuery({ queryKey: ["transport", "documents", busId], queryFn: () => listDocuments(busId) });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ type: "Insurance" as DocumentType, number: "", issuer: "", issue: "", expiry: "" });
  const [file, setFile] = useState<File | null>(null);
  const add = useMutation({
    mutationFn: async () => createDocument({ busId, type: f.type, number: f.number, issuer: f.issuer, issueDate: f.issue || null, expiryDate: f.expiry || null, fileKey: file ? await uploadDocumentFile(file) : null }),
    onSuccess: () => { refresh(); setOpen(false); setFile(null); setF({ ...f, number: "", issuer: "", issue: "", expiry: "" }); toast.success(t("Document saved")); },
    onError: (e) => toast.error(errText(e, t("Could not save document"))),
  });
  const del = useMutation({ mutationFn: deleteDocument, onSuccess: refresh, onError: (e) => toast.error(errText(e, t("Could not delete document"))) });
  return (
    <div className="space-y-3 pt-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{t("Add the renewed document as a new entry; the latest expiry for each type is what counts.")}</p>
        {access.manageDocuments && <Button size="sm" onClick={() => setOpen((o) => !o)}><Plus className="mr-1 h-4 w-4" />{t("Add document")}</Button>}
      </div>
      {open && (
        <Card className="grid gap-3 p-3 sm:grid-cols-3">
          <Field label={t("Type")}><NativeSelect value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as DocumentType })}>{DOCUMENT_TYPES.map((x) => <option key={x} value={x}>{x}</option>)}</NativeSelect></Field>
          <Field label={t("Number")}><Input value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} /></Field>
          <Field label={t("Issuer")}><Input value={f.issuer} onChange={(e) => setF({ ...f, issuer: e.target.value })} /></Field>
          <Field label={t("Issue date")}><Input type="date" value={f.issue} onChange={(e) => setF({ ...f, issue: e.target.value })} /></Field>
          <Field label={t("Expiry date")}><Input type="date" value={f.expiry} onChange={(e) => setF({ ...f, expiry: e.target.value })} /></Field>
          <Field label={t("Scan / photo")}><Input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
          <div className="flex justify-end sm:col-span-3"><Button disabled={add.isPending} onClick={() => add.mutate()}>{t("Save document")}</Button></div>
        </Card>
      )}
      <Card className="overflow-x-auto p-0">
        <Table>
          <TableHeader><TableRow><TableHead>{t("Document")}</TableHead><TableHead>{t("Number")}</TableHead><TableHead>{t("Expiry")}</TableHead><TableHead>{t("Status")}</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={5}><LoadingState /></TableCell></TableRow>}
            {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-sm text-muted-foreground">{t("No documents yet.")}</TableCell></TableRow>}
            {data.map((d) => (
              <TableRow key={d.id}>
                <TableCell>{d.type} <FileLink fileKey={d.fileKey} /></TableCell>
                <TableCell>{d.number ?? "—"}</TableCell>
                <TableCell>{d.expiryDate ? formatDate(d.expiryDate) : "—"}</TableCell>
                <TableCell><Badge variant={DOC_VARIANT[d.status]}>{d.status === "Expired" ? t("Expired") : d.status === "ExpiringSoon" ? t("Expires in {{n}} days", { n: d.daysToExpiry }) : d.status === "Valid" ? t("Valid") : t("No expiry")}</Badge></TableCell>
                <TableCell className="text-right">{access.manageDocuments && <Button size="icon" variant="ghost" aria-label={t("Delete")} onClick={() => del.mutate(d.id)}><Trash2 className="h-4 w-4" /></Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
