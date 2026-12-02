import { t } from "../i18n.js";

/*
 * The words the outputer is allowed to invent, in the language the app is showing. It invents the
 * heading of the collapsed annotation -- two spellings of it, since the box holds a path on a patch
 * unit and a remark everywhere else -- and it invents it into the Textile, so the note ends up reading
 * in whatever language the app happened to be in.
 *
 * Worth stating plainly: this is the only place the interface language reaches the output, and it is
 * a deliberate coupling. The note was never language-free anyway -- the document header prints 結論,
 * 執行狀態 and 修改目標 whatever the interface says -- so a label that follows the UI is closer to the
 * document than one fixed English string was.
 */
export function textileOptions() {
	return {
		workPathLabel: t("block.workPathLabel"),
		workPathDiffLabel: t("block.workPathDiff"),
	};
}
