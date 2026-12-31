// 유치(젖니) 20개의 도식과 시기표. 시기: 미국치과의사협회(ADA) 유치 발달표
(function () {
  // 앞니부터 어금니 순서: [이름, 나는 시기(개월), 빠지는 시기(세), 배치 각도, 너비, 높이]
  const UPPER = [['가운데 앞니', [8, 12], [6, 7], 10, 27, 31], ['옆 앞니', [9, 13], [7, 8], 30, 24, 29], ['송곳니', [16, 22], [10, 12], 49, 25, 30],
    ['첫째 어금니', [13, 19], [9, 11], 69, 33, 33], ['둘째 어금니', [25, 33], [10, 12], 91, 37, 36]];
  const LOWER = [['가운데 앞니', [6, 10], [6, 7], 10, 24, 29], ['옆 앞니', [10, 16], [7, 8], 30, 25, 29], ['송곳니', [17, 23], [9, 12], 49, 26, 30],
    ['첫째 어금니', [14, 18], [9, 11], 69, 34, 33], ['둘째 어금니', [23, 31], [10, 12], 91, 38, 36]];

  // 번호는 치과 표기(FDI). 그림의 왼쪽이 아이의 오른쪽
  const list = [[5, UPPER, -1, true], [6, UPPER, 1, true], [8, LOWER, -1, false], [7, LOWER, 1, false]]
    .flatMap(([q, rows, side, up]) => rows.map(([name, erupt, shed, angle, w, h], i) => {
      const t = angle * Math.PI / 180;
      return { id: q * 10 + i + 1, name: `${up ? '윗니' : '아랫니'} ${side < 0 ? '오른쪽' : '왼쪽'} ${name}`, erupt, shed, w, h,
        x: 160 + side * 122 * Math.sin(t), y: up ? 164 - 140 * Math.cos(t) : 266 + 140 * Math.cos(t), turn: side * (up ? angle : -angle) };
    }));

  const eruptText = t => `${t.erupt[0]}~${t.erupt[1]}개월`;
  const shedText = t => `${t.shed[0]}~${t.shed[1]}세`;

  // records: { 치아번호: {erupted, gone, shed} }, months: 날짜를 생후 개월 수로
  function svg(records, months) {
    const teeth = list.map(t => {
      const r = records[t.id], state = !r ? 'none' : r.gone ? 'gone' : 'in';
      const label = state === 'gone' ? '빠짐' : state === 'in' ? (r.erupted ? `${months(r.erupted)}개월` : '✓') : '';
      return `<g class="tooth ${state}" data-tooth="${t.id}" role="button" tabindex="0" aria-label="${t.name}, ${state === 'none' ? '아직' : state === 'gone' ? '빠짐' : '남'}">
        <rect x="${t.x - t.w / 2}" y="${t.y - t.h / 2}" width="${t.w}" height="${t.h}" rx="${t.w > 30 ? 10 : 12}" transform="rotate(${t.turn} ${t.x} ${t.y})"/>
        <text x="${t.x}" y="${t.y + 3.5}" text-anchor="middle">${label}</text></g>`;
    }).join('');
    return `<svg class="teeth" viewBox="0 0 320 430" aria-label="유치 배치도">
      <text class="jaw" x="160" y="112" text-anchor="middle">윗니</text><text class="jaw" x="160" y="326" text-anchor="middle">아랫니</text>
      <text x="90" y="219" text-anchor="middle">아이의 오른쪽</text><text x="230" y="219" text-anchor="middle">아이의 왼쪽</text>
      <line class="grid" x1="160" x2="160" y1="190" y2="240"/>${teeth}</svg>`;
  }

  const guide = () => [['윗니', 51], ['아랫니', 81]].map(([jaw, first]) =>
    `<table><thead><tr><th>${jaw}</th><th>나는 때</th><th>빠지는 때</th></tr></thead><tbody>${list.filter(t => t.id >= first && t.id < first + 5)
      .map((t, i) => `<tr><td>${UPPER[i][0]}</td><td>${eruptText(t)}</td><td>${shedText(t)}</td></tr>`).join('')}</tbody></table>`).join('');

  window.Teeth = { list, svg, guide, eruptText, shedText };
})();
