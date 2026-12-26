// Table shapes for queries. The SQL files in ../migrations make the tables.
import { bigint, boolean, char, pgTable, timestamp, varchar } from 'drizzle-orm/pg-core';

const id = () => bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity();
const time = (name: string) => timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const accounts = pgTable('accounts', {
  id: id(),
  slug: varchar('slug', { length: 63 }).notNull(),
  name: varchar('name', { length: 160 }).notNull(),
  customDomain: varchar('custom_domain', { length: 255 }),
  timezone: varchar('timezone', { length: 64 }).notNull().default('Asia/Makassar'),
  currency: char('currency', { length: 3 }).notNull().default('IDR'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});

export const properties = pgTable('properties', {
  id: id(),
  accountId: bigint('account_id', { mode: 'number' }).notNull(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 160 }).notNull(),
  slug: varchar('slug', { length: 120 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
});
