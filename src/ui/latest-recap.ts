import { Component, MarkdownRenderChild, MarkdownRenderer } from 'obsidian';
import type { App, TFile } from 'obsidian';
import { chooseLatest } from '../notes/latest.ts';
import type { Latest } from '../notes/latest.ts';
import { campaignKey } from '../notes/model.ts';
import type { NoteIndex } from '../notes/note-index.ts';
import { withoutLatestBlocks, withoutProperties } from '../notes/recap-text.ts';
import { pointAt } from './links.ts';
import { onActivate, openNote } from './open-note.ts';

export const LATEST_BLOCK = 'loremonkey-latest';

/** One `loremonkey-latest` block. It lives as long as the block is on screen. */
export class LatestRecap extends MarkdownRenderChild {
	private readonly app: App;
	private readonly index: NoteIndex;
	private readonly wanted: string;
	private readonly host: string;
	private content: Component | null = null;
	private shown = '';
	private turn = 0;

	constructor(el: HTMLElement, app: App, index: NoteIndex, wanted: string, host: string) {
		super(el);
		this.app = app;
		this.index = index;
		this.wanted = wanted;
		this.host = host;
	}

	override onload(): void {
		this.containerEl.addClass(LATEST_BLOCK);
		this.registerEvent(this.index.onRefresh(() => void this.update()));
		void this.update();
	}

	override onunload(): void {
		this.turn += 1;
	}

	private async update(): Promise<void> {
		if (this.isNested()) return;

		const latest = chooseLatest(this.index.list(), this.wanted, this.host);
		if (latest.kind === 'message') {
			const text = this.index.isReading() ? 'Reading your notes…' : latest.text;
			if (!this.isNew(`message ${text}`)) return;
			this.start().setText(text);
			this.containerEl.firstElementChild?.addClass('loremonkey-latest-message');
			return;
		}

		const file = this.app.vault.getFileByPath(latest.note.path);
		if (!file) return;
		if (!this.isNew(`recap ${file.path} ${file.stat.mtime} ${latest.campaign.name}`)) return;
		const turn = this.turn;
		const text = await this.app.vault.cachedRead(file);
		// Asked again, because the block may have been put in place only now.
		if (turn !== this.turn || this.isNested()) return;
		await this.show(latest, file, text);
	}

	private async show(latest: Latest & { kind: 'recap' }, file: TFile, text: string): Promise<void> {
		const { note, campaign } = latest;
		const el = this.start();

		const title = el.createEl('a', {
			cls: 'loremonkey-latest-title', text: note.name, attr: { tabindex: '0', role: 'link' },
		});
		onActivate(title, (event) => {
			event.stopPropagation();
			void openNote(this.app, note.path, event);
		});
		const details = [
			campaignKey(note.name).includes(campaign.key) ? '' : campaign.name,
			note.date && !note.name.includes(note.date.day) ? note.date.day : '',
		].filter(Boolean);
		if (details.length > 0) {
			el.createDiv({ cls: 'loremonkey-latest-details', text: details.join(' · ') });
		}

		const recap = withoutLatestBlocks(withoutProperties(text)).trim();
		if (!recap) {
			el.createDiv({ cls: 'loremonkey-latest-message', text: 'This recap is empty.' });
			return;
		}
		const body = el.createDiv({ cls: 'loremonkey-latest-recap' });
		const owner = this.addChild(new Component());
		this.content = owner;
		await MarkdownRenderer.render(this.app, pointAt(this.app, recap, file, this.host), body, file.path, owner);
	}

	/** A recap can show another note that holds this block, which would then repeat without end. */
	private isNested(): boolean {
		return !!this.containerEl.parentElement?.closest(`.${LATEST_BLOCK}`);
	}

	private isNew(next: string): boolean {
		if (next === this.shown) return false;
		this.shown = next;
		this.turn += 1;
		return true;
	}

	/** Clears what was shown and returns an empty element to fill. */
	private start(): HTMLElement {
		if (this.content) this.removeChild(this.content);
		this.content = null;
		this.containerEl.empty();
		return this.containerEl.createDiv();
	}
}
