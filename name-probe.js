const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:390,height:844});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'زائر'+String(Date.now()%99999));
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3000);
 for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(400);}
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(4500);
 await p.evaluate(()=>{const i=[...document.querySelectorAll('i')].find(e=>/person_2_fill/.test(e.textContent||''));(i&&(i.closest('button')||i)||{click(){}}).click();});
 await sleep(2000);
 const info=await p.evaluate(()=>{
   const els=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/^عضو\s*\d+$/.test((e.textContent||'').replace(/\s+/g,' ').trim()));
   return els.slice(0,4).map(e=>{const cs=getComputedStyle(e);const r=e.getBoundingClientRect();
     return {c:String(e.className).slice(0,40),t:e.textContent.trim(),w:Math.round(r.width),h:Math.round(r.height),ws:cs.whiteSpace,wb:cs.wordBreak,ls:cs.letterSpacing,fs:cs.fontSize,ow:cs.overflowWrap,parent:String(e.parentElement.className).slice(0,40),pw:Math.round(e.parentElement.getBoundingClientRect().width)};});
 });
 console.log(JSON.stringify(info,null,1));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
