# Housekeeping, repairs, tasks and staff messages

Staff use this part on a phone, often in Indonesian.

Release: stage 2. Voice and photo input by chat is in stage 4. Screens: S10, S11, S12.

## F-HSK-1 Cleaning

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| HSK-01 | Make each morning a list of rooms to clean: after check-out, during the stay and before arrival. | At 05:30 local time the list exists. | S10 · housekeeping_tasks | Doc 07 job 5 |
| HSK-02 | Sort the list by urgency. A room with a departure and an arrival today comes first. | An early arrival moves its room up. | S10 · housekeeping_tasks, reservations | Doc 05 FR-UX-33 |
| HSK-03 | Show a checklist of 5 points for each room. The hotel can edit the points. | A missing point stops the "Clean" state. | S10 · housekeeping_tasks | Doc 05. NEW: editable |
| HSK-04 | Let a supervisor mark a room "Inspected". | The front desk sees the new state at once. | S10, S03 · units | Doc 05 FR-UX-33 |
| HSK-05 | Hide prices and guest personal data from housekeeping users. | A housekeeping user sees only room, time and notes. | S10 · units, reservations | Doc 01 SEC-07 |
| HSK-06 | Keep the list usable with a weak connection. Show what is not yet saved and send it when the connection returns. | Turn the network off, mark a room, turn it on. The mark arrives. | S10 · housekeeping_tasks | NEW. Decision D-04 |

## F-HSK-2 Repairs

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| HSK-07 | Make a repair order with a photo and note when a checklist point fails. | The order and a task appear together. | S10, S12 · maintenance_orders, operational_tasks | Doc 06 FR-AI-23 |
| HSK-08 | Give each repair order a level: low, medium, high or room closed. | "Room closed" blocks the room for the chosen dates. | S12 · maintenance_orders, blocks | Doc 02 |
| HSK-09 | Record the vendor and cost, and whether the villa owner pays. | An owner charge appears on the next statement. | S12 · maintenance_orders, owner_statements | Doc 03 BR-40 |

## F-TSK-1 Tasks

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| TSK-01 | Make one task list for all sources: staff, chat, guest guide and failed checklists. | Each task shows its source. | S11 · operational_tasks | Doc 06 FR-AI-23 |
| TSK-02 | Give each task a department, room, priority and due time: 5 minutes urgent, 15 high, 60 normal. | A new urgent task shows a 5 minute timer. | S11 · operational_tasks | Doc 06 FR-AI-24 |
| TSK-03 | Alert the manager and owner when nobody accepts a task by its due time. | The alert arrives within 2 minutes after the due time. | S11 · operational_tasks, message_logs | Doc 07 job 16 |
| TSK-04 | Hold non-urgent tasks during the hotel's quiet hours and release them when the hours end. Urgent tasks go at once. | A towel request at 23:30 waits. A water leak pages now. | S11 · operational_tasks, ai_agent_configs | Doc 05 FR-UX-26 |
| TSK-05 | Let a staff member finish a task with a photo and tell the guest when the hotel allows it. | The guest gets "Done" in the same chat. | S11, G14 · operational_tasks, ai_messages | Doc CONCEPTS |
| TSK-06 | Show each task title and text in English and Indonesian. | A task typed in Indonesian shows both. | S11 · operational_tasks | Doc 02 |
| TSK-07 | Let staff send a voice note or photo by WhatsApp that becomes a task, and confirm the room with the staff member. | A voice note "Villa 2 AC broken" gives a task for Villa 2. | S11 · operational_tasks | Doc 06 |
| TSK-08 | Accept staff messages only from a verified staff phone. | A message from an unknown number makes no task. | S31 · users | Doc 06 |

## F-NTF-1 Messages to staff and owners

This table answers "the owner gets notified".

| ID | Event | Who gets it | How | Pass check | Screen and data |
| --- | --- | --- | --- | --- | --- |
| NTF-01 | New confirmed booking | Owner, manager, front desk | App alert and email. WhatsApp if on | Arrives in 1 minute | S02 · message_logs, message_templates |
| NTF-02 | Booking site booking | Same | Same | Arrives in 1 minute | S02 · message_logs |
| NTF-03 | Cancel or change request | Manager, front desk | App alert and email | The task shows | S11 · operational_tasks |
| NTF-04 | Paid, needs new room, or booking site clash | Owner, manager | WhatsApp, email, red banner | All three arrive | S02, S18 · conflicts, message_logs |
| NTF-05 | Payment amount mismatch | Owner, accountant | Email and app alert | Arrives | S02 · activity_logs |
| NTF-06 | Late task | Manager, owner | WhatsApp and banner | Arrives | S11 · operational_tasks |
| NTF-07 | Calendar link fails 3 times | Manager | Email and app alert | One alert only | S18 · channel_listings, conflicts |
| NTF-08 | AI monthly limit at 80% and 100% | Owner | Email | One alert each | S20 · ai_token_usage_ledger |
| NTF-09 | Backup or restore test fails | Rezervate team, owner | Email | Arrives | S35 · activity_logs |
| NTF-10 | Daily summary | Owner | Email or WhatsApp at a chosen time | Numbers equal the reports | S34 · message_templates |

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| NTF-11 | Let each user choose channels and quiet hours. Money and safety alerts always go. | Quiet hours stop a booking alert until morning and do not stop a clash alert. | S31 · users | NEW |
| NTF-12 | Save each message with its state and retry failed sends with a growing wait. | A failed email shows "Failed" and is sent again. | S05 · message_logs | Doc 02 |
| NTF-13 | Show a list of unread alerts inside the staff app. | A new booking adds one unread alert. | S02 · message_logs | NEW |
