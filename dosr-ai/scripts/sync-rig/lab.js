/* global __dirname */
// Fake phones and one fake cloud around the app's REAL sync code (SessionContext, AppDataContext, storage and
// the *Sync files). No network, no Supabase, no Sentry: every one of those modules is replaced below.
// App time runs 20x faster. SEED picks the timing: how long each request takes to reach the cloud and to come
// back, and each disk read and write. 0 = everything answers at once. See README.md.
process.on('uncaughtException',e=>{console.log('THROWN',(e.stack||String(e)).slice(0,700));process.exit(1)});
const path=require('path'),Module=require('module');
const ROOT=path.resolve(process.env.DOSR_ROOT||path.join(__dirname,'../..'));
require(path.join(ROOT,'node_modules/sucrase/register'));
// One React for the app and the test renderer: the app's own.
const load0=Module._load;
const REACT=/^react(\/jsx-(dev-)?runtime)?$/;
Module._load=function(req,...r){return load0.call(this,REACT.test(req)?require.resolve(path.join(ROOT,'node_modules',req)):req,...r)};
const React=require('react'),TR=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=false; globalThis.__DEV__=false;
const rT=setTimeout; const SPEED=20; const wait=(ms)=>new Promise(r=>rT(r,ms));
const rC=clearTimeout;
const SEED=Number(process.env.SEED||0);
const stream=(from)=>{let rs=(from*2654435761)>>>0;const next=()=>{rs=(rs+0x6d2b79f5)|0;let t=Math.imul(rs^(rs>>>15),1|rs);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296};for(let i=0;i<5;i++)next();return next};
const rnd=stream(SEED),steps=stream(SEED+500000); // timing, and fuzz.js's steps
const NET=SEED?2+rnd()*30:0,DISK=SEED?rnd()*8:0; // the slowest one-way trip and disk call, in real ms
// What the app is waiting on: requests, disk calls and its own timers up to 3 s (saves and pushes; retries are longer).
let busy=0,onItsWay=0; const timers=new Set(),saves=new Set(); // saves: storage.ts's 400 ms wait before a write
const onDisk=(f)=>during(async()=>{onItsWay++;try{return await f()}finally{onItsWay--}});
const during=async(f)=>{busy++;try{return await f()}finally{busy--}};
globalThis.setTimeout=(f,ms,...a)=>{const id=rT(()=>{timers.delete(id);saves.delete(id);f(...a)},(ms||0)/SPEED);if((ms||0)<=3000)timers.add(id);if(ms===400)saves.add(id);return id};
globalThis.clearTimeout=(id)=>{timers.delete(id);saves.delete(id);rC(id)};
/** Wait until the app has nothing left to do. A fixed wait asks too early on a busy computer. */
const settled=async()=>{let calm=0;for(const t0=Date.now();calm<8;){await wait(4);calm=busy||timers.size?0:calm+1;if(Date.now()-t0>30000)throw new Error(`never settled: ${busy} requests, ${timers.size} timers`)}};
const until=async(f,what)=>{for(const t0=Date.now();!f();){if(Date.now()-t0>30000)throw new Error('never happened: '+what);await wait(1)}};
const nets=new Set(); // phones that are on
const slow=()=>[...nets].some(n=>n.mode==='slow'||n.delay);
/** A test that sets its own request times waits exactly `ms`; the rest wait for calm too. */
const rest=async(ms)=>{await wait(ms);if(!slow())await settled()};
console.warn=()=>{};
// ── cloud
const HEX=new Proxy({},{get:(t,k)=>typeof k==='string'&&k!=='toJSON'?'#102030':undefined});
// Random like the live tables' uuid keys, so nothing can lean on their order.
const uuid=()=>'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g,()=>Math.floor(rnd()*16).toString(16));
// Postgres hands a jsonb value's keys back shortest first, whatever order they were sent in.
const jsonb=(v)=>Array.isArray(v)?v.map(jsonb):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort((a,b)=>a.length-b.length||(a<b?-1:1)).map(k=>[k,jsonb(v[k])])):v;
const stored=(row)=>Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(row))).map(([k,v])=>[k,jsonb(v)]));
const cloud=()=>({t:{},seq:1,cols0044:false,log:[]});
let C=cloud();
// 'anon' = the sign-in ran out while the app is on; 'empty' = signed in, but the server shows no rows.
const blind=(net)=>net.mode==='anon'||net.mode==='empty';
const mk=(net)=>{ // net: {mode:'ok'|'off'|'anon'|'slow'}
  const run=(q)=>during(async()=>{const r=await at(q);if(net.dropAfterWrite&&q.op!=='select'){net.dropAfterWrite=false;net.mode='off';return {data:null,error:{message:'Network request failed',code:''}}}if(!net.delay&&SEED)await wait(rnd()*NET);return r}); // the answer's trip back
  const at=async(q)=>{ if(net.mode==='lost'&&q.op!=='select'){ net.mode='ok'; await at(q); net.mode='lost'; return {data:null,error:{message:'Network request failed',code:''}} } if(net.failTable===q.table||(net.failSaves===q.table&&q.op!=='select')) return {data:null,error:{message:'net',code:''}};
    await wait(net.delay?net.delay(q):net.mode==='slow'?net.ms:1+rnd()*NET);
    if(net.mode==='off') return {data:null,error:{message:'Network request failed',code:''},count:null};
    const T=(C.t[q.table]??=[]);
    const vis=blind(net)?[]:T;
    const hit=vis.filter(r=>q.f.every(([k,op,v])=>op==='eq'?r[k]===v:op==='in'?v.map(String).includes(String(r[k])):op==='gt'?r[k]>v:op==='neq'?r[k]!==v:true));
    const newCols={stacks:['item_start','item_end','dose_steps'],user_settings:['deleted_ids']}[q.table]||[];
    const bad=(o)=>!C.cols0044&&newCols.some(c=>typeof o==='string'?o.split(/[ ,]+/).includes(c):c in o);
    if(q.op==='select'){ if(bad(q.cols||'')) return {data:null,error:{message:'no column',code:'42703'}};
      let rows=hit.map(r=>JSON.parse(JSON.stringify(r))); if(q.table==='stacks'&&C.cols0044) rows=rows.map(r=>({item_start:null,item_end:null,dose_steps:null,...r}));
      if(q.order) rows.sort((a,b)=>a[q.order]>b[q.order]?1:-1); const count=rows.length; if(q.limit) rows=rows.slice(0,q.limit);
      if(q.single) return {data:rows[0]??null,error:null}; return {data:rows,error:null,count}; }
    if(blind(net)) return {data:null,error:{message:'rls',code:'42501'}};
    if(q.op==='delete'){ C.t[q.table]=T.filter(r=>!hit.includes(r)); C.log.push(['delete',q.table,hit.length]); return {data:null,error:null}; }
    if(q.op==='update'){ hit.forEach(r=>Object.assign(r,stored(q.v))); C.log.push(['update',q.table,hit.length]); return {data:q.back?hit.map(r=>({...r})):null,error:null}; }
    for(const v of [].concat(q.v)){ if(bad(v)) return {data:null,error:{message:'no column',code:'PGRST204'}};
      const conf=(q.conflict||(q.op==='upsert'?(T.some(r=>'id' in v)&&v.id?'id':'user_id'):'')).split(',').filter(Boolean);
      const at=q.op==='upsert'&&T.find(r=>conf.every(k=>String(r[k])===String(v[k])));
      if(q.op==='insert'&&q.table==='progress_checkins'&&T.some(r=>r.user_id===v.user_id)) return {data:null,error:{message:'duplicate',code:'23505'}};
      if(at) Object.assign(at,stored(v)); else T.push({id:uuid(),created_at:new Date(1e12+C.seq++).toISOString(),...stored(v)}); }
    C.log.push([q.op,q.table,[].concat(q.v).length]); return {data:null,error:null};
  };
  const from=(table)=>{ const q={table,f:[],op:'select'}; const b={
    select(c){ if(q.op==='select') q.cols=c; else q.back=true; return b}, insert(v){q.op='insert';q.v=v;return b}, upsert(v,o){q.op='upsert';q.v=v;q.conflict=o?.onConflict;return b},
    update(v){q.op='update';q.v=v;return b}, delete(){q.op='delete';return b}, eq(k,v){q.f.push([k,'eq',v]);return b}, neq(k,v){q.f.push([k,'neq',v]);return b}, in(k,v){q.f.push([k,'in',v]);return b}, gt(k,v){q.f.push([k,'gt',v]);return b},
    is(){return b}, not(){return b}, order(k){q.order??=k;return b}, limit(n){q.limit=n;return b}, range(){return b}, maybeSingle(){q.single=1;return b}, single(){q.single=1;return b}, abortSignal(){return b},
    then(a,z){return run(q).then(a,z)} }; return b; };
  const rpc=(fn,p)=>during(async()=>{ await wait(net.delay?net.delay({op:'rpc'}):1+rnd()*NET); if(net.mode==='off') return {error:{message:'net',code:''}}; if(fn!=='note_deletes') return {data:null,error:null}; if(!C.cols0044) return {error:{message:'x',code:'PGRST202'}}; if(blind(net)) return {error:{code:'P0001'}};
    const u=(C.t.user_settings??=[]).find(r=>r.user_id===net.uid()); if(!u) return {data:false,error:null}; u.deleted_ids??={}; const l=(u.deleted_ids[p.p_list]??={}); p.p_add.forEach(i=>l[i]=1); p.p_clear.forEach(i=>delete l[i]); return {data:true,error:null}; });
  return {from,rpc};
};
// ── phone
let cur=null; // phone whose modules are loading
const anyStub=()=>new Proxy(function(){}, {get:(t,k)=>k==='__esModule'?true:k===Symbol.toPrimitive?()=>'' :anyStub(), apply:()=>anyStub()});
Module._load=function(req,parent,...r){
  if(REACT.test(req)) return load0.call(this,require.resolve(path.join(ROOT,'node_modules',req)),parent,...r);
  if(cur&&parent&&!parent.filename.includes('node_modules')&&!parent.filename.startsWith(__dirname)&&!req.includes('node_modules')&&parent.filename.startsWith(ROOT)){
    if(cur.stubs[req]) return cur.stubs[req];
    { const b='./'+req.replace(/^(\.\.\/)+lib\//,''); if(/^(\.\.\/)+lib\//.test(req)&&cur.stubs[b]) return cur.stubs[b]; }
    if(/components\//.test(req)||(/[\\/]components[\\/](?!ProgressCloudSync)/.test(parent.filename))) return cur.comp(req);
    if(!req.startsWith('.')) return anyStub();
    if(/\.(png|jpg|ttf|mp3|wav|glb)$/.test(req)) return 1;
  }
  return load0.call(this,req,parent,...r);
};
function phone(disk={}){
  const p={props:{},comp:(req)=>new Proxy({},{get:(t,k)=>{ if(k==='__esModule')return true; if(typeof k!=='string')return undefined; if(/^use/.test(k)) return ()=>new Proxy(()=>0,{get:(t,q)=>q===Symbol.toPrimitive?()=>'0':q==='colors'?{}:undefined}); if(/^[A-Z]/.test(k)&&!/^[A-Z_]+$/.test(k)) return (t[k]??=(pr)=>{p.props[k]=pr;return null}); if(k==='A') return HEX; return ()=>/Colou?r$|Close$/.test(k)?'#102030':HEX }}),disk,net:{mode:'ok',ms:0,uid:()=>p.uid},uid:'',authL:new Set(),appL:new Set()};
  const sess=()=>p.uid?{user:{id:p.uid,user_metadata:{},email_confirmed_at:'x'},access_token:'t'}:null;
  const AS={getItem:k=>onDisk(async()=>{await wait(1+rnd()*DISK);return k in disk?disk[k]:null}),setItem:async(k,v)=>{if(!p.dead)disk[k]=v},removeItem:async k=>{delete disk[k]},multiSet:kv=>onDisk(async()=>{await wait(1+rnd()*DISK);if(!p.dead)kv.forEach(([k,v])=>disk[k]=v)}),multiRemove:async ks=>ks.forEach(k=>delete disk[k]),multiGet:async ks=>ks.map(k=>[k,disk[k]??null]),getAllKeys:async()=>Object.keys(disk)};
    p.mkSupabase=()=>{const mine={...p.net};p.net=mine;nets.add(mine);const db=mk(mine);return {...db,auth:{updateUser:async()=>({data:{},error:null}),startAutoRefresh:async()=>{},stopAutoRefresh:async()=>{},getSession:async()=>{if(p.signInMs)await wait(p.signInMs);return {data:{session:mine.mode==='anon'?null:sess()}}},onAuthStateChange:(f)=>{p.authL.add(f);return{data:{subscription:{unsubscribe:()=>p.authL.delete(f)}}}},refreshSession:async()=>({data:{session:sess()}})},storage:{from:()=>({upload:async()=>({error:null}),createSignedUrl:async()=>({data:{signedUrl:'s'}}),getPublicUrl:()=>({data:{publicUrl:'x'}})})}}};
  let accent='violet',theme='dark';
  p.stubs={
    'expo-router':{useRouter:()=>({replace(){},push(){},back(){}}),useFocusEffect:(f)=>React.useEffect(()=>f(),[f]),usePathname:()=>'/onboarding',router:{}},
    './navigation':{enterApp:()=>{p.entered=(p.entered||0)+1},goTab:()=>{p.entered=(p.entered||0)+1}},'./useOnboardingPaywall':{useOnboardingPaywall:()=>({offer(){return false},openAfterPlan(){return false},firstLogSince:0})},'./RevenueCatContext':{useRevenueCat:()=>({paywallVisible:false,isPro:false,ready:true})},'./haptics':{haptic:anyStub()},'./sheetComing':{useSheetComing:()=>false},'./useFirstDosePaywall':{useFirstDosePaywall:()=>()=>{}},'./autoPaywall':{useAutoPaywallBudget:()=>[false,()=>{}]},
    '@react-native-async-storage/async-storage':{__esModule:true,default:AS},
    'react-native':new Proxy({AppState:{currentState:'active',addEventListener:(_,f)=>{p.appL.add(f);return{remove:()=>p.appL.delete(f)}}},Platform:{OS:'ios',select:o=>o.ios},View:'View',Text:'Text',Dimensions:{get:()=>({width:400,height:800})},Easing:anyStub(),Animated:anyStub(),StyleSheet:{create:x=>x,flatten:x=>x,hairlineWidth:1},Keyboard:{addListener:()=>({remove(){}}),dismiss(){}},BackHandler:{addEventListener:()=>({remove(){}})}},{get:(t,k)=>k in t?t[k]:k==='__esModule'?true:/^use/.test(String(k))?()=>({width:400,height:800}):/^[A-Z]/.test(String(k))?String(k):undefined}),
    'react-native-reanimated':(()=>{const chain=new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'':chain,apply:()=>chain,construct:()=>chain});return new Proxy({__esModule:true,default:{View:'AV',Text:'AT',ScrollView:'AS',createAnimatedComponent:x=>x},useReducedMotion:()=>true,useSharedValue:v=>React.useRef({value:v,get(){return this.value},set(){}}).current,useAnimatedStyle:()=>({}),withTiming:v=>v,withDelay:(a,v)=>v,runOnJS:f=>f},{get:(t,k)=>k in t?t[k]:chain})})(),
    'react-native-safe-area-context':{SafeAreaView:'SafeAreaView',useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})},'expo-image':{Image:'Image'},'expo-linear-gradient':{LinearGradient:'LG'},
    'expo-linking':{useURL:()=>null},'@sentry/react-native':{captureMessage(){} ,captureException(){}},
    './analytics':{identifyUser(){},track(){},firstOpen:async()=>false,setLogSource(){}},'./creatorCode':{settleCreatorCode:async()=>{}},'./pushToken':{usePushTokenSync(){}},
    './ThemeContext':{useTheme:()=>{const [a,sa]=React.useState(accent),[t,st]=React.useState(theme);return{accentKey:a,setAccentKey:v=>{accent=v;sa(v)},themeKey:t,setThemeKey:v=>{theme=v;st(v)},hydrated:true,colors:HEX}}},
    './authDeepLink':{createSessionFromUrl:async()=>{},urlHasAuthError:()=>false},
  };
  p.start=async(uid=p.uid)=>{ p.uid=uid; p.dead=false; p.stubs['./supabase']={supabase:p.mkSupabase()};
    for(const k of Object.keys(require.cache)) if(k.startsWith(ROOT)&&!k.startsWith(__dirname)&&!k.includes('node_modules')) delete require.cache[k];
    cur=p; const AD=require(path.join(ROOT,'lib/AppDataContext.tsx')),SC=require(path.join(ROOT,'lib/SessionContext.tsx')); p.st=require(path.join(ROOT,'lib/storage.ts')); const CI=require(path.join(ROOT,'lib/progress/checkins.ts')),PC=require(path.join(ROOT,'components/ProgressCloudSync.tsx')).ProgressCloudSync; cur=null;
    const Probe=()=>{p.d=Object.assign({},...['useAppData','useDoses','useStack','useBodyLogs','useGymSetup','useFoodSetup','useFoodLogs','useLiftSessions','useWaterCount','usePrefs'].map(k=>AD[k]()));p.s=SC.useSession();p.pr=AD.usePrefs();p.c=CI.useCheckIns();p.m=CI.useBodyMeasures();return null};
    p.tree=TR.create(React.createElement(AD.AppDataProvider,null,React.createElement(SC.SessionProvider,null,React.createElement(Probe),React.createElement(PC),p.screen?React.createElement(()=>{const S=p.S??=(()=>{cur=p;const m=require(path.join(ROOT,p.screen)).default;cur=null;return m})();return React.createElement(S)}):null)),{unstable_isConcurrent:true,onUncaughtError:(e)=>console.log('UNCAUGHT',e.stack.slice(0,900)),onCaughtError:(e)=>console.log('CAUGHT',e.message)});
    await rest(120); };
  /** The app is swiped away: requests on their way still land, their answers are lost. `flush` lets the last change reach the disk first. */
  p.kill=async(flush=true)=>{ if(flush) for(let calm=0;calm<4;){ await wait(4); calm=onItsWay||saves.size?0:calm+1; } p.dead=true; const old=p.net; nets.delete(old); p.net={...old}; old.mode='off'; p.tree.unmount(); p.authL.clear();p.appL.clear(); };
  p.auth=async(uid)=>{p.uid=uid;for(const f of [...p.authL])f(uid?'SIGNED_IN':'SIGNED_OUT',sess());await rest(150)};
  p.fore=async()=>{ const n=Date.now; Date.now=()=>n()+3600e3; for(const f of [...p.appL])f('background'); for(const f of [...p.appL])f('active'); Date.now=n; await rest(150)};
  p.sync=()=>rest(110);
  return p;
}
let failed=0,n=0; const is=(name,got,want)=>{n++;const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)failed++;console.log((ok?'ok   ':'FAIL ')+name+(ok?'':`  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`))};
const reset=(m)=>{C=cloud();C.cols0044=m;return C};
module.exports={phone,wait,settled,until,rnd:steps,SEED,is,reset,cloud:()=>C,done:(steps)=>{if(failed&&steps)console.log("steps: "+steps.join(" | "));console.log(`${n} checks, ${failed} failed (seed ${SEED})`);process.exit(failed?1:0)},ROOT};
