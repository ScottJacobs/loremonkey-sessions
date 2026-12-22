import { readDate } from './dates.ts';
import type { SessionDate } from './dates.ts';

/** What the plugin knows about a note before it decides whether LoreMonkey wrote it. */
export interface NoteSource {
	path: string;
	/** The note name, without its folder or extension. */
	name: string;
	/** The name of the folder the note is in. */
	folder: string;
	properties: Record<string, unknown> | null | undefined;
}

/** A note LoreMonkey marked. */
export interface LoreNote {
	path: string;
	name: string;
	campaign: string;
	type: string;
	date: SessionDate | null;
}

export interface NoteGroup {
	type: string;
	title: string;
	notes: LoreNote[];
}

export interface Campaign {
	/** Identifies the campaign however its name was typed. */
	key: string;
	name: string;
	/** Newest first, with undated sessions last. */
	sessions: LoreNote[];
	/** People, places, and the rest, in a fixed order, without empty groups. */
	groups: NoteGroup[];
}

export const TYPE_PROPERTY = 'loremonkey-type';
const CAMPAIGN_PROPERTY = 'loremonkey-campaign';
const DATE_PROPERTY = 'loremonkey-date';
const SESSION = 'session';

/** The kinds of entry LoreMonkey exports, under the titles it gives them. */
const GROUPS: readonly (readonly [type: string, title: string])[] = [
	['party', 'The party'],
	['npc', 'NPCs'],
	['person', 'People'],
	['deity', 'Gods'],
	['faction', 'Factions'],
	['place', 'Places'],
	['item', 'Items'],
	['thread', 'Threads'],
	['entity', 'Everyone else'],
];

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Reads one note's properties, or returns null if LoreMonkey did not mark it. */
export function readNote(source: NoteSource): LoreNote | null {
	const type = asText(source.properties?.[TYPE_PROPERTY]).toLowerCase();
	if (!type) return null;
	return {
		path: source.path,
		name: source.name,
		campaign: asText(source.properties?.[CAMPAIGN_PROPERTY]),
		type: isPartyFile(type, source) ? 'party-file' : type,
		// A default name starts with the date, which stands in for a date
		// property that was removed or mistyped.
		date: type === SESSION
			? readDate(source.properties?.[DATE_PROPERTY]) ?? readDate(source.name)
			: null,
	};
}

/**
 * LoreMonkey gives the campaign's own `Party` note the same type as the note
 * of each party member. The members live in the entries folder.
 */
function isPartyFile(type: string, source: NoteSource): boolean {
	return type === 'party'
		&& (source.name === 'Party' || source.name.endsWith(' - Party'))
		&& !source.folder.endsWith('Entities');
}

/**
 * Groups notes by campaign. The campaign played most recently comes first,
 * and notes with no campaign name come last.
 */
export function groupCampaigns(notes: readonly LoreNote[]): Campaign[] {
	const byKey = new Map<string, LoreNote[]>();
	for (const note of notes) {
		const key = campaignKey(note.campaign);
		const held = byKey.get(key);
		if (held) held.push(note);
		else byKey.set(key, [note]);
	}

	const campaigns: Campaign[] = [];
	for (const [key, held] of byKey) {
		const sessions = held.filter((note) => note.type === SESSION).sort(newestFirst);
		const groups = GROUPS.map(([type, title]) => ({
			type,
			title,
			notes: held.filter((note) => note.type === type).sort(byName),
		})).filter((group) => group.notes.length > 0);
		campaigns.push({ key, name: (sessions[0] ?? held[0])?.campaign ?? '', sessions, groups });
	}
	return campaigns.sort(byLastPlayed);
}

/**
 * A campaign name reduced to what has to match. LoreMonkey leaves out the
 * characters a file name cannot hold, so `Ash: The Fall` and `Ash The Fall`
 * are the same campaign.
 */
export function campaignKey(name: string): string {
	return name.replace(/[<>:"/\\|?*]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** The date to show beside a session, or null when its name already says it. */
export function dateLabel(note: LoreNote): string | null {
	if (!note.date) return 'No date';
	return note.name.includes(note.date.day) ? null : note.date.day;
}

/** YAML reads a campaign called `2026` as a number, so names are not always text. */
function asText(value: unknown): string {
	if (typeof value === 'string') return value.trim();
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	return '';
}

function newestFirst(a: LoreNote, b: LoreNote): number {
	const left = a.date?.order ?? '';
	const right = b.date?.order ?? '';
	if (left !== right) return left < right ? 1 : -1;
	return collator.compare(b.name, a.name) || collator.compare(a.path, b.path);
}

function byName(a: LoreNote, b: LoreNote): number {
	return collator.compare(a.name, b.name) || collator.compare(a.path, b.path);
}

function byLastPlayed(a: Campaign, b: Campaign): number {
	if (!a.key !== !b.key) return a.key ? -1 : 1;
	const left = a.sessions[0]?.date?.order ?? '';
	const right = b.sessions[0]?.date?.order ?? '';
	if (left !== right) return left < right ? 1 : -1;
	return collator.compare(a.name, b.name);
}
