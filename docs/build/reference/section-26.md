# Section 26 Staff accounts, sign in and permissions: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

Each staff member has one account with one role. The role sets what the person can see and do.

## 26.7 Alerts on the staff phone

Staff can get alerts on their phones, such as a new booking. The staff pages install as a web app. An iPhone needs iOS 16.4 or later and the web app on the Home Screen for such alerts ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).

## 26.8 Data

The table users is in the base schema. The front desk role has the value reservations in the database. The value developer is not used. The table push_subscriptions is new, and so are users.alert_kinds and users.booking_whatsapp.

## 26.9 Interfaces

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M11 Staff code | A user asks for an email code | Staff member | Code and its time limit. |
| M12 New password | A user asks to reset the password | Staff member | Link that works for 60 minutes. |
| M14 Invitation | An owner invites a person | New staff member | Name of the person who invited, role and a link that works for 72 hours. |
| M46 Account change | The password or the second code changes | Staff member | What changed, the time and what to do if the person did not make the change. |

## 26.10 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| LOGIN_FAILED | Wrong email or password | The email or password is not right. | Counts 1 wrong try. |
| TOO_MANY_ATTEMPTS | 5 wrong tries | Too many tries. Wait 15 minutes. | Refuses more tries. |
| CODE_WRONG | Wrong second code | This code is not correct. | Counts 1 wrong try. |
| PASSWORD_WEAK | The password is too short or common | Use at least 12 characters that are not a common password. | No change. |
| EMAIL_IN_USE | The email has a staff account | A staff member has this email. | No invitation. |
| LAST_OWNER | The change removes the last active owner | The business needs one active owner. | No change. |
| UNAUTHENTICATED | No session, or it ended | Please sign in. | Shows the sign in page. |

## 26.11 Tests

The example business has the users Made (owner), Wayan (front desk) and Putu (accountant).
