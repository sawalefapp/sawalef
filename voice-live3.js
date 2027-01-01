const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'];
async function open(name){
  const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
  const p=await br.newPage(); await p.setViewport({width:1440,height:900});
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');
    const r=await fetch('/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,password:'Test12345',gender:1})});
    if(!r.ok) await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});
  },name);
  await p.reload({waitUntil:'networkidle2',timeout:90000});
  await sleep(3000);
  const tab=await p.evaluate(()=>{const t=[...document.querySelectorAll('button,div,span')].find(e=>(e.textContent||'').trim()==='الصوتية'&&e.children.length===0); if(t){t.click();return 'tab';} return 'no-tab';});
  await sleep(1500);
  const card=await p.evaluate(()=>{const c=document.querySelector('.rcard'); if(!c) return 'no-card'; c.click(); return 'card:'+(c.textContent||'').trim().slice(0,18);});
  await sleep(3500);
  const ui=await p.evaluate(()=>({seats:document.querySelectorAll('[class*=vb-seat]').length, tiles:document.querySelectorAll('[class*=vb-tile]').length, voiceBtn:!!document.querySelector('.rt-voice')}));
  return {br,p,tab,card,ui};
}
(async()=>{
 const A=await open('مقعد'+String(Date.now()%9999));
 console.log('A',A.tab,A.card,JSON.stringify(A.ui));
 const Cc=await open('مقعد'+String((Date.now()+7)%9999));
 console.log('C',Cc.tab,Cc.card,JSON.stringify(Cc.ui));
 for(const [n,x,i] of [['A',A,0],['C',Cc,1]]){
   const r=await x.p.evaluate((idx)=>{const seats=[...document.querySelectorAll('[class*=vb-seat]')]; if(!seats[idx]) return 'no-seat:'+seats.length; const t=seats[idx].querySelector('button'); if(t){t.click(); return 'clicked';} return 'no-tile';},i);
   console.log(n,'seat',r); await sleep(2500);
 }
 await sleep(6000);
 for(const [n,x] of [['A',A],['C',Cc]]){
   const st=await x.p.evaluate(()=>({seats:[...document.querySelectorAll('[class*=vb-seat]')].map(s=>String(s.className).slice(0,26)+'|'+(s.textContent||'').trim().slice(0,12)), audios:document.querySelectorAll('audio').length, dbg:(window.__rtcDebug||[]).slice(-6)}));
   console.log(n,JSON.stringify(st).slice(0,500));
 }
 await A.p.screenshot({path:'/downloads/v2/VOICE3-A.png'});
 await Cc.p.screenshot({path:'/downloads/v2/VOICE3-C.png'});
 await A.br.close(); await Cc.br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
