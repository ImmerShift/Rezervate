# Section 13 Booking sites: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the connection to booking sites such as Booking.com, Agoda and Airbnb. A hotel can use 2 ways. The first way is a direct connection through a channel service. The second way is a calendar link in the iCal format.

A channel service is a company that connects one system to many booking sites. The proposed service is Channex (A-25). Rezervate does not have its own channel manager in this release.

## 13.2 Direct connection setup

Screen or flow: Add a connection

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Property number | From the channel service. | 13.2.2 |
| 2 | Access key | Hidden. | 13.2.1 |
| 3 | Test the key | Result next to the button. | 13.2.2 |
| 4 | Save | Keeps the key encrypted. | 13.2.1 |
| 5 | Note | No screen shows the key again. | 13.2.1 |
| 6 | Note | Test installations use the test server. | 13.2.10 |

Screen or flow: Links of room types and rate plans

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Connection state | Connected or stopped, with the time of the last send. | 13.1.3 |
| 2 | Room type of the hotel | One row for each room type and rate plan. | 13.2.3 |
| 3 | Room type on the service | Chosen from the list of the channel service. | 13.2.3 |
| 4 | Rate plan on the service | Chosen from the list of the channel service. | 13.2.4 |
| 5 | Price added | Percent added to the price of this link. | 13.2.7 |
| 6 | Not linked row | No data is sent for it. | 13.2.6 |
| 7 | Save button | Saves the links and sends a full set. | 13.2.8 |

## 13.5 Staff work on bookings from booking sites

Screen or flow: A booking that came from a booking site

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Site and number | Name of the site and its number. | 13.4.8 |
| 2 | Stay and price | The price of the site. | 13.4.15 |
| 3 | Money | Who collects it. | 13.4.17 |
| 4 | Card of the site | Virtual card and start date. | 13.4.20 |
| 5 | Move room | Allowed. | 13.5.1 |
| 6 | Change dates and Cancel | Not available here. | 13.5.2 |
| 7 | Note | No email, unless turned on. | 13.4.21 |

## 13.8 Google hotel search

Google can show a free link with the room price when a person searches for a hotel ([Google help](https://support.google.com/hotelprices/answer/10472393)). Rezervate sends prices to Google through the channel service ([channel guide](https://docs.channex.io/google/google-hotel-ads)). In that guide, the default link opens the booking page of the channel service, so a link to Rezervate needs a Google Hotel Center account.

Screen or flow: Google hotel search of one hotel

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Switch | On or off for this hotel. | 13.8.1 |
| 2 | Empty items | Each one with a link. | 13.8.3 |
| 3 | State | Off, data needed, waiting, live or error. | 13.8.8 |
| 4 | Note on time | The first prices can take more than 7 days. | 13.8.7 |
| 5 | Bookings from Google | Last 30 days. | 13.8.9 |

## 13.9 Data

The tables are in the base schema. The columns reservations.channel_name, reservations.channel_payment_collect and channel_webhook_events.acknowledged_at are new. So are properties.google_search_on and properties.google_search_state.

## 13.10 Interfaces

#### Calls to the channel service

| Call | Time of call | Data sent | Data kept |
|---|---|---|---|
| Availability | After a change | Room type, date range and free rooms | Task number of the answer. |
| Prices and rules | After a change | Rate plan, date range, price and rules | Task number of the answer. |
| Unconfirmed bookings | Each 5 minutes | Hotel number | Booking versions. |
| Confirm receipt | After a save | Version number | Time of the answer. |

The builder must read the current Channex documents before the work starts. The service also asks for a certification test before live use.

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Send changes | Each minute, and at once after a change | Sends queued dates within the limits. |
| Ask for bookings | Each 5 minutes | Asks for unconfirmed bookings. |
| Google state | Each day at 06:00 hotel time | Reads the state of each hotel with Google hotel search from the channel service. |
| Read calendar links | Each 15 minutes | Reads each link and compares the dates. |
| Full send | Each night at 02:00 hotel time | Sends a full set for each hotel that had a failed send that day. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M22 Booking site problem | A double booking, or 5 failed sends | Owner and manager | Hotel, rooms, dates, booking site, what failed and a link to the screen. |

## 13.11 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| KEY_REFUSED | The channel service refuses the key | The service does not accept this key. | Not saved. |
| LINK_NOT_ALLOWED | The calendar link is not https or not an approved site | Use a link from an approved booking site. | Not saved. |
| CALENDAR_NOT_VALID | The address gives no calendar | This address does not give a calendar. | Not saved. |
| LINK_ROOM_COUNT | A Booking.com link for a room type with 2 or more rooms | Booking.com allows this link only for a type with 1 room. | Not saved. \| |
| CHANGE_ON_SITE | Staff try to change dates or cancel a booking of a site | Make this change on the booking site. | Refused. |
| GOOGLE_DATA_MISSING | Turn on with empty hotel data | Fill the listed items first. | Stays off. |
| SEND_TOO_SOON | A second full send within 24 hours | Wait until the time shown. | Not started. |

## 13.12 Tests

The example hotel has rooms GV1, GV2 and GV3 of one type, linked to one booking site connection.
