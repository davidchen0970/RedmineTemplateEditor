# UI e2e 覆蓋對照

Playwright 在 GitHub Actions 的 `e2e` job 分 chromium + firefox + webkit(Safari) 各跑一輪；`playwright-report/`
會上傳成 CI artifacts，開 HTML 可以按類別直接跳。

資料夾就是「類別」，list 報表第一眼就看得到。

## editor/  — 編輯器與文件核心

| 檔 | 蓋到 |
|---|---|
| `app.smoke.spec.js` | app shell 載入 editor |
| `editor.spec.js` | 標題 → Textile、Textile/預覽/JSON 三視圖、主題切換、加程式碼區塊、「顯示標題」關掉後標題不進輸出、diff 上傳欄位 |
| `form.spec.js` | summary 標題→結論 bullet、狀態/修改/ref、執行狀態 |
| `form-field-help.spec.js` | 多行框的 `?`：每個框都有一個、點它不會把 caret 帶進欄位、Esc 關掉且不動已打的字、**Esc 關掉時是跑 `mo-pop-out` 收掉（同一格量到 `animationName`/內容還在/不再吃點擊，之後才 hidden）**、**捲動時浮層跟著它的欄位一起滾（量到位移＝捲動距離、且不自動關閉），捲回來還在原處**、**窗高 720/560/480/400 都貼著自己的欄位且完整在畫面內**、**永遠不蓋在 header（文件清單）上面：錨點還可見時讓開 sticky header，錨點捲到它後面時從底下鑽過去**、範例與 `#out` 的形狀一致、重新渲染後還是同一個浮層、內容框的 `?` 接到主體說明、`<summary>` 裡的 `?` 不會把該段收起來、浮層第一屏只放這個欄位自己的東西（小提醒全在折疊線內，用 `offsetTop` 量出來，不靠人眼看）、共用的右鍵說明留給展開的 dialog、浮層可展開成 dialog（同一個節點、含 Redmine 渲染結果、關掉-focus 回 `?`）、選字按右鍵真的開出顏色/背景/程式碼同一個選單且說明的標記與之相符、375px 寬時整個選單還在螢幕內、`?` 的命中區至少 24px 且比字的邊緣再多 3px 仍打得著、說明跟著語系換 |
| `export.spec.js` | 下載 `.textile`、匯出狀態成 JSON |
| `storage.spec.js` | 新增文件進 picker 並切換 |
| `collapse-reset.spec.js` | section 摺疊 reload 持久化、`#reset` 回預設 |
| `layout.spec.js` | 分隔條拖曳改變側欄寬、段落標題/說明 → `#out` |
| `visual.spec.js` | 深/淺色整頁 screenshots |
| `dialog-exit.spec.js` | dialog 的「消失」也有動畫：取消／建立、Esc、點背景、`method="dialog"` 表單送出四條關閉路徑，都要真的跑 `mo-pop-out` + 背後的 `mo-fade-out` 才收掉 |

## sections/  — 段落與區塊

| 檔 | 蓋到 |
|---|---|
| `sections.spec.js` | 段落複製、上下移、改標題 → `h3.`、有序/無序 `#`/`*` 切換 |
| `blocks.spec.js` | 段落新增、block 複製、刪除(confirm) |
| `blocks-ops.spec.js` | block 上/下移、主體／語言切換（程式碼↔只有文字的欄位增減）、新增內容多 § |
| `blocks-collapse.spec.js` | 「折疊所有區塊」、單 block 摺疊 reload 保留 |
| `blocks-env.spec.js` | block 層級上限被夾到前塊+1、`#envEnabled` 開關環境清單 |
| `block-help.spec.js` | 主體欄／卡片的 `?`：標題跟著欄位裡的語言、範例由輸出器現算（python 就出現 `class="python"`）、點其他主體 chips 換說明、關閉後焦點回 `?` 且不改變已選的主體 |
| `block-body-picker.spec.js` | 主體下拉：打 `dts` 出 `class="dts"`、點 ▾ 開清單（全部列出、位置在欄位下方且不超出對話框、打字縮減、Esc 只關清單、點列不提交表單）、卡片改語言重新上標（含附記跟著走）、附記有字／沒字時「可收闔區塊」開關的出沒、前後敘述與 fold 進 `#out` 的順序 |
| `images.spec.js` | 拖圖進 block → `!name.png!` → 預覽 `<img>`、broken 圖開 replace picker |

## import/  — 匯入與快捷鍵

| 檔 | 蓋到 |
|---|---|
| `import.spec.js` | patch 匯入轉成 implementation blocks、JSON 匯入取代狀態 |
| `shortcuts.spec.js` | 快捷鍵 help dialog、`Ctrl+Shift+C` 複製、`#copy` 下載 JSON |

## touch/  — 觸控手勢

| 檔 | 蓋到 |
|---|---|
| `selection-menu.spec.js` | 長按選取中的文字開出同一個格式化選單（且長按結尾那記合成 click 不會把它關掉）、選單整份在螢幕內、點紅色真的插入 `%{color:red}…%`、選完就收 |

只在 chromium job 跑。排除是在 `playwright.config.js` 用 project 的 `testIgnore` 把整個 `touch/` 從 firefox／webkit 擋掉的，不是寫在測試裡的 `test.skip`：`devices["Pixel 7"]` 帶著 `defaultBrowserType: "chromium"`，所以這個檔一被收集，那兩個 job 就會去啟動它們沒裝的 chromium，在 fixture 階段就爆掉；而跳過條件要有頁面才能執行，永遠晚於那個失敗。

## 測試注意事項

- 預設 preset 段落 `enabled:false`，generator 只輸出 enabled 段落；要在 `#out` 看到 block/段落內容，先 `[data-se]` 勾起來。
- `#out` 是 readonly textarea，只可用 `toHaveValue(string|RegExp)`，**不要**用 `toContainText`/function。
- seed block 一律走 `dialog#abDialog`（`[data-more]` → `[data-add]`）慣例。
- 選主體一律用 `e2e/body-picker.js`：`typeBody` 是 `fill` + 真的移開焦點（`press("Tab")`），
  `#abBody` / `[data-btype]` 是自由文字、只在 `change` 提交，`fill()` 之後不移開焦點不會生效；
  手動 `dispatchEvent("change")` 會提交兩次，第二次重建欄位會吃掉之後填的內容。
- 用清單選就一律走 `openBodyList` / `pickBody`：清單只有一個節點，掛在**開它的東西**下面
  （對話框內就掛在 `dialog` 裡，卡片就掛在 `body` 上 — modal 對話框會蓋掉它外面的任何東西），
  所以 spec 一律用 `page.locator(".body-combo")` 找它，不要假設它在 body 下。
- 清單開著時按 `Esc` 只關清單（不會關對話框）；按 `Enter` 取清單高亮列（不會送出表單）。
- 開闔一律以 `[data-block-toggle]`/`[data-collapse-target]` 的 `aria-expanded` 判定，不賭 root class。
- `serve.mjs` 是 `webServer` 用，留在 `e2e/` 根、不吃進任何類別。
