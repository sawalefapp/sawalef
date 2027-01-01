const puppeteer=require('puppeteer-core');
const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const DT='n1Ul2CcDs0NgLwFwPZvdTOexyeLunJ3S';
 const adm=io(B,{transports:['websocket'],auth:{dt:DT}});
 const call=(sk,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('t')),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(r=>adm.on('connect',r));
 await call(adm,'room:join',{roomId:1});
 await call(adm,'msg:send',{roomId:1,text:'صف القياس — أيقونة الرتبة'});
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 for(const ver of ['adv','basic']){
  await p.setViewport({width:1440,height:900});
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await p.evaluate(async(v)=>{localStorage.setItem('codely-ver',v);
    await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'صورة'+String(Date.now()%9999),gender:1})});},ver);
  await p.reload({waitUntil:'networkidle2',timeout:90000});
  await sleep(3200);
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
  await sleep(2600);
  const box=await p.evaluate(()=>{
    const row=[...document.querySelectorAll('.mbody,.msg')].find(r=>r.querySelector('img[src*="/media/default_images/rank/"]'));
    if(!row) return null;
    const r=row.getBoundingClientRect();
    return {x:Math.max(0,r.x-10),y:Math.max(0,r.y-10),width:Math.min(700,r.width+40),height:Math.max(60,r.height+20)};
  });
  if(box) await p.screenshot({path:`/downloads/v2/ALIGN-${ver}-1440.png`,clip:box});
 }
 adm.close(); await br.close();
 console.log('shots done');
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
