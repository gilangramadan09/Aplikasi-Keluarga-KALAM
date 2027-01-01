// AI Pelatih Dakwah KALAM — jalur server aman ke Qwen (Alibaba Cloud
// Model Studio, region Singapura).
//
// Kunci API HANYA dari variabel lingkungan server QWEN_API_KEY.
// Kunci tidak pernah dikirim ke anggota, tidak tampil di berkas publik,
// dan tidak diminta lewat chat. Tanpa kunci, jalur ini menjawab jujur
// bahwa AI belum aktif.
//
// Model utama qwen3.8-flash, cadangan qwen3.7-plus. Keduanya memakai
// kuota gratis satu juta token per model selama 90 hari. Sakelar
// "stop saat kuota gratis habis" wajib dinyalakan di QwenCloud sebelum
// dipakai anggota, supaya tidak ada tagihan otomatis. Bila kuota habis,
// AI berhenti menjawab dengan pesan jujur.
//
// AI hanya menjawab dari kutipan kitab referensi KALAM yang diambil dari
// indeks api/_kitab-referensi.json (kutipan pendek + kata kunci, bukan
// teks kitab utuh). Bila tidak ada kutipan yang relevan, AI tidak
// dipanggil sama sekali dan anggota diberi tahu referensinya belum ada.

const indeks = require('./_kitab-referensi.json');

const SUPABASE_URL =
  process.env.SUPABASE_URL || 'https://mtwwxtocybqvlogrnopv.supabase.co';
const SUPABASE_PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_RShLCWS6PFRB9iOonCFrvw_ZYzvJ9AJ';

const QWEN_BASE_URL = (
  process.env.QWEN_BASE_URL ||
  'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'
).replace(/\/$/, '');
const MODEL_UTAMA = process.env.QWEN_MODEL || 'qwen3.8-flash';
const MODEL_CADANGAN = process.env.QWEN_MODEL_CADANGAN || 'qwen3.7-plus';
const BATAS_HARIAN = Math.max(
  1,
  parseInt(process.env.PELATIH_DAKWAH_BATAS_HARIAN || '10', 10) || 10
);

// Cadangan batas harian di memori bila tabel pemakaian belum dibuat.
// Batas utama tetap tabel Supabase pemakaian_pelatih_dakwah.
const pemakaianMemori = new Map();

const KATA_BUANG = new Set(
  (
    'yang dan di ke dari untuk dengan adalah ini itu tidak ada akan pada ' +
    'dalam sebagai juga atau oleh karena telah dapat lebih sangat bagi para ' +
    'ia dia mereka kita kami anda saya aku kamu nya pun lah kah agar supaya ' +
    'jika kalau maka namun tetapi sedangkan sehingga ketika setelah sebelum ' +
    'antara tentang terhadap menjadi membuat bagaimana kenapa mengapa apa ' +
    'apakah siapa kapan dimana mana harus bisa boleh perlu ingin mau coba ' +
    'tolong jelaskan jawab menjawab pertanyaan ditanya orang lain'
  ).split(' ')
);

const SINONIM = {
  takdir: ['qadla', 'qadar'],
  ditentukan: ['qadla', 'qadar', 'takdir'],
  nasib: ['qadla', 'qadar'],
  khilafah: ['khilafah', 'kepemimpinan', 'khalifah'],
  demokrasi: ['demokrasi', 'kedaulatan', 'rakyat'],
  sekuler: ['sekularisme', 'memisahkan', 'agama'],
  sekularisme: ['sekularisme', 'memisahkan', 'agama'],
  pacaran: ['pergaulan', 'ikhtilat', 'khalwat'],
  hijab: ['jilbab', 'kerudung', 'aurat'],
  feminisme: ['perempuan', 'wanita', 'kesetaraan'],
  toleransi: ['toleransi', 'agama', 'kafir'],
  pluralisme: ['pluralisme', 'agama', 'kebenaran'],
  riba: ['riba', 'bunga', 'bank'],
  jihad: ['jihad', 'perang', 'dakwah'],
  terorisme: ['jihad', 'perang', 'kekerasan'],
  korupsi: ['korupsi', 'harta', 'penguasa'],
  kemiskinan: ['kemiskinan', 'ekonomi', 'harta'],
  kaffah: ['kaffah', 'seluruhnya', 'syariah'],
  aqidah: ['aqidah', 'iman', 'tauhid'],
  akidah: ['aqidah', 'iman', 'tauhid'],
};

function batang(kata) {
  let k = kata;
  k = k.replace(/(nya|lah|kah|pun)$/, '');
  k = k.replace(/^(meng|meny|men|mem|me|peng|peny|pen|pem|pe|ber|ter|di|ke|se)/, '');
  k = k.replace(/(kan|an|i)$/, '');
  return k.length >= 3 ? k : kata;
}

function kataPertanyaan(teks) {
  const kata = String(teks || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .match(/[a-z]{4,}/g);
  const dasar = [...new Set((kata || []).filter((k) => !KATA_BUANG.has(k)))];
  const diperluas = new Set(dasar);
  for (const k of dasar) {
    for (const s of SINONIM[k] || []) diperluas.add(s);
  }
  return [...diperluas];
}

// Frekuensi dokumen untuk bobot kata yang jarang (lebih menentukan).
let frekuensiDokumen = null;
let batangPotongan = null;
function siapkanIndeks() {
  if (frekuensiDokumen) return;
  frekuensiDokumen = new Map();
  batangPotongan = indeks.potongan.map((potong) => {
    const dariKataKunci = new Set(potong.k.map(batang));
    const dariTeks = new Set(
      (potong.t.toLowerCase().match(/[a-z]{4,}/g) || []).map(batang)
    );
    for (const k of dariKataKunci) {
      frekuensiDokumen.set(k, (frekuensiDokumen.get(k) || 0) + 1);
    }
    return { dariKataKunci, dariTeks };
  });
}
function bobotKata(kata) {
  siapkanIndeks();
  const df = frekuensiDokumen.get(batang(kata)) || 0;
  if (!df) return 0;
  return Math.log(1 + indeks.potongan.length / df);
}

function cariKutipan(pertanyaan, jumlah) {
  siapkanIndeks();
  const kata = kataPertanyaan(pertanyaan);
  if (!kata.length) return { kata, kutipan: [] };
  const batangKata = kata.map(batang);
  const hasil = [];
  indeks.potongan.forEach((potong, i) => {
    let skor = 0;
    let cocok = 0;
    const { dariKataKunci, dariTeks } = batangPotongan[i];
    for (const k of batangKata) {
      const diKataKunci = dariKataKunci.has(k);
      const diTeks = dariTeks.has(k);
      if (diKataKunci || diTeks) {
        cocok++;
        skor += bobotKata(k) * (diKataKunci ? 1.4 : 1);
      }
    }
    // Dunia Sophie hanya memahami pola pikir lawan bicara, bukan dalil,
    // jadi bobotnya diturunkan kecuali pertanyaannya soal filsafat.
    if (potong.b === 6 && !/filsafat|filosof|pola pikir/i.test(pertanyaan)) {
      skor *= 0.3;
    }
    if (cocok) hasil.push({ potong, skor, cocok });
  });
  hasil.sort((a, b) => b.skor - a.skor);
  // Paling banyak dua kutipan dari kitab yang sama supaya sumber beragam.
  const perKitab = new Map();
  const terpilih = [];
  for (const h of hasil) {
    const n = perKitab.get(h.potong.b) || 0;
    if (n >= 2) continue;
    perKitab.set(h.potong.b, n + 1);
    terpilih.push(h);
    if (terpilih.length >= jumlah) break;
  }
  return { kata, kutipan: terpilih };
}

function tanggalJakarta() {
  try {
    const bagian = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const ambil = (t) => bagian.find((x) => x.type === t).value;
    return ambil('year') + '-' + ambil('month') + '-' + ambil('day');
  } catch (e) {
    return new Date().toISOString().slice(0, 10);
  }
}

async function verifikasiAnggota(req) {
  const header = req.headers.authorization || req.headers.Authorization || '';
  const cocok = /^Bearer\s+(.+)$/i.exec(String(header));
  if (!cocok) {
    return {
      ok: false,
      status: 401,
      error: 'Masuk dulu sebagai anggota KALAM ya, supaya kuota AI kita terjaga.',
    };
  }
  const token = cocok[1].trim();
  const kepala = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    Authorization: 'Bearer ' + token,
  };
  let pengguna;
  try {
    const jawab = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: kepala,
    });
    if (!jawab.ok) {
      return { ok: false, status: 401, error: 'Sesi tidak valid, masuk lagi ya.' };
    }
    pengguna = await jawab.json();
  } catch (e) {
    return { ok: false, status: 502, error: 'Verifikasi sesi belum bisa dilakukan.' };
  }
  if (!pengguna || !pengguna.id) {
    return { ok: false, status: 401, error: 'Sesi tidak valid, masuk lagi ya.' };
  }
  let profil;
  try {
    const jawab = await fetch(
      SUPABASE_URL +
        '/rest/v1/profil?select=peran,status&id=eq.' +
        encodeURIComponent(pengguna.id),
      { headers: kepala }
    );
    if (!jawab.ok) {
      return { ok: false, status: 502, error: 'Status akun belum bisa diperiksa.' };
    }
    const baris = await jawab.json();
    profil = Array.isArray(baris) ? baris[0] : null;
  } catch (e) {
    return { ok: false, status: 502, error: 'Status akun belum bisa diperiksa.' };
  }
  if (!profil || profil.status !== 'disetujui') {
    return {
      ok: false,
      status: 403,
      error: 'Akunmu belum disetujui Admin Inti, jadi Pelatih Dakwah belum bisa dipakai.',
    };
  }
  return { ok: true, penggunaId: pengguna.id, token };
}

// Batas pemakaian per anggota per hari. Tabel Supabase
// pemakaian_pelatih_dakwah adalah catatan utamanya; bila tabelnya belum
// dibuat, dipakai hitungan memori server sebagai cadangan sementara.
async function periksaDanCatatPemakaian(penggunaId, token) {
  const tanggal = tanggalJakarta();
  const kunciMemori = penggunaId + ':' + tanggal;
  const kepala = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json',
  };
  try {
    const jawab = await fetch(
      SUPABASE_URL +
        '/rest/v1/pemakaian_pelatih_dakwah?select=jumlah&pengguna_id=eq.' +
        encodeURIComponent(penggunaId) +
        '&tanggal=eq.' +
        tanggal,
      { headers: kepala }
    );
    if (jawab.ok) {
      const baris = await jawab.json();
      const jumlah = baris && baris[0] ? Number(baris[0].jumlah) || 0 : 0;
      if (jumlah >= BATAS_HARIAN) {
        return { boleh: false, sisa: 0, batas: BATAS_HARIAN };
      }
      const simpan = await fetch(
        SUPABASE_URL + '/rest/v1/pemakaian_pelatih_dakwah',
        {
          method: 'POST',
          headers: { ...kepala, Prefer: 'resolution=merge-duplicates' },
          body: JSON.stringify({
            pengguna_id: penggunaId,
            tanggal,
            jumlah: jumlah + 1,
          }),
        }
      );
      if (simpan.ok) {
        return { boleh: true, sisa: BATAS_HARIAN - jumlah - 1, batas: BATAS_HARIAN };
      }
    }
  } catch (e) {
    // Lanjut ke cadangan memori di bawah.
  }
  const jumlahMemori = pemakaianMemori.get(kunciMemori) || 0;
  if (jumlahMemori >= BATAS_HARIAN) {
    return { boleh: false, sisa: 0, batas: BATAS_HARIAN };
  }
  pemakaianMemori.set(kunciMemori, jumlahMemori + 1);
  return {
    boleh: true,
    sisa: BATAS_HARIAN - jumlahMemori - 1,
    batas: BATAS_HARIAN,
  };
}

function susunPesan(pertanyaan, kutipan) {
  const bahan = kutipan
    .map((h, i) => {
      const kitab = indeks.kitab[h.potong.b];
      const halaman = h.potong.p ? ', halaman ' + h.potong.p : '';
      return (
        '[' +
        (i + 1) +
        '] ' +
        kitab.judul +
        (kitab.penulis ? ' — ' + kitab.penulis : '') +
        halaman +
        '\n' +
        h.potong.t
      );
    })
    .join('\n\n');
  return [
    {
      role: 'system',
      content:
        'Kamu Pelatih Dakwah Keluarga KALAM. Tugasmu melatih anggota cara ' +
        'menjawab pertanyaan orang lain, bukan sekadar menjawab pertanyaan ' +
        'itu sendiri. Jawab HANYA berdasarkan kutipan kitab referensi yang ' +
        'diberikan. Jangan memakai pengetahuan di luar kutipan, jangan ' +
        'mengarang dalil, bab, atau halaman. Bila kutipan tidak cukup, ' +
        'katakan jujur referensinya belum cukup dan sarankan bertanya ke ' +
        'pengurus. Dunia Sophie hanya untuk memahami pola pikir lawan ' +
        'bicara, bukan dalil. Bahasa Indonesia hangat seperti sesama ' +
        'anggota KALAM, ringkas, paling banyak sekitar 300 kata. Format: ' +
        'Inti jawaban (1-2 kalimat), Dalil dari kitab (sebut kitab dan ' +
        'halaman bila ada), Urutan menyampaikan (pembuka lembut, pertanyaan ' +
        'balik, penjelasan, penutup), Contoh kalimat siap ucap, Yang perlu ' +
        'dihindari, Latihan untukmu (satu pertanyaan simulasi).',
    },
    {
      role: 'user',
      content:
        'Pertanyaan yang diterima anggota: ' +
        pertanyaan +
        '\n\nKutipan kitab referensi:\n' +
        bahan,
    },
  ];
}

async function panggilQwen(model, pesan) {
  const jawab = await fetch(QWEN_BASE_URL + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + process.env.QWEN_API_KEY,
    },
    body: JSON.stringify({
      model,
      messages: pesan,
      temperature: 0.4,
      max_tokens: 700,
    }),
  });
  const data = await jawab.json().catch(() => null);
  return { status: jawab.status, data };
}

function kuotaHabis(status, data) {
  const teks = JSON.stringify(data || {}).toLowerCase();
  return (
    status === 429 ||
    teks.includes('allocationquota') ||
    teks.includes('free tier') ||
    teks.includes('freetieronly') ||
    teks.includes('quota') ||
    teks.includes('insufficient')
  );
}

module.exports = async (req, res) => {
  const aktif = Boolean(process.env.QWEN_API_KEY);

  if (req.method === 'GET') {
    return res.json({
      aktif,
      model: MODEL_UTAMA,
      modelCadangan: MODEL_CADANGAN,
      batasHarian: BATAS_HARIAN,
      pesan: aktif
        ? 'Pelatih Dakwah aktif.'
        : 'Pelatih Dakwah belum aktif. Kunci Qwen belum dipasang di server.',
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  if (!aktif) {
    return res.status(503).json({
      aktif: false,
      error:
        'Pelatih Dakwah belum aktif. Kunci Qwen belum dipasang di server, ' +
        'jadi belum ada jawaban AI. Sampaikan ke Admin Inti ya.',
    });
  }

  const anggota = await verifikasiAnggota(req);
  if (!anggota.ok) return res.status(anggota.status).json({ error: anggota.error });

  const pertanyaan = String((req.body || {}).pertanyaan || '').trim();
  if (pertanyaan.length < 8) {
    return res.status(400).json({
      error: 'Tulis dulu pertanyaannya dengan lengkap ya.',
    });
  }
  if (pertanyaan.length > 1000) {
    return res.status(400).json({
      error: 'Pertanyaannya kepanjangan, ringkas dulu ya supaya hemat kuota.',
    });
  }

  const { kata, kutipan } = cariKutipan(pertanyaan, 4);
  const cukupRelevan =
    kutipan.length > 0 && kutipan[0].cocok >= 2 && kutipan[0].skor >= 5;
  if (!cukupRelevan) {
    return res.json({
      belumAdaReferensi: true,
      jawaban:
        'Maaf ya, pertanyaan ini belum ketemu di kitab referensi kita. ' +
        'Lebih baik tanyakan dulu ke pengurus, jangan dijawab dengan ' +
        'karangan sendiri.',
      sumber: [],
    });
  }

  const pemakaian = await periksaDanCatatPemakaian(
    anggota.penggunaId,
    anggota.token
  );
  if (!pemakaian.boleh) {
    return res.status(429).json({
      error:
        'Jatah latihanmu hari ini sudah habis (' +
        pemakaian.batas +
        ' pertanyaan per hari). Besok kita latihan lagi ya, supaya kuota ' +
        'gratisnya awet untuk semua anggota.',
      sisa: 0,
      batas: pemakaian.batas,
    });
  }

  const pesan = susunPesan(pertanyaan, kutipan);
  let hasil;
  try {
    hasil = await panggilQwen(MODEL_UTAMA, pesan);
    if (
      (hasil.status >= 400 && kuotaHabis(hasil.status, hasil.data)) &&
      MODEL_CADANGAN &&
      MODEL_CADANGAN !== MODEL_UTAMA
    ) {
      // Kuota gratis model utama habis: coba model cadangan yang juga
      // punya kuota gratisnya sendiri. Tidak ada tagihan otomatis karena
      // sakelar stop kuota gratis di QwenCloud menghentikan pemakaian.
      hasil = await panggilQwen(MODEL_CADANGAN, pesan);
    }
  } catch (e) {
    return res.status(502).json({
      error: 'Pelatih Dakwah belum bisa dihubungi. Coba lagi sebentar ya.',
    });
  }

  if (hasil.status >= 400) {
    if (kuotaHabis(hasil.status, hasil.data)) {
      return res.status(429).json({
        kuotaHabis: true,
        error:
          'Kuota gratis AI sedang habis, jadi Pelatih Dakwah berhenti ' +
          'dulu. Tidak ada tagihan otomatis. Sampaikan ke Admin Inti ya.',
      });
    }
    return res.status(502).json({
      error: 'Pelatih Dakwah belum bisa menjawab. Sampaikan ke Admin Inti ya.',
    });
  }

  const jawaban =
    hasil.data &&
    hasil.data.choices &&
    hasil.data.choices[0] &&
    hasil.data.choices[0].message &&
    hasil.data.choices[0].message.content;
  if (!jawaban) {
    return res.status(502).json({
      error: 'Pelatih Dakwah belum bisa menjawab. Coba lagi sebentar ya.',
    });
  }

  return res.json({
    jawaban: String(jawaban).trim(),
    sumber: kutipan.map((h) => {
      const kitab = indeks.kitab[h.potong.b];
      return {
        kitab: kitab.judul,
        penulis: kitab.penulis,
        halaman: h.potong.p || null,
      };
    }),
    sisa: pemakaian.sisa,
    batas: pemakaian.batas,
  });
};
