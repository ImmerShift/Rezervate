# packages/ui

Shared design values and accessible parts. The values come from the Stitch design.

| File | Content |
|---|---|
| `src/theme.css` | Colors, type, corners and the Sora font |
| `src/theme.ts`, `src/contrast.ts` | The color and font of a hotel on guest pages, with readable text |
| `src/menu.ts` | The one staff menu. It holds the functions of Release 1 only |
| `src/staff-frame.tsx`, `src/guest-frame.tsx` | The frame of each staff screen and each guest page |
| `src/states.tsx` | Loading, empty, failed and "Try again" |

- Words do not go into these parts. A screen gives them from `packages/i18n`.
- A new icon goes into `src/icons/paths.ts`, from Material Symbols (outlined).
