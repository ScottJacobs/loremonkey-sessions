import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeEditor, settle, startPlugin } from './support/fake-obsidian.ts';

const COAST = 'The Lantern Coast/Sessions/';
const LATEST = `${COAST}2026-09-15 The Lantern Coast.md`;
const SESSION = (date: string, campaign: string, body = 'It rained.') =>
	`---\nloremonkey-campaign: ${campaign}\nloremonkey-type: session\nloremonkey-date: ${date}\n---\n\n${body}\n`;

const rows = (view: any): any[] => [...view.contentEl.querySelectorAll('[data-loremonkey-key]')];
const row = (view: any, key: string) => rows(view).find((el) => el.dataset.loremonkeyKey === key);
const labels = (view: any) => rows(view).filter((el) => el.getAttribute('role') === 'button')
	.map((el) => el.textContent);

test('the panel lists each campaign with its sessions, people, and places', async () => {
	const { openPanel } = startPlugin({ fixture: 'folders' });
	const view = await openPanel();
	assert.deepEqual(labels(view), [
		'The Lantern Coast', 'Sessions14', 'The party3', 'NPCs4', 'Factions2', 'Places4',
		'Salt and Static', 'Sessions3', 'The party2', 'Places2']);
	const notes = rows(view).filter((el) => el.getAttribute('role') === 'link').map((el) => el.textContent);
	assert.equal(notes[0], '2026-09-15 The Lantern Coast');
	assert.equal(notes[1], 'Session 13 Nobody lit it2026-09-08');
	assert.ok(notes[2].startsWith('Session 12 The long way round') && notes[2].endsWith('and went2026-09-01'));
});

test('an empty vault explains itself, with one link', async () => {
	const { openPanel } = startPlugin();
	const view = await openPanel();
	assert.match(view.contentEl.textContent, /no LoreMonkey notes in this vault yet/);
	const links = [...view.contentEl.querySelectorAll('a')].map((el: any) => el.getAttribute('href'));
	assert.deepEqual(links, ['https://loremonkey.com/help/obsidian']);
});

test('while Obsidian is still reading, the panel does not claim the vault is empty', async () => {
	const { openPanel, finishReading } = startPlugin({ fixture: 'folders', unread: true });
	const view = await openPanel();
	assert.equal(view.contentEl.textContent, 'Reading your notes…');
	await finishReading();
	assert.equal(labels(view)[0], 'The Lantern Coast');
});

test('the panel follows notes that are added, renamed, edited, and deleted', async () => {
	const { openPanel, write, rename, remove } = startPlugin();
	const view = await openPanel();
	await write('Sessions/One.md', SESSION('2026-01-01', 'Ash'));
	assert.deepEqual(rows(view).map((el) => el.textContent), ['Ash', 'Sessions1', 'One2026-01-01']);
	await rename('Sessions/One.md', 'Sessions/The first.md');
	assert.equal(rows(view)[2].textContent, 'The first2026-01-01');
	await write('Sessions/The first.md', SESSION('someday', 'Ash'));
	assert.equal(rows(view)[2].textContent, 'The firstNo date');
	await write('Sessions/The first.md', 'The properties were taken out.');
	assert.match(view.contentEl.textContent, /no LoreMonkey notes/);
	await write('Sessions/The first.md', SESSION('2026-01-01', 'Ash'));
	await remove('Sessions/The first.md');
	assert.match(view.contentEl.textContent, /no LoreMonkey notes/);
});

test('a campaign with people but no recaps says so', async () => {
	const { openPanel, write } = startPlugin();
	const view = await openPanel();
	await write('Entities/Pell.md', '---\nloremonkey-campaign: Ash\nloremonkey-type: npc\n---\n');
	assert.match(view.contentEl.textContent, /^AshSessions0No session recaps yet\.NPCs1Pell$/);
});

test('a click opens the note, and a middle click opens it in a new tab', async () => {
	const { openPanel, opened, window, workspace, platform } = startPlugin({ fixture: 'folders' });
	const view = await openPanel();
	const first = row(view, `note:${LATEST}`);
	first.click();
	first.dispatchEvent(new window.MouseEvent('auxclick', { button: 1 }));
	first.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter' }));
	await settle();
	assert.deepEqual(opened, [
		{ path: LATEST, where: false }, { path: LATEST, where: 'tab' }, { path: LATEST, where: false }]);
	assert.ok(first.classList.contains('is-active'));
	assert.equal(workspace.rightSplit.collapsed, false);
	platform.isPhone = true;
	first.click();
	await settle();
	assert.equal(workspace.rightSplit.collapsed, true);
});

test('sections open and close, stay that way, and are saved with the layout', async () => {
	const { openPanel, write, workspace } = startPlugin({ fixture: 'folders' });
	const view = await openPanel();
	const places = 'section:the lantern coast/place';
	assert.equal(row(view, places).getAttribute('aria-expanded'), 'false');
	row(view, places).click();
	assert.equal(row(view, places).getAttribute('aria-expanded'), 'true');
	assert.equal(workspace.saves, 1);
	await write('Sessions/New.md', SESSION('2027-01-01', 'Salt and Static'));
	assert.equal(row(view, places).getAttribute('aria-expanded'), 'true');
	const again = await openPanel(view.getState());
	assert.equal(row(again, places).getAttribute('aria-expanded'), 'true');
	const damaged = await openPanel({ open: { 'the lantern coast': 'yes' } });
	assert.equal(row(damaged, 'section:the lantern coast').getAttribute('aria-expanded'), 'true');
});

test('the block shows the newest recap whole, with links that reach the right campaign', async () => {
	const { block, rendered, write } = startPlugin({ fixture: 'folders' });
	await write('Salt and Static/Entities/Oskar Vane.md', '---\nloremonkey-type: npc\n---\n');
	const { el } = await block('The Lantern Coast\n', 'Prep.md');
	assert.equal(el.querySelector('.loremonkey-latest-title').textContent, '2026-09-15 The Lantern Coast');
	assert.equal(el.querySelector('.loremonkey-latest-details'), null);
	assert.equal(rendered.length, 1);
	assert.equal(rendered[0]!.source, LATEST);
	assert.ok(!rendered[0]!.markdown.includes('loremonkey-type'));
	assert.ok(rendered[0]!.markdown.includes('[[The Lantern Coast/Entities/Oskar Vane|Oskar Vane]]'));
	assert.ok(rendered[0]!.markdown.includes('## For next session'));
});

test('the block follows the vault, and is not redrawn for nothing', async () => {
	const { block, rendered, write, remove } = startPlugin({ fixture: 'folders' });
	const { el, child } = await block('salt and static', 'Prep.md');
	const title = () => el.querySelector('.loremonkey-latest-title').textContent;
	assert.equal(title(), 'Session 3 My own notes');
	assert.equal(el.querySelector('.loremonkey-latest-details').textContent, 'Salt and Static · 2026-08-01');
	await write('Notes.md', SESSION('2020-01-01', 'Other'));
	assert.equal(rendered.length, 1);
	await write('Salt and Static/Sessions/Session 4.md', SESSION('2026-08-15', 'Salt and Static'));
	assert.equal(title(), 'Session 4');
	await write('Salt and Static/Sessions/Session 4.md', SESSION('2026-08-15', 'Salt and Static', 'It snowed.'));
	assert.match(el.textContent, /It snowed/);
	await remove('Salt and Static/Sessions/Session 4.md');
	assert.equal(title(), 'Session 3 My own notes');
	child.unload();
	const count = rendered.length;
	await write('Salt and Static/Sessions/Session 5.md', SESSION('2026-09-15', 'Salt and Static'));
	assert.equal(rendered.length, count);
});

test('the block explains itself when there is nothing to show', async () => {
	const { block, write } = startPlugin({ fixture: 'folders' });
	assert.match((await block('', 'Prep.md')).el.textContent, /more than one campaign.*“The Lantern Coast” or “Salt and Static”/);
	assert.match((await block('Lantern', 'Prep.md')).el.textContent, /no campaign called “Lantern”/);
	assert.match((await block('The Lantern Coast', LATEST)).el.textContent, /^This note is the latest recap/);
	await write('Empty.md', SESSION('2027-01-01', 'Empty', ''));
	assert.match((await block('Empty', 'Prep.md')).el.textContent, /This recap is empty/);
	const bare = startPlugin();
	assert.match((await bare.block('', 'Prep.md')).el.textContent, /^There are no session recaps/);
});

test('a block inside a block draws nothing, so a recap cannot repeat forever', async () => {
	const { block, rendered } = startPlugin({ fixture: 'folders' });
	const { el } = await block('The Lantern Coast', 'Prep.md');
	const inner = await block('The Lantern Coast', 'Other.md', el);
	assert.equal(inner.el.textContent, '');
	assert.equal(rendered.length, 1);

	// Obsidian may put the inner block in place only after asking for it.
	const late = await block('The Lantern Coast', 'Other.md', null, (made: any) => el.appendChild(made));
	assert.equal(late.el.textContent, '');
	assert.equal(rendered.length, 1);
});

test('the command inserts a link and the first paragraph at the cursor', async () => {
	const { plugin, write } = startPlugin();
	await write('Ash/Sessions/The bridge.md', SESSION('2026-01-01', 'Ash', '## Overview\n\nThey met [[Entities/Pell|Pell]].\n\nLater.'));
	await write('Ash/Entities/Pell.md', '---\nloremonkey-type: npc\n---\n');
	const editor = fakeEditor('# Prep\n');
	plugin.commands.get('insert-latest-recap').editorCallback(editor, { file: { path: 'Prep.md' } });
	await settle();
	assert.equal(editor.state.text, '# Prep\n[[The bridge]]\n\nThey met [[Pell|Pell]].\n');
	assert.equal(editor.state.offset, editor.state.text.length);
	assert.ok(editor.state.focused);
});

test('the command never writes into the properties of a note', async () => {
	const { plugin, write } = startPlugin();
	await write('Sessions/One.md', SESSION('2026-01-01', 'Ash'));
	const editor = fakeEditor('---\ntags: [prep]\n---\nNotes', 6);
	plugin.commands.get('insert-latest-recap').editorCallback(editor, { file: { path: 'Prep.md' } });
	await settle();
	assert.equal(editor.state.text, '---\ntags: [prep]\n---\n[[One]]\n\nIt rained.\n\nNotes');
});

test('the command asks which campaign when there is a choice, and says when there is none', async () => {
	const several = startPlugin({ fixture: 'folders' });
	const editor = fakeEditor('');
	several.plugin.commands.get('insert-latest-recap').editorCallback(editor, { file: { path: 'Prep.md' } });
	await settle();
	const [picker] = several.pickers;
	assert.deepEqual(picker.getItems().map((one: any) => picker.getItemText(one)), ['The Lantern Coast', 'Salt and Static']);
	picker.onChooseItem(picker.getItems()[1]);
	await settle();
	assert.match(editor.state.text, /^\[\[Session 3 My own notes\]\]\n\nI missed the first hour/);

	const none = startPlugin();
	none.plugin.commands.get('insert-latest-recap').editorCallback(fakeEditor(''), { file: null });
	await settle();
	assert.deepEqual(none.notices, ['There are no session recaps from LoreMonkey in this vault yet.']);
});

test('the ribbon and the command open the panel, and unloading lets go of everything', async () => {
	const { app, plugin, workspace } = startPlugin({ fixture: 'folders' });
	assert.equal(plugin.ribbon[0].title, 'Open sessions');
	plugin.ribbon[0].run();
	await settle();
	assert.deepEqual(workspace.ensured, { type: 'loremonkey-sessions', side: 'right' });
	assert.deepEqual([...plugin.commands.keys()], ['open-sessions', 'insert-latest-recap']);
	plugin.unload();
	assert.equal(app.vault.handlers.length + app.metadataCache.handlers.length, 0);
});

test('main.js reaches no network, no storage, and nothing that phones lack', async () => {
	const { readFile } = await import('node:fs/promises');
	const code = await readFile(new URL('../main.js', import.meta.url), 'utf8');
	for (const word of ['fetch(', 'requestUrl', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'EventSource',
		'localStorage', 'eval(', 'innerHTML', 'require("electron")', 'require("fs")', '(?<=', '(?<!']) {
		assert.ok(!code.includes(word), `main.js should not contain ${word}`);
	}
	assert.deepEqual([...new Set(code.match(/https?:\/\/[^\s"'`)]+/g))], ['https://loremonkey.com/help/obsidian']);
	assert.deepEqual([...new Set(code.match(/require\([^)]*\)/g))], ['require("obsidian")']);
});
