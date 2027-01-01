const puppeteer=require('puppeteer-core');
const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 // خلي الأدمن يبعت رسالة عشان الصف يبقى فيه أيقونة رتبة
 const DT='n1Ul2CcDs0NgLwFwPZvdTOexyeLunJ3S';
 const adm=io(B,{transports:['websocket'],auth:{dt:DT}});
 const call=(sk,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('t')),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(r=>adm.on('connect',r));
 await call(adm,'room:join',{roomId:1});
 await call(adm,'msg:send',{roomId:1,text:'رسالة قياس السنتر'});
 await new Promise(r=>setTimeout(r,800));
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 const out=[];
 for(const ver of ['adv','basic']){
  for(const [w,h,mob] of [[1440,900,false],[390,844,true]]){
   await p.setViewport({width:w,height:h,isMobile:mob,hasTouch:mob});
   await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
   await p.evaluate(async(v)=>{localStorage.setItem('codely-ver',v);
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'سنتر'+String(Date.now()%9999),gender:1})});},ver);
   await p.reload({waitUntil:'networkidle2',timeout:90000});
   await sleep(3200);
   await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
   await sleep(2800);
   const m=await p.evaluate(()=>{
     const rows=[...document.querySelectorAll('.mbody,.msg')];
     const row=rows.find(r=>r.querySelector('img[src*="/media/default_images/rank/"]'));
     if(!row) return {err:'no row'};
     const holder=row.querySelector('.sw-rank');
     const img=holder&&holder.querySelector('img');
     const name=row.querySelector('.mname bdi,.mname,.uname bdi,.uname,bdi');
     if(!img||!name) return {err:'missing',holder:!!holder,img:!!img,name:!!name};
     const nb=name.getBoundingClientRect(), ib=img.getBoundingClientRect();
     return {row:row.className.slice(0,20),nameMid:+((nb.top+nb.bottom)/2).toFixed(2),iconMid:+((ib.top+ib.bottom)/2).toFixed(2),
       delta:+(((ib.top+ib.bottom)/2)-((nb.top+nb.bottom)/2)).toFixed(2),transform:holder.style.transform||'none'};
   });
   out.push({ver,w,...m});
  }
 }
 console.log(JSON.stringify(out));
 adm.close();
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
