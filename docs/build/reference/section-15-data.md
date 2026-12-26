# Section 15 Guest records and customer data: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 15.14 Data

#### `consents`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_id` | BIGINT | no |  | points to guests | Guest. |
| `reservation_id` | BIGINT | yes |  | points to reservations | Booking. |
| `type` | VARCHAR(16) | no |  | one of: terms, marketing, house_rules | terms, marketing, house_rules or whatsapp. |
| `text_version` | VARCHAR(40) | no |  |  | Version of the words that the guest saw or heard. |
| `ip_address` | INET | yes |  |  | Network address of the guest. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `source` | VARCHAR(16) | yes |  | new column | booking_page, checkin, new_booking, arrival, guide or import. |
| `property_id` | BIGINT | yes |  | new column | Hotel. |
| `recorded_by` | BIGINT | yes |  | new column | Staff member. Empty when the guest ticked. |

#### `guests`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_user_id` | BIGINT | yes |  | points to guest_users | Guest account, if any. |
| `full_name` | VARCHAR(160) | no |  |  | Name of the guest. |
| `email` | VARCHAR(190) | yes |  |  | Email address, lower case for matching. |
| `whatsapp_e164` | VARCHAR(24) | yes |  |  | Phone number in international format. |
| `country_code` | CHAR(2) | yes |  |  | Country. |
| `preferred_locale` | VARCHAR(8) | no | 'en' |  | Language. |
| `avatar_r2_key` | TEXT | yes |  |  | Not used by section 15. |
| `marketing_opt_in` | BOOLEAN | no | FALSE |  | True when the guest agreed to marketing. |
| `whatsapp_opt_out_at` | TIMESTAMPTZ | yes |  |  | Time when the guest stopped marketing. |
| `status` | VARCHAR(24) | no | 'none' | one of: none, vip, do_not_book | none, vip or do_not_book. |
| `special_dates` | JSONB | no | '[]'::jsonb |  | Birthdays and anniversaries that staff typed. |
| `dietary_notes` | TEXT | yes |  |  | Food notes and allergies. |
| `preferences_json` | JSONB | no | '{}'::jsonb |  | Preferences, such as bed type. |
| `notes` | TEXT | yes |  |  | Reason for do not book. |
| `anonymized_at` | TIMESTAMPTZ | yes |  |  | Time when personal data was removed. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |
| `merged_into_id` | BIGINT | yes |  | new column, points to guests | Record that this one was joined into. Empty for a record in use. |
| `import_job_id` | BIGINT | yes |  | new column, points to import_jobs | Import that made the record. |
| `review_stop_at` | TIMESTAMPTZ | yes |  | new column | Time when the guest stopped review requests (16.1). |
| `birth_date` | DATE | yes |  | new column | Birth date from check-in, to find duplicate records. |
| `id_number_code` | CHAR(64) | yes |  | new column | One-way code of the ID number, to find duplicate records. |
| `email_bad_at` | TIMESTAMPTZ | yes |  | new column | Time when a receiver refused or reported the email. |
| `loyalty_level_id` | BIGINT | yes |  | new column, points to loyalty_levels | Level of the guest (15.13). |

#### `guest_remarks`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_id` | BIGINT | no |  | points to guests | Guest. |
| `reservation_id` | BIGINT | yes |  |  | Booking, if the remark is about one stay. |
| `category` | VARCHAR(32) | no | 'general' | one of: general, preference, dietary, incident, vip_care, billing | general, preference, dietary, incident, vip_care or billing. |
| `stay_date` | DATE | yes |  |  | Date of the event. |
| `remark` | TEXT | no |  |  | Text. |
| `created_by` | BIGINT | yes |  | points to users | Staff member who wrote it. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `guest_matches`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_a_id` | BIGINT | no |  | points to guests | First record. |
| `guest_b_id` | BIGINT | no |  | points to guests | Second record. |
| `reason` | VARCHAR(16) | no |  | one of: same_email, same_phone, same_id, same_birth_name, staff | same_email, same_phone, same_id, same_birth_name or staff. |
| `status` | VARCHAR(16) | no | 'open' | one of: open, joined, different | open, joined or different. |
| `decided_by` | BIGINT | yes |  | points to users | User. |
| `decided_at` | TIMESTAMPTZ | yes |  |  | Time. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `guest_merges`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `kept_guest_id` | BIGINT | no |  | points to guests | Record that stays. |
| `removed_guest_id` | BIGINT | no |  | points to guests | Record that was joined into it. |
| `moved_rows` | JSONB | no |  |  | Rows that moved, so that undo can return them. |
| `previous_values` | JSONB | no |  |  | Values before the join. |
| `merged_by` | BIGINT | yes |  | points to users | User. Empty for a join by the system. |
| `merged_at` | TIMESTAMPTZ | no | NOW() |  | Time. |
| `undone_by` | BIGINT | yes |  | points to users | User who undid it. |
| `undone_at` | TIMESTAMPTZ | yes |  |  | Time of the undo. |

#### `data_requests`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_id` | BIGINT | no |  | points to guests | Guest. |
| `kind` | VARCHAR(16) | no |  | one of: copy, correct, delete | copy, correct or delete. |
| `detail` | VARCHAR(1000) | yes |  |  | What the guest asks for. |
| `received_at` | TIMESTAMPTZ | no | NOW() |  | Time of receipt. |
| `due_at` | TIMESTAMPTZ | no |  |  | 72 hours after receipt. |
| `identity_note` | VARCHAR(500) | yes |  |  | How staff checked the person. |
| `status` | VARCHAR(16) | no | 'open' | one of: open, done, refused | open, done or refused. |
| `answer_note` | VARCHAR(500) | yes |  |  | Answer or reason. |
| `done_by` | BIGINT | yes |  | points to users | User. |
| `done_at` | TIMESTAMPTZ | yes |  |  | Time. |

#### `guest_groups`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `name` | VARCHAR(60) | no |  |  | Name of the group. |
| `filter_json` | JSONB | no |  |  | Filters of the guest list. |
| `created_by` | BIGINT | yes |  | points to users | User who saved the group. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `loyalty_levels`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `position` | SMALLINT | no |  | `CHECK (position BETWEEN 1 AND 3)` | 1 is the lowest level. |
| `name` | VARCHAR(40) | no |  |  | Name of the level. |
| `rule_kind` | VARCHAR(8) | no |  | one of: stays, nights | stays or nights. |
| `rule_amount` | SMALLINT | no |  | `CHECK (rule_amount >= 1)` | Number in the last 24 months. |
| `percent` | SMALLINT | no | 0 | `CHECK (percent BETWEEN 0 AND 30)` | Discount of the personal voucher. |
| `benefit_text` | VARCHAR(200) | yes |  |  | Benefit that staff and guest see. |
