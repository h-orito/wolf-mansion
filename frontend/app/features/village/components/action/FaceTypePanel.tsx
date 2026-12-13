import { XMarkIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";

import { AlertList, ErrorMessage } from "~/components/ui/Alert";
import { Button } from "~/components/ui/Button";
import { ButtonRadioGroup } from "~/components/ui/ButtonRadioGroup";
import { inputClass } from "~/components/ui/Input";
import { MultiFileUpload } from "~/components/ui/MultiFileUpload";
import { Panel } from "~/components/ui/Panel";
import { SortableList } from "~/components/ui/SortableList";
import { useToast } from "~/components/ui/Toast";
import {
  addVillageFaceTypes,
  modifyVillageFaceTypes,
  type ParticipantSituationView,
} from "~/features/village/api";
import { useVillageId } from "~/features/village/VillageContext";
import { useVillageInvalidate } from "~/features/village/useVillage";
import { useAsyncAction } from "~/lib/useAsyncAction";

const FACE_TYPE_NAME_MAX = 5;
const MAX_FILES_PER_REQUEST = 20;

export function FaceTypePanel({ mySituation }: { mySituation: ParticipantSituationView }) {
  const images = mySituation.myself?.chara.images.list ?? [];
  // 追加・並び替えの反映後に編集フォームを作り直すため、並び順と枚数をキーにする
  const imagesKey = images.map((img) => img.faceType.code).join(",");
  return (
    <Panel title="表情差分" storageKey="facetypeform" fixable>
      <div className="space-y-[15px]">
        {images.length > 0 && <ModifyFaceTypesForm key={imagesKey} images={images} />}
        <AddFaceTypesForm />
      </div>
    </Panel>
  );
}

type CharaImage = {
  faceType: { code: string; name: string };
  url: string;
  isDisplay: boolean;
};

const isValidName = (name: string) => name.length >= 1 && name.length <= FACE_TYPE_NAME_MAX;

function ModifyFaceTypesForm({ images }: { images: CharaImage[] }) {
  const villageId = useVillageId();
  const invalidate = useVillageInvalidate();
  const [items, setItems] = useState(() =>
    images.map((img) => ({
      code: img.faceType.code,
      name: img.faceType.name,
      isDisplay: img.isDisplay,
      url: img.url,
    })),
  );
  const showToast = useToast((s) => s.show);
  const { error, submitting, execute } = useAsyncAction();

  const updateItem = (code: string, patch: Partial<(typeof items)[0]>) => {
    setItems((prev) => prev.map((item) => (item.code === code ? { ...item, ...patch } : item)));
  };

  const submit = () =>
    execute(async () => {
      await modifyVillageFaceTypes(
        villageId,
        items.map((item) => ({ code: item.code, name: item.name, isDisplay: item.isDisplay })),
      );
      showToast("表情差分を更新しました");
      await invalidate();
    }, "表情差分の更新に失敗しました");

  return (
    <div className="space-y-[10px]">
      <strong>表情差分編集</strong>
      <AlertList>
        <li>表情差分名は1～5文字で入力してください。</li>
        <li>左端の ≡ をドラッグして並び替えられます。先頭の画像が代表画像になります。</li>
        <li>
          非表示にした表情差分は発言欄の候補に出てこなくなります（過去の発言の画像は消えません）。
        </li>
        <li>名前・表示・並び順は「表情差分を更新する」で反映されます。</li>
      </AlertList>
      <ErrorMessage error={error} />
      <SortableList
        items={items}
        getId={(item) => item.code}
        onReorder={setItems}
        handleLabel={(item) => `並び替え ${item.name}`}
        renderItem={(item, index) => (
          <>
            <div className="relative shrink-0">
              <img
                src={item.url}
                alt={item.name}
                width={50}
                height={50}
                className={item.isDisplay ? "" : "opacity-40"}
              />
              {index === 0 && (
                <span className="absolute top-0 left-0 bg-warning px-[3px] text-[10px] leading-[14px] text-black">
                  代表
                </span>
              )}
            </div>
            <input
              type="text"
              className={`${inputClass} min-w-0 flex-1`}
              value={item.name}
              maxLength={FACE_TYPE_NAME_MAX}
              onChange={(e) => updateItem(item.code, { name: e.target.value })}
              aria-label={`表情差分名 ${item.code}`}
            />
            <div className="shrink-0">
              <ButtonRadioGroup
                options={[
                  { value: true, label: "表示" },
                  { value: false, label: "非表示" },
                ]}
                value={item.isDisplay}
                onChange={(v) => updateItem(item.code, { isDisplay: v })}
                ariaLabel={`表示切替 ${item.code}`}
                variant="outline"
              />
            </div>
          </>
        )}
      />
      <div className="flex justify-end">
        <Button
          onClick={submit}
          disabled={submitting || items.some((item) => !isValidName(item.name))}
        >
          表情差分を更新する
        </Button>
      </div>
    </div>
  );
}

type PendingImage = { key: number; file: File; url: string; name: string };

function AddFaceTypesForm() {
  const villageId = useVillageId();
  const invalidate = useVillageInvalidate();
  const [pending, setPending] = useState<PendingImage[]>([]);
  const nextKey = useRef(0);
  const showToast = useToast((s) => s.show);
  const { error, submitting, execute } = useAsyncAction();

  // 画面を離れたときにプレビュー用 URL を解放する
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  useEffect(() => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  const addFiles = (files: File[]) => {
    const room = MAX_FILES_PER_REQUEST - pending.length;
    const added = files.slice(0, Math.max(room, 0)).map((file) => ({
      key: nextKey.current++,
      file,
      url: URL.createObjectURL(file),
      name: "",
    }));
    setPending((prev) => [...prev, ...added]);
  };

  const remove = (key: number) => {
    setPending((prev) => {
      const target = prev.find((p) => p.key === key);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((p) => p.key !== key);
    });
  };

  const rename = (key: number, name: string) => {
    setPending((prev) => prev.map((p) => (p.key === key ? { ...p, name } : p)));
  };

  const submit = () =>
    execute(async () => {
      await addVillageFaceTypes(
        villageId,
        pending.map((p) => ({ name: p.name, image: p.file })),
      );
      showToast(`表情差分を${pending.length}枚追加しました`);
      pending.forEach((p) => URL.revokeObjectURL(p.url));
      setPending([]);
      await invalidate();
    }, "表情差分の追加に失敗しました");

  return (
    <div className="space-y-[10px]">
      <strong>表情差分追加</strong>
      <AlertList>
        <li>画像は複数枚まとめて選べます（一度に{MAX_FILES_PER_REQUEST}枚まで）。</li>
        <li>表情差分名は1～5文字で、画像ごとに入力してください。</li>
        <li>
          画像は60x60pxで表示されるため、解像度は60x60や120x120など60の倍数の大きさとすることを推奨します。
        </li>
        <li>100kByteを超える画像はアップロードできません。</li>
      </AlertList>
      <ErrorMessage error={error} />
      {pending.length < MAX_FILES_PER_REQUEST && (
        <MultiFileUpload
          accept="image/*"
          maxSizeBytes={100_000}
          maxFiles={MAX_FILES_PER_REQUEST - pending.length}
          onAdd={addFiles}
        />
      )}
      {pending.length > 0 && (
        <ul className="space-y-[5px]">
          {pending.map((p, index) => (
            <li
              key={p.key}
              className="flex items-center gap-[5px] border border-border bg-surface-dim p-[4px]"
            >
              <img
                src={p.url}
                alt={`追加する画像 ${index + 1}`}
                width={50}
                height={50}
                className="shrink-0"
              />
              <input
                type="text"
                className={`${inputClass} min-w-0 flex-1`}
                value={p.name}
                maxLength={FACE_TYPE_NAME_MAX}
                placeholder="表情差分名"
                onChange={(e) => rename(p.key, e.target.value)}
                aria-label={`追加する表情差分名 ${index + 1}`}
              />
              <button
                type="button"
                className="flex size-[30px] shrink-0 items-center justify-center text-danger hover:opacity-80"
                onClick={() => remove(p.key)}
                aria-label={`追加をやめる ${index + 1}`}
              >
                <XMarkIcon className="size-5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-end">
        <Button
          onClick={submit}
          disabled={submitting || pending.length === 0 || pending.some((p) => !isValidName(p.name))}
        >
          {pending.length > 0 ? `${pending.length}枚を追加する` : "表情差分を追加する"}
        </Button>
      </div>
    </div>
  );
}
