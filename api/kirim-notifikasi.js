const webpush=require('web-push');
webpush.setVapidDetails('mailto:gilangramadan09@upi.edu',process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);

function ringkas(teks){
  const bersih=String(teks==null?'':teks).replace(/\s+/g,' ').trim();
  if(bersih.length<=160)return bersih;
  return bersih.slice(0,159).replace(/\s+\S*$/,'')+'…';
}

module.exports=async(req,res)=>{
  if(req.method!=='POST')return res.status(405).json({error:'method'});
  const {id,judul,isi,subscriptions}=req.body||{};
  // Satu HP hanya menerima satu kiriman untuk kabar yang sama, walaupun
  // langganannya tercatat lebih dari sekali.
  const unik=new Map();
  for(const sub of subscriptions||[]){
    if(sub&&sub.endpoint&&!unik.has(sub.endpoint))unik.set(sub.endpoint,sub);
  }
  const muatan=JSON.stringify({
    id:id||'',
    title:judul||'Kabar Keluarga KALAM',
    body:ringkas(isi),
    url:'/'
  });
  // Topic yang sama membuat kiriman yang belum sampai saling menimpa di
  // layanan push, bukan menumpuk jadi beberapa notifikasi.
  const topic=id?String(id).replace(/[^A-Za-z0-9_-]/g,'-').slice(0,32):undefined;
  let terkirim=0;
  for(const sub of unik.values()){
    try{
      await webpush.sendNotification(sub,muatan,{TTL:86400,urgency:'high',topic});
      terkirim++;
    }catch(e){}
  }
  res.json({terkirim});
};
