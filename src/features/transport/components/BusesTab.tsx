import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react";
import VehicleDetailDialog from "./fleet/VehicleDetailDialog";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { DataTable, DataTableToolbar } from "@/components/tables/DataTable";
import ConfirmDialog from "@/components/dialogs/ConfirmDialog";
import { BUS_STATUS_CONFIG } from "../constants";
import { createBus, deleteBus, listBuses, updateBus } from "../api";
import type { Bus, BusFormValues } from "../types";
import BusFormDialog from "./BusFormDialog";
import { RowActions } from "@/components/ui/row-actions";

export default function BusesTab() {
  const { t } = useTranslation("transport");
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Bus | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Bus | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const { data: buses = [], isLoading, isError, refetch } = useQuery({ queryKey: ["transport", "buses"], queryFn: listBuses });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["transport"] });

  const createMutation = useMutation({
    mutationFn: createBus,
    onSuccess: () => {
      invalidate();
      toast.success(t("Bus added"));
      setFormOpen(false);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("Could not add bus")),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: BusFormValues }) => updateBus(id, values),
    onSuccess: () => {
      invalidate();
      toast.success(t("Bus updated"));
      setFormOpen(false);
      setEditing(null);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("Could not update bus")),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteBus,
    onSuccess: () => {
      invalidate();
      toast.success(t("Bus deleted"));
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("Could not delete bus")),
  });

  const columns: ColumnDef<Bus, unknown>[] = [
    {
      accessorKey: "regNumber",
      header: t("Registration"),
      cell: ({ row }) => (
        <div>
          <p className="text-sm font-medium text-foreground">{row.original.regNumber}</p>
          <p className="text-xs text-muted-foreground">{row.original.model}</p>
        </div>
      ),
    },
    {
      id: "capacity",
      header: t("Capacity"),
      cell: ({ row }) => <span className="text-sm text-secondary-foreground">{t("{{seats}} seats", { seats: row.original.capacity })}</span>,
    },
    {
      id: "year",
      header: t("Manufacture year"),
      cell: ({ row }) => <span className="text-sm text-secondary-foreground">{row.original.manufactureYear}</span>,
    },
    {
      id: "gps",
      header: t("GPS device"),
      cell: ({ row }) => <span className="text-sm text-secondary-foreground">{row.original.gpsDeviceId ?? "—"}</span>,
    },
    {
      id: "status",
      header: t("Status"),
      cell: ({ row }) => {
        const config = BUS_STATUS_CONFIG[row.original.status];
        return <Badge variant={config.variant}>{t(config.label)}</Badge>;
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const bus = row.original;
        return (
          <RowActions>
            <DropdownMenuItem onClick={() => setDetailId(bus.id)}>
              <Eye className="w-3.5 h-3.5" />
              {t("Vehicle details")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setEditing(bus);
                setFormOpen(true);
              }}
            >
              <Pencil className="w-3.5 h-3.5" />
              {t("Edit")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setDeleteTarget(bus)} variant="destructive">
              <Trash2 className="w-3.5 h-3.5" />
              {t("Delete")}
            </DropdownMenuItem>
          </RowActions>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <DataTableToolbar>
        <p className="text-sm text-muted-foreground">{t("Manage the fleet of vehicles used to run transport routes.")}</p>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus className="w-4 h-4" />
          {t("New bus")}
        </Button>
      </DataTableToolbar>

      <DataTable searchable columns={columns} data={buses} isLoading={isLoading} isError={isError} onRetry={() => refetch()} emptyMessage={t("No buses in the fleet yet.")} pageSize={8} />

      <BusFormDialog
        open={formOpen}
        onOpenChange={(v) => {
          setFormOpen(v);
          if (!v) setEditing(null);
        }}
        bus={editing}
        submitting={createMutation.isPending || updateMutation.isPending}
        onSubmit={async (values) => {
          if (editing) await updateMutation.mutateAsync({ id: editing.id, values });
          else await createMutation.mutateAsync(values);
        }}
      />

      <VehicleDetailDialog busId={detailId} open={detailId !== null} onOpenChange={(v) => !v && setDetailId(null)} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={t("Delete bus")}
        description={t('Delete "{{name}}"? This cannot be undone.', { name: deleteTarget?.regNumber })}
        confirmLabel={t("Delete")}
        confirmVariant="destructive"
        submitting={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
