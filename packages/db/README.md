# packages/db

Tables, migrations and tenant-safe database access with Drizzle.

| Use | For |
|---|---|
| `withAccount(pool, accountId, work)` | Each read and write of hotel data |
| `findAccountByHost(pool, hostname, baseDomain)` | Find the business from the web address |
| `pnpm db:migrate` | Apply new files of `migrations/` |
| `sealValue` and `openValue` | Fields that the database holds only in encrypted form |
| `createLinkSecret()` | Secrets of private links. Store the hash only |
| `pnpm db:change-key` | Seal each value again with the newest key |
| `createTestDatabase()` | Tests only |
