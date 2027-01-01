const puppeteer=require('puppeteer-core');
const B='http://127.0.0.1:3419';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',
   args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required']});
 async function join(name){
   const p=await br.newPage();
   p.on('console',m=>{const t=m.text();if(/rtc|ERR|error/i.test(t))console.log('[page]',t.slice(0,160));});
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
   return p;
 }
 const A=await join('صوت'+String(Date.now()%9999));
 await A.evaluate(async()=>{await window.__r.localParticipant.setMicrophoneEnabled(true);});
 await sleep(1500);
 const C=await join('صوت2'+String(Date.now()%9999));
 await sleep(2500);
 await C.evaluate(async()=>{await window.__r.localParticipant.setMicrophoneEnabled(true);});
 await sleep(4000);
 const la=await A.evaluate(()=>window.__log);
 const da=await A.evaluate(()=>window.__rtcDebug||[]);
 const dc=await C.evaluate(()=>window.__rtcDebug||[]);
 console.log('A debug',JSON.stringify(da));
 console.log('C debug',JSON.stringify(dc));
 const lc=await C.evaluate(()=>window.__log);
 const st=await A.evaluate(()=>({pcs:window.__r._pcs.size,state:[...window.__r._pcs.values()].map(p=>p.connectionState),tracks:window.__r._localTracks.length}));
 const st2=await C.evaluate(()=>({pcs:window.__r._pcs.size,state:[...window.__r._pcs.values()].map(p=>p.connectionState),tracks:window.__r._localTracks.length}));
 console.log('A log',JSON.stringify(la),'state',JSON.stringify(st));
 console.log('C log',JSON.stringify(lc),'state',JSON.stringify(st2));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
