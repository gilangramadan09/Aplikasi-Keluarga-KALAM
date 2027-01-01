const C = 'keluarga-kalam-v27';
// Hanya aset aplikasi same-origin yang aman yang boleh di-cache.
// Respons Supabase, API, auth, dan data privat tidak pernah disimpan.
const ASET_AMAN = new Set([
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
]);
const A = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
// Penanda kabar yang sudah dinotifikasi. Cache ini dipakai bersama halaman
// aplikasi, jadi jangan ikut terhapus saat cache aplikasi naik versi.
const NOTIF_CACHE = 'kalam-notif-sudah-v1';

self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(C)
      .then((c) => c.addAll(A))
      .then(() => self.skipWaiting())
  )
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((k) =>
        Promise.all(k.filter((x) => x !== C && x !== NOTIF_CACHE).map((x) => caches.delete(x)))
      )
      .then(() => self.clients.claim())
  )
);

function bolehDiCache(url, request) {
  if (url.origin !== self.location.origin) return false;
  if (request.method !== 'GET') return false;
  if (request.headers && request.headers.has && request.headers.has('authorization')) return false;
  return ASET_AMAN.has(url.pathname);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const navigasi = e.request.mode === 'navigate';
  if (!navigasi && !bolehDiCache(url, e.request)) return; // biarkan jaringan menangani apa adanya
  if (navigasi && url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r && r.ok && bolehDiCache(url, e.request)) {
          const salinan = r.clone();
          caches.open(C).then((x) => x.put(e.request, salinan));
        }
        return r;
      })
      .catch(async () => {
        const cocok = await caches.match(e.request);
        if (cocok) return cocok;
        if (navigasi) return caches.match('./index.html');
        return Response.error();
      })
  );
});

function ringkasNotif(teks) {
  const bersih = String(teks == null ? '' : teks).replace(/\s+/g, ' ').trim();
  if (bersih.length <= 160) return bersih;
  return bersih.slice(0, 159).replace(/\s+\S*$/, '') + '…';
}

function urlTujuanNotifikasi(nilai) {
  try {
    const url = new URL(nilai || '/', self.location.origin);
    if (url.origin !== self.location.origin) return '/';
    return url.pathname + url.search + url.hash;
  } catch (e) {
    return '/';
  }
}

self.addEventListener('push', (e) => {
  let d = { title: 'Kabar Keluarga KALAM', body: 'Ada kabar baru dari pengurus.' };
  try {
    d = { ...d, ...e.data.json() };
  } catch (_) {}
  const id = d.id || d.tag || '';
  const tujuan = urlTujuanNotifikasi(d.url);
  e.waitUntil(
    (async () => {
      // Satu pengumuman/jadwal hanya berbunyi sekali di HP ini.
      let sudah = false;
      if (id) {
        try {
          const cache = await caches.open(NOTIF_CACHE);
          const kunci = new Request(
            self.location.origin + '/__kalam_notif__/' + encodeURIComponent(id)
          );
          sudah = !!(await cache.match(kunci));
          await cache.put(kunci, new Response('1'));
        } catch (_) {}
      }
      await self.registration.showNotification(d.title, {
        body: ringkasNotif(d.body),
        icon: 'icon.svg',
        badge: 'icon.svg',
        tag: id || undefined,
        renotify: false,
        silent: sudah,
        data: { url: tujuan, id },
      });
    })()
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const tujuan = urlTujuanNotifikasi(e.notification.data && e.notification.data.url);
  e.waitUntil(
    (async () => {
      const daftarKlien = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const klien of daftarKlien) {
        try {
          const urlKlien = new URL(klien.url);
          if (urlKlien.origin === self.location.origin) {
            if ('navigate' in klien) await klien.navigate(tujuan);
            return klien.focus();
          }
        } catch (_) {}
      }
      return clients.openWindow(tujuan);
    })()
  );
});
