// Pushes of one table that overlap, hang or answer late (lib/pushLane.ts). These set their own request times.
const {phone,wait,is,reset,cloud,done}=require('./lab');
const parts=[];
{ const dose=(id)=>({id,peptide:'A',dose:'x',time:'08:00',date:'2026-12-20'});
const it=(...c)=>c.map(x=>({compound:x,dose:'x',freq:'Daily'}));
const names=p=>p.d.protocols.map(x=>x.name+':'+x.items.map(i=>i.compound).join('+')).sort().join(' ');
const rows=()=>(cloud().t.stacks||[]).map(r=>r.stack_name+':'+r.compound_name).sort().join(' ');
const cd=()=>(cloud().t.dose_logs||[]).map(r=>r.local_id).join(' ');
parts.push(async()=>{ reset(true); const A=phone(); await A.start('u'); A.d.setDoses([dose(1)]); A.d.setProtocols([{id:1,name:'S1',items:it('A','B')}]); await A.sync(); await A.sync();
 // 1. one stalled upsert, delete overtakes it
 let first=true; A.net.delay=q=>q.table==='dose_logs'&&q.op==='upsert'&&first?(first=false,400):2;
 A.d.setDoses(d=>[...d,dose(2)]); await wait(170); A.d.setDoses(d=>d.filter(x=>x.id!==2)); await wait(700); A.net.delay=null;
 console.log('dose rows in cloud after settle:',cd()); await A.fore(); await A.sync();
 is('stalled add, then delete: dose 2 stays deleted',A.d.doses.map(d=>d.id).join(' '),'1');
 // 2. uniform slow line (2.5 s a request): add a compound, then take it off
 A.net.delay=()=>125;
 A.d.updateProtocol(1,{items:it('A','B','C')}); await wait(130); A.d.updateProtocol(1,{items:it('A','B')}); await wait(1500); A.net.delay=null;
 console.log('stack rows:',rows()); await A.fore(); await A.sync(); is('slow line: C stays off',names(A),'S1:A+B');
 // 3. same, whole stack added then deleted, insert stalled
 first=true; A.net.delay=q=>q.table==='stacks'&&q.op==='insert'&&first?(first=false,400):2;
 A.d.addProtocol({id:9,name:'S9',items:it('X')}); await wait(170); A.d.removeProtocol(9); await wait(700); A.net.delay=null; await A.fore(); await A.sync(); is('stalled stack add, then delete: stays deleted',/S9/.test(names(A)),false);
 // 4. one table failing only on first read, others fine: does it retry while open?
 const B=phone(); B.net.failTable='dose_logs'; await B.start('u'); await B.sync(); B.net.failTable=null; await wait(4000); console.log('B open 80 s after only doses failed its first read, doses:',B.d.doses.length);
 await A.kill(); await B.kill();
}); }
{ const names=p=>p.d.protocols.map(x=>x.name+':'+x.items.map(i=>i.compound).join('+')).sort().join(' ');
parts.push(async()=>{ reset(true); const A=phone(); await A.start('u'); A.d.setNickname('v1'); await A.sync(); await A.sync();
 // older profile push lands first but its answer comes after the newer one's; then put back to the older value
 let n=0; A.net.delay=()=>2;

 A.d.setNickname('v2'); A.net.delay=q=>q.table==='profiles'&&q.op==='upsert'&&n++===0?300:2; await wait(170); A.d.setNickname('v3'); await wait(700);
 console.log('single value, stalled older push: phone',A.d.nickname,'cloud',cloud().t.profiles[0].nickname);
 A.net.delay=null; await wait(600); console.log('later: cloud',cloud().t.profiles[0].nickname); await A.kill(); await A.start(); await A.sync(); is('single value: newest survives relaunch',A.d.nickname,'v3');
 // held stack, switch accounts before it is placed
 const held=JSON.stringify({id:Date.now(),name:'Stack 1',items:[{compound:'H',dose:'',freq:''}],joined:true});
 const p=phone({'dosr_setupStack:h1':held}); p.net.mode='off'; await p.start('h1'); await p.auth('h2'); p.net.mode='ok'; await p.fore(); await p.sync(); is('held stack never lands on another account',names(p),''); await p.auth('h1'); await p.sync(); await p.sync(); is('and lands once on its own',[names(p),(cloud().t.stacks||[]).filter(r=>r.stack_name==='Stack 1').map(r=>r.user_id).join()],['Stack 1:H','h1']);
 await p.auth('h2'); await p.auth('h1'); await p.sync(); is('not twice',names(p),'Stack 1:H');
 // retry load when offline, open 10 min
 const o=phone(); o.net.mode='off'; let c=0; o.net.delay=()=>{c++;return 1}; await o.start('z'); const c0=c; await wait(30000); console.log('requests in 10 min offline after the first read:',c-c0); 
 await A.kill(); await p.kill(); await o.kill();
}); }
{ const dose=(id,c='A')=>({id,peptide:c,dose:'x',date:'2026-12-20'});
const cd=()=>(cloud().t.dose_logs||[]).map(r=>r.local_id+r.peptide).sort().join(' ');
parts.push(async()=>{reset(true);const A=phone();await A.start('u');A.d.setDoses([dose(1)]);await A.sync();await A.sync();let f=true;
A.net.delay=q=>q.table==='dose_logs'&&q.op==='upsert'&&f?(f=false,7000):1; A.d.setDoses(d=>[...d.map(x=>dose(1,'B')),dose(2)]); await wait(170); A.d.setDoses([dose(1,'C')]); await wait(6300); is('a push that hangs gives up its place, the newest goes',cd(),'1C'); is('but its rows stay marked',/"doses":\["?\w/.test(JSON.stringify(JSON.parse(A.disk['dosr_syncEdits:u']).maybe)),true);
await wait(2000); is('it lands late: the newest is sent again',cd(),'1C'); await A.fore(); await A.sync(); is('and the phone agrees',A.d.doses.map(d=>d.id+d.peptide),['1C']); const n=cloud().log.length; await wait(2500); is('then quiet',cloud().log.length-n,0); await A.kill();
}); }
{ const dose=(id,c='A')=>({id,peptide:c,dose:'x',time:'08:00',date:'2026-12-20'});
const cd=()=>(cloud().t.dose_logs||[]).map(r=>r.local_id+r.peptide).sort().join(' ');
parts.push(async()=>{reset(true);const A=phone();await A.start('u');A.d.setDoses([dose(1),dose(5)]);A.d.setNickname('v1');await A.sync();await A.sync();
let n=0;const t0=Date.now();const log=(...a)=>console.log(Date.now()-t0,...a);
A.net.delay=q=>{ if(q.table!=='dose_logs')return 1; if(q.op==='upsert'){n++; if(n===1)return 5150; log('upsert',n);return 5;} if(q.op==='delete'){log('delete of push 2 starts');return 900} return 1;};
A.d.setDoses([dose(1,'B'),dose(5),dose(2)]); await wait(170); A.d.setDoses([dose(1,'C')]);
await wait(9000); A.net.delay=null; await wait(2500); console.log('phone 1C, cloud:',cd()); await A.fore(); await A.sync(); is('phone after refresh',A.d.doses.map(d=>d.id+d.peptide).sort().join(' '),'1C'); await A.kill();
}); }
// The sign-in check is slow (a token refresh on a weak line), and a change is put back while it runs.
parts.push(async()=>{
  const dose=(v)=>({id:1,peptide:v,dose:'x',time:'08:00',date:'2026-12-20'});
  const values={
    chatter:{set:(p,v)=>p.d.setMascotChatter(v),old:true,mid:false,here:p=>p.d.mascotChatter,there:()=>cloud().t.user_settings[0].mascot_chatter},
    units:{set:(p,v)=>p.d.setUnitSystem(v),old:'imperial',mid:'metric',here:p=>p.d.unitSystem,there:()=>cloud().t.user_settings[0].unit_system},
    nickname:{set:(p,v)=>p.d.setNickname(v),old:'n1',mid:'n2',here:p=>p.d.nickname,there:()=>cloud().t.profiles[0].nickname},
    dose:{set:(p,v)=>p.d.setDoses([dose(v)]),old:'A',mid:'B',here:p=>p.d.doses[0]?.peptide,there:()=>cloud().t.dose_logs[0].peptide},
  };
  for(const [name,x] of Object.entries(values)){
    reset(true);const A=phone();await A.start('u');x.set(A,x.old);await A.sync();
    A.signInMs=400;x.set(A,x.mid);await wait(160);x.set(A,x.old);await wait(1500);A.signInMs=0;await A.sync();
    const there=x.there();await A.kill();await A.start('u');await A.sync();
    is(name+': put back during a slow sign-in check',[there,x.here(A)],[x.old,x.old]);await A.kill();
  }
});
(async()=>{for(const p of parts)await p();done()})();
