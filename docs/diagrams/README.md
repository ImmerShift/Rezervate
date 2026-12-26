# Diagrams

These drawings follow Release 1 of the SRS. If a drawing and the SRS differ, the SRS wins.

| Diagram | Question it answers |
|---|---|
| [System](system.svg) | Which parts run, and which outside services they use |
| [Book and pay](book-and-pay.svg) | What happens from "press Pay" to the confirmation email |
| [Booking states](booking-states.svg) | How a booking moves from hold to the end |
| [Cancel and refund](cancel-and-refund.svg) | Who does each step of a cancellation |
| [Data and money](data-and-money.svg) | Where guest data goes, and who receives the money |
| [Core tables](database.svg) | How the main tables of a booking connect |

## Change a drawing

1. Edit its file in `docs/diagrams/src/`.
2. Run `pnpm diagrams`.
3. Look at the new image and at the page in `out/`.
4. Commit the file in `src/` and the image.

The pages in `out/` work without a network. In them you can follow a path, search and move boxes.
An AI tool that must draw a new diagram reads `.tools/archify/archify/SKILL.md`. The first `pnpm diagrams` downloads it.
