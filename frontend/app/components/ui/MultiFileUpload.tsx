import { useRef, useState } from "react";

import { acceptsFile } from "~/components/ui/FileUpload";

type MultiFileUploadProps = {
  accept?: string;
  maxSizeBytes?: number;
  /** 一度に受け付ける上限。超えた分は捨ててエラー表示する。 */
  maxFiles?: number;
  /** 条件を満たしたファイルだけを渡す。 */
  onAdd: (files: File[]) => void;
};

/**
 * 複数ファイルの選択欄。クリックまたはドラッグ＆ドロップで選択できる。
 * 選んだファイルの一覧表示は呼び出し側が行う（行ごとに入力欄を添えるため）。
 */
export function MultiFileUpload({ accept, maxSizeBytes, maxFiles, onAdd }: MultiFileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const handleFiles = (files: File[]) => {
    const nextErrors: string[] = [];
    let accepted = files.filter((file) => {
      if (!acceptsFile(file, accept)) {
        nextErrors.push(`${file.name}: 対応していない形式です。`);
        return false;
      }
      if (maxSizeBytes != null && (file.size === 0 || file.size > maxSizeBytes)) {
        nextErrors.push(
          `${file.name}: ${Math.floor(maxSizeBytes / 1000)}kByteを超えるファイルはアップロードできません。`,
        );
        return false;
      }
      return true;
    });
    if (maxFiles != null && accepted.length > maxFiles) {
      nextErrors.push(`一度に選べるのは${maxFiles}枚までです。`);
      accepted = accepted.slice(0, maxFiles);
    }
    setErrors(nextErrors);
    if (accepted.length > 0) onAdd(accepted);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="space-y-[5px]">
      <div
        className={`flex cursor-pointer flex-col items-center rounded border-2 border-dashed px-[10px] py-[15px] text-center transition-colors ${
          dragging ? "border-success bg-success/10" : "border-gray-500 hover:border-gray-400"
        }`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(Array.from(e.dataTransfer.files ?? []));
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple
          onChange={(e) => handleFiles(Array.from(e.target.files ?? []))}
          className="hidden"
          aria-label="ファイルを選択"
        />
        <p className="text-[13px] text-gray-400">
          クリックまたはドラッグ＆ドロップでファイルを選択（複数可）
        </p>
      </div>
      {errors.map((error) => (
        <div key={error} className="text-[13px] text-danger">
          {error}
        </div>
      ))}
    </div>
  );
}
