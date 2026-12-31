// 젖니 20개와 영구치 28개의 도식(탭을 나눠 따로 그린다)과 시기표. 시기: 미국치과의사협회(ADA) 치아 발달표. 사랑니는 뺀다
(function () {
  // 앞니부터 어금니 순서: [이름, 나는 시기, 빠지는 시기(젖니만)]. 젖니가 나는 시기는 개월, 나머지는 세
  const BABY = {
    up: [['가운데 앞니', [8, 12], [6, 7]], ['옆 앞니', [9, 13], [7, 8]], ['송곳니', [16, 22], [10, 12]], ['첫째 어금니', [13, 19], [9, 11]], ['둘째 어금니', [25, 33], [10, 12]]],
    low: [['가운데 앞니', [6, 10], [6, 7]], ['옆 앞니', [10, 16], [7, 8]], ['송곳니', [17, 23], [9, 12]], ['첫째 어금니', [14, 18], [9, 11]], ['둘째 어금니', [23, 31], [10, 12]]],
  };
  const PERM = {
    up: [['가운데 앞니', [7, 8]], ['옆 앞니', [8, 9]], ['송곳니', [11, 12]], ['첫째 작은어금니', [10, 11]], ['둘째 작은어금니', [10, 12]], ['첫째 큰어금니', [6, 7]], ['둘째 큰어금니', [12, 13]]],
    low: [['가운데 앞니', [6, 7]], ['옆 앞니', [7, 8]], ['송곳니', [9, 10]], ['첫째 작은어금니', [10, 12]], ['둘째 작은어금니', [11, 12]], ['첫째 큰어금니', [6, 7]], ['둘째 큰어금니', [11, 13]]],
  };
  // 배치: [각도, 너비, 높이]
  const BABY_AT = [[9, 35, 41], [27.5, 33, 39], [46, 34, 40], [67.5, 42, 42], [91.5, 45, 45]];
  const PERM_AT = [[7, 30, 36], [21.5, 28, 35], [36, 29, 36], [50.5, 30, 34], [65, 30, 34], [81, 35, 36], [98, 35, 35]];

  const CX = 140; // 도식의 가운데. 오른쪽에 시기를 적을 자리를 남긴다
  // 번호는 치과 표기(FDI). 그림의 왼쪽이 아이의 오른쪽. 1~4는 영구치, 5~8은 젖니
  const make = (perm, q, side, up) => (perm ? PERM : BABY)[up ? 'up' : 'low'].map(([name, erupt, shed], i) => {
    const [angle, w, h] = (perm ? PERM_AT : BABY_AT)[i], t = angle * Math.PI / 180;
    const rx = perm ? 122 : 112, ry = perm ? 180 : 168;
    const x = CX + side * rx * Math.sin(t), y = up ? 205 - ry * Math.cos(t) : 315 + ry * Math.cos(t);
    const nx = Math.sin(t) / rx, ny = Math.cos(t) / ry, out = h / 2 / Math.hypot(nx, ny);
    const edge = { x: x + side * nx * out, y: y + (up ? -1 : 1) * ny * out };
    return { id: q * 10 + i + 1, perm, up, name: `${perm ? '영구치 ' : ''}${up ? '윗니' : '아랫니'} ${side < 0 ? '오른쪽' : '왼쪽'} ${name}`, short: name, erupt, shed, w, h,
      x, y, side, edge, turn: side * (up ? angle : -angle) };
  });
  const list = [false, true].flatMap(perm => [[1, -1, true], [2, 1, true], [4, -1, false], [3, 1, false]]
    .flatMap(([q, side, up]) => make(perm, perm ? q : [5, 6, 8, 7][[1, 2, 4, 3].indexOf(q)], side, up)));

  // 보통 순서: 시기 범위의 가운데 값이 이른 순서, 같으면 같은 번호
  function rank(perm, key) {
    const mid = t => (t[key][0] + t[key][1]) / 2;
    const steps = [...new Set(list.filter(t => t.perm === perm).map(mid))].sort((a, b) => a - b);
    return t => steps.indexOf(mid(t)) + 1;
  }
  const order = { erupt: [rank(false, 'erupt'), rank(true, 'erupt')] };

  // 위에서 내려다본 치관 모양. 좌표는 -1~1, 위(-y)가 입술·볼 쪽. 홈은 글자를 가리지 않게 가장자리에만
  const SHAPE = {
    incisor: ['M-.95,-.55C-.9,-1.05 .9,-1.05 .95,-.55C1,0 .7,.95 0,1C-.7,.95 -1,0 -.95,-.55Z', 'M-.68,-.6Q0,-.82 .68,-.6'],
    canine: ['M0,-1.08C.35,-.86 .95,-.66 .99,-.12C1.03,.45 .6,1 0,1C-.6,1 -1.03,.45 -.99,-.12C-.95,-.66 -.35,-.86 0,-1.08Z', 'M-.64,-.42Q-.2,-.62 0,-.84Q.2,-.62 .64,-.42'],
    premolar: ['M-.92,-.5C-.92,-1.02 -.35,-1.1 0,-.9C.35,-1.1 .92,-1.02 .92,-.5C1.02,-.15 1.02,.2 .92,.52C.76,1.1 -.76,1.1 -.92,.52C-1.02,.2 -1.02,-.15 -.92,-.5Z', 'M-.72,-.12Q-.5,0 -.72,.14M.72,-.12Q.5,0 .72,.14M0,-.9L0,-.66'],
    molar: ['M-.6,-.99C-.3,-1.07 -.2,-.88 0,-.88C.2,-.88 .3,-1.07 .6,-.99C.96,-.9 1.06,-.58 .98,-.32C.9,-.1 .9,.1 .98,.32C1.06,.62 .96,.92 .6,.99C.3,1.07 .2,.88 0,.88C-.2,.88 -.3,1.07 -.6,.99C-.96,.92 -1.06,.62 -.98,.32C-.9,.1 -.9,-.1 -.98,-.32C-1.06,-.58 -.96,-.9 -.6,-.99Z',
      'M0,-.88L0,-.64M0,.88L0,.64M-.91,0L-.66,0M.91,0L.66,0M-.6,-.68Q-.62,-.46 -.74,-.4M.6,-.68Q.62,-.46 .74,-.4M-.6,.68Q-.62,.46 -.74,.4M.6,.68Q.62,.46 .74,.4'],
  };
  const kindOf = t => { const n = t.id % 10; return n <= 2 ? 'incisor' : n === 3 ? 'canine' : !t.perm || n >= 6 ? 'molar' : 'premolar'; };
  // 모양을 치아 크기로 늘리고, 아랫니는 위아래를 뒤집어 볼 쪽이 바깥을 향하게
  const scale = (d, t) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${(x * t.w / 2).toFixed(1)},${(y * t.h / 2 * (t.up ? 1 : -1)).toFixed(1)}`);

  // 잇몸: 치아가 놓이는 타원을 따라 그리는 띠
  const gum = (rx, ry, up, end) => 'M' + Array.from({ length: 41 }, (_, i) => {
    const a = (i * end / 20 - end) * Math.PI / 180;
    return `${(CX + rx * Math.sin(a)).toFixed(1)} ${(up ? 205 - ry * Math.cos(a) : 315 + ry * Math.cos(a)).toFixed(1)}`;
  }).join('L');

  const eruptText = t => `${t.erupt[0]}~${t.erupt[1]}${t.perm ? '세' : '개월'}`;
  const shedText = t => `${t.shed[0]}~${t.shed[1]}세`;
  // 영구치 자리의 젖니 번호 (앞에서 다섯 번째까지만 있음)
  const babyOf = id => id % 10 <= 5 ? id + 40 : null;

  // records: { 치아번호: {erupted, gone, shed} }, months: 날짜를 생후 개월 수로
  // 이 안의 위 숫자: 아직 안 난(빠진) 이는 보통 순서(연하게), 난(빠진) 이는 기록한 날짜로 매긴 우리 아이 순서
  function svg(records, months, perm) {
    // 우리 아이 순서: 보통 순서처럼 좌우 한 쌍에 같은 번호. 쌍에서 먼저 난(빠진) 날짜가 이른 순
    const pair = t => `${t.up}${t.id % 10}`;
    const realOrder = key => {
      const first = {};
      list.filter(t => t.perm === perm).forEach(t => {
        const date = records[t.id]?.[key];
        if (date && !(first[pair(t)] <= date)) first[pair(t)] = date;
      });
      const dates = [...new Set(Object.values(first))].sort();
      return Object.fromEntries(list.filter(t => t.perm === perm && first[pair(t)]).map(t => [t.id, dates.indexOf(first[pair(t)]) + 1]));
    };
    const came = realOrder('erupted'), went = realOrder('shed');
    const teeth = list.filter(t => t.perm === perm).map(t => {
      const r = records[t.id], state = !r ? 'none' : r.gone ? 'gone' : 'in';
      const next = perm && !r && records[babyOf(t.id)]?.gone; // 젖니가 빠진 자리
      // 빠진 이는 빠진 순서, 난 이는 난 순서. 났거나 빠졌는데 날짜를 모르면 번호 없이 ✓
      // 짝만 기록된 이는 짝의 번호를 연하게 보여 좌우가 같게 한다
      const happened = !!r, real = r?.gone ? went[t.id] : came[t.id];
      const num = real ?? (happened ? '✓' : order.erupt[+perm](t));
      const label = !r ? '' : r.gone ? '빠짐' : !r.erupted ? '' : perm ? `${Math.floor(months(r.erupted) / 12)}세` : `${months(r.erupted)}개월`;
      return `<g class="tooth ${perm ? 'perm' : 'baby'} ${state + (next ? ' next' : '')}" data-tooth="${t.id}" role="button" tabindex="0" aria-label="${t.name}, ${happened ? '우리 아이' : '보통'} 순서 ${num}, ${state === 'none' ? '아직' : state === 'gone' ? '빠짐' : '남'}">
        <g transform="translate(${t.x.toFixed(1)} ${t.y.toFixed(1)}) rotate(${t.turn})"><path class="crown" d="${scale(SHAPE[kindOf(t)][0], t)}"/><path class="groove" d="${scale(SHAPE[kindOf(t)][1], t)}"/></g>
        <text class="num ${happened ? 'real' : 'usual'}" x="${t.x}" y="${t.y + (label ? -2.5 : 4.5)}" text-anchor="middle">${num}</text>
        ${label ? `<text x="${t.x}" y="${t.y + 10}" text-anchor="middle">${label}</text>` : ''}</g>`;
    }).join('');
    // 좌우가 같아서 오른쪽 이 옆에만 보통 나는 때(와 빠지는 때)를 적는다
    // 선은 치아 바깥 끝에서 가로로 빼야 옆 치아를 지나지 않는다. 글자끼리 겹치면 그 뒤에서만 살짝 꺾는다
    const col = perm ? 298 : 284, gap = perm ? 14 : 27;
    const ages = [true, false].map(up => {
      let prev = -Infinity;
      return list.filter(t => t.perm === perm && t.side > 0 && t.up === up).map(t => {
        const y = up ? t.edge.y : 520 - t.edge.y; // 윗니 기준으로 배치하고 아랫니는 뒤집는다
        const row = prev = Math.max(y, prev + gap), at = up ? row : 520 - row;
        const bend = Math.max(t.edge.x, col - 10);
        return `<polyline class="lead" points="${t.edge.x.toFixed(1)},${t.edge.y.toFixed(1)} ${bend.toFixed(1)},${t.edge.y.toFixed(1)} ${col - 3},${at.toFixed(1)}"/>` + (perm
          ? `<text class="age" x="${col}" y="${at + 4}">${eruptText(t)}</text>`
          : `<text class="age" x="${col}" y="${at - 1}">나옴 ${eruptText(t)}</text><text class="age shed" x="${col}" y="${at + 12}">빠짐 ${shedText(t)}</text>`);
      }).join('');
    }).join('');
    return `<svg class="teeth" viewBox="0 0 360 520" aria-label="${perm ? '영구치' : '젖니'} 배치도">
      <defs><radialGradient id="ivory" cx="42%" cy="38%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset=".65" stop-color="#fffaf0"/><stop offset="1" stop-color="#eadfc8"/></radialGradient>
        <radialGradient id="bluish" cx="42%" cy="38%" r="70%"><stop offset="0" stop-color="#f2f8ff"/><stop offset="1" stop-color="#bcd7f6"/></radialGradient></defs>
      ${[true, false].map(up => `<path class="gum" stroke-width="${perm ? 36 : 52}" d="${gum(perm ? 122 : 112, perm ? 180 : 168, up, perm ? 99 : 94)}"/>`).join('')}
      <text class="jaw" x="${CX}" y="${perm ? 142 : 150}" text-anchor="middle">윗니</text><text class="jaw" x="${CX}" y="${perm ? 388 : 380}" text-anchor="middle">아랫니</text>
      <text x="${CX - 42}" y="264" text-anchor="middle">아이의 오른쪽</text><text x="${CX + 42}" y="264" text-anchor="middle">아이의 왼쪽</text>
      <line class="grid" x1="${CX}" x2="${CX}" y1="235" y2="285"/>${ages}${teeth}${list.filter(t => t.perm === perm && t.side > 0).map(t => `<circle class="leaddot" cx="${t.edge.x.toFixed(1)}" cy="${t.edge.y.toFixed(1)}" r="2.2"/>`).join('')}</svg>`;
  }

  window.Teeth = { list, svg, eruptText, shedText };
})();
