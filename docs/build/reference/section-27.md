# Section 27 Booking box, web address and brand: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

A hotel can sell rooms from its own website. This section covers links to the booking pages, the booking box, the web address of the hotel and measurement of booking steps. Logo, color and font are in 7.5. Email senders are in 23.3.

## 27.3 Own web address

Section 7.5 lets a business use its own address and refuses an address that is in use. This part gives the steps.

Screen or flow: Web address of the hotel

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Standard address | Works from the first day. | 27.1.1 |
| 2 | Own address | A name at the domain of the hotel. | 27.3.4 |
| 3 | DNS record | Type, name and value. | 27.3.1 |
| 4 | State | Waiting, active or failed. | 27.3.2 |
| 5 | Look now | Looks at once. | 27.3.2 |
| 6 | Note | Old private links keep working. | 27.3.6 |

## 27.5 Measurement of booking steps

The report of booking steps in 3.7 stays the main record. A business can also send the steps to its own measurement tools.

Screen or flow: Measurement IDs

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Google Analytics ID | Format G- and 8 to 12 characters. | 27.5.1 |
| 2 | Meta pixel ID | Digits. | 27.5.1 |
| 3 | Save | Owner only. | 27.5.1 |
| 4 | Note | Loads after permission only. | 27.5.2 |
| 5 | Note | No own script. | 27.5.6 |

Screen or flow: The guest chooses about measurement

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Message | Says what the choice is. | 27.5.2 |
| 2 | Permit | The tools load. | 27.5.3 |
| 3 | Refuse | The same size as Permit. | 27.5.7 |
| 4 | Data link | The privacy notice and the choice again. | 27.5.8 |

## 27.7 More languages

The guest pages start in English and Indonesian. A hotel can add more languages for its guests.

Screen or flow: Languages of one hotel

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Language list | Added languages and their state. | 27.7.1 |
| 2 | System texts | Shows to guests at 100 percent. | 27.7.2 |
| 3 | Hotel texts | Each room, rule and extra. | 27.7.4 |
| 4 | Draft button | Asks the AI service. | 27.7.4 |
| 5 | Approve button | Shows the text to guests. | 27.7.5 |
| 6 | Add language | From the list. | 27.7.1 |

## 27.8 Data

| Table | New column | Meaning |
|---|---|---|
| accounts | domain_state | State of the own address: waiting, active or failed |
| accounts | domain_checked_at | Last check of the record |
| accounts | meta_pixel_id | Measurement ID of the business |
| properties | extra_languages | Added guest languages |
| hotel_texts | all columns | Hotel texts in added languages, with approval |

The other data is already in accounts and reservations. The source values are in reservations.source_tags.

## 27.9 Interfaces

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Web address check | Each 10 minutes | Checks records and certificates of own addresses. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M38 Web address problem | An own address or its certificate fails | Each owner | The address, what failed, the record to add and the standard address. |

## 27.10 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| DNS_NOT_FOUND | The record is not there | We cannot find the record yet. A DNS change can take some hours. | State waiting. |
| CERTIFICATE_FAILED | No certificate for a correct record | The certificate failed. We try again. | State failed, owner alert. |
| PIXEL_ID_INVALID | A wrong measurement ID | This ID is not correct. | No change. |

## 27.11 Tests

The example business has the hotel website examplevillas.com.
