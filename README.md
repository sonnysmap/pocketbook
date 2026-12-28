# pocketbook

Pocket Book: a second brain and memory gym. Spaced-repetition review of your cards (ideas, quotes, your own life, songs), seven memory drills, links between ideas, and a daily journal.

- Flags: one new country flag a day, unlocked by naming yesterday's. Countries, order and memory hooks are in `flags-data.js`; the drawings are bundled in `flags.json` by `tools/build-flags.js` from [flag-icons](https://github.com/lipis/flag-icons) (MIT, see `tools/flag-icons-LICENSE`).
- Offline-capable web app (service worker), installable on phone and laptop.
- Syncs through the same Firebase project and login as MAP. Data lives in Firestore under `users/<uid>/pb_cards`, `pb_journal`, `pb_stats` and `pb_meta`.

Host with GitHub Pages from the `main` branch root.

After changing any file, run `sh tools/mksw.sh` so installed copies pick up the update.
