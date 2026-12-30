// 성장도표 계산 (LMS 방법)
(function (g) {
  // 만나이 개월 (생일이 지난 달만 셈)
  function ageMonths(birth, date) {
    const [by, bm, bd] = birth.split('-').map(Number), [y, m, d] = date.split('-').map(Number);
    let n = (y - by) * 12 + (m - bm);
    const last = new Date(y, m, 0).getDate();
    if (d < Math.min(bd, last)) n--;
    return n;
  }
  const lms = (kind, sex, month) => g.GROWTH[kind][sex][month];
  function cdf(z) {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const p = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t *
      (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z > 0 ? 1 - p : p;
  }
  function percentile(kind, sex, month, x) {
    const r = lms(kind, sex, month);
    if (!r) return null;
    const [L, M, S] = r;
    const z = L ? (Math.pow(x / M, L) - 1) / (L * S) : Math.log(x / M) / S;
    return cdf(z) * 100;
  }
  function valueAt(kind, sex, month, z) {
    const r = lms(kind, sex, month);
    if (!r) return null;
    const [L, M, S] = r;
    return L ? M * Math.pow(1 + L * S * z, 1 / L) : M * Math.exp(S * z);
  }
  g.Growth = { ageMonths, percentile, valueAt };
  if (typeof module !== 'undefined') module.exports = g.Growth;
})(typeof window !== 'undefined' ? window : globalThis);
