// `pnpm db:recover-owner <business> <email or phone> "<proof>" "<your name>"`, for the Rezervate team.
import { databaseUrl, readSettings } from '@rezervate/shared';
import { recoverOwner } from './recover-owner.ts';

const [business, owner, proof, by] = process.argv.slice(2);
if (!business || !owner || !proof || !by) {
  console.error('Use: pnpm db:recover-owner <business> <email or phone> "<proof>" "<your name>"');
  process.exit(1);
}
const { DATABASE_MIGRATION_URL: url } = readSettings({ DATABASE_MIGRATION_URL: databaseUrl });
const password = await recoverOwner(url, { business, owner, proof, by });
if (!password) {
  console.error('No active owner of this business uses this email address or phone number. Nothing changed.');
  process.exit(1);
}
console.log(`Temporary password: ${password}`);
console.log('Give it to the owner only. They choose their own at the first sign in, and set up the second code again.');
console.log('Tell the owner and the IT person of the business that you did this.');
