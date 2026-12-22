import type { App, TFile } from 'obsidian';
import { relinked } from '../notes/recap-text.ts';

/**
 * Rewrites the links in a recap so they reach the same notes from `host`.
 *
 * Exported links are written as `Entities/Name`. Two campaigns in one vault
 * can both have that note, and Obsidian would choose by where the link is.
 */
export function pointAt(app: App, text: string, recap: TFile, host: string): string {
	return relinked(text, (target) => {
		const file = target ? app.metadataCache.getFirstLinkpathDest(target, recap.path) : recap;
		if (!file) return null;
		const link = app.metadataCache.fileToLinktext(file, host, true);
		// These characters end a link early, so such a link is left as it was.
		return /[[\]#^|]/.test(link) ? null : link;
	});
}
