import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readDate } from '../src/notes/dates.ts';
import { chooseLatest } from '../src/notes/latest.ts';
import { campaignKey, dateLabel, groupCampaigns, readNote } from '../src/notes/model.ts';
import type { LoreNote } from '../src/notes/model.ts';
import {
	firstParagraph, insertion, relinked, withoutLatestBlocks, withoutProperties,
} from '../src/notes/recap-text.ts';
import { readVault } from './support/vault-files.ts';

function note(name: string, properties: Record<string, unknown>, folder = 'Sessions'): LoreNote {
	const found = readNote({ path: `${folder}/${name}.md`, name, folder, properties });
	assert.ok(found, `${name} should be read as a LoreMonkey note`);
	return found;
}

function session(name: string, date: unknown, campaign: unknown = 'Coast'): LoreNote {
	return note(name, {
		'loremonkey-type': 'session', 'loremonkey-campaign': campaign, 'loremonkey-date': date,
	});
}

test('reads the date LoreMonkey writes, and dates people edit', () => {
	assert.equal(readDate('2026-08-11')?.day, '2026-08-11');
	assert.equal(readDate('2026-8-1')?.day, '2026-08-01');
	assert.deepEqual(readDate('2026-08-11T19:30'), { day: '2026-08-11', order: '2026-08-11 19:30' });
	assert.equal(readDate(new Date('2026-08-11'))?.day, '2026-08-11');
	assert.equal(readDate('2028-02-29')?.day, '2028-02-29');
});

test('a date that is not a real day is no date', () => {
	for (const value of [undefined, null, '', 'last Tuesday', '2026-13-01', '2026-02-30', '11/08/2026',
		20260811, ['2026-08-11'], {}, new Date('nonsense')]) {
		assert.equal(readDate(value), null, JSON.stringify(value));
	}
});

test('only notes with the LoreMonkey type property are read', () => {
	const at = { path: 'a.md', name: 'a', folder: '' };
	assert.equal(readNote({ ...at, properties: undefined }), null);
	assert.equal(readNote({ ...at, properties: { tags: ['loremonkey'] } }), null);
	assert.equal(readNote({ ...at, properties: { 'loremonkey-type': null } }), null);
	assert.equal(readNote({ ...at, properties: { 'loremonkey-type': ['session'] } }), null);
});

test('sessions run newest first, by number on the same day, with undated ones last', () => {
	const [campaign] = groupCampaigns([
		session('Session 2', '2026-06-09'),
		session('Lost and found', 'soon'),
		session('Session 10', '2026-08-18'),
		session('Session 9', '2026-08-18'),
		session('Session 1', '2026-06-02'),
	]);
	assert.deepEqual(campaign?.sessions.map((one) => one.name),
		['Session 10', 'Session 9', 'Session 2', 'Session 1', 'Lost and found']);
	assert.equal(dateLabel(campaign.sessions[4]!), 'No date');
	assert.equal(dateLabel(campaign.sessions[0]!), '2026-08-18');
});

test('a date in the note name stands in for a missing property, and is not shown twice', () => {
	const found = session('2026-08-11 Coast', undefined);
	assert.equal(found.date?.day, '2026-08-11');
	assert.equal(dateLabel(found), null);
	assert.equal(session('2026-08-11 Coast', '2026-08-12').date?.day, '2026-08-12');
});

test('the campaign played most recently is first, and notes with no campaign are last', () => {
	const campaigns = groupCampaigns([
		session('a', '2026-01-01', 'Old'), session('b', '2026-12-01', null),
		session('c', '2026-05-01', 'New'), session('d', '2026-02-01', 'new'),
	]);
	assert.deepEqual(campaigns.map((one) => one.name), ['New', 'Old', '']);
	assert.equal(campaigns[0]?.sessions.length, 2);
});

test('campaign names match however they were typed', () => {
	assert.equal(campaignKey('  Ash:  The Fall '), campaignKey('ash the fall'));
	assert.notEqual(campaignKey('Ash'), campaignKey('Ashfall'));
});

test('an exported vault is read as LoreMonkey wrote it', () => {
	const campaigns = groupCampaigns(readVault('folders').flatMap((file) => readNote(file) ?? []));
	assert.deepEqual(campaigns.map((one) => one.name), ['The Lantern Coast', 'Salt and Static']);
	const [coast, station] = campaigns;
	assert.equal(coast?.sessions.length, 14);
	assert.equal(coast.sessions[0]?.name, '2026-09-15 The Lantern Coast');
	assert.equal(coast.sessions[13]?.name, '2026-06-02 The Lantern Coast');
	assert.deepEqual(coast.groups.map((group) => [group.title, group.notes.length]),
		[['The party', 3], ['NPCs', 4], ['Factions', 2], ['Places', 4]]);
	// The campaign's own Party note has the same type as its members' notes.
	assert.deepEqual(station?.groups[0]?.notes.map((one) => one.name), ['Dov Lindqvist', 'Ren Okafor']);
});

test('an export without a campaign folder is read the same way', () => {
	const [campaign, ...rest] = groupCampaigns(readVault('no-folder').flatMap((file) => readNote(file) ?? []));
	assert.equal(rest.length, 0);
	assert.equal(campaign?.name, 'Salt and Static');
	assert.equal(campaign.sessions.length, 3);
	assert.deepEqual(campaign.groups.map((group) => [group.type, group.notes.length]), [['party', 2], ['place', 2]]);
});

test('campaign names that YAML does not read as text still group', () => {
	const campaigns = groupCampaigns(readVault('odd-names').flatMap((file) => readNote(file) ?? []));
	assert.deepEqual(campaigns.map((one) => one.name).sort(), ['2026', 'Ashfall', 'Yes']);
	assert.ok(campaigns.every((one) => one.sessions.length === 1));
});

const FRONT = '---\nloremonkey-type: session\n---\n\n';

test('the first paragraph is the first thing the recap says', () => {
	const cases: [string, string, string][] = [
		['plain', `${FRONT}One line.\nStill one.\n\nTwo.`, 'One line.\nStill one.'],
		['Windows line endings', `${FRONT}One.\n\nTwo.`.replace(/\n/g, '\r\n'), 'One.'],
		['under headings', `${FRONT}# Session\n\n## Overview\n\nHere.\n`, 'Here.'],
		['right after a heading', '## Overview\nHere.', 'Here.'],
		['underlined heading', 'Session 12\n===\n\nHere.', 'Here.'],
		['bold line as a heading', '**Session 12**\n\n**Pell** ran.', '**Pell** ran.'],
		['opens with a list', '## People\n\n- Ines let them\n  cross.\n- Pell.', 'Ines let them\ncross.'],
		['a task', '- [ ] Pay the toll', 'Pay the toll'],
		['numbered list', '1. They left.\n2. They came back.', 'They left.'],
		['a quote', '> Nobody lit it.\n> It burned.\n\nThen.', 'Nobody lit it.\nIt burned.'],
		['passes over pictures, code, tables, and comments',
			'![[map.png]]\n\n```\ncode\n```\n\n|a|b|\n|-|-|\n\n%% note %%\n<!-- x -->\n---\n\nHere.', 'Here.'],
		['drops a block id', 'The end. ^the-end', 'The end.'],
		['no properties', 'Just text', 'Just text'],
		['empty properties', '---\n---\nText', 'Text'],
		['a rule is not properties', 'Text\n\n---\n\nMore', 'Text'],
	];
	for (const [name, text, expected] of cases) assert.equal(firstParagraph(text), expected, name);
});

test('a recap with nothing to quote gives nothing', () => {
	for (const text of ['', FRONT, `${FRONT}## Overview\n`, '```\nopen fence', '![[a.png]]',
		`${FRONT}## Overview\n\n\n## Cast\n\n- [[Entities/Pell|Pell]]\n`]) {
		assert.equal(firstParagraph(text), '', JSON.stringify(text));
	}
});

test('every exported recap has a first paragraph', () => {
	for (const file of readVault('folders')) {
		if (readNote(file)?.type !== 'session') continue;
		const found = firstParagraph(file.text);
		assert.ok(found.length > 20 && !/^[#\-|>]/.test(found), `${file.name}: ${found}`);
	}
});

test('properties come off, and nothing else does', () => {
	assert.equal(withoutProperties(`${FRONT}Text\n\n---\n\nMore\n`), 'Text\n\n---\n\nMore');
});

test('a latest-recap block inside a recap is left out, and other code stays', () => {
	assert.equal(withoutLatestBlocks('a\n```loremonkey-latest\nCoast\n```\nb\n```js\nc\n```'), 'a\nb\n```js\nc\n```');
	assert.equal(withoutLatestBlocks('~~~~\n```loremonkey-latest\n```\n~~~~'), '~~~~\n```loremonkey-latest\n```\n~~~~');
});

test('links are pointed at the same note, keeping what they say', () => {
	const resolve = (target: string) => ({ 'Entities/Pell': 'Coast/Entities/Pell', '': 'Recap' })[target] ?? null;
	assert.equal(relinked('[[Entities/Pell|the boy]] and [[Entities/Pell]]', resolve),
		'[[Coast/Entities/Pell|the boy]] and [[Coast/Entities/Pell|Entities/Pell]]');
	assert.equal(relinked('[[Entities/Pell#Past|then]] [[#Later]] [[Nobody]]', resolve),
		'[[Coast/Entities/Pell#Past|then]] [[Recap#Later|Later]] [[Nobody]]');
});

test('inserted text keeps clear of what is on the line', () => {
	assert.equal(insertion('[[A]]', 'Text.', '', ''), '[[A]]\n\nText.\n');
	assert.equal(insertion('[[A]]', '', '', ''), '[[A]]\n');
	assert.equal(insertion('[[A]]', 'Text.', 'before', 'after'), '\n\n[[A]]\n\nText.\n\n');
});

test('the block chooses a recap or says why it cannot', () => {
	const coast = session('c', '2026-05-01', 'Coast');
	const old = session('o', '2026-01-01', 'Old');
	const text = (notes: LoreNote[], wanted: string, host = 'Prep.md') => {
		const latest = chooseLatest(groupCampaigns(notes), wanted, host);
		return latest.kind === 'recap' ? latest.note.name : latest.text;
	};
	assert.equal(text([coast], ''), 'c');
	assert.equal(text([coast, old], ' OLD \n'), 'o');
	assert.equal(text([coast, session('x', '2026-09-01', null)], ''), 'c');
	assert.match(text([], 'Coast'), /^There are no session recaps/);
	assert.match(text([coast, old], ''), /more than one campaign.*“Coast” or “Old”\.$/);
	assert.match(text([coast], 'Cost'), /no campaign called “Cost”.*The campaign here is “Coast”\.$/);
	assert.match(text([coast, old, session('t', '2025-01-01', 'Third')], 'Cost'), /“Coast”, “Old”, and “Third”\.$/);
	assert.match(text([coast, note('Pell', { 'loremonkey-type': 'npc', 'loremonkey-campaign': 'New' })], 'new'),
		/^“New” has no session recaps yet/);
	assert.match(text([coast], '', coast.path), /^This note is the latest recap/);
});
