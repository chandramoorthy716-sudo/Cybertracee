(() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'ct_admin_token';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let token = sessionStorage.getItem(KEY) || '';
  let timer;

  const show = (el, msg) => { el.textContent = msg; el.hidden = !msg; };
  const api = async (url, opts = {}) => {
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } });
    if (r.status === 401) { logout(); throw new Error('Session expired. Please log in again.'); }
    return r;
  };
  function logout() {
    token = '';
    sessionStorage.removeItem(KEY);
    $('rows').innerHTML = '';
    $('sTotal').textContent = '0';
    $('sShown').textContent = '0';
    $('q').value = '';
    show($('dashErr'), '');
    $('dash').hidden = true;
    $('loginBox').hidden = false;
  }

  async function load() {
    show($('dashErr'), '');
    try {
      const r = await api(`/api/admin/registrations?q=${encodeURIComponent($('q').value.trim())}`);
      const d = await r.json();
      if (!d.ok) throw new Error(d.message || 'Failed to load.');
      $('sTotal').textContent = d.total; $('sShown').textContent = d.count;
      $('rows').innerHTML = d.rows.length ? d.rows.map((x) => `<tr>
        <td class="mono">${esc(x.registrationId)}</td><td>${esc(x.date)}<br><small>${esc(x.time)}</small></td>
        <td>${esc(x.teamName)}</td><td>${esc(x.member1Name)}<br><small>${esc(x.member1Gender)}</small></td>
        <td>${esc(x.member2Name)}<br><small>${esc(x.member2Gender)}</small></td>
        <td class="mono">${esc(x.phone)}</td><td>${esc(x.college)}</td><td>₹${esc(x.totalFee)}</td></tr>`).join('')
        : '<tr><td colspan="8" class="empty">No registrations found.</td></tr>';
    } catch (e) { show($('dashErr'), e.message); }
  }

  function enter() { $('loginBox').hidden = true; $('dash').hidden = false; load(); }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); show($('loginErr'), '');
    try {
      const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: $('u').value, password: $('p').value }) });
      const d = await r.json();
      if (!d.ok) throw new Error(d.message || 'Login failed.');
      token = d.token; sessionStorage.setItem(KEY, token); $('p').value = ''; enter();
    } catch (err) { show($('loginErr'), err.message); }
  });
  $('q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 250); });
  $('refresh').addEventListener('click', load);
  $('logout').addEventListener('click', async () => {
    const current = token;
    logout();
    if (current) {
      try { await fetch('/api/admin/logout', { method: 'POST', headers: { Authorization: `Bearer ${current}` } }); } catch { /* ignore */ }
    }
  });
  $('dl').addEventListener('click', async () => {
    try {
      const r = await api('/api/admin/download');
      if (!r.ok) throw new Error('Download failed.');
      const url = URL.createObjectURL(await r.blob());
      const a = Object.assign(document.createElement('a'), { href: url, download: 'CyberTrace_Registrations.xlsx' });
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (e) { show($('dashErr'), e.message); }
  });
  if (token) enter();
})();
