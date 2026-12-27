// The standard booking terms, refund policy and privacy notice (7.5.7, 7.5.13, 24.1.8).
// These are drafts. A lawyer must check them before a guest books (docs/decisions/0006).
// A change to a text needs a new STANDARD_TEXT_VERSION, because a booking keeps the version (7.5.16).
import { fill, type Language } from './messages.ts';

export const STANDARD_TEXT_VERSION = 'standard-1';

const en = {
  terms: `Who you book with. Your booking is with {hotel}, {address}. Rezervate supplies the booking software and does not sell your stay.

Your booking. A booking is confirmed when you get a confirmation with a booking number. Before that, the hotel holds the room for a short time only.

Prices. Prices are in rupiah. They show service charge and tax before you pay. Prices in other currencies are estimates.

Payment. You pay on the secure page of the payment company of the hotel. Your booking shows what you pay now and the date for the rest.

Cancellation. The cancel rule that you accepted applies. See the refund policy.

Arrival. Arrival is from {arrival}. Departure is until {departure}. Bring a valid ID or passport.

Guests. The number of guests must not be more than the number on the booking.

If the hotel cancels. The hotel returns all money that you paid for the cancelled nights, or offers another room that you accept.

Events outside our control. If a disaster or a government order stops your stay, the hotel offers a new date or a refund.

Your data. The privacy notice says how the hotel uses your data.

Help. Contact {hotel}: {contact}.

Law. Indonesian law applies.`,
  refund: `The refund depends on the cancel rule of your rate and on the number of days before arrival. Your booking shows the rule that you accepted before you paid.

How to cancel. Contact {hotel}: {contact}.

Which date counts. The date on which you asked to cancel counts. The date on which staff answered does not count.

Who pays the refund. The hotel staff send it by bank transfer or to the way that you paid.

If the hotel cancels. You get all money back for the cancelled nights.`,
  privacy: `{hotel}, {address}, decides how your data is used. Rezervate processes it for the hotel.

What we keep and why.
Name, email, phone and stay dates: to make and manage your booking.
Payment amount and status: to take payment and keep accounts.
ID or passport, when arrival needs it: to meet the legal duty to record guests.
Your messages to the hotel: to answer you.
Offers by email or WhatsApp: only when you agreed.

How long we keep it.
Booking and contact data and messages: {months} months.
ID or passport: {idDays} days after you leave.
Payment records: 10 years, as tax law requires.
Your agreement to get offers: until you withdraw it.

Who gets your data. Only what each company needs.
The payment company of the hotel: name, email, phone and amount.
The email service: your email address and the message.
Cloudflare: stored files, backups and the check against robots.
The server company: the data on its servers.
A booking site sends us your data when you book through it.

Other countries. Our server is in Singapore. These companies can also process data in other countries.

Your rights. You can ask to see, correct, copy or delete your data. You can withdraw your agreement or ask us to limit the use. The hotel acts on a request to see data, withdraw or limit within 72 hours.

Data problem. If your data is exposed, the hotel tells you and the authority in writing within 72 hours.

Contact. {hotel}: {contact}.`,
};

const id: typeof en = {
  terms: `Pemesanan Anda. Anda memesan kepada {hotel}, {address}. Rezervate menyediakan perangkat lunak pemesanan dan tidak menjual masa inap Anda.

Konfirmasi. Pemesanan berlaku setelah Anda menerima konfirmasi dengan nomor pemesanan. Sebelum itu, hotel hanya menahan kamar untuk waktu singkat.

Harga. Harga dalam rupiah. Biaya layanan dan pajak tampil sebelum Anda membayar. Harga dalam mata uang lain adalah perkiraan.

Pembayaran. Anda membayar di halaman aman milik perusahaan pembayaran hotel. Pemesanan Anda menampilkan jumlah yang dibayar sekarang dan tanggal untuk sisanya.

Pembatalan. Aturan pembatalan yang Anda setujui berlaku. Lihat kebijakan pengembalian uang.

Kedatangan. Check-in mulai {arrival}. Check-out paling lambat {departure}. Bawa KTP atau paspor yang berlaku.

Tamu. Jumlah tamu tidak boleh lebih dari jumlah pada pemesanan.

Jika hotel membatalkan. Hotel mengembalikan semua uang yang Anda bayar untuk malam yang dibatalkan, atau menawarkan kamar lain yang Anda setujui.

Kejadian di luar kendali. Jika bencana atau perintah pemerintah menghalangi masa inap Anda, hotel menawarkan tanggal baru atau pengembalian uang.

Data Anda. Pemberitahuan privasi menjelaskan cara hotel memakai data Anda.

Bantuan. Hubungi {hotel}: {contact}.

Hukum. Hukum Indonesia berlaku.`,
  refund: `Pengembalian uang bergantung pada aturan pembatalan tarif Anda dan jumlah hari sebelum kedatangan. Pemesanan Anda menampilkan aturan yang Anda setujui sebelum membayar.

Cara membatalkan. Hubungi {hotel}: {contact}.

Tanggal yang dihitung. Tanggal saat Anda meminta pembatalan yang dihitung. Tanggal saat staf menjawab tidak dihitung.

Siapa yang mengembalikan uang. Staf hotel mengirimnya lewat transfer bank atau ke cara pembayaran yang Anda pakai.

Jika hotel membatalkan. Semua uang untuk malam yang dibatalkan dikembalikan.`,
  privacy: `{hotel}, {address}, menentukan cara data Anda dipakai. Rezervate memprosesnya untuk hotel.

Data yang kami simpan dan alasannya.
Nama, email, telepon dan tanggal inap: untuk membuat dan mengelola pemesanan Anda.
Jumlah dan status pembayaran: untuk menerima pembayaran dan mencatat keuangan.
KTP atau paspor, jika diperlukan saat datang: untuk memenuhi kewajiban hukum mencatat tamu.
Pesan Anda kepada hotel: untuk menjawab Anda.
Penawaran lewat email atau WhatsApp: hanya jika Anda setuju.

Lama penyimpanan.
Data pemesanan, kontak dan pesan: {months} bulan.
KTP atau paspor: {idDays} hari setelah Anda pulang.
Catatan pembayaran: 10 tahun, sesuai aturan pajak.
Persetujuan menerima penawaran: sampai Anda mencabutnya.

Penerima data Anda. Hanya yang diperlukan tiap perusahaan.
Perusahaan pembayaran hotel: nama, email, telepon dan jumlah.
Layanan email: alamat email Anda dan pesannya.
Cloudflare: berkas tersimpan, cadangan dan pemeriksaan robot.
Perusahaan server: data di servernya.
Situs pemesanan mengirim data Anda kepada kami jika Anda memesan lewat situs itu.

Negara lain. Server kami berada di Singapura. Perusahaan tersebut juga dapat memproses data di negara lain.

Hak Anda. Anda dapat meminta untuk melihat, memperbaiki, menyalin atau menghapus data Anda. Anda dapat mencabut persetujuan atau meminta pembatasan pemakaian. Hotel menindaklanjuti permintaan melihat data, mencabut atau membatasi dalam 72 jam.

Masalah data. Jika data Anda terbuka kepada pihak lain, hotel memberi tahu Anda dan pihak berwenang secara tertulis dalam 72 jam.

Kontak. {hotel}: {contact}.`,
};

const TEXTS = { en, id };

export interface TextValues {
  hotel: string;
  address: string;
  contact: string;
  arrival: string;
  departure: string;
  idDays: number;
  months: number;
}

export function standardText(kind: keyof typeof en, language: Language, values: TextValues): string {
  return fill(TEXTS[language][kind], { ...values });
}

/** A change to these terms, or a new company on the list, needs a new version (24.1.4, 24.1.6). */
export const DATA_TERMS_VERSION = 'draft-1';

const DATA_TERMS = {
  en: {
    terms: `The hotel is the data controller. Rezervate is the data processor. The hotel owner accepts these terms before online booking opens.

1. Instructions. Rezervate uses guest data only to run the service for this hotel and on the written instructions of the hotel.

2. Other companies. The list below names each company that gets data. A new company gets no data of the hotel until the owner agrees.

3. Security. Rezervate keeps the data of each hotel separate, encrypts connections and secrets, limits staff access and makes backups.

4. Rezervate staff access. A Rezervate person sees hotel data only after the owner approves a request. That access is read only.

5. Data problem. Rezervate tells the hotel within 24 hours after it finds one. The hotel then has time to meet its 72 hour duty.

6. Guest requests. Rezervate gives the hotel the tools and help to answer them in time.

7. Other countries. Data is stored in Singapore. Some companies can also process data in other countries.

8. No training. Guest data is not used to train AI models.

9. Checks. The hotel can ask for proof of these measures 1 time each year.

10. End. Rezervate gives the hotel a copy of its data and deletes the account 30 days after closing. Records that the law requires stay.`,
    companies: [
      { name: 'The payment company of the hotel', data: 'Guest name, email, phone and amount', reason: 'Payment' },
      { name: 'Email service', data: 'Email address and message', reason: 'Messages' },
      { name: 'Cloudflare', data: 'Stored files, backups and bot check data', reason: 'Storage and bot check' },
      { name: 'Server company', data: 'All data on its servers', reason: 'Operation of the service' },
    ],
  },
  id: {
    terms: `Hotel adalah pengendali data. Rezervate adalah prosesor data. Pemilik hotel menyetujui ketentuan ini sebelum pemesanan online dibuka.

1. Instruksi. Rezervate memakai data tamu hanya untuk menjalankan layanan bagi hotel ini dan sesuai instruksi tertulis hotel.

2. Perusahaan lain. Daftar di bawah menyebut setiap perusahaan yang menerima data. Perusahaan baru tidak menerima data hotel sebelum pemilik setuju.

3. Keamanan. Rezervate memisahkan data setiap hotel, mengenkripsi koneksi dan rahasia, membatasi akses staf dan membuat cadangan.

4. Akses staf Rezervate. Orang Rezervate melihat data hotel hanya setelah pemilik menyetujui permintaan. Akses itu hanya untuk membaca.

5. Masalah data. Rezervate memberi tahu hotel dalam 24 jam setelah menemukannya. Dengan itu hotel punya waktu untuk memenuhi kewajiban 72 jam.

6. Permintaan tamu. Rezervate memberi hotel alat dan bantuan untuk menjawabnya tepat waktu.

7. Negara lain. Data disimpan di Singapura. Beberapa perusahaan juga dapat memproses data di negara lain.

8. Tanpa pelatihan. Data tamu tidak dipakai untuk melatih model AI.

9. Pemeriksaan. Hotel dapat meminta bukti atas langkah ini 1 kali setahun.

10. Akhir. Rezervate memberi hotel salinan datanya dan menghapus akun 30 hari setelah ditutup. Catatan yang diwajibkan hukum tetap disimpan.`,
    companies: [
      { name: 'Perusahaan pembayaran hotel', data: 'Nama, email, telepon tamu dan jumlah', reason: 'Pembayaran' },
      { name: 'Layanan email', data: 'Alamat email dan pesan', reason: 'Pesan' },
      {
        name: 'Cloudflare',
        data: 'Berkas tersimpan, cadangan dan data pemeriksaan robot',
        reason: 'Penyimpanan dan pemeriksaan robot',
      },
      { name: 'Perusahaan server', data: 'Semua data di servernya', reason: 'Menjalankan layanan' },
    ],
  },
};

export const dataTerms = (language: Language) => DATA_TERMS[language];

/** The full text that an owner accepts and that the system keeps (24.1.7). */
export function dataTermsText(language: Language): string {
  const { terms, companies } = DATA_TERMS[language];
  return [terms, ...companies.map(({ name, data, reason }) => `${name}. ${data}. ${reason}.`)].join('\n\n');
}
