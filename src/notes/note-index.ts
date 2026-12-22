import { Component, debounce, Events } from 'obsidian';
import type { App, EventRef, TFile } from 'obsidian';
import { groupCampaigns, readNote, TYPE_PROPERTY } from './model.ts';
import type { Campaign, LoreNote } from './model.ts';

/** How long to go on saying that notes are being read when Obsidian never says it finished. */
const LONGEST_WAIT = 10_000;

/**
 * Keeps the list of LoreMonkey notes in step with the vault. It reads only
 * what Obsidian has already read: the properties in the metadata cache.
 */
export class NoteIndex extends Component {
	private readonly app: App;
	private readonly events = new Events();
	private readonly paths = new Set<string>();
	private campaigns: Campaign[] = [];
	private settled = false;
	private waiting = true;
	private readonly refreshSoon = debounce(() => this.refresh(), 250);

	constructor(app: App) {
		super();
		this.app = app;
	}

	override onload(): void {
		const { metadataCache, vault, workspace } = this.app;
		this.registerEvent(metadataCache.on('changed', (file) => {
			if (this.waiting || this.paths.has(file.path) || this.isMarked(file)) this.refreshSoon();
		}));
		this.registerEvent(metadataCache.on('deleted', () => this.refreshSoon()));
		this.registerEvent(metadataCache.on('resolved', () => {
			if (this.settled) return;
			this.settle();
		}));
		this.registerEvent(vault.on('rename', () => this.refreshSoon()));
		this.registerEvent(vault.on('delete', () => this.refreshSoon()));

		workspace.onLayoutReady(() => {
			this.refresh();
			if (!this.waiting) return;
			const timer = window.setTimeout(() => this.settle(), LONGEST_WAIT);
			this.register(() => window.clearTimeout(timer));
		});
		this.register(() => this.refreshSoon.cancel());
	}

	/** Every campaign in the vault, the one played most recently first. */
	list(): readonly Campaign[] {
		return this.campaigns;
	}

	/** True while Obsidian is still reading the vault, when an empty list means nothing yet. */
	isReading(): boolean {
		return this.waiting;
	}

	/** Calls back after each time the notes were looked at again. */
	onRefresh(callback: () => void): EventRef {
		return this.events.on('refresh', callback);
	}

	/** Looks at the vault again now, rather than after the usual short wait. */
	refresh(): void {
		const { metadataCache, vault } = this.app;
		const notes: LoreNote[] = [];
		let unread = false;
		this.paths.clear();
		for (const file of vault.getMarkdownFiles()) {
			const cache = metadataCache.getFileCache(file);
			if (!cache && file.stat.size > 0) unread = true;
			const note = readNote({
				path: file.path,
				name: file.basename,
				folder: file.parent?.name ?? '',
				properties: cache?.frontmatter,
			});
			if (!note) continue;
			notes.push(note);
			this.paths.add(file.path);
		}
		this.waiting = !this.settled && (unread || !this.app.workspace.layoutReady);
		this.campaigns = groupCampaigns(notes);
		this.events.trigger('refresh');
	}

	private settle(): void {
		this.settled = true;
		this.refresh();
	}

	private isMarked(file: TFile): boolean {
		return this.app.metadataCache.getFileCache(file)?.frontmatter?.[TYPE_PROPERTY] !== undefined;
	}
}
