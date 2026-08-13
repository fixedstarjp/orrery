require('./harness.js');
let reqs=0;
global.requestAnimationFrame=()=>{reqs++;return 1;};
const st=globalThis.__st, loop=globalThis.__loop;
let fails=0;
const ok=(c,m)=>{console.log((c?'  ok   ':'  FAIL ')+m);if(!c)fails++;};

st({rafId:null,geoMix:0,mode:'helio',playing:false});
reqs=0; loop(performance.now());
ok(reqs===0 && st().rafId===null,'動きが無ければ次のフレームを要求しない');

st({mode:'geo',geoMix:0,rafId:1});
let t=performance.now(), n=0;
while(st().rafId!==null && n<600){ t+=16.7; loop(t); n++; }
ok(st().rafId===null,`遷移後に自動で止まる（${n}フレーム）`);
ok(Math.abs(st().geoMix-1)<1e-9,`geoMix が 1 に収束（${st().geoMix}）`);
ok(n>10&&n<200,`遷移が0.2〜3秒相当（${n}フレーム）`);

st({playing:true,rafId:1}); reqs=0;
for(let i=0;i<20;i++){t+=16.7;loop(t);}
ok(reqs===20,'再生中は毎フレーム要求する');

st({playing:false,rafId:1});
loop(t+16.7);
ok(st().rafId===null,'再生を止めたら次のフレームで停止する');

// 停止中に kick しても二重に回らない
st({rafId:null,mode:'geo',geoMix:1,playing:false}); reqs=0;
globalThis.__kick(); globalThis.__kick(); globalThis.__kick();
ok(reqs===1,'kick を連打してもフレーム要求は1つだけ');

console.log(fails?`\n*** ${fails} 件 失敗 ***`:'\nループ制御 OK');
process.exit(fails?1:0);
