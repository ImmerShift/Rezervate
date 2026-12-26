# packages/db

Tables, migrations and tenant-safe database access with Drizzle.

| Use | For |
|---|---|
| `withAccount(pool, accountId, work)` | Each read and write of hotel data |
| `findAccountByHost(pool, hostname, baseDomain)` | Find the business from the web address |
| `pnpm db:migrate` | Apply new files of `migrations/` |
| `createTestDatabase()` | Tests only |
