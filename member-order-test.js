const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage'];
const t0=Date.now();
const ts=()=>((Date.now()-t0)/1000).toFixed(2);
async function mk(name){
  const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
  const p=await br.newPage(); await p.setViewport({width:1200,height:800});
  const cdp=await p.target().createCDPSession(); await cdp.send('Network.enable');
  const frames=[];
  cdp.on('Network.webSocketFrameReceived',e=>{
    const d=(e.response&&e.response.payloadData)||'';
    if(d.includes('room:users')){
      const names=(d.match(/"name":"[^"]*"/g)||[]).map(x=>x.slice(8,-1));
      frames.push({t:ts(),order:names.slice(0,6)});
    }
  });
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');
    const r=await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});
    window.__nm=n;},name);
  await p.reload({waitUntil:'networkidle2',timeout:90000});
  await sleep(3000);
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
  await sleep(4000);
  return {br,p,frames,name};
}
const domOrder=(x)=>x.p.evaluate(()=>[...document.querySelectorAll('.zinq .uname, .zinq bdi')].map(e=>e.textContent.trim()));
(async()=>{
 const n1='ترتيب'+String(Date.now()%9999), n2='ترتيب'+String((Date.now()+5)%9999);
 const A=await mk(n1); console.log(ts(),'A joined',n1,'dom',JSON.stringify(await domOrder(A)));
 const Cc=await mk(n2); console.log(ts(),'C joined',n2);
 console.log(ts(),'A dom',JSON.stringify(await domOrder(A)));
 console.log(ts(),'C dom',JSON.stringify(await domOrder(Cc)));
 console.log('A frames',JSON.stringify(A.frames.slice(-4)));
 console.log('C frames',JSON.stringify(Cc.frames.slice(-4)));
 await sleep(4000);
 console.log(ts(),'after4s A dom',JSON.stringify(await domOrder(A)));
 // إعادة تحميل A: هل يتغيّر الترتيب؟
 await A.p.reload({waitUntil:'networkidle2',timeout:90000}); await sleep(3500);
 await A.p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(5000);
 console.log(ts(),'afterReload A dom',JSON.stringify(await domOrder(A)));
 console.log(ts(),'afterReload C dom',JSON.stringify(await domOrder(Cc)));
 console.log('A frames2',JSON.stringify(A.frames.slice(-3)));
 console.log('C frames2',JSON.stringify(Cc.frames.slice(-3)));
 await A.br.close(); await Cc.br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
