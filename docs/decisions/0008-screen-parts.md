# 0008 Parts of the screens

Date: 2026-12-26. Asked by: Enos approved step A.4 of the Section A plan.

## Decision

- Styles use Tailwind CSS 4. The handover documents name it.
- The parts are in `packages/ui`. The browser's own `dialog` element gives the dialog, the side panel and the phone menu.
- We did not add shadcn/ui or Radix. No part of Release 1 so far needs them. Add one when a part needs it,
  such as a search list or a date range.
- Icons are copies of Material Symbols (Apache License 2.0), the icons of the design.
- Sora is served from our own server (27.6.2).
- The staff menu shows Release 1 functions only (34.3.3). The design shows more.
- A hotel sets one color and one font on its guest pages. The system chooses the text color so that it stays readable.
- The review page exists in development only.

## Cost

- The style file of the website is 19 KB, or 5 KB compressed. The font is 34 KB.
- Tailwind runs when we build. It adds no code to the browser.

## Later work

- The hotel settings give the color, font and logo (build file 03). The system must also load the font files then.
- A person who speaks Indonesian checks the Indonesian words.
