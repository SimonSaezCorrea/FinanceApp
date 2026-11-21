import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  type DropAnimation,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  defaultDropAnimationSideEffects,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { type ReactNode, useState, useImperativeHandle, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { toast } from "sonner";

import type { accounts, wallet } from "@finance/contracts";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { Button } from "@finance/ui/src/shared/ui/button";
import { ErrorState } from "../../../shared/ui/states";
import { AccountVisualCard } from "../../accounts/components/AccountVisualCard";
import { CardTileSkeleton } from "../../accounts/components/CardTileSkeleton";
import { useWallet, useWalletMutations } from "../hooks/useWallet";
import { WALLET_MAX } from "../lib/walletDraft";
import { HelpButton } from "../../help/components/HelpButton";
import { WalletAddModal } from "./WalletAddModal";

// `[&>*]:max-w-md` caps each CELL: AccountVisualCard no longer caps itself (the
// account aside needs it to grow with its column), so the wallet keeps its tiles
// card-shaped here instead of stretching them into banners on a wide screen.
const GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3 [&>*]:w-full [&>*]:max-w-md";

/** Smoothly fly the overlay into its (already-reordered) final slot instead of popping out. */
const dropAnimation: DropAnimation = {
  duration: 220,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: "0" } } }),
};

interface Resolved {
  item: wallet.WalletItem;
  account: accounts.BankAccount;
  card?: accounts.Card;
}

/** Resolve a wallet item (card or account pin) against the loaded accounts. */
function resolve(item: wallet.WalletItem, list: accounts.BankAccount[]): Resolved | null {
  if (item.cardId) {
    const account = list.find((a) => a.cards.some((c) => c.id === item.cardId));
    const card = account?.cards.find((c) => c.id === item.cardId);
    return account && card ? { item, account, card } : null;
  }
  if (item.accountId) {
    const account = list.find((a) => a.id === item.accountId);
    return account ? { item, account } : null;
  }
  return null;
}

/** "Your wallet" — user-curated. Reorder/remove live behind an "Organize" mode (drag + arrows). */
export function WalletCards({
  accountList,
  holder,
  fill = false,
  editorRef,
}: {
  accountList: accounts.BankAccount[];
  holder?: string;
  /** Lets the Panel open the "Arma tu cartera" editor (the first-steps guide). */
  editorRef?: Ref<{ open: () => void }>;
  /** Take the parent's full height and scroll the tiles inside it (the Panel's one-screen
   * desktop layout), instead of capping at a fixed height. */
  fill?: boolean;
}) {
  const { t } = useTranslation();
  const { data: walletItems, isLoading, isError, error, refetch } = useWallet();
  const { reorder, remove } = useWalletMutations();
  const [addOpen, setAddOpen] = useState(false);
  // Bumped on every open: remounts the editor so its draft starts from the saved wallet.
  const [editorSession, setEditorSession] = useState(0);
  const openEditor = () => {
    setEditorSession((n) => n + 1);
    setAddOpen(true);
  };
  useImperativeHandle(editorRef, () => ({ open: openEditor }));
  const [organizing, setOrganizing] = useState(false);

  const items = walletItems ?? [];
  // At most WALLET_MAX on the Panel, even for a wallet saved before the limit.
  const resolved = items
    .map((i) => resolve(i, accountList))
    .filter((r): r is Resolved => r !== null)
    .slice(0, WALLET_MAX);
  const full = resolved.length >= WALLET_MAX;

  function onRemove(id: string) {
    remove.mutate(id, { onSuccess: () => toast.success(t("wallet.removed")) });
  }

  return (
    <div className={cn("flex flex-col gap-3", fill && "min-h-0 flex-1")}>
      <div className="flex h-8 shrink-0 items-center justify-between">
        <span className="flex items-center gap-0.5">
          <span className="text-sm font-medium text-muted-foreground">{t("dashboard.wallet")}</span>
          <HelpButton screen="dashboard.wallet" className="h-8 w-8" />
        </span>
        {/* Height reserved above so this button's arrival doesn't push the grid
            down. Hidden while loading: whether it belongs depends on whether the
            wallet turns out to have anything pinned. */}
        {!isLoading && resolved.length > 0 ? (
          <span className="flex items-center gap-1">
            {/* A full wallet has no "Añadir" tile, so editing lives up here. */}
            {full && !organizing ? (
              <Button variant="ghost" size="sm" onClick={openEditor}>
                <Pencil className="h-4 w-4" aria-hidden />
                {t("wallet.editor.edit")}
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={() => setOrganizing((v) => !v)}>
              {organizing ? (
                <>
                  <Check className="h-4 w-4" aria-hidden />
                  {t("wallet.done")}
                </>
              ) : (
                <>
                  <ArrowLeftRight className="h-4 w-4" aria-hidden />
                  {t("wallet.organize")}
                </>
              )}
            </Button>
          </span>
        ) : null}
      </div>

      <WalletAddModal
        key={editorSession}
        open={addOpen}
        onOpenChange={setAddOpen}
        pinned={items}
        holder={holder}
      />

      <div
        className={cn(
          "scrollbar-thin -m-1 overflow-y-auto p-1",
          fill ? "min-h-0 flex-1" : "max-h-[28rem]",
        )}
      >
        {/* Until the pins are known, an empty grid would render the genuine "your
            wallet is empty, add something" state — a claim we can't make yet, and
            one the arriving cards then contradict. Placeholders instead. */}
        {isLoading ? (
          <div className={GRID}>
            <CardTileSkeleton />
            <CardTileSkeleton />
          </div>
        ) : isError ? (
          // A failed load is not an empty wallet: offering "Añadir" here would
          // invite overwriting pins the user already has.
          <ErrorState inline error={error} onRetry={() => void refetch()} />
        ) : organizing ? (
          <WalletOrganizer
            resolved={resolved}
            holder={holder}
            onReorder={(ids) => reorder.mutate(ids)}
            onRemove={onRemove}
            reordering={reorder.isPending}
          />
        ) : (
          <div className={GRID}>
            {resolved.map((r) => (
              <Link key={r.item.id} to={`/accounts/${r.account.id}`} className="block">
                <AccountVisualCard
                  account={r.account}
                  card={r.card}
                  accountOnly={!r.card}
                  holder={holder}
                />
              </Link>
            ))}
            {full ? null : (
              <button
                type="button"
                onClick={openEditor}
                className="flex h-[12.5rem] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
              >
                <Plus className="h-6 w-6" aria-hidden />
                <span className="text-sm font-medium">{t("wallet.add")}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Sortable grid (drag + arrows). Isolated so @dnd-kit hooks only run in organize mode. */
function WalletOrganizer({
  resolved,
  holder,
  onReorder,
  onRemove,
  reordering,
}: {
  resolved: Resolved[];
  holder?: string;
  onReorder: (ids: string[]) => void;
  onRemove: (id: string) => void;
  reordering: boolean;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  // Order override applied synchronously on drop, so the grid re-sorts in the same
  // tick the drag ends — otherwise it waits for the reorder mutation's optimistic
  // cache update (a tick later) and briefly flashes the pre-drop order.
  const [orderOverride, setOrderOverride] = useState<string[] | null>(null);
  const baseIds = resolved.map((r) => r.item.id);
  const overrideValid =
    orderOverride !== null &&
    orderOverride.length === baseIds.length &&
    orderOverride.every((id) => baseIds.includes(id));
  const ids = overrideValid ? (orderOverride as string[]) : baseIds;
  const ordered = ids
    .map((id) => resolved.find((r) => r.item.id === id))
    .filter((r): r is Resolved => !!r);
  const active = resolved.find((r) => r.item.id === activeId);

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    const next = arrayMove(ids, index, target);
    setOrderOverride(next);
    onReorder(next);
  }

  function onDragStart({ active }: DragStartEvent) {
    setActiveId(String(active.id));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    const next = arrayMove(ids, from, to);
    setOrderOverride(next);
    onReorder(next);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <div className={GRID}>
          {ordered.map((r, i) => (
            <SortableCard
              key={r.item.id}
              resolved={r}
              index={i}
              count={ordered.length}
              holder={holder}
              onMove={move}
              onRemove={onRemove}
              moveDisabled={reordering}
            />
          ))}
        </div>
      </SortableContext>
      <DragOverlay dropAnimation={dropAnimation}>
        {active ? (
          <div className="rounded-2xl shadow-2xl ring-2 ring-primary">
            <AccountVisualCard
              account={active.account}
              card={active.card}
              accountOnly={!active.card}
              holder={holder}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function SortableCard({
  resolved,
  index,
  count,
  holder,
  onMove,
  onRemove,
  moveDisabled,
}: {
  resolved: Resolved;
  index: number;
  count: number;
  holder?: string;
  onMove: (index: number, delta: number) => void;
  onRemove: (id: string) => void;
  moveDisabled: boolean;
}) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: resolved.item.id,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div ref={setNodeRef} style={style} className={cn("relative", isDragging && "opacity-0")}>
      <div
        {...attributes}
        {...listeners}
        className="cursor-grab touch-none rounded-2xl ring-2 ring-primary/50 active:cursor-grabbing"
      >
        <AccountVisualCard
          account={resolved.account}
          card={resolved.card}
          accountOnly={!resolved.card}
          holder={holder}
        />
        <span className="absolute left-2 top-2 rounded-md bg-black/40 p-1 text-white">
          <GripVertical className="h-4 w-4" aria-hidden />
        </span>
      </div>
      <div className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-1">
        <IconBtn
          label={t("wallet.moveLeft")}
          disabled={index === 0 || moveDisabled}
          onClick={() => onMove(index, -1)}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </IconBtn>
        <IconBtn label={t("wallet.remove")} onClick={() => onRemove(resolved.item.id)}>
          <Trash2 className="h-4 w-4" aria-hidden />
        </IconBtn>
        <IconBtn
          label={t("wallet.moveRight")}
          disabled={index === count - 1 || moveDisabled}
          onClick={() => onMove(index, 1)}
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </IconBtn>
      </div>
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70 disabled:opacity-30"
    >
      {children}
    </button>
  );
}
