const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
(async()=>{
  const dt='c'+Math.random().toString(36).slice(2);
  await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json','x-nx-dt':dt},body:JSON.stringify({name:'فحص'+Math.floor(Math.random()*9999),gender:1})});
  const s=io(B,{transports:['websocket'],auth:{dt}});
  await new Promise(r=>s.on('connect',r));
  const call=(ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('to '+ev)),12000); s.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
  const wall=await call('wall:list',{source:'post'});
  const st=await call('status:list',{});
  const posts=(wall.data&&wall.data.posts)||[];
  console.log(JSON.stringify({posts:posts.length, first:posts[0]?posts[0].text:null, statusesOthers:(st.data&&st.data.others||[]).length, statusFirst:(st.data&&st.data.others||[])[0]?(st.data.others[0].text):null}));
  s.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
