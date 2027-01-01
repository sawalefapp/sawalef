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
   const hit=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&(e.textContent||'').trim()==='admin'&&e.getBoundingClientRect().left>1000)[0];
   if(!hit) return ['no-hit'];
   const row=hit.closest('button,li,div');
   const out=[{cls:String(row.className).slice(0,30),html:row.outerHTML.replace(/\s+/g,' ').slice(0,700)}];
   const parent=row.parentElement&&row.parentElement.parentElement;
   if(parent) out.push({cls:String(parent.className).slice(0,30),html:parent.outerHTML.replace(/\s+/g,' ').slice(0,700)});
   return out;
 });
 console.log(JSON.stringify(info,null,1).slice(0,2200));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
