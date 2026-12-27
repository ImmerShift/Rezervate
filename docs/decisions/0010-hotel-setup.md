# 0010 Hotel setup

Date: 2026-12-27. Asked by: Enos, "continue building section C".

## Decision

- Market exchange rates are in 1 table for all businesses (`exchange_rates`). The SRS has a table for each
  business. The rates are public data, so 1 copy is enough. A rate that an owner fixes stays in the
  settings of the business.
- The rates come from fawazahmed0/exchange-api. It is free and needs no key. The worker reads them at
  05:00 in Bali and 1 time at its start.
- The website scan reads pages that strangers control. It opens public addresses only. It passes over each
  page 1 time and it has size limits, because it runs on the thread that serves every business.
- A business can use its own web address after a CNAME record points to `<short name>.<BASE_DOMAIN>`.
  A full domain such as `yourhotel.com` cannot hold a CNAME record, so use a name such as
  `book.yourhotel.com`. A server must get a certificate for the address before guests use it.
- Password and invitation links use the service address only. A domain that ends can get a new holder,
  who would then read the link. Use the own address again when a job checks the record each day.
- A domain that a business saved stays taken until that business removes it.
- The privacy notice is saved with the 2 other guest texts (request B136). Request B35 has no
  `privacy_notice` field.
- Each save of a guest text is a new row. A booking (build file 07) must keep the version that the guest
  saw. The standard texts change with the program, so the booking must keep the standard text too.
- The standard texts and the data processing terms are drafts in `packages/i18n/src/legal.ts`. A change
  needs a new version there.
- The list of companies that get data is part of the data terms. Each company is in version `draft-1`.
  The change that adds a company must make a new version and must stop data to that company until the
  owner accepts it (24.1.4). No code does this yet.
- Opening online booking needs the current data terms. An open hotel stays open when a new version comes.
  Version 2 must add the list of changes to the screen.

## Assumptions, not yet approved

- A free child is at most 4 years old, an adult is 12 or older, an infant is below 2.
- A hotel keeps its colors and fonts on guest pages only. Staff screens keep the Rezervate look.
- The 5 fonts are Inter, Lora, Poppins, Source Sans 3 and Playfair Display. Their files are in
  `packages/ui/src/fonts` with their licenses.
- The website scan is not in the SRS. Enos asked for it on 2026-12-26.
