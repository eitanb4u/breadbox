import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as db from '@/lib/db';

export const keys = {
  inventory: ['inventory'] as const,
  part: (id: string) => ['part', id] as const,
  categories: ['categories'] as const,
  projects: ['projects'] as const,
  project: (id: string) => ['project', id] as const,
  history: ['history'] as const,
  photos: (paths: string[]) => ['photos', ...paths] as const,
};

export const useInventory = () => useQuery({ queryKey: keys.inventory, queryFn: db.listInventory });
export const useCategories = () =>
  useQuery({ queryKey: keys.categories, queryFn: db.listCategories, staleTime: 5 * 60_000 });
export const usePart = (id: string) => useQuery({ queryKey: keys.part(id), queryFn: () => db.getPart(id) });
export const useProjects = () => useQuery({ queryKey: keys.projects, queryFn: db.listProjects });
export const useProject = (id: string) => useQuery({ queryKey: keys.project(id), queryFn: () => db.getProject(id) });
export const useHistory = () => useQuery({ queryKey: keys.history, queryFn: () => db.listHistory() });

/** Signed URLs for private photos, refreshed well before they expire. */
export function usePhotoUrls(paths: (string | null | undefined)[]) {
  const clean = [...new Set(paths.filter((p): p is string => !!p))].sort();
  return useQuery({
    queryKey: keys.photos(clean),
    queryFn: () => db.signPhotoUrls(clean),
    enabled: clean.length > 0,
    staleTime: 6 * 60 * 60_000,
  });
}

/** Everything that changes data invalidates everything that shows it. */
export function useInvalidateAll() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.inventory }),
      qc.invalidateQueries({ queryKey: ['part'] }),
      qc.invalidateQueries({ queryKey: keys.projects }),
      qc.invalidateQueries({ queryKey: ['project'] }),
      qc.invalidateQueries({ queryKey: keys.history }),
      qc.invalidateQueries({ queryKey: keys.categories }),
    ]);
}

/** Optimistic quantity change: the number moves instantly (Doherty threshold). */
export function useSetQuantity() {
  const qc = useQueryClient();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, quantity }: { id: string; quantity: number }) => db.setQuantity(id, quantity),
    onMutate: async ({ id, quantity }) => {
      await qc.cancelQueries({ queryKey: keys.inventory });
      const prev = qc.getQueryData<db.InventoryItem[]>(keys.inventory);
      const patch = (p: db.InventoryItem) =>
        p.id === id ? { ...p, quantity, available: quantity - p.reserved } : p;
      if (prev) qc.setQueryData(keys.inventory, prev.map(patch));
      const prevPart = qc.getQueryData<db.InventoryItem | null>(keys.part(id));
      if (prevPart) qc.setQueryData(keys.part(id), patch(prevPart));
      return { prev, prevPart };
    },
    onError: (_e, { id }, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.inventory, ctx.prev);
      if (ctx?.prevPart) qc.setQueryData(keys.part(id), ctx.prevPart);
    },
    onSettled: invalidate,
  });
}
