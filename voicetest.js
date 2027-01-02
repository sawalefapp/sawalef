const {io}=require('socket.io-client');
const B=process.env.BASE||'https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const mk=async(name)=>{const dt='v'+Math.random().toString(36).slice(2); const r=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json','x-nx-dt':dt},body:JSON.stringify({name,gender:1})}); const j=await r.json(); const s=io(B,{transports:['websocket'],auth:{dt}}); await new Promise(res=>s.on('connect',res)); const evs=[]; s.onAny((e,p)=>evs.push([e,p])); return {s,u:j.user,evs,dt};};
  const A=await mk('صوت'+Math.floor(Math.random()*999));
  const Bu=await mk('صوت'+Math.floor(Math.random()*999));
  const call=(s,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('to '+ev)),12000); s.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
  const room=5;
  await call(A.s,'room:join',{roomId:room});
  await call(Bu.s,'room:join',{roomId:room});
  const talk=await call(A.s,'voice:talk',{roomId:room});
  await sleep(500);
  const sp=await call(Bu.s,'voice:speakers',{roomId:room});
  const btalk=await call(Bu.s,'voice:talk',{roomId:room});
  const mute=await call(Bu.s,'voice:mute',{roomId:room,muted:true});
  await sleep(400);
  const sp2=await call(A.s,'voice:speakers',{roomId:room});
  const song=await call(A.s,'voice:song',{roomId:room,id:'yt_dQw4w9WgXcQ'});
  await sleep(500);
  const songEv=B.songEv||Bu.evs.filter(e=>e[0]==='voice:song').slice(-1)[0];
  // طلب مكالمة من A لـ B
  const cs=await call(A.s,'call:start',{peerId:Bu.u.id});
  const ans=await call(Bu.s,'call:answer',{peerId:A.u.id,accept:true});
  await sleep(500);
  const callEv=A.evs.filter(e=>e[0]==='call:event').slice(-1)[0];
  const end=await call(A.s,'call:end',{});
  await sleep(500);
  const endEv=Bu.evs.filter(e=>e[0]==='call:event').slice(-1)[0];
  // بث
  const cst=await call(A.s,'cast:start',{roomId:room,video:true});
  await sleep(500);
  const stateEv=Bu.evs.filter(e=>e[0]==='cast:state').slice(-1)[0];
  const cstop=await call(A.s,'cast:stop',{roomId:room,userId:A.u.id});
  await sleep(500);
  const endedEv=Bu.evs.filter(e=>e[0]==='cast:ended').slice(-1)[0];
  console.log(JSON.stringify({
    talkSeat:talk.data&&talk.data.seat,
    speakersSees:sp.data&&sp.data.users.map(u=>u.name),
    mutedList:sp2.data&&sp2.data.seats.muted,
    song: song.data&&song.data.song&&song.data.song.id,
    songPushed: !!songEv,
    callStart: cs.ok, answerOk: ans.ok, callerGotEvent: callEv?callEv[1].type:null, endEvent: endEv?endEv[1].type:null,
    castStart: cst.ok, castStateSeen: stateEv? (stateEv[1].casts||[]).length : null, castEnded: endedEv?endedEv[1].reason:null
  },null,1));
  A.s.close(); Bu.s.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
