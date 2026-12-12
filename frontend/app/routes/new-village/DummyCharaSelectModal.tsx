import { useState } from "react";

import { selectClass } from "~/components/ui/Input";
import type { Chara, Charachip } from "~/features/charachips/api";
import {
  CharaSelectGrid,
  CharaSelectGroup,
  CharaSelectModal,
} from "~/features/charachips/CharaSelectModal";

const ALL = "all";

/** ダミーキャラを画像から選ぶモーダル。複数キャラチップ利用時はキャラチップで絞り込める。 */
export function DummyCharaSelectModal({
  open,
  charachips,
  onClose,
  onSelect,
}: {
  open: boolean;
  charachips: Charachip[];
  onClose: () => void;
  onSelect: (chara: Chara) => void;
}) {
  const [filter, setFilter] = useState<string>(ALL);
  const multiple = charachips.length >= 2;
  // 絞り込み中のキャラチップが選択から外れていたら全件表示に戻す
  const filtered = charachips.filter((c) => String(c.id) === filter);
  const shown = filtered.length > 0 ? filtered : charachips;

  return (
    <CharaSelectModal open={open} title="ダミーキャラ選択" onClose={onClose}>
      {multiple && (
        <div className="mb-[10px]">
          <select
            aria-label="キャラチップで絞り込み"
            className={selectClass}
            value={filtered.length > 0 ? filter : ALL}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value={ALL}>すべてのキャラチップ</option>
            {charachips.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {multiple
        ? shown.map((chip) => (
            <CharaSelectGroup
              key={chip.id}
              title={chip.name}
              charas={chip.charas.list}
              onSelect={onSelect}
            />
          ))
        : shown.map((chip) => (
            <CharaSelectGrid key={chip.id} charas={chip.charas.list} onSelect={onSelect} />
          ))}
    </CharaSelectModal>
  );
}
