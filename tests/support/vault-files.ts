import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import type { NoteSource } from '../../src/notes/model.ts';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

export interface VaultNote extends NoteSource {
	text: string;
}

/** Notes written by LoreMonkey 1.3.7's own export, from a made-up campaign. */
export function readVault(name: string): VaultNote[] {
	const root = join(FIXTURES, name);
	return readdirSync(root, { recursive: true, encoding: 'utf8' })
		.filter((path) => path.endsWith('.md'))
		.map((path) => path.replaceAll('\\', '/'))
		.sort()
		.map((path) => asNote(path, readFileSync(join(root, path), 'utf8')));
}

export function asNote(path: string, text: string): VaultNote {
	const front = /^---\n([\s\S]*?)\n---/.exec(text);
	let properties: Record<string, unknown> | undefined;
	try {
		properties = front ? parse(front[1] ?? '') as Record<string, unknown> : undefined;
	} catch {
		// Obsidian shows no properties for a note whose YAML cannot be read.
	}
	const folder = dirname(path);
	return { path, name: basename(path, '.md'), folder: folder === '.' ? '' : basename(folder), properties, text };
}
