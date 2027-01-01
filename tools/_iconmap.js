const puppeteer = require('/workspace/chat-v1/node_modules/puppeteer-core');
(async () => {
  const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--font-render-hinting=none']});
  const p = await b.newPage();
  await p.setViewport({width:1440,height:900,deviceScaleFactor:1});
  await p.goto(process.env.BASE_URL, {waitUntil:'networkidle2'});
  await new Promise(r=>setTimeout(r,2500));
  const rows = await p.evaluate(() => {
    const out=[];
    document.querySelectorAll('i, span.ic, .rt-dot, .ct-mic, .ct-smiley, .ct-doc, .mc-gear i, .mc-gold i').forEach(el=>{
      const r=el.getBoundingClientRect(); if(r.width<4||r.height<4) return;
      const cs=getComputedStyle(el);
      out.push({tag:el.tagName, id:el.id, cls:el.className.toString().slice(0,40),
        parent:(el.parentElement? (el.parentElement.id||el.parentElement.className.toString().slice(0,24)):''),
        text:(el.textContent||'').trim().slice(0,18),
        rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],
        fs:cs.fontSize, bgi:(cs.backgroundImage||'none').slice(0,24)});
    });
    return out;
  });
  rows.sort((a,b)=>a.rect[1]-b.rect[1]||a.rect[0]-b.rect[0]);
  rows.forEach(r=>console.log(JSON.stringify(r)));
  await b.close();
})();
