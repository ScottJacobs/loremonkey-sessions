/**
 * A small stand-in for Obsidian, enough to run the built `main.js` and look at
 * what it draws. It is not Obsidian: it proves the plugin's own behavior, and
 * nothing about how Obsidian or a theme displays it.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { asNote, readVault } from './vault-files.ts';

type Callback = (...args: any[]) => unknown;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function extendDom(window: any): void {
	const make = function (this: any, tag: string, options: any = {}) {
		const el = window.document.createElement(tag);
		const given = typeof options === 'string' ? { cls: options } : options;
		if (given.cls) el.className = given.cls;
		if (given.text !== undefined) el.textContent = given.text;
		if (given.href) el.setAttribute('href', given.href);
		for (const [name, value] of Object.entries(given.attr ?? {})) el.setAttribute(name, String(value));
		this.appendChild(el);
		return el;
	};
	Object.assign(window.HTMLElement.prototype, {
		createEl: make,
		createDiv(this: any, options: any) { return make.call(this, 'div', options); },
		createSpan(this: any, options: any) { return make.call(this, 'span', options); },
		empty(this: any) { this.replaceChildren(); },
		setText(this: any, text: string) { this.textContent = text; },
		addClass(this: any, ...names: string[]) { this.classList.add(...names); },
		toggleClass(this: any, name: string, on: boolean) { this.classList.toggle(name, on); },
		toggle(this: any, on: boolean) { this.style.display = on ? '' : 'none'; },
	});
	Object.defineProperty(window.Node.prototype, 'doc', { get() { return this.ownerDocument; } });
}

class Events {
	handlers: { name: string; run: Callback }[] = [];
	on(name: string, run: Callback) {
		const ref = { name, run, off: () => { this.handlers = this.handlers.filter((one) => one !== ref); } };
		this.handlers.push(ref);
		return ref;
	}
	trigger(name: string, ...args: unknown[]) {
		for (const one of [...this.handlers]) if (one.name === name) one.run(...args);
	}
}

class Component {
	children: Component[] = [];
	cleanups: (() => void)[] = [];
	loaded = false;
	load() { this.loaded = true; this.onload(); for (const child of this.children) if (!child.loaded) child.load(); }
	unload() {
		for (const child of this.children.splice(0)) child.unload();
		for (const clean of this.cleanups.splice(0)) clean();
		this.loaded = false;
		this.onunload();
	}
	onload(): void {}
	onunload(): void {}
	addChild<T extends Component>(child: T): T { this.children.push(child); if (this.loaded) child.load(); return child; }
	removeChild(child: Component) { this.children = this.children.filter((one) => one !== child); child.unload(); }
	register(clean: () => void) { this.cleanups.push(clean); }
	registerEvent(ref: { off: () => void }) { this.register(ref.off); }
}

export interface FakeOptions {
	fixture?: string;
	/** Start before Obsidian has read any note. */
	unread?: boolean;
}

export function startPlugin(options: FakeOptions = {}) {
	const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
	const window = dom.window as any;
	extendDom(window);

	const files = new Map<string, any>();
	const notices: string[] = [];
	const opened: { path: string; where: unknown }[] = [];
	const rendered: { markdown: string; source: string }[] = [];
	const pickers: any[] = [];
	const vault = new Events() as any;
	const metadataCache = new Events() as any;
	const workspace = new Events() as any;
	let clock = 1;
	let indexed = !options.unread;

	const put = (path: string, text: string) => {
		const note = asNote(path, text);
		const file = files.get(path) ?? { path };
		Object.assign(file, {
			basename: note.name, extension: 'md', parent: { name: note.folder }, text,
			stat: { size: text.length, mtime: clock += 1 }, cache: { frontmatter: note.properties },
		});
		files.set(path, file);
		return file;
	};
	if (options.fixture) for (const note of readVault(options.fixture)) put(note.path, note.text);

	const find = (link: string, source: string) => {
		const wanted = `${link}.md`;
		if (files.has(wanted)) return files.get(wanted);
		const near = (path: string) => {
			const a = path.split('/'), b = source.split('/');
			let same = 0;
			while (a[same] === b[same] && same < a.length) same += 1;
			return same;
		};
		return [...files.values()].filter((file) => file.path.endsWith(`/${wanted}`))
			.sort((a, b) => near(b.path) - near(a.path))[0] ?? null;
	};
	const linkText = (file: any) => [...files.values()].filter((one) => one.basename === file.basename).length > 1
		? file.path.replace(/\.md$/, '') : file.basename;

	Object.assign(vault, {
		getMarkdownFiles: () => [...files.values()],
		getFileByPath: (path: string) => files.get(path) ?? null,
		cachedRead: async (file: any) => file.text,
	});
	Object.assign(metadataCache, {
		getFileCache: (file: any) => indexed ? file.cache : null,
		getFirstLinkpathDest: find,
		fileToLinktext: linkText,
	});
	const split = () => ({ collapsed: false, collapse() { this.collapsed = true; } });
	const leaf = { getRoot: () => workspace.rightSplit };
	let active: any = null;
	Object.assign(workspace, {
		layoutReady: true,
		leftSplit: split(), rightSplit: split(),
		saves: 0,
		requestSaveLayout() { workspace.saves += 1; },
		onLayoutReady: (run: () => void) => run(),
		getActiveFile: () => active,
		getLeaf: (where: unknown) => ({
			openFile: async (file: any) => { opened.push({ path: file.path, where }); active = file; workspace.trigger('file-open', file); },
		}),
		ensureSideLeaf: async (type: string, side: string) => { workspace.ensured = { type, side }; },
	});
	const app = {
		vault, metadataCache, workspace,
		fileManager: {
			generateMarkdownLink: (file: any, _source: string, _place = '', alias = '') =>
				`[[${linkText(file)}${alias ? `|${alias}` : ''}]]`,
		},
	};

	class ItemView extends Component {
		app = app;
		leaf: unknown;
		contentEl: any;
		constructor(at: unknown) {
			super();
			this.leaf = at;
			this.contentEl = window.document.body.createDiv();
		}
		getState() { return {}; }
		async setState() {}
		/**
		 * Obsidian's own, undocumented methods. It calls `open` to put the panel on
		 * screen, so a plugin field with one of these names leaves the panel blank.
		 */
		open(_parent?: unknown) {}
		close() {}
	}
	class FuzzySuggestModal {
		app: unknown;
		emptyStateText = '';
		constructor(at: unknown) { this.app = at; }
		setPlaceholder() {}
		open() { pickers.push(this); }
	}
	class Plugin extends Component {
		app = app;
		views = new Map<string, (leaf: unknown) => any>();
		commands = new Map<string, any>();
		ribbon: any[] = [];
		blocks = new Map<string, Callback>();
		registerView(type: string, make: (leaf: unknown) => any) { this.views.set(type, make); }
		addCommand(command: any) { this.commands.set(command.id, command); }
		addRibbonIcon(icon: string, title: string, run: Callback) { this.ribbon.push({ icon, title, run }); }
		registerMarkdownCodeBlockProcessor(language: string, run: Callback) { this.blocks.set(language, run); }
	}
	const platform = { isPhone: false };
	const obsidian = {
		Component, Events, ItemView, FuzzySuggestModal, Plugin, Platform: platform,
		MarkdownRenderChild: class extends Component {
			containerEl: any;
			constructor(el: any) { super(); this.containerEl = el; }
		},
		MarkdownRenderer: {
			async render(_app: unknown, markdown: string, el: any, source: string) {
				rendered.push({ markdown, source });
				el.createDiv({ cls: 'rendered', text: markdown });
			},
		},
		Notice: class { constructor(text: string) { notices.push(text); } },
		Keymap: { isModEvent: (event: any) => event.ctrlKey || event.button === 1 ? 'tab' : false },
		setIcon: (el: any, icon: string) => el.setAttribute('data-icon', icon),
		getFrontMatterInfo: (text: string) => ({ contentStart: /^---\n[\s\S]*?\n---\n/.exec(text)?.[0].length ?? 0 }),
		debounce: (run: Callback) => {
			let timer: any;
			const later = () => { timer ??= setTimeout(() => { timer = undefined; run(); }, 0); };
			later.cancel = () => clearTimeout(timer);
			return later;
		},
	};

	const module = { exports: {} as any };
	const code = readFileSync(join(ROOT, 'main.js'), 'utf8');
	new Function('module', 'exports', 'require', 'window', 'document', code)(
		module, module.exports,
		(name: string) => {
			if (name !== 'obsidian') throw new Error(`main.js asked for ${name}`);
			return obsidian;
		},
		window, window.document);
	const plugin = new module.exports.default(app);
	plugin.load();

	return {
		app, plugin, window, notices, opened, rendered, pickers, platform, workspace,
		async openPanel(state?: unknown) {
			const view = plugin.views.get('loremonkey-sessions')!(leaf);
			view.load();
			view.open(window.document.body);
			await view.onOpen();
			if (state) await view.setState(state, {});
			return view;
		},
		/** `attachLater` puts the block in place only after the plugin was handed it. */
		async block(source: string, host: string, parent: any = window.document.body, attachLater?: (el: any) => void) {
			const el = parent ? parent.createDiv() : window.document.createElement('div');
			const children: Component[] = [];
			plugin.blocks.get('loremonkey-latest')!(source, el, {
				sourcePath: host, addChild: (child: Component) => { children.push(child); child.load(); },
			});
			attachLater?.(el);
			await settle();
			return { el, child: children[0]! };
		},
		async write(path: string, text: string) {
			metadataCache.trigger('changed', put(path, text));
			await settle();
		},
		async rename(from: string, to: string) {
			const file = files.get(from);
			files.delete(from);
			file.path = to;
			files.set(to, file);
			put(to, file.text);
			vault.trigger('rename', file, from);
			await settle();
		},
		async remove(path: string) {
			const file = files.get(path);
			files.delete(path);
			vault.trigger('delete', file);
			await settle();
		},
		async finishReading() {
			indexed = true;
			metadataCache.trigger('resolved');
			await settle();
		},
	};
}

export async function settle(): Promise<void> {
	for (let turn = 0; turn < 4; turn += 1) await new Promise((done) => { setTimeout(done, 1); });
}

/** An editor over plain text, with the few methods the command uses. */
export function fakeEditor(text: string, offset = text.length) {
	const state = { text, offset, focused: false };
	const toPos = (at: number) => {
		const lines = state.text.slice(0, at).split('\n');
		return { line: lines.length - 1, ch: lines[lines.length - 1]!.length };
	};
	const toOffset = (pos: { line: number; ch: number }) =>
		state.text.split('\n').slice(0, pos.line).reduce((sum, line) => sum + line.length + 1, 0) + pos.ch;
	return {
		state,
		getValue: () => state.text,
		getCursor: () => toPos(state.offset),
		getLine: (line: number) => state.text.split('\n')[line] ?? '',
		offsetToPos: toPos,
		posToOffset: toOffset,
		replaceRange(added: string, pos: { line: number; ch: number }) {
			const at = toOffset(pos);
			state.text = state.text.slice(0, at) + added + state.text.slice(at);
		},
		setCursor(pos: { line: number; ch: number }) { state.offset = toOffset(pos); },
		focus() { state.focused = true; },
	};
}
