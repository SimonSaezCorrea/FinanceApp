import type { reference } from "@finance/contracts";

import { apiFetch } from "@finance/client";

/** The person's own categories (specs/044); the catalogue itself is read by `domains/reference`. */
export const categoriesApi = {
  create: (body: reference.CreateCategory) =>
    apiFetch<reference.Category>("/categories", { method: "POST", body: JSON.stringify(body) }),

  update: (id: string, body: reference.UpdateCategory) =>
    apiFetch<reference.Category>(`/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  preference: (id: string, body: reference.UpdateCategoryPreference) =>
    apiFetch<reference.Category>(`/categories/${id}/preference`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  remove: (id: string, body: reference.RemoveCategory) =>
    apiFetch<void>(`/categories/${id}`, { method: "DELETE", body: JSON.stringify(body) }),

  impact: (id: string) =>
    apiFetch<reference.CategoryDeletionImpact>(`/categories/${id}/deletion-impact`),
};
