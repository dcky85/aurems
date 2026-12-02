/**
 * Log Aktivitas (Activity Log) — admin only
 */
const ActivityLog = {
  state: {
    page: 1,
    limit: 50,
    start: '',
    end: '',
    username: '',
    action: '',
    collection: '',
    q: '',
    filterOptions: { users: [], actions: [], collections: [] }
  },

  defaultMonthRange() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const from = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const last = new Date(y, m + 1, 0).getDate();
    const to = `${y}-${String(m + 1).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
    return { from, to };
  },

  async render(container) {
    const isAdmin = !DB.isServerMode || (DB.currentUser && DB.currentUser.role === 'admin');
    if (!isAdmin) {
      container.innerHTML = `
        <div class="max-w-md mx-auto my-12 bg-white rounded-2xl border border-amber-200 shadow-sm p-6 text-center">
          <div class="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-amber-200">
            <i class="fas fa-shield-alt text-2xl"></i>
          </div>
          <h3 class="text-lg font-bold text-gray-800">Akses Dibatasi</h3>
          <p class="text-sm text-gray-600 mt-2">Hanya Administrator yang dapat melihat Log Aktivitas.</p>
        </div>`;
      return;
    }

    // Init default bulan berjalan sekali
    if (!this.state._init) {
      const def = this.defaultMonthRange();
      this.state.start = def.from;
      this.state.end = def.to;
      this.state._init = true;
    }

    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';

    try {
      const data = await this.fetchLogs();
      this.state.filterOptions = data.filters || this.state.filterOptions;
      this.renderTable(container, data);
    } catch (e) {
      console.error(e);
      container.innerHTML = `<div class="bg-red-50 text-red-700 p-4 rounded-lg">Gagal memuat log aktivitas. ${Utils.escapeHtml(e.message || '')}</div>`;
    }
  },

  async fetchLogs() {
    const s = this.state;
    if (!DB.isServerMode || !DB.token) {
      return { items: [], total: 0, page: 1, totalPages: 1, filters: { users: [], actions: [], collections: [] } };
    }
    const params = new URLSearchParams({
      page: s.page,
      limit: s.limit
    });
    if (s.start) params.set('start', s.start);
    if (s.end) params.set('end', s.end);
    if (s.username) params.set('username', s.username);
    if (s.action) params.set('action', s.action);
    if (s.collection) params.set('collection', s.collection);
    if (s.q) params.set('q', s.q);

    const res = await fetch(`/api/activity-log?${params}`, {
      headers: { Authorization: `Bearer ${DB.token}` }
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'HTTP ' + res.status);
    }
    return res.json();
  },

  formatTime(ts) {
    if (!ts) return '-';
    try {
      const d = new Date(ts);
      if (isNaN(d.getTime())) return Utils.escapeHtml(String(ts));
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    } catch {
      return Utils.escapeHtml(String(ts));
    }
  },

  actionBadge(action) {
    const a = String(action || '').toUpperCase();
    let cls = 'bg-gray-100 text-gray-700';
    if (a === 'LOGIN' || a === 'SAVE' || a.startsWith('CREATE')) cls = 'bg-emerald-50 text-emerald-700';
    else if (a === 'DELETE' || a === 'RESET' || a.startsWith('DELETE')) cls = 'bg-red-50 text-red-700';
    else if (a === 'CHANGE_PASSWORD' || a === 'UPDATE' || a.startsWith('UPDATE')) cls = 'bg-amber-50 text-amber-800';
    else if (a === 'IMPORT' || a === 'EXPORT') cls = 'bg-blue-50 text-blue-700';
    return cls;
  },

  renderTable(container, data) {
    const s = this.state;
    const items = data.items || [];
    const total = data.total || 0;
    const page = data.page || 1;
    const totalPages = data.totalPages || 1;
    const fo = data.filters || s.filterOptions;

    const userOpts = (fo.users || []).map(u =>
      `<option value="${Utils.escapeHtml(u)}" ${s.username === u ? 'selected' : ''}>${Utils.escapeHtml(u)}</option>`
    ).join('');
    const actionOpts = (fo.actions || []).map(a =>
      `<option value="${Utils.escapeHtml(a.value)}" ${s.action === a.value ? 'selected' : ''}>${Utils.escapeHtml(a.label)}</option>`
    ).join('');
    const collOpts = (fo.collections || []).map(c =>
      `<option value="${Utils.escapeHtml(c.value)}" ${s.collection === c.value ? 'selected' : ''}>${Utils.escapeHtml(c.label)}</option>`
    ).join('');

    const rows = items.map(r => `
      <tr>
        <td class="whitespace-nowrap text-xs text-gray-600">${this.formatTime(r.timestamp)}</td>
        <td class="font-medium">${Utils.escapeHtml(r.username)}</td>
        <td><span class="inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${this.actionBadge(r.action)}">${Utils.escapeHtml(r.action_label || r.action)}</span></td>
        <td>${Utils.escapeHtml(r.module_label || r.collection || '-')}</td>
        <td class="text-xs text-gray-600 font-mono">${Utils.escapeHtml(r.record_id || '-')}</td>
      </tr>
    `).join('') || `<tr><td colspan="5" class="text-center text-gray-400 py-10">Tidak ada log pada filter ini</td></tr>`;

    // pager buttons
    const pages = [];
    const startP = Math.max(1, page - 2);
    const endP = Math.min(totalPages, page + 2);
    for (let i = startP; i <= endP; i++) pages.push(i);
    const pager = `
      <div class="px-5 py-3 border-t bg-gray-50 flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs text-gray-500">Halaman ${page} dari ${totalPages} · Total ${total.toLocaleString('id-ID')} log</span>
        <div class="flex items-center gap-1">
          <button type="button" class="px-2.5 py-1 text-xs border rounded-lg bg-white hover:bg-gray-100 disabled:opacity-40"
            ${page <= 1 ? 'disabled' : ''} onclick="ActivityLog.goPage(${page - 1})">
            <i class="fas fa-chevron-left"></i>
          </button>
          ${pages.map(p => `
            <button type="button" class="px-2.5 py-1 text-xs border rounded-lg ${p === page ? 'bg-primary-600 text-white border-primary-600' : 'bg-white hover:bg-gray-100'}"
              onclick="ActivityLog.goPage(${p})">${p}</button>
          `).join('')}
          <button type="button" class="px-2.5 py-1 text-xs border rounded-lg bg-white hover:bg-gray-100 disabled:opacity-40"
            ${page >= totalPages ? 'disabled' : ''} onclick="ActivityLog.goPage(${page + 1})">
            <i class="fas fa-chevron-right"></i>
          </button>
        </div>
      </div>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-semibold flex items-center gap-2">
              <i class="fas fa-history text-primary-600"></i> Log Aktivitas
            </h3>
            <p class="text-xs text-gray-500 mt-1">Riwayat aksi pengguna di sistem (hanya Administrator).</p>
          </div>
        </div>

        <div class="px-5 py-3 border-b bg-gray-50 flex flex-wrap items-end gap-3">
          <div>
            <label class="text-xs text-gray-500 block mb-1">Dari tanggal</label>
            <input type="date" id="al-start" value="${Utils.escapeHtml(s.start)}" class="border rounded-lg px-2 py-1.5 text-sm">
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Sampai tanggal</label>
            <input type="date" id="al-end" value="${Utils.escapeHtml(s.end)}" class="border rounded-lg px-2 py-1.5 text-sm">
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Pengguna</label>
            <select id="al-user" class="border rounded-lg px-2 py-1.5 text-sm min-w-[120px]">
              <option value="">Semua</option>
              ${userOpts}
            </select>
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Aksi</label>
            <select id="al-action" class="border rounded-lg px-2 py-1.5 text-sm min-w-[140px]">
              <option value="">Semua</option>
              ${actionOpts}
            </select>
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Modul</label>
            <select id="al-collection" class="border rounded-lg px-2 py-1.5 text-sm min-w-[140px]">
              <option value="">Semua</option>
              ${collOpts}
            </select>
          </div>
          <div class="flex-1 min-w-[140px]">
            <label class="text-xs text-gray-500 block mb-1">Cari</label>
            <input type="text" id="al-q" value="${Utils.escapeHtml(s.q)}" placeholder="username, id, aksi..."
              class="w-full border rounded-lg px-2 py-1.5 text-sm">
          </div>
          <button type="button" onclick="ActivityLog.applyFilter()" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm">
            <i class="fas fa-filter"></i> Terapkan
          </button>
          <button type="button" onclick="ActivityLog.resetMonth()" class="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm">Bulan ini</button>
          <button type="button" onclick="ActivityLog.clearFilter()" class="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm">Reset</button>
        </div>

        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Pengguna</th>
                <th>Aksi</th>
                <th>Modul</th>
                <th>Referensi (ID)</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${pager}
      </div>`;
  },

  applyFilter() {
    this.state.start = document.getElementById('al-start')?.value || '';
    this.state.end = document.getElementById('al-end')?.value || '';
    this.state.username = document.getElementById('al-user')?.value || '';
    this.state.action = document.getElementById('al-action')?.value || '';
    this.state.collection = document.getElementById('al-collection')?.value || '';
    this.state.q = document.getElementById('al-q')?.value || '';
    this.state.page = 1;
    App.navigate('activity-log');
  },

  resetMonth() {
    const def = this.defaultMonthRange();
    this.state.start = def.from;
    this.state.end = def.to;
    this.state.username = '';
    this.state.action = '';
    this.state.collection = '';
    this.state.q = '';
    this.state.page = 1;
    App.navigate('activity-log');
  },

  clearFilter() {
    this.state.start = '';
    this.state.end = '';
    this.state.username = '';
    this.state.action = '';
    this.state.collection = '';
    this.state.q = '';
    this.state.page = 1;
    App.navigate('activity-log');
  },

  goPage(p) {
    this.state.page = Math.max(1, p);
    App.navigate('activity-log');
  }
};

window.ActivityLog = ActivityLog;
