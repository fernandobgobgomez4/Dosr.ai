/* global __dirname */
// The real pushLane.ts alone, with a stub syncHealth and hand-driven answers. Counts sends to catch a loop.
const Module=require('module'),path=require('path');const ROOT=process.env.DOSR_ROOT||path.join(__dirname,'../..');require(path.join(ROOT,'node_modules/sucrase/register'));
const rT=setTimeout;globalThis.setTimeout=(f,ms)=>rT(f,ms/1000);const w=ms=>new Promise(r=>rT(r,ms));
let gen=1,onBump=()=>{};const load=Module._load;Module._load=function(q,...a){return q==='./supabase'?{supabase:{auth:{getSession:async()=>({data:{session:{}}})}}}:q==='./syncHealth'?{syncGen:()=>gen,noteSync(){},bumpPush:t=>onBump(t)}:load.call(this,q,...a)};
const {runPush}=require(path.join(ROOT,'lib/pushLane.ts'));
let bad=0;const is=(n,g,x)=>{const ok=JSON.stringify(g)===JSON.stringify(x);if(!ok)bad++;console.log(ok?'ok  ':'FAIL',n,ok?'':JSON.stringify(g))};
const mk=tag=>{const s={sent:[],settled:0,dirty:true};const go=()=>{if(!s.dirty)return;runPush(tag,()=>()=>new Promise(r=>s.sent.push(r)),()=>{s.settled++;s.dirty=false})};s.go=go;s.bump=()=>rT(go,1);return s};
(async()=>{const by={};onBump=t=>by[t].bump();
 let s=by.a=mk('a');s.go();await w(10);s.sent[0](true);await w(20);is('plain: 1 send, settled',[s.sent.length,s.settled],[1,1]);
 s=by.b=mk('b');s.go();await w(10);await w(130);s.go();await w(10);s.sent[0](true);await w(20);is('late answer while 2 is out: 2 not settled yet',s.settled,0);s.sent[1](true);await w(20);is('one more send',s.sent.length,3);s.sent[2](true);await w(50);is('then settled and quiet',[s.sent.length,s.settled],[3,1]);
 s=by.c=mk('c');s.go();await w(10);await w(130);s.go();await w(10);s.sent[1](true);await w(60);is('never answers: no resend loop while it is out',s.sent.length,2);s.sent[0](false);await w(20);s.sent[2]?.(true);await w(50);is('answers at last: one more, settled',[s.sent.length,s.settled],[3,1]);
 s=by.d=mk('d');s.go();await w(10);await w(130);s.go();await w(10);await w(130);s.go();await w(10);s.sent[0](true);await w(20);s.sent[2](true);await w(20);const mid=s.sent.length;s.sent[1](true);await w(20);let k=3;for(let r=0;r<20;r++){while(k<s.sent.length)s.sent[k++](true);await w(8)}is("two hung: settles once, then quiet",[mid,s.settled,s.sent.length],[4,1,5]);
 s=by.e=mk('e');s.go();await w(10);await w(130);s.go();await w(10);s.sent[0](true);await w(20);s.sent[1](false);await w(40);is('unclean and failed: leaves it to the backoff or one resend',s.sent.length<=3,true);
 s=by.f=mk('f');s.go();await w(10);await w(130);s.go();await w(10);gen++;s.sent[0](true);s.sent[1](true);await w(40);is('account switched: nothing settles or resends',[s.settled,s.sent.length],[0,2]);
 s=by.progressPhotos=mk('progressPhotos');s.go();await w(10);await w(300);is('photos not capped at 90 s',s.sent.length,1);s.sent[0](true);await w(20);is('photos settle',s.settled,1);
 console.log(bad+' failed');process.exit(bad?1:0)})();
