const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 const out=[];
 for(const ver of ['adv','basic']){
  for(const [w,h,mob] of [[1440,900,false],[390,844,true]]){
   await p.setViewport({width:w,height:h,isMobile:mob,hasTouch:mob});
   await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
   await p.evaluate(async(v)=>{localStorage.setItem('codely-ver',v);
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'صف'+String(Date.now()%9999),gender:1})});},ver);
   await p.reload({waitUntil:'networkidle2',timeout:90000});
   await sleep(3200);
   await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
   await sleep(2600);
   const m=await p.evaluate(()=>{
     const name=document.querySelector('.mname')||document.querySelector('[class*=mname]');
     const rank=document.querySelector('.sw-rank img')||document.querySelector('img[src*="/media/default_images/rank/"]');
     if(!name||!rank) return {err:'missing',name:!!name,rank:!!rank};
     const nb=name.getBoundingClientRect(), rb=rank.getBoundingClientRect();
     return {
       name:{top:+nb.top.toFixed(1),bottom:+nb.bottom.toFixed(1),mid:+((nb.top+nb.bottom)/2).toFixed(1),h:+nb.height.toFixed(1)},
       rank:{top:+rb.top.toFixed(1),bottom:+rb.bottom.toFixed(1),mid:+((rb.top+rb.bottom)/2).toFixed(1),h:+rb.height.toFixed(1)},
       deltaMid:+(((rb.top+rb.bottom)/2)-((nb.top+nb.bottom)/2)).toFixed(1),
     };
   });
   out.push({ver,w,...m});
  }
 }
 console.log(JSON.stringify(out,null,1));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
