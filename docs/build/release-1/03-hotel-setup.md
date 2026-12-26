# 03 Hotel setup

Release 1, build file 3 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-07.md`, `docs/build/reference/section-24.md`, `docs/build/reference/section-34.md` |
| Read for tables | `docs/build/reference/section-07-data.md`, `docs/build/reference/section-24-data.md` |
| Read for requests | `docs/build/reference/section-07-requests.md`, `docs/build/reference/section-24-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/03-hotel-setup.md` with `pass` on line 1. |

## 34.3 Setup rules of Release 1

- **34.3.1** In Release 1, a team member must create the hotel account and first owner with a server command.
- **34.3.2** Before online booking opens, the owner must tick that all bookings from elsewhere block their nights here.
- **34.3.3** A function of a later release must not show in the menus and screens of Release 1.
- **34.3.4** Until day closing (11.8) exists, the business date must be the calendar date of the hotel.

## 7.1 Setup list

- **7.1.1** A new hotel must stay closed to guests until an owner opens online booking.
- **7.1.2** The setup page must show the 8 steps of the table below and which steps are done.
- **7.1.3** The owner and manager must be able to open the setup page.
- **7.1.4** Only an owner must be able to open online booking, and only when all 8 steps are done.
- **7.1.5** When a step is open, the system must refuse to open online booking and name each open step.
- **7.1.6** After online booking opens, the setup page must show the address of the booking page.
- **7.1.7** An owner must be able to close online booking again. (Open item A-91)
- **7.1.8** After an owner closes online booking, the booking page must show "This hotel does not take online bookings now." and the hotel contact.
- **7.1.9** When online booking closes, earlier bookings must not change, and their booking links must still work.

| Step | Done when |
|---|---|
| Hotel details | Name, address, phone, email, arrival time and departure time are filled. |
| Tax | Service charge and tax were saved one time. |
| Rooms | At least 1 room is active and has a photo. |
| Rates | Each room that is sold online has a price above 0 and a public rate plan. |
| Cancel rule | At least 1 cancel rule exists. |
| House rules | House rules were saved. |
| Payment keys | A test passed with live keys, or no cancel rule asks for a deposit. |
| Second factor | Each owner uses a second factor. |

Screen or flow: Setup list

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Count | Number of done steps. | 7.1.2 |
| 2 | Step row | A tick shows a done step. | 7.1.2 |
| 3 | Open link | Goes to the screen of the step. | 7.1.3 |
| 4 | Open online booking button | Off until all steps are done. | 7.1.4 |
| 5 | Reason | Says that steps are open. | 7.1.5 |

## 7.2 Hotel profile

- **7.2.1** The hotel profile must hold the name, property type, address, province, country, postcode and map position.
- **7.2.2** The hotel profile must hold the WhatsApp number and email that guests see.
- **7.2.3** The departure time must not be later than the arrival time.
- **7.2.4** Only an owner must be able to change the hotel profile. A manager must be able to read it.
- **7.2.5** An owner must be able to add a second hotel to the business, and it must start closed to guests.
- **7.2.6** A user with 2 or more hotels must be able to change the hotel on each staff screen.
- **7.2.7** If a value is not valid, the form must keep all typed values and show the message below the field.
- **7.2.8** The system must record each change of a setting with the user, the time, the old value and the new value.

Screen or flow: Settings, hotel tab

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Name and type | Shown on each booking page and document. | 7.2.1 |
| 2 | Contact | WhatsApp number and email that guests see. | 7.2.2 |
| 3 | Arrival and departure time | The departure time is not later than the arrival time. | 7.2.3 |
| 4 | Functions | Each switch of the table below. | 7.2.9 |
| 5 | Close online booking | Shown when online booking is open. | 7.1.7 |
| 6 | Save button | Only the owner can save. | 7.2.4 |

#### Hotel switches

Some functions are off until the hotel turns them on. The owner sets them on the hotel profile screen. The system saves them in properties.settings.

| Setting | New hotel | What it does | Section |
|---|---|---|---|
| Room inspection | Off | A room is ready only after a user marks it inspected. | 12.1 |
| Tips | Off | The guest guide offers a tip. | 20.6 |
| Orders on the room bill | Off | A guest can add an order to the room bill. | 20.4 |
| Email to booking site guests | Off | The system sends messages to these guests. | 13.4 |
| Booking site messages | Off | These messages arrive in the team inbox. | 14.9 |
| Booking site reviews | Off | These reviews arrive in the review list. | 16.3 |
| Day list email | Off | The manager gets the day list each morning. | 30.3 |
| Days before a found item shows for disposal | 90 | A hotel can set 30 to 365 days. | 31.4 |

- **7.2.9** An owner must be able to change each setting of this table for each hotel.
- **7.2.10** A new hotel must have the value of the column "New hotel".

## 7.3 Tax, rounding and currencies

- **7.3.1** An owner must set service charge and tax as percent values from 0 to 30.
- **7.3.2** An owner must select if tax is added to prices or if prices include tax.
- **7.3.3** An owner must select if tax also applies to the service charge.
- **7.3.4** The tax form must show a sample total before the owner saves.
- **7.3.5** An owner must select the price step and the rounding direction for night prices.
- **7.3.6** An owner must set the age up to which a child is free.
- **7.3.7** New tax and rounding values must apply to new prices only, not to existing bookings.
- **7.3.8** An owner must be able to select up to 7 currencies for price estimates.
- **7.3.9** The system must read exchange rates one time each day.
- **7.3.10** The system must hide a currency when its rate is more than 72 hours old.
- **7.3.11** An owner must be able to set a fixed rate for a currency.

Screen or flow: Currencies for price estimates

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Currency list | Up to 7 currencies. | 7.3.8 |
| 2 | Fixed rate | The owner rate replaces the daily read. | 7.3.11 |
| 3 | Old rate | Hidden after 72 hours. | 7.3.10 |
| 4 | Fixed rate field | Empty uses the daily read. | 7.3.9 |

Screen or flow: Settings, tax tab

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Tabs | Hotel, tax, payment, look, web address and data. | 7.2.1 |
| 2 | Service charge and tax | 0 to 30 percent. | 7.3.1 |
| 3 | Price mode | Tax added or included. | 7.3.2 |
| 4 | Rounding | Price step and direction. | 7.3.5 |
| 5 | Free child age | Children up to this age do not count. | 7.3.6 |
| 6 | Sample total | Changes while the owner types. | 7.3.4 |
| 7 | Save button | New values apply to new prices. | 7.3.7 |

## 7.5 Look and web address

- **7.5.1** An owner must be able to upload a PNG logo of at most 1 MB.
- **7.5.2** An owner must select a brand color, and the form must warn when the text contrast is below 4.5 to 1.
- **7.5.3** An owner must be able to select 1 of 5 fonts.
- **7.5.4** A hotel must be able to use its own web address after its DNS record points to the service.
- **7.5.5** The system must refuse a web address that a different business uses.
- **7.5.6** An owner must be able to set the start of booking numbers, 2 to 6 capital letters.
- **7.5.7** An owner must be able to write the privacy notice, and an empty field must use the standard text.
- **7.5.8** An owner must set the days that the system keeps ID data, from 0 to 365, with 30 as the default.
- **7.5.9** An owner must set the months that the system keeps guest data, from 12 to 120, with 60 as the default.
- **7.5.10** If the hotel has no logo, the booking page must show the hotel name as text.
- **7.5.11** If the owner did not select a color, the booking page must use the standard color.
- **7.5.12** The look form must show the booking page header and button with the new values before the owner saves.
- **7.5.13** An owner must be able to write the booking terms and the refund policy, or use the standard texts.
- **7.5.14** An owner must enter the email address and phone number of the hotel before online booking opens.
- **7.5.15** Each guest page must link to the booking terms, refund policy, privacy notice and hotel contact.
- **7.5.16** The system must keep each version of these texts and save with each booking the versions that the guest saw.

Screen or flow: Settings, look tab

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Logo | PNG, at most 1 MB. | 7.5.1 |
| 2 | Brand color | A hex color. | 7.5.2 |
| 3 | Contrast warning | Shown below 4.5 to 1. | 7.5.2 |
| 4 | Font | 1 of 5 fonts. | 7.5.3 |
| 5 | Preview | Header and button with the new values. | 7.5.12 |
| 6 | Save button | Applies to all pages of the hotel. | 7.2.1 |

Screen or flow: Settings, web address tab

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Own web address | Works after the DNS record points to the service. | 7.5.4 |
| 2 | Record to add | The record for the domain company. | 7.5.4 |
| 3 | Taken message | A different business uses the address. | 7.5.5 |
| 4 | Start of booking numbers | 2 to 6 capital letters. | 7.5.6 |

Screen or flow: Settings, data tab

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Privacy notice | Empty uses the standard text. | 7.5.7 |
| 2 | ID data days | 0 to 365, default 30. | 7.5.8 |
| 3 | Guest data months | 12 to 120, default 60. | 7.5.9 |
| 4 | Save button | New values apply from the next job. | 7.2.4 |

## 7.10 Speed and security

- **7.10.1** The setup list and each settings tab must show in less than 2 seconds.

## 24.1 Data terms of a hotel

- **24.1.1** A hotel owner must accept the data processing terms before online booking opens. (Open item A-63)
- **24.1.2** The system must record the version, time and person of each acceptance.
- **24.1.3** The data terms page must list the other companies that receive data (24.9).
- **24.1.4** A new company on the list must get no data of a hotel before the owner of that hotel permits it.
- **24.1.5** The system must use guest data only for the work of that hotel.
- **24.1.6** A new version of the terms must show a notice to the owner until the owner accepts it. Online booking must stay open. (Open item A-94)
- **24.1.7** The system must keep the full text of each version that a hotel accepted.

Screen or flow: Data processing terms

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Current version | Version, date and the full terms. | 24.1.1 |
| 2 | Accept button | Owner only. Records version, time and person. | 24.1.2 |
| 3 | Company list | Each company with the data that it gets. | 24.1.3 |
| 4 | New version notice | Says what changed. | 24.1.6 |
| 5 | Earlier acceptances | Version, person and time. | 24.1.2 |

Screen or flow: Privacy notice of a hotel, as a guest sees it

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Data kinds | What the hotel keeps about the guest. | 24.1.8 |
| 2 | Times | How long each kind stays. | 24.1.8 |
| 3 | Companies | Who gets data. | 24.1.8 |
| 4 | Countries | Each country that receives data. | 24.10.1 |
| 5 | Rights and contact | How the guest reaches the hotel. | 24.1.8 |
| 6 | Ask button | Sends a request to the hotel (15.8). | 24.1.8 |

- **24.1.8** The standard privacy notice must give the data kinds, the reasons, the times, the companies, the countries, the rights of the guest and a contact.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-154

- Set up: New hotel with 5 steps done
- Do: Open the booking page, then press Open online booking, then finish the steps
- Expect: Guests see no booking page. 3 open steps show. Then the address shows.
- Requirements: 7.1.1, 7.1.2, 7.1.3, 7.1.4, 7.1.5, 7.1.6
- [ ] Pass
- [ ] Fail, because:

### T-155

- Set up: Owner and manager
- Do: The manager saves the profile, the owner saves a departure time of 16:00 with arrival 15:00, then adds a hotel
- Expect: Manager and time are refused. The new hotel is closed.
- Requirements: 7.2.1, 7.2.2, 7.2.3, 7.2.4, 7.2.5
- [ ] Pass
- [ ] Fail, because:

### T-156

- Set up: Settings
- Do: Save 31 percent, then 10 and 10 added with compounding
- Expect: 31 fails. Sample total 1,210,000.
- Requirements: 7.3.1, 7.3.2, 7.3.3, 7.3.4
- [ ] Pass
- [ ] Fail, because:

### T-157

- Set up: A booking exists
- Do: Change the step to 5,000 and the free age to 7
- Expect: New prices use both. The booking does not change.
- Requirements: 7.3.5, 7.3.6, 7.3.7
- [ ] Pass
- [ ] Fail, because:

### T-158

- Set up: AUD selected
- Do: Stop the rate service for 4 days, then set a fixed rate
- Expect: AUD hides after 72 hours and returns with the fixed rate.
- Requirements: 7.3.8, 7.3.9, 7.3.10, 7.3.11
- [ ] Pass
- [ ] Fail, because:

### T-161

- Set up: Settings
- Do: Upload an SVG logo, select a light yellow color and set prefix A1
- Expect: Logo and prefix fail. The color form warns.
- Requirements: 7.5.1, 7.5.2, 7.5.3, 7.5.6
- [ ] Pass
- [ ] Fail, because:

### T-162

- Set up: A second business has the address
- Do: Save the same address
- Expect: DOMAIN_IN_USE. A free address works after the DNS record.
- Requirements: 7.5.4, 7.5.5
- [ ] Pass
- [ ] Fail, because:

### T-163

- Set up: Default settings
- Do: Save an empty notice, then 400 days and 6 months
- Expect: Standard text shows. Both values fail.
- Requirements: 7.5.7, 7.5.8, 7.5.9
- [ ] Pass
- [ ] Fail, because:

### T-164

- Set up: A hotel with no own texts
- Do: Open online booking without a support contact, then add it and book
- Expect: The system refuses the first. Each guest page links to the 4 items. The booking keeps the text versions.
- Requirements: 7.5.13, 7.5.14, 7.5.15, 7.5.16
- [ ] Pass
- [ ] Fail, because:

### T-165

- Set up: A new hotel
- Do: Open the profile, turn on tips, then open the guest guide
- Expect: Each setting shows its start value. The tip button shows after the change.
- Requirements: 7.2.9, 7.2.10
- [ ] Pass
- [ ] Fail, because:

### T-166

- Set up: A hotel with an open booking page and 1 booking
- Do: Close online booking, open the booking page and the booking link
- Expect: The message and contact show. The booking and its link work.
- Requirements: 7.1.7, 7.1.8, 7.1.9
- [ ] Pass
- [ ] Fail, because:

### T-167

- Set up: Owner of 2 hotels
- Do: Change the hotel on the rooms screen
- Expect: Rooms of the second hotel show.
- Requirements: 7.2.6
- [ ] Pass
- [ ] Fail, because:

### T-168

- Set up: A settings form
- Do: Save a departure time of 16:00, then save a new name
- Expect: The first keeps the typed values and shows the message. The change record has both values.
- Requirements: 7.2.7, 7.2.8
- [ ] Pass
- [ ] Fail, because:

### T-170

- Set up: A new hotel
- Do: Open the booking page, then change the color on the look tab
- Expect: Hotel name as text and the standard color. The preview changes before the save.
- Requirements: 7.5.10, 7.5.11, 7.5.12
- [ ] Pass
- [ ] Fail, because:

### T-171

- Set up: Release build
- Do: Run the speed test on the setup list and 6 tabs
- Expect: Target met.
- Requirements: 7.10.1
- [ ] Pass
- [ ] Fail, because:

### T-422

- Set up: A new account and a new company on the list
- Do: Open booking, accept, open booking, send data
- Expect: Booking opens only after accept. The record shows version and person. The new company gets no data before permission.
- Requirements: 24.1.1, 24.1.2, 24.1.3, 24.1.4, 24.1.5
- [ ] Pass
- [ ] Fail, because:

### T-433

- Set up: A hotel that accepted version 2
- Do: Add version 3 with a new company, open booking and the privacy notice
- Expect: Booking stays open. The owner sees a notice. Version 2 text is still readable. The notice has each item.
- Requirements: 24.1.6, 24.1.7, 24.1.8
- [ ] Pass
- [ ] Fail, because:

### T-527

- Set up: A new server
- Do: Create a hotel by command, then open online booking without the tick
- Expect: The account exists. The system refuses to open without the tick. No later menu shows.
- Requirements: 34.3.1, 34.3.2, 34.3.3
- [ ] Pass
- [ ] Fail, because:

### T-528

- Set up: A hotel with no day closing
- Do: Open the calendar after midnight at the hotel
- Expect: The calendar starts on the new date of the hotel.
- Requirements: 34.3.4
- [ ] Pass
- [ ] Fail, because:
