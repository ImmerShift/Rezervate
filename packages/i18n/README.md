# packages/i18n

Translations, date format and currency format.

- `src/en.ts` holds the English words. `src/id.ts` holds the Indonesian words.
- A word with no translation shows in English. A test fails when Indonesian misses a word.
- To add a language, add a file and one line in `src/messages.ts`.
- `formatRupiah` writes money. It takes whole Rupiah only.
