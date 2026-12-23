# Product requirements (PRD)

Rezervate Hotels is software that runs the sales and daily work of a hotel, resort or villa business. Guests book and pay on the hotel's own website or inside a chat. Staff run the front desk, rooms, bills and booking sites in one place. AI helps guests and staff. The product is hospitality software with AI inside, and it is not an AI tool.

This part is written for any reader, including investors. The exact requirements are in parts 02 to 18 (the SRS).

Status on 23 December 2026: the plans are written. No product code is built yet. The stages and dates below are proposals.

## Problems we solve

The founder worked at a 5 star hotel and was asked to find a better online booking system. These points come from that search and from talks with vendors. We did not check them independently.

| Problem | What Rezervate Hotels does |
| --- | --- |
| Booking pages with bugs and confusing screens lose sales | A booking flow that is fast, clear and tested |
| Hotels buy separate tools that do not connect well | One product where all parts share one record |
| Complete systems from large vendors cost a lot to keep | Built for small and mid-size properties |
| Some booking tools take a commission on each sale | Direct bookings carry no commission to us |
| Guests leave when a chat gets no answer | Answers at any hour, with staff for hard cases |
| We found no system where a guest picks a room and pays inside the chat | Booking and payment inside the chat |

## Who uses it

| User | What they need |
| --- | --- |
| Guest | See the real price, book fast, pay safely, get answers in minutes |
| Owner or general manager | Hear about each booking, see money and occupancy, get paid |
| Manager | Control rates, staff, booking sites and problems |
| Front desk | Book, check in, take payments, check out |
| Housekeeping and repair staff | Know which room is next and report damage |
| Accountant | Check every payment and close the month |
| Marketing | Run vouchers, reviews, photos and messages |
| Villa owner who rents through the business | See a clear monthly statement |
| Rezervate team | Set up hotels and keep the service running |

## What the product does

| Feature | What the hotel gets | Stage | Requirements |
| --- | --- | --- | --- |
| Rooms and rates | One place for rooms, prices, seasons, rules, vouchers and extras | 1 | F-SET, F-INV, F-RAT |
| Online booking | A booking site under the hotel's own name | 1 | F-SRC |
| Safe payment | Room held during payment, card and QRIS, receipts | 1 | F-HLD |
| Guest self-service | Own booking page and online check-in | 1 and 2 | F-GSS |
| Front desk | Room calendar, day screen, check-in and check-out | 2 | F-FDK |
| Bills and closing | Split bills, refunds, cash shifts, night closing, month lock | 2 | F-BIL |
| Housekeeping and tasks | Cleaning lists, repairs, timed tasks, alerts | 2 | F-HSK, F-TSK, F-NTF |
| Booking sites | Rooms, prices and bookings synced with sites such as Booking.com and Agoda | 3 | F-CHN |
| Guest chat | Website, WhatsApp and email in one inbox, with AI that can sell | 4 | F-CHT |
| Move-in tools | Import from the old system and set up without help | 3 and 5 | F-IMP, F-SUP |
| Guest data | One profile per guest, owned by the hotel | 1 and 6 | F-CRM |
| Reviews and reports | Review collection, occupancy, income and forecast | 6 | F-REV, F-RPT |
| Guest guide | Phone guide with orders during the stay | 7 | F-GDE |
| Groups and villa owners | Offers, group bookings, owner statements, tips | 7 | F-GRP, F-OWN, F-TIP |
| Shared rules | Money, dates and booking states that every part follows | All | F-GEN |
| Trust | Logins, separate data per business, privacy, backups | All | F-SAF, F-PRV, F-NFR |

## Rules for every screen

1. A guest sees the full price with service charge and tax before the guest gives payment data.
2. A guest books in 3 steps: choose, give details, pay.
3. Front desk staff can do a normal day from the room calendar and one arrivals list.
4. An owner gets a message for every new booking, cancel request and payment problem.
5. All screens work on a phone.

## Goals and how we measure them

| ID | Goal | Measure | From |
| --- | --- | --- | --- |
| GOAL-1 | No double booking | 0 double bookings in a test with 50 buyers at once and in live use | Doc 00 |
| GOAL-2 | Money is exact | 0 rupiah difference between bills and payments | Doc 00 |
| GOAL-3 | Search is fast | 95 of 100 searches answer in under 0.3 seconds | Doc 07 |
| GOAL-4 | Pages load fast | Main content in under 2 seconds on a 4G phone | Doc 07 |
| GOAL-5 | Guests get answers | 75 of 100 simple questions answered without staff, in under 4 seconds | Doc 00 |
| GOAL-6 | Chat prices are right | 0 prices in chat that differ from the booking system | Doc 00 |
| GOAL-7 | A hotel can start alone | A new hotel imports its data and takes a paid booking without our help | Plan |
| GOAL-8 | Guests finish booking | Share of guests who start checkout and pay. Target set after 4 weeks of live data | NEW |

## Scope

Rezervate Hotels covers hotels, resorts and villas.

| Not included now | When |
| --- | --- |
| Restaurant management and stock | After Rezervate Hotels |
| Spa, salon and clinic | After restaurants |
| Our own channel manager and links to travel agent networks (GDS) | Later |
| Voice calls, lobby kiosk, door locks | Not planned |
| Staff payroll, work schedules, energy reports | Not planned |
| Price of Rezervate and billing of hotels | Not covered in this document |

The data design keeps room for the later modules. A booking can later hold a time slot or a table. A bill can take a charge from another business of the same owner. A guest belongs to the business. Each module switches on alone.

## Release order

The stages are a proposal and need the founder's approval. They assume work starts on 4 January 2027. Real time can be up to half longer. We correct the dates after four weeks of measured work.

| Stage | What the hotel can do | Target date |
| --- | --- | --- |
| 1 | Set up rooms and rates, sell online, take payments | End of February 2027 |
| 2 | Run the front desk, housekeeping and bills | March 2027 |
| 3 | Sell on booking sites. First hotel goes live | End of April 2027 |
| 4 | Guests book and pay in chat | 25 June 2027 |
| 5 | Move in from another system and set up alone | July 2027 |
| 6 | Guest data tools, reviews and reports | August 2027 |
| 7 | Groups, villa owners and guest guide | 17 September 2027 |

## Main journeys

### Booking on the hotel website

1. The guest picks dates and number of guests.
2. The guest sees free rooms with photos and total prices.
3. The guest compares rate options and adds a room.
4. The guest gives contact details and checks the total.
5. The guest pays by card or QRIS (the Indonesian QR payment standard).
6. The guest gets a confirmation and a private booking link.

### Booking in chat

1. The guest asks a question on the website chat or WhatsApp.
2. The AI answers from the hotel's information and shows real rooms and prices.
3. The guest picks a room. The system holds it and sends a QR code or payment link.
4. The payment provider confirms the money. The chat confirms the booking.
5. Staff see the booking and the chat together.

### Arrival day at the front desk

1. Staff see arrivals, unpaid balances and room status on one screen.
2. Staff give room numbers to bookings that have none.
3. Staff check the online check-in and collect the balance.
4. Staff check the guest in.

### Owner

1. The owner gets a message for each new booking.
2. The owner sees today's money and occupancy.
3. The owner reads reports and villa owner statements.

## How it is built

Two people work on it full time: the founder, who builds with AI tools, and a full-stack developer who checks code quality. The technology is TypeScript and PostgreSQL with a web app and a server. Part 16 gives the details.

## Risks

| Risk | What we do |
| --- | --- |
| Booking site connections need a test approval from the connection partner (Channex) | Start the test account in stage 1 |
| Data protection law in Indonesia changes on 16 January 2027 | Get legal advice before real guest data is stored |
| AI cost grows with use | Monthly limit per hotel, and chat hands over to staff at the limit |
| A payment or booking error loses trust | Automatic tests on a real database before each release |
| Two builders and a wide scope | Release in stages and keep later modules out |
| Large competitors already sell to hotels | Compete on booking experience, chat sales and ease of moving in |

## Assumptions

| ID | Assumption | If it is wrong |
| --- | --- | --- |
| A-1 | The first hotel can go live before chat is ready | First live date moves to the end of June 2027 |
| A-2 | We design first for 10 to 100 rooms, and for small villa businesses | Larger hotels need more group and company account work |
| A-3 | A rate option can allow payment at the hotel | Every booking needs an online payment |
| A-4 | The first guest languages are English and Indonesian. More follow in stage 5 | The original documents name 16 languages at the start |
