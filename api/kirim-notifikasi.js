const webpush=require('web-push');
webpush.setVapidDetails('mailto:gilangramadan09@upi.edu',process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
module.exports=async(req,res)=>{
  if(req.method!=='POST')return res.status(405).json({error:'method'});
  const {judul,isi,subscriptions}=req.body||{};
  let terkirim=0;
  for(const sub of subscriptions||[]){
    try{await webpush.sendNotification(sub,JSON.stringify({title:judul||'Kabar Keluarga KALAM',body:isi||'',url:'/'}));terkirim++}catch(e){}
  }
  res.json({terkirim});
};
