import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play } from "lucide-react";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { LoadingState } from "@/components/ui/states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listStaff } from "@/features/staff/api";
import { formatDate, formatDateTime } from "@/utils/format";
import { ALERT_TYPES, getAlertHistory, getAlertRules, runAlertScan, saveAlertRule, type AlertDeliveryStatus, type AlertRule, type AlertType, type OverdueFrequency } from "../../fleetOpsApi";

const TITLES: Record<AlertType, string> = { MaintenanceDue: "Maintenance due or overdue", DocumentExpiry: "Vehicle document expiry", LicenceExpiry: "Driver licence expiry" };
const PRESETS = [30, 15, 7, 3, 0];
const STATUS_VARIANT = { Sent: "success", Failed: "danger", Skipped: "neutral", Pending: "warning" } as const;

function RuleCard({ rule, staff }: { rule: AlertRule; staff: { id: string; name: string }[] }) {
  const { t } = useTranslation("transport");
  const qc = useQueryClient();
  const [v, setV] = useState<AlertRule>(rule);
  const [pick, setPick] = useState("");
  useEffect(() => setV(rule), [rule]);
  const save = useMutation({
    mutationFn: () => saveAlertRule(v),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["transport", "alert-rules"] }); toast.success(t("Alert saved")); },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not save alert")),
  });
  const toggleDay = (d: number) => setV({ ...v, thresholdDays: v.thresholdDays.includes(d) ? v.thresholdDays.filter((x) => x !== d) : [...v.thresholdDays, d].sort((a, b) => b - a) });
  const nameOf = (id: string) => staff.find((s) => s.id === id)?.name ?? id.slice(0, 8);

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t(TITLES[v.type])}</h3>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.enabled} onChange={(e) => setV({ ...v, enabled: e.target.checked })} />{t("Enabled")}</label>
      </div>
      <div className="space-y-1.5">
        <Label>{t("Send this many days before the due date")}</Label>
        <div className="flex flex-wrap gap-3 text-sm">
          {PRESETS.map((d) => <label key={d} className="flex items-center gap-1"><input type="checkbox" checked={v.thresholdDays.includes(d)} onChange={() => toggleDay(d)} />{d === 0 ? t("On the day") : t("{{n}} days", { n: d })}</label>)}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.notifyOverdue} onChange={(e) => setV({ ...v, notifyOverdue: e.target.checked })} />{t("Keep alerting when overdue")}</label>
        <div className="space-y-1.5">
          <Label>{t("Overdue frequency")}</Label>
          <NativeSelect value={v.overdueFrequency} disabled={!v.notifyOverdue} onChange={(e) => setV({ ...v, overdueFrequency: e.target.value as OverdueFrequency })}>
            <option value="Daily">{t("Daily")}</option><option value="Weekly">{t("Weekly")}</option><option value="Once">{t("Once")}</option>
          </NativeSelect>
        </div>
        <div className="flex items-end gap-4 text-sm">
          <label className="flex items-center gap-1"><input type="checkbox" checked={v.emailEnabled} onChange={(e) => setV({ ...v, emailEnabled: e.target.checked })} />{t("Email")}</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={v.pushEnabled} onChange={(e) => setV({ ...v, pushEnabled: e.target.checked })} />{t("Push")}</label>
        </div>
      </div>
      <div className="space-y-2">
        <Label>{t("Who is notified")}</Label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.notifyAssignedDriver} onChange={(e) => setV({ ...v, notifyAssignedDriver: e.target.checked })} />{v.type === "LicenceExpiry" ? t("The driver whose licence it is") : t("The driver currently assigned to the vehicle")}</label>
        <div className="flex flex-wrap gap-1">
          {v.recipientStaffIds.map((id) => (
            <Badge key={id} variant="info" className="cursor-pointer" onClick={() => setV({ ...v, recipientStaffIds: v.recipientStaffIds.filter((x) => x !== id) })} title={t("Click to remove")}>{nameOf(id)} ×</Badge>
          ))}
        </div>
        <NativeSelect value={pick} onChange={(e) => { const id = e.target.value; if (id && !v.recipientStaffIds.includes(id)) setV({ ...v, recipientStaffIds: [...v.recipientStaffIds, id] }); setPick(""); }}>
          <option value="">{t("Add a staff member…")}</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </NativeSelect>
      </div>
      <div className="flex justify-end"><Button disabled={save.isPending} onClick={() => save.mutate()}>{t("Save alert")}</Button></div>
    </Card>
  );
}

/** Configurable transport alerts (when, who, which channel) and the history of what was sent and how it went. */
export default function AlertsTab() {
  const { t } = useTranslation("transport");
  const qc = useQueryClient();
  const { data: rules = [], isLoading } = useQuery({ queryKey: ["transport", "alert-rules"], queryFn: getAlertRules });
  const { data: staffList = [] } = useQuery({ queryKey: ["staff", "all"], queryFn: () => listStaff() });
  const staff = staffList.map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}` }));
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const { data: history = [] } = useQuery({
    queryKey: ["transport", "alert-history", type, status],
    queryFn: () => getAlertHistory({ type: (type || undefined) as AlertType | undefined, status: (status || undefined) as AlertDeliveryStatus | undefined }),
  });
  const run = useMutation({
    mutationFn: runAlertScan,
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ["transport", "alert-history"] }); toast.success(t("Scan finished: {{n}} new, {{s}} sent, {{f}} failed, {{k}} skipped", { n: r.created, s: r.sent, f: r.failed, k: r.skipped })); },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not run the scan")),
  });
  const nameOf = (id: string) => staff.find((s) => s.id === id)?.name ?? id.slice(0, 8);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-sm text-muted-foreground">{t("Alerts are checked every hour for every vehicle. Each alert goes to each person once per threshold, so a vehicle is never reported twice. Email needs a transport.alert template (placeholders AlertTitle, AlertMessage, DueDate, Vehicle) in Communication; push goes to people signed in on the mobile app or browser.")}</p>
        <Button variant="outline" disabled={run.isPending} onClick={() => run.mutate()}><Play className="mr-1 h-4 w-4" />{t("Run scan now")}</Button>
      </div>
      {isLoading ? <LoadingState /> : <div className="grid gap-4 lg:grid-cols-3">{ALERT_TYPES.map((tp) => { const r = rules.find((x) => x.type === tp); return r ? <RuleCard key={tp} rule={r} staff={staff} /> : null; })}</div>}

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <h3 className="text-sm font-semibold">{t("Alert history")}</h3>
          <div className="w-52"><Label className="sr-only">{t("Type")}</Label>
            <NativeSelect aria-label={t("Type")} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">{t("All alert types")}</option>{ALERT_TYPES.map((x) => <option key={x} value={x}>{t(TITLES[x])}</option>)}
            </NativeSelect></div>
          <div className="w-44"><Label className="sr-only">{t("Delivery")}</Label>
            <NativeSelect aria-label={t("Delivery")} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t("Any status")}</option><option value="Sent">{t("Sent")}</option><option value="Failed">{t("Failed")}</option><option value="Skipped">{t("Skipped")}</option><option value="Pending">{t("Pending")}</option>
            </NativeSelect></div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>{t("When")}</TableHead><TableHead>{t("Alert")}</TableHead><TableHead>{t("To")}</TableHead><TableHead>{t("Channel")}</TableHead><TableHead>{t("Delivery")}</TableHead><TableHead>{t("Due")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {history.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground">{t("No alerts have been sent yet.")}</TableCell></TableRow>}
              {history.map((h) => (
                <TableRow key={h.id}>
                  <TableCell>{formatDateTime(h.createdAt)}</TableCell>
                  <TableCell className="max-w-[320px]"><p className="truncate font-medium" title={h.message}>{h.title}</p></TableCell>
                  <TableCell>{nameOf(h.recipientStaffId)}</TableCell>
                  <TableCell>{h.channel}</TableCell>
                  <TableCell><Badge variant={STATUS_VARIANT[h.status]} title={h.error ?? undefined}>{h.status}{h.attempts > 1 ? ` ×${h.attempts}` : ""}</Badge>{h.error && <p className="max-w-[240px] truncate text-xs text-muted-foreground" title={h.error}>{h.error}</p>}</TableCell>
                  <TableCell>{h.dueDate ? formatDate(h.dueDate) : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
