# infra

Files to run services.

`postgres/01-users.sql` makes the two database users of a local database.

`docker-compose.dev.yml` starts PostgreSQL 16 and Redis 7 on your computer. The passwords in it are for local use only.

```bash
pnpm services         # start and wait until both are ready
pnpm services:stop    # stop, and keep the data
```

Server setup for production comes later.
