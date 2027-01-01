const webpush = require('web-push');

// Konfigurasi publik yang sama dengan klien aplikasi. Kunci publishable
// memang aman tampil di klien; tidak ada kunci rahasia/service-role di sini.
// VAPID_PRIVATE_KEY tetap hanya dari environment Vercel.
const SUPABASE_URL =
  process.env.SUPABASE_URL || 'https://mtwwxtocybqvlogrnopv.supabase.co';
const SUPABASE_PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_RShLCWS6PFRB9iOonCFrvw_ZYzvJ9AJ';

function ringkas(teks) {
  const bersih = String(teks == null ? '' : teks).replace(/\s+/g, ' ').trim();
  if (bersih.length <= 160) return bersih;
  return bersih.slice(0, 159).replace(/\s+\S*$/, '') + '…';
}

function urlAman(url, id) {
  const diizinkan = [
    '/',
    '/#/beranda',
    '/#/jadwal',
    '/#/kegiatan',
    '/#/amanahku',
    '/#/profil-dan-lainnya',
  ];
  if (typeof url === 'string' && diizinkan.includes(url)) return url;
  if (String(id || '').startsWith('jadwal:')) return '/#/jadwal';
  if (String(id || '').startsWith('pengumuman:')) return '/#/jadwal';
  return '/';
}

// Hanya Admin Inti yang sudah disetujui boleh mengirim push. Token sesi
// diverifikasi ke Supabase Auth, lalu peran dibaca dari tabel profil
// memakai token pengguna itu sendiri (RLS tetap berlaku).
async function verifikasiAdminInti(req) {
  const header = req.headers.authorization || req.headers.Authorization || '';
  const cocok = /^Bearer\s+(.+)$/i.exec(String(header));
  if (!cocok) return { ok: false, status: 401, error: 'masuk sebagai Admin Inti dulu ya' };
  const token = cocok[1].trim();
  const kepala = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    Authorization: 'Bearer ' + token,
  };
  let pengguna;
  try {
    const jawab = await fetch(SUPABASE_URL + '/auth/v1/user', { headers: kepala });
    if (!jawab.ok) return { ok: false, status: 401, error: 'sesi tidak valid, masuk lagi ya' };
    pengguna = await jawab.json();
  } catch (e) {
    return { ok: false, status: 502, error: 'verifikasi sesi belum bisa dilakukan' };
  }
  if (!pengguna || !pengguna.id) {
    return { ok: false, status: 401, error: 'sesi tidak valid, masuk lagi ya' };
  }
  let profil;
  try {
    const jawab = await fetch(
      SUPABASE_URL +
        '/rest/v1/profil?select=peran,status&id=eq.' +
        encodeURIComponent(pengguna.id),
      { headers: kepala }
    );
    if (!jawab.ok) return { ok: false, status: 502, error: 'peran akun belum bisa diperiksa' };
    const baris = await jawab.json();
    profil = Array.isArray(baris) ? baris[0] : null;
  } catch (e) {
    return { ok: false, status: 502, error: 'peran akun belum bisa diperiksa' };
  }
  if (!profil || profil.status !== 'disetujui' || profil.peran !== 'admin_inti') {
    return { ok: false, status: 403, error: 'hanya Admin Inti yang boleh mengirim notifikasi' };
  }
  return { ok: true, penggunaId: pengguna.id };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  const admin = await verifikasiAdminInti(req);
  if (!admin.ok) return res.status(admin.status).json({ error: admin.error });

  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
    return res.status(500).json({ error: 'kunci notifikasi server belum disiapkan' });
  }
  webpush.setVapidDetails(
    'mailto:gilangramadan09@upi.edu',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );

  const { id, judul, isi, url, subscriptions } = req.body || {};
  if (!String(judul || '').trim() || !String(isi || '').trim()) {
    return res.status(400).json({ error: 'judul dan isi notifikasi wajib diisi' });
  }
  if (!Array.isArray(subscriptions)) {
    return res.status(400).json({ error: 'daftar langganan tidak valid' });
  }

  // Satu HP hanya menerima satu kiriman untuk kabar yang sama, walaupun
  // langganannya tercatat lebih dari sekali.
  const unik = new Map();
  for (const sub of subscriptions.slice(0, 500)) {
    if (sub && sub.endpoint && !unik.has(sub.endpoint)) unik.set(sub.endpoint, sub);
  }
  const muatan = JSON.stringify({
    id: id || '',
    title: judul,
    body: ringkas(isi),
    url: urlAman(url, id),
  });
  // Topic yang sama membuat kiriman yang belum sampai saling menimpa di
  // layanan push, bukan menumpuk jadi beberapa notifikasi.
  const topic = id ? String(id).replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 32) : undefined;
  let terkirim = 0;
  let gagal = 0;
  for (const sub of unik.values()) {
    try {
      await webpush.sendNotification(sub, muatan, { TTL: 86400, urgency: 'high', topic });
      terkirim++;
    } catch (e) {
      gagal++;
    }
  }
  return res.json({ terkirim, gagal, total: unik.size });
};
