// TREASURE HUNT: LAST SURVIVOR - multiplayer server (Express + Socket.IO)
const express=require('express'),http=require('http'),path=require('path'),{Server}=require('socket.io');
const app=express(),srv=http.createServer(app),io=new Server(srv,{cors:{origin:true}});
const T=[10,15,20,25,30,35,40,45,50,60],MAXP=20;
app.use(express.static(path.join(__dirname,'public')));
app.get('/health',(_,r)=>r.send('ok'));
const rooms={};
const num=(v,a,b,d=0)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):d;
const fresh=()=>({x:0,z:0,y:0,h:0,v:0,sp:0,at:0,st:0,g:0,l:3,hp:100,k:0,tg:0,cp:0,ts:Date.now(),vi:0,lh:null});
function lobby(R){io.to(R.code).emit('lobby',{code:R.code,host:R.host,list:Object.values(R.players).map(p=>({n:p.n,host:p.id===R.host}))})}
function finish(R,w){
  if(R.state!=='playing')return;R.state='over';
  io.to(R.code).emit('winner',{id:w?w.id:null,n:w?w.n:'Nobody',time:Math.round((Date.now()-R.t0)/1000),k:w?w.k:0});
  setTimeout(()=>{R.state='lobby';for(const p of Object.values(R.players))Object.assign(p,fresh());lobby(R)},20000);
}
function checkEnd(R){
  if(R.state!=='playing')return;const all=Object.values(R.players),alive=all.filter(p=>p.l>0);
  if(all.length>=2&&alive.length<=1)finish(R,alive[0]||null);
}
io.on('connection',s=>{
  let R=null,P=null;
  s.on('join',d=>{
    if(R||!d)return;
    const code=String(d.r||'main').replace(/[^a-z0-9_-]/gi,'').slice(0,12)||'main';
    const r=rooms[code]||(rooms[code]={code,players:{},host:null,state:'lobby',t0:0});
    if(r.state!=='lobby')return s.emit('err','Match already in progress in room "'+code+'". Try another room.');
    if(Object.keys(r.players).length>=MAXP)return s.emit('err','Room is full (20 players).');
    R=r;P=Object.assign({id:s.id,n:String(d.n||'Hunter').slice(0,12),c:num(+d.c,0,0xffffff,0x2f80ed)},fresh());
    R.players[s.id]=P;if(!R.host)R.host=s.id;s.join(code);lobby(R);
  });
  s.on('start',()=>{
    if(!R||R.host!==s.id||R.state!=='lobby')return;
    if(Object.keys(R.players).length<2)return s.emit('msg','Need at least 2 players to start.');
    R.state='playing';R.t0=Date.now();for(const p of Object.values(R.players))Object.assign(p,fresh());
    io.to(R.code).emit('start',{});
  });
  s.on('s',d=>{ // position/state report (validated)
    if(!P||R.state!=='playing'||!d)return;
    const now=Date.now(),dt=Math.max(.02,(now-P.ts)/1000);P.ts=now;
    const x=num(+d.x,-75,75),z=num(+d.z,-75,75);
    if(Math.hypot(x-P.x,z-P.z)>90*dt+4){if(++P.vi>30)s.disconnect();return}
    P.x=x;P.z=z;P.y=num(+d.y,0,20);P.h=num(+d.h,-100,100);P.v=d.v===1?1:d.v===2?2:0;
    P.sp=num(+d.sp,-70,70);P.at=d.at?1:0;P.hp=num(+d.hp,0,100,100);
    P.l=Math.min(P.l,num(Math.round(+d.l),0,5,P.l)); // client may only lower lives; server grants rewards
    checkEnd(R);
  });
  s.on('g',()=>{ // treasure collected (rate limited, capped per stage)
    if(!P||R.state!=='playing')return;const now=Date.now();
    if(now-P.tg<150||P.g>=T[P.st])return;P.tg=now;P.g++;
  });
  s.on('stg',()=>{ // stage complete: only if server-counted treasures are enough
    if(!P||R.state!=='playing'||P.st>=9||P.g<T[P.st])return;
    P.st++;P.g=0;P.l=Math.min(5,P.l+1);P.x=P.z=0;P.ts=Date.now();
  });
  s.on('vault',()=>{
    if(!P||R.state!=='playing')return;
    if(P.st===9&&P.g>=T[9]&&Date.now()-R.t0>120000)finish(R,P);else s.emit('denied');
  });
  s.on('p',()=>{ // punch: server decides who is hit
    if(!P||R.state!=='playing')return;const now=Date.now();
    if(now-P.cp<350||P.v)return;P.cp=now;let b=null,bd=3.8;
    for(const q of Object.values(R.players)){
      if(q===P||q.l<=0||q.st!==P.st)continue;
      const d=Math.hypot(q.x-P.x,q.z-P.z);if(d<bd){bd=d;b=q}
    }
    if(b){b.lh={by:P.id,t:now};io.to(b.id).emit('hit',{d:34,by:P.id})}
  });
  s.on('d',()=>{if(!P)return;const k=P.lh&&R.players[P.lh.by];if(k&&Date.now()-P.lh.t<8000)k.k++;P.lh=null});
  s.on('tp',()=>{if(P){P.x=P.z=0;P.ts=Date.now()}});
  s.on('disconnect',()=>{
    if(!R||!P)return;delete R.players[s.id];
    const a=Object.values(R.players);
    if(R.host===s.id)R.host=a[0]?a[0].id:null;
    if(R.state==='playing'){if(a.length===1)finish(R,a[0]);else checkEnd(R)}
    lobby(R);
  });
});
setInterval(()=>{
  for(const R of Object.values(rooms)){
    const a=Object.values(R.players);
    if(!a.length){delete rooms[R.code];continue}
    if(R.state!=='lobby')io.to(R.code).volatile.emit('snap',a.map(p=>({id:p.id,n:p.n,c:p.c,x:+p.x.toFixed(2),z:+p.z.toFixed(2),y:+p.y.toFixed(2),h:+p.h.toFixed(2),v:p.v,sp:+p.sp.toFixed(1),at:p.at,st:p.st,g:p.g,l:p.l,k:p.k,hp:p.hp})));
  }
},66);
srv.listen(process.env.PORT||3000,()=>console.log('Treasure Hunt server on :'+(process.env.PORT||3000)));
