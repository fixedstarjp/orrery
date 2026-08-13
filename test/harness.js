/* index.html のスクリプトを Node で動かすための最小DOMスタブ。
   描画は捨てて、計算部分だけを検証する。 */
const fs = require('fs');

function mkCtx() {
  const noop = () => {};
  return new Proxy({
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: () => ({ width: 10 }),
  }, { get: (t, k) => (k in t ? t[k] : noop), set: () => true });
}

function mkEl(id) {
  const el = {
    id, style: {}, dataset: {}, textContent: '', innerHTML: '',
    clientWidth: 760, clientHeight: 400, width: 760, height: 400, value: '500',
    disabled: false,
    getContext: () => mkCtx(),
    setAttribute: noopRet, getAttribute: () => null,
    addEventListener: noopRet, removeEventListener: noopRet,
    setPointerCapture: noopRet, scrollIntoView: noopRet,
    querySelectorAll: () => [], querySelector: () => null,
    appendChild: noopRet, focus: noopRet,
  };
  return el;
}
function noopRet() {}

const els = {};
global.document = {
  getElementById: (id) => (els[id] || (els[id] = mkEl(id))),
  querySelectorAll: () => [],
  querySelector: () => null,
  addEventListener: noopRet,
  createElement: (t) => mkEl(t),
};
global.window = {
  innerHeight: 800, devicePixelRatio: 1,
  addEventListener: noopRet, matchMedia: () => ({ matches: false }),
};
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = () => 1;
const store = {};
global.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};
global.navigator = { userAgent: 'node' };

// index.html から <script> の中身をそのまま取り出して動かす。
// 比較用に別のHTMLを渡したいときは第1引数にパスを指定する。
const htmlPath = process.env.ORRERY_HTML || (__dirname + '/../index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) throw new Error('script が見つかりません: ' + htmlPath);
const src = m[1];
// 末尾の 'use strict' 下でも eval で同一スコープに展開したいので Function 経由にせず indirect eval
// 修正前のファイルにも使えるよう、無い識別子は undefined にしておく
const names = [
  'glon', 'geo', 'helio', 'moonEcl', 'jdNow', 'jdOf', 'jstParts', 'jstMidnightJD',
  'wrap180', 'refine', 'scanCross', 'fmtDur', 'fmtJST', 'signStr', 'SIGNS', 'JAN',
  'computeEventsAsync', 'applySpan', 'buildFortune', 'renderFortune', 'fortuneEvents',
  'fContrib', 'FB', 'FASP', 'SPANS',
];
(0, eval)(src + '\n;globalThis.__X = {'
  + names.map(n => `${n}:(typeof ${n}==='undefined'?undefined:${n})`).join(',') + '};'
  + 'globalThis.__setSign=function(v){FSIGN=v;};'
  + 'globalThis.__getDays=function(){return FDAYS;};'
  + 'globalThis.__setWin=function(a,b,s){JD1=a;JD2=b;spanSel=s;};'
  // "use strict" 下の eval なので var は globalThis に載らない。橋渡しを作る。
  + 'globalThis.__loop=function(t){loop(t);};'
  + 'globalThis.__kick=function(){kick();};'
  + 'globalThis.__st=function(o){if(o){for(var k in o){'
  + '  if(k==="geoMix")geoMix=o[k]; else if(k==="mode")mode=o[k];'
  + '  else if(k==="playing")playing=o[k]; else if(k==="rafId")rafId=o[k];}}'
  + ' return{geoMix:geoMix,mode:mode,playing:playing,rafId:rafId,jd:jd};};'
);
module.exports = globalThis.__X;
