// Two phones on one account: offline, closed, signed out, another account. With and without migration 0044.
const {phone,settled,is,reset,cloud,done}=require('./lab');
const dose=(id,c='A')=>({id,peptide:c,dose:'x',time:'08:00',date:'2026-12-20',site:''});
const names=p=>p.d.protocols.map(x=>x.name+':'+x.items.map(i=>i.compound+(i.startDate?'@'+i.startDate:'')).join('+')).sort().join(' ');
const ids=p=>p.d.doses.map(d=>d.id+d.peptide).sort().join(' ');
const cd=()=>(cloud().t.dose_logs||[]).map(r=>r.local_id+r.peptide).sort().join(' ');
const cs=()=>[...new Set((cloud().t.stacks||[]).map(r=>r.stack_name??r.name))].sort().join(' ');
const st=(id,name,items=[{compound:'A',dose:'x',freq:'Daily'}])=>({id,name,items});
(async()=>{
 for(const m of [true,false]){ const T=m?'[0044] ':'[no 0044] ';
  reset(m); const A=phone(); await A.start('u1'); is(T+'account data ready',A.s.accountDataReady,true);
  A.d.setDoses([dose(1),dose(2)]); A.d.setProtocols([st(1,'S1'),st(2,'S2')]); A.d.setWeights([{date:'2026-12-01',kg:80},{date:'2026-12-02',kg:81}]); A.d.setNickname('nick'); await A.sync();
  is(T+'uploaded',[cd(),cs(),(cloud().t.weight_entries||[]).length],['1A 2A','S1 S2',2]);
  const B=phone(); await B.start('u1'); await B.sync(); is(T+'B has it all',[ids(B),names(B),B.d.weights.length,B.d.nickname],['1A 2A','S1:A S2:A',2,'nick']);
  // offline delete + edit, killed
  A.net.mode='off'; A.d.setDoses(d=>d.filter(x=>x.id!==1).map(x=>({...x,peptide:'Z'}))); A.d.removeProtocol(1); A.d.setNickname('new'); A.d.setNutritionGoals(g=>({...g,cal:1234})); await A.kill(); A.net.mode='ok'; await A.start(); await A.sync();
  is(T+'1. stack + dose deleted offline stay deleted; 2. edit survives',[ids(A),names(A),A.d.nickname,A.d.nutritionGoals.cal],['2Z','S2:A','new',1234]);
  is(T+'and the cloud has it',[cd(),cs()],['2Z','S2']);
  await B.fore(); await B.sync(); is(T+'B after coming back',[ids(B),names(B)],m?['2Z','S2:A']:['1A 2Z','S1:A S2:A']);
  await A.fore(); await A.sync(); is(T+'A stays put',[ids(A),names(A)],m?['2Z','S2:A']:['1A 2Z','S1:A S2:A']);
  // weigh-ins
  A.d.setWeights(w=>w.filter(x=>x.date!=='2026-12-01')); await A.sync(); await B.fore(); await B.sync(); is(T+'weigh-in delete on B',B.d.weights.map(w=>w.date).sort(),m?['2026-12-02']:['2026-12-01','2026-12-02']);
  // both add
  A.d.addProtocol(st(7,'SA')); B.d.addProtocol(st(8,'SB')); A.d.setWeights(w=>[...w,{date:'2026-12-08',kg:1}]); B.d.setWeights(w=>[...w,{date:'2026-12-09',kg:2}]); await A.sync(); await settled(); await B.sync();
  is(T+'both added: the cloud has both',[/SA/.test(cs())&&/SB/.test(cs()),(cloud().t.weight_entries).filter(r=>r.entry_date>='2026-12-08').length],[true,2]);
  await A.fore(); await A.sync(); await B.fore(); await B.sync(); is(T+'both phones have both',[/SA.*SB/.test(names(A)),/SA.*SB/.test(names(B))],[true,true]);
  // edit on B offline vs delete on A
  B.net.mode='off'; B.d.setDoses(d=>d.map(x=>x.id===2?{...x,peptide:'B'}:x)); await settled(); A.d.setDoses(d=>d.filter(x=>x.id!==2)); await A.sync(); B.net.mode='ok'; await B.kill(); await B.start(); await B.sync(); is(T+'edited on B wins over delete on A',[/2B/.test(ids(B)),/2B/.test(cd())],[true,true]);
  // expired token: empty answers
  const before=ids(B)+names(B); const cb=cd()+cs(); B.net.mode='empty'; await B.kill(); await B.start(); await B.sync(); is(T+'empty answers wipe nothing',[ids(B)+names(B),cd()+cs()],[before,cb]); B.net.mode='ok';
  // sign out / other account / back
  A.net.mode='off'; A.d.addDose?.(dose(50)); A.d.setDoses(d=>[...d.filter(x=>x.id!==50),dose(50)]); A.d.removeProtocol(7); await settled(); await A.auth(''); is(T+'signed out shows none',ids(A),''); A.net.mode='ok'; await A.auth('u2'); await A.sync();
  is(T+'3. second account sees and sends nothing',[ids(A),names(A),(cloud().t.dose_logs||[]).filter(r=>r.user_id==='u2').length,(cloud().t.stacks||[]).filter(r=>r.user_id==='u2').length],['','',0,0]);
  await A.auth(''); await A.auth('u1'); await A.sync(); is(T+'3. back in: edit and delete still sent',[/50A/.test(cd()),/SA/.test(cs())],[true,false]);
  // item dates
  A.d.updateProtocol(2,{items:[{compound:'A',dose:'x',freq:'Daily',startDate:'2026-11-01',endDate:null,titration:'t'}]}); await A.sync(); const N=phone(); await N.start('u1'); await N.sync(); const s2=N.d.protocols.find(p=>p.id===2);
  is(T+'6. a new phone gets the dates',[s2.items[0].startDate??null,s2.items[0].titration??null],m?['2026-11-01','t']:[null,null]); is(T+'6. and the first keeps them',A.d.protocols.find(p=>p.id===2).items[0].startDate,'2026-11-01');
  if(!m){ cloud().cols0044=true; await A.kill(); await A.start(); await A.sync(); is('6. migration runs later: dates go up by themselves',cloud().t.stacks.some(r=>r.item_start==='2026-11-01'),true); const o=phone(); await o.start('u1'); await o.sync(); is('6. nothing doubled',names(o),names(A)); }
  for(const p of [A,B,N]) await p.kill();
 }
 done();
})();
