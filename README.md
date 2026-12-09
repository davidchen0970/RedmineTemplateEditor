# Redmine Textile 輸出器 (Redmine Template Editor)

[繁體中文](README.md) | [English](README.en.md) | [架構說明](docs/ARCHITECTURE.md) | [E2E 規範](e2e/README.md)

[![CI](https://img.shields.io/github/actions/workflow/status/davidchen0970/RedmineTemplateEditor/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/davidchen0970/RedmineTemplateEditor/actions)
[![Architecture](https://img.shields.io/badge/Architecture-Zero--Build-brightgreen?style=flat-square)](docs/ARCHITECTURE.md)
[![Node Version](https://img.shields.io/badge/Node-%3E%3D22%20LTS-blue?style=flat-square)](package.json)
[![E2E](https://img.shields.io/badge/E2E-Playwright-orange?style=flat-square)](e2e/README.md)

**線上展示：** <https://davidchen0970.github.io/RedmineTemplateEditor/>

Redmine Textile 輸出器是一個以產出結構化 Redmine 筆記為核心的純前端工具。透過表單化編輯、模板套用、區塊化排版與即時預覽，協助工程師快速整理 Porting Note、Debug 紀錄、硬體線路檢查與系統驗證報告，避免繁瑣的手動 Textile 格式排版。

## 目錄

- [快速開始](#快速開始)
- [核心功能](#核心功能)
- [模板系統](#模板系統)
- [區塊管理與排版規格](#區塊管理與排版規格)
- [快速片段 (Snippets)](#快速片段-snippets)
- [快捷鍵](#快捷鍵)
- [資料儲存與備份](#資料儲存與備份)
- [開發與自動化測試](#開發與自動化測試)
- [模組架構](#模組架構)
- [注意事項](#注意事項)

## 快速開始

### 1. 線上使用

直接開啟正式部署版本：<https://davidchen0970.github.io/RedmineTemplateEditor/>  
程式碼合併至 `main` 分支後由 GitHub Actions 自動部署，無須安裝額外軟體。

### 2. 本機執行（零建置依賴）

本專案採 Zero-Build 設計，不依賴 Webpack、Vite 或其他 Bundler，瀏覽器直接原生載入 `src/` 中的 ES Modules。啟動任一靜態伺服器即可運行：

```bash
# 使用專案內建的靜態伺服器
node e2e/serve.mjs          # 預設路徑: http://127.0.0.1:4173/

# 或使用 Python 內建伺服器
python3 -m http.server 8000 # 預設路徑: http://localhost:8000/
```

> **環境限制說明**
> 
> - **禁止使用 `file://` 協定開啟 `index.html`**：ES Modules 受瀏覽器 CORS 安全政策限制，直接透過本機檔案協定載入會導致空白，必須使用 HTTP 伺服器提供服務。
> - **Node.js 版本限制**：本機單純執行網頁不需 Node；執行單元測試時需使用 Node 22 LTS 以上（以符合 `jsdom@30` 的執行期規範）。
> - **Mermaid 載入方式**：Mermaid 圖表解析器由 jsDelivr CDN 載入。完全離線環境下圖表無法動態渲染，但其他文本輸出不受影響。

## 核心功能

- **Textile 格式自動生成**：支援自動產生標題（`h2.` / `h3.`）、執行狀態（PASS/FAILED）、測試環境、程式碼框、摺疊區塊（`{{collapse}}`）與表格。
- **即時預覽與 JSON 檢視**：提供 Textile、即時預覽與 JSON 三種模式切換，預覽模式可即時呈現排版、圖片、代碼框與 Mermaid 圖表。
- **Patch / Diff 自動解析**：支援上傳或貼上 `.patch` 與 `.diff`，自動根據 `diff --git` 標記拆分對應的 Implementation Unit 區塊。
- **富文本輔助標記**：純文字區塊支援右鍵選單（觸控裝置則長按），可快速套用文字色彩、背景標記與內嵌程式碼語法（`@code@`）。
- **雙語系支援**：內建繁體中文與英文介面，切換後設定會自動保存，連動調整預設標題與系統文字。
- **欄位教學提示**：互動式表單裡每個可輸入多行的欄位都有一個 `?`，點開說明這個欄位適合放什麼、要注意什麼，並直接用輸出器現算出「這樣填會輸出成什麼」；浮層右上角可展開成對話框細讀，除了 Textile 原文也會顯示渲染出來的樣子（用編輯器自己的渲染器，Redmine 伺服器的輸出才是最終結果），區塊內容框的 `?` 另可開啟該主體的說明文章。展開的說明也會告訴你可以選取文字後叫出選單（按右鍵或長按）插入顏色、背景與行內程式碼的 Textile 標記 — 會渲染成程式碼框或日誌框的欄位則不會這樣提，因為那些框裡的標記照字面顯示。
- **教學提示可關閉**：嫌 `?` 礙眼的話，「設定」裡的「教學提示」那一列按「隱藏教學」，欄位旁的與主體下拉旁的兩種 `?` 會一起收起來，欄位本身不受影響；選擇會記在瀏覽器裡，下次開啟仍是關著的，要再看就回同一列按「顯示教學」。

## 模板系統

新建文件時可選擇內建模板，系統會自動套用預設的標題、狀態與常見段落：

| 模板名稱 | 預設狀態 | 預設段落結構 | 適用情境 |
|---|---|---|---|
| **Porting** | `PASS` | 修改內容 / 實作流程 / 驗證結果 | 軟韌體移植、驅動整合、環境架設 |
| **Debug** | `FAILED` | 問題現象 / 原因分析 / 修正內容 | 問題追蹤、Root Cause 分析與修復紀錄 |
| **Hardware Check** | `PASS` | 檢查項目 / 檢查結果 / 線路 / 示意圖 | 硬體線路排查、打件量測、訊號比對 |
| **空白模板** | `N/A` | 無段落（全自訂） | 自由撰寫一般技術討論或客製化報告 |

> **說明**：
> 1. 為保持輸出簡潔，模板帶入的段落預設為「未啟用」狀態，勾選啟用後才會列入輸出結果。
> 2. 當介面語系切換為英文時，新建文件的段落標題與提示文字會同步轉為英文對應內容。

## 區塊管理與排版規格

段落內部由單一或多個區塊（Block）組成，結構採「主體搭配前後說明」的標準化排版：

```mermaid
flowchart LR
    classDef opt fill:#f1f5f9,stroke:#94a3b8,stroke-width:1px,stroke-dasharray: 4 4,color:#475569;
    classDef core fill:#e0f2fe,stroke:#0284c7,stroke-width:2px,color:#0369a1,font-weight:bold;

    A["前段說明 (選用)<br/>Textile 語法 / 樣式標記"]:::opt
    B["核心主體 (必填)<br/>程式碼 / Shell / Log / Diff / 純文字 / 圖表 / 圖片<br/><i>支援多段內容各自指定語言</i>"]:::core
    C["附記區塊 (選用)<br/>輸出為 {{collapse}} 折疊框"]:::opt
    D["後段說明 (選用)<br/>Textile 語法 / 樣式標記"]:::opt

    A --> B
    B --> C
    C --> D
```

### 主體類型

- **程式碼 (Code Block)**：支援 `c`、`cpp`、`python`、`json`、`yaml` 等多種常見語言，亦可自行輸入非預設標籤（如 `dts`、`cfg`）。
- **終端與日誌 (Shell / Log)**：適用於指令執行流程或系統 Log 輸出。
- **差異比對 (Diff)**：呈現程式碼異動，可手動輸入或由 Patch 檔案直接解析生成。
- **純文字 (Text)**：輸出無程式碼框包覆的標準 Textile 內文。
- **流程圖 (Mermaid)**：撰寫 Mermaid 語法後於預覽區動態成圖。輸出格式採用 `<pre><code class="mermaid">` 並自動帶入 frontmatter，確保與未安裝 Mermaid plugin 的站台相容。
- **圖片語法 (Image)**：輸出 `!filename.png!` 語法；支援將圖片檔案拖曳至區塊直接帶入檔名。

## 快速片段 (Snippets)

工具內建常見 Linux / BMC 驗證指令範本，點擊即可於「結果驗證」段落中自動新增 Shell 指令區塊：

- `journalctl`：系統服務日誌過濾指令
- `systemctl`：服務狀態與單元查詢指令
- `i2cget` / `i2cset`：硬體 I2C 暫存器讀寫指令

## 快捷鍵

支援 `Ctrl`（macOS 為 `Command`）+ `Shift` 組合鍵：

| 快捷鍵 | 功能描述 |
|---|---|
| `Ctrl/Cmd + Shift + C` | 複製完整的 Redmine Textile 內容至剪貼簿 |
| `Ctrl/Cmd + Shift + J` | 複製當前表單狀態 JSON |
| `Ctrl/Cmd + Shift + S` | 匯出 Mermaid 圖表為 PNG 並複製對應 Textile |

## 資料儲存與備份

- **本機自動存檔**：編輯內容即時儲存於瀏覽器 `localStorage`，重新整理頁面不會造成內容遺失。
- **多份命名儲存**：可針對不同 Issue 或任務各自命名存檔，並透過選單切換工作進度。
- **JSON 匯入與匯出**：提供完整狀態的 JSON 匯出與匯入功能，適用於長期存檔、跨電腦搬移資料或分享編輯狀態。

## 開發與自動化測試

### 1. 單元測試 (Unit Tests)

基於 Node.js 內建測試執行器（`node --test`），DOM 測試環境由 `jsdom` 提供：

```bash
npm ci
npm test
```

測試涵蓋範圍：

| 目錄 | 涵蓋範疇 |
|---|---|
| `test/core/` | State 正規化、Presets 模板定義、儲存索引與文字處理工具 |
| `test/textile/` | Generator 生成器輸出、各主體輸出驗證、預覽解析邏輯 |
| `test/ui/` | 區塊卡片、主體選單、對話框、Mermaid 匯出、右鍵格式化選單 |
| `test/app/` | 跨模組狀態協調、Patch 匯入流程、全域快捷鍵 |
| `test/content/` | 主體說明文章與輸出樣本驗證 |
| `test/i18n/` | 多語系動態切換、繁體中文與英文字典鍵值一致性檢驗 |

### 2. 端到端測試 (E2E Tests)

使用 Playwright 進行跨瀏覽器（Chromium / Firefox / WebKit）自動化測試：

```bash
npx playwright install --with-deps   # 首次執行需安裝瀏覽器核心
npm run test:ui                      # 執行 E2E 測試
```

詳細規範與測試編寫慣例請參考 [`e2e/README.md`](e2e/README.md)。

### 3. CI 流程

GitHub Actions 自動化工作流程（`.github/workflows/ci.yml`）：

1. **`test`**：在 Node 22 與 24 環境下執行 `node --test`。
2. **`syntax`**：對 `src/` 與 `test/` 所有模組執行 `node --check` 語法掃描。
3. **`e2e`**：於三種主流瀏覽器執行完整 UI 功能測試。
4. **`pages`**：當前置檢查均通過且目標分支為 `main` 時，自動發布至 GitHub Pages。

## 模組架構

專案維持單向相依原則，並由 `test/layering.test.js` 在 CI 驗證：多出一條向上相依會直接讓測試失敗。詳細模組職責、兩條已知例外與其乾淨修法，請參閱 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)：

```text
src/
├── core/       # 純狀態與模型（不碰 DOM、不取字串、不 import core 以外的模組）
├── locales/    # zh / en 字典，純鍵值、無行為
├── i18n.js     # 當前語系與 t()；只依賴 locales/
├── textile/    # Textile 產生器與預覽解析（可依賴 core、i18n.js）
├── content/    # 說明文章與範例區塊，以資料形式存在（可依賴 core、i18n.js）
├── ui/         # DOM 渲染、元件控制項與事件監聽（可依賴 core、textile、content、i18n.js）
├── app/        # 跨領域工作流：匯入、匯出、快捷鍵（可依賴以上各層）
└── main.js     # 組合根：建立狀態、接線各模組；沒有人 import 它
```

## 注意事項

1. **平台渲染差異**：本工具的預覽結果僅供排版校對參考，實際顯示樣式仍依特定 Redmine 站台的主題 CSS 與所安裝外掛為準。
2. **圖檔上傳流程**：工具輸出之圖片語法為 `!filename.png!` 參照，圖檔本體仍須手動上傳至 Redmine 該筆 Issue。
3. **資料保存限制**：`localStorage` 資料在清除瀏覽器快取、使用私密瀏覽模式或重設站台資料時可能遺失，重要進度請定期匯出 JSON 備份。
