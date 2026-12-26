# Section 27 Booking box, web address and brand: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 27.8 Data

#### `hotel_texts`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `source_table` | VARCHAR(40) | no |  |  | Table of the original text. |
| `source_id` | BIGINT | no |  |  | Row of the original text. |
| `field` | VARCHAR(40) | no |  |  | Column of the original text. |
| `locale` | VARCHAR(8) | no |  |  | Language code. |
| `body` | TEXT | no |  |  | Text in the added language. |
| `ai_draft` | BOOLEAN | no | FALSE |  | True if the AI service wrote the draft. |
| `approved_by` | BIGINT | yes |  | points to users | User who approved the text. |
| `approved_at` | TIMESTAMPTZ | yes |  |  | Time of approval. Guests see only approved texts. |
