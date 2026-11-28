import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate } from "@/utils/format";
import { useTransportAccess } from "../../useTransportAccess";
import { DOCUMENT_TYPES, getCompliance, getFleetSettings, updateFleetSettings, type DocumentType, type FleetSettings } from "../../fleetOpsApi";

/** What needs attention across the fleet: overdue and upcoming services, expiring documents and driver licences. */
export function FleetAttentionCard({ onOpenVehicle }: { onOpenVehicle?: (busId: string) => void }) {
  const { t } = useTranslation("transport");
  const { viewMaintenance } = useTransportAccess();
  const { data = [] } = useQuery({ queryKey: ["transport", "compliance"], queryFn: getCompliance, enabled: viewMaintenance });
  if (!viewMaintenance) return null;
  return (
    <Card className="p-4">
      <h3 className="mb-3 text-sm font-semibold">{t("Needs attention")}</h3>
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("Nothing is overdue or expiring soon.")}</p>
      ) : (
        <ul className="divide-y">
          {data.slice(0, 12).map((i, idx) => (
            <li key={`${i.kind}-${i.busId}-${i.name}-${idx}`} className="flex items-center justify-between gap-2 py-2 text-sm">
              <button type="button" className="text-left hover:underline" disabled={!i.busId || i.busId === "00000000-0000-0000-0000-000000000000"} onClick={() => onOpenVehicle?.(i.busId)}>
                <span className="font-medium">{i.busReg || t("Unassigned driver")}</span> · {i.kind}: {i.name}
              </button>
              <span className="flex items-center gap-2">
                {i.dueDate && <span className="text-xs text-muted-foreground">{formatDate(i.dueDate)}</span>}
                <Badge variant={i.state === "Overdue" ? "danger" : "warning"}>{i.state === "Overdue" ? t("Overdue") : t("Due soon")}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Fleet settings: whether expired documents or licences block putting a vehicle into service, and the due-soon windows. */
export function FleetSettingsCard() {
  const { t } = useTranslation("transport");
  const { manageSettings, office } = useTransportAccess();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["transport", "settings"], queryFn: getFleetSettings, enabled: office });
  const [v, setV] = useState<FleetSettings | null>(null);
  useEffect(() => { if (data) setV(data); }, [data]);
  const save = useMutation({ mutationFn: () => updateFleetSettings(v!), onSuccess: () => { qc.invalidateQueries({ queryKey: ["transport"] }); toast.success(t("Settings saved")); }, onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not save settings")) });
  if (!office || !v) return null;
  const toggle = (d: DocumentType) => setV({ ...v, criticalDocuments: v.criticalDocuments.includes(d) ? v.criticalDocuments.filter((x) => x !== d) : [...v.criticalDocuments, d] });
  return (
    <Card className="space-y-3 p-4">
      <h3 className="text-sm font-semibold">{t("Assignment rules")}</h3>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!manageSettings} checked={v.blockOnExpiredDocuments} onChange={(e) => setV({ ...v, blockOnExpiredDocuments: e.target.checked })} />{t("Block putting a vehicle into service when a critical document has expired")}</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!manageSettings} checked={v.blockOnExpiredLicence} onChange={(e) => setV({ ...v, blockOnExpiredLicence: e.target.checked })} />{t("Block assigning a driver whose licence has expired")}</label>
      <div className="flex flex-wrap gap-3 text-sm">
        {DOCUMENT_TYPES.filter((d) => d !== "Other").map((d) => (
          <label key={d} className="flex items-center gap-1"><input type="checkbox" disabled={!manageSettings} checked={v.criticalDocuments.includes(d)} onChange={() => toggle(d)} />{d}</label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5"><Label>{t("Due-soon window (days)")}</Label><Input type="number" min={0} disabled={!manageSettings} value={v.dueSoonDays} onChange={(e) => setV({ ...v, dueSoonDays: Number(e.target.value) })} /></div>
        <div className="space-y-1.5"><Label>{t("Due-soon window (km)")}</Label><Input type="number" min={0} disabled={!manageSettings} value={v.dueSoonKm} onChange={(e) => setV({ ...v, dueSoonKm: Number(e.target.value) })} /></div>
        {manageSettings && <div className="flex items-end"><Button disabled={save.isPending} onClick={() => save.mutate()}>{t("Save settings")}</Button></div>}
      </div>
    </Card>
  );
}
