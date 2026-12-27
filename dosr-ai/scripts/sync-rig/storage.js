// lib/storage.ts: switching accounts, and changes made before a saved list is read.
const {phone,wait,is,reset,done}=require('./lab');const React=require('react'),TR=require('react-test-renderer');
(async()=>{ reset(true);
 const p=phone({'dosr_n:a':'null','dosr_n:b':'null','dosr_l:a':'[1,2]','dosr_l:b':'[9]'}); await p.start('');
 const H=p.st; let h,set; const X=({k,b})=>{[,set,h]=H.usePersistentState(b+':'+k,b==='l'?[]:null);return null};
 const T=TR.create(React.createElement(X,{k:'a',b:'n'}),{unstable_isConcurrent:true}); await wait(60); await H.readPersistentValue('n:b',null);
 T.update(React.createElement(X,{k:'b',b:'n'})); await wait(60); is('4. switching to an already-read account reports loaded',h,true);
 await H.readPersistentValue('l:b',[]); const T2=TR.create(React.createElement(X,{k:'a',b:'l'}),{unstable_isConcurrent:true}); 
 await wait(0); for(let i=0;i<50&&!set;i++)await wait(0);
 T2.unmount(); await wait(20);
 for(const k of Object.keys(require.cache)) if(k.endsWith('storage.ts')) void 0;
 // a change made before the saved list was read
 p.disk['dosr_m:a']='[1,2]'; let mv,mh; const Y=()=>{const [a,s,b]=H.usePersistentState('m:a',[]);mv=a;mh=b;React.useEffect(()=>{s(x=>[...x,3])},[s]);return null}; TR.create(React.createElement(Y),{unstable_isConcurrent:true}); await wait(120);
 is('a change made before the list loads is added to it, on screen',[mv,mh],[[1,2,3],true]); is('and on disk',p.disk['dosr_m:a'],'[1,2,3]');
 p.disk['dosr_w:a']='[1,2]'; let wv; const Z=()=>{const [a,s]=H.usePersistentState('w:a',[]);wv=a;React.useEffect(()=>{s([7])},[s]);return null}; TR.create(React.createElement(Z),{unstable_isConcurrent:true}); await wait(120); is('a whole new value before load still wins',[wv,p.disk['dosr_w:a']],[[7],'[7]']);
 let sv; const W=({k})=>{const [a,s]=H.usePersistentState('q:'+k,[]);sv=[a,s];return null}; p.disk['dosr_q:a']='[1]';p.disk['dosr_q:b']='[2]'; const Q=TR.create(React.createElement(W,{k:'a'}),{unstable_isConcurrent:true}); await wait(60); Q.update(React.createElement(W,{k:'b'})); await wait(0); sv[1](x=>[...x,5]); await wait(120); is('switching account mid-change never mixes the lists',[p.disk['dosr_q:a'],p.disk['dosr_q:b'],sv[0]],['[1]','[2,5]',[2,5]]);
 await p.kill(); done();
})();
