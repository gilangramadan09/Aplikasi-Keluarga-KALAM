const C='keluarga-kalam-v22';const A=['./','./index.html','./manifest.webmanifest','./icon.svg'];
// Penanda kabar yang sudah dinotifikasi. Cache ini dipakai bersama halaman
// aplikasi, jadi jangan ikut terhapus saat cache aplikasi naik versi.
const NOTIF_CACHE='kalam-notif-sudah-v1';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(A)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==NOTIF_CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)))});

function ringkasNotif(teks){
  const bersih=String(teks==null?'':teks).replace(/\s+/g,' ').trim();
  if(bersih.length<=160)return bersih;
  return bersih.slice(0,159).replace(/\s+\S*$/,'')+'…';
}
self.addEventListener('push',e=>{
  let d={title:'Kabar Keluarga KALAM',body:'Ada kabar baru dari pengurus.'};
  try{d={...d,...e.data.json()}}catch(_){}
  const id=d.id||d.tag||'';
  e.waitUntil((async()=>{
    // Satu pengumuman/jadwal hanya berbunyi sekali di HP ini. Tag yang sama
    // membuat kiriman ulang menggantikan notifikasi lama tanpa berbunyi
    // lagi, dan penandanya mencegah aplikasi memunculkannya sekali lagi
    // saat dibuka atau dimuat ulang.
    let sudah=false;
    if(id){
      try{
        const cache=await caches.open(NOTIF_CACHE);
        const kunci=new Request(self.location.origin+'/__kalam_notif__/'+encodeURIComponent(id));
        sudah=!!(await cache.match(kunci));
        await cache.put(kunci,new Response('1'));
      }catch(_){}
    }
    await self.registration.showNotification(d.title,{
      body:ringkasNotif(d.body),
      icon:'icon.svg',
      badge:'icon.svg',
      tag:id||undefined,
      renotify:false,
      silent:sudah,
      data:{url:d.url||'/',id}
    });
  })());
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data.url||'/'));
});
