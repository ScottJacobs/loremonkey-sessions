import { Keymap, Notice } from 'obsidian';
import type { App, UserEvent } from 'obsidian';

/** Opens a note the way Obsidian's own lists do, with the same keys for a new tab or window. */
export async function openNote(app: App, path: string, event: UserEvent): Promise<void> {
	const file = app.vault.getFileByPath(path);
	if (!file) {
		new Notice('That note is no longer in this vault.');
		return;
	}
	await app.workspace.getLeaf(Keymap.isModEvent(event)).openFile(file);
}

/** Runs an action on a click, a middle click, or the keyboard. */
export function onActivate(el: HTMLElement, action: (event: UserEvent) => void): void {
	el.addEventListener('click', (event) => {
		event.preventDefault();
		action(event);
	});
	el.addEventListener('mousedown', (event) => {
		// A middle click would otherwise start scrolling the panel.
		if (event.button === 1) event.preventDefault();
	});
	el.addEventListener('auxclick', (event) => {
		if (event.button !== 1) return;
		event.preventDefault();
		action(event);
	});
	el.addEventListener('keydown', (event) => {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		action(event);
	});
}
