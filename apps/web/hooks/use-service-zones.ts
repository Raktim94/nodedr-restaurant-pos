// Cormier RMS — service zones (Plage, Terrasse, Restaurant, Bar, Chambre…).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ServiceZoneDto, ServiceZoneUpdateDto } from "@nodedr-restaurant/types";
import { api } from "@/lib/api";

export interface ServiceZone {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export function useServiceZones(branchId: string | null, includeInactive = false) {
  return useQuery({
    queryKey: ["service-zones", branchId, includeInactive],
    queryFn: () =>
      api.get<ServiceZone[]>(`/service-zones?branchId=${branchId}${includeInactive ? "&all=1" : ""}`),
    enabled: !!branchId,
  });
}

function useZoneMutation<T, R = unknown>(branchId: string | null, fn: (v: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["service-zones", branchId] }),
  });
}

export function useCreateServiceZone(branchId: string | null) {
  return useZoneMutation(branchId, (dto: ServiceZoneDto) =>
    api.post<ServiceZone>(`/service-zones?branchId=${branchId}`, dto),
  );
}

export function useCreateDefaultServiceZones(branchId: string | null) {
  return useZoneMutation<void>(branchId, () =>
    api.post<{ created: number }>(`/service-zones/defaults?branchId=${branchId}`),
  );
}

export function useUpdateServiceZone(branchId: string | null) {
  return useZoneMutation(branchId, ({ id, dto }: { id: string; dto: ServiceZoneUpdateDto }) =>
    api.patch<ServiceZone>(`/service-zones/${id}?branchId=${branchId}`, dto),
  );
}

export function useDeleteServiceZone(branchId: string | null) {
  return useZoneMutation(branchId, (id: string) =>
    api.delete<{ deleted: boolean; deactivated: boolean }>(`/service-zones/${id}?branchId=${branchId}`),
  );
}
