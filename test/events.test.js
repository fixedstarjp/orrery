const X = require('./harness.js');
const { glon, wrap180, jdNow, jstParts, jstMidnightJD, refine, SIGNS } = X;
const f = (j) => { const t = jstParts(j); return `${t.Y}-${String(t.M).padStart(2,'0')}-${String(t.D).padStart(2,'0')} ${String(t.h).padStart(2,'0')}:${String(t.m).padStart(2,'0')}`; };
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };

console.log('\n=== 1. アスペクト検出（±両方向） ===');
// 太陽-土星の離角は会合周期(約378日)で0→360を一周する。
// 一周ぶん見れば、8つの離角(0/±60/±90/±120/180)がそれぞれ最低1回は通過されるはず。
// 修正前は負の3つが常に0だった。
{
  const a = jstMidnightJD(jdNow()), b = a + 400, st = 0.25;
  const count = {};
  const TGT = [0, 60, 90, 120, 180, -60, -90, -120];
  TGT.forEach(x => count[x] = 0);
  let pv = wrap180(glon('Sun', a) - glon('Saturn', a));
  for (let t = a + st; t <= b; t += st) {
    const c = wrap180(glon('Sun', t) - glon('Saturn', t));
    for (const ang of TGT) {
      const u = wrap180(pv - ang), v = wrap180(c - ang);
      if (u * v < 0 && Math.abs(u) < 8) count[ang]++;
    }
    pv = c;
  }
  console.log('  400日間の太陽-土星（離角ごとの通過回数）:', JSON.stringify(count));
  TGT.forEach(x => ok(count[x] >= 1, `離角 ${x}° を検出`));
  ok(count[-60] + count[-90] + count[-120] >= 3, '負の向きのセクスタイル/スクエア/トラインを拾う（修正前は0）');
}

console.log('\n=== 2. イベント計算（4週）が完走するか ===');
{
  const NOW = jdNow(), JD1 = jstMidnightJD(NOW), JD2 = JD1 + 28;
  globalThis.__setWin(JD1, JD2, 0);
  const t0 = Date.now();
  X.computeEventsAsync((ev) => {
    console.log(`  ${ev.length}件 / ${Date.now() - t0}ms`);
    const by = {};
    ev.forEach(e => by[e.cat] = (by[e.cat] || 0) + 1);
    console.log('  内訳:', JSON.stringify(by));
    ok(ev.length > 0, 'イベントが出る');
    ok(!!by.void, 'ボイドタイムが出る');
    ok(ev.every(e => e.jd >= JD1 - 1e-6 && e.jd <= JD2 + 1e-6), '全イベントが期間内');
    ok(ev.every((e, i) => i === 0 || ev[i - 1].jd <= e.jd), '時刻順に並んでいる');

    console.log('\n  --- ボイドタイム ---');
    const voids = ev.filter(e => e.cat === 'void');
    voids.forEach(v => console.log(`   ${f(v.jd)} → ${f(v.endjd)}  ${((v.endjd - v.jd) * 24).toFixed(2)}h  ${v.label}`));
    ok(voids.length >= 8 && voids.length <= 14, `28日で8〜14回（実際 ${voids.length}）`);
    ok(voids.every(v => v.endjd > v.jd), '終了が開始より後');
    ok(voids.every(v => (v.endjd - v.jd) < 2.2), '2.2日を超える異常な区間が無い');
    // ボイド区間の内側でアスペクトが成立していないか、離角の符号反転で直接確かめる。
    // 区間の開始そのものが最後のアスペクトなので、頭の5分は除いて数える。
    const VB = ['Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
    const MARGIN = 5 / 1440;
    let bad = 0, boundary = 0;
    voids.forEach(v => {
      const n = 300, a0 = v.jd + MARGIN, a1 = v.endjd;
      for (const k of VB) for (const ang of [0, 60, 90, 120, 180, -60, -90, -120]) {
        let pv = wrap180(glon('Moon', a0) - glon(k, a0) - ang);
        for (let i = 1; i <= n; i++) {
          const t = a0 + (a1 - a0) * i / n;
          const c = wrap180(glon('Moon', t) - glon(k, t) - ang);
          if (pv * c < 0 && Math.abs(pv) < 5) {
            bad++;
            console.log(`   区間内でアスペクト: ${f(v.jd)}→${f(v.endjd)} 月-${k} ${ang}° @ ${f(t)}`);
          }
          pv = c;
        }
      }
      // 開始時刻には本当にアスペクトが成立しているか
      let hit = false;
      for (const k of VB) for (const ang of [0, 60, 90, 120, 180, -60, -90, -120])
        if (Math.abs(wrap180(glon('Moon', v.jd) - glon(k, v.jd) - ang)) < 1e-4) hit = true;
      if (hit) boundary++;
    });
    ok(bad === 0, `ボイド区間の内側にアスペクトが無い（検出 ${bad}）`);
    ok(boundary === voids.length, `全区間の開始時刻がアスペクト成立の瞬間（${boundary}/${voids.length}）`);
    // 終了時刻はサイン境界ちょうどか
    // 境界の手前(29.999…)と直後(0.000…)の両方を許す
    const toBound = (lon) => { const m = ((lon % 30) + 30) % 30; return Math.min(m, 30 - m); };
    ok(voids.every(v => toBound(glon('Moon', v.endjd)) < 1e-3),
      '全区間の終了時刻がサイン境界ちょうど');

    console.log('\n  --- シャドウ / 留 ---');
    ev.filter(e => e.cat === 'shadow' || e.cat === 'station')
      .forEach(e => console.log(`   ${f(e.jd)}  ${e.label}  ${e.detail}`));

    console.log('\n  --- 月相・食 ---');
    ev.filter(e => e.cat === 'moon' || e.cat === 'eclipse')
      .forEach(e => console.log(`   ${f(e.jd)}  ${e.label}  ${e.detail}`));

    step3();
  }, () => {});
}

function step3() {
  console.log('\n=== 3. シャドウ期間の順序（水星・1年で確認） ===');
  const NOW = jdNow(), JD1 = jstMidnightJD(NOW), JD2 = JD1 + 400;
  const k = 'Mercury';
  const vf = (x) => wrap180(glon(k, x + 0.5) - glon(k, x - 0.5));
  const sts = [];
  let pv = vf(JD1);
  for (let t = JD1 + 0.5; t <= JD2; t += 0.5) {
    const c = vf(t);
    if (pv * c < 0) sts.push({ t: refine(vf, t - 0.5, t), retro: c < 0 });
    pv = c;
  }
  let checked = 0;
  for (let z = 0; z < sts.length - 1; z++) {
    if (!sts[z].retro || sts[z + 1].retro) continue;
    const tr = sts[z].t, td = sts[z + 1].t;
    const Lr = glon(k, tr), Ld = glon(k, td);
    const pre = X.scanCross((x) => wrap180(glon(k, x) - Ld), tr, tr - 58, 1);
    const post = X.scanCross((x) => wrap180(glon(k, x) - Lr), td, td + 58, 1);
    console.log(`   入 ${f(pre)} → 逆行 ${f(tr)} → 順行 ${f(td)} → 抜 ${f(post)}  (逆行 ${(td - tr).toFixed(1)}日 / シャドウ全体 ${(post - pre).toFixed(1)}日)`);
    ok(pre < tr && tr < td && td < post, '  入 < 逆行開始 < 順行開始 < 抜 の順');
    ok(Math.abs(glon(k, pre) - Ld) < 0.01, '  シャドウ入りの黄経が逆行終了点と一致');
    ok(Math.abs(glon(k, post) - Lr) < 0.01, '  シャドウ抜けの黄経が逆行開始点と一致');
    ok((td - tr) > 18 && (td - tr) < 26, `  水星の逆行が18〜26日（実際 ${(td - tr).toFixed(1)}）`);
    checked++;
  }
  ok(checked >= 2, `400日で逆行が2回以上（実際 ${checked}）`);
  step4();
}

function step4() {
  console.log('\n=== 4. 運勢の指数 ===');
  let allRows = 0;
  for (let s = 0; s < 12; s++) {
    globalThis.__setSign(s);
    X.buildFortune();
    const D = globalThis.__getDays();
    if (s === 4) {
      console.log(`  ${SIGNS[s][0]}座（基準 ${D.base}°）:`);
      D.list.forEach(d => {
        const t = jstParts(d.jd);
        const top = d.rows.slice(0, 2).map(r => `${X.JAN[r.k]}${r.asp}${r.delta.toFixed(1)}°(${r.c.toFixed(2)})`).join(' ');
        console.log(`   ${t.M}/${String(t.D).padStart(2,'0')} ${String(d.idx).padStart(4)}  月:${SIGNS[d.moonSign][0]}  ${top}`);
      });
      console.log('  14日の出来事:');
      D.ev.forEach(e => console.log(`   ${f(e.jd)}  ${e.txt}`));
    }
    ok(D.list.length === 14, `${SIGNS[s][0]}座: 14日ぶん`);
    ok(D.list.every(d => d.idx >= -100 && d.idx <= 100), `${SIGNS[s][0]}座: 指数が±100以内`);
    ok(D.list.every(d => Number.isFinite(d.idx)), `${SIGNS[s][0]}座: NaNが無い`);
    allRows += D.list.reduce((a, d) => a + d.rows.length, 0);
  }
  ok(allRows > 100, `12星座で内訳が十分に出る（${allRows}行）`);

  // オーブの縁でゼロ、正確な角度で最大になっているか
  console.log('\n=== 5. 寄与の減衰 ===');
  const b = X.FB.find(x => x.k === 'Jupiter');
  const base = 100;
  const exact = X.fContrib(base + 120, base, b);
  const edge = X.fContrib(base + 120 + b.orb - 0.001, base, b);
  const out = X.fContrib(base + 120 + b.orb + 0.5, base, b);
  const mirror = X.fContrib(base - 120, base, b);
  console.log(`   正確:${exact.c.toFixed(3)}  縁:${edge.c.toFixed(4)}  外:${out}  反対回り:${mirror.c.toFixed(3)}`);
  ok(Math.abs(exact.c - b.w) < 1e-9, '正確なトラインで重みそのもの');
  ok(Math.abs(edge.c) < 0.01, 'オーブの縁でほぼゼロ');
  ok(out === null, 'オーブの外では寄与なし');
  ok(Math.abs(mirror.c - exact.c) < 1e-9, '±どちらの120°でも同じ');

  console.log('\n=== 6. fmtDur ===');
  console.log('   ', X.fmtDur(0.5), '/', X.fmtDur(3.75), '/', X.fmtDur(25.02), '/', X.fmtDur(1.999));
  ok(X.fmtDur(3.75) === '3時間45分', '3.75h → 3時間45分');
  ok(X.fmtDur(0.5) === '30分', '0.5h → 30分');

  console.log(fails ? `\n*** ${fails} 件 失敗 ***` : '\n全部通りました');
  process.exit(fails ? 1 : 0);
}
