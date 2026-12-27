// Made-up data for the review page. It never holds real guest data.

export const HOTEL = { name: 'Example Villas', place: 'Ubud, Bali' };

export type SampleStatus = 'confirmed' | 'hold' | 'inHouse' | 'cancelled' | 'checkedOut';

export const BOOKINGS: readonly {
  code: string;
  guest: string;
  room: string;
  dates: string;
  status: SampleStatus;
  balance: number;
}[] = [
  { code: 'RZ-2048', guest: 'Ana E.', room: 'GV1', dates: '12 - 15 Mar', status: 'confirmed', balance: 2_354_660 },
  { code: 'RZ-2044', guest: 'Ben T.', room: 'GV3', dates: '11 - 12 Mar', status: 'hold', balance: 950_000 },
  { code: 'RZ-2041', guest: 'Made R.', room: 'PS1', dates: '11 - 12 Mar', status: 'inHouse', balance: 0 },
  { code: 'RZ-2039', guest: 'Sari W.', room: 'PS2', dates: '10 - 11 Mar', status: 'cancelled', balance: 0 },
  { code: 'RZ-2038', guest: 'Rina K.', room: 'PS3', dates: '09 - 11 Mar', status: 'checkedOut', balance: 0 },
];

export const ROOM_TYPES = [
  { name: 'Pool Suite', price: 2_400_000, available: 2 },
  { name: 'Garden Villa', price: 1_650_000, available: 3 },
];

/** Colors to try on the guest page. The last two are hard cases: very light colors. */
export const SAMPLE_COLORS = ['#2a5adb', '#1f6f50', '#8a3b2a', '#111111', '#f2c14e', '#c7ff00'];
