# Section 21 Data import from other systems: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 21.5 Data

#### `import_jobs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `source_system` | VARCHAR(40) | no |  |  | Name of the other system. |
| `kind` | VARCHAR(16) | no |  | `CHECK (kind IN ('rooms','guests','bookings','past_stays','reviews'))` | rooms, guests, bookings or past_stays. |
| `file_name` | VARCHAR(255) | no |  |  | Name of the file. |
| `file_r2_key` | VARCHAR(255) | yes |  |  | Stored file. |
| `column_map` | JSONB | no | '{}'::jsonb |  | File column of each system field. |
| `status` | VARCHAR(16) | no | 'uploaded' | one of: uploaded, checked, running, done, undone, failed | uploaded, checked, running, done, undone or failed. |
| `new_count` | INTEGER | no | 0 |  | New records. |
| `joined_count` | INTEGER | no | 0 |  | Rows joined to a record. |
| `skipped_count` | INTEGER | no | 0 |  | Rows that were in the system. |
| `failed_count` | INTEGER | no | 0 |  | Rows with an error. |
| `created_by` | BIGINT | yes |  | points to users | User. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `finished_at` | TIMESTAMPTZ | yes |  |  | End of the import. |
| `file_deleted_at` | TIMESTAMPTZ | yes |  |  | Time the file was deleted. |

#### `import_rows`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `import_job_id` | BIGINT | no |  | points to import_jobs | Import. |
| `row_number` | INTEGER | no |  |  | Row in the file. |
| `source_system` | VARCHAR(40) | no |  |  | Name of the other system. |
| `kind` | VARCHAR(16) | no |  |  | Type of record. |
| `source_ref` | VARCHAR(128) | yes |  |  | Number of the record in the other system. |
| `status` | VARCHAR(16) | no |  | one of: new, joined, skipped, failed, done, undone, kept | new, joined, skipped, failed, done, undone or kept. |
| `error` | VARCHAR(255) | yes |  |  | Reason of a failed row. |
| `values_json` | JSONB | no |  |  | Values of the row. |
| `record_id` | BIGINT | yes |  |  | Record that the row made. |
