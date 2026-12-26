# Section 29 History of changes: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 29.5 Data

#### `activity_logs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `actor_user_id` | BIGINT | yes |  | points to users | Staff member, if a staff member did it. |
| `actor_type` | VARCHAR(24) | no | 'staff' |  | staff, guest, system, assistant or team. |
| `action` | VARCHAR(80) | no |  |  | What was done. |
| `subject_type` | VARCHAR(64) | no |  |  | Kind of record. |
| `subject_id` | BIGINT | yes |  |  | Number of the record. |
| `metadata_redacted` | JSONB | no | '{}'::jsonb |  | Old and new values without secrets. |
| `ip_address` | INET | yes |  |  | Internet address. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `property_id` | BIGINT | yes |  | new column | Hotel, if the record is about one hotel. |
| `reservation_id` | BIGINT | yes |  | new column | Booking, if the record is about one booking. |
