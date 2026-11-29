(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const body = document.body;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ================= Particles + lightning canvas ================= */
  const cv = $('fx'), cx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, parts = [], bolts = [], running = true;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = reduce ? 0 : Math.min(70, Math.floor(W * H / 20000) + 20);
    parts = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.8 + .4,
      vx: (Math.random() - .5) * .25, vy: -(Math.random() * .35 + .08),
      c: Math.random() < .2 ? '255,23,68' : '0,229,255', a: Math.random() * .6 + .2,
    }));
  }
  function bolt(x0, y0, x1, y1, off, out) {
    if (off < 2) { out.push([x0, y0, x1, y1]); return; }
    const mx = (x0 + x1) / 2 + (Math.random() - .5) * off, my = (y0 + y1) / 2 + (Math.random() - .5) * off;
    bolt(x0, y0, mx, my, off / 2, out); bolt(mx, my, x1, y1, off / 2, out);
  }
  function lightning(rect) {
    if (reduce) return;
    const cxm = rect.left + rect.width / 2, cym = rect.top + rect.height / 2;
    for (let i = 0; i < 7; i++) {
      const segs = [], edge = Math.random() < .5;
      const sx = edge ? (Math.random() < .5 ? 0 : W) : Math.random() * W, sy = edge ? Math.random() * H : (Math.random() < .5 ? 0 : H);
      const tx = rect.left + Math.random() * rect.width, ty = cym + (Math.random() - .5) * rect.height * .6;
      bolt(sx, sy, tx, ty, 120, segs);
      bolts.push({ segs, life: 1, decay: .06 + Math.random() * .05, delay: Math.floor(Math.random() * 12) });
    }
    void cxm;
  }
  function frame() {
    if (!running) return;
    cx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy;
      if (p.y < -5) { p.y = H + 5; p.x = Math.random() * W; }
      if (p.x < -5) p.x = W + 5; else if (p.x > W + 5) p.x = -5;
      cx.beginPath(); cx.fillStyle = `rgba(${p.c},${p.a})`; cx.shadowBlur = 8; cx.shadowColor = `rgb(${p.c})`;
      cx.arc(p.x, p.y, p.r, 0, 6.283); cx.fill();
    }
    cx.shadowBlur = 0;
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      if (b.delay-- > 0) continue;
      cx.strokeStyle = `rgba(190,240,255,${b.life})`; cx.lineWidth = 1 + b.life * 2;
      cx.shadowColor = '#00E5FF'; cx.shadowBlur = 18;
      cx.beginPath(); for (const s of b.segs) { cx.moveTo(s[0], s[1]); cx.lineTo(s[2], s[3]); } cx.stroke();
      b.life -= b.decay; if (b.life <= 0) bolts.splice(i, 1);
    }
    cx.shadowBlur = 0;
    requestAnimationFrame(frame);
  }
  resize(); addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) requestAnimationFrame(frame); });
  requestAnimationFrame(frame);

  /* ================= Cinematic intro timeline ================= */
  const title = $('title'), cta = $('ctaBtn'), intro = $('intro');
  const timers = []; let finished = false, burstTimer;
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  const enableBtn = () => { cta.tabIndex = 0; };
  function shock() {
    title.classList.add('shock');
    const f = document.querySelector('.flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
    lightning(title.getBoundingClientRect());
    at(260, () => lightning(title.getBoundingClientRect()));
    at(620, () => lightning(title.getBoundingClientRect()));
  }
  function stabilize() {
    title.classList.remove('shock'); title.classList.add('stable');
    body.classList.add('stable');
    burstTimer = setInterval(() => {
      if (document.hidden || reduce || body.classList.contains('registered')) return;
      title.classList.add('burst'); setTimeout(() => title.classList.remove('burst'), 450);
    }, 4200);
  }
  function finishIntro() {
    if (finished) return; finished = true;
    timers.forEach(clearTimeout);
    body.classList.add('lit', 'scan', 'tag', 'btn', 'stable');
    title.classList.remove('shock'); title.classList.add('stable');
    if (!burstTimer && !reduce) stabilize();
    enableBtn();
  }
  if (reduce) { body.classList.add('lit', 'scan', 'tag', 'btn', 'stable'); title.classList.add('stable'); enableBtn(); finished = true; }
  else {
    at(700, () => body.classList.add('lit'));
    at(1900, () => body.classList.add('scan'));
    at(2700, shock);
    at(4450, () => { stabilize(); });
    at(5000, () => body.classList.add('tag'));
    at(5900, () => { body.classList.add('btn'); enableBtn(); finished = true; });
    intro.addEventListener('click', (e) => { if (!finished && e.target !== cta) { finishIntro(); } });
  }

  /* ================= Transition to registration ================= */
  const reg = $('register');
  function openRegister() {
    clearInterval(burstTimer); body.classList.add('registered');
    intro.classList.add('out');
    setTimeout(() => {
      intro.hidden = true; reg.hidden = false;
      body.classList.remove('is-intro'); window.scrollTo(0, 0);
      $('member1Name').focus({ preventScroll: true });
    }, reduce ? 0 : 750);
  }
  cta.addEventListener('click', openRegister);

  /* ================= Form ================= */
  const form = $('register-form'), btn = $('submitBtn'), alertBox = $('formAlert');
  const NAME_RE = /^[\p{L}][\p{L} .'-]{1,59}$/u;
  const collapse = (s) => s.replace(/\s+/g, ' ').trim();
  const normPhone = (raw) => {
    let p = raw.replace(/[\s\-()]/g, '');
    if (p.startsWith('+91')) p = p.slice(3); else if (p.length === 12 && p.startsWith('91')) p = p.slice(2); else if (p.length === 11 && p.startsWith('0')) p = p.slice(1);
    return p;
  };
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`);
  let submissionId = newId(), submitting = false;

  function setErr(key, msg) {
    const el = $(`err-${key}`); if (el) el.textContent = msg || '';
    const inp = form.elements[key];
    const list = inp && inp.length !== undefined && !inp.tagName ? Array.from(inp) : inp ? [inp] : [];
    list.forEach((i) => { if (msg) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); if (msg) i.setAttribute('aria-describedby', `err-${key}`); });
  }
  const val = (n) => { const e = form.elements[n]; return e ? e.value : ''; };
  const radio = (n) => { const c = form.querySelector(`input[name="${n}"]:checked`); return c ? c.value : ''; };

  function collect() {
    return {
      teamName: collapse(val('teamName')), member1Name: collapse(val('member1Name')), member1Gender: radio('member1Gender'),
      member2Name: collapse(val('member2Name')), member2Gender: radio('member2Gender'), phone: normPhone(val('phone')),
      college: collapse(val('college')), confirm: form.elements.confirm.checked,
    };
  }
  function validate(d) {
    const e = {};
    if (d.teamName.length > 50) e.teamName = 'Team name must be 50 characters or fewer.';
    [['member1Name', 'Member 1'], ['member2Name', 'Member 2']].forEach(([k, l]) => {
      if (!d[k]) e[k] = `${l} full name is required.`;
      else if (!NAME_RE.test(d[k])) e[k] = "Use letters, spaces, . - ' only (2-60 characters).";
    });
    if (!e.member1Name && !e.member2Name && d.member1Name.toLowerCase() === d.member2Name.toLowerCase()) e.member2Name = 'Both team members must be different people.';
    ['member1Gender', 'member2Gender'].forEach((k) => { if (!d[k]) e[k] = 'Please select Male or Female.'; });
    if (!d.phone) e.phone = 'Contact phone number is required.';
    else if (!/^[6-9]\d{9}$/.test(d.phone)) e.phone = 'Enter a valid 10-digit Indian mobile number (starts with 6-9).';
    if (!d.college) e.college = 'College name is required.';
    else if (d.college.length < 3 || d.college.length > 100) e.college = 'College name must be 3-100 characters.';
    if (!d.confirm) e.confirm = 'Please confirm the information is correct.';
    return e;
  }
  const FIELDS = ['teamName', 'member1Name', 'member1Gender', 'member2Name', 'member2Gender', 'phone', 'college', 'confirm'];
  function showErrors(errs) {
    FIELDS.forEach((k) => setErr(k, errs[k] || ''));
    const first = FIELDS.find((k) => errs[k]);
    if (first) { const el = form.querySelector(`[name="${first}"]`); if (el) { el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); el.focus({ preventScroll: true }); } }
  }
  const showAlert = (m) => { alertBox.textContent = m || ''; alertBox.hidden = !m; if (m) alertBox.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); };

  // clear a field's error as soon as the user edits it
  form.addEventListener('input', (e) => { const n = e.target.name; if (n) setErr(n, ''); showAlert(''); });
  form.addEventListener('change', (e) => { const n = e.target.name; if (n) setErr(n, ''); });
  $('phone').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/[^\d+\s-]/g, ''); });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (submitting) return;
    showAlert('');
    const data = collect(), errs = validate(data);
    showErrors(errs);
    if (Object.keys(errs).length) return;

    submitting = true; btn.disabled = true; btn.classList.add('loading'); btn.setAttribute('aria-busy', 'true');
    try {
      const res = await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, submissionId }) });
      let out = {}; try { out = await res.json(); } catch { /* non-JSON */ }
      if (res.ok && out.ok) return showSuccess(out);
      if (out.errors) showErrors(out.errors);
      showAlert(out.message || 'Something went wrong. Please try again.');
      if (res.status === 429 || res.status >= 500) submissionId = newId();
    } catch {
      showAlert('Cannot reach the server. Check your connection and try again.');
    } finally {
      submitting = false; btn.classList.remove('loading'); btn.removeAttribute('aria-busy');
      if ($('success').hidden) btn.disabled = false;
    }
  });

  function showSuccess(out) {
    const t = out.team;
    $('okId').textContent = out.registrationId;
    const items = [['Team name', t.teamName], ['Member 1', `${t.member1Name} (${t.member1Gender})`], ['Member 2', `${t.member2Name} (${t.member2Gender})`],
      ['Contact phone', t.phone], ['College', t.college], ['Total registration fee', `₹${t.totalFee} (₹${t.fee} × 2)`], ['Registered on', `${t.date}, ${t.time}`], ['Venue', 'ECE Seminar Hall']];
    const grid = $('okGrid'); grid.textContent = '';
    items.forEach(([k, v]) => { const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; d.append(dt, dd); grid.append(d); });
    form.hidden = true; $('success').hidden = false; $('success').focus({ preventScroll: true });
    $('formSection').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }
  $('copyBtn').addEventListener('click', async () => {
    const id = $('okId').textContent;
    try { await navigator.clipboard.writeText(id); $('copyBtn').textContent = 'Copied!'; } catch { $('copyBtn').textContent = 'Press Ctrl+C'; const r = document.createRange(); r.selectNodeContents($('okId')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    setTimeout(() => { $('copyBtn').textContent = 'Copy ID'; }, 1800);
  });
  $('printBtn').addEventListener('click', () => window.print());
})();
