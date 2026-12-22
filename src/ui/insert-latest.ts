import { FuzzySuggestModal, getFrontMatterInfo, Notice } from 'obsidian';
import type { App, Editor } from 'obsidian';
import { UNNAMED } from '../notes/latest.ts';
import type { Campaign } from '../notes/model.ts';
import type { NoteIndex } from '../notes/note-index.ts';
import { firstParagraph, insertion } from '../notes/recap-text.ts';
import { pointAt } from './links.ts';

/** Inserts the newest recap at the cursor, asking which campaign when there is a choice. */
export async function insertLatestRecap(
	app: App, index: NoteIndex, editor: Editor, host: string,
): Promise<void> {
	index.refresh();
	const campaigns = index.list().filter((campaign) => campaign.sessions.length > 0);
	const [only, ...others] = campaigns;
	if (!only) {
		new Notice(index.isReading()
			? 'Obsidian is still reading your notes. Try again in a moment.'
			: 'There are no session recaps from LoreMonkey in this vault yet.');
		return;
	}
	if (others.length === 0) {
		await insert(app, editor, host, only);
		return;
	}
	new CampaignPicker(app, campaigns, (campaign) => void insert(app, editor, host, campaign)).open();
}

async function insert(app: App, editor: Editor, host: string, campaign: Campaign): Promise<void> {
	const note = campaign.sessions[0];
	const file = note && app.vault.getFileByPath(note.path);
	if (!file) {
		new Notice('That recap is no longer in this vault.');
		return;
	}
	if (file.path === host) {
		new Notice('This note is the latest recap.');
		return;
	}

	const text = await app.vault.cachedRead(file);
	const plain = app.metadataCache.fileToLinktext(file, host, true) === file.basename;
	const link = app.fileManager.generateMarkdownLink(file, host, '', plain ? '' : file.basename);

	// Text typed among the properties at the top of a note would break them.
	const start = editor.offsetToPos(getFrontMatterInfo(editor.getValue()).contentStart);
	const cursor = editor.getCursor('to');
	const isAbove = cursor.line < start.line || (cursor.line === start.line && cursor.ch < start.ch);
	const at = isAbove ? start : cursor;

	const line = editor.getLine(at.line);
	const added = insertion(
		link, pointAt(app, firstParagraph(text), file, host), line.slice(0, at.ch), line.slice(at.ch));
	editor.replaceRange(added, at);
	editor.setCursor(editor.offsetToPos(editor.posToOffset(at) + added.length));
	editor.focus();
}

class CampaignPicker extends FuzzySuggestModal<Campaign> {
	private readonly campaigns: Campaign[];
	private readonly choose: (campaign: Campaign) => void;

	constructor(app: App, campaigns: Campaign[], choose: (campaign: Campaign) => void) {
		super(app);
		this.campaigns = campaigns;
		this.choose = choose;
		this.setPlaceholder('Choose a campaign');
		this.emptyStateText = 'No campaign matches that.';
	}

	getItems(): Campaign[] {
		return this.campaigns;
	}

	getItemText(campaign: Campaign): string {
		return campaign.name || UNNAMED;
	}

	onChooseItem(campaign: Campaign): void {
		this.choose(campaign);
	}
}
