// 저장소: config.js가 비어 있으면 localStorage, 채워져 있으면 Supabase
(function () {
  const KEY = 'child-growth-v1';
  const uid = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);

  const local = {
    cloud: false,
    read() { return JSON.parse(localStorage.getItem(KEY) || '{"children":[]}'); },
    write(d) { localStorage.setItem(KEY, JSON.stringify(d)); },
    async load() { return this.read().children; },
    async saveChild(c) {
      const d = this.read(), old = d.children.find(x => x.id === c.id);
      if (old) Object.assign(old, c); else d.children.push({ ...c, id: uid(), measurements: [] });
      this.write(d);
    },
    async deleteChild(id) { const d = this.read(); d.children = d.children.filter(c => c.id !== id); this.write(d); },
    async saveMeasure(childId, m) {
      const d = this.read(), list = d.children.find(c => c.id === childId).measurements;
      const old = list.find(x => x.id === m.id);
      if (old) Object.assign(old, m); else list.push({ ...m, id: uid() });
      this.write(d);
    },
    async deleteMeasure(childId, id) {
      const d = this.read(), c = d.children.find(c => c.id === childId);
      c.measurements = c.measurements.filter(m => m.id !== id); this.write(d);
    },
    async saveTooth(childId, row) {
      const d = this.read(), c = d.children.find(c => c.id === childId);
      c.teeth = [...(c.teeth || []).filter(t => t.tooth !== row.tooth), row]; this.write(d);
    },
    async deleteTooth(childId, tooth) {
      const d = this.read(), c = d.children.find(c => c.id === childId);
      c.teeth = (c.teeth || []).filter(t => t.tooth !== tooth); this.write(d);
    },
  };

  // 둘러보기: 가상의 아이 데이터. 메모리에만 두고 저장하지 않는다
  window.demoStore = function () {
    const day = months => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - months); return d.toISOString().slice(0, 10); };
    const kid = (id, name, sex, age, list, extra) => ({ id, name, sex, birth: day(age), ...extra,
      measurements: list.map(([ago, h, w], i) => ({ id: id + i, date: day(ago), h, w })) });
    const tooth = (n, ago, gone) => ({ tooth: n, erupted: day(ago), gone: !!gone, shed: gone ? day(gone) : null });
    let data = { children: [
      kid('demo1', '하늘', 1, 93, [[57, 99.5, 15.8], [45, 106, 17.3], [33, 111.5, 19], [21, 117, 21], [9, 122, 23], [1, 125, 24.5]], { gh_name: '생활습관', gh_start: day(12), gh_end: null, teeth: [tooth(81, 86, 12), tooth(71, 85, 11), tooth(51, 84, 5), tooth(61, 83), tooth(52, 82), tooth(62, 82), tooth(82, 81), tooth(72, 80), tooth(54, 78), tooth(64, 77), tooth(84, 77), tooth(74, 76), tooth(53, 73), tooth(63, 73), tooth(83, 72), tooth(73, 72), tooth(85, 66), tooth(75, 65), tooth(55, 64), tooth(65, 63), tooth(46, 15), tooth(36, 14), tooth(41, 10), tooth(31, 9), tooth(16, 8), tooth(26, 7)] }),
      kid('demo2', '바다', 2, 66, [[42, 86, 12], [30, 95, 14], [18, 102, 16], [6, 108, 17.8], [1, 110.5, 18.5]], { teeth: [tooth(81, 59), tooth(71, 58), tooth(51, 56), tooth(61, 55), tooth(52, 54), tooth(62, 53), tooth(82, 52), tooth(72, 51)] }),
    ] };
    return { ...local, demo: true, read: () => JSON.parse(JSON.stringify(data)), write: d => { data = d; } };
  };

  function cloud(sb) {
    const ok = ({ data, error }) => { if (error) throw error; return data; };
    return {
      cloud: true, sb,
      async session() { return ok(await sb.auth.getSession()).session; },
      async signInKakao() {
        ok(await sb.auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo: location.origin + location.pathname } }));
      },
      async signOut() { ok(await sb.auth.signOut()); },
      async family() { return ok(await sb.from('families').select('id,code').maybeSingle()); },
      async createFamily() { ok(await sb.rpc('create_family')); },
      async joinFamily(code) { ok(await sb.rpc('join_family', { invite_code: code })); },
      async leaveFamily() { ok(await sb.rpc('leave_family')); },
      async newCode() { ok(await sb.rpc('new_invite_code')); },
      async deleteAccount() { ok(await sb.rpc('delete_account')); await sb.auth.signOut({ scope: 'local' }); },
      async load() {
        const rows = ok(await sb.from('children').select('id,name,sex,birth,gh_name,gh_start,gh_end,measurements(id,date,h,w),teeth(tooth,erupted,gone,shed)').order('birth'));
        return rows;
      },
      async saveChild({ id, name, sex, birth, gh_name, gh_start, gh_end }) {
        // 표시한 기간은 넘겨받았을 때만 바꾼다 (이름 수정 때 지워지지 않게)
        const row = { name, sex, birth, ...(gh_start !== undefined && { gh_name, gh_start, gh_end }) };
        if (!id && !await this.family()) await this.createFamily();
        ok(id ? await sb.from('children').update(row).eq('id', id) : await sb.from('children').insert(row));
      },
      async deleteChild(id) { ok(await sb.from('children').delete().eq('id', id)); },
      async saveMeasure(child_id, { id, date, h, w }) {
        const row = { child_id, date, h, w };
        ok(id ? await sb.from('measurements').update(row).eq('id', id) : await sb.from('measurements').insert(row));
      },
      async deleteMeasure(_, id) { ok(await sb.from('measurements').delete().eq('id', id)); },
      async saveTooth(child_id, row) { ok(await sb.from('teeth').upsert({ child_id, ...row }, { onConflict: 'child_id,tooth' })); },
      async deleteTooth(child_id, tooth) { ok(await sb.from('teeth').delete().eq('child_id', child_id).eq('tooth', tooth)); },
    };
  }

  window.createStore = async function () {
    const { SUPABASE_URL: url, SUPABASE_KEY: key } = window.CONFIG;
    if (!url || !key) return local;
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      s.onload = res; s.onerror = () => rej(new Error('인터넷 연결을 확인해 주세요.'));
      document.head.append(s);
    });
    return cloud(window.supabase.createClient(url, key));
  };
})();
