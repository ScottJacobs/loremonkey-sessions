const PROPERTIES = /^\uFEFF?---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/;
const COMMENT = /<!--[\s\S]*?-->|%%[\s\S]*?%%/g;
/** The list of links LoreMonkey adds to the end of an exported recap. */
const CAST = /(?:^|\n)## Cast\n\n(?:- \[\[[^\]\n]*\]\][ \t]*(?:\n|$))+\s*$/;

const FENCE = /^\s{0,3}(`{3,}|~{3,})\s*(\S*)/;
const HEADING = /^\s{0,3}#{1,6}(?:\s|$)/;
const RULE = /^\s{0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/;
const UNDERLINE = /^\s{0,3}(?:=+|-+)\s*$/;
const LIST_ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])\s+(?:\[.\]\s+)?/;
const QUOTE = /^\s{0,3}>\s?/;
const CALLOUT = /^\s{0,3}>\s*\[!/;
const EMBED = /^\s*!\[.*\]\]?(?:\(.*\))?\s*$/;
const TABLE = /^\s*\|/;
/** A line that is only bold text is a heading in all but name. */
const BOLD_LINE = /^\s*\*\*[^*]+\*\*:?\s*$/;
const BLOCK_ID = /\s+\^[A-Za-z0-9-]+\s*$/;

/** A note's text without its properties. */
export function withoutProperties(text: string): string {
	return text.replace(PROPERTIES, '').trim();
}

/** Leaves out `loremonkey-latest` blocks, so a recap can never show itself inside itself. */
export function withoutLatestBlocks(text: string): string {
	const kept: string[] = [];
	let fence: { mark: string; drop: boolean } | null = null;
	for (const line of text.split('\n')) {
		if (fence) {
			if (!fence.drop) kept.push(line);
			if (closes(line, fence.mark)) fence = null;
			continue;
		}
		const open = FENCE.exec(line);
		if (open?.[1]) {
			fence = { mark: open[1], drop: open[2]?.toLowerCase() === 'loremonkey-latest' };
			if (fence.drop) continue;
		}
		kept.push(line);
	}
	return kept.join('\n');
}

/**
 * The first thing a recap says: its first paragraph, or the first item when
 * it opens with a list. Headings, pictures, tables, and code are passed over.
 * Returns an empty string when the recap has no such text.
 */
export function firstParagraph(note: string): string {
	const text = withoutProperties(note.replace(/\r\n?/g, '\n')).replace(CAST, '').replace(COMMENT, '');
	const lines = text.split('\n');

	let index = 0;
	while (index < lines.length) {
		const line = lines[index] ?? '';
		const fence = FENCE.exec(line)?.[1];
		if (fence) {
			index += 1;
			while (index < lines.length && !closes(lines[index] ?? '', fence)) index += 1;
			index += 1;
			continue;
		}
		if (!line.trim() || isPassedOver(line)) {
			index += 1;
			continue;
		}

		const block = [strip(line)];
		const quoted = QUOTE.test(line);
		index += 1;
		while (index < lines.length && continues(lines[index] ?? '', quoted)) {
			block.push(strip(lines[index] ?? ''));
			index += 1;
		}
		if (UNDERLINE.test(lines[index] ?? '')) {
			// The lines above an underline are a heading written the long way.
			index += 1;
			continue;
		}
		const found = block.join('\n').replace(BLOCK_ID, '').trim();
		if (found) return found;
	}
	return '';
}

/**
 * Points each link at the same note when the text is shown somewhere else.
 * `resolve` gives the link text to use, or null to leave a link as it is.
 */
export function relinked(text: string, resolve: (target: string) => string | null): string {
	return text.replace(
		/\[\[([^\]|#\n]*)(#[^\]|\n]*)?(\|[^\]\n]*)?\]\]/g,
		(whole, target: string, place: string | undefined, label: string | undefined) => {
			const found = resolve(target.trim());
			if (found === null || found === target) return whole;
			return `[[${found}${place ?? ''}${label ?? `|${target || (place ?? '').slice(1)}`}]]`;
		},
	);
}

/** What to type at the cursor: the link and the paragraph, kept apart from the text around them. */
export function insertion(link: string, paragraph: string, before: string, after: string): string {
	const body = paragraph ? `${link}\n\n${paragraph}` : link;
	return `${before.trim() ? '\n\n' : ''}${body}${after.trim() ? '\n\n' : '\n'}`;
}

function isPassedOver(line: string): boolean {
	return HEADING.test(line) || RULE.test(line) || EMBED.test(line)
		|| TABLE.test(line) || CALLOUT.test(line) || BOLD_LINE.test(line);
}

function continues(line: string, quoted: boolean): boolean {
	return line.trim() !== '' && QUOTE.test(line) === quoted
		&& strip(line) !== '' && !LIST_ITEM.test(line) && !FENCE.test(line)
		&& !HEADING.test(line) && !RULE.test(line) && !UNDERLINE.test(line);
}

function strip(line: string): string {
	return line.replace(QUOTE, '').replace(LIST_ITEM, '').trim();
}

function closes(line: string, mark: string): boolean {
	const text = line.trim();
	return text.length >= mark.length && text === (mark[0] ?? '').repeat(text.length);
}
