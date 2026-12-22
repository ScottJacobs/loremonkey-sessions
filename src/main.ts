import { Plugin } from 'obsidian';
import { NoteIndex } from './notes/note-index.ts';
import { insertLatestRecap } from './ui/insert-latest.ts';
import { LATEST_BLOCK, LatestRecap } from './ui/latest-recap.ts';
import { SESSIONS_ICON, SESSIONS_VIEW, SessionsView } from './ui/sessions-view.ts';

export default class LoreMonkeySessionsPlugin extends Plugin {
	override onload(): void {
		const index = this.addChild(new NoteIndex(this.app));

		this.registerView(SESSIONS_VIEW, (leaf) => new SessionsView(leaf, index));
		this.addRibbonIcon(SESSIONS_ICON, 'Open sessions', () => void this.openSessions());
		this.addCommand({
			id: 'open-sessions',
			name: 'Open sessions',
			callback: () => void this.openSessions(),
		});
		this.addCommand({
			id: 'insert-latest-recap',
			name: 'Insert latest recap',
			editorCallback: (editor, context) =>
				void insertLatestRecap(this.app, index, editor, context.file?.path ?? ''),
		});
		this.registerMarkdownCodeBlockProcessor(LATEST_BLOCK, (source, el, context) => {
			context.addChild(new LatestRecap(el, this.app, index, source, context.sourcePath));
		});
	}

	private async openSessions(): Promise<void> {
		await this.app.workspace.ensureSideLeaf(SESSIONS_VIEW, 'right', { active: true, reveal: true });
	}
}
