const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'];
(async()=>{
 async function join(name){
   const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
   const p=await br.newPage();
   await p.goto(B+'/',{waitUntil:'domcontentloaded'});
   await p.evaluate(async(n)=>{await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},name);
   await p.evaluate(async()=>{
     const m=await import('/rtc-native.js');
     window.__log=[];
     const r=new m.Room();
     r.on(m.RoomEvent.TrackSubscribed,t=>window.__log.push('track:'+t.kind));
     r.on(m.RoomEvent.ActiveSpeakersChanged,s=>window.__log.push('speaking:'+s.length));
     await r.connect('native:voice','1');
     window.__r=r;
   });
   return {br,p};
 }
 const A=await join('ص'+String(Date.now()%9999));
 await A.p.evaluate(async()=>{await window.__r.localParticipant.setMicrophoneEnabled(true);});
 await sleep(1200);
 const C=await join('ض'+String(Date.now()%9999));
 await sleep(1500);
 await C.p.evaluate(async()=>{await window.__r.localParticipant.setMicrophoneEnabled(true);});
 await sleep(5000);
 const out=[];
 for(const [n,x] of [['A',A],['C',C]]){
   out.push(n+' log='+JSON.stringify(await x.p.evaluate(()=>window.__log))+' dbg='+JSON.stringify((await x.p.evaluate(()=>window.__rtcDebug||[])).slice(-8))+' pcs='+JSON.stringify(await x.p.evaluate(()=>({n:window.__r._pcs.size,st:[...window.__r._pcs.values()].map(p=>p.connectionState)}))));
 }
 console.log(out.join('\n'));
 await A.br.close(); await C.br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
