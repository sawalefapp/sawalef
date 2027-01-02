const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const mk=async(name)=>{const dt='w'+Math.random().toString(36).slice(2); const r=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json','x-nx-dt':dt},body:JSON.stringify({name,gender:1})}); const j=await r.json(); const s=io(B,{transports:['websocket'],auth:{dt}}); await new Promise(res=>s.on('connect',res)); return {s,j};};
  const A=await mk('حائط'+Math.floor(Math.random()*999)), Bu=await mk('حائط'+Math.floor(Math.random()*999));
  const call=(s,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('to '+ev)),12000); s.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
  const post=await call(A.s,'wall:post',{text:'بوست تجربة '+Date.now()});
  const list=await call(Bu.s,'wall:list',{source:'post'});
  const com=await call(Bu.s,'wall:comment',{id:post.data.id,text:'تعليق'});
  const react=await call(A.s,'wall:react',{id:post.data.id,on:true});
  const st=await call(A.s,'status:new',{text:'حالة تجربة'});
  const sl=await call(Bu.s,'status:list',{});
  const view=await call(Bu.s,'status:view',{id:st.data.id});
  const bal=await call(Bu.s,'wallet:balance',{});
  console.log(JSON.stringify({
    postOk:post.ok, postId:post.data&&post.data.id,
    listOk:list.ok, posts:(list.data&&list.data.posts||[]).length, firstText:(list.data&&list.data.posts[0]||{}).text,
    commentOk:com.ok, reactLikes:react.data&&react.data.likes,
    statusOk:st.ok, others:(sl.data&&sl.data.others||[]).length, viewOk:view.ok, viewers:view.data&&view.data.viewers,
    gold:bal.data&&bal.data.gold
  },null,1));
  A.s.close(); Bu.s.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
