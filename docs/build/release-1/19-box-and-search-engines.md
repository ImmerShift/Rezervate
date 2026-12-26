# 19 Booking box, links, brand and search engines

Release 1, build file 19 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-27.md` |
| Read for tables | `docs/build/reference/section-27-data.md` |
| Read for requests | `docs/build/reference/section-27-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/19-box-and-search-engines.md` with `pass` on line 1. |

## 27.1 Ways to reach the booking pages

| Way | What it is | Use |
|---|---|---|
| Standard address | An address that the system makes from the business name | Works on the first day |
| Own address | For example book.examplevillas.com | After the hotel adds a DNS record |
| Booking box | Dates and guests on the hotel website | The search starts on the hotel website |
| Direct link | An address with dates, room and voucher | Ads, email and social pages |

- **27.1.1** Each business must get a standard web address with its new account. (Open item A-73)
- **27.1.2** A link to the booking pages must accept arrival, departure, adults, children, room type, voucher code and language.
- **27.1.3** If a value of a link is not valid, the page must ignore that value and show the search.
- **27.1.4** A staff member must be able to make a link on a screen and copy it.
- **27.1.5** The system must keep the source values of the first visit and save them with the booking.
- **27.1.6** The system must treat each value of a link as text and never put it into a page as code.
- **27.1.7** Each hotel must have a public hotel page, and each online room type a page with its own address.
- **27.1.8** Each of these pages must have its own title and description, made from the hotel texts.
- **27.1.9** Each of these pages must name its one main address, also when the visit address holds dates.
- **27.1.10** The hotel and room texts must be in the first HTML answer, so that programs without scripts can read them.
- **27.1.11** Each hotel web address must give a sitemap with its hotel and room pages in each language.
- **27.1.12** The robots.txt file must permit hotel and room pages and refuse cart, payment and booking pages.
- **27.1.13** Cart, details, payment and result pages must tell search engines not to list them.
- **27.1.14** Each hotel page must hold schema.org Hotel data with name, address, map position, photos and contact.
- **27.1.15** Each room page must hold schema.org HotelRoom data with name, beds, most guests and photos.
- **27.1.16** This data must hold only facts that the guest can see on the same page.
- **27.1.17** Each page must name the address of the same page in each other language of the hotel.
- **27.1.18** A hotel with closed online booking must leave the sitemap.

## 27.2 Booking box

- **27.2.1** An owner must be able to copy the code of the booking box from the Settings screen.
- **27.2.2** The box must let the guest select arrival, departure, adults and children.
- **27.2.3** The search must open the booking pages in the full window, so that payment never runs in a frame.
- **27.2.4** The box must use the color and font of the hotel and must not show the Rezervate name.
- **27.2.5** The box must use the language of the hotel page, or English when it does not have that language.
- **27.2.6** The box must work at a width of 320 pixels.
- **27.2.7** A guest must be able to use the box with a keyboard alone.
- **27.2.8** The box must load after the hotel page, and its code must be smaller than 30 KB. (Open item A-74)
- **27.2.9** The box must not read or change other content of the hotel website and must not set cookies for it.
- **27.2.10** The code must contain a normal link to the booking pages, which shows when the box cannot load.
- **27.2.11** The booking pages must refuse to open inside a frame of a different website.
- **27.2.12** The search of the box must have the same request limits as a guest search (3.3).

Screen or flow: Booking box on a hotel website

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Dates | Arrival and departure. | 27.2.2 |
| 2 | Guests | Adults and children. | 27.2.2 |
| 3 | Search button | Opens the booking pages in the full window. | 27.2.3 |
| 4 | Brand | Color and font of the hotel. | 27.2.4 |

Screen or flow: Code of the box and link maker

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Code | One block to copy. | 27.2.1 |
| 2 | Copy | Puts the code on the clipboard. | 27.2.1 |
| 3 | Link values | Dates, room type, language. | 27.1.2 |
| 4 | Voucher | Optional. | 27.1.2 |
| 5 | Make link | Builds the address. | 27.1.4 |
| 6 | Link | Copy it to an ad or an email. | 27.1.4 |

## 27.4 Brand of documents and shared links

- **27.4.1** Receipts, bills, PDF files and guest messages must show the hotel brand and not the Rezervate name.
- **27.4.2** The browser tab of each guest page must show the hotel name and the hotel icon.
- **27.4.3** A shared link to the booking pages must show the hotel name, 1 hotel photo and a short text.

## 27.6 Rezervate brand

Rezervate has its own brand. The staff of a hotel see it on their screens. Guests see the brand of the hotel (27.4). The drawings of guest pages in this document use Rezervate colors as an example, and the color of the hotel replaces them.

Screen or flow: Logo, colors and font of Rezervate

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Logo | Lime mark and white word, on navy. | 27.6.9 |
| 2 | Colors | The 7 colors of the brand. | 27.6.4 |
| 3 | Text pairs | The text color for each background. | 27.6.6 |
| 4 | Font | Sora for body text and logo text. | 27.6.1 |
| 5 | Icon | The mark on navy. | 27.6.11 |

| Color | Value | Use |
|---|---|---|
| Navy | #0C2475 | Top bar, side menu and text |
| Blue | #2A5ADB | Main buttons and links |
| Light blue | #95C2DC | Lines, and the mark on navy |
| Lime | #C7FF00 | The logo mark and the selected menu item |
| White | #FFFFFF | Page background, and text on navy or blue |
| Off-white | #F1F1F2 | Second background and the light icon |
| Black | #000000 | Background of one icon |

| Logo file | Use |
|---|---|
| logo-horizontal-for-dark-backgrounds | Side menu, sign in screen and documents |
| logo-stacked-for-dark-backgrounds | Title pages and posters. It has the tagline. |
| wordmark-white | A place too small for the mark and the word |
| mark-lime | The mark alone on navy or black |
| icon-white-on-navy | Browser tab and phone home screen |
| icon-lightblue-on-navy, icon-navy-on-offwhite, icon-lime-on-black, icon-navy-on-lime | Other icon forms |

- **27.6.1** Staff screens, team screens, account emails and Rezervate documents must use the Sora font.
- **27.6.2** The system must send the Sora font files from its own server.
- **27.6.3** A screen must show its text before the Sora font is ready.
- **27.6.4** Staff screens and team screens must use the colors of the table, or tints of them, for backgrounds, text, lines, menus and buttons.
- **27.6.5** Error, warning and success colors are different from the brand colors, and each state must also show a text or a mark.
- **27.6.6** Text on navy or blue must be white, and main text on lime, off-white or white must be navy.
- **27.6.7** A screen must not use lime for text or a mark on white or off-white.
- **27.6.8** A screen must use the logo from the approved logo files, with no change of color or shape.
- **27.6.9** The word mark, the horizontal logo and the stacked logo must show only on navy or black.
- **27.6.10** The staff sign in screen, the staff side menu, the team screens and account emails to hotel staff must show the Rezervate logo.
- **27.6.11** The browser tab of a staff screen or a team screen must show the mark on navy.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-468

- Set up: A new account and a link with a wrong date
- Do: Open the link from an ad, then book
- Expect: The address works. The wrong value is ignored. The booking holds the source values.
- Requirements: 27.1.1, 27.1.2, 27.1.3, 27.1.4, 27.1.5
- [ ] Pass
- [ ] Fail, because:

### T-469

- Set up: A test website in Indonesian
- Do: Add the code, select dates, search
- Expect: The box shows the hotel look in Indonesian. The booking pages open in the full window.
- Requirements: 27.2.1, 27.2.2, 27.2.3, 27.2.4, 27.2.5
- [ ] Pass
- [ ] Fail, because:

### T-470

- Set up: A phone, a keyboard and a blocked script
- Do: Use the box, measure the code, block it
- Expect: All fields work. The code is under 30 KB. No cookie is set. A normal link shows.
- Requirements: 27.2.6, 27.2.7, 27.2.8, 27.2.9, 27.2.10
- [ ] Pass
- [ ] Fail, because:

### T-472

- Set up: A receipt, a tab and a shared link
- Do: Look at each
- Expect: Only the hotel brand shows.
- Requirements: 27.4.1, 27.4.2, 27.4.3
- [ ] Pass
- [ ] Fail, because:

### T-474

- Set up: A link with a script in the voucher value and a test page with a frame
- Do: Open the link, load the booking pages in a frame, search 200 times in 1 minute
- Expect: The script does not run. The frame stays empty. The limit of the guest search applies.
- Requirements: 27.1.6, 27.2.11, 27.2.12
- [ ] Pass
- [ ] Fail, because:

### T-476

- Set up: A staff screen with the font file blocked
- Do: Open the screen and look at the network list, then permit the file
- Expect: The text shows in the system font. The font address belongs to Rezervate. With the file, Sora shows.
- Requirements: 27.6.1, 27.6.2, 27.6.3
- [ ] Pass
- [ ] Fail, because:

### T-477

- Set up: Staff and team screens
- Do: Compare each color with the table and force an error
- Expect: Each color agrees. The error shows a text. No lime text is on white.
- Requirements: 27.6.4, 27.6.5, 27.6.6, 27.6.7
- [ ] Pass
- [ ] Fail, because:

### T-478

- Set up: Sign in, side menu, team screen and an invitation email
- Do: Look at each one and at the browser tab
- Expect: Each logo comes from the files and is on navy. The tab shows the mark.
- Requirements: 27.6.8, 27.6.9, 27.6.10, 27.6.11
- [ ] Pass
- [ ] Fail, because:

### T-482

- Set up: An open hotel with 2 room types
- Do: Read each page with scripts off, then with a structured data test
- Expect: Texts show, titles differ, the main address has no dates, and the test has no errors.
- Requirements: 27.1.7, 27.1.8, 27.1.9, 27.1.10, 27.1.14, 27.1.15, 27.1.16
- [ ] Pass
- [ ] Fail, because:

### T-483

- Set up: The same hotel in 2 languages
- Do: Read sitemap and robots.txt, then close online booking
- Expect: The sitemap lists hotel and room pages in both languages. The robots file refuses cart pages. A closed hotel leaves.
- Requirements: 27.1.11, 27.1.12, 27.1.13, 27.1.17, 27.1.18
- [ ] Pass
- [ ] Fail, because:
