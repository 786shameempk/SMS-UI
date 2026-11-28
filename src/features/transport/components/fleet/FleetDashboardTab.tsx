import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Bus, Fuel, Gauge, IndianRupee, Route, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { StatCard } from "@/components/ui/stat-card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency, formatNumber } from "@/utils/format";
import { listRoutes } from "../../api";
import { FleetAttentionCard, FleetSettingsCard } from "./FleetAttentionCard";
import { FUEL_TYPES, getFleetDashboard, type BusStatusApi, type FuelType } from "../../fleetApi";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const money = (v: number | null | undefined) => (v == null ? "—" : formatCurrency(v));
const num = (v: number | null | undefined, digits = 1) => (v == null ? "—" : formatNumber(v, { maximumFractionDigits: digits }));

/** Operations dashboard: fleet counts, distance and fuel for all transport staff; income/expense/net and per-km figures only for those who may see financials. */
export default function FleetDashboardTab({ onOpenVehicle }: { onOpenVehicle?: (busId: string) => void }) {
  const { t } = useTranslation("transport");
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(iso(now));
  const [routeId, setRouteId] = useState("");
  const [fuelType, setFuelType] = useState("");
  const [status, setStatus] = useState("");

  const filters = useMemo(
    () => ({ from, to, routeId: routeId || undefined, fuelType: (fuelType || undefined) as FuelType | undefined, status: (status || undefined) as BusStatusApi | undefined }),
    [from, to, routeId, fuelType, status],
  );
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["transport", "fleet-dashboard", filters], queryFn: () => getFleetDashboard(filters) });
  const { data: routes = [] } = useQuery({ queryKey: ["transport", "routes"], queryFn: listRoutes });

  const fin = data?.financial ?? null;
  const net = fin?.netOperatingResult ?? 0;

  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1.5">
          <Label htmlFor="fd-from">{t("From")}</Label>
          <Input id="fd-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fd-to">{t("To")}</Label>
          <Input id="fd-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>{t("Route")}</Label>
          <NativeSelect aria-label={t("Route")} value={routeId} onChange={(e) => setRouteId(e.target.value)}>
            <option value="">{t("All routes")}</option>
            {routes.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label>{t("Fuel type")}</Label>
          <NativeSelect aria-label={t("Fuel type")} value={fuelType} onChange={(e) => setFuelType(e.target.value)}>
            <option value="">{t("All fuel types")}</option>
            {FUEL_TYPES.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label>{t("Vehicle status")}</Label>
          <NativeSelect aria-label={t("Vehicle status")} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t("All statuses")}</option>
            <option value="Active">{t("Active")}</option>
            <option value="Maintenance">{t("Maintenance")}</option>
            <option value="Inactive">{t("Inactive")}</option>
          </NativeSelect>
        </div>
      </Card>

      <FleetAttentionCard onOpenVehicle={onOpenVehicle} />

      {isLoading && <LoadingState label={t("Loading dashboard…")} />}
      {isError && <ErrorState onRetry={() => refetch()} />}

      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t("Vehicles")} value={data.fleet.total} icon={Bus} tone="info" hint={t("{{a}} active · {{m}} in maintenance · {{i}} inactive", { a: data.fleet.active, m: data.fleet.maintenance, i: data.fleet.inactive })} />
            <StatCard label={t("Distance travelled")} value={data.kmTravelled == null ? "—" : `${num(data.kmTravelled, 0)} km`} icon={Route} tone="brand" hint={t("From odometer readings in the period")} />
            <StatCard label={t("Fuel used")} value={`${num(data.fuel.litres)} L`} icon={Fuel} tone="warning" hint={data.fuel.kmPerLitre == null ? t("Mileage needs two full-tank fills with odometer") : t("{{v}} km per litre", { v: num(data.fuel.kmPerLitre, 2) })} />
            {fin && <StatCard label={t("Fuel cost")} value={money(fin.fuelCost)} icon={Gauge} tone="neutral" hint={data.fuel.costPerKm == null ? undefined : t("{{v}} per km", { v: money(data.fuel.costPerKm) })} />}
          </div>

          {fin ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label={t("Income")} value={money(fin.income)} icon={TrendingUp} tone="success" hint={fin.unallocatedIncome > 0 ? t("{{v}} unallocated, not counted per vehicle", { v: money(fin.unallocatedIncome) }) : undefined} />
                <StatCard label={t("Expenses")} value={money(fin.expense)} icon={TrendingDown} tone="danger" hint={fin.pendingExpenses > 0 ? t("{{n}} awaiting approval, not counted", { n: fin.pendingExpenses }) : undefined} />
                <StatCard label={t("Net operating result")} value={money(fin.netOperatingResult)} icon={Wallet} tone={net >= 0 ? "success" : "danger"} hint={t("Income − Expenses")} />
                <StatCard label={t("Cost / Income per km")} value={`${money(fin.costPerKm)} / ${money(fin.incomePerKm)}`} icon={IndianRupee} tone="info" hint={t("Expenses ÷ km, Income ÷ km")} />
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                  <h3 className="mb-3 text-sm font-semibold">{t("Expenses by category")}</h3>
                  {fin.expenseByCategory.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("No expenses in this period.")}</p>
                  ) : (
                    <ul className="space-y-2">
                      {fin.expenseByCategory.map((c) => (
                        <li key={c.category} className="space-y-1">
                          <div className="flex justify-between text-sm"><span>{c.category}</span><span className="tabular-nums">{money(c.amount)}</span></div>
                          <div className="h-1.5 rounded-full bg-secondary"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${fin.expense > 0 ? Math.max(2, (c.amount / fin.expense) * 100) : 0}%` }} /></div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <Card className="p-4">
                  <h3 className="mb-3 text-sm font-semibold">{t("Monthly income and expenses")}</h3>
                  {fin.monthly.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("Nothing recorded in this period.")}</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow><TableHead>{t("Month")}</TableHead><TableHead className="text-right">{t("Income")}</TableHead><TableHead className="text-right">{t("Expenses")}</TableHead><TableHead className="text-right">{t("Net")}</TableHead></TableRow>
                      </TableHeader>
                      <TableBody>
                        {fin.monthly.map((m) => (
                          <TableRow key={m.month}>
                            <TableCell>{m.month}</TableCell>
                            <TableCell className="text-right tabular-nums">{money(m.income)}</TableCell>
                            <TableCell className="text-right tabular-nums">{money(m.expense)}</TableCell>
                            <TableCell className="text-right tabular-nums">{money(m.income - m.expense)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </Card>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{t("Income and expense figures are hidden for your role.")}</p>
          )}

          <Card className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Vehicle")}</TableHead>
                  <TableHead>{t("Status")}</TableHead>
                  <TableHead className="text-right">{t("Km")}</TableHead>
                  <TableHead className="text-right">{t("Fuel (L)")}</TableHead>
                  <TableHead className="text-right">{t("Km/L")}</TableHead>
                  {fin && (
                    <>
                      <TableHead className="text-right">{t("Income")}</TableHead>
                      <TableHead className="text-right">{t("Expenses")}</TableHead>
                      <TableHead className="text-right">{t("Net")}</TableHead>
                      <TableHead className="text-right">{t("Cost/km")}</TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.vehicles.length === 0 && (
                  <TableRow><TableCell colSpan={fin ? 9 : 5} className="text-center text-sm text-muted-foreground">{t("No vehicles match these filters.")}</TableCell></TableRow>
                )}
                {data.vehicles.map((v) => (
                  <TableRow key={v.busId} className={onOpenVehicle ? "cursor-pointer" : undefined} onClick={() => onOpenVehicle?.(v.busId)}>
                    <TableCell><p className="font-medium">{v.regNumber}</p><p className="text-xs text-muted-foreground">{v.model} · {v.fuelType}</p></TableCell>
                    <TableCell>{v.status}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(v.kmTravelled, 0)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(v.fuelLitres)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(v.kmPerLitre, 2)}</TableCell>
                    {fin && (
                      <>
                        <TableCell className="text-right tabular-nums">{money(v.income)}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(v.expense)}</TableCell>
                        <TableCell className={`text-right tabular-nums ${(v.netOperatingResult ?? 0) < 0 ? "text-destructive-strong" : ""}`}>{money(v.netOperatingResult)}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(v.costPerKm)}</TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </>
      )}

      <FleetSettingsCard />
    </div>
  );
}
