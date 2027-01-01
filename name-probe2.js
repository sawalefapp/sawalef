const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'زائر'+String(Date.now()%99999));
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3000);
 for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(400);}
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(4500);
 const info=await p.evaluate(()=>{
   const nameEls=[...document.querySelectorAll('.mname')].slice(0,2);
   const rows=[...document.querySelectorAll('.mname')].slice(0,2).map(e=>e.closest('[class]')&&e.closest('[class]').parentElement?e.closest('[class]').parentElement.outerHTML.slice(0,600):'');
   const cs=nameEls[0]?getComputedStyle(nameEls[0]):null;
   return {
     mnameHTML:nameEls.map(e=>e.outerHTML.slice(0,400)),
     rowHTML:rows,
     style:cs?{ls:cs.letterSpacing,ff:cs.fontFamily.slice(0,40),fs:cs.fontSize,dir:cs.direction,ws:cs.whiteSpace,display:cs.display}:null,
     textSample:nameEls.map(e=>JSON.stringify(e.textContent)),
   };
 });
 console.log(JSON.stringify(info,null,1).slice(0,2500));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
