import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Bars3Icon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";

type SortableListProps<T> = {
  items: T[];
  getId: (item: T) => string;
  onReorder: (items: T[]) => void;
  /** 行の中身。並び替えハンドルは行の左端に付く。 */
  renderItem: (item: T, index: number) => ReactNode;
  /** ハンドルの読み上げ名。 */
  handleLabel?: (item: T) => string;
};

/**
 * ハンドル（≡）をドラッグして並び替える縦リスト。ハンドル以外の部分は通常どおり操作でき、
 * スマホでもハンドルに触れたときだけドラッグになるのでスクロールを邪魔しない。
 */
export function SortableList<T>({
  items,
  getId,
  onReorder,
  renderItem,
  handleLabel,
}: SortableListProps<T>) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map(getId);

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (over == null || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(items, from, to));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className="space-y-[5px]">
          {items.map((item, index) => (
            <SortableRow key={ids[index]} id={ids[index]} label={handleLabel?.(item)}>
              {renderItem(item, index)}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableRow({ id, label, children }: { id: string; label?: string; children: ReactNode }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-[5px] border bg-surface-dim p-[4px] ${
        isDragging ? "relative z-10 border-wm-accent shadow-lg" : "border-border"
      }`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        className="flex h-[40px] w-[28px] shrink-0 cursor-grab touch-none items-center justify-center text-gray-400 active:cursor-grabbing"
        aria-label={label ?? "並び替え"}
        {...attributes}
        {...listeners}
      >
        <Bars3Icon className="size-5" />
      </button>
      {children}
    </li>
  );
}
