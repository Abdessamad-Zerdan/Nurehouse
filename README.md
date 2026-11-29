# Nurehouse

Evdeki kedilerin, masaüstünde. Your house cats, on your desktop.

Design each cat, write its story, and let it live on your screen while you work: hanging from
strings, walking along the taskbar, jumping onto your windows, napping on your browser tabs,
dancing, meowing and teasing you by name. The app is in Turkish by default, with English in Settings.

## Run
Double-click **Start Nurehouse.bat** (the first run installs Electron), or `npm install` then `npm start`.

Closing the window keeps Nurehouse in the tray (bottom right).
- **Ctrl + Alt + P**: show or hide the cats
- **Ctrl + Alt + D**: dance party (with music)

## On screen
- Cats hang on strings, climb down, walk, sit, nap, and climb back up. Personality decides how
  much: lazy cats sleep, chaotic cats run and dance, shy cats avoid the mouse, clingy cats follow it.
- Ropes are real physics (a bendy yarn in the cat's collar color): they swing, go slack, and
  wiggle when the mouse brushes them. Ropes can hang from the top of the screen, from a window's
  top edge or from a browser's tab strip.
- They jump onto the top edge of the window you are using and sit, walk, nap and dance on a
  maximized browser's tab strip. When you switch windows they follow you or hop down; if the
  window closes they fall.
- Pick a cat up and throw it; it falls onto the taskbar line or a window. Drop it near the top
  of the screen, or just under a window edge or the tabs, and it grabs a rope there.
- Right-click a cat for its menu: feed, treat, yarn ball, laser pointer, dance, joke, groom,
  sleep, climb a rope, profile.
- Feeding: a bowl appears, the cat walks over and eats (crunch sounds, crumbs), licks its lips
  and purrs. Fullness drops over about 10 hours; hungry cats ask for food. Treats are caught and
  eaten with heart eyes. Cats chase and bat the yarn ball and pounce on the laser dot.
- Small things: grooming, yawning, stretching after a nap, ear twitches, slow blinks, hearts when
  petted, friends nuzzling or sleeping next to each other, rivals hissing.
- Pet (hover) to make it purr, click for a meow, poke a grumpy cat twice to get hissed at,
  double-click to open its profile.
- Signs: feeding times, care reminders, birthdays, stretch breaks.
- Jokes: now and then a cat says something to you by name (set owner names in Settings).

## Sound and voice
All sounds (meows, purrs, hisses, dance music) are synthesized. No audio files.
Talking uses the Windows voice engine. For real Turkish speech, install the free Turkish voice
(Windows Settings › Time & language › Speech › Add voices › Türkçe) and restart Nurehouse;
without it the cats talk in cat language (babble) and show the text in a bubble.

## Files
- `main.js` windows, tray, storage, voice helper · `preload.js` safe bridge (sandboxed renderers) · `winwatch.js` window positions (koffi)
- `src/model.js` data defaults, validation and repair (shared by every part of the app)
- `src/rope.js` rope physics (pure, unit-tested) · `src/catart.js` cat drawings (hang, sit, loaf)
- `src/stories.js` stories, quips, jokes · `src/i18n.js` Turkish/English · `src/sound.js` synthesized sounds and music
- `src/overlay.*` cats on screen · `src/manager.*` main window · `tools/voice.ps1` Windows text-to-speech

## Data and safety
Data: `%APPDATA%\Nurehouse\nurehouse.json`. Every load, save and imported backup goes through
`Model.normalizeData`, which repairs missing or invalid fields instead of crashing. A file that
cannot be read at all is kept as `nurehouse.json.broken-<time>`, and before an upgrade the old file
is kept as `nurehouse.json.v<N>-backup`. Problems on screen are written to `nurehouse-debug.log`.

## Tests
```
npm test           # unit tests: data repair, Turkish suffixes, stories, every cat drawing, rope physics
npm run test:app   # the real app end to end: offscreen and muted, nothing appears on screen
```
`test:app` runs three scenarios (fresh start, a corrupt data file, odd old data): feeding through the
menu, treats, the yarn ball, dancing, picking up and throwing, every manager page in both
languages, a 45 s stress run with random input, and a CPU check. Screenshots and reports go to
`tests/out/`.
