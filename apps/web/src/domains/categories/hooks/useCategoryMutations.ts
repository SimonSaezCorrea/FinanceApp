import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { reference } from "@finance/contracts";

import { categoriesApi } from "../api/categoriesApi";

/** Creating, editing and deleting the person's own categories. A rename or an icon
 * change shows everywhere a category does, and a delete moves rows, so those
 * lists are refreshed with it. */
export function useCategoryMutations() {
  const qc = useQueryClient();
  const refreshCatalogue = () => qc.invalidateQueries({ queryKey: ["categories"] });
  const refreshEverything = () => {
    void refreshCatalogue();
    void qc.invalidateQueries({ queryKey: ["transactions"] });
    void qc.invalidateQueries({ queryKey: ["installments"] });
    void qc.invalidateQueries({ queryKey: ["recurring"] });
    void qc.invalidateQueries({ queryKey: ["movement-templates"] });
  };
  return {
    create: useMutation({
      mutationFn: (body: reference.CreateCategory) => categoriesApi.create(body),
      onSuccess: () => void refreshCatalogue(),
    }),
    update: useMutation({
      mutationFn: (vars: { id: string; body: reference.UpdateCategory }) =>
        categoriesApi.update(vars.id, vars.body),
      onSuccess: refreshEverything,
    }),
    preference: useMutation({
      mutationFn: (vars: { id: string; body: reference.UpdateCategoryPreference }) =>
        categoriesApi.preference(vars.id, vars.body),
      onSuccess: () => void refreshCatalogue(),
    }),
    remove: useMutation({
      mutationFn: (vars: { id: string; replaceWith: string | null }) =>
        categoriesApi.remove(vars.id, { replaceWith: vars.replaceWith }),
      onSuccess: refreshEverything,
    }),
  };
}

/** What deleting a category would move; only asked while the dialog is open. */
export function useCategoryImpact(id: string | null) {
  return useQuery({
    queryKey: ["categories", "impact", id],
    queryFn: () => categoriesApi.impact(id as string),
    enabled: id !== null,
    gcTime: 0,
  });
}
