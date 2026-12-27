// `pnpm db:create-hotel <short name> "<hotel name>" "<owner name>" <owner email>`, for the Rezervate team.
import { databaseUrl, readSettings } from '@rezervate/shared';
import { createHotel } from './create-hotel.ts';

const [business, hotel, owner, email] = process.argv.slice(2);
if (!business || !hotel || !owner || !email) {
  console.error('Use: pnpm db:create-hotel <short name> "<hotel name>" "<owner name>" <owner email>');
  process.exit(1);
}
const { DATABASE_MIGRATION_URL: url } = readSettings({ DATABASE_MIGRATION_URL: databaseUrl });
try {
  const password = await createHotel(url, { business, hotel, owner, email });
  console.log(`Made the business "${business}". The hotel is closed to guests.`);
  console.log(`Temporary password of the owner: ${password}`);
  console.log('Give it to the owner only. They choose their own at the first sign in, and set up a second code.');
} catch (error) {
  console.error(`${(error as Error).message} Nothing changed.`);
  process.exit(1);
}
