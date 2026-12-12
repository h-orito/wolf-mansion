import { type ReactNode, useState } from "react";
import { useFormContext, useFormState, useWatch } from "react-hook-form";

import { Button } from "~/components/ui/Button";
import { Disclosure } from "~/components/ui/Disclosure";
import { fieldErrorClass } from "~/components/ui/Form";
import type { NewVillageFormInput } from "./schema";

type SayRestrictListName = "sayRestrictList" | "skillSayRestrictList" | "rpSayRestrictList";

export type SayRestrictRowLabel = { key: string; label: string };

const tableClass =
  "border-collapse text-[10.32px] " +
  "[&_th]:border [&_th]:border-border [&_th]:p-[5px] [&_th]:text-left [&_th]:align-middle " +
  "[&_td]:border [&_td]:border-border [&_td]:p-[5px] [&_td]:align-middle";

const numberInputClass =
  "h-[30px] w-[135px] bg-white px-[10px] py-[5px] text-ink-strong disabled:bg-disabled";

function toNullableNumber(value: unknown): number | null {
  return value === "" || value == null ? null : Number(value);
}

/**
 * 発言制限テーブル (制限チェック + 1回あたりの文字数 * 1日あたりの回数)。
 * 行ラベルは静的 prop、値はフォーム state で持つ。チェックなしの行は無制限扱いのため
 * 入力を無効化する。
 */
export function SayRestrictionTable({
  name,
  targetHeader,
  rows,
}: {
  name: SayRestrictListName;
  targetHeader: string;
  rows: SayRestrictRowLabel[];
}) {
  return (
    <table className={tableClass}>
      <thead>
        <tr>
          <th>{targetHeader}</th>
          <th>制限</th>
          <th>1回あたりの発言文字数 * 1日あたりの発言回数</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <SayRestrictRow key={row.key} name={name} index={index} label={row.label} />
        ))}
      </tbody>
    </table>
  );
}

/**
 * 発言制限テーブルを折りたたみ表示にしたもの。閉じていても制限ありの行数を要約で示し、
 * テーブル内に検証エラーがあるときは見えるように自動で開く。
 */
export function CollapsibleSayRestriction({
  label,
  name,
  targetHeader,
  rows,
  children,
}: {
  /** 開閉ボタンの文言 (同じフォームに複数あるため対象がわかるようにする) */
  label: string;
  name: SayRestrictListName;
  targetHeader: string;
  rows: SayRestrictRowLabel[];
  /** テーブルの下に出す補足 (開いているときのみ表示) */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const list = useWatch<NewVillageFormInput>({ name }) as { restrict: boolean }[] | undefined;
  const { errors } = useFormState<NewVillageFormInput>({ name });
  // エラーがある間は開いたままにする (閉じるとエラー箇所が見えなくなるため)。
  // エラー解消後も入力中の表が急に閉じないよう、開閉 state 自体を開に寄せる。
  const hasError = errors[name] != null;
  if (hasError && !open) setOpen(true);
  const restrictedCount = (list ?? []).filter((row) => row.restrict).length;
  const summary =
    restrictedCount === 0
      ? "制限なし"
      : `${restrictedCount}/${rows.length} ${targetHeader}に制限あり`;
  return (
    <Disclosure label={label} summary={summary} open={open} onOpenChange={setOpen}>
      <SayRestrictionTable name={name} targetHeader={targetHeader} rows={rows} />
      {children}
    </Disclosure>
  );
}

function SayRestrictRow({
  name,
  index,
  label,
}: {
  name: SayRestrictListName;
  index: number;
  label: string;
}) {
  const { register, getFieldState, formState } = useFormContext<NewVillageFormInput>();
  const restrict = useWatch<NewVillageFormInput>({ name: `${name}.${index}.restrict` }) as boolean;
  const lengthError = getFieldState(`${name}.${index}.length`, formState).error;
  const countError = getFieldState(`${name}.${index}.count`, formState).error;
  const error = lengthError ?? countError;
  return (
    <tr>
      <td>{label}</td>
      <td>
        <input
          type="checkbox"
          className="block h-[20px] w-[20px]"
          aria-label={`${label} 制限`}
          {...register(`${name}.${index}.restrict`)}
        />
      </td>
      <td>
        <div className="flex items-stretch">
          <input
            type="number"
            className={`${numberInputClass} rounded-l-[4px]`}
            placeholder="400"
            disabled={!restrict}
            aria-label={`${label} 発言文字数`}
            {...register(`${name}.${index}.length`, { setValueAs: toNullableNumber })}
          />
          <span className="flex items-center bg-surface-raised p-[5px] text-[12px]">{" * "}</span>
          <input
            type="number"
            className={`${numberInputClass} rounded-r-[4px]`}
            placeholder="20"
            disabled={!restrict}
            aria-label={`${label} 発言回数`}
            {...register(`${name}.${index}.count`, { setValueAs: toNullableNumber })}
          />
        </div>
        {error && <p className={fieldErrorClass}>{error.message}</p>}
      </td>
    </tr>
  );
}

type SayRestrictValue = { restrict: boolean; length: number | null; count: number | null };

/** 導師の役職コード。 */
const GURU_SKILL_CODE = "GURU";

/** 既定の 1 回あたりの発言文字数 (発言回数 0 の行でも入力欄が空にならないよう入れる)。 */
const DEFAULT_SAY_LENGTH = 400;

/**
 * 役職別の発言制限テーブルの全行を、行ごとに決めた値で上書きする関数を返す。
 * 範囲外の値がコピーされた場合もエラーが出るよう、上書き後にまとめて再検証する。
 */
function useApplySayRestrict() {
  const { getValues, setValue, trigger } = useFormContext<NewVillageFormInput>();
  return (resolve: (row: NewVillageFormInput["sayRestrictList"][number]) => SayRestrictValue) => {
    getValues("sayRestrictList").forEach((row, index) => {
      const value = resolve(row);
      setValue(`sayRestrictList.${index}.restrict`, value.restrict, { shouldDirty: true });
      setValue(`sayRestrictList.${index}.length`, value.length, { shouldDirty: true });
      setValue(`sayRestrictList.${index}.count`, value.count, { shouldDirty: true });
    });
    void trigger("sayRestrictList");
  };
}

/** 役職別の発言制限をワンタップで設定するボタン群 (村人の設定を全てにコピー / 全員無言 / 導師のみ2発言可)。 */
export function SayRestrictShortcutButtons() {
  const { getValues } = useFormContext<NewVillageFormInput>();
  const apply = useApplySayRestrict();
  const silent = (row: SayRestrictValue): SayRestrictValue => ({
    restrict: true,
    length: row.length ?? DEFAULT_SAY_LENGTH,
    count: 0,
  });
  const copyFirstRowToAll = () => {
    const first = getValues("sayRestrictList")[0];
    if (!first) return;
    apply(() => ({ restrict: first.restrict, length: first.length, count: first.count }));
  };
  const allSilent = () => apply(silent);
  const onlyGuruTwice = () =>
    apply((row) =>
      row.skillCode === GURU_SKILL_CODE
        ? { restrict: true, length: DEFAULT_SAY_LENGTH, count: 2 }
        : silent(row),
    );
  return (
    <div className="flex flex-wrap gap-[5px]">
      <Button variant="info" size="xs" onClick={copyFirstRowToAll}>
        村人の設定を全てにコピー
      </Button>
      <Button variant="info" size="xs" onClick={allSilent}>
        全員無言
      </Button>
      <Button variant="info" size="xs" onClick={onlyGuruTwice}>
        導師のみ2発言可
      </Button>
    </div>
  );
}
