import { campaignKey } from './model.ts';
import type { Campaign, LoreNote } from './model.ts';

export type Latest =
	| { kind: 'recap'; campaign: Campaign; note: LoreNote }
	| { kind: 'message'; text: string };

/** Shown for notes whose campaign property was removed. */
export const UNNAMED = 'No campaign name';

/**
 * Decides what a `loremonkey-latest` block shows. `wanted` is what is written
 * inside the block, and `host` is the note the block is in.
 */
export function chooseLatest(campaigns: readonly Campaign[], wanted: string, host: string): Latest {
	const name = wanted.trim();
	if (campaigns.every((campaign) => campaign.sessions.length === 0)) {
		return message('There are no session recaps from LoreMonkey in this vault yet.');
	}

	const named = campaigns.filter((campaign) => campaign.key);
	const choices = named.length > 0 ? named : campaigns;
	const names = choices.map((campaign) => `“${campaign.name || UNNAMED}”`);
	const chosen = name
		? choices.find((campaign) => campaign.key === campaignKey(name))
		: choices.length === 1 ? choices[0] : undefined;

	if (!chosen && name) {
		return message(`There is no campaign called “${name}” in this vault. ${
			names.length === 1 ? 'The campaign here is' : 'The campaigns here are'} ${list(names)}.`);
	}
	if (!chosen) {
		return message(`This vault has more than one campaign. Write the name of one inside this block: ${
			list(names, 'or')}.`);
	}

	const note = chosen.sessions[0];
	if (!note) return message(`“${chosen.name}” has no session recaps yet.`);
	if (note.path === host) {
		return message('This note is the latest recap. Use this block in another note to show it there.');
	}
	return { kind: 'recap', campaign: chosen, note };
}

function message(text: string): Latest {
	return { kind: 'message', text };
}

function list(names: readonly string[], word = 'and'): string {
	if (names.length < 3) return names.join(` ${word} `);
	return `${names.slice(0, -1).join(', ')}, ${word} ${names[names.length - 1] ?? ''}`;
}
