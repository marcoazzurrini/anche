import { tokens as t } from "@anche/ui/tokens.stylex";
import * as sx from "@stylexjs/stylex";
import Prism from "prismjs";
// oxlint-disable-next-line import/no-unassigned-import -- registers the grammar with Prism
import "prismjs/components/prism-typescript.js";
import { Fragment, memo, type ReactNode } from "react";

const styles = sx.create({
	panel: {
		display: "block",
		boxSizing: "border-box",
		maxWidth: "100%",
		overflowX: "auto",
		marginBlock: "0.8em",
		padding: "clamp(16px, 1vw, 24px)",
		borderRadius: t.rXl,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: t.lineStrong,
		backgroundColor: t.bgSurface,
		color: t.text1,
		fontFamily: t.fontMono,
		fontSize: "clamp(16px, 0.8em, 23px)",
		fontWeight: 400,
		lineHeight: 1.55,
		letterSpacing: "normal",
		whiteSpace: "pre",
		tabSize: 2,
	},
	comment: { color: t.text2 },
	keyword: { color: t.textLink },
	value: { color: t.emberText },
	name: { color: t.successText },
});

function tokenStyle(type: string) {
	switch (type) {
		case "comment":
			return styles.comment;
		case "keyword":
		case "builtin":
			return styles.keyword;
		case "number":
		case "boolean":
		case "string":
			return styles.value;
		case "class-name":
		case "function":
			return styles.name;
	}
}

function highlight(token: Prism.TokenStream): ReactNode {
	if (typeof token === "string") return token;
	if (Array.isArray(token)) {
		let offset = 0;
		return token.map((item) => {
			offset += item.length;
			return <Fragment key={offset}>{highlight(item)}</Fragment>;
		});
	}
	return <span {...sx.props(tokenStyle(token.type))}>{highlight(token.content)}</span>;
}

export const CodeBlock = memo(function CodeBlock({ source }: { source: string }) {
	const header = /^([\w+#.-]*)[ \t]*\r?\n/.exec(source);
	const language = header?.[1]?.toLowerCase() || "ts";
	const code = source.slice(header?.[0].length ?? 0).replace(/\r?\n[ \t]*$/, "");
	const grammar = /^(ts|typescript)$/.test(language)
		? Prism.languages["typescript"]
		: /^(js|javascript)$/.test(language)
			? Prism.languages["javascript"]
			: undefined;
	return <code {...sx.props(styles.panel)}>{grammar ? highlight(Prism.tokenize(code, grammar)) : code}</code>;
});
