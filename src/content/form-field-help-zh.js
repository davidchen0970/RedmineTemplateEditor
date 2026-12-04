export const formFieldHelpZh = {
	ref: {
		labelKey: "form.ref",
		why: "標題下面、`h3. 結論` 前面的那段自由文字。通常放這次的來源與對應關係：Redmine 問題單編號、上游 commit、規格書或 Wiki 連結。",
		tips: [
			"這一欄原封不動進輸出，Textile 語法照樣有效：\"連結文字\":https://example.com、*粗體*、%{color:red}警示% 都能直接寫。",
			"它出現在 h2. 標題的正下方，當成整篇筆記的摘要來寫，不要當成結論。",
			"留空就不會多出這段，h2. 之後直接接 h3. 結論。",
		],
		sample: {
			source: "textile",
			field: "relatedRef",
			input: "對應 [[RM-1234]]：host 重啟後 SOL 沒有輸出。\n對照 \"AST2600 SOL 手冊\":https://example.com/sol 第 4 章。",
		},
	},
	change: {
		labelKey: "form.change",
		why: "這次動了什麼：檔案、模組、暫存器或裝置樹，一行一個重點。這一欄自己就長成 h3. 修改目標 那一節，標題不用自己打。",
		tips: [
			"只寫一行 → 輸出 修改內容: 那一行。",
			"寫好幾行 → 輸出 修改內容: 再接一排 # 條列，一行一條。",
			"行首自己打的 *、# 或 1. 會被吃掉再重新排，打不打的結果一樣。",
			"整個留空 → h3. 修改目標 這一節完全不出現。",
			"只打一個大寫 X 會原樣輸出成 修改內容: X，這是「沒改到程式碼」的慣例寫法。",
		],
		sample: {
			source: "textile",
			field: "changeContent",
			input: "sol-main.cpp：重啟 obmc-console 後重新綁 socket\nentity_manager：uart4 補上 status = \"okay\"",
		},
	},
	summary: {
		labelKey: "form.summary",
		why: "結論那一節的條列重點：觀察到的現象、驗證結果、還剩什麼沒做完。一行就是一條 bullet。",
		tips: [
			"一行一條，輸出成以 * 開頭的 Redmine 條列。",
			"行首不要再打 *，否則會變成 * * 兩層。",
			"空白行與前後空白會被跳過，所以中間空一行分段沒有關係。",
			"執行狀態是旁邊那個下拉選單管的，不用在這欄再寫一次。",
		],
		sample: {
			source: "textile",
			field: "summary",
			input: "SOL 輸出恢復，連續重啟 20 次沒有再失聯\nobmc-console 仍要手動重啟，尚未自動化",
		},
	},
	envValue: {
		labelKey: "form.env.title",
		why: "這個測試項目的實際值：韌體版本、核心版本、板子 stepping 之類。項目名稱就是這一格上面那列，這裡只放值。",
		tips: [
			"只寫一行 → 輸出 * 項目名稱: 值。",
			"寫好幾行 → 先輸出 * 項目名稱:，每一行再縮一級變成 *#；同一個項目下要多個值就用這種寫法。",
			"行首的 *、# 或 1. 一樣會被吃掉再重排。",
			"這一節要不要進輸出，是由上面「測試環境」那個核取方塊決定，不是把這裡清空。",
		],
		sample: {
			source: "env",
			label: "BMC Version",
			input: "2.11.0-dev-43-g0a1b2c3\nkernel 5.4.0-mi\ncpld v1.7",
		},
	},
	sectionDesc: {
		labelKey: "section.descLabel",
		why: "段落標題（h3.）之後、這個段落第一個區塊之前的說明。用來交代這段要驗證什麼、結果要怎麼看。",
		tips: [
			"完整的 Textile 語法都能用：條列、表格、程式碼框、{{collapse}} 都可以自己寫在這裡。",
			"原樣輸出，不會自動加前綴，所以要條列就得自己打 *。",
			"留空就不輸出，h3. 之後直接接區塊。",
		],
		sample: {
			source: "sections",
			title: "步驟與結果",
			input: "依序確認 UART 路由與 SOL 連通性：\n* uart4 必須是 status = \"okay\"\n* host 端要看到 login prompt",
		},
	},
	blockWork: {
		labelKey: "block.workPath",
		why: "區塊旁邊那段附記。diff 主體下是 patch 要套用的工作路徑，其他主體常拿來記檔案路徑、下指令的環境或 log 是从哪台抓的。",
		tips: [
			"輸出成一個 {{collapse(...)}} 加 shell 小程式碼框，在 Redmine 上預設是收起來的，不會搶主體的戲。",
			"框裡的內容是純文字，不會再吃 Textile 語法，終端輸出直接貼就對了。",
			"上方「可收合項目」裡的標題欄可以改這個小框的名字。",
			"留空（或把顯示關掉）就不會多出這個小框。",
		],
		sample: {
			source: "block",
			part: "workPath",
			type: "implementation",
			input: "(docker)$ cd /home/work/linux-aspeed\n(docker)$ git diff HEAD~1 -- drivers/tty/serial/",
		},
	},
	blockIntro: {
		labelKey: "block.intro",
		why: "在區塊前面補一段說明，讓程式碼框不是孤零零地貼在那裡：這段是要看什麼、為什麼要跑它。",
		tips: [
			"支援 Textile 語法，原樣輸出成一段。",
			"位置在區塊標題之後、主體那個框之前。",
			"留空等於不加，不會在輸出裡留下空行。",
		],
		sample: {
			source: "block",
			part: "intro",
			type: "command",
			input: "先在 BMC 上確認服務有沒有起來：",
		},
	},
	blockOutro: {
		labelKey: "block.outro",
		why: "在區塊後面補一段說明：這個輸出說明了什麼、下一步因此要做什麼。",
		tips: [
			"支援 Textile 語法，原樣輸出成一段。",
			"位置在主體那個框之後，所以「框 → 結論」的順序讀起來是順的。",
			"留空等於不加，不會在輸出裡留下空行。",
		],
		sample: {
			source: "block",
			part: "outro",
			type: "command",
			input: "看到 client connected 就代表綁成功，接著到 host 端按 Enter。",
		},
	},
	blockContent: {
		labelKey: "block.content",
		why: "這個區塊的主體：程式碼、指令、執行 log 或純文字，長成什麼框由上面「主體」那一欄決定。按「新增內容段落」可以再多一段，同一個區塊就能前後對照。",
		tips: [
			"每一段各包一個框，兩段就是兩個框，中間不會自己插入標題。",
			"implementation 主體下，第二段之後會出現「語言」欄位，各段可以用不同語言。",
			"內容全空的段落不會進輸出。",
			"右鍵可以在純文字裡快速上色彩、背景與行內程式碼（`@code@`）。",
		],
		sample: {
			source: "block",
			part: "content",
			type: "command",
			bodyHelp: true,
		},
	},
};
