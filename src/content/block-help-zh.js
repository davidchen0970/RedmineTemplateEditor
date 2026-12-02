// 繁體中文：主體／語言下拉選單中各主體的說明，供「新增區塊」對話框與區塊卡片旁的 `?` 圖示使用。
//
// 結構：{ why, fields: [{ key, hint }], tips: [], sample: {} }
// - why：此主體適合呈現的內容類型（一至兩句話）。
// - fields：介面各欄位的填寫指引。key 對應 src/locales/zh.js 中的語系鍵值，
//   介面標籤變更時說明能保持連動，避免因硬編碼按鈕名稱而過期。
// - tips：實際使用技巧與注意事項，需符合系統當前行為。
// - sample：範例預覽資料（其餘通用樣本定義於 block-samples.js）。
//
// 輸出成果不硬編碼於此：由輸出器即時動態計算（以 blocksTextile 執行樣本區塊），
// 確保輸出規格調整時範例能自動同步更新。
export const blockHelpZh = {
    none: {
        why:
            "不包覆程式碼框的純文字內容，依原樣輸出並支援 Textile 語法：清單項目、表格、粗體及連結皆可在此編寫；亦適合用於在特定區塊下方追加說明段落。",
        fields: [
            { key: "block.type", hint: "選擇「只有文字」或手動輸入；此類型輸出非程式碼框，因此無需指定程式語言。" },
            { key: "block.title", hint: "將輸出為清單項目（# 或 *）而非小標題；若僅需呈現純文字段落請保持留空。" },
            { key: "block.content", hint: "原文直接輸出且不作轉義（escape）；一行代表一段，可直接以 # 或 * 建立清單。" },
            { key: "block.level", hint: "設為 1 時前方不加符號；設為 2 以上時，首行才會帶出如 ## 的巢狀清單符號。" },
        ],
        tips: [
            "文字樣式：於內容框選取文字後按右鍵，可快速套用顏色或行內程式碼，比手打 %{color:red} 或 @code@ 更便捷。",
            "標題與內容皆為空的區塊，輸出時將自動忽略、不產生任何空行。",
            "舊版「內文」與「純文字」已整合為同一個主體，可透過「顯示標題」開關自由切換是否輸出標題行。",
        ],
        sample: { content: "* 先確認 UART routing\n* 再起 obmc-console" },
    },
    image: {
        why: "插入圖片網址或已上傳的附件檔名，輸出為 Textile 圖片語法 !檔名!，由 Redmine 自動讀取載入。",
        fields: [
            { key: "block.imageUrl", hint: "填入 Redmine 附件檔名即可，無需完整網址；僅填檔名時本地預覽可能顯示為破圖。" },
            { key: "block.title", hint: "留空時僅輸出一行圖片語法；若希望圖片上方帶有清單項目標題再行填寫。" },
        ],
        tips: [
            "可直接將圖檔拖曳至卡片內容框，系統會自動填入 !檔名!；點擊預覽區的破圖圖示可重新挑選檔案。",
            "若需為圖片補充說明，建議使用「前面加一段說明」或「後面加一段說明」，避免另開區塊而分散圖文關聯。",
        ],
        sample: { content: "sol-uart-routing.png" },
    },
    mermaid: {
        why: "以 Mermaid 語法繪製流程圖。切換至預覽即可即時出圖，輸出為 Redmine 相容的 {{mermaid … }} 巨集區塊。",
        fields: [
            { key: "block.content", hint: "直接貼入 Mermaid 原始碼（如 graph TD; …），無需手動外包 {{mermaid 標籤。" },
            { key: "block.title", hint: "預設為「流程圖」；圖表數量較多時，建議改為「SOL 啟動流程」等具體名稱便於檢索。" },
        ],
        tips: [
            "此主體不支援勾選「可收闔區塊」：Mermaid 語法本身以 }} 結尾，外加收合框會導致標籤提前閉合而出錯。",
            "輸出成果中自動附加的 config 區塊（layout / look / theme）為輸出器統一注入，非手動輸入錯誤。",
        ],
        sample: { content: "graph TD;\n  A[Power on] --> B[SOL ready];" },
    },
    command: {
        why: "記錄終端機執行的指令與提示字元（Prompt），輸出為 Shell 語法高亮的程式碼區塊。",
        fields: [
            { key: "block.type", hint: "輸入 shell 即套用此主體；雖然與 c、python 等同為語言選項，但會採用專屬的指令框樣式輸出。" },
            { key: "block.title", hint: "預設為「執行指令」，會輸出為清單項目；建議改為動詞句（如「取得 BMC 版本」）以提升可讀性。" },
            { key: "block.content", hint: "建議連同提示字元一同貼上（如 root@bmc-host:~# …），以還原真實終端機操作畫面。" },
        ],
        tips: [
            "若指令輸出內容或執行結果較長，建議另開「Log」主體區塊放置，避免與指令混在同一格內。",
            "主體為「程式碼」且語言設為 shell 的區塊，不會自動轉為指令框——該設定代表的是腳本語言屬性，此為預期行為。",
        ],
        sample: { content: "root@bmc-host:~# ipmitool mc info | grep -i firmware" },
    },
    diff: {
        why: "程式碼變更對照。可直接上傳 .diff / .patch / .txt 檔案，或將 Diff 內容貼入文字欄位。",
        fields: [
            { key: "block.diffFile", hint: "上傳檔案後會列出解析出的變更檔案清單供勾選，各檔案將分別建立獨立區塊。" },
            { key: "block.diffFallback", hint: "僅有一至兩個檔案變更、或不方便上傳檔案時，可使用此欄位手動輸入。" },
        ],
        tips: [
            "上傳檔案若包含多個 diff --git 區段，系統會自動拆分並為每個檔案建立一個「程式碼」區塊（標題＝檔名、路徑＝目錄、語言＝diff），不會全部塞在同一區塊。",
            "若上傳檔案缺少標準的 diff --git 標頭將無法自動解析，此情況請直接將內容貼入內容欄。",
            "若需整批匯入完整 Patch，建議使用頁首的「匯入 Patch」，系統會自動將各檔案轉為區塊並排入「實作流程」章節。",
        ],
        sample: {
            content: [
                "@@ -12,6 +12,8 @@",
                "+if (sol_enabled())",
                "+\tstart_console_bridge(ttyS0);",
            ].join("\n"),
        },
    },
    log: {
        why: "記錄系統執行日誌或指令輸出結果，輸出為 Log 格式的程式碼區塊。",
        fields: [
            { key: "block.title", hint: "預設為「執行日誌」；若用於狀態對照（如「重試前」），前後搭配說明文字能使脈絡更清楚。" },
            { key: "block.content", hint: "直接貼上原始內容，系統會完整保留時間戳記與縮排空白格式。" },
            { key: "block.fold", hint: "內容過長或僅需備查時可勾選此項，將輸出為 {{collapse(標題)}} 收合語法，點擊後才展開。" },
        ],
        tips: [
            "勾選「可收闔區塊」後，前後說明的段落會保留在收合框外部——讀者無需展開即可先瀏覽此段 Log 的摘要情境。",
            "若需進行對照比較（如修改前／修改後），建議建立兩個獨立的 Log 區塊分別收合，避免在同一區塊內插入分隔線。",
        ],
        sample: {
            content: "obmc-console[412]: bound socket to /dev/ttyS0\nobmc-console[412]: client connected",
            intro: "先確認服務在跑",
            fold: true,
        },
    },
    implementation: {
        why:
            "呈現程式碼實作與修改細節：以單一檔案為單位建立區塊，標題為檔案或模組名稱。僅此主體支援記錄工作路徑，並可分段放置不同語言的程式碼片段。",
        fields: [
            { key: "block.type", hint: "支援任意程式語言（如 c / cpp / python / dts / cfg 等），未在下拉清單中亦可直接輸入，該字串將作為語法高亮依據。" },
            { key: "block.title", hint: "填入檔案或單元名稱（例如 sol-main.cpp），將輸出為該區塊的首行標題。" },
            { key: "block.content", hint: "填入程式碼本體；若需加入多段程式碼，可點擊「新增內容」，各段可分別指定所屬語言。" },
            { key: "block.more", hint: "工作路徑標題、工作路徑與 Description 收納於此；若不需輸出路徑資訊，取消勾選「顯示工作路徑」即可。" },
        ],
        tips: [
            "工作路徑本身會以收合框形式輸出，因此顯示工作路徑時無法同時勾選「可收闔區塊」；取消勾選「顯示工作路徑」後即可解除限制。",
            "即使語言輸入 diff / shell / log，此區塊仍維持程式碼主體結構（僅套用該語法高亮），不會轉為 Diff 框或指令框。",
            "點擊「新增內容」可依序追加多段程式碼，每段均可獨立指定語言，輸出時將統一整併於同一個區塊中。",
        ],
        sample: {},
    },
};
