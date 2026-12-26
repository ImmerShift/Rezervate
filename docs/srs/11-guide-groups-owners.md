# Guest guide, groups, offers, villa owners and tips

Release: stage 7. Screens: G11 to G13, G16, G17, S25 to S27.

## F-GDE-1 Guest guide on the phone

The guide opens from a private link or a QR code. No app install.

| Section | Before arrival | During stay | After stay |
| --- | --- | --- | --- |
| Directions and pickup | Yes | Yes | No |
| Online check-in | Main button | Done mark | No |
| Wi-Fi password and safe code | No | Yes | No |
| House rules and local notes | Yes | Yes | No |
| Orders | Order for stay dates | Order now | No |
| Bill | Deposit and balance | Live bill | Final receipt |
| Tip and review | No | Tip | Tip and review |

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| GDE-01 | Show each section only in the stage in the table above. | Before check-in the password is absent from the page data too. | G12 · reservations, units | Doc 05 FR-UX-21 |
| GDE-02 | Let the hotel write its own sections and local rules in each language. | A new hotel starts with an empty guide. | S27 · house_rules | FIX. No Inspirit text |
| GDE-03 | Let the hotel make a service list with price type, lead time, cut-off time, shared stock and options. | A new category needs no code change. | S27 · guest_service_catalog | FIX. The documents fix the categories |
| GDE-04 | Refuse an order after its cut-off or with too little notice, and show the next free time. | Breakfast after 18:00 shows the rule. | G12 · guest_service_catalog, guest_service_orders | Doc 05 FR-UX-22 |
| GDE-05 | Count shared stock, such as therapists or mats, across the same time. | The order above the stock is refused. | G12 · guest_service_orders | Doc 05 |
| GDE-06 | Price transport by vehicle size, zone and day or night. | A night pickup uses the night price. | G12 · guest_service_orders | Doc 05 |
| GDE-07 | Let the guest add the cost to the bill or pay now by QRIS or card. | Each order shows how it is paid. | G12 · guest_service_orders, folio_lines, payments | Doc 05 FR-UX-26 |
| GDE-08 | Make a task for the right department for each order. | The kitchen sees a breakfast order. | S11 · operational_tasks | Doc 05 |

## F-GRP-1 Offers and groups

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| GRP-01 | Let staff send an offer link with rooms, dates, a note, a discount and optional extras. | The link shows the total. | S25, G11 · proposals | Doc 03 FR-K1-06 |
| GRP-02 | Count views and hold the rooms for 24 hours when the guest accepts, then ask for the deposit. | Accept takes the rooms. | G11 · proposals, unit_nights | Doc 03 FR-K1-06 |
| GRP-03 | Refuse acceptance after the offer ends or when rooms are gone, and say why. | An old link shows the end date. | G11 · proposals | NEW |
| GRP-04 | Keep a group block with tentative, definite or canceled state, a cut-off date and a discount. | A passed cut-off shows as a risk. | S25 · group_blocks | Doc 03 FR-K1-07 |
| GRP-05 | Bill a group to one payer, to each guest or split. | Each choice gives correct bills. | S25 · group_blocks, folio_lines | Doc 02 |
| GRP-06 | Keep a name list and export it. | The CSV lists rooms and names. | S25 · reservations | Doc 03 |

## F-OWN-1 Villa owners

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| OWN-01 | Save each villa owner, their bank details (encrypted) and management fee percent. | Bank data shows only the last 4 digits to most roles. | S26 · villa_owners | Doc 02. FIX: encrypt |
| OWN-02 | Make a monthly statement: nights, room money, commission, fee, repairs and amount to pay. | The sum matches a hand check. | S26 · owner_statements, reservation_items, maintenance_orders | Doc 03 FR-K5-07 |
| OWN-03 | Split a stay that crosses two months by nights. | 2 nights in each month split evenly. | S26 · owner_statements | Doc 03 BR-40 |
| OWN-04 | Move from draft to approved to paid and lock an approved statement. | An approved one cannot change. | S26 · owner_statements | Doc 03 |
| OWN-05 | Show the owner a private link with PDF and CSV for their villas only. | Another owner's villa never shows. | G17 · owner_statements | Doc 03 FR-K5-07 |

## F-TIP-1 Tips

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| TIP-01 | Let a guest tip a team or a named person by QRIS or card, with a note. | The payment reaches the tip list. | G13 · tip_transactions | Doc 03 FR-K3-08 |
| TIP-02 | Keep tips out of room revenue, tax base and owner fees. | A tip changes no report revenue. | S24 · tip_transactions | Doc 03 BR-42 |
| TIP-03 | Show a list of tips to pay out and record each payout. | A paid tip leaves the list. | S24 · tip_transactions | NEW. Decision D-07 |
