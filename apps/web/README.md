# apps/web

Next.js website: booking site, guest pages and staff dashboard. One app with separate route groups.

`pnpm dev` starts it on port 3000. `http://localhost:3000/review` shows each part of the screens with made-up data.
A live system answers "not found" on that address.

Features are in `src/features/`. Routes in `src/app/` call them.
