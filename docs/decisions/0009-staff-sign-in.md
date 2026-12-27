# 0009 Staff sign in

Date: 2026-12-27. Asked by: Enos, "continue build", for Section B.

## Decision

- The browser calls the server on the web address of the hotel. The website passes `/api/...` to the server.
  So the session cookie belongs to 1 hotel address. The build of the website reads `API_URL`.
- The server takes the typed web address only from a program on the same computer (`trustProxy: 'loopback'`).
  A live system with a different layout must change this value. The website replaces a typed
  `X-Forwarded-Host`, but it passes on a typed `X-Forwarded-For`. So the sender address in the records
  is not proof. The go live step (build file 24) sets the proxy that writes it.
- The session cookie is named `__Host-staff`. The database holds its SHA-256 value only.
- Passwords use Argon2id from Node.js. No library is necessary.
- The limit of 5 tries counts each email address of a hotel. Redis holds the count.
- A change from a different web address is refused.
- A link from an email holds its secret after `#`, so the secret does not reach a server log. The address
  of the link comes from the database, `BASE_DOMAIN` and `WEB_URL`. It never comes from the request.
- A person with no password yet gets no password email. The owner sends the invitation again.
- A new password removes the block of 5 wrong tries, so the person can sign in at once.
- The second code has 15 minutes after the password. The cookie changes when the code is right.
- A person with no second code sets 1 up after the password. So the password is the only protection
  until that moment. An invitation sets the password only.
- Requirement 26.3.9 is read per kind: 1 code email and 1 password email in 60 seconds. With 1 shared
  wait, a stranger could stop the code of a person. Not yet approved.
- An owner has no hotel limit (our reading of 26.1.4). Not yet approved.
- App codes follow RFC 6238 and are written in our own code. No library is necessary.
- On your own computer, emails go to a folder (`MAIL_OUTBOX`). Build file 10 adds the email provider.

## Assumptions, not yet approved

- "Alerts" is the first screen after sign in. Release 1 has no "Today" screen.
- The sign in page is in English. A person's language applies after sign in.
- The role value `developer` of the base schema is not used (26.1.1 names 6 roles).

## Added on 2026-12-27

Enos asked for these items. The SRS does not hold them yet.

- Staff photos. A person sets their own. The owner sets any. A manager sets those of staff that are not
  owners, managers or IT support, within the hotels of the manager. The website makes a 256 pixel JPEG,
  and the server examines it. It stays in the database until file storage exists.
- A job title that a person writes. It gives no rights.
- Sign in with an email address or a phone number. A number with no country code is read as Indonesian.
- A temporary password, shown 1 time. The person chooses an own one before any other request works.
  It works only for a person with no own password or no email.
- A role "IT support". It can send an owner a password link and remove the second code of an owner.
  It sees no guests or money. The link goes only to the email of the owner, and the owner gets an email.
  Risk: an IT person who also controls the mailbox of the owner can take over that account.
- `pnpm db:recover-owner` for the Rezervate team. It gives an owner a temporary password, removes the
  second code and records who did it and with which proof.

## Later work

- Build file 10: the email provider. Until then, a live system cannot send an email code.
- A picture of the key (QR) needs a library. The question is open.
- Build file 20: a limit for each sender, not only for each email. It needs the true sender address first.
- Build file 22: a timed job that removes ended sessions.
