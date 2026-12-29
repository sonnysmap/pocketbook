# pocketbook

Pocket Book: a second brain and memory gym. Spaced-repetition review of your cards (ideas, quotes, your own life, songs), seven memory drills, links between ideas, and a daily journal.

- Three tabs, each with its own color from the Home picture: Home (today's new idea and today's few steps), Practice (reviews and drills) and Library (every collection, the Passport and the journal). Anything you start opens on top of the tab, and Back returns you to it.
- Today's page (`daily.js`): the flag of the day, one new idea to keep or let go, one card recalled from the book, and a dilemma with two sides, each argued by a real philosopher. Ideas and dilemmas are in `daily-data.js`, each with its source. Ideas already in the book are skipped, and a dilemma can come back after 28 days. Nothing resets or piles up on missed days.
- Dinner with a Thinker (`guests.js`): pick one of three thinkers, who stays for seven dinners with one idea a night in place of the day's new idea. Afterwards they drop by at wider gaps (3, 10, 30, 90, then 180 days) with two questions, in place of that day's recall. What was missed gets asked first. Missed nights wait. The nine thinkers and their ideas are in `guests-data.js`, each idea with its source.
- Rabbit Hole (`hole.js`): start at a card in the book and fall from idea to idea. It opens from the bottom of Home or from any card on the map, on top of whatever you were reading, and is never one of the day's steps. `hole-data.js` holds the new ideas, each with its source, and the links between them, the daily ideas and the cards the book came with. Every link has a sentence saying why. Keys are card ids. Keeping an idea makes a card and writes those links into `links` on both cards (`{id, note}`), the same place hand-made links go. Steps taken are saved in `pb_meta/hole-<id>` as `walked: [{from, to}]`.
- Flags: one new country flag a day, unlocked by naming yesterday's. Countries, order and memory hooks are in `flags-data.js`; the drawings are bundled in `flags.json` by `tools/build-flags.js` from [flag-icons](https://github.com/lipis/flag-icons) (MIT, see `tools/flag-icons-LICENSE`).
- Passport (`passport.js`), in the Library: a night map where each country fills in with its own flag once you've named it. Each lit country has a page with one fact, one local word (never quizzed) and one thinker, all with sources, in `passport-data.js`. It saves nothing new: what's lit comes from the flag progress. The map is `map.json`, built by `tools/build-map.js` from [Natural Earth](https://www.naturalearthdata.com/) (public domain) in the Equal Earth projection, so sizes are true. Twelve disputed places are cut out of every country and striped, and tapping one says who claims it.
- Headings use [Gloock](https://github.com/duartp/gloock) (SIL Open Font License, see `fonts/gloock-LICENSE`).
- Offline-capable web app (service worker), installable on phone and laptop.
- Syncs through the same Firebase project and login as MAP. Data lives in Firestore under `users/<uid>/pb_cards`, `pb_journal`, `pb_stats` and `pb_meta`.

Host with GitHub Pages from the `main` branch root.

After changing any file, run `sh tools/mksw.sh` so installed copies pick up the update.
