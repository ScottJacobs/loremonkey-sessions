# LoreMonkey Sessions

Browse your tabletop RPG sessions inside Obsidian. This plugin finds the notes that the LoreMonkey app writes into your vault and gives you:

- A **Sessions** panel that lists every session recap by campaign, newest first, along with your people, places, and other entries.
- An **Insert latest recap** command that adds a link to your newest recap, and its first paragraph, to the note you're writing.
- A `loremonkey-latest` block that always shows your newest recap, ready for your prep notes.

It works with any game system.

## What you need

The notes come from [LoreMonkey](https://loremonkey.com), a Windows app for tabletop RPG groups. It records your session from Discord or a microphone at the table, transcribes it on your own PC, and writes the recap and campaign notes. The recaps are written by AI in the LoreMonkey app.

**Without notes from LoreMonkey, this plugin has nothing to show.**

- The plugin is free, and it needs no account.
- The LoreMonkey app needs a LoreMonkey account. Recording, transcription, and the Obsidian export are free. The AI features, which include recaps, come with a free trial, and then need a paid plan.

## Get your notes into Obsidian

1. In LoreMonkey, open **Settings** → **Campaigns** and find **Export to Obsidian**.
2. Select **Choose folder** and choose your vault.
3. Select **Export**.

The notes appear in the panel as soon as Obsidian has read them. Export again after a session to add its recap. For more, see [Export, import, and sync with Obsidian](https://loremonkey.com/help/obsidian).

## Browse your sessions

Select the scroll icon in the ribbon, or run **LoreMonkey Sessions: Open sessions** from the command palette. The panel opens in the right sidebar.

Each campaign has a list of its sessions, followed by its party, NPCs, factions, places, and any other kind of entry LoreMonkey exported. Select a name to open its note. Obsidian's usual keys for opening a note in a new tab work too.

Sessions are sorted by their `loremonkey-date` property. If that is missing or isn't a real date, a date at the start of the note name is used instead. A session with neither is listed last, with **No date** beside it.

## Insert the latest recap

Put the cursor where you want the recap, and run **LoreMonkey Sessions: Insert latest recap** from the command palette. If your vault has more than one campaign, choose one from the list.

## Show the latest recap in a note

Add a code block like this one to any note, with your campaign's name inside:

````markdown
```loremonkey-latest
The Lantern Coast
```
````

The block shows the whole of that campaign's newest recap, and changes when you export a newer one. If your vault has only one campaign, you can leave the block empty.

## Privacy

- The plugin makes no network connections, and collects nothing.
- It reads only notes in the open vault. It never reads files outside the vault.
- The only thing it writes to your notes is the text you add with **Insert latest recap**. Obsidian remembers which sections of the panel you left open, along with the rest of your layout.

## Mentions of LoreMonkey

When a vault has no notes from LoreMonkey, the panel says that they come from the LoreMonkey app for Windows, and shows one link to a help page on LoreMonkey.com. The page opens in your browser, and only when you select the link. The plugin has no other links and no ads.

## Build from source

You need Node.js 22.18 or later.

```sh
npm ci
npm run build
npm test
npm run lint
```

`npm test` builds the plugin first, and then tests it with notes exported by LoreMonkey from a made-up campaign.

## Who makes this

Scott makes LoreMonkey and this plugin. LoreMonkey is a separate product, and is not affiliated with Obsidian.

Released under the [MIT license](LICENSE).
