/**
 * Laporan — Laba Rugi, Neraca, Arus Kas, Trial Balance fetch
 * Extends global Laporan
 */
Object.assign(Laporan, {
  getLKFilter() {
    const now = new Date();
    const curYear = String(now.getFullYear());
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    return {
      bulan: sessionStorage.getItem('lk_bulan') ?? '',
      tahun: sessionStorage.getItem('lk_tahun') || curYear,
      includeDraft: sessionStorage.getItem('lk_includeDraft') === '1',
      // Multi-periode Fase 1
      multi: sessionStorage.getItem('lk_multi') === '1',
      grain: sessionStorage.getItem('lk_grain') || 'year',
      start: sessionStorage.getItem('lk_start') || String(curYear - 2),
      end: sessionStorage.getItem('lk_end') || curYear,
      startMonth: sessionStorage.getItem('lk_start_month') || `${curYear}-01`,
      endMonth: sessionStorage.getItem('lk_end_month') || `${curYear}-${curMonth}`
    };
  },

  applyLKFilter() {
    sessionStorage.setItem('lk_bulan', document.getElementById('lk-bulan')?.value ?? '');
    sessionStorage.setItem('lk_tahun', document.getElementById('lk-tahun')?.value || '');
    sessionStorage.setItem('lk_includeDraft', document.getElementById('lk-include-draft')?.checked ? '1' : '0');
    sessionStorage.setItem('lk_multi', document.getElementById('lk-multi')?.checked ? '1' : '0');
    sessionStorage.setItem('lk_grain', document.getElementById('lk-grain')?.value || 'year');
    sessionStorage.setItem('lk_start', document.getElementById('lk-start')?.value || '');
    sessionStorage.setItem('lk_end', document.getElementById('lk-end')?.value || '');
    sessionStorage.setItem('lk_start_month', document.getElementById('lk-start-month')?.value || '');
    sessionStorage.setItem('lk_end_month', document.getElementById('lk-end-month')?.value || '');
    App.navigate(App.currentPage || 'laba-rugi');
  },

  lkPeriodeLabel(f) {
    const months = {
      '01': 'Januari', '02': 'Februari', '03': 'Maret', '04': 'April',
      '05': 'Mei', '06': 'Juni', '07': 'Juli', '08': 'Agustus',
      '09': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember'
    };
    if (f.bulan && f.tahun) return `${months[f.bulan] || f.bulan} ${f.tahun}`;
    if (f.tahun) return `Tahun ${f.tahun}`;
    return 'Semua periode';
  },

  lkFilterBar(f) {
    const now = new Date();
    const curYear = now.getFullYear();
    const years = [];
    for (let y = curYear + 1; y >= curYear - 12; y--) years.push(y);
    const months = [
      { v: '', l: 'Semua bulan' },
      { v: '01', l: 'Januari' }, { v: '02', l: 'Februari' }, { v: '03', l: 'Maret' },
      { v: '04', l: 'April' }, { v: '05', l: 'Mei' }, { v: '06', l: 'Juni' },
      { v: '07', l: 'Juli' }, { v: '08', l: 'Agustus' }, { v: '09', l: 'September' },
      { v: '10', l: 'Oktober' }, { v: '11', l: 'November' }, { v: '12', l: 'Desember' }
    ];
    return `
      <div class="flex flex-wrap items-end gap-2 no-print">
        <div>
          <label class="text-xs text-gray-500 block mb-1">Bulan</label>
          <select id="lk-bulan" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyLKFilter()">
            ${months.map(m => `<option value="${m.v}" ${String(f.bulan) === String(m.v) ? 'selected' : ''}>${m.l}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="text-xs text-gray-500 block mb-1">Tahun</label>
          <select id="lk-tahun" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyLKFilter()">
            ${years.map(y => `<option value="${y}" ${String(f.tahun) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
          </select>
        </div>
        <label class="flex items-center gap-1.5 text-xs text-gray-600 pb-2 cursor-pointer">
          <input type="checkbox" id="lk-include-draft" ${f.includeDraft ? 'checked' : ''} onchange="Laporan.applyLKFilter()"> Draft
        </label>
        <button type="button" onclick="window.print()" class="px-3 py-1.5 bg-gray-700 hover:bg-gray-800 text-white rounded-lg text-sm">
          <i class="fas fa-print"></i> Cetak
        </button>
        ${this.lockedBranchId() ? `<span class="text-[11px] text-slate-500 pb-2">Cabang: dikunci ke login</span>` : ''}
      </div>`;
  },


  /** Pastikan jurnal+akun di cache (fallback offline / sebelum agregasi lokal) */
  laporanSourceBadge(tb) {
    const src = (tb && tb.source) || 'local';
    const n = (tb && tb.journalCount) != null ? tb.journalCount : '—';
    if (src === 'server') {
      return `<span class="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200" title="Dihitung di server dari seluruh jurnal DB"><i class="fas fa-server"></i> Server · ${n} jurnal</span>`;
    }
    return `<span class="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200" title="Fallback cache browser — data bisa tidak lengkap"><i class="fas fa-browser"></i> Cache browser · ${n} jurnal</span>`;
  },

  async ensureLaporanKeuanganData() {
    if (typeof DB.ensureCollections === 'function') {
      await DB.ensureCollections(['jurnal', 'akun'], { limit: 500, maxAgeMs: 20_000 });
    }
  },

  /**
   * Trial Balance: prioritaskan API server (seluruh jurnal), fallback lokal.
   */
  async fetchTrialBalance(opts = {}) {
    const q = new URLSearchParams();
    if (opts.bulan != null && opts.bulan !== '') q.set('bulan', opts.bulan);
    if (opts.tahun != null && opts.tahun !== '') q.set('tahun', opts.tahun);
    q.set('mode', opts.mode || 'saldo');
    if (opts.includeDraft) q.set('includeDraft', '1');
    if (opts.includeClosing) q.set('includeClosing', '1');
    if (opts.showZero) q.set('showZero', '1');
    const bidTb = opts.branch_id || this.lockedBranchId() || '';
    if (bidTb) q.set('branch_id', bidTb);

    let lastErr = '';
    if (DB.isServerMode && DB.token) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const res = await fetch('/api/laporan/trial-balance?' + q.toString(), {
            headers: {
              'Authorization': 'Bearer ' + DB.token,
              'Accept': 'application/json'
            },
            cache: 'no-store'
          });
          const rawText = await res.text();
          let json = {};
          try { json = rawText ? JSON.parse(rawText) : {}; } catch (_) {
            lastErr = 'Respons bukan JSON (mungkin HTML/login). Status ' + res.status;
            console.warn('trial-balance non-JSON', res.status, rawText.slice(0, 120));
            continue;
          }
          // Normalisasi bentuk respons
          const rows = Array.isArray(json.rows)
            ? json.rows
            : (Array.isArray(json.data && json.data.rows) ? json.data.rows : null);
          if (res.ok && rows) {
            const totals = json.totals || (json.data && json.data.totals) || {};
            return {
              rows,
              totals,
              unbalanced: json.unbalanced || (json.data && json.data.unbalanced) || [],
              journalCount: json.journalCount != null ? json.journalCount
                : (json.data && json.data.journalCount != null ? json.data.journalCount : rows.length),
              periodeLabel: json.periodeLabel || (json.data && json.data.periodeLabel) || '',
              source: 'server'
            };
          }
          lastErr = json.error || json.message
            || (res.ok ? 'Format respons tidak valid (tidak ada rows[]). Keys: ' + Object.keys(json || {}).join(',') : ('HTTP ' + res.status));
          console.warn('trial-balance API gagal', res.status, lastErr, json);
        } catch (e) {
          lastErr = e.message || String(e);
          console.warn('fetchTrialBalance', e);
        }
      }
      if (typeof Utils !== 'undefined' && Utils.showToast) {
        Utils.showToast(
          'API laporan server gagal (' + (lastErr || 'unknown') + '). Restart Docker & hard refresh. Sementara pakai cache lokal.',
          'error'
        );
      }
    }
    // Fallback lokal (hanya jika server gagal / offline)
    await this.ensureLaporanKeuanganData();
    const local = this.buildTrialBalance(opts);
    local.source = 'local';
    local.journalCount = local.journalCount || (local.rows && local.rows.length) || 0;
    return local;
  },

  async fetchArusKas(opts = {}) {
    const q = new URLSearchParams();
    if (opts.bulan != null && opts.bulan !== '') q.set('bulan', opts.bulan);
    if (opts.tahun != null && opts.tahun !== '') q.set('tahun', opts.tahun);
    if (opts.includeDraft) q.set('includeDraft', '1');
    const bidAk = opts.branch_id || this.lockedBranchId() || '';
    if (bidAk) q.set('branch_id', bidAk);
    if (DB.isServerMode && DB.token) {
      try {
        const res = await fetch('/api/laporan/arus-kas?' + q.toString(), {
          headers: { 'Authorization': 'Bearer ' + DB.token }
        });
        if (res.ok) {
          const json = await res.json();
          if (json && json.groups) return { ...json, source: 'server' };
        }
      } catch (e) {
        console.warn('fetchArusKas server', e);
      }
    }
    await this.ensureLaporanKeuanganData();
    return { ...this.buildArusKas(opts), source: 'local' };
  },

  async renderKeuangan(page, container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    try {
      if (page === 'laba-rugi') await this.renderLabaRugi(container);
      else if (page === 'neraca') await this.renderNeraca(container);
      else if (page === 'arus-kas') await this.renderArusKas(container);
      else if (page === 'laporan-proyek') this.renderLaporanProyekPlaceholder(container);
      else container.innerHTML = '<p class="text-gray-500">Laporan tidak ditemukan</p>';
    } catch (err) {
      console.error(err);
      container.innerHTML = `<div class="bg-red-50 text-red-700 p-4 rounded-lg">Error: ${Utils.escapeHtml(err.message)}</div>`;
    }
  },

  renderLaporanProyekPlaceholder(container) {
    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 p-8 max-w-xl">
        <h3 class="font-semibold text-lg">Laporan Proyek</h3>
        <p class="text-sm text-gray-500 mt-2">Modul ini masih dalam pengembangan. Gunakan filter Proyek pada transaksi untuk analisis manual.</p>
      </div>`;
  },


  multiPeriodParams(f) {
    const grain = f.grain === 'month' ? 'month' : 'year';
    const start = grain === 'month' ? f.startMonth : f.start;
    const end = grain === 'month' ? f.endMonth : f.end;
    return { grain, start, end };
  },

  multiFilterBarHtml(f, titleNote) {
    const now = new Date();
    const curYear = now.getFullYear();
    const years = [];
    for (let y = curYear + 1; y >= curYear - 12; y--) years.push(y);
    const grain = f.grain === 'month' ? 'month' : 'year';
    const start = grain === 'month' ? f.startMonth : f.start;
    const end = grain === 'month' ? f.endMonth : f.end;
    return `
      <div class="flex flex-wrap items-end gap-2 no-print text-sm">
        <label class="flex items-center gap-1.5 text-xs cursor-pointer pb-2">
          <input type="checkbox" id="lk-multi" ${f.multi ? 'checked' : ''} onchange="Laporan.applyLKFilter()"> Multi-periode
        </label>
        ${f.multi ? `
        <div>
          <label class="text-xs text-gray-500 block mb-1">Jenis</label>
          <select id="lk-grain" class="border rounded-lg px-2 py-1.5" onchange="Laporan.applyLKFilter()">
            <option value="year" ${grain === 'year' ? 'selected' : ''}>Tahunan</option>
            <option value="month" ${grain === 'month' ? 'selected' : ''}>Bulanan</option>
          </select>
        </div>
        ${grain === 'year' ? `
        <div>
          <label class="text-xs text-gray-500 block mb-1">Dari tahun</label>
          <select id="lk-start" class="border rounded-lg px-2 py-1.5" onchange="Laporan.applyLKFilter()">
            ${years.map(y => `<option value="${y}" ${String(start) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="text-xs text-gray-500 block mb-1">Sampai tahun</label>
          <select id="lk-end" class="border rounded-lg px-2 py-1.5" onchange="Laporan.applyLKFilter()">
            ${years.map(y => `<option value="${y}" ${String(end) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
          </select>
        </div>` : `
        <div>
          <label class="text-xs text-gray-500 block mb-1">Dari bulan</label>
          <input type="month" id="lk-start-month" value="${Utils.escapeHtml(start || '')}" class="border rounded-lg px-2 py-1.5" onchange="Laporan.applyLKFilter()">
        </div>
        <div>
          <label class="text-xs text-gray-500 block mb-1">Sampai bulan</label>
          <input type="month" id="lk-end-month" value="${Utils.escapeHtml(end || '')}" class="border rounded-lg px-2 py-1.5" onchange="Laporan.applyLKFilter()">
        </div>`}
        <label class="flex items-center gap-1.5 text-xs pb-2 cursor-pointer">
          <input type="checkbox" id="lk-include-draft" ${f.includeDraft ? 'checked' : ''} onchange="Laporan.applyLKFilter()"> Draft
        </label>
        ` : this.lkFilterBar(f)}
      </div>`;
  },

  multiPeriodLabels(grain, periods) {
    const monthNames = {
      '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr', '05': 'Mei', '06': 'Jun',
      '07': 'Jul', '08': 'Agu', '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des'
    };
    return (periods || []).map(p => {
      if (grain === 'year') return p;
      const [y, m] = String(p).split('-');
      return `${monthNames[m] || m} ${y}`;
    });
  },

  async fetchLaporanMulti(path, opts = {}) {
    const q = new URLSearchParams();
    q.set('grain', opts.grain || 'year');
    q.set('start', opts.start || '');
    q.set('end', opts.end || '');
    if (opts.includeDraft) q.set('includeDraft', '1');
    const bid = opts.branch_id || this.lockedBranchId() || '';
    if (bid) q.set('branch_id', bid);
    if (!(DB.isServerMode && DB.token)) throw new Error('Mode server diperlukan');
    const res = await fetch(path + '?' + q.toString(), {
      headers: { Authorization: 'Bearer ' + DB.token, Accept: 'application/json' },
      cache: 'no-store'
    });
    const text = await res.text();
    let json = {};
    try { json = text ? JSON.parse(text) : {}; } catch (_) {
      throw new Error('Respons bukan JSON');
    }
    if (!res.ok) throw new Error(json.error || ('HTTP ' + res.status));
    return { ...json, source: 'server' };
  },

  async fetchLabaRugiMulti(opts = {}) {
    const json = await this.fetchLaporanMulti('/api/laporan/laba-rugi-multi', opts);
    if (!json.periods || !Array.isArray(json.periods)) throw new Error('Format multi-periode tidak valid');
    return json;
  },

  exportLabaRugiMultiCsv(data) {
    const periods = data.periods || [];
    const esc = (v) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [];
    lines.push(['Keterangan', ...periods].map(esc).join(','));
    const addSection = (title, rows) => {
      lines.push([title, ...periods.map(() => '')].map(esc).join(','));
      (rows || []).forEach(r => {
        lines.push([
          `${r.noAkun || ''} ${r.namaAkun || ''}`.trim(),
          ...periods.map(p => r.values?.[p] || 0)
        ].map(esc).join(','));
      });
    };
    addSection('Pendapatan', data.pendapatan);
    lines.push(['Total Pendapatan', ...periods.map(p => data.totalPendapatan?.[p] || 0)].map(esc).join(','));
    addSection('HPP', data.hpp);
    lines.push(['Total HPP', ...periods.map(p => data.totalHpp?.[p] || 0)].map(esc).join(','));
    lines.push(['Laba Kotor', ...periods.map(p => data.labaKotor?.[p] || 0)].map(esc).join(','));
    addSection('Beban', data.bebanLain);
    lines.push(['Total Beban', ...periods.map(p => data.totalBebanLain?.[p] || 0)].map(esc).join(','));
    lines.push(['Laba (Rugi) Bersih', ...periods.map(p => data.labaBersih?.[p] || 0)].map(esc).join(','));
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laba_Rugi_Multi_${data.grain}_${data.start}_${data.end}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    Utils.showToast('CSV multi-periode diunduh');
  },

  async renderLabaRugi(container) {
    const f = this.getLKFilter();
    const now = new Date();
    const curYear = now.getFullYear();
    const years = [];
    for (let y = curYear + 1; y >= curYear - 12; y--) years.push(y);

    // —— Mode multi-periode ——
    if (f.multi) {
      const grain = f.grain === 'month' ? 'month' : 'year';
      const start = grain === 'month' ? f.startMonth : f.start;
      const end = grain === 'month' ? f.endMonth : f.end;
      let data;
      try {
        data = await this.fetchLabaRugiMulti({
          grain, start, end, includeDraft: f.includeDraft
        });
      } catch (e) {
        container.innerHTML = `<div class="bg-red-50 text-red-700 p-4 rounded-lg">Gagal multi-periode: ${Utils.escapeHtml(e.message)}. Pastikan server di-restart.</div>`;
        return;
      }
      const periods = data.periods || [];
      const colCount = periods.length + 1;
      const monthNames = {
        '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr', '05': 'Mei', '06': 'Jun',
        '07': 'Jul', '08': 'Agu', '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des'
      };
      const labelPeriod = (p) => {
        if (grain === 'year') return p;
        const [y, m] = String(p).split('-');
        return `${monthNames[m] || m} ${y}`;
      };
      const headCols = periods.map(p =>
        `<th class="text-right px-2 py-2 whitespace-nowrap">${Utils.escapeHtml(labelPeriod(p))}</th>`
      ).join('');
      const valCells = (values, opts = {}) => periods.map(p => {
        const v = Number(values?.[p]) || 0;
        const color = opts.colorize
          ? (v > 0 ? 'text-green-700' : v < 0 ? 'text-red-600' : '')
          : (opts.color || '');
        return `<td class="text-right px-2 py-1 ${color} ${opts.bold ? 'font-semibold' : ''}">${Utils.formatRupiah(v)}</td>`;
      }).join('');
      const acctRows = (list) => (list || []).map(r => `
        <tr>
          <td class="py-1 pl-4 text-sm">${Utils.escapeHtml(r.noAkun)} ${Utils.escapeHtml(r.namaAkun)}</td>
          ${valCells(r.values)}
        </tr>`).join('') || `<tr><td class="pl-4 text-gray-400 text-sm" colspan="${colCount}">Tidak ada</td></tr>`;

      container.innerHTML = `
        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden print-area">
          <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
            <div>
              <h3 class="font-semibold text-gray-900">Laporan Laba Rugi — Multi Periode</h3>
              <p class="text-xs text-gray-500 mt-1">${grain === 'year' ? 'Tahunan' : 'Bulanan'}:
                <strong>${Utils.escapeHtml(start)}</strong> s/d <strong>${Utils.escapeHtml(end)}</strong>
                · ${periods.length} kolom</p>
              <div class="mt-1">${this.laporanSourceBadge(data)}</div>
            </div>
            <div class="flex flex-wrap items-end gap-2 no-print text-sm">
              <label class="flex items-center gap-1.5 text-xs cursor-pointer pb-2">
                <input type="checkbox" id="lk-multi" checked onchange="Laporan.applyLKFilter()"> Multi-periode
              </label>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Jenis</label>
                <select id="lk-grain" class="border rounded-lg px-2 py-1.5" onchange="Laporan.applyLKFilter()">
                  <option value="year" ${grain === 'year' ? 'selected' : ''}>Tahunan</option>
                  <option value="month" ${grain === 'month' ? 'selected' : ''}>Bulanan</option>
                </select>
              </div>
              ${grain === 'year' ? `
              <div>
                <label class="text-xs text-gray-500 block mb-1">Dari tahun</label>
                <select id="lk-start" class="border rounded-lg px-2 py-1.5" onchange="Laporan.applyLKFilter()">
                  ${years.map(y => `<option value="${y}" ${String(start) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Sampai tahun</label>
                <select id="lk-end" class="border rounded-lg px-2 py-1.5" onchange="Laporan.applyLKFilter()">
                  ${years.map(y => `<option value="${y}" ${String(end) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
                </select>
              </div>` : `
              <div>
                <label class="text-xs text-gray-500 block mb-1">Dari bulan</label>
                <input type="month" id="lk-start-month" value="${Utils.escapeHtml(start)}" class="border rounded-lg px-2 py-1.5" onchange="Laporan.applyLKFilter()">
              </div>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Sampai bulan</label>
                <input type="month" id="lk-end-month" value="${Utils.escapeHtml(end)}" class="border rounded-lg px-2 py-1.5" onchange="Laporan.applyLKFilter()">
              </div>`}
              <label class="flex items-center gap-1.5 text-xs pb-2 cursor-pointer">
                <input type="checkbox" id="lk-include-draft" ${f.includeDraft ? 'checked' : ''} onchange="Laporan.applyLKFilter()"> Draft
              </label>
              <button type="button" onclick='Laporan.exportLabaRugiMultiCsv(${JSON.stringify(data).replace(/'/g, "&#39;")})'
                class="px-3 py-1.5 border rounded-lg text-sm hover:bg-gray-50">
                <i class="fas fa-file-excel"></i> Export
              </button>
              <button type="button" onclick="window.print()" class="px-3 py-1.5 bg-gray-700 text-white rounded-lg text-sm">
                <i class="fas fa-print"></i> Cetak
              </button>
            </div>
          </div>
          <div class="p-4 overflow-x-auto">
            <table class="w-full text-sm min-w-[640px]">
              <thead>
                <tr class="bg-gray-50 border-b">
                  <th class="text-left px-2 py-2">Keterangan</th>
                  ${headCols}
                </tr>
              </thead>
              <tbody>
                <tr><td colspan="${colCount}" class="font-semibold text-gray-700 pt-2 pb-1">Pendapatan</td></tr>
                ${acctRows(data.pendapatan)}
                <tr class="border-t font-semibold">
                  <td class="py-1.5">Total Pendapatan</td>
                  ${valCells(data.totalPendapatan, { bold: true })}
                </tr>
                <tr><td colspan="${colCount}" class="font-semibold text-gray-700 pt-4 pb-1">Harga Pokok Penjualan</td></tr>
                ${acctRows(data.hpp)}
                <tr class="border-t font-semibold">
                  <td class="py-1.5">Total HPP</td>
                  ${valCells(data.totalHpp, { bold: true })}
                </tr>
                <tr class="font-semibold">
                  <td class="py-1.5">Laba Kotor</td>
                  ${valCells(data.labaKotor, { bold: true, colorize: true })}
                </tr>
                <tr><td colspan="${colCount}" class="font-semibold text-gray-700 pt-4 pb-1">Beban Operasional &amp; Lainnya</td></tr>
                ${acctRows(data.bebanLain)}
                <tr class="border-t font-semibold">
                  <td class="py-1.5">Total Beban</td>
                  ${valCells(data.totalBebanLain, { bold: true })}
                </tr>
                <tr class="border-t-2 font-bold text-base">
                  <td class="pt-3">Laba (Rugi) Bersih</td>
                  ${valCells(data.labaBersih, { bold: true, colorize: true })}
                </tr>
              </tbody>
            </table>
          </div>
          <p class="px-5 py-2 text-xs text-gray-400 no-print">Maks. 5 tahun atau 12 bulan. Jurnal penutupan buku tidak diikutkan. Angka = mutasi per periode.</p>
        </div>`;
      // Store data for export without huge inline JSON in onclick - safer
      window._lrMultiData = data;
      const expBtn = container.querySelector('button[onclick*="exportLabaRugiMultiCsv"]');
      if (expBtn) {
        expBtn.onclick = () => Laporan.exportLabaRugiMultiCsv(window._lrMultiData);
      }
      return;
    }

    // —— Mode single (lama) ——
    const tb = await this.fetchTrialBalance({
      bulan: f.bulan, tahun: f.tahun, mode: 'mutasi',
      showZero: false, includeDraft: f.includeDraft
    });
    const lr = this.buildLabaRugiFromTB(tb.rows);
    const label = this.lkPeriodeLabel(f);

    const line = (name, val, opts = {}) => {
      const bold = opts.bold ? 'font-semibold' : '';
      const border = opts.border ? 'border-t' : '';
      const indent = opts.indent ? 'pl-4' : '';
      const color = opts.color || '';
      const valStr = (val !== null && val !== undefined) ? Utils.formatRupiah(val) : '';
      return `<tr class="${bold} ${border}">
        <td class="py-1.5 ${indent}">${name}</td>
        <td class="py-1.5 text-right ${color}">${valStr}</td>
      </tr>`;
    };

    const pendRows = lr.pendapatan.map(r =>
      line(Utils.escapeHtml(`${r.noAkun} ${r.namaAkun}`), r.nominal, { indent: true })
    ).join('') || line('<span class="text-gray-400">Tidak ada</span>', null, { indent: true });

    const hppRows = lr.hpp.map(r =>
      line(Utils.escapeHtml(`${r.noAkun} ${r.namaAkun}`), r.nominal, { indent: true })
    ).join('') || line('<span class="text-gray-400">Tidak ada</span>', null, { indent: true });

    const bebanRows = lr.bebanLain.map(r =>
      line(Utils.escapeHtml(`${r.noAkun} ${r.namaAkun}`), r.nominal, { indent: true })
    ).join('') || line('<span class="text-gray-400">Tidak ada</span>', null, { indent: true });

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden print-area max-w-3xl">
        <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
          <div>
            <h3 class="font-semibold text-gray-900">Laporan Laba Rugi</h3>
            <p class="text-xs text-gray-500 mt-1">Periode: <strong>${Utils.escapeHtml(label)}</strong> · Mutasi operasional (tanpa jurnal penutup buku)</p>
            <div class="mt-1">${this.laporanSourceBadge(tb)}</div>
          </div>
          <div class="flex flex-wrap items-end gap-2">
            <label class="flex items-center gap-1.5 text-xs cursor-pointer pb-2 no-print">
              <input type="checkbox" id="lk-multi" onchange="Laporan.applyLKFilter()"> Multi-periode
            </label>
            ${this.lkFilterBar(f)}
          </div>
        </div>
        <div class="p-6">
          <table class="w-full text-sm">
            <tbody>
              <tr><td colspan="2" class="font-semibold text-gray-700 pb-1">Pendapatan</td></tr>
              ${pendRows}
              ${line('Total Pendapatan', lr.totalPendapatan, { bold: true, border: true })}
              <tr><td colspan="2" class="font-semibold text-gray-700 pt-4 pb-1">Harga Pokok Penjualan</td></tr>
              ${hppRows}
              ${line('Total HPP', lr.totalHpp, { bold: true, border: true })}
              ${line('Laba Kotor', lr.labaKotor, { bold: true, color: lr.labaKotor >= 0 ? 'text-green-700' : 'text-red-600' })}
              <tr><td colspan="2" class="font-semibold text-gray-700 pt-4 pb-1">Beban Operasional &amp; Lainnya</td></tr>
              ${bebanRows}
              ${line('Total Beban', lr.totalBebanLain, { bold: true, border: true })}
              <tr class="border-t-2">
                <td class="pt-3 font-bold text-base">Laba (Rugi) Bersih</td>
                <td class="pt-3 text-right font-bold text-base ${lr.labaBersih >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(lr.labaBersih)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>`;
  },

  async renderNeraca(container) {
    const f = this.getLKFilter();
    if (f.multi) {
      const { grain, start, end } = this.multiPeriodParams(f);
      let data;
      try {
        data = await this.fetchLaporanMulti('/api/laporan/neraca-multi', {
          grain, start, end, includeDraft: f.includeDraft
        });
      } catch (e) {
        container.innerHTML = `<div class="bg-red-50 text-red-700 p-4 rounded-lg">Gagal Neraca multi: ${Utils.escapeHtml(e.message)}</div>`;
        return;
      }
      const periods = data.periods || [];
      const labels = this.multiPeriodLabels(grain, periods);
      const colCount = periods.length + 1;
      const headCols = labels.map(l => `<th class="text-right px-2 py-2 whitespace-nowrap">${Utils.escapeHtml(l)}</th>`).join('');
      const valCells = (values, opts = {}) => periods.map(p => {
        const v = Number(values?.[p]) || 0;
        const color = opts.colorize ? (v > 0 ? 'text-green-700' : v < 0 ? 'text-red-600' : '') : '';
        return `<td class="text-right px-2 py-1 ${color} ${opts.bold ? 'font-semibold' : ''}">${Utils.formatRupiah(v)}</td>`;
      }).join('');
      const acctRows = (list) => (list || []).map(r => `
        <tr>
          <td class="py-1 pl-3 text-sm">${Utils.escapeHtml(r.noAkun)} ${Utils.escapeHtml(r.namaAkun)}</td>
          ${valCells(r.values)}
        </tr>`).join('') || `<tr><td class="text-gray-400 pl-3" colspan="${colCount}">—</td></tr>`;

      container.innerHTML = `
        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden print-area">
          <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
            <div>
              <h3 class="font-semibold text-gray-900">Laporan Neraca — Multi Periode</h3>
              <p class="text-xs text-gray-500 mt-1">Saldo akhir per ${grain === 'year' ? 'tahun' : 'bulan'}:
                <strong>${Utils.escapeHtml(start)}</strong> s/d <strong>${Utils.escapeHtml(end)}</strong></p>
              <div class="mt-1">${this.laporanSourceBadge(data)}</div>
            </div>
            ${this.multiFilterBarHtml(f)}
          </div>
          <div class="p-4 overflow-x-auto">
            <table class="w-full text-sm min-w-[640px]">
              <thead><tr class="bg-gray-50 border-b"><th class="text-left px-2 py-2">Keterangan</th>${headCols}</tr></thead>
              <tbody>
                <tr><td colspan="${colCount}" class="font-semibold pt-2">Aset</td></tr>
                ${acctRows(data.aset)}
                <tr class="border-t font-bold"><td class="py-1.5">Total Aset</td>${valCells(data.totalAset, { bold: true })}</tr>
                <tr><td colspan="${colCount}" class="font-semibold pt-4">Kewajiban</td></tr>
                ${acctRows(data.kewajiban)}
                <tr class="border-t font-semibold"><td class="py-1.5">Total Kewajiban</td>${valCells(data.totalKewajiban, { bold: true })}</tr>
                <tr><td colspan="${colCount}" class="font-semibold pt-4">Ekuitas</td></tr>
                ${acctRows(data.ekuitasAkun)}
                <tr>
                  <td class="py-1 pl-3 text-sm">Laba (Rugi) Periode Berjalan</td>
                  ${valCells(data.labaBerjalan, { colorize: true })}
                </tr>
                <tr class="border-t font-semibold"><td class="py-1.5">Total Ekuitas</td>${valCells(data.totalEkuitas, { bold: true })}</tr>
                <tr class="border-t-2 font-bold"><td class="pt-2">Total Kewajiban + Ekuitas</td>${valCells(data.totalPasiva, { bold: true })}</tr>
              </tbody>
            </table>
          </div>
          <p class="px-5 py-2 text-xs text-gray-400">Saldo kumulatif s/d akhir tiap periode. Laba berjalan = mutasi akun 4 &amp; 5 dalam periode (tanpa penutupan).</p>
        </div>`;
      return;
    }
    const [tbSaldo, tbMutasi] = await Promise.all([
      this.fetchTrialBalance({
        bulan: f.bulan, tahun: f.tahun, mode: 'saldo',
        showZero: false, includeDraft: f.includeDraft
      }),
      this.fetchTrialBalance({
        bulan: f.bulan, tahun: f.tahun, mode: 'mutasi',
        showZero: true, includeDraft: f.includeDraft
      })
    ]);
    const lr = this.buildLabaRugiFromTB(tbMutasi.rows);
    const neraca = this.buildNeracaFromTB(tbSaldo.rows, lr.labaBersih);
    const label = this.lkPeriodeLabel(f);
    const asOf = this.getPeriodEnd(f.bulan, f.tahun);

    const rowsHtml = (list) => list.map(r => `
      <tr>
        <td class="py-1 pl-2 text-sm">${Utils.escapeHtml(r.noAkun)} ${Utils.escapeHtml(r.namaAkun)}</td>
        <td class="py-1 text-right text-sm">${Utils.formatRupiah(r.nominal)}</td>
      </tr>`).join('') || `<tr><td colspan="2" class="text-gray-400 text-sm py-2">—</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden print-area max-w-4xl">
        <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
          <div>
            <h3 class="font-semibold text-gray-900">Laporan Neraca</h3>
            <div class="mt-1">${this.laporanSourceBadge(tbSaldo)}</div>
            <p class="text-xs text-gray-500 mt-1">Per <strong>${Utils.formatDate(asOf === '9999-12-31' ? Utils.today() : asOf)}</strong> · ${Utils.escapeHtml(label)} · Saldo kumulatif</p>
          </div>
          <div class="flex flex-wrap items-end gap-2">
            <label class="flex items-center gap-1.5 text-xs cursor-pointer pb-2 no-print">
              <input type="checkbox" id="lk-multi" onchange="Laporan.applyLKFilter()"> Multi-periode
            </label>
            ${this.lkFilterBar(f)}
          </div>
        </div>
        <div class="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h4 class="font-semibold text-gray-800 border-b pb-2 mb-2">Aset</h4>
            <table class="w-full">${rowsHtml(neraca.aset)}
              <tr class="font-bold border-t"><td class="py-2">Total Aset</td><td class="py-2 text-right">${Utils.formatRupiah(neraca.totalAset)}</td></tr>
            </table>
          </div>
          <div>
            <h4 class="font-semibold text-gray-800 border-b pb-2 mb-2">Kewajiban</h4>
            <table class="w-full">${rowsHtml(neraca.kewajiban)}
              <tr class="font-semibold border-t"><td class="py-2">Total Kewajiban</td><td class="py-2 text-right">${Utils.formatRupiah(neraca.totalKewajiban)}</td></tr>
            </table>
            <h4 class="font-semibold text-gray-800 border-b pb-2 mb-2 mt-6">Ekuitas</h4>
            <table class="w-full">
              ${rowsHtml(neraca.ekuitas)}
              <tr>
                <td class="py-1 pl-2 text-sm">Laba (Rugi) Periode Berjalan</td>
                <td class="py-1 text-right text-sm ${neraca.labaBersih >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(neraca.labaBersih)}</td>
              </tr>
              <tr class="font-semibold border-t"><td class="py-2">Total Ekuitas</td><td class="py-2 text-right">${Utils.formatRupiah(neraca.totalEkuitas)}</td></tr>
            </table>
            <div class="mt-4 pt-3 border-t-2 flex justify-between font-bold">
              <span>Total Kewajiban + Ekuitas</span>
              <span>${Utils.formatRupiah(neraca.totalPasiva)}</span>
            </div>
            ${neraca.balanced
              ? `<p class="mt-3 text-xs text-green-700 bg-green-50 rounded-lg px-3 py-2"><i class="fas fa-check-circle"></i> Neraca seimbang.</p>`
              : `<p class="mt-3 text-xs text-amber-800 bg-amber-50 rounded-lg px-3 py-2">Selisih ${Utils.formatRupiah(Math.abs(neraca.selisih))}.</p>`}
          </div>
        </div>
      </div>`;
  },

  classifyCashFlow(tipe) {
    const t = String(tipe || '').toLowerCase();
    if (/aset|penyusutan|disposal|pelepasan|penghapusan/.test(t)) return 'investasi';
    if (/penutup|modal|prive|setor|pendanaan|saham|dividen/.test(t)) return 'pendanaan';
    return 'operasi';
  },

  isKasBankNo(noAkun) {
    const no = String(noAkun || '');
    return /^1-10\d*/.test(no) || /^1-11\d*/.test(no);
  },

  buildArusKas(opts = {}) {
    const bulan = opts.bulan ?? '';
    const tahun = opts.tahun ?? '';
    const includeDraft = !!opts.includeDraft;

    let journals = (DB.get('jurnal') || []).slice();
    const branchKey = opts.branch_id || this.lockedBranchId();
    if (!includeDraft) {
      journals = journals.filter(j => j.status === 'Posted' || j.status === 'Approved');
    }
    if (tahun) journals = journals.filter(j => String(j.tanggal || '').startsWith(String(tahun)));
    if (bulan && tahun) {
      journals = journals.filter(j => String(j.tanggal || '').startsWith(`${tahun}-${String(bulan).padStart(2, '0')}`));
    }
    if (branchKey) journals = this.filterJournalsByBranch(journals, branchKey);

    const groups = {
      operasi: { masuk: 0, keluar: 0 },
      investasi: { masuk: 0, keluar: 0 },
      pendanaan: { masuk: 0, keluar: 0 }
    };

    journals.forEach(j => {
      const cat = this.classifyCashFlow(j.tipeTransaksi);
      (j.entries || []).forEach(e => {
        const akun = e.akunId ? DB.find('akun', e.akunId) : null;
        const no = e.noAkun || akun?.noAkun || '';
        if (!this.isKasBankNo(no)) return;
        groups[cat].masuk += Number(e.debit) || 0;
        groups[cat].keluar += Number(e.kredit) || 0;
      });
    });

    const totalMasuk = groups.operasi.masuk + groups.investasi.masuk + groups.pendanaan.masuk;
    const totalKeluar = groups.operasi.keluar + groups.investasi.keluar + groups.pendanaan.keluar;
    const kenaikan = totalMasuk - totalKeluar;

    const periodEnd = this.getPeriodEnd(bulan, tahun);
    const periodStart = this.getPeriodStart(bulan, tahun);
    const branchKeySaldo = opts.branch_id || this.lockedBranchId();
    let saldoAwal = 0;
    let saldoAkhir = 0;
    this.filterJournalsByBranch((DB.get('jurnal') || []).filter(j =>
      j.status === 'Posted' || j.status === 'Approved' || (includeDraft && j.status === 'Draft')
    ), branchKeySaldo).forEach(j => {
      const tgl = String(j.tanggal || '');
      (j.entries || []).forEach(e => {
        const akun = e.akunId ? DB.find('akun', e.akunId) : null;
        const no = e.noAkun || akun?.noAkun || '';
        if (!this.isKasBankNo(no)) return;
        const delta = (Number(e.debit) || 0) - (Number(e.kredit) || 0);
        if (periodStart) {
          if (tgl < periodStart) saldoAwal += delta;
          if (tgl <= periodEnd) saldoAkhir += delta;
        } else if (tahun) {
          if (tgl < `${tahun}-01-01`) saldoAwal += delta;
          if (tgl <= periodEnd) saldoAkhir += delta;
        } else {
          saldoAkhir += delta;
        }
      });
    });
    if (!periodStart && !tahun) saldoAwal = 0;

    return { groups, totalMasuk, totalKeluar, kenaikan, saldoAwal, saldoAkhir };
  },

  async renderArusKas(container) {
    const f = this.getLKFilter();
    if (f.multi) {
      const { grain, start, end } = this.multiPeriodParams(f);
      let data;
      try {
        data = await this.fetchLaporanMulti('/api/laporan/arus-kas-multi', {
          grain, start, end, includeDraft: f.includeDraft
        });
      } catch (e) {
        container.innerHTML = `<div class="bg-red-50 text-red-700 p-4 rounded-lg">Gagal Arus Kas multi: ${Utils.escapeHtml(e.message)}</div>`;
        return;
      }
      const periods = data.periods || [];
      const labels = this.multiPeriodLabels(grain, periods);
      const colCount = periods.length + 1;
      const headCols = labels.map(l => `<th class="text-right px-2 py-2 whitespace-nowrap">${Utils.escapeHtml(l)}</th>`).join('');
      const valCells = (values, opts = {}) => periods.map(p => {
        const v = Number(values?.[p]) || 0;
        const color = opts.colorize ? (v > 0 ? 'text-green-700' : v < 0 ? 'text-red-600' : '') : '';
        return `<td class="text-right px-2 py-1 ${color} ${opts.bold ? 'font-semibold' : ''}">${Utils.formatRupiah(v)}</td>`;
      }).join('');
      const section = (title, block) => `
        <tr><td colspan="${colCount}" class="font-semibold pt-3 pb-1">${title}</td></tr>
        <tr><td class="pl-3 text-gray-600">Penerimaan (masuk)</td>${valCells(block.masuk)}</tr>
        <tr><td class="pl-3 text-gray-600">Pengeluaran (keluar)</td>${valCells(block.keluar)}</tr>
        <tr class="font-semibold border-t"><td class="py-1.5">Arus kas bersih</td>${valCells(block.net, { bold: true, colorize: true })}</tr>`;

      container.innerHTML = `
        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden print-area">
          <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
            <div>
              <h3 class="font-semibold text-gray-900">Laporan Arus Kas — Multi Periode</h3>
              <p class="text-xs text-gray-500 mt-1">${grain === 'year' ? 'Tahunan' : 'Bulanan'}:
                <strong>${Utils.escapeHtml(start)}</strong> s/d <strong>${Utils.escapeHtml(end)}</strong></p>
              <div class="mt-1">${this.laporanSourceBadge(data)}</div>
            </div>
            ${this.multiFilterBarHtml(f)}
          </div>
          <div class="p-4 overflow-x-auto">
            <table class="w-full text-sm min-w-[640px]">
              <thead><tr class="bg-gray-50 border-b"><th class="text-left px-2 py-2">Keterangan</th>${headCols}</tr></thead>
              <tbody>
                ${section('Arus Kas Operasi', data.operasi || {})}
                ${section('Arus Kas Investasi', data.investasi || {})}
                ${section('Arus Kas Pendanaan', data.pendanaan || {})}
                <tr class="border-t-2 font-bold">
                  <td class="pt-3">Kenaikan (Penurunan) Kas</td>
                  ${valCells(data.kenaikan, { bold: true, colorize: true })}
                </tr>
              </tbody>
            </table>
          </div>
          <p class="px-5 py-2 text-xs text-gray-400">Mutasi akun kas/bank (1-10x / 1-11x) per periode, dikelompokkan dari tipe jurnal.</p>
        </div>`;
      return;
    }
    // Server groups + fallback lokal (saldoAwal/Akhir dihitung lokal jika perlu)
    let ak = await this.fetchArusKas(f);
    if (ak.source === 'server') {
      // lengkapi saldo awal/akhir dari lokal jika cache sudah di-ensure
      await this.ensureLaporanKeuanganData();
      const local = this.buildArusKas(f);
      ak = { ...local, groups: ak.groups, totalMasuk: ak.totalMasuk, totalKeluar: ak.totalKeluar, kenaikan: ak.kenaikan, source: 'server' };
    }
    const label = this.lkPeriodeLabel(f);

    const section = (title, g) => {
      const n = g.masuk - g.keluar;
      return `
        <div class="mb-5">
          <h4 class="font-semibold text-gray-800 border-b pb-1 mb-2">${title}</h4>
          <table class="w-full text-sm">
            <tr><td class="py-1 pl-2 text-gray-600">Penerimaan (masuk)</td><td class="text-right text-green-700">${Utils.formatRupiah(g.masuk)}</td></tr>
            <tr><td class="py-1 pl-2 text-gray-600">Pengeluaran (keluar)</td><td class="text-right text-red-600">${Utils.formatRupiah(g.keluar)}</td></tr>
            <tr class="font-semibold border-t"><td class="py-1.5">Arus kas bersih</td><td class="py-1.5 text-right ${n >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(n)}</td></tr>
          </table>
        </div>`;
    };

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden print-area max-w-3xl">
        <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
          <div>
            <h3 class="font-semibold text-gray-900">Laporan Arus Kas</h3>
            <p class="text-xs text-gray-500 mt-1">Metode langsung · Kas/Bank 1-10xx &amp; 1-11xx · ${Utils.escapeHtml(label)}</p>
          </div>
          ${this.lkFilterBar(f)}
        </div>
        <div class="p-6">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div class="bg-gray-50 rounded-lg p-3">
              <p class="text-xs text-gray-500">Kas awal</p>
              <p class="font-semibold">${Utils.formatRupiah(ak.saldoAwal)}</p>
            </div>
            <div class="bg-green-50 rounded-lg p-3">
              <p class="text-xs text-green-700">Total masuk</p>
              <p class="font-semibold text-green-800">${Utils.formatRupiah(ak.totalMasuk)}</p>
            </div>
            <div class="bg-red-50 rounded-lg p-3">
              <p class="text-xs text-red-600">Total keluar</p>
              <p class="font-semibold text-red-700">${Utils.formatRupiah(ak.totalKeluar)}</p>
            </div>
            <div class="bg-primary-50 rounded-lg p-3">
              <p class="text-xs text-primary-700">Kas akhir</p>
              <p class="font-bold text-primary-900">${Utils.formatRupiah(ak.saldoAkhir)}</p>
            </div>
          </div>
          ${section('A. Aktivitas Operasi', ak.groups.operasi)}
          ${section('B. Aktivitas Investasi', ak.groups.investasi)}
          ${section('C. Aktivitas Pendanaan', ak.groups.pendanaan)}
          <div class="border-t-2 pt-3 mt-2">
            <table class="w-full text-sm">
              <tr class="font-bold">
                <td>Kenaikan (Penurunan) Kas</td>
                <td class="text-right ${ak.kenaikan >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(ak.kenaikan)}</td>
              </tr>
              <tr><td class="py-1">Kas awal periode</td><td class="text-right">${Utils.formatRupiah(ak.saldoAwal)}</td></tr>
              <tr class="font-bold border-t">
                <td class="pt-2">Kas akhir periode</td>
                <td class="pt-2 text-right">${Utils.formatRupiah(ak.saldoAwal + ak.kenaikan)}</td>
              </tr>
            </table>
          </div>
        </div>
      </div>`;
  },


  // ========== HUTANG ==========
});
