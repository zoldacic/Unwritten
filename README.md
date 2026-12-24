# Unwritten

A solo gamebook in the spirit of Lone Wolf that writes itself while you play. The rules, the dice and
the table around the story are fixed in code. The story isn't written until you turn the page: Claude
writes each numbered section from what you just did.

## On your phone

Every push to `main` runs the tests, builds the game and publishes it with GitHub Actions to
**https://zoldacic.github.io/Unwritten/**. Open it on your phone and add it to your home screen
(Chrome: ⋮ → *Add to Home screen*; Safari: Share → *Add to Home Screen*). New pages need a connection.
Stories and the API key are stored per device; use **Save to file** to move a story.

## Run it on a computer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # rules, story and balance tests
npm run build      # static site in dist/, works from any folder on any web host
```

You need an Anthropic API key: create one at platform.claude.com and enter it under **Settings** in
the game. It stays in that browser, is sent only to Anthropic, and is never part of a save file.
Anyone who opens the site needs a key of their own. Never commit a key to this repository.

## What is fixed and what isn't

| Fixed (code) | Written as you play (Claude) |
| --- | --- |
| Dice, checks, saves, combat, death | Places, people, plot, prose |
| Hero, levels, spells, inventory, gold, XP amounts | Which choices you get, and which check each one needs |
| 240 monsters with their numbers | Which monsters turn up, and what they're called here |
| Map, journal, bookmarks, how a section is shaped | What goes on the map and in the journal |

Claude fills in one form per section (`src/story/schema.ts`). The game checks and limits every field
before using it, so the story can offer a fight but can't decide who wins, and fights are trimmed to
a budget the hero can survive.

## The table

The same in every game: **Story**, **Hero**, **Pack**, **Map** and **Journal**. Each story starts with a class,
species and background, then a premise (or a surprise), tone, length and language. You can always type
your own action instead of taking a listed choice. Bookmarks are made at every chapter and before every
fight. Stories are saved in the browser; **Save to file** makes a copy you can move to another device.

## Rules

Fifth edition as revised in 2024 (SRD 5.2.1): four classes to level 5 with the SRD subclasses, nine
species, four backgrounds, and weapon mastery. Differences:

- **Lone hero** (can be turned off when making a hero): 9 more Hit Points at level 1, 3 more per level
  and two Potions of Healing. The rules expect a party of four.
- **Distance** is in reach, a few steps away, or far off. There's no battle grid.
- Dropping to 0 Hit Points alone means death saves at once: survive them and the story goes on,
  at a cost.
- Some spells, features and monster abilities are simplified. The text in the game says what
  each one does here.

## Where things are

- `src/rules/`: dice, content, hero, combat. No story and no interface.
- `src/story/`: the form, the storyteller's instructions (`prompt.ts`), the game state, the API call.
- `src/ui/`: the table. `src/store.ts`: saves.
- `scripts/build-bestiary.py`: makes `src/rules/bestiary.json` from the npm package `@opencharacter/5e-srd-5.2`.

## Licence of the rules material

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the
Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative
Commons Attribution 4.0 International License, available at
https://creativecommons.org/licenses/by/4.0/legalcode. The material has been shortened and adapted.
Unofficial, and not endorsed by Wizards of the Coast.
