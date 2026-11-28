import { useState } from "react";
import { useTranslation } from "react-i18next";
import AlertsTab from "../components/fleet/AlertsTab";
import FleetDashboardTab from "../components/fleet/FleetDashboardTab";
import VehicleDetailDialog from "../components/fleet/VehicleDetailDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import BusesTab from "../components/BusesTab";
import DriversTab from "../components/DriversTab";
import DriverTripTab from "../components/DriverTripTab";
import LiveTrackingTab from "../components/LiveTrackingTab";
import TrackingSetupTab from "../components/TrackingSetupTab";
import RoutesTab from "../components/RoutesTab";
import StudentAssignmentsTab from "../components/StudentAssignmentsTab";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";
import { ShieldAlert } from "lucide-react";
import { useTransportAccess } from "../useTransportAccess";

export default function TransportManagementPage() {
  const { t } = useTranslation("transport");
  const { office, drive, configureAlerts } = useTransportAccess();
  const [vehicleId, setVehicleId] = useState<string | null>(null);

  if (!office && !drive) {
    return (
      <PageContainer>
        <PageHeader title={t("Transport management")} description={t("Fleet, routes, drivers and live tracking.")} />
        <EmptyState
          icon={ShieldAlert}
          title={t("No transport access")}
          description={t("Your role can open Transport but has no transport actions. Ask an administrator to give it Manage transport or Drive a bus trip.")}
        />
      </PageContainer>
    );
  }

  // A driver sees only the trip screen; the office sees everything (and the trip screen if it is also allowed).
  return (
    <PageContainer>
      <PageHeader
        title={t("Transport management")}
        description={t("Manage the bus fleet, drivers, routes and stops, student transport assignments, and live GPS tracking.")}
      />

      <Tabs defaultValue={office ? "dashboard" : "driver"}>
        <TabsList variant="line">
          {office && <TabsTrigger value="dashboard">{t("Dashboard")}</TabsTrigger>}
          {office && <TabsTrigger value="routes">{t("Routes & Stops")}</TabsTrigger>}
          {office && <TabsTrigger value="buses">{t("Buses")}</TabsTrigger>}
          {office && <TabsTrigger value="drivers">{t("Drivers")}</TabsTrigger>}
          {office && <TabsTrigger value="assignments">{t("Student Assignment")}</TabsTrigger>}
          {office && configureAlerts && <TabsTrigger value="alerts">{t("Alerts")}</TabsTrigger>}
          {office && <TabsTrigger value="live">{t("Live Tracking")}</TabsTrigger>}
          {office && <TabsTrigger value="setup">{t("Tracking setup")}</TabsTrigger>}
          {drive && <TabsTrigger value="driver">{t("Driver trip")}</TabsTrigger>}
        </TabsList>
        <TabsContent value="dashboard">
          <FleetDashboardTab onOpenVehicle={setVehicleId} />
          <VehicleDetailDialog busId={vehicleId} open={vehicleId !== null} onOpenChange={(v) => !v && setVehicleId(null)} />
        </TabsContent>
        <TabsContent value="routes">
          <RoutesTab />
        </TabsContent>
        <TabsContent value="buses">
          <BusesTab />
        </TabsContent>
        <TabsContent value="drivers">
          <DriversTab />
        </TabsContent>
        <TabsContent value="assignments">
          <StudentAssignmentsTab />
        </TabsContent>
        <TabsContent value="alerts">
          <AlertsTab />
        </TabsContent>
        <TabsContent value="live">
          <LiveTrackingTab />
        </TabsContent>
        <TabsContent value="setup">
          <TrackingSetupTab />
        </TabsContent>
        <TabsContent value="driver">
          <DriverTripTab />
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
