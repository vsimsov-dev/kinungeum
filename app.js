(async function () {
  const { ageMonths, percentile, valueAt } = window.Growth;
  const $ = s => document.querySelector(s);
  const app = $('#app'), dlg = $('#dlg');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const ageText = m => `${Math.floor(m / 12)}세 ${m % 12}개월`;
  const KIND = { height: { key: 'h', label: '키', unit: 'cm' }, weight: { key: 'w', label: '몸무게', unit: 'kg' } };
  let store, realStore, children = [], childId = localStorage.getItem('childId'), kind = 'height', recent = localStorage.getItem('range') === 'recent';
  let page = 'growth', teethKind = 'baby', shedOrder = false; // 'growth' | 'teeth', 'baby' | 'perm'
  let zoom = null; // 그래프를 드래그해 고른 구간 [시작 개월, 끝 개월]

  const fail = e => alert('문제가 생겼어요: ' + (e.message || e));
  const run = async fn => { try { await fn(); await refresh(); } catch (e) { fail(e); } };

  function modal(html, onSubmit) {
    dlg.innerHTML = `<form method="dialog">${html}</form>`;
    const f = dlg.querySelector('form');
    f.querySelectorAll('[data-close]').forEach(b => b.onclick = () => dlg.close());
    f.onsubmit = e => { e.preventDefault(); onSubmit && onSubmit(Object.fromEntries(new FormData(f)), e.submitter); };
    dlg.showModal();
    return f;
  }

  function childForm(c = {}) {
    const f = modal(`<h2>${c.id ? '아이 정보 수정' : '아이 추가'}</h2>
      <label>이름<input name="name" required maxlength="20" value="${esc(c.name || '')}"></label>
      <label>성별<select name="sex" required><option value="">선택</option><option value="1">남자</option><option value="2">여자</option></select></label>
      <label>생년월일<input type="date" name="birth" required max="${today()}" value="${c.birth || ''}"></label>
      <div class="actions">${c.id ? '<button type="button" class="danger" id="del">삭제</button>' : ''}<span></span>
      <button type="button" class="ghost" data-close>취소</button><button>저장</button></div>`,
      v => run(async () => { await store.saveChild({ id: c.id, name: v.name.trim(), sex: Number(v.sex), birth: v.birth }); dlg.close(); }));
    if (c.sex) f.sex.value = c.sex;
    const del = f.querySelector('#del');
    if (del) del.onclick = () => confirm(`${c.name}의 기록이 모두 지워지고 되돌릴 수 없어요. 삭제할까요?`) &&
      run(async () => { await store.deleteChild(c.id); dlg.close(); });
  }

  function measureForm(c, m = {}) {
    const f = modal(`<h2>${esc(c.name)} ${m.id ? '기록 수정' : '새 기록'}</h2>
      <label>잰 날짜<input type="date" name="date" required min="${c.birth}" max="${today()}" value="${m.date || today()}"></label>
      <label>키 (cm)<input type="number" name="h" step="0.1" min="30" max="220" inputmode="decimal" value="${m.h ?? ''}"></label>
      <label>몸무게 (kg)<input type="number" name="w" step="0.1" min="1" max="200" inputmode="decimal" value="${m.w ?? ''}"></label>
      <div class="actions">${m.id ? '<button type="button" class="danger" id="del">삭제</button>' : ''}<span></span>
      <button type="button" class="ghost" data-close>취소</button><button>저장</button></div>`,
      v => {
        if (!v.h && !v.w) return alert('키나 몸무게 중 하나는 입력해 주세요.');
        run(async () => { await store.saveMeasure(c.id, { id: m.id, date: v.date, h: v.h ? Number(v.h) : null, w: v.w ? Number(v.w) : null }); dlg.close(); });
      });
    const del = f.querySelector('#del');
    if (del) del.onclick = () => confirm('이 기록을 삭제할까요?') && run(async () => { await store.deleteMeasure(c.id, m.id); dlg.close(); });
  }

  function summary(c, k) {
    const { key, label, unit } = KIND[k];
    const list = c.measurements.filter(m => m[key] != null);
    if (!list.length) return `<section class="card muted">${label} 기록이 아직 없어요.</section>`;
    const m = list.at(-1), prev = list.at(-2), age = ageMonths(c.birth, m.date), x = Number(m[key]);
    const p = percentile(k, c.sex, age, x);
    let compare = '<p class="muted">성장도표 범위(만 18세까지)를 벗어나 또래 비교를 할 수 없어요.</p>';
    if (p != null) {
      const diff = x - valueAt(k, c.sex, age, 0);
      const rank = Math.min(100, Math.max(1, Math.round(p)));
      const word = k === 'height' ? ['작은 편', '또래 평균 수준', '큰 편'] : ['가벼운 편', '또래 평균 수준', '무거운 편'];
      compare = `<p class="verdict">${word[p < 25 ? 0 : p <= 75 ? 1 : 2]}</p>
        <p>또래 100명을 ${k === 'height' ? '작은' : '가벼운'} 순서로 세우면 <b>${rank}번째</b>쯤</p>
        <p class="muted">같은 성별·개월 수의 중간값보다 ${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)}${unit}</p>`;
    }
    const stale = ageMonths(m.date, today());
    return `<section class="card">
      <div class="big">${x.toFixed(1)}<small>${unit}</small></div>
      <p class="muted">${m.date} · ${ageText(age)}${prev ? ` · 지난번보다 ${x - prev[key] >= 0 ? '+' : '−'}${Math.abs(x - prev[key]).toFixed(1)}${unit}` : ''}</p>
      ${compare}${stale >= 6 ? `<p class="muted">마지막으로 잰 지 ${stale}개월 지났어요.</p>` : ''}</section>`;
  }

  // 표시한 기간: 시작일부터 종료일까지 (종료일이 없으면 진행 중)
  const onShot = (c, date) => !!c.gh_start && date >= c.gh_start && date <= (c.gh_end || today());

  const shotName = c => c.gh_name || '표시한 기간';

  function shotForm(c, ending) {
    const f = modal(`<h2>${esc(c.name)} 기간 표시</h2>
      <label>기간 이름<input name="label" required maxlength="20" placeholder="예: 운동, 영양, 생활습관, 주사" value="${esc(c.gh_name || '')}"></label>
      <label>시작한 날<input type="date" name="start" required min="${c.birth}" max="${today()}" value="${c.gh_start || today()}"></label>
      <label>끝난 날 (진행 중이면 비워 두세요)<input type="date" name="end" min="${c.birth}" max="${today()}" value="${c.gh_end || (ending ? today() : '')}"></label>
      <div class="actions">${c.gh_start ? '<button type="button" class="danger" id="del">기간 삭제</button>' : ''}<span></span>
      <button type="button" class="ghost" data-close>취소</button><button>저장</button></div>`,
      v => {
        if (v.end && v.end < v.start) return alert('끝난 날은 시작한 날보다 빠를 수 없어요.');
        run(async () => { await store.saveChild({ id: c.id, name: c.name, sex: c.sex, birth: c.birth, gh_name: v.label.trim(), gh_start: v.start, gh_end: v.end || null }); dlg.close(); });
      });
    const del = f.querySelector('#del');
    if (del) del.onclick = () => confirm('표시한 기간을 지울까요? 키·몸무게 기록은 그대로 남아요.') &&
      run(async () => { await store.saveChild({ id: c.id, name: c.name, sex: c.sex, birth: c.birth, gh_name: null, gh_start: null, gh_end: null }); dlg.close(); });
  }

  function shotCard(c) {
    if (!c.gh_start) return '<p class="shot"><button class="ghost" id="shotStart">🗓️ 기간 표시하기</button></p>';
    const text = c.gh_end ? `${c.gh_start} ~ ${c.gh_end}` : `${c.gh_start}부터 진행 중`;
    return `<section class="card shot row"><span>🗓️ ${esc(shotName(c))}<br><small>${text}</small></span><span>
      ${c.gh_end ? '' : '<button id="shotEnd">기간 종료</button> '}<button class="ghost" id="shotEdit">수정</button></span></section>`;
  }

  // 점을 눌렀을 때 덧붙이는 또래 백분위
  function pctText(k, sex, p) {
    const v = percentile(k, sex, p.a, p.v);
    return v == null ? '' : ` · 또래 백분위 ${Math.min(99, Math.max(1, Math.round(v)))}%`;
  }

  // 차트: x축은 나이, 기록이 있는 구간에 맞춰 자동 조절. 아이를 여러 명 넘기면 겹쳐 그림
  function chart(list, k) {
    const { key, label, unit } = KIND[k];
    const kids = list.map((c, i) => ({ c, i, now: ageMonths(c.birth, today()),
      pts: c.measurements.filter(m => m[key] != null).map(m => ({ a: ageMonths(c.birth, m.date), v: Number(m[key]), date: m.date })) }));
    const all = kids.flatMap(x => x.pts);
    // x축은 태어난 때(0)부터 가장 최근 기록(없으면 지금 나이)까지, 최소 1년
    const max = all.length ? Math.max(...all.map(p => p.a)) : Math.max(...kids.map(x => x.now));
    let hi = Math.min(227, Math.max(12, max + Math.max(2, Math.round((recent ? 24 : max) * 0.05))));
    // 최근 2년: 겹쳐 볼 때는 모든 아이의 마지막 2년이 들어오게
    const lasts = kids.map(x => x.pts.length ? Math.max(...x.pts.map(p => p.a)) : x.now);
    let lo = recent ? Math.max(0, Math.min(hi, ...lasts) - 24) : 0;
    const max0 = hi; // 확대하지 않았을 때의 끝
    if (zoom) [lo, hi] = zoom;
    // 확대 중에는 선이 화면 끝까지 이어지도록 전체 점으로 선을 그리고 잘라낸다
    kids.forEach(x => { const all = x.pts.filter(p => zoom || p.a >= lo); x.pts = all.filter(p => p.a >= lo && p.a <= hi); x.line = all; });
    const every = [1, 2, 3, 6, 12, 18, 24, 36, 48].find(s => (hi - lo) / s <= 6) || 48;
    const tick = a => a === 0 ? '👶탄생' : `${Math.floor(a / 12)}년${a % 12}개월`;

    const months = []; for (let a = lo; a <= hi; a++) months.push(a);
    const sexes = [...new Set(kids.map(x => x.c.sex))];
    const banded = sexes.length === 1; // 성별이 다르면 범위 대신 성별별 중간값 선만
    const line = (sex, z) => months.map(a => [a, valueAt(k, sex, a, z)]);
    const Z3 = 1.880794, Z15 = 1.036433, s0 = sexes[0];
    const refs = banded ? [line(s0, -Z3), line(s0, Z3), line(s0, 0)] : sexes.map(s => line(s, 0));
    const ys = refs.flat().map(d => d[1]).concat(kids.flatMap(x => x.pts.map(p => p.v)));
    const yMin = Math.min(...ys), yMax = Math.max(...ys);
    const step = [1, 2, 5, 10, 20].find(s => (yMax - yMin) / s <= 6) || 20;
    const y0 = Math.floor(yMin / step) * step, y1 = Math.ceil(yMax / step) * step;
    const W = 360, H = 280, L = 34, R = 30, T = 16, B = 28;
    const X = a => L + (a - lo) / (hi - lo) * (W - L - R), Y = v => T + (y1 - v) / (y1 - y0) * (H - T - B);
    const path = d => d.map(([a, v], i) => `${i ? 'L' : 'M'}${X(a).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    const band = (a, b) => path(a) + path([...b].reverse()).replace('M', 'L') + 'Z';
    let grid = '';
    for (let v = y0; v <= y1; v += step) grid += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 5}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
    for (let a = Math.ceil(lo / every) * every; a <= hi; a += every)
      grid += `<text x="${X(a)}" y="${H - 9}" text-anchor="middle">${tick(a)}</text>`;

    const switched = lo < 35 && hi > 36;

    let back;
    if (banded) {
      const [p3, p97, p50] = refs;
      back = `<path class="band2" d="${band(p3, p97)}"/><path class="band1" d="${band(line(s0, -Z15), line(s0, Z15))}"/><path class="median" d="${path(p50)}"/>`
        + [[p97, '97'], [p50, '50'], [p3, '3']].map(([d, t]) => `<text x="${W - R + 4}" y="${Y(d.at(-1)[1]) + 4}">${t}%</text>`).join('');
    } else back = sexes.map((s, i) => `<path class="median c${kids.find(x => x.c.sex === s).i % 4} dash" d="${path(refs[i])}"/>`).join('');

    // 주사 기간이 그래프 범위에 걸치면 [왼쪽 x, 너비]
    const span = c => {
      if (!c.gh_start) return null;
      const from = Math.max(lo, ageMonths(c.birth, c.gh_start)), to = Math.min(hi, ageMonths(c.birth, c.gh_end || today()));
      return to < from ? null : [X(from), Math.max(2, X(to) - X(from))];
    };
    const spans = kids.map(x => span(x.c));
    // 점 사이가 좁으면(매달 기록 등) 점을 작게
    const dense = pts => pts.length > 1 && (X(pts.at(-1).a) - X(pts[0].a)) / (pts.length - 1) < 10;

    const series = kids.map(({ c, i, pts, line }) => `<g class="c${i % 4}${dense(pts) ? ' dense' : ''}">
      ${line.length > 1 ? `<path class="child" d="${path(line.map(p => [p.a, p.v]))}"/>` : ''}
      ${line.length > 1 && spans[i] ? `<clipPath id="shot${i}"><rect x="${spans[i][0]}" y="0" width="${spans[i][1]}" height="${H}"/></clipPath><path class="child shotline" clip-path="url(#shot${i})" d="${path(line.map(p => [p.a, p.v]))}"/>` : ''}
      ${pts.map(p => `<circle class="pt${onShot(c, p.date) ? ' shotpt' : ''}" cx="${X(p.a)}" cy="${Y(p.v)}" r="${dense(pts) ? 2.5 : 4.5}"/><circle class="hit" cx="${X(p.a)}" cy="${Y(p.v)}" r="13" tabindex="0" data-tip="${kids.length > 1 ? esc(c.name) + ' · ' : ''}${p.date} · ${ageText(p.a)} · ${p.v.toFixed(1)}${unit}${pctText(k, c.sex, p)}${onShot(c, p.date) ? ' · 🗓️' + esc(shotName(c)) : ''}"/>`).join('')}</g>`).join('');

    const legend = kids.map(x => `<span><i class="dot c${x.i % 4}"></i>${esc(x.c.name)}</span>`).join('') + (banded
      ? '<span><i class="med"></i>또래 중간</span><span><i class="b1"></i>15~85%</span><span><i class="b2"></i>3~97%</span>'
      : sexes.map(s => `<span><i class="med dash c${kids.find(x => x.c.sex === s).i % 4}"></i>${s == 1 ? '남아' : '여아'} 또래 중간</span>`).join(''))
      + (spans.some(Boolean) ? `<span><i class="shotkey"></i>${[...new Set(kids.filter((x, i) => spans[i]).map(x => esc(shotName(x.c))))].join(', ')}</span>` : '');
    const who = banded ? (s0 == 1 ? '남아' : '여아') : '같은 나이끼리 비교';
    return `<section class="card">
      <h2>${label} 성장 그래프 <small>(${unit}, ${who})</small></h2>
      <div class="range">${[['all', '전체'], ['recent', '최근 2년']].map(([v, t]) => `<button class="${(v === 'recent') === recent ? 'on' : ''}" aria-pressed="${(v === 'recent') === recent}" data-range="${v}">${t}</button>`).join('')}</div>
      <div class="legend">${legend}</div>
      <div class="chart"><svg viewBox="0 0 ${W} ${H}" data-lo="${lo}" data-hi="${hi}" data-max="${max0}" data-left="${L}" data-width="${W - L - R}" role="img" aria-label="${kids.map(x => esc(x.c.name)).join(', ')} ${label} 성장 그래프">
        <clipPath id="plot"><rect x="${L - 6}" y="0" width="${W - L - R + 12}" height="${H}"/></clipPath>
        ${grid}${back}<g clip-path="url(#plot)">${series}</g>
      </svg></div><p class="tip muted" aria-live="polite">점을 누르면 그날 기록이 보여요. ${matchMedia('(pointer: coarse)').matches ? '두 손가락으로 벌리면' : '옆으로 드래그하면'} 확대돼요.</p>
      ${zoom ? '<button class="ghost" id="unzoom">↔ 원래대로</button> ' : ''}
      <button class="ghost" id="capture">📷 그래프 이미지 저장</button>
      ${switched ? '<p class="muted note">만 3세 미만 : WHO 기준<br>3세 이상 : 질병관리청 2017 성장도표</p>' : ''}</section>`;
  }

  // 그래프(제목·범례·그림)만 PNG로 저장. 화면의 스타일을 그대로 옮겨 그린다
  async function saveChart() {
    const card = app.querySelector('svg').closest('.card'), svg = card.querySelector('svg');
    const style = el => getComputedStyle(el);
    const copy = svg.cloneNode(true), from = svg.querySelectorAll('*');
    copy.querySelectorAll('*').forEach((el, i) => {
      const cs = style(from[i]);
      for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-size', 'font-family', 'font-weight']) el.style.setProperty(p, cs.getPropertyValue(p));
    });
    copy.querySelectorAll('.hit').forEach(el => el.remove());
    const [, , vw, vh] = svg.getAttribute('viewBox').split(' ').map(Number);
    const W = vw + 24;
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('width', vw * 3); copy.setAttribute('height', vh * 3);
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    await img.decode();

    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    const font = style(document.body).fontFamily;
    // 범례 배치를 먼저 계산해 이미지 높이를 정한다
    ctx.font = `12px ${font}`;
    let x = 12, y = 44;
    const items = [...card.querySelectorAll('.legend span')].map(span => {
      const text = span.textContent, width = 18 + ctx.measureText(text).width;
      if (x + width > W - 12 && x > 12) { x = 12; y += 18; }
      const item = { text, x, y, mark: span.querySelector('i') };
      x += width + 12;
      return item;
    });
    const top = y + 14;
    canvas.width = W * 3; canvas.height = (top + vh + 8) * 3;
    ctx.scale(3, 3);
    ctx.fillStyle = style(card).backgroundColor; ctx.fillRect(0, 0, W, top + vh + 8);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = style(card).color; ctx.font = `700 15px ${font}`;
    ctx.fillText(card.querySelector('h2').textContent, 12, 20);
    for (const { text, x, y, mark } of items) {
      const cs = style(mark);
      if (mark.matches('.dash')) { ctx.strokeStyle = cs.borderTopColor; ctx.lineWidth = 2; ctx.setLineDash([4, 2]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 14, y); ctx.stroke(); ctx.setLineDash([]); }
      else { ctx.fillStyle = cs.backgroundColor; ctx.beginPath();
        if (mark.matches('.dot')) ctx.arc(x + 5, y, 5, 0, 7); else if (mark.matches('.med')) ctx.rect(x, y - 1, 14, 2); else ctx.rect(x, y - 5, 10, 10);
        ctx.fill(); }
      ctx.fillStyle = style(card.querySelector('.legend')).color; ctx.font = `12px ${font}`;
      ctx.fillText(text, x + 18, y);
    }
    ctx.drawImage(img, 12, top, vw, vh);
    const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `키눈금_${KIND[kind].label}그래프_${today()}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  // 함께 보기: 아이마다 가장 최근 기록 한 줄
  function latest(k) {
    const { key, label, unit } = KIND[k];
    const rows = children.map((c, i) => {
      const m = c.measurements.filter(m => m[key] != null).at(-1);
      if (!m) return `<tr><td><i class="swatch c${i % 4}"></i>${esc(c.name)}</td><td>–</td><td>–</td></tr>`;
      const a = ageMonths(c.birth, m.date), p = percentile(k, c.sex, a, Number(m[key]));
      return `<tr><td><i class="swatch c${i % 4}"></i>${esc(c.name)}<small>${ageText(a)}</small></td><td>${Number(m[key]).toFixed(1)}${unit}</td>
        <td>${p == null ? '–' : Math.min(100, Math.max(1, Math.round(p))) + '번째'}</td></tr>`;
    }).join('');
    return `<section class="card"><table><thead><tr><th>아이</th><th>최근 ${label}</th><th>또래 100명 중</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  }

  function history(c) {
    const rows = [...c.measurements].reverse().map(m => {
      const a = ageMonths(c.birth, m.date);
      const cell = (k, v) => { if (v == null) return '<td>–</td>'; const p = percentile(k, c.sex, a, Number(v));
        return `<td>${Number(v).toFixed(1)}${p == null ? '' : `<small>${Math.min(100, Math.max(1, Math.round(p)))}번째</small>`}</td>`; };
      return `<tr tabindex="0" data-id="${m.id}"><td>${m.date}${onShot(c, m.date) ? ' 🗓️' : ''}<small>${ageText(a)}</small></td>${cell('height', m.h)}${cell('weight', m.w)}</tr>`;
    }).join('');
    return rows ? `<section class="card"><h2>기록 <small>(누르면 수정)</small></h2>
      <table><thead><tr><th>날짜</th><th>키 cm</th><th>몸무게 kg</th></tr></thead><tbody>${rows}</tbody></table></section>` : '';
  }

  // 확대: 마우스는 옆으로 드래그, 손가락은 두 개로 벌리거나 오므린다 (한 손가락은 화면 스크롤)
  function dragZoom(svg, redraw) {
    const left = +svg.dataset.left, width = +svg.dataset.width;
    const point = e => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const inside = x => Math.min(left + width, Math.max(left, x));
    const age = x => +svg.dataset.lo + (x - left) / width * (svg.dataset.hi - svg.dataset.lo);
    const fingers = new Map();
    let from = null, box = null, pinch = null;
    const stop = () => { from = null; box?.remove(); box = null; };
    const spread = () => { const [p, q] = [...fingers.values()]; return { d: Math.max(10, Math.hypot(p.x - q.x, p.y - q.y)), x: inside((p.x + q.x) / 2) }; };

    function pinchTo() {
      const now = spread(), span = Math.round(Math.max(3, pinch.span * pinch.d / now.d));
      const max = +svg.dataset.max;
      if (span >= max) zoom = null;
      else {
        const lo = Math.round(Math.min(227 - span, Math.max(0, pinch.age - (now.x - left) / width * span)));
        zoom = [lo, lo + span];
      }
      // svg 자체는 그대로 두고 안쪽만 바꿔야 손가락 이벤트가 끊기지 않는다
      const tmp = document.createElement('div');
      tmp.innerHTML = redraw();
      const next = tmp.querySelector('svg');
      svg.innerHTML = next.innerHTML;
      Object.assign(svg.dataset, next.dataset);
    }

    svg.onpointerdown = e => {
      if (e.pointerType !== 'touch') { if (e.button === 0) from = inside(point(e).x); return; }
      fingers.set(e.pointerId, point(e));
      svg.setPointerCapture(e.pointerId);
      if (fingers.size === 2) { const s = spread(); pinch = { d: s.d, age: age(s.x), span: svg.dataset.hi - svg.dataset.lo }; }
    };
    svg.onpointermove = e => {
      if (e.pointerType === 'touch') {
        if (!fingers.has(e.pointerId)) return;
        fingers.set(e.pointerId, point(e));
        if (pinch && fingers.size === 2) pinchTo();
        return;
      }
      if (from == null) return;
      const x = inside(point(e).x);
      if (!box) {
        if (Math.abs(x - from) < 8) return;
        svg.setPointerCapture(e.pointerId);
        box = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        box.setAttribute('class', 'select'); box.setAttribute('y', 8); box.setAttribute('height', svg.viewBox.baseVal.height - 32);
        svg.append(box);
      }
      box.setAttribute('x', Math.min(from, x)); box.setAttribute('width', Math.abs(x - from));
    };
    svg.onpointerup = svg.onpointercancel = e => {
      if (e.pointerType === 'touch') {
        fingers.delete(e.pointerId);
        if (pinch && !fingers.size) { pinch = null; render(); } // 점 누르기와 버튼을 새 그래프에 다시 연결
        return;
      }
      if (!box || e.type === 'pointercancel') return stop();
      const x = inside(point(e).x);
      let a = Math.floor(age(Math.min(from, x))), b = Math.ceil(age(Math.max(from, x)));
      stop();
      if (b - a < 3) { a = Math.max(0, Math.min(a, 224)); b = a + 3; } // 최소 3개월
      zoom = [a, b]; render();
    };
    svg.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  }

  // 치아: 안 난 이는 점선. 누르면 난 날, 난 이를 누르면 빠진 날을 입력
  function toothForm(c, id) {
    const t = window.Teeth.list.find(x => x.id === id), r = (c.teeth || []).find(x => x.tooth === id);
    const dateInput = (name, label, value, min) => `<label>${label}<input type="date" name="${name}" min="${min}" max="${today()}" value="${value || ''}"></label>`;
    const fields = t.perm ? dateInput('erupted', r ? '난 날 (모르면 비워 두세요)' : '난 날', r ? r.erupted : today(), c.birth)
      : !r ? dateInput('erupted', '난 날', today(), c.birth)
      : dateInput('erupted', '난 날 (모르면 비워 두세요)', r.erupted, c.birth) + dateInput('shed', '빠진 날', r.gone ? r.shed : today(), r.erupted || c.birth);
    const save = row => run(async () => { await store.saveTooth(c.id, { tooth: id, ...row }); dlg.close(); });
    const f = modal(`<h2>${t.name}</h2><p class="muted">보통 ${window.Teeth.eruptText(t)}에 나${t.perm ? '요.' : `고 ${window.Teeth.shedText(t)}에 빠져요.`}</p>${fields}
      <button>${!r ? '이가 났어요' : r.gone || t.perm ? '저장' : '이가 빠졌어요'}</button>
      ${!r ? '<button type="button" class="ghost" id="unknown">났는데 날짜는 몰라요</button>' : ''}
      ${r && !r.gone && !t.perm ? '<button type="button" class="ghost" id="keep">난 날만 저장</button>' : ''}
      ${r?.gone ? '<button type="button" class="ghost" id="back">빠짐 표시 취소</button>' : ''}
      ${r ? '<button type="button" class="ghost" id="del">이 치아 기록 지우기</button>' : ''}
      <button type="button" class="ghost" data-close>닫기</button>`,
      v => {
        if (!r) return v.erupted ? save({ erupted: v.erupted, gone: false, shed: null }) : alert('난 날을 넣거나 "날짜는 몰라요"를 눌러 주세요.');
        if (t.perm) return save({ erupted: v.erupted || null, gone: false, shed: null });
        if (v.shed && v.erupted && v.shed < v.erupted) return alert('빠진 날은 난 날보다 빠를 수 없어요.');
        save({ erupted: v.erupted || null, gone: true, shed: v.shed || null });
      });
    const on = (sel, fn) => { const b = f.querySelector(sel); if (b) b.onclick = fn; };
    on('#unknown', () => save({ erupted: null, gone: false, shed: null }));
    on('#keep', () => save({ erupted: f.erupted.value || null, gone: false, shed: null }));
    on('#back', () => save({ erupted: f.erupted.value || null, gone: false, shed: null }));
    on('#del', () => confirm('이 치아의 기록을 지울까요?') && run(async () => { await store.deleteTooth(c.id, id); dlg.close(); }));
  }

  function teethView(c) {
    const records = Object.fromEntries((c.teeth || []).map(r => [r.tooth, r]));
    const months = date => ageMonths(c.birth, date);
    const perm = teethKind === 'perm', shed = !perm && shedOrder, word = perm ? '영구치' : '젖니';
    const rows = window.Teeth.list.filter(t => t.perm === perm && records[t.id]).map(t => ({ t, r: records[t.id] }))
      .sort((a, b) => (a.r.erupted || '').localeCompare(b.r.erupted || ''));
    const when = date => date ? `${date}<small>${ageText(months(date))}</small>` : '–';
    const gone = rows.filter(x => x.r.gone).length;
    const key = (name, text) => `<span><i class="key ${name}"></i>${text}</span>`;
    return `<nav class="tabs">${[['baby', '젖니'], ['perm', '영구치']].map(([v, text]) => `<button class="${v === teethKind ? 'on' : ''}" data-teeth="${v}">${text}</button>`).join('')}</nav>
      <section class="card"><h2>${word} <small>(난 이 ${rows.length}/${perm ? 28 : 20}${gone ? ` · 빠진 이 ${gone}` : ''})</small></h2>
      ${perm ? '' : `<div class="range">${[[false, '우리 아이'], [true, '빠지는 순서']].map(([v, text]) => `<button class="${v === shedOrder ? 'on' : ''}" aria-pressed="${v === shedOrder}" data-shed="${v}">${text}</button>`).join('')}</div>`}
      ${shed ? '' : `<div class="legend">${key('none', '아직')}${perm ? key('perm', '났어요') + key('next', '곧 날 자리') : key('in', '났어요') + key('gone', '빠졌어요')}</div>`}
      ${perm ? '<p class="muted">오른쪽 나이는 보통 나는 때예요.</p>' : ''}
      ${window.Teeth.svg(records, months, perm, shed)}
      <p class="muted">${shed ? '빠진 이의 <b>진한 숫자</b>는 우리 아이가 실제로 빠진 순서, 나머지 연한 숫자는 보통 빠지는 순서예요.'
        : `좌우 한 쌍은 같은 번호예요. <b>진한 숫자</b>는 기록한 날짜로 매긴 우리 아이 순서${perm ? '' : '(빠진 이는 빠진 순서)'}, 연한 숫자는 보통 나는 순서예요. 이를 누르면 난 날을 기록${perm ? '해요.' : '하고, 난 이를 다시 누르면 빠진 날을 기록해요.'}`}</p></section>
      ${rows.length ? `<section class="card"><h2>${esc(c.name)} ${word} 기록 <small>(누르면 수정)</small></h2><table class="teethlog"><thead><tr><th>치아</th><th>난 날</th>${perm ? '' : '<th>빠진 날</th>'}</tr></thead><tbody>${rows.map(({ t, r }) =>
        `<tr tabindex="0" data-tooth="${t.id}"><td>${t.name}</td><td>${when(r.erupted)}</td>${perm ? '' : `<td>${r.gone ? (r.shed ? when(r.shed) : '빠짐') : '–'}</td>`}</tr>`).join('')}</tbody></table></section>` : ''}
      <section class="card"><h2>언제 나고 빠질까요?</h2>${window.Teeth.guide(perm)}
      ${perm ? '<p class="muted note">첫째 큰어금니(6~7세)는 젖니가 빠지지 않고 맨 뒤에 새로 나요. 놓치기 쉬우니 살펴보세요.</p>' : ''}
      <p class="muted note">미국치과의사협회(ADA) 치아 발달표 기준. 순서는 시기 범위의 가운데 값으로 매겼고, 아이마다 다를 수 있어요. 걱정되면 소아치과에서 상담하세요.</p></section>`;
  }

  function render() {
    if (!children.length) {
      app.innerHTML = `<section class="card center"><p>아이를 등록하면 성장 그래프가 보여요.</p><button id="addChild">아이 추가</button>
        ${store.cloud ? '<p class="muted">가족 초대를 받았다면 아이를 추가하지 말고, 설정에서 초대코드를 입력하세요.</p>' : ''}</section>`;
      $('#addChild').onclick = () => childForm();
      return;
    }
    const teeth = page === 'teeth';
    const both = !teeth && childId === 'all' && children.length > 1;
    const c = children.find(x => x.id === childId) || children[0];
    childId = both ? 'all' : c.id; localStorage.setItem('childId', childId);
    const chip = (id, text) => `<button class="chip${id === childId ? ' on' : ''}" data-child="${id}">${text}</button>`;
    app.innerHTML = `${store.demo ? '<p class="card muted">둘러보기 중이에요. 예시 데이터이며 저장되지 않아요. <button class="link" id="exitDemo">나가기</button></p>' : ''}<nav class="tabs">${[['growth', '📏 성장'], ['teeth', '🦷 치아']].map(([v, t]) => `<button class="${v === page ? 'on' : ''}" data-page="${v}">${t}</button>`).join('')}</nav>
      <nav class="chips">${children.map(x => chip(x.id, esc(x.name))).join('')}${children.length > 1 && !teeth ? chip('all', '함께 보기') : ''}<button class="chip" id="addChild">＋</button></nav>
      ${both ? '' : `<p class="muted row"><span>지금 ${ageText(ageMonths(c.birth, today()))}</span><button class="link" id="editChild">정보 수정</button></p>`}
      ${teeth ? teethView(c) : `<nav class="tabs">${Object.entries(KIND).map(([k, v]) => `<button class="${k === kind ? 'on' : ''}" data-kind="${k}">${v.label}</button>`).join('')}</nav>
      ${both ? chart(children, kind) + latest(kind) : chart([c], kind) + shotCard(c) + summary(c, kind) + history(c)}
      <p class="muted foot">비교 기준: 질병관리청 2017 소아청소년 성장도표. 참고용이며, 성장이 걱정되면 소아청소년과에서 상담하세요.</p>
      ${both ? '' : '<button class="fab" id="add">＋ 기록 추가</button>'}`}`;
    app.querySelectorAll('[data-page]').forEach(b => b.onclick = () => { page = b.dataset.page; zoom = null; render(); });
    app.querySelectorAll('[data-child]').forEach(b => b.onclick = () => { childId = b.dataset.child; zoom = null; render(); });
    app.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { kind = b.dataset.kind; render(); });
    $('#addChild').onclick = () => childForm();
    if (store.demo) $('#exitDemo').onclick = exitDemo;
    if (teeth) {
      $('#editChild').onclick = () => childForm(c);
      app.querySelectorAll('[data-teeth]').forEach(b => b.onclick = () => { teethKind = b.dataset.teeth; render(); });
      app.querySelectorAll('[data-shed]').forEach(b => b.onclick = () => { shedOrder = b.dataset.shed === 'true'; render(); });
      app.querySelectorAll('[data-tooth]').forEach(el => {
        el.onclick = () => toothForm(c, Number(el.dataset.tooth));
        el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.onclick(); } };
      });
      return;
    }
    app.querySelectorAll('[data-range]').forEach(b => b.onclick = () => { recent = b.dataset.range === 'recent'; localStorage.setItem('range', b.dataset.range); zoom = null; render(); });
    if (!both) { $('#editChild').onclick = () => childForm(c); $('#add').onclick = () => measureForm(c);
      [['#shotStart'], ['#shotEdit'], ['#shotEnd', true]].forEach(([id, ending]) => { const b = $(id); if (b) b.onclick = () => shotForm(c, ending); }); }
    app.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => measureForm(c, c.measurements.find(m => m.id === tr.dataset.id)));
    $('#capture').onclick = () => saveChart().catch(fail);
    if (zoom) $('#unzoom').onclick = () => { zoom = null; render(); };
    const svg = app.querySelector('svg'), hits = [...app.querySelectorAll('.hit')];
    const show = h => app.querySelector('.tip').textContent = h.dataset.tip;
    hits.forEach(h => h.onfocus = () => show(h));
    if (svg) svg.onclick = svg.onmousemove = e => {
      const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      const far = h => Math.hypot(h.getAttribute('cx') - at.x, h.getAttribute('cy') - at.y);
      const near = hits.reduce((best, h) => !best || far(h) < far(best) ? h : best, null);
      if (near && far(near) <= 13) show(near);
    };
    if (svg) dragZoom(svg, () => chart(both ? children : [c], kind));
  }

  async function refresh() {
    children = await store.load();
    children.forEach(c => c.measurements.sort((a, b) => a.date.localeCompare(b.date)));
    render();
  }

  // 로그인 → 가족 연결 → 메인
  const invite = () => localStorage.getItem('invite');
  const clearInvite = () => localStorage.removeItem('invite');
  const inKakao = /KAKAOTALK/i.test(navigator.userAgent);

  function authScreen() {
    app.innerHTML = `<section class="card center"><h2>${invite() ? '가족 초대를 받았어요' : '우리 아이 성장 기록'}</h2>
      <p class="muted">${invite() ? '로그인하면 가족의 기록을 함께 볼 수 있어요.' : '로그인하고 가족을 초대해 함께 기록하세요.'}</p>
      ${inKakao ? '<p><button id="ext" class="ghost">Chrome에서 열기</button></p>' : ''}
      <button id="kakao" class="kakao">카카오로 시작하기</button>
      <p><button id="demo" class="ghost">로그인 없이 둘러보기</button></p>
      <p class="muted">시작하면 <a href="privacy.html">개인정보 처리방침</a>에 동의하고, 아이의 보호자임을 확인하는 것으로 봅니다.</p></section>`;
    $('#kakao').onclick = () => store.signInKakao().catch(fail);
    $('#demo').onclick = () => {
      realStore = store;
      store = window.demoStore(); childId = 'demo1';
      refresh().catch(fail);
    };
    if (inKakao) $('#ext').onclick = () => location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.origin + location.pathname + (invite() ? '?invite=' + invite() : ''));
  }

  // 초대코드로 참여. 아이 기록이 없는 내 가족은 정리하고 옮겨 간다
  async function joinWith(code) {
    const fam = await store.family();
    if (fam) {
      if (fam.code === code) return true;
      if ((await store.load()).length) {
        alert('이미 아이 기록이 있는 가족에 연결돼 있어요. 다른 가족에 참여하려면 설정에서 "가족 나가기"를 먼저 해 주세요.');
        return false;
      }
      await store.leaveFamily();
    }
    await store.joinFamily(code);
    return true;
  }

  // 카카오 SDK: 카카오톡 친구·채팅방 선택 창을 띄우는 데 사용
  let kakaoLoading;
  function loadKakao() {
    return kakaoLoading ||= new Promise(res => {
      const key = window.CONFIG.KAKAO_JS_KEY;
      if (!key) return res(false);
      const el = document.createElement('script');
      el.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js';
      el.integrity = 'sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj';
      el.crossOrigin = 'anonymous';
      el.onload = () => { if (!window.Kakao.isInitialized()) window.Kakao.init(key); res(true); };
      el.onerror = () => { kakaoLoading = null; el.remove(); res(false); };
      document.head.append(el);
    });
  }
  const inviteUrl = code => `${location.origin}${location.pathname}?invite=${code}`;

  async function copyInvite(code) {
    const url = inviteUrl(code);
    try { await navigator.clipboard.writeText(url); alert('초대 링크를 복사했어요. 카카오톡에 붙여넣어 보내세요.'); }
    catch { prompt('아래 링크를 복사해서 보내세요.', url); }
  }

  // 클릭 직후 바로 호출해야 선택 창이 팝업 차단에 걸리지 않는다
  function share(code) {
    const url = inviteUrl(code), link = { mobileWebUrl: url, webUrl: url };
    if (!window.Kakao?.isInitialized()) return copyInvite(code);
    try {
      window.Kakao.Share.sendDefault({ objectType: 'text', text: '키눈금 가족 초대\n우리 아이 성장 기록을 함께 봐요.', link, buttonTitle: '초대 받기' });
    } catch (e) { return copyInvite(code); }
  }


  const openSettings = () => settings().catch(fail);

  // 둘러보기를 끝내고 로그인 화면으로
  function exitDemo() { store = realStore; if (dlg.open) dlg.close(); start().catch(fail); }

  // 둘러보기의 설정 화면: 모양은 똑같이 보여주고, 계정·가족 기능은 설명만 한다
  const DEMO_NOTES = {
    '#share': '카카오톡 친구나 채팅방을 골라 가족 초대를 보내요.',
    '#copy': '가족 초대 링크를 복사해요.',
    '#newcode': '초대코드를 새로 만들어 전에 보낸 초대를 막아요.',
    '#joinBtn': '받은 초대코드를 넣어 가족의 기록을 함께 봐요.',
    '#leave': '연결된 가족에서 나가요.',
    '#bye': '계정을 삭제해요.',
  };

  async function settings() {
    if (!store) return;
    const demo = !!store.demo, account = store.cloud || demo;
    const signedIn = !demo && store.cloud && !!await store.session();
    let fam = demo ? { code: 'sample000000' } : signedIn ? await store.family() : null;
    // 초대 버튼을 누르자마자 보낼 수 있게 가족과 SDK를 미리 준비
    if (signedIn && !fam) { await store.createFamily(); fam = await store.family(); }
    if (signedIn) await loadKakao();
    const f = modal(`<h2>설정</h2>
      ${demo ? '<p class="muted">둘러보기용 예시 화면이에요. 실제로 초대하거나 계정을 바꾸지 않아요.</p>' : ''}
      ${signedIn || demo ? `<h3>가족 연결</h3><button type="button" class="kakao" id="share">카카오톡으로 가족 초대</button>
        <button type="button" class="ghost" id="copy">초대 링크 복사</button>
        <p class="muted">초대를 받은 사람은 아이 기록을 보고 고칠 수 있어요. 가족에게만 보내세요.</p>` : ''}
      ${fam ? `<p>내 초대코드<br><b class="code">${esc(fam.code)}</b></p>
        <button type="button" class="ghost" id="newcode">초대코드 새로 만들기</button>` : ''}
      ${demo || (signedIn && !children.length) ? `<label>받은 초대코드<input id="code" autocapitalize="off" autocomplete="off"></label>
        <button type="button" class="ghost" id="joinBtn">초대코드로 참여하기</button>` : ''}
      ${account ? '' : '<p class="muted">지금은 이 폰에만 저장돼요. 앱 데이터를 지우면 기록도 사라지니 가끔 백업하세요.</p>'}
      <button type="button" class="ghost" id="backup">백업 파일 저장</button>
      <label>백업 불러오기 (기존 기록에 추가)<input type="file" id="restore" accept=".json"></label>
      ${account ? `<hr><button type="button" class="ghost" id="out">${demo ? '둘러보기 나가기' : '로그아웃'}</button>
        <p class="quiet">${fam ? '<button type="button" class="link" id="leave">가족 나가기</button><span>|</span>' : ''}<button type="button" class="link" id="bye">탈퇴</button></p>` : ''}
      <p class="quiet"><a href="privacy.html">개인정보 처리방침</a></p>
      <div class="actions"><span></span><button type="button" data-close>닫기</button></div>`);
    const on = (id, fn) => { const b = f.querySelector(id); if (b) b.onclick = () => fn().catch(fail); };
    const LAST = '가족에 남은 사람이 없으면 아이 기록이 모두 삭제되고 되돌릴 수 없어요.';
    const invitation = (id, fn) => { const b = f.querySelector(id); if (b) b.onclick = () => fn(fam.code); };
    invitation('#share', share);
    invitation('#copy', copyInvite);
    on('#joinBtn', async () => {
      const code = f.querySelector('#code').value.trim().toLowerCase();
      if (!code) return alert('초대코드를 입력해 주세요.');
      if (await joinWith(code)) { dlg.close(); await start(); }
    });
    on('#newcode', async () => { if (!confirm('지금까지 보낸 초대 링크와 코드는 못 쓰게 돼요. 새로 만들까요?')) return; await store.newCode(); dlg.close(); await settings(); });
    on('#leave', async () => { if (!confirm('가족에서 나갈까요? ' + LAST)) return; await store.leaveFamily(); dlg.close(); await start(); });
    on('#bye', async () => { if (!confirm('탈퇴할까요? ' + LAST)) return; await store.deleteAccount(); dlg.close(); await start(); });
    const out = f.querySelector('#out');
    if (out) out.onclick = async () => { await store.signOut(); dlg.close(); start(); };
    f.querySelector('#backup').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ children })], { type: 'application/json' }));
      a.download = `키눈금_백업_${today()}.json`; a.click();
    };
    if (demo) {
      for (const [id, note] of Object.entries(DEMO_NOTES)) {
        const b = f.querySelector(id);
        if (b) b.onclick = () => alert(note + '\n둘러보기에서는 실행되지 않아요.');
      }
      out.onclick = exitDemo;
    }
    f.querySelector('#restore').onchange = e => run(async () => {
      const data = JSON.parse(await e.target.files[0].text());
      for (const c of data.children) {
        const find = async () => (await store.load()).find(x => x.name === c.name && x.birth === c.birth);
        let t = await find();
        if (!t) { await store.saveChild({ name: c.name, sex: c.sex, birth: c.birth, gh_name: c.gh_name || null, gh_start: c.gh_start || null, gh_end: c.gh_end || null }); t = await find(); }
        for (const m of c.measurements)
          if (!t.measurements.some(x => x.date === m.date)) await store.saveMeasure(t.id, { date: m.date, h: m.h, w: m.w });
        for (const r of c.teeth || [])
          if (!(t.teeth || []).some(x => x.tooth === r.tooth)) await store.saveTooth(t.id, { tooth: r.tooth, erupted: r.erupted, gone: r.gone, shed: r.shed });
      }
      dlg.close();
    });
  }

  // 오른쪽 위: 로그인하면 카카오 프로필 사진(없으면 이름 첫 글자), 누르면 설정
  function header(session) {
    const btn = $('#settingsBtn'), meta = session?.user?.user_metadata;
    btn.classList.toggle('avatar', !!session);
    if (!session) { btn.textContent = '설정'; btn.removeAttribute('aria-label'); return; }
    const name = meta?.name || meta?.preferred_username || meta?.user_name || '';
    const photo = (meta?.avatar_url || meta?.picture || '').replace(/^http:/, 'https:');
    const initial = () => btn.textContent = [...name][0] || '나';
    btn.setAttribute('aria-label', `${name} 카카오 로그인됨. 설정 열기`);
    if (!photo) return initial();
    const img = new Image();
    img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = initial; img.src = photo;
    btn.replaceChildren(img);
  }

  async function start() {
    if (store.cloud) {
      const session = await store.session();
      header(session);
      if (!session) return authScreen();
      const code = invite();
      if (code) {
        clearInvite();
        if (confirm('가족 초대를 받았어요. 초대한 가족의 아이 기록을 함께 볼까요?')) await joinWith(code).catch(fail);
      }
    }
    await refresh();
  }

  const code = new URLSearchParams(location.search).get('invite');
  if (code && /^[0-9a-f]{12}$/.test(code)) localStorage.setItem('invite', code);

  // 카카오톡 안에서 연 링크는 앱으로 넘어가지 않아, 설치된 앱을 여는 버튼을 보여준다 (안드로이드)
  if (inKakao && /Android/i.test(navigator.userAgent)) {
    app.insertAdjacentHTML('beforebegin', '<section id="openApp" class="card center"><button type="button">키눈금 앱에서 열기</button><p class="muted">앱이 없으면 이 화면에서 그대로 쓰면 돼요.</p></section>');
    $('#openApp button').onclick = () => {
      const page = location.host + location.pathname + (invite() || code ? '?invite=' + (invite() || code) : '');
      location.href = `intent://${page}#Intent;scheme=https;package=io.github.vsimsov_dev.kinungeum;S.browser_fallback_url=${encodeURIComponent('https://' + page)};end`;
    };
  }

  $('#settingsBtn').onclick = openSettings;
  // 배우자가 입력한 기록: 앱으로 돌아올 때 새로 읽기
  document.addEventListener('visibilitychange', () => { if (!document.hidden && store?.cloud && !dlg.open) start().catch(fail); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  try { store = await window.createStore(); await start(); } catch (e) { app.innerHTML = `<section class="card">${esc(e.message || e)}</section>`; }
})();
