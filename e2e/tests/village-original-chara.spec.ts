import { expect, test, type Page } from "@playwright/test";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { loginApi, uniqueUserId } from "./helpers/provision";

/**
 * オリジナルキャラチップ村の e2e。
 * master で村作成画面から村を建て → 新規ユーザーで入村 (画像アップロード)
 * → 画像配信確認 → 表情差分のまとめて追加・並び替え → 廃村して後片付け。
 *
 * 前提: docker-compose の nginx が起動していること (画像配信)。
 */

const API = "/wolf-mansion-api/api/v1";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEST_IMAGE = path.resolve(__dirname, "fixtures/test-chara.png");

async function loginViaUi(page: Page, userId: string, password: string) {
  await page.goto("login");
  await page.waitForLoadState("networkidle");
  await page.fill("#userId", userId);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page.getByText(`ユーザID: ${userId}`)).toBeVisible({ timeout: 15000 });
}

async function signupViaUi(page: Page, userId: string, password: string) {
  await page.goto("signup");
  await page.waitForLoadState("networkidle");
  await page.fill("#userId", userId);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "作成" }).click();
  await expect(page.getByText(`ユーザID: ${userId}`)).toBeVisible({ timeout: 15000 });
}

test("オリジナルキャラチップ村: 作成 → 入村 (画像) → 表情差分のまとめて追加・並び替え → 廃村", async ({
  page,
}) => {
  // --- master でログインして村作成ページへ ---
  const ok = await loginApi(page, "master", "testuser");
  expect(ok, "master が存在しない").toBe(true);

  await loginViaUi(page, "master", "testuser");
  await page.goto("new-village");
  await expect(page.getByRole("heading", { name: "村作成" })).toBeVisible();

  // --- 村作成フォーム入力 ---
  await page.fill("#villageName", `e2eオリジナル村${Date.now()}`);

  // キャラチップ利用 → 「自分で用意する」に切替
  const radioGroup = page.getByRole("radiogroup", { name: "キャラチップ利用" });
  await radioGroup.getByRole("radio", { name: "自分で用意する" }).click();

  // キャラクター名・略称・入村発言を入力
  await page.fill("#dummyCharaName", "ダミー太郎");
  await page.fill("#dummyCharaShortName", "ダ");
  await page.fill("#dummyJoinMessage", "e2eテスト用のダミーキャラです。");

  // 入村パスワードを設定
  await page.fill("#joinPassword", "testpass");

  // オリジナル画像をアップロード (FileUpload コンポーネント)
  const fileInput = page.locator('input[type="file"][accept="image/*"]').first();
  await fileInput.setInputFiles(TEST_IMAGE);
  await expect(page.getByText("test-chara.png")).toBeVisible();

  // 確認モーダルを開く
  await page.getByRole("button", { name: "確認画面へ" }).click();
  const modal = page.getByRole("dialog", { name: "村作成確認" });
  await expect(modal).toBeVisible({ timeout: 15000 });

  // 作成
  await modal.getByRole("button", { name: "作成" }).click();

  // 村画面に遷移する (作成成功)
  await expect(page).toHaveURL(/\/village\/\d+/, { timeout: 15000 });
  const villageUrl = page.url();
  const villageId = Number(villageUrl.match(/\/village\/(\d+)/)?.[1]);
  expect(villageId).toBeGreaterThan(0);

  // 以降の処理が失敗しても廃村できるように try-finally で包む
  try {
    // --- 新規ユーザーを作成して入村 ---
    const joinUserId = uniqueUserId();
    await signupViaUi(page, joinUserId, "testpass1");

    await page.goto(`village/${villageId}`);
    await expect(page.getByText("入村", { exact: true })).toBeVisible({ timeout: 15000 });

    // キャラクター名・略称を入力
    await page.getByLabel("キャラクター名").fill("テスト花子");
    await page.getByLabel("略称").fill("花");

    // オリジナル画像をアップロード
    const participateFileInput = page.locator('input[type="file"][accept="image/*"]');
    await participateFileInput.setInputFiles(TEST_IMAGE);
    await expect(page.getByText("test-chara.png")).toBeVisible();

    // 入村発言を入力
    await page.getByLabel("入村発言").fill("e2eオリジナル村テスト入村です。");

    // 入村パスワードを入力
    const passwordInput = page.getByLabel("入村パスワード");
    if ((await passwordInput.count()) > 0) {
      await passwordInput.fill("testpass");
    }

    // 確認画面へ
    await page.getByRole("button", { name: "入村確認へ" }).click();
    await expect(page.getByText("入村確認")).toBeVisible({ timeout: 15000 });

    // 確認モーダルに画像プレビューが表示されている
    await expect(page.locator("img[alt='テスト花子']")).toBeVisible();

    // 同意して入村
    await page.getByText("ルールを確認し、").click();
    await page.getByText("他者への礼節を欠いたり、").click();
    await page.getByRole("button", { name: "入村する" }).click();

    // 入村後は退村ボタンが出る
    await expect(page.getByRole("button", { name: "村を出る" })).toBeVisible({ timeout: 15000 });

    // --- 画像が nginx 経由で配信されていることを API で確認 ---
    const meRes = await page.request.get(`${API}/villages/${villageId}/situation/me`);
    expect(meRes.ok()).toBe(true);
    const me = (await meRes.json()) as {
      myself: {
        chara: {
          images: { list: { url: string; faceType: { code: string; name: string } }[] };
        };
      };
    };
    const images = me.myself.chara.images.list;
    expect(images.length).toBeGreaterThanOrEqual(1);
    const normalImage = images[0];
    expect(normalImage.url).toContain("/wmansion/original/");

    const imageRes = await page.request.get(normalImage.url);
    expect(imageRes.ok(), `画像配信失敗: ${normalImage.url} → ${imageRes.status()}`).toBe(true);

    // --- 表情差分をまとめて追加 (2 枚) ---
    await page.reload();
    // 表情差分パネル内の要素は名前で一意に引けるので page から直接たどる
    const facePanel = page;
    await expect(page.getByText("表情差分追加")).toBeVisible({ timeout: 15000 });
    const imageBuffer = (await import("node:fs")).readFileSync(TEST_IMAGE);
    await facePanel.locator('input[type="file"][multiple]').setInputFiles([
      { name: "smile.png", mimeType: "image/png", buffer: imageBuffer },
      { name: "angry.png", mimeType: "image/png", buffer: imageBuffer },
    ]);
    const addButton = facePanel.getByRole("button", { name: "2枚を追加する" });
    // 名前は空で始まり、全部入れるまで追加できない
    await expect(addButton).toBeDisabled();
    await facePanel.getByLabel("追加する表情差分名 1").fill("笑顔");
    await facePanel.getByLabel("追加する表情差分名 2").fill("怒り");
    await addButton.click();
    await expect(facePanel.getByLabel("並び替え 怒り")).toBeVisible({ timeout: 15000 });

    const faceNames = async () => {
      const res = await page.request.get(`${API}/villages/${villageId}/situation/me`);
      expect(res.ok()).toBe(true);
      const body = (await res.json()) as {
        myself: { chara: { images: { list: { url: string; faceType: { name: string } }[] } } };
      };
      return body.myself.chara.images.list;
    };
    const added = await faceNames();
    expect(added.map((i) => i.faceType.name)).toEqual(["通常", "笑顔", "怒り"]);
    const angryRes = await page.request.get(added[2].url);
    expect(angryRes.ok(), `表情差分画像配信失敗: ${added[2].url}`).toBe(true);

    // --- 並び替え: 「怒り」のハンドルを「通常」の位置までドラッグして先頭へ ---
    await facePanel.getByLabel("並び替え 怒り").scrollIntoViewIfNeeded();
    const from = await facePanel.getByLabel("並び替え 怒り").boundingBox();
    const to = await facePanel.getByLabel("並び替え 通常").boundingBox();
    if (from == null || to == null) throw new Error("並び替えハンドルが見つからない");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + 2, { steps: 15 });
    await page.mouse.up();
    await expect(facePanel.getByLabel(/^並び替え /).first()).toHaveAccessibleName("並び替え 怒り");
    // dnd-kit はドロップ直後 50ms だけクリックを握りつぶすので、少し待ってから押す
    await page.waitForTimeout(100);
    await facePanel.getByRole("button", { name: "表情差分を更新する" }).click();
    await expect.poll(async () => (await faceNames()).map((i) => i.faceType.name)).toEqual([
      "怒り",
      "通常",
      "笑顔",
    ]);
  } finally {
    // --- 後片付け: 廃村 ---
    await loginApi(page, "master", "testuser");
    const cancelRes = await page.request.post(`${API}/villages/${villageId}/creator/cancel`);
    expect(cancelRes.ok(), `廃村失敗: ${cancelRes.status()}`).toBe(true);
  }
});
