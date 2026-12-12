import { ChevronDownIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { type ReactNode, useId } from "react";

/**
 * フォーム内の長い入力ブロックを折りたたむ開閉トグル。
 * 開閉状態は呼び出し側が持つ (エラー時に強制的に開く等の制御をするため)。
 * 閉じているときも `summary` で現在の設定内容を示す。
 */
export function Disclosure({
  label,
  summary,
  open,
  onOpenChange,
  children,
}: {
  label: string;
  summary?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const bodyId = useId();
  const Icon = open ? ChevronDownIcon : ChevronRightIcon;
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => onOpenChange(!open)}
        className="text-wm-accent flex cursor-pointer items-center gap-[4px] py-[4px] hover:underline"
      >
        <Icon className="size-[14px] shrink-0" aria-hidden="true" />
        <span>{label}</span>
        {summary != null && <span className="text-[12px] text-border-soft">（{summary}）</span>}
      </button>
      {open && (
        <div id={bodyId} className="mt-[5px]">
          {children}
        </div>
      )}
    </div>
  );
}
