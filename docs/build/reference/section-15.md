# Section 15 Guest records and customer data: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the record that the system keeps for each person who books or stays. The record belongs to the business of the hotel. A different business cannot see it.

## 15.3 Find and view a guest

Screen or flow: Find a guest

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Search box | Name, email, phone or booking number. | 15.3.1 |
| 2 | Results | Name, last stay, stays and mark. | 15.3.1 |
| 3 | Page note | 50 guests on each page. | 15.3.2 |
| 4 | No guest found | Shows when nothing matches. | 15.3.3 |
| 5 | New booking | Starts a booking. | 15.3.3 |

Screen or flow: Guest page on a computer

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Name and mark | VIP or do not book shows beside the name. | 15.3.4 |
| 2 | Contact | Email, phone, country and language. | 15.3.8 |
| 3 | Totals | Stays, nights, money paid and last stay. | 15.3.5 |
| 4 | Bookings | Each booking of the guest at all hotels. | 15.1.1 |
| 5 | Remarks | Category, text, writer and date. | 15.4.1 |
| 6 | Consent | What the guest agreed to and when. | 15.3.4 |
| 7 | Join with another guest | Shows to the owner and manager. | 15.6.10 |

## 15.5 VIP and do not book

Section 8.3 gives the screen where staff set a mark. Section 3.4 stops an online booking of a "do not book" guest.

## 15.6 Possible same person and joining records

Each night the system also looks for persons that have 2 records. It uses the ID number and the birth date from check-in.

| Record A | Record B | Result of the nightly search |
|---|---|---|
| Ana Example, ID X123 | Ana Maria Example, ID X123 | Joined by the system |
| Ana Example, ID X123 | Budi Santoso, ID X123 | Listed: same ID number |
| Ana Example, born 3 May 1990 | Anna Example, born 3 May 1990 | Listed: same birth date and close name |
| Ana Example, born 3 May 1990 | Ana Example, born 7 June 1985 | Not listed |

Screen or flow: List of possible same persons

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Open pairs | The 2 records and the reason. | 15.6.17 |
| 2 | Compare button | Opens the compare screen. | 15.6.2 |
| 3 | Joined by the system | Joins of the last 30 days. | 15.6.21 |
| 4 | Undo button | Returns both records. | 15.6.21 |

Screen or flow: Select the other guest

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Search box | Name, email, phone or booking number. | 15.6.11 |
| 2 | Results | Other records of the business. | 15.6.12 |
| 3 | Select button | Opens the compare screen. | 15.6.13 |
| 4 | Note | Nothing joins before the comparison. | 15.6.13 |

Screen or flow: Screen that joins 2 records

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Two records | Same fields side by side. | 15.6.2 |
| 2 | Choice | The value that stays, for each field that differs. | 15.6.2 |
| 3 | What moves | Counts of bookings, remarks and chats. | 15.6.3 |
| 4 | Join button | Joins the records. | 15.6.3 |
| 5 | Different persons button | Removes the pair from the list. | 15.6.7 |
| 6 | Undo note | Says how long the join can be undone. | 15.6.6 |

## 15.7 Guest lists

Screen or flow: Guest list with filters

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Filters | Stay dates, stays, country, source, consent and contact. | 15.7.1 |
| 2 | Counts | Guests in the list and guests who agreed. | 15.7.2 |
| 3 | Rows | Name, stays, last stay, country and consent. | 15.7.1 |
| 4 | Save as CSV button | Shows for owner and manager only. | 15.7.3 |
| 5 | Database health | Opens the view of 15.10. | 15.10.1 |
| 6 | Groups | Opens the saved groups. | 15.11.1 |
| 7 | Sentence filter | Type a sentence in place of filters. | 15.12.1 |

## 15.9 Contact details and consent for offers

A hotel can send offers only to a guest who agreed. Guests who walk in or book on a booking site do not see the box on the booking page (3.3). The system also asks them at check-in, at the front desk and in the guest guide.

## 15.10 Guest database health

The hotel can sell again only to guests that it can reach. This panel shows how good the guest records are.

Screen or flow: Guest database health

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Records | Guest records of the business. | 15.10.2 |
| 2 | Real email | Number and share. A press opens the list. | 15.10.10 |
| 3 | Phone | Number and share. | 15.10.2 |
| 4 | Agreed to offers | Number and share. | 15.10.2 |
| 5 | Possible same persons | Opens the list of 15.6. | 15.10.5 |
| 6 | Share for each source | Shows where contacts are lost. | 15.10.7 |
| 7 | New records | Last 30 days. | 15.10.6 |
| 8 | Consent places | Last 30 days. | 15.10.8 |
| 9 | Time of the count | When the screen opened. | 15.10.9 |

## 15.11 Saved groups of guests

A hotel sends offers to groups such as guests from Australia or guests with 2 stays. A saved group keeps the filters of such a group under a name.

Screen or flow: Saved groups of guests

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Save current filters | Opens a name field. | 15.11.1 |
| 2 | Group name | Different for each group. | 15.11.2 |
| 3 | Guests now | Counted when the screen opens. | 15.11.4 |
| 4 | Agreed to offers | Part of the group. | 15.11.4 |
| 5 | Open button | Shows the guest list with the filters. | 15.11.3 |
| 6 | Delete button | Refused while an offer uses the group. | 15.11.6 |

## 15.12 Filters from a sentence

A user can type a sentence such as "guests from Australia with 2 stays in 2026". The AI service of section 14 changes the sentence into filters, and the user examines them before the list changes.

Screen or flow: A sentence on the guest list

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Sentence field | At most 300 characters. | 15.12.1 |
| 2 | Make filters button | Asks the AI service. | 15.12.2 |
| 3 | Filters from the sentence | The user can change each one. | 15.12.4 |
| 4 | Words with no filter | Names them. | 15.12.5 |
| 5 | Apply button | Changes the list. | 15.12.4 |

## 15.13 Loyalty levels

A level rewards a guest who comes back. Each hotel business sets its own levels.

Screen or flow: Loyalty levels

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Level name | 1 to 40 characters. | 15.13.1 |
| 2 | Rule | Stays or nights in 24 months. | 15.13.2 |
| 3 | Percent | 0 to 30. | 15.13.4 |
| 4 | Benefit text | Shown to staff and guest. | 15.13.8 |
| 5 | Guests in each level | From the last daily run. | 15.13.3 |
| 6 | Save button | Used in the next daily run. | 15.13.11 |

## 15.14 Data

The tables guests and guest_remarks are in the base schema. The tables guest_matches, guest_merges and data_requests are new. The columns guests.merged_into_id, guests.birth_date, guests.id_number_code and guests.email_bad_at are new. So are consents.source, consents.property_id, consents.recorded_by and reservations.contact_asked_at. The tables guest_groups and loyalty_levels are new, and so are guests.loyalty_level_id and promo_codes.guest_id.

## 15.15 Interfaces

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Loyalty levels | Each day at 04:00 hotel time | Sets the level of each guest, and makes and stops personal vouchers. |
| Duplicate search | Each day at 03:45 hotel time | Lists pairs, and joins the records with the same ID number and names that agree. |
| Data request alert | Each hour | Alerts the manager 24 hours before the due time of an open request. |
| Old guest records | Each day at 03:30 hotel time | Removes personal data after the number of months that the hotel set. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M48 Offers consent confirmation | Staff record a consent for a guest with a real email | Guest | Hotel name, the words of the consent, the date and a link that stops offers. |
| M49 Level reward | A guest who agreed to offers reaches a level | Guest | Hotel name, level name, benefit, voucher code, end date and a link that stops offers. |

## 15.16 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| GUEST_HAS_BOOKING | Deletion while a booking or a balance exists | This guest has an active booking or a balance. | Nothing deleted. |
| IDENTITY_NOT_RECORDED | Copy or deletion without a check note | Record how you checked the person. | Nothing done. |
| ALREADY_JOINED | The pair was joined before | These records are already joined. | No change. |
| UNDO_TOO_LATE | Undo after 30 days | This join is older than 30 days. | No change. |
| GROUP_IN_USE | Delete of a group that an offer uses | An automatic offer uses this group. Turn off the offer first. | No change. |
| AI_NO_ANSWER | The AI service does not answer a sentence | The sentence service did not answer. Use the filters. | Filters stay. |
| CONSENT_STOPPED | Staff try to agree for a guest who stopped | This guest stopped offers. Only the guest can agree again. | No change. |
| VERSION_CONFLICT | A record changed after the screen opened | One record changed. Examine the new values. | No join. |

## 15.17 Tests

The example business has 2 hotels. Ana Example has 2 completed stays and ana@example.com.
