import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { reference } from "@finance/contracts";
import { ApiRequestError } from "@finance/client";

import { ConfirmModal } from "@finance/ui/src/shared/ui/overlay";
import { useCategoryCatalog } from "../../reference/hooks/useCategoryCatalog";
import { FormSelectField } from "../../../shared/ui/form";
import { useCategoryImpact, useCategoryMutations } from "../hooks/useCategoryMutations";

interface Props {
  category: reference.Category;
  onOpenChange: (open: boolean) => void;
}

const NONE = "";

/**
 * Deleting one of the person's own categories. If rows use it, says how many (movements,
 * plans, fixed expenses, templates) and asks where they go — another category that
 * fits all of them, or none — before anything happens (specs/044 FR-006).
 */
export function DeleteCategoryConfirm({ category, onOpenChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { remove } = useCategoryMutations();
  const impact = useCategoryImpact(category.id);
  const { categories, nameOf } = useCategoryCatalog();
  const [target, setTarget] = useState(NONE);

  const data = impact.data;
  const used = data
    ? data.transactions + data.installmentPlans + data.recurring + data.templates
    : 0;
  const options = categories
    .filter((c) => c.id !== category.id)
    .filter((c) => {
      if (!data) return false;
      return c.kind === "BOTH" || (c.kind === "EXPENSE" ? !data.hasIncome : !data.hasExpense);
    })
    .map((c) => ({ value: c.id, label: nameOf(c.id) ?? "" }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const groups: [string, number][] = data
    ? [
        ["transactions", data.transactions],
        ["installmentPlans", data.installmentPlans],
        ["recurring", data.recurring],
        ["templates", data.templates],
      ]
    : [];

  function confirm() {
    remove.mutate(
      { id: category.id, replaceWith: target === NONE ? null : target },
      {
        onSuccess: () => {
          toast.success(t("customCategories.deleted"));
          onOpenChange(false);
        },
        onError: (err) => {
          const code = err instanceof ApiRequestError ? err.code : "INTERNAL_ERROR";
          toast.error(t(`errors.${code}`, { defaultValue: t("errors.INTERNAL_ERROR") }));
        },
      },
    );
  }

  return (
    <ConfirmModal
      open
      onOpenChange={onOpenChange}
      title={t("customCategories.delete.title", { name: category.name })}
      description={
        used === 0 ? t("customCategories.delete.unused") : t("customCategories.delete.used")
      }
      confirmLabel={t("common.delete")}
      onConfirm={confirm}
      loading={remove.isPending}
      confirmDisabled={!data}
    >
      {used > 0 ? (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-1 text-sm">
            {groups
              .filter(([, n]) => n > 0)
              .map(([key, n]) => (
                <li key={key}>{t(`customCategories.delete.group.${key}`, { count: n })}</li>
              ))}
          </ul>
          <FormSelectField
            label={t("customCategories.delete.moveTo")}
            value={target}
            onChange={setTarget}
            options={[{ value: NONE, label: t("customCategories.delete.none") }, ...options]}
          />
        </div>
      ) : null}
    </ConfirmModal>
  );
}
