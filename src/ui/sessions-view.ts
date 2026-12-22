import { ItemView, Platform, setIcon } from 'obsidian';
import type { ViewStateResult, WorkspaceLeaf } from 'obsidian';
import { UNNAMED } from '../notes/latest.ts';
import { dateLabel } from '../notes/model.ts';
import type { Campaign, LoreNote } from '../notes/model.ts';
import type { NoteIndex } from '../notes/note-index.ts';
import { onActivate, openNote } from './open-note.ts';

export const SESSIONS_VIEW = 'loremonkey-sessions';
export const SESSIONS_ICON = 'scroll-text';
const HELP_LINK = 'https://loremonkey.com/help/obsidian';

/** The side panel: every campaign, its sessions, and its people and places. */
export class SessionsView extends ItemView {
	override navigation = false;
	override icon = SESSIONS_ICON;
	private readonly index: NoteIndex;
	/** Which sections the person opened or closed. The rest keep their default. */
	private openSections = new Map<string, boolean>();
	private rows = new Map<string, HTMLElement>();
	private shown = '';

	constructor(leaf: WorkspaceLeaf, index: NoteIndex) {
		super(leaf);
		this.index = index;
	}

	getViewType(): string {
		return SESSIONS_VIEW;
	}

	getDisplayText(): string {
		return 'Sessions';
	}

	protected override async onOpen(): Promise<void> {
		this.contentEl.addClass('loremonkey-sessions');
		this.registerEvent(this.index.onRefresh(() => this.render()));
		this.registerEvent(this.app.workspace.on('file-open', () => this.markActive()));
		this.render();
	}

	override getState(): Record<string, unknown> {
		return { ...super.getState(), open: Object.fromEntries(this.openSections) };
	}

	override async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const saved = (state as { open?: unknown } | null)?.open;
		if (saved && typeof saved === 'object') {
			this.openSections = new Map(Object.entries(saved)
				.filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'));
			this.render(true);
		}
		await super.setState(state, result);
	}

	private render(always = false): void {
		const campaigns = this.index.list();
		const reading = this.index.isReading();
		const next = JSON.stringify([reading && campaigns.length === 0, campaigns]);
		if (!always && next === this.shown) return;
		this.shown = next;

		const { contentEl } = this;
		const top = contentEl.scrollTop;
		const focused = (contentEl.doc.activeElement as HTMLElement | null)?.dataset.loremonkeyKey;
		contentEl.empty();
		this.rows.clear();

		if (campaigns.length === 0) {
			if (reading) contentEl.createDiv({ cls: 'loremonkey-sessions-note', text: 'Reading your notes…' });
			else this.renderEmpty();
			return;
		}
		for (const campaign of campaigns) this.renderCampaign(contentEl, campaign);

		this.markActive();
		contentEl.scrollTop = top;
		if (focused) {
			Array.from(contentEl.querySelectorAll<HTMLElement>('[data-loremonkey-key]'))
				.find((el) => el.dataset.loremonkeyKey === focused)?.focus({ preventScroll: true });
		}
	}

	private renderEmpty(): void {
		const el = this.contentEl.createDiv({ cls: 'loremonkey-sessions-note' });
		el.createEl('p', {
			text: 'There are no LoreMonkey notes in this vault yet.',
			cls: 'loremonkey-sessions-note-title',
		});
		el.createEl('p', {
			text: 'This panel lists your session recaps, and the people and places in them, for each campaign.',
		});
		el.createEl('p', {
			text: 'The notes come from the LoreMonkey app for Windows. Export a campaign to this vault there, and it appears here.',
		});
		el.createEl('p').createEl('a', { text: 'How to export a campaign', href: HELP_LINK });
	}

	private renderCampaign(parent: HTMLElement, campaign: Campaign): void {
		const body = this.renderSection(parent, campaign.key, campaign.name || UNNAMED, null, true);
		const sessions = this.renderSection(
			body, `${campaign.key}/session`, 'Sessions', campaign.sessions.length, true);
		for (const note of campaign.sessions) this.renderNote(sessions, note, dateLabel(note));
		if (campaign.sessions.length === 0) {
			sessions.createDiv({ cls: 'loremonkey-sessions-note', text: 'No session recaps yet.' });
		}
		for (const group of campaign.groups) {
			const notes = this.renderSection(
				body, `${campaign.key}/${group.type}`, group.title, group.notes.length, false);
			for (const note of group.notes) this.renderNote(notes, note, null);
		}
	}

	/** One line that opens and closes, and the element that holds what is under it. */
	private renderSection(
		parent: HTMLElement, key: string, title: string, count: number | null, openAtFirst: boolean,
	): HTMLElement {
		const item = parent.createDiv({ cls: 'tree-item' });
		const self = item.createDiv({
			cls: 'tree-item-self is-clickable mod-collapsible',
			attr: { role: 'button', tabindex: '0', 'data-loremonkey-key': `section:${key}` },
		});
		const icon = self.createDiv({ cls: 'tree-item-icon collapse-icon' });
		setIcon(icon, 'right-triangle');
		self.createDiv({ cls: 'tree-item-inner', text: title });
		if (count !== null) {
			self.createDiv({ cls: 'tree-item-flair-outer' })
				.createSpan({ cls: 'tree-item-flair', text: String(count) });
		}
		const children = item.createDiv({ cls: 'tree-item-children' });

		const apply = (open: boolean) => {
			item.toggleClass('is-collapsed', !open);
			icon.toggleClass('is-collapsed', !open);
			self.setAttribute('aria-expanded', String(open));
			children.toggle(open);
		};
		apply(this.openSections.get(key) ?? openAtFirst);
		onActivate(self, () => {
			const open = !(this.openSections.get(key) ?? openAtFirst);
			this.openSections.set(key, open);
			apply(open);
			void this.app.workspace.requestSaveLayout();
		});
		return children;
	}

	private renderNote(parent: HTMLElement, note: LoreNote, detail: string | null): void {
		const self = parent.createDiv({ cls: 'tree-item' }).createDiv({
			cls: 'tree-item-self is-clickable',
			attr: { role: 'link', tabindex: '0', 'data-loremonkey-key': `note:${note.path}` },
		});
		const inner = self.createDiv({ cls: 'tree-item-inner' });
		inner.createDiv({ text: note.name });
		if (detail) inner.createDiv({ cls: 'loremonkey-sessions-detail', text: detail });
		this.rows.set(note.path, self);
		onActivate(self, (event) => {
			void openNote(this.app, note.path, event).then(() => this.closeOnPhone());
		});
	}

	private markActive(): void {
		const active = this.app.workspace.getActiveFile()?.path;
		for (const [path, row] of this.rows) {
			row.toggleClass('is-active', path === active);
			if (path === active) row.setAttribute('aria-current', 'page');
			else row.removeAttribute('aria-current');
		}
	}

	/** On a phone the panel covers the note that was just opened. */
	private closeOnPhone(): void {
		if (!Platform.isPhone) return;
		const { leftSplit, rightSplit } = this.app.workspace;
		const root = this.leaf.getRoot();
		if (root === rightSplit) rightSplit.collapse();
		else if (root === leftSplit) leftSplit.collapse();
	}
}
