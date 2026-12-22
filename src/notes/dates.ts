/** A session date as LoreMonkey writes it: `2026-08-11`, sometimes with a time a person added. */
const DATE = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}:\d{2}))?/;

export interface SessionDate {
	/** `YYYY-MM-DD`, what the panel shows. */
	day: string;
	/** The same with any time of day, so that plain text order is time order. */
	order: string;
}

/**
 * Reads a date property. Returns null for anything that is not a real day.
 *
 * The parts are compared as text and never turned into a local `Date`, which
 * would move the day in time zones west of Greenwich.
 */
export function readDate(value: unknown): SessionDate | null {
	const text = value instanceof Date && !Number.isNaN(value.getTime())
		? value.toISOString().slice(0, 10)
		: value;
	if (typeof text !== 'string') return null;

	const match = DATE.exec(text);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	if (month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) return null;

	const iso = `${match[1]}-${pad(month)}-${pad(day)}`;
	return { day: iso, order: match[4] ? `${iso} ${match[4].padStart(5, '0')}` : iso };
}

function daysIn(year: number, month: number): number {
	return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function pad(value: number): string {
	return String(value).padStart(2, '0');
}
