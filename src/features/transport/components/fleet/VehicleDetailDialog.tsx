import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Paperclip, Plus, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { LoadingState } from "@/components/ui/states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatDate, formatDateTime, formatNumber } from "@/utils/format";
import { useTransportAccess } from "../../useTransportAccess";
import { AssignmentsPanel, DocumentsPanel, MaintenancePanel, SchedulePanel } from "./VehicleOpsPanels";
import {
  FUEL_TYPES, INCOME_CATEGORIES, MANUAL_EXPENSE_CATEGORIES, OWNERSHIPS, PAYMENT_MODES,
  allocateIncome, generateFeeIncome, createExpense, createFuel, createIncome, decideExpense, deleteExpense, deleteFuel, deleteIncome, fetchFleetFile, getVehicleHistory,
  getVehicleProfile, listExpenses, listFuel, listIncome, updateOdometer, updateVehicleProfile, uploadReceipt, uploadVehicleImage,
  type BusStatusApi, type FuelType, type ManualExpenseCategory, type PaymentMode, type VehicleOwnership, type VehicleProfile, type VehicleProfileInput,
} from "../../fleetApi";

const today = () => new Date().toISOString().slice(0, 10);
const money = (v: number | null | undefined) => (v == null ? "—" : formatCurrency(v));
const toNum = (s: string) => (s.trim() === "" ? null : Number(s));
const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function ReceiptLink({ fileKey }: { fileKey: string | null }) {
  const { t } = useTranslation("transport");
  if (!fileKey) return null;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
      onClick={async () => {
        try {
          window.open(await fetchFleetFile(fileKey), "_blank", "noopener");
        } catch {
          toast.error(t("Could not open the receipt"));
        }
      }}
    >
      <Paperclip className="h-3 w-3" />{t("Receipt")}
    </button>
  );
}

export default function VehicleDetailDialog({ busId, open, onOpenChange }: { busId: string | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation("transport");
  const access = useTransportAccess();
  const financeTabs = access.viewFinancials;
  const { data: profile, isLoading } = useQuery({ queryKey: ["transport", "vehicle", busId], queryFn: () => getVehicleProfile(busId!), enabled: open && Boolean(busId) });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{profile ? `${profile.regNumber} · ${profile.model}` : t("Vehicle")}</DialogTitle>
          <DialogDescription>{t("Profile, income, expenses, fuel and change history for this vehicle.")}</DialogDescription>
        </DialogHeader>
        {isLoading || !profile || !busId ? (
          <LoadingState />
        ) : (
          <Tabs defaultValue="overview">
            <TabsList variant="line">
              <TabsTrigger value="overview">{t("Overview")}</TabsTrigger>
              <TabsTrigger value="assignments">{t("Routes & Assignments")}</TabsTrigger>
              {financeTabs && <TabsTrigger value="income">{t("Income")}</TabsTrigger>}
              {financeTabs && <TabsTrigger value="expenses">{t("Expenses")}</TabsTrigger>}
              {(access.addFinancials || financeTabs) && <TabsTrigger value="fuel">{t("Fuel")}</TabsTrigger>}
              {access.viewMaintenance && <TabsTrigger value="maintenance">{t("Maintenance")}</TabsTrigger>}
              {access.viewMaintenance && <TabsTrigger value="documents">{t("Documents")}</TabsTrigger>}
              {access.viewMaintenance && <TabsTrigger value="schedule">{t("Service Schedule")}</TabsTrigger>}
              <TabsTrigger value="history">{t("History")}</TabsTrigger>
            </TabsList>
            <TabsContent value="overview"><OverviewPanel profile={profile} /></TabsContent>
            <TabsContent value="assignments"><AssignmentsPanel busId={busId} lifecycle={profile.lifecycle} /></TabsContent>
            {access.viewMaintenance && <TabsContent value="maintenance"><MaintenancePanel busId={busId} /></TabsContent>}
            {access.viewMaintenance && <TabsContent value="documents"><DocumentsPanel busId={busId} /></TabsContent>}
            {access.viewMaintenance && <TabsContent value="schedule"><SchedulePanel busId={busId} /></TabsContent>}
            {financeTabs && <TabsContent value="income"><IncomePanel busId={busId} /></TabsContent>}
            {financeTabs && <TabsContent value="expenses"><ExpensesPanel busId={busId} /></TabsContent>}
            {(access.addFinancials || financeTabs) && <TabsContent value="fuel"><FuelPanel busId={busId} /></TabsContent>}
            <TabsContent value="history"><HistoryPanel busId={busId} /></TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ───────────────────────────── Overview ─────────────────────────────

function OverviewPanel({ profile }: { profile: VehicleProfile }) {
  const { t } = useTranslation("transport");
  const qc = useQueryClient();
  const [v, setV] = useState<VehicleProfileInput>(() => toInput(profile));
  const [odo, setOdo] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => setV(toInput(profile)), [profile]);
  useEffect(() => {
    let url: string | null = null;
    if (profile.imageKey) fetchFleetFile(profile.imageKey).then((u) => { url = u; setPhoto(u); }).catch(() => setPhoto(null));
    else setPhoto(null);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [profile.imageKey]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["transport"] });
  const save = useMutation({ mutationFn: () => updateVehicleProfile(profile.id, v), onSuccess: () => { refresh(); toast.success(t("Vehicle saved")); }, onError: (e) => toast.error(errText(e, t("Could not save vehicle"))) });
  const setOdometer = useMutation({ mutationFn: () => updateOdometer(profile.id, Number(odo)), onSuccess: () => { refresh(); setOdo(""); toast.success(t("Odometer updated")); }, onError: (e) => toast.error(errText(e, t("Could not update odometer"))) });
  const upload = useMutation({ mutationFn: (f: File) => uploadVehicleImage(profile.id, f), onSuccess: () => { refresh(); toast.success(t("Photo updated")); }, onError: (e) => toast.error(errText(e, t("Could not upload photo"))) });
  const set = <K extends keyof VehicleProfileInput>(k: K, val: VehicleProfileInput[K]) => setV((p) => ({ ...p, [k]: val }));

  return (
    <div className="space-y-4 pt-3">
      <div className="grid gap-4 md:grid-cols-[200px_1fr]">
        <div className="space-y-2">
          <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border bg-secondary text-xs text-muted-foreground">
            {photo ? <img src={photo} alt={profile.regNumber} className="h-full w-full object-cover" /> : t("No photo")}
          </div>
          <Input type="file" accept="image/jpeg,image/png,image/webp" aria-label={t("Upload vehicle photo")} onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />
          <Card className="space-y-2 p-3">
            <p className="text-xs text-muted-foreground">{t("Odometer")}</p>
            <p className="text-lg font-semibold tabular-nums">{profile.odometerKm == null ? "—" : `${formatNumber(profile.odometerKm)} km`}</p>
            {profile.odometerUpdatedAt && <p className="text-xs text-muted-foreground">{formatDateTime(profile.odometerUpdatedAt)}</p>}
            <div className="flex gap-2">
              <Input type="number" min={0} inputMode="decimal" placeholder={t("New reading")} value={odo} onChange={(e) => setOdo(e.target.value)} />
              <Button size="sm" disabled={!odo || setOdometer.isPending} onClick={() => setOdometer.mutate()}>{t("Update")}</Button>
            </div>
          </Card>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("Registration")}><Input value={v.regNumber} onChange={(e) => set("regNumber", e.target.value)} /></Field>
          <Field label={t("Status")}>
            <NativeSelect value={v.status} onChange={(e) => set("status", e.target.value as BusStatusApi)}>
              <option value="Active">{t("Active")}</option><option value="Maintenance">{t("Maintenance")}</option><option value="Inactive">{t("Inactive")}</option>
            </NativeSelect>
          </Field>
          <Field label={t("Make")}><Input value={v.make ?? ""} onChange={(e) => set("make", e.target.value || null)} /></Field>
          <Field label={t("Model")}><Input value={v.model} onChange={(e) => set("model", e.target.value)} /></Field>
          <Field label={t("Seating capacity")}><Input type="number" min={1} value={v.capacity} onChange={(e) => set("capacity", Number(e.target.value))} /></Field>
          <Field label={t("Manufacture year")}><Input type="number" value={v.manufactureYear} onChange={(e) => set("manufactureYear", Number(e.target.value))} /></Field>
          <Field label={t("Ownership")}>
            <NativeSelect value={v.ownership} onChange={(e) => set("ownership", e.target.value as VehicleOwnership)}>{OWNERSHIPS.map((o) => <option key={o} value={o}>{o}</option>)}</NativeSelect>
          </Field>
          <Field label={t("Owner / lessor")}><Input value={v.ownerName ?? ""} onChange={(e) => set("ownerName", e.target.value || null)} /></Field>
          <Field label={t("Fuel type")}>
            <NativeSelect value={v.fuelType} onChange={(e) => set("fuelType", e.target.value as FuelType)}>{FUEL_TYPES.map((o) => <option key={o} value={o}>{o}</option>)}</NativeSelect>
          </Field>
          <Field label={t("Fuel tank (litres)")}><Input type="number" min={0} value={v.fuelTankCapacityLitres ?? ""} onChange={(e) => set("fuelTankCapacityLitres", toNum(e.target.value))} /></Field>
          <Field label={t("Chassis number")}><Input value={v.chassisNumber ?? ""} onChange={(e) => set("chassisNumber", e.target.value || null)} /></Field>
          <Field label={t("Engine number")}><Input value={v.engineNumber ?? ""} onChange={(e) => set("engineNumber", e.target.value || null)} /></Field>
          <Field label={t("Colour")}><Input value={v.color ?? ""} onChange={(e) => set("color", e.target.value || null)} /></Field>
          <Field label={t("GPS device id")}><Input value={v.gpsDeviceId ?? ""} onChange={(e) => set("gpsDeviceId", e.target.value || null)} /></Field>
          <Field label={t("Purchase date")}><Input type="date" value={v.purchaseDate ?? ""} onChange={(e) => set("purchaseDate", e.target.value || null)} /></Field>
          <Field label={t("Purchase cost")}><Input type="number" min={0} value={v.purchaseCost ?? ""} onChange={(e) => set("purchaseCost", toNum(e.target.value))} /></Field>
          <Field label={t("Notes")} className="sm:col-span-2"><Textarea rows={2} value={v.notes ?? ""} onChange={(e) => set("notes", e.target.value || null)} /></Field>
        </div>
      </div>
      <div className="flex justify-end"><Button disabled={save.isPending} onClick={() => save.mutate()}>{t("Save vehicle")}</Button></div>
    </div>
  );
}

function toInput(p: VehicleProfile): VehicleProfileInput {
  const { id: _id, odometerKm: _o, odometerUpdatedAt: _u, imageKey: _i, lifecycle: _l, ...rest } = p;
  void _id; void _o; void _u; void _i; void _l;
  return rest;
}

// ───────────────────────────── Expenses ─────────────────────────────

function ExpensesPanel({ busId }: { busId: string }) {
  const { t } = useTranslation("transport");
  const access = useTransportAccess();
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ["transport", "expenses", busId], queryFn: () => listExpenses({ busId }) });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ date: today(), category: "Toll" as ManualExpenseCategory, amount: "", paymentMode: "Cash" as PaymentMode, vendor: "", description: "" });
  const [receipt, setReceipt] = useState<File | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["transport"] });
  const add = useMutation({
    mutationFn: async () => {
      const receiptKey = receipt ? await uploadReceipt(receipt) : null;
      return createExpense({ busId, date: f.date, category: f.category, amount: Number(f.amount), paymentMode: f.paymentMode, vendor: f.vendor, description: f.description, receiptKey });
    },
    onSuccess: (e) => { refresh(); setOpen(false); setReceipt(null); setF({ ...f, amount: "", vendor: "", description: "" }); toast.success(e.approval === "Pending" ? t("Expense saved and waiting for approval") : t("Expense added")); },
    onError: (e) => toast.error(errText(e, t("Could not add expense"))),
  });
  const del = useMutation({ mutationFn: deleteExpense, onSuccess: () => { refresh(); toast.success(t("Expense deleted")); }, onError: (e) => toast.error(errText(e, t("Could not delete expense"))) });
  const decide = useMutation({ mutationFn: ({ id, ok }: { id: string; ok: boolean }) => decideExpense(id, ok), onSuccess: refresh, onError: (e) => toast.error(errText(e, t("Could not update expense"))) });
  const total = data.filter((e) => e.approval === "Approved").reduce((s, e) => s + e.amount, 0);

  return (
    <div className="space-y-3 pt-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{t("One ledger: fuel and maintenance costs appear here automatically. Total (approved)")}: <span className="font-semibold text-foreground">{money(total)}</span></p>
        {access.addFinancials && <Button size="sm" onClick={() => setOpen((o) => !o)}><Plus className="mr-1 h-4 w-4" />{t("Add expense")}</Button>}
      </div>
      {open && (
        <Card className="grid gap-3 p-3 sm:grid-cols-3">
          <Field label={t("Date")}><Input type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={t("Category")}><NativeSelect value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as ManualExpenseCategory })}>{MANUAL_EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</NativeSelect></Field>
          <Field label={t("Amount")}><Input type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label={t("Payment mode")}><NativeSelect value={f.paymentMode} onChange={(e) => setF({ ...f, paymentMode: e.target.value as PaymentMode })}>{PAYMENT_MODES.map((c) => <option key={c} value={c}>{c}</option>)}</NativeSelect></Field>
          <Field label={t("Vendor")}><Input value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} /></Field>
          <Field label={t("Receipt")}><Input type="file" accept="image/*,application/pdf" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} /></Field>
          <Field label={t("Description")} className="sm:col-span-3"><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <div className="flex justify-end sm:col-span-3"><Button disabled={!Number(f.amount) || add.isPending} onClick={() => add.mutate()}>{t("Save expense")}</Button></div>
        </Card>
      )}
      <Card className="overflow-x-auto p-0">
        <Table>
          <TableHeader><TableRow><TableHead>{t("Date")}</TableHead><TableHead>{t("Category")}</TableHead><TableHead>{t("Details")}</TableHead><TableHead className="text-right">{t("Amount")}</TableHead><TableHead>{t("Status")}</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={6}><LoadingState /></TableCell></TableRow>}
            {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground">{t("No expenses yet.")}</TableCell></TableRow>}
            {data.map((e) => (
              <TableRow key={e.id}>
                <TableCell>{formatDate(e.date)}</TableCell>
                <TableCell>{e.category}{e.source !== "Manual" && <Badge variant="neutral" className="ml-2">{e.source}</Badge>}</TableCell>
                <TableCell className="max-w-[240px] truncate text-sm text-muted-foreground">{[e.vendor, e.description].filter(Boolean).join(" · ")} <ReceiptLink fileKey={e.receiptKey} /></TableCell>
                <TableCell className="text-right tabular-nums">{money(e.amount)}</TableCell>
                <TableCell><Badge variant={e.approval === "Approved" ? "success" : e.approval === "Pending" ? "warning" : "danger"}>{e.approval}</Badge></TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  {access.approveExpenses && e.approval === "Pending" && (
                    <>
                      <Button size="icon" variant="ghost" aria-label={t("Approve")} onClick={() => decide.mutate({ id: e.id, ok: true })}><Check className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" aria-label={t("Reject")} onClick={() => decide.mutate({ id: e.id, ok: false })}><X className="h-4 w-4" /></Button>
                    </>
                  )}
                  {access.editFinancials && e.source === "Manual" && <Button size="icon" variant="ghost" aria-label={t("Delete")} onClick={() => del.mutate(e.id)}><Trash2 className="h-4 w-4" /></Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

// ───────────────────────────── Income ─────────────────────────────

function IncomePanel({ busId }: { busId: string }) {
  const { t } = useTranslation("transport");
  const access = useTransportAccess();
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ["transport", "income", busId], queryFn: () => listIncome({ busId }) });
  const { data: unallocated = [] } = useQuery({ queryKey: ["transport", "income", "unallocated"], queryFn: async () => (await listIncome()).filter((i) => i.allocation === "Unallocated") });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ date: today(), category: "Contract" as (typeof INCOME_CATEGORIES)[number], amount: "", description: "" });
  const now = new Date();
  const refresh = () => qc.invalidateQueries({ queryKey: ["transport"] });
  const add = useMutation({
    mutationFn: () => createIncome({ busId, date: f.date, category: f.category, amount: Number(f.amount), description: f.description }),
    onSuccess: () => { refresh(); setOpen(false); setF({ ...f, amount: "", description: "" }); toast.success(t("Income added")); },
    onError: (e) => toast.error(errText(e, t("Could not add income"))),
  });
  const del = useMutation({ mutationFn: deleteIncome, onSuccess: () => { refresh(); toast.success(t("Income deleted")); }, onError: (e) => toast.error(errText(e, t("Could not delete income"))) });
  const allocate = useMutation({ mutationFn: (id: string) => allocateIncome(id, busId), onSuccess: () => { refresh(); toast.success(t("Income allocated to this vehicle")); }, onError: (e) => toast.error(errText(e, t("Could not allocate income"))) });
  const total = data.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="space-y-3 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t("Total income")}: <span className="font-semibold text-foreground">{money(total)}</span></p>
        {access.addFinancials && <Button size="sm" onClick={() => setOpen((o) => !o)}><Plus className="mr-1 h-4 w-4" />{t("Add income")}</Button>}
      </div>
      <p className="text-xs text-muted-foreground">{t("Student fee collections stay in Finance and are never copied here. Auto-generated rows are a monthly allocation of assigned students' transport fees to this bus.")}</p>
      {open && (
        <Card className="grid gap-3 p-3 sm:grid-cols-4">
          <Field label={t("Date")}><Input type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={t("Category")}><NativeSelect value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as typeof f.category })}>{INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</NativeSelect></Field>
          <Field label={t("Amount")}><Input type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label={t("Description")}><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <div className="flex justify-end sm:col-span-4"><Button disabled={!Number(f.amount) || add.isPending} onClick={() => add.mutate()}>{t("Save income")}</Button></div>
        </Card>
      )}
      {access.addFinancials && (
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={async () => {
            try {
              const r = await generateFeeIncome(now.getFullYear(), now.getMonth() + 1);
              refresh();
              toast.success(r.created === 0 ? t("This month's fee income was already generated") : t("Generated {{n}} fee income rows", { n: r.created }));
            } catch (e) {
              toast.error(errText(e, t("Could not generate fee income")));
            }
          }}>{t("Generate this month's fee income (all buses)")}</Button>
        </div>
      )}
      {access.editFinancials && unallocated.length > 0 && (
        <Card className="space-y-2 p-3">
          <p className="text-sm font-medium">{t("Unallocated income")}</p>
          {unallocated.map((i) => (
            <div key={i.id} className="flex items-center justify-between gap-2 text-sm">
              <span>{formatDate(i.date)} · {i.category} · {money(i.amount)} {i.description && <span className="text-muted-foreground">· {i.description}</span>}</span>
              <Button size="sm" variant="outline" disabled={allocate.isPending} onClick={() => allocate.mutate(i.id)}>{t("Allocate to this vehicle")}</Button>
            </div>
          ))}
        </Card>
      )}
      <Card className="overflow-x-auto p-0">
        <Table>
          <TableHeader><TableRow><TableHead>{t("Date")}</TableHead><TableHead>{t("Category")}</TableHead><TableHead>{t("Details")}</TableHead><TableHead className="text-right">{t("Amount")}</TableHead><TableHead>{t("Source")}</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={6}><LoadingState /></TableCell></TableRow>}
            {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground">{t("No income yet.")}</TableCell></TableRow>}
            {data.map((i) => (
              <TableRow key={i.id}>
                <TableCell>{formatDate(i.date)}</TableCell>
                <TableCell>{i.category}</TableCell>
                <TableCell className="max-w-[240px] truncate text-sm text-muted-foreground">{i.description}</TableCell>
                <TableCell className="text-right tabular-nums">{money(i.amount)}</TableCell>
                <TableCell><Badge variant={i.source === "Manual" ? "neutral" : "info"}>{i.source === "Manual" ? t("Manual") : t("Auto")}</Badge></TableCell>
                <TableCell className="text-right">{access.editFinancials && <Button size="icon" variant="ghost" aria-label={t("Delete")} onClick={() => del.mutate(i.id)}><Trash2 className="h-4 w-4" /></Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

// ───────────────────────────── Fuel ─────────────────────────────

function FuelPanel({ busId }: { busId: string }) {
  const { t } = useTranslation("transport");
  const access = useTransportAccess();
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ["transport", "fuel", busId], queryFn: () => listFuel({ busId }) });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ date: today(), litres: "", total: "", price: "", odo: "", full: true, station: "", mode: "Cash" as PaymentMode });
  const [receipt, setReceipt] = useState<File | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["transport"] });
  const add = useMutation({
    mutationFn: async () => {
      const receiptKey = receipt ? await uploadReceipt(receipt) : null;
      return createFuel({ busId, date: f.date, litres: Number(f.litres), totalCost: toNum(f.total), pricePerLitre: toNum(f.price), odometerKm: toNum(f.odo), fullTank: f.full, station: f.station, paymentMode: f.mode, receiptKey });
    },
    onSuccess: () => { refresh(); setOpen(false); setReceipt(null); setF({ ...f, litres: "", total: "", price: "", odo: "", station: "" }); toast.success(t("Fuel entry added")); },
    onError: (e) => toast.error(errText(e, t("Could not add fuel entry"))),
  });
  const del = useMutation({ mutationFn: deleteFuel, onSuccess: () => { refresh(); toast.success(t("Fuel entry deleted")); }, onError: (e) => toast.error(errText(e, t("Could not delete fuel entry"))) });

  return (
    <div className="space-y-3 pt-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{t("Each fill posts one expense to the vehicle ledger. Mileage uses full-tank to full-tank fills with a valid odometer.")}</p>
        {access.addFinancials && <Button size="sm" onClick={() => setOpen((o) => !o)}><Plus className="mr-1 h-4 w-4" />{t("Add fuel")}</Button>}
      </div>
      {open && (
        <Card className="grid gap-3 p-3 sm:grid-cols-4">
          <Field label={t("Date")}><Input type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={t("Litres")}><Input type="number" min={0} value={f.litres} onChange={(e) => setF({ ...f, litres: e.target.value })} /></Field>
          <Field label={t("Total cost")}><Input type="number" min={0} value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} /></Field>
          <Field label={t("or price per litre")}><Input type="number" min={0} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
          <Field label={t("Odometer (km, optional)")}><Input type="number" min={0} value={f.odo} onChange={(e) => setF({ ...f, odo: e.target.value })} /></Field>
          <Field label={t("Fuel station")}><Input value={f.station} onChange={(e) => setF({ ...f, station: e.target.value })} /></Field>
          <Field label={t("Payment mode")}><NativeSelect value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as PaymentMode })}>{PAYMENT_MODES.map((c) => <option key={c} value={c}>{c}</option>)}</NativeSelect></Field>
          <Field label={t("Receipt")}><Input type="file" accept="image/*,application/pdf" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.full} onChange={(e) => setF({ ...f, full: e.target.checked })} />{t("Tank filled to full")}</label>
          <div className="flex justify-end sm:col-span-2"><Button disabled={!Number(f.litres) || (!Number(f.total) && !Number(f.price)) || add.isPending} onClick={() => add.mutate()}>{t("Save fuel entry")}</Button></div>
        </Card>
      )}
      <Card className="overflow-x-auto p-0">
        <Table>
          <TableHeader><TableRow><TableHead>{t("Date")}</TableHead><TableHead className="text-right">{t("Litres")}</TableHead><TableHead className="text-right">{t("Cost")}</TableHead><TableHead className="text-right">{t("Odometer")}</TableHead><TableHead className="text-right">{t("Km/L")}</TableHead><TableHead className="text-right">{t("Cost/km")}</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={7}><LoadingState /></TableCell></TableRow>}
            {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-sm text-muted-foreground">{t("No fuel entries yet.")}</TableCell></TableRow>}
            {data.map((e) => (
              <TableRow key={e.id}>
                <TableCell>{formatDate(e.date)}{!e.fullTank && <Badge variant="neutral" className="ml-2">{t("Partial")}</Badge>} <ReceiptLink fileKey={e.receiptKey} /></TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(e.litres, { maximumFractionDigits: 2 })}</TableCell>
                <TableCell className="text-right tabular-nums">{money(e.totalCost)}</TableCell>
                <TableCell className="text-right tabular-nums" title={e.warning ?? undefined}>{e.odometerKm == null ? "—" : formatNumber(e.odometerKm)}{e.warning && <Badge variant="warning" className="ml-2" title={e.warning}>!</Badge>}</TableCell>
                <TableCell className="text-right tabular-nums">{e.kmPerLitre ?? "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{money(e.costPerKm)}</TableCell>
                <TableCell className="text-right">{access.editFinancials && <Button size="icon" variant="ghost" aria-label={t("Delete")} onClick={() => del.mutate(e.id)}><Trash2 className="h-4 w-4" /></Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

// ───────────────────────────── History ─────────────────────────────

function HistoryPanel({ busId }: { busId: string }) {
  const { t } = useTranslation("transport");
  const { data = [], isLoading } = useQuery({ queryKey: ["transport", "history", busId], queryFn: () => getVehicleHistory(busId) });
  return (
    <Card className="mt-3 overflow-x-auto p-0">
      <Table>
        <TableHeader><TableRow><TableHead>{t("When")}</TableHead><TableHead>{t("Change")}</TableHead><TableHead>{t("From")}</TableHead><TableHead>{t("To")}</TableHead></TableRow></TableHeader>
        <TableBody>
          {isLoading && <TableRow><TableCell colSpan={4}><LoadingState /></TableCell></TableRow>}
          {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-sm text-muted-foreground">{t("No changes recorded yet.")}</TableCell></TableRow>}
          {data.map((h) => (
            <TableRow key={h.id}>
              <TableCell>{formatDateTime(h.changedAt)}</TableCell>
              <TableCell>{h.field ? `${h.action}: ${h.field}` : h.action}</TableCell>
              <TableCell className="text-muted-foreground">{h.oldValue ?? "—"}</TableCell>
              <TableCell>{h.newValue ?? "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
