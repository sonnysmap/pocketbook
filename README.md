# pocketbook

Pocket Book: a second brain and memory gym. Spaced-repetition review of your cards (ideas, quotes, your own life, songs), seven memory drills, links between ideas, and a daily journal.

- Offline-capable web app (service worker), installable on phone and laptop.
- Syncs through the same Firebase project and login as MAP. Data lives in Firestore under `users/<uid>/pb_cards`, `pb_journal`, `pb_stats` and `pb_meta`.
- The logo is the POCKET / BOOK wordmark in Ocean Red Blues, black on white. `pb-mask.png` tints it in the header and on the sign-in screen.

Host with GitHub Pages from the `main` branch root.
