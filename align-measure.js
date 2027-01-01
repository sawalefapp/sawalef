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
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'قياس'+String(Date.now()%9999),gender:1})});},ver);
   await p.reload({waitUntil:'networkidle2',timeout:90000});
   await sleep(3200);
   await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
   await sleep(2600);
   const m=await p.evaluate(()=>{
     const rank=document.querySelector('.sw-rank img')||document.querySelector('img[src*="/media/default_images/rank/"]');
     if(!rank) return {err:'no rank'};
     const row=rank.closest('.mbody')||rank.closest('.mline1')||rank.parentElement.parentElement;
     const name=row.querySelector('.mname bdi')||row.querySelector('.mname')||row.querySelector('bdi');
     if(!name) return {err:'no name',rowCls:row.className};
     const nb=name.getBoundingClientRect(), rb=rank.getBoundingClientRect();
     return {
       row:row.className.slice(0,30),
       name:{top:+nb.top.toFixed(2),bottom:+nb.bottom.toFixed(2),mid:+((nb.top+nb.bottom)/2).toFixed(2),h:+nb.height.toFixed(2)},
       rank:{top:+rb.top.toFixed(2),bottom:+rb.bottom.toFixed(2),mid:+((rb.top+rb.bottom)/2).toFixed(2),h:+rb.height.toFixed(2)},
       delta:+(((rb.top+rb.bottom)/2)-((nb.top+nb.bottom)/2)).toFixed(2),
       rankStyle:getComputedStyle(rank.parentElement).verticalAlign+'/'+getComputedStyle(rank).verticalAlign,
     };
   });
   out.push({ver,w,...m});
  }
 }
 console.log(JSON.stringify(out));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
