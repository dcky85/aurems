/**
 * Laporan: Hutang, Piutang, Persediaan, Jurnal Umum — with Search, Sort, Filter
 */
const Laporan = {

  async ensureTxForARAP() {
    if (typeof DB.loadAllPosTransactions === 'function') { /* noop */ }
    if (typeof DB.ensureCollections === 'function') {
      // Muat banyak halaman faktur & pembayaran agar laporan tidak partial
      const cols = ['penjualan', 'pembelian', 'kasbank', 'penerimaan', 'pengiriman'];
      for (const col of cols) {
        if (DB._collectionFetchedAt) DB._collectionFetchedAt[col] = 0;
      }
      await DB.ensureCollections(cols, { limit: 500, maxAgeMs: 0 });
      // Fetch page 2+ if totals larger
      if (typeof DB.fetchList === 'function' && DB.isServerMode && DB.token) {
        for (const col of cols) {
          try {
            let page = 1;
            let totalPages = 1;
            do {
              const r = await DB.fetchList(col, { page, limit: 500, sort: 'tanggal', order: 'desc' });
              totalPages = Number(r.totalPages) || 1;
              page += 1;
            } while (page <= totalPages && page <= 20);
          } catch (e) {
            console.warn('ensureTxForARAP', col, e);
          }
        }
      }
    }
  },

  formatBranch(item) {
    if (!item) return '—';
    if (item.branchKode) return item.branchKode;
    if (item.branchNama) return item.branchNama;
    if (item.branch_id) return String(item.branch_id).slice(0, 8);
    return '—';
  },

  lockedBranchId() {
    const u = (typeof DB !== 'undefined' && DB.currentUser) || {};
    const perms = u.permissions || [];
    const isHq = u.role === 'admin' || u.isHq || !u.branch_id || perms.includes('*');
    return isHq ? '' : String(u.branch_id);
  },

  getBranchOptionsHtml(selectedId) {
    const branches = (typeof CabangModule !== 'undefined' && CabangModule.branches)
      ? CabangModule.branches
      : [];
    const locked = this.lockedBranchId();
    if (locked) {
      const b = branches.find(x => String(x.id) === locked);
      const label = b ? (b.kode + ' — ' + b.nama) : 'Cabang ini';
      return '<option value="' + Utils.escapeHtml(locked) + '" selected>' + Utils.escapeHtml(label) + '</option>';
    }
    let html = '<option value="">Semua Cabang</option><option value="HQ"' + (selectedId === 'HQ' ? ' selected' : '') + '>HQ</option>';
    branches.forEach(b => {
      html += '<option value="' + Utils.escapeHtml(b.id) + '"' +
        (String(selectedId) === String(b.id) ? ' selected' : '') + '>' +
        Utils.escapeHtml(b.kode) + ' — ' + Utils.escapeHtml(b.nama) + '</option>';
    });
    return html;
  },

  filterJournalsByBranch(journals, branchKey) {
    if (!branchKey) return journals;
    if (branchKey === 'HQ') {
      return journals.filter(j => !j.branch_id || j.branchKode === 'HQ' || j.branchNama === 'HQ');
    }
    return journals.filter(j => String(j.branch_id) === String(branchKey));
  },

  async render(page, container) {
    if (page === 'hutang') return this.renderHutang(container);
    if (page === 'piutang') return this.renderPiutang(container);
    if (page === 'persediaan') return this.renderPersediaan(container);
    if (page === 'jurnal') return this.renderJurnal(container);
    if (page === 'buku-besar') return this.renderBukuBesar(container);
    if (page === 'trial-balance') return this.renderTrialBalance(container);
    if (page === 'histori-kas') return this.renderHistoriKas(container);
  },


  /** Placeholder laporan keuangan (akan dikembangkan) */
  // ========== LAPORAN KEUANGAN ==========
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
  async renderHutang(container) {
    await this.ensureTxForARAP();
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';

    if (typeof DB.ensureCollections === 'function') {
      await DB.ensureCollections(['pembelian', 'aset', 'kasbank', 'jurnal'], { limit: 150, maxAgeMs: 30_000 });
    }
    let pembelianList = DB.get('pembelian') || [];
    let asetList = DB.get('aset') || [];
    let kasbankList = DB.get('kasbank') || [];
    let jurnalList = DB.get('jurnal') || [];

    // Migrasi data lama: aset dengan jurnal Cr Hutang Usaha → tandai caraBayar Hutang
    asetList.forEach(a => {
      if (a.caraBayar) return;
      const j = jurnalList.find(x =>
        String(x.noTransaksi) === String(a.kodeAset) && x.tipeTransaksi === 'Perolehan Aset'
      );
      if (j && (j.entries || []).some(e => (e.noAkun === '2-1000' || (e.namaAkun || '').toLowerCase().includes('hutang')) && (e.kredit || 0) > 0)) {
        a.caraBayar = 'Hutang';
        try { DB.update('aset', a.id, { caraBayar: 'Hutang' }); } catch (_) {}
      }
    });

    let flat = [];
    pembelianList.forEach(p => {
      const outstanding = Utils.getHutangOutstanding(p.id);
      if (outstanding <= 0) return;
      flat.push({
        ...p,
        outstanding,
        refTipe: 'pembelian',
        refId: p.id,
        totalTagihan: Number(p.totalHargaPPN) || 0,
        sumberLabel: 'Pembelian'
      });
    });
    asetList.forEach(a => {
      if (a.caraBayar !== 'Hutang') return;
      const outstanding = Utils.getHutangAsetOutstanding(a.id);
      if (outstanding <= 0) return;
      flat.push({
        id: a.id,
        noTransaksi: a.kodeAset,
        tanggal: a.tanggalPerolehan,
        namaPemasok: a.namaPemasok || '-',
        pemasokId: a.pemasokId || '',
        namaProyek: a.namaProyek || '',
        keterangan: a.namaAset || a.keterangan || '',
        totalHargaPPN: Number(a.nilaiPerolehan) || 0,
        totalTagihan: Number(a.nilaiPerolehan) || 0,
        outstanding,
        refTipe: 'aset',
        refId: a.id,
        sumberLabel: 'Aset'
      });
    });
    const totalBeforeFilter = flat.length;
    const pemasokOpts = [...new Set(flat.map(p => p.namaPemasok).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const filters = [{ key: 'namaPemasok', label: 'Pemasok', options: pemasokOpts }];
    flat = TableUI.process('hutang', flat, ['noTransaksi', 'namaPemasok', 'namaProyek', 'keterangan', 'sumberLabel'], filters);

    const byPemasok = {};
    flat.forEach(p => {
      const key = p.pemasokId || p.namaPemasok || 'unknown';
      if (!byPemasok[key]) {
        byPemasok[key] = { nama: p.namaPemasok || 'Tidak diketahui', items: [], total: 0 };
      }
      byPemasok[key].items.push(p);
      byPemasok[key].total += p.outstanding;
    });
    const groups = Object.values(byPemasok);
    let html = '';
    if (groups.length === 0) {
      html = `<div class="bg-white rounded-xl border p-8 text-center text-gray-400">Tidak ada hutang yang belum lunas</div>`;
    } else {
      groups.forEach(g => {
        html += `
          <div class="bg-white rounded-xl border border-gray-200 mb-4 overflow-hidden">
            <div class="px-5 py-3 bg-gray-50 border-b flex justify-between items-center">
              <h4 class="font-semibold">${Utils.escapeHtml(g.nama)}</h4>
              <span class="text-amber-600 font-bold">${Utils.formatRupiah(g.total)}</span>
            </div>
            <table class="data-table">
              <thead><tr>
                ${TableUI.th('hutang','noTransaksi','No. Transaksi')}
                ${TableUI.th('hutang','tanggal','Tanggal')}
                <th>Sumber</th>
                ${TableUI.th('hutang','totalHargaPPN','Total Tagihan','text-right')}
                ${TableUI.th('hutang','outstanding','Sisa Hutang','text-right')}
                <th>Aksi</th>
              </tr></thead>
              <tbody>
                ${g.items.map(it => `
                  <tr>
                    <td>
                      <a href="#" class="text-primary-600 hover:underline font-medium"
                         onclick="event.preventDefault();Laporan.bayarHutang('${it.refId || it.id}','${it.refTipe || 'pembelian'}')">
                        ${Utils.escapeHtml(it.noTransaksi)}
                      </a>
                    </td>
                    <td>${Utils.formatDate(it.tanggal)}</td>
                    <td><span class="badge badge-info">${Utils.escapeHtml(it.sumberLabel || 'Pembelian')}</span></td>
                    <td class="text-right">${Utils.formatRupiah(it.totalTagihan || it.totalHargaPPN)}</td>
                    <td class="text-right font-semibold text-amber-600">${Utils.formatRupiah(it.outstanding)}</td>
                    <td>
                      <button onclick="Laporan.bayarHutang('${it.refId || it.id}','${it.refTipe || 'pembelian'}')" class="px-3 py-1 text-xs bg-primary-600 text-white rounded-lg hover:bg-primary-700">Bayar</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>`;
      });
    }

    const grandTotal = groups.reduce((s, g) => s + g.total, 0);
    container.innerHTML = `
      <div class="mb-4 flex flex-wrap justify-between items-center gap-3">
        <p class="text-sm text-gray-500">Hutang dari <strong>Pembelian</strong> dan <strong>Perolehan Aset (kredit)</strong>. Klik Bayar untuk Kas & Bank.</p>
        <div class="text-right">
          <span class="text-sm text-gray-500">Total Hutang Outstanding</span>
          <p class="text-xl font-bold text-amber-600">${Utils.formatRupiah(grandTotal)}</p>
        </div>
      </div>
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
        ${TableUI.toolbar('hutang', { searchPlaceholder: 'Cari no. transaksi, pemasok, aset...', filters, total: totalBeforeFilter, shown: flat.length })}
      </div>
      ${html}
    `;
  },

  async bayarHutang(refId, refTipe = 'pembelian') {
    const akunHutang = DB.get('akun').find(a => a.noAkun === '2-1000' || (a.namaAkun || '').toLowerCase().includes('hutang usaha'));
    if (!akunHutang) {
      Utils.showToast('Akun 2-1000 Hutang Usaha tidak ditemukan. Tambahkan di Daftar Akun agar jurnal terbentuk.', 'error');
    }

    if (refTipe === 'aset') {
      let a = DB.find('aset', refId);
      if (!a && typeof DB.fetchRecord === 'function') {
        try { a = await DB.fetchRecord('aset', refId); } catch (_) {}
      }
      if (!a) {
        Utils.showToast('Data aset tidak ditemukan.', 'error');
        return;
      }
      const outstanding = Utils.getHutangAsetOutstanding(refId);
      if (!(outstanding > 0)) {
        Utils.showToast('Hutang aset sudah lunas atau nominal 0.', 'error');
        return;
      }
      Transaksi.addKasBank({
        tipe: 'Pembayaran Hutang',
        noTransaksi: a.kodeAset,
        pemohon: a.namaPemasok || '',
        nilai: outstanding,
        keterangan: `Pembayaran hutang aset ${a.kodeAset} — ${a.namaAset || ''}`,
        refId: a.id,
        refTipe: 'aset',
        akunTransaksiId: akunHutang ? akunHutang.id : '',
        namaAkunTransaksi: akunHutang ? akunHutang.namaAkun : 'Hutang Usaha'
      });
      return;
    }

    let p = DB.find('pembelian', refId);
    if (!p && typeof DB.fetchRecord === 'function') {
      try { p = await DB.fetchRecord('pembelian', refId); } catch (_) {}
    }
    if (!p) {
      Utils.showToast('Faktur pembelian tidak ditemukan. Muat ulang Modul Hutang.', 'error');
      return;
    }
    const outstanding = Utils.getHutangOutstanding(refId);
    if (!(outstanding > 0)) {
      Utils.showToast('Hutang sudah lunas atau nominal 0.', 'error');
      return;
    }
    Transaksi.addKasBank({
      tipe: 'Pembayaran Hutang',
      noTransaksi: p.noTransaksi,
      pemohon: p.namaPemasok || '',
      nilai: outstanding,
      keterangan: `Pembayaran hutang ${p.noTransaksi}`,
      refId: p.id,
      refTipe: 'pembelian',
      proyekId: p.proyekId || '',
      akunTransaksiId: akunHutang ? akunHutang.id : '',
      namaAkunTransaksi: akunHutang ? akunHutang.namaAkun : 'Hutang Usaha'
    });
  },

  // ========== PIUTANG ==========
  async renderPiutang(container) {
    await this.ensureTxForARAP();
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';

    if (typeof DB.ensureCollections === 'function') {
      await DB.ensureCollections(['penjualan', 'kasbank'], { limit: 150, maxAgeMs: 30_000 });
    }
    let penjualan = DB.get('penjualan') || [];
    let kasbankList = DB.get('kasbank') || [];

    let flat = [];
    penjualan.forEach(p => {
      const outstanding = Utils.getPiutangOutstanding(p.id);
      if (outstanding <= 0) return;
      flat.push({ ...p, outstanding });
    });
    const totalBeforeFilter = flat.length;
    const pelangganOpts = [...new Set(flat.map(p => p.namaPelanggan).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const filters = [{ key: 'namaPelanggan', label: 'Pelanggan', options: pelangganOpts }];
    flat = TableUI.process('piutang', flat, ['noTransaksi', 'namaPelanggan', 'namaProyek', 'keterangan'], filters);

    const byPelanggan = {};
    flat.forEach(p => {
      const key = p.pelangganId || p.namaPelanggan || 'unknown';
      if (!byPelanggan[key]) {
        byPelanggan[key] = { nama: p.namaPelanggan || 'Tidak diketahui', items: [], total: 0 };
      }
      byPelanggan[key].items.push(p);
      byPelanggan[key].total += p.outstanding;
    });
    const groups = Object.values(byPelanggan);
    let html = '';
    if (groups.length === 0) {
      html = `<div class="bg-white rounded-xl border p-8 text-center text-gray-400">Tidak ada piutang yang belum lunas</div>`;
    } else {
      groups.forEach(g => {
        html += `
          <div class="bg-white rounded-xl border border-gray-200 mb-4 overflow-hidden">
            <div class="px-5 py-3 bg-gray-50 border-b flex justify-between items-center">
              <h4 class="font-semibold">${Utils.escapeHtml(g.nama)}</h4>
              <span class="text-primary-600 font-bold">${Utils.formatRupiah(g.total)}</span>
            </div>
            <table class="data-table">
              <thead><tr>
                ${TableUI.th('piutang','noTransaksi','No. Transaksi')}
                ${TableUI.th('piutang','tanggal','Tanggal')}
                ${TableUI.th('piutang','totalHargaPPN','Total Tagihan','text-right')}
                ${TableUI.th('piutang','outstanding','Sisa Piutang','text-right')}
                <th>Aksi</th>
              </tr></thead>
              <tbody>
                ${g.items.map(it => `
                  <tr>
                    <td>
                      <a href="#" class="text-primary-600 hover:underline font-medium"
                         onclick="event.preventDefault();Laporan.terimaPiutang('${it.id}')">
                        ${Utils.escapeHtml(it.noTransaksi)}
                      </a>
                    </td>
                    <td>${Utils.formatDate(it.tanggal)}</td>
                    <td class="text-right">${Utils.formatRupiah(it.totalHargaPPN)}</td>
                    <td class="text-right font-semibold text-primary-600">${Utils.formatRupiah(it.outstanding)}</td>
                    <td>
                      <button onclick="Laporan.terimaPiutang('${it.id}')" class="px-3 py-1 text-xs bg-success-500 text-white rounded-lg hover:bg-success-600">Terima</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>`;
      });
    }

    const grandTotal = groups.reduce((s, g) => s + g.total, 0);
    container.innerHTML = `
      <div class="mb-4 flex flex-wrap justify-between items-center gap-3">
        <p class="text-sm text-gray-500">Klik No. Transaksi atau tombol Terima untuk membuka form Kas & Bank</p>
        <div class="text-right">
          <span class="text-sm text-gray-500">Total Piutang Outstanding</span>
          <p class="text-xl font-bold text-primary-600">${Utils.formatRupiah(grandTotal)}</p>
        </div>
      </div>
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
        ${TableUI.toolbar('piutang', { searchPlaceholder: 'Cari no. transaksi, pelanggan...', filters, total: totalBeforeFilter, shown: flat.length })}
      </div>
      ${html}
    `;
  },

  async terimaPiutang(penjualanId) {
    let p = DB.find('penjualan', penjualanId);
    if (!p && typeof DB.fetchRecord === 'function') {
      try { p = await DB.fetchRecord('penjualan', penjualanId); } catch (_) {}
    }
    if (!p) {
      Utils.showToast('Faktur penjualan tidak ditemukan. Muat ulang Modul Piutang.', 'error');
      return;
    }
    const outstanding = Utils.getPiutangOutstanding(penjualanId);
    if (!(outstanding > 0)) {
      Utils.showToast('Piutang sudah lunas atau nominal 0.', 'error');
      return;
    }
    const akunPiutang = DB.get('akun').find(a => a.noAkun === '1-1200' || (a.namaAkun || '').toLowerCase().includes('piutang'));
    if (!akunPiutang) {
      Utils.showToast('Akun 1-1200 Piutang Usaha tidak ditemukan di Daftar Akun. Tambahkan dulu agar jurnal terbentuk.', 'error');
    }
    Transaksi.addKasBank({
      tipe: 'Penerimaan Piutang',
      noTransaksi: p.noTransaksi,
      pemohon: p.namaPelanggan,
      nilai: outstanding,
      keterangan: `Penerimaan piutang ${p.noTransaksi}`,
      refId: penjualanId,
      refTipe: 'penjualan',
      proyekId: p.proyekId || '',
      tanggal: Utils.today(),
      // WAJIB: akun lawan kas agar baris jurnal + form terisi
      akunTransaksiId: akunPiutang ? akunPiutang.id : '',
      namaAkunTransaksi: akunPiutang ? akunPiutang.namaAkun : 'Piutang Usaha'
    });
  },

  // ========== PERSEDIAAN (PERPETUAL) ==========
  async renderPersediaan(container) {
    container.innerHTML = '<div class="p-8 text-center text-gray-400"><i class="fas fa-spinner fa-spin"></i> Menghitung stok...</div>';
    if (typeof Utils.ensureStockSources === 'function') await Utils.ensureStockSources();
    try {
      const ids = (DB.get('produk') || []).map(p => p.id);
      if (typeof Utils.fetchStocksFromServer === 'function') {
        await Utils.fetchStocksFromServer(ids);
      }
    } catch (_) {}

    const allProduk = DB.get('produk').map(p => {
      const isJasa = typeof Utils.isServiceProduct === 'function' && Utils.isServiceProduct(p);
      if (isJasa) {
        return {
          ...p,
          masuk: 0,
          keluar: 0,
          saldo: '—',
          avgCost: 0,
          nilai: 0,
          lowStock: false,
          isJasa: true
        };
      }
      const stock = Utils.getStock(p.id);
      const perBranch = typeof Utils.getStockPerBranch === 'function' ? Utils.getStockPerBranch(p.id) : [];
      const user = DB.currentUser || {};
      const branchOnly = user.branch_id && !user.isHq && user.role !== 'admin';
      const mine = branchOnly
        ? (perBranch.find(b => String(b.branch_id) === String(user.branch_id)) || { saldo: 0, masuk: 0, keluar: 0, nilai: 0 })
        : null;
      const branchLabel = perBranch.map(b => `${b.branchNama}: ${b.saldo}`).join(' · ') || '—';
      const min = Number(p.stokMinimum) || 0;
      return {
        ...p,
        masuk: mine ? mine.masuk : stock.masuk,
        keluar: mine ? mine.keluar : stock.keluar,
        saldo: mine ? mine.saldo : stock.saldo,
        avgCost: stock.avgCost,
        nilai: mine ? mine.nilai : stock.nilai,
        branchLabel,
        lowStock: min > 0 && (mine ? mine.saldo : stock.saldo) < min,
        isJasa: false
      };
    });
    const kategoriOpts = [...new Set(allProduk.map(p => p.kategori).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const filters = [{ key: 'kategori', label: 'Kategori', options: kategoriOpts }];
    const items = TableUI.process('persediaan', allProduk, ['sku', 'namaProduk', 'kategori', 'merek', 'satuan'], filters);
    const totalNilai = items.reduce((s, p) => s + (Number(p.nilai) || 0), 0);
    const lowCount = allProduk.filter(p => p.lowStock).length;

    const rows = items.map(p => `<tr class="${p.lowStock ? 'bg-amber-50' : ''}">
      <td>${Utils.escapeHtml(p.sku || '-')}</td>
      <td>
        ${Utils.escapeHtml(p.namaProduk)}
        ${p.lowStock ? '<span class="ml-1 text-xs text-amber-600 font-medium">⚠ Min</span>' : ''}
      </td>
      <td>${Utils.escapeHtml(p.kategori || '-')}</td>
      <td>${Utils.escapeHtml(p.satuan || '-')}</td>
      <td class="text-xs text-gray-600">${Utils.escapeHtml(p.branchLabel || '—')}</td>
      <td class="text-right text-success-600">${Utils.formatNumber(p.masuk)}</td>
      <td class="text-right text-danger-500">${Utils.formatNumber(p.keluar)}</td>
      <td class="text-right font-bold ${p.saldo < 0 ? 'text-danger-500' : ''}">${Utils.formatNumber(p.saldo)}</td>
      <td class="text-right">${Utils.formatRupiah(p.avgCost)}</td>
      <td class="text-right font-medium">${Utils.formatRupiah(p.nilai)}</td>
      <td class="actions">
        <button onclick="Laporan.viewKartuStok('${p.id}')" class="text-primary-600 px-1" title="Kartu Stok"><i class="fas fa-book"></i></button>
        <button onclick="Laporan.addPenyesuaianStok('${p.id}')" class="text-primary-600 px-1" title="Penyesuaian"><i class="fas fa-sliders-h"></i></button>
      </td>
    </tr>`).join('') || `<tr><td colspan="10" class="text-center text-gray-400 py-8">Tidak ada data produk</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
          <div>
            <h3 class="font-semibold">Persediaan (Metode Perpetual) <span class="text-gray-400 font-normal">(${allProduk.length})</span></h3>
            <p class="text-xs text-gray-500 mt-1">
              Mutasi: <strong>Penerimaan</strong> (masuk) · <strong>Pengiriman</strong> (keluar) · <strong>Penyesuaian</strong>.
              Valuasi: <strong>rata-rata bergerak</strong>.
            </p>
            ${lowCount ? `<p class="text-xs text-amber-600 mt-1"><i class="fas fa-exclamation-triangle"></i> ${lowCount} produk di bawah stok minimum</p>` : ''}
          </div>
          <div class="text-right">
            <p class="text-xs text-gray-500">Total Nilai Persediaan</p>
            <p class="text-lg font-bold text-primary-700">${Utils.formatRupiah(totalNilai)}</p>
            <button onclick="Laporan.addPenyesuaianStok()" class="mt-2 px-3 py-1.5 text-xs bg-gray-100 hover:bg-gray-200 rounded-lg">
              <i class="fas fa-sliders-h"></i> Penyesuaian Stok
            </button>
          </div>
        </div>
        ${TableUI.toolbar('persediaan', { searchPlaceholder: 'Cari SKU, nama produk, kategori...', filters, total: allProduk.length, shown: items.length })}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('persediaan','sku','SKU')}
              ${TableUI.th('persediaan','namaProduk','Nama Produk')}
              ${TableUI.th('persediaan','kategori','Kategori')}
              ${TableUI.th('persediaan','satuan','Satuan')}
              <th>Stok per Cabang</th>
              ${TableUI.th('persediaan','masuk','Masuk','text-right')}
              ${TableUI.th('persediaan','keluar','Keluar','text-right')}
              ${TableUI.th('persediaan','saldo','Saldo','text-right')}
              ${TableUI.th('persediaan','avgCost','HPP Rata2','text-right')}
              ${TableUI.th('persediaan','nilai','Nilai','text-right')}
              <th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  viewKartuStok(produkId) {
    const prod = DB.find('produk', produkId);
    if (!prod) return;
    const stock = Utils.getStock(produkId);
    const rows = (stock.movements || []).map((m, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${Utils.formatDate(m.tanggal)}</td>
        <td><span class="badge ${m.tipe === 'Masuk' ? 'badge-success' : 'badge-warning'}">${m.tipe}</span></td>
        <td>${Utils.escapeHtml(m.sumber)}</td>
        <td>${Utils.escapeHtml(m.noRef || '-')}</td>
        <td class="text-right">${m.tipe === 'Masuk' ? Utils.formatNumber(m.qty) : ''}</td>
        <td class="text-right">${m.tipe === 'Keluar' ? Utils.formatNumber(m.qty) : ''}</td>
        <td class="text-right">${Utils.formatRupiah(m.unitCost)}</td>
        <td class="text-right font-medium">${Utils.formatNumber(m.saldoAfter)}</td>
        <td class="text-right">${Utils.formatRupiah(m.avgCostAfter)}</td>
      </tr>
    `).join('') || `<tr><td colspan="10" class="text-center text-gray-400 py-6">Belum ada mutasi stok</td></tr>`;

    App.openModal(`Kartu Stok — ${Utils.escapeHtml(prod.namaProduk)}`, `
      <div class="text-sm grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">SKU</p><p class="font-medium">${Utils.escapeHtml(prod.sku || '-')}</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Saldo</p><p class="font-bold text-lg">${Utils.formatNumber(stock.saldo)} ${Utils.escapeHtml(prod.satuan || '')}</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">HPP Rata-rata</p><p class="font-medium">${Utils.formatRupiah(stock.avgCost)}</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Nilai Persediaan</p><p class="font-medium">${Utils.formatRupiah(stock.nilai)}</p></div>
      </div>
      <div class="overflow-x-auto max-h-96">
        <table class="data-table text-xs">
          <thead><tr>
            <th>No</th><th>Tanggal</th><th>Tipe</th><th>Sumber</th><th>No. Ref</th>
            <th class="text-right">Masuk</th><th class="text-right">Keluar</th>
            <th class="text-right">Harga/HPP</th><th class="text-right">Saldo</th><th class="text-right">Avg Cost</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `, null);
    document.getElementById('modal-save').classList.add('hidden');
  },

  addPenyesuaianStok(produkId = null) {
    const produkOpts = DB.get('produk').map(p =>
      `<option value="${p.id}" ${produkId && String(p.id) === String(produkId) ? 'selected' : ''}>${Utils.escapeHtml(p.sku || '')} — ${Utils.escapeHtml(p.namaProduk)}</option>`
    ).join('');
    const noTrans = Utils.generateNo('ADJ', DB.load().counters.stokPenyesuaian || 1);
    App.openModal('Penyesuaian Stok', `
      <div class="form-grid text-sm">
        <div class="form-group"><label>No. Bukti</label><input name="noTransaksi" value="${noTrans}" readonly class="bg-gray-50"></div>
        <div class="form-group"><label>Tanggal *</label><input type="date" name="tanggal" value="${Utils.today()}" required></div>
        <div class="form-group col-span-full"><label>Produk *</label>
          <select name="produkId" required><option value="">-- Pilih --</option>${produkOpts}</select>
        </div>
        <div class="form-group"><label>Jenis *</label>
          <select name="jenis">
            <option value="masuk">Penambahan (+)</option>
            <option value="keluar">Pengurangan (−)</option>
          </select>
        </div>
        <div class="form-group"><label>Quantity *</label><input type="number" name="qty" min="0" step="any" required></div>
        <div class="form-group"><label>Harga/Unit (opsional)</label><input type="number" name="unitCost" min="0" step="any" placeholder="Untuk penambahan"></div>
        <div class="form-group col-span-full"><label>Keterangan</label><input name="keterangan" placeholder="Opname, rusak, hilang, dll."></div>
      </div>
      <p class="text-xs text-gray-400 mt-2">Penyesuaian memengaruhi saldo perpetual & nilai rata-rata bergerak.</p>
    `, () => {
      const form = document.getElementById('modal-body');
      const pid = form.querySelector('[name="produkId"]').value;
      const jenis = form.querySelector('[name="jenis"]').value;
      let qty = Utils.parseNumber(form.querySelector('[name="qty"]').value);
      if (!pid || qty <= 0) { Utils.showToast('Produk dan qty wajib', 'error'); return; }
      if (jenis === 'keluar') {
        const s = Utils.getStock(pid);
        if (qty > s.saldo + 1e-9) {
          Utils.showToast(`Stok tidak cukup (saldo ${Utils.formatNumber(s.saldo)})`, 'error');
          return;
        }
        qty = -qty;
      }
      let unitCost = Utils.parseNumber(form.querySelector('[name="unitCost"]').value);
      if (jenis === 'masuk' && !unitCost) unitCost = Utils.getStock(pid).avgCost || Utils.getLastPurchasePrice(pid);
      DB.add('stokPenyesuaian', {
        noTransaksi: form.querySelector('[name="noTransaksi"]').value,
        tanggal: form.querySelector('[name="tanggal"]').value,
        produkId: pid,
        qty,
        unitCost: unitCost || 0,
        keterangan: form.querySelector('[name="keterangan"]').value
      });
      Utils.showToast('Penyesuaian stok disimpan');
      App.closeModal();
      App.navigate('persediaan');
    });
  },


  // ========== JURNAL UMUM ==========
  async renderJurnal(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    // restore period from session if any
    const savedBulan = sessionStorage.getItem('jurnal_bulan') || '';
    const savedTahun = sessionStorage.getItem('jurnal_tahun') || String(curYear);

    const st = TableUI.getState('jurnal');
    let pageData = { items: DB.get('jurnal'), total: DB.getCount('jurnal'), page: 1, totalPages: 1 };
    if (DB.isServerMode) {
      try {
        const listOpts = {
          page: st.page || 1,
          limit: st.limit || 50,
          sort: 'tanggal',
          order: 'desc'
        };
        if (st.search) listOpts.q = st.search;
        // Filter tahun/bulan lewat rentang tanggal (jangan q=tahun — bisa salah match & seolah data hilang)
        if (savedTahun && savedBulan) {
          const last = new Date(Number(savedTahun), Number(savedBulan), 0).getDate();
          listOpts.start = `${savedTahun}-${savedBulan}-01`;
          listOpts.end = `${savedTahun}-${savedBulan}-${String(last).padStart(2, '0')}`;
        } else if (savedTahun) {
          listOpts.start = `${savedTahun}-01-01`;
          listOpts.end = `${savedTahun}-12-31`;
        }
        pageData = await DB.fetchList('jurnal', listOpts);
      } catch (e) { console.error(e); }
    }

    let allJurnal = (pageData.items || []).map(j => ({
      ...j,
      totalDebit: (j.entries || []).reduce((s, e) => s + (e.debit || 0), 0)
    }));

    // Filter periode
    if (savedTahun) {
      allJurnal = allJurnal.filter(j => String(j.tanggal || '').startsWith(String(savedTahun)));
    }
    if (savedBulan) {
      const ym = `${savedTahun || curYear}-${savedBulan}`;
      allJurnal = allJurnal.filter(j => String(j.tanggal || '').startsWith(ym));
    }

    const tipeOpts = [...new Set(allJurnal.map(j => j.tipeTransaksi).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const statusOpts = [
      { v: 'Draft', l: 'Draft' }, { v: 'Approved', l: 'Approved' }, { v: 'Posted', l: 'Posted' }
    ];
    const filters = [
      { key: 'status', label: 'Status', options: statusOpts },
      { key: 'tipeTransaksi', label: 'Tipe', options: tipeOpts }
    ];
    const items = TableUI.process('jurnal', allJurnal, ['noJurnal', 'noTransaksi', 'tipeTransaksi', 'keterangan', 'status'], filters);

    const years = [];
    for (let y = curYear; y >= curYear - 10; y--) years.push(y);
    const months = [
      { v: '', l: 'Semua bulan' },
      { v: '01', l: 'Januari' }, { v: '02', l: 'Februari' }, { v: '03', l: 'Maret' },
      { v: '04', l: 'April' }, { v: '05', l: 'Mei' }, { v: '06', l: 'Juni' },
      { v: '07', l: 'Juli' }, { v: '08', l: 'Agustus' }, { v: '09', l: 'September' },
      { v: '10', l: 'Oktober' }, { v: '11', l: 'November' }, { v: '12', l: 'Desember' }
    ];

    const rows = items.map(j => {
      const statusBadge = j.status === 'Draft' ? 'badge-warning' :
                          j.status === 'Approved' ? 'badge-info' : 'badge-success';
      return `<tr>
        <td>${Utils.formatDate(j.tanggal)}</td>
        <td class="font-medium">${Utils.escapeHtml(j.noJurnal)}</td>
        <td class="text-xs text-gray-600">${Utils.escapeHtml(this.formatBranch(j))}</td>
        <td><span class="badge badge-info">${Utils.escapeHtml(j.tipeTransaksi)}</span></td>
        <td>${Utils.escapeHtml(j.noTransaksi)}</td>
        <td class="text-right">${Utils.formatRupiah(j.totalDebit)}</td>
        <td><span class="badge ${statusBadge}">${j.status}</span></td>
        <td class="actions">
          <button onclick="Laporan.viewJurnal('${j.id}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
          ${j.status === 'Draft' ? `
            <button onclick="Laporan.approveJurnal('${j.id}')" class="text-success-600 px-1" title="Approve & Post"><i class="fas fa-check"></i></button>
            ${(typeof Laporan.isModuleGeneratedJurnal === 'function' && Laporan.isModuleGeneratedJurnal(j)) ? `
              <span class="text-[10px] text-gray-400 px-1" title="Jurnal dari modul — hapus lewat modul asal"><i class="fas fa-lock"></i></span>
            ` : `
              <button onclick="Laporan.editJurnalManual('${j.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>
              <button onclick="Laporan.deleteJurnal('${j.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>
            `}
          ` : (j.status === 'Posted' || j.status === 'Approved') ? `
            <button onclick="Laporan.unpostJurnal('${j.id}')" class="text-amber-600 px-1" title="Unposting"><i class="fas fa-undo"></i></button>
          ` : ''}
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-8">Tidak ada data periode ini</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
          <div>
            <h3 class="font-semibold">Jurnal Umum <span class="text-gray-400 font-normal">(${items.length})</span></h3>
            <p class="text-xs text-gray-500 mt-1">Approve = Posted (terkunci). Unpost = kembali Draft. Export Excel per baris akun.</p>
          </div>
          <div class="flex flex-wrap items-end gap-2">
            <div>
              <label class="text-xs text-gray-500 block mb-1">Bulan</label>
              <select id="jurnal-bulan" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyJurnalPeriode()">
                ${months.map(m => `<option value="${m.v}" ${savedBulan === m.v ? 'selected' : ''}>${m.l}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="text-xs text-gray-500 block mb-1">Tahun</label>
              <select id="jurnal-tahun" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyJurnalPeriode()">
                ${years.map(y => `<option value="${y}" ${String(savedTahun) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
              </select>
            </div>
            <button onclick="Laporan.exportJurnalExcel()" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-file-excel"></i> Download Excel
            </button>
            <button onclick="Laporan.addJurnalManual()" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-plus"></i> Jurnal Manual
            </button>
          </div>
        </div>
        ${TableUI.toolbar('jurnal', { searchPlaceholder: 'Cari no. jurnal, no. transaksi, tipe...', filters, total: allJurnal.length, shown: items.length })}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('jurnal','tanggal','Tanggal')}
              ${TableUI.th('jurnal','noJurnal','No. Jurnal')}
              ${TableUI.th('jurnal','branchKode','Cabang')}
              ${TableUI.th('jurnal','tipeTransaksi','Tipe')}
              ${TableUI.th('jurnal','noTransaksi','No. Transaksi')}
              ${TableUI.th('jurnal','totalDebit','Nilai','text-right')}
              ${TableUI.th('jurnal','status','Status')}
              <th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  addJurnalManual() {
    this.openJurnalManualForm(null);
  },

  editJurnalManual(id) {
    const j = DB.find('jurnal', id);
    if (!j) return;
    if (typeof this.isModuleGeneratedJurnal === 'function' && this.isModuleGeneratedJurnal(j)) {
      Utils.showToast('Jurnal dari modul tidak bisa diedit di Jurnal Umum. Ubah lewat modul asal; di sini hanya Posting.', 'error');
      return;
    }
    if (j.status === 'Posted' || j.status === 'Approved') {
      Utils.showToast('Jurnal Posted tidak bisa diedit. Unpost terlebih dahulu.', 'error');
      return;
    }
    this.openJurnalManualForm(id);
  },

  async openJurnalManualForm(editId) {
    const existing = editId ? (DB.find('jurnal', editId) || (DB.isServerMode ? await DB.fetchRecord('jurnal', editId).catch(() => null) : null)) : null;
    const isEdit = !!existing;
    const akunOpts = DB.get('akun')
      .filter(a => a.tingkat == 4)
      .map(a => `<option value="${a.id}">${Utils.escapeHtml(a.noAkun)} — ${Utils.escapeHtml(a.namaAkun)}</option>`)
      .join('');
    window._jurnalAkunOpts = akunOpts;

    let noJurnal = existing ? existing.noJurnal : '';
    if (!isEdit) {
      try {
        noJurnal = await DB.fetchNextNoJurnal(Utils.today());
      } catch (e) {
        noJurnal = Utils.generateNo('JU', (DB.load().counters && DB.load().counters.jurnal) || 1);
        console.warn('next no jurnal fallback', e);
      }
    }
    const noTrans = existing ? (existing.noTransaksi || '') : ('MAN/' + String(noJurnal).replace(/\//g, '-'));
    const tipeVal = existing?.tipeTransaksi || 'Manual';
    const tipeList = [
      'Manual', 'Penyesuaian', 'Saldo Awal', 'Koreksi', 'Memorial',
      'Pembelian', 'Penjualan', 'Pengiriman', 'Penerimaan Kas', 'Pengeluaran Kas'
    ];
    // include existing tipe if not in list
    if (tipeVal && !tipeList.includes(tipeVal)) tipeList.unshift(tipeVal);

    App.openModal(isEdit ? `Edit Jurnal ${Utils.escapeHtml(noJurnal)}` : 'Input Jurnal Umum Manual', `
      <div class="form-grid mb-4 text-sm">
        <div class="form-group"><label>No. Jurnal</label>
          <input name="noJurnal" value="${Utils.escapeHtml(noJurnal)}" readonly class="bg-gray-50">
        </div>
        <div class="form-group"><label>Tanggal *</label>
          <input type="date" name="tanggal" value="${existing ? (existing.tanggal || '') : Utils.today()}" required>
        </div>
        <div class="form-group"><label>Tipe</label>
          <select name="tipeTransaksi">
            ${tipeList.map(tp => `<option value="${Utils.escapeHtml(tp)}" ${tipeVal === tp ? 'selected' : ''}>${Utils.escapeHtml(tp)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>No. Transaksi / Ref</label>
          <input name="noTransaksi" value="${Utils.escapeHtml(noTrans)}" placeholder="No. referensi">
        </div>
        <div class="form-group"><label>Proyek <span class="text-amber-600 text-xs">(untuk biaya proyek)</span></label>
          <select name="proyekId"><option value="">-- Opsional --</option>
            ${(DB.get('proyek')||[]).map(p => `<option value="${p.id}" ${existing && String(existing.proyekId)===String(p.id)?'selected':''}>${Utils.escapeHtml(p.noProyek)} - ${Utils.escapeHtml(p.namaProyek)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group col-span-full"><label>Keterangan</label>
          <input name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || '')}" placeholder="Uraian jurnal">
        </div>
      </div>

      <div class="mb-2 flex justify-between items-center">
        <h4 class="font-medium text-sm">Detail Akun <span class="text-gray-400 font-normal">(minimal 2 baris, Debit = Kredit)</span></h4>
        <button type="button" onclick="Laporan.addJurnalEntryLine()" class="text-sm text-primary-600"><i class="fas fa-plus"></i> Tambah Baris</button>
      </div>
      <div class="line-items overflow-x-auto">
        <table id="jurnal-entries" class="w-full text-sm">
          <thead>
            <tr class="bg-gray-50">
              <th class="text-left p-2">Akun</th>
              <th class="text-right p-2" width="130">Debit</th>
              <th class="text-right p-2" width="130">Kredit</th>
              <th width="40"></th>
            </tr>
          </thead>
          <tbody></tbody>
          <tfoot>
            <tr class="border-t font-semibold">
              <td class="p-2 text-right">Total</td>
              <td class="p-2 text-right" id="jurnal-total-debit">Rp 0</td>
              <td class="p-2 text-right" id="jurnal-total-kredit">Rp 0</td>
              <td></td>
            </tr>
            <tr>
              <td colspan="4" class="p-2 text-center text-xs" id="jurnal-balance-msg"></td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p class="text-xs text-gray-400 mt-2">Jurnal disimpan sebagai <strong>Draft</strong>. Gunakan Approve di daftar untuk mem-posting.</p>
    `, () => {
      const form = document.getElementById('modal-body');
      const tanggal = form.querySelector('[name="tanggal"]').value;
      if (!tanggal) { Utils.showToast('Tanggal wajib', 'error'); return; }

      const entries = [];
      let lineError = false;
      form.querySelectorAll('#jurnal-entries tbody tr').forEach(tr => {
        if (lineError) return;
        const akunId = tr.querySelector('.jurnal-akun')?.value;
        const debit = Utils.parseNumber(tr.querySelector('.jurnal-debit')?.value);
        const kredit = Utils.parseNumber(tr.querySelector('.jurnal-kredit')?.value);
        if (!akunId) return;
        if (debit <= 0 && kredit <= 0) return;
        if (debit > 0 && kredit > 0) {
          Utils.showToast('Satu baris hanya boleh Debit atau Kredit, bukan keduanya', 'error');
          lineError = true;
          return;
        }
        const akun = DB.find('akun', akunId);
        entries.push({
          akunId,
          noAkun: akun?.noAkun || '',
          namaAkun: akun?.namaAkun || '',
          debit: debit > 0 ? debit : 0,
          kredit: kredit > 0 ? kredit : 0
        });
      });
      if (lineError) return;

      if (entries.length < 2) {
        Utils.showToast('Minimal 2 baris akun', 'error');
        return;
      }
      const totalD = entries.reduce((s, e) => s + e.debit, 0);
      const totalK = entries.reduce((s, e) => s + e.kredit, 0);
      if (Math.round(totalD) !== Math.round(totalK)) {
        Utils.showToast(`Debit (${Utils.formatRupiah(totalD)}) ≠ Kredit (${Utils.formatRupiah(totalK)})`, 'error');
        return;
      }
      if (totalD <= 0) {
        Utils.showToast('Total jurnal harus > 0', 'error');
        return;
      }

      const proyekId = form.querySelector('[name="proyekId"]')?.value || '';
      const proyek = proyekId ? DB.find('proyek', proyekId) : null;
      const payload = {
        tanggal,
        noJurnal: form.querySelector('[name="noJurnal"]').value,
        tipeTransaksi: form.querySelector('[name="tipeTransaksi"]').value || 'Manual',
        noTransaksi: form.querySelector('[name="noTransaksi"]').value || form.querySelector('[name="noJurnal"]').value,
        keterangan: form.querySelector('[name="keterangan"]').value,
        proyekId: proyekId || '',
        namaProyek: proyek?.namaProyek || '',
        entries,
        status: existing?.status || 'Draft',
        manual: true,
        sumber: 'MANUAL'
      };

      const btn = form.querySelector('button[type="submit"]') || form.closest('.modal')?.querySelector('.btn-primary');
      if (form.dataset.saving === '1') return;
      form.dataset.saving = '1';
      if (btn) { btn.disabled = true; btn.classList.add('opacity-60'); }

      (async () => {
        try {
          // Cek duplikat no jurnal di cache + server path
          const nj = String(payload.noJurnal || '').trim();
          const dup = (DB.get('jurnal') || []).find(j =>
            String(j.noJurnal || '').trim() === nj &&
            (!isEdit || String(j.id) !== String(editId))
          );
          if (dup) {
            // Ambil nomor baru dari server
            const fresh = await DB.fetchNextNoJurnal(payload.tanggal);
            payload.noJurnal = fresh;
            const inp = form.querySelector('[name="noJurnal"]');
            if (inp) inp.value = fresh;
            Utils.showToast('No. Jurnal diganti ke ' + fresh + ' karena bentrok', 'error');
          }

          if (isEdit) {
            await DB.updateAsync('jurnal', editId, {
              ...payload,
              status: 'Draft'
            });
            Utils.showToast('Jurnal manual berhasil diupdate');
          } else {
            // Re-fetch nomor final dari server sebelum create
            try {
              payload.noJurnal = await DB.fetchNextNoJurnal(payload.tanggal);
              const inp = form.querySelector('[name="noJurnal"]');
              if (inp) inp.value = payload.noJurnal;
            } catch (_) {}
            if (!payload.id) payload.id = DB.nextId('jurnal');
            await DB.addAsync('jurnal', {
              ...payload,
              status: 'Draft'
            });
            Utils.showToast('Jurnal manual berhasil disimpan (Draft) — ' + payload.noJurnal);
          }
          App.closeModal();
          App.navigate('jurnal');
        } catch (e) {
          if (e && e.message === 'invalid line') return;
          console.error(e);
          Utils.showToast(e.message || 'Gagal menyimpan jurnal', 'error');
          form.dataset.saving = '0';
          if (btn) { btn.disabled = false; btn.classList.remove('opacity-60'); }
        }
      })();
    });

    setTimeout(() => {
      const init = existing?.entries?.length ? existing.entries : [{}, {}];
      init.forEach(e => Laporan.addJurnalEntryLine(e));
      Laporan.recalcJurnalEntries();
    }, 80);
  },

  addJurnalEntryLine(item = null) {
    const tbody = document.querySelector('#jurnal-entries tbody');
    if (!tbody) return;
    const tr = document.createElement('tr');
    const debit = item && item.debit ? item.debit : '';
    const kredit = item && item.kredit ? item.kredit : '';
    const akunId = item?.akunId ? String(item.akunId) : '';
    tr.innerHTML = `
      <td class="p-1">
        <select class="jurnal-akun w-full border rounded px-2 py-1.5 text-sm">
          <option value="">-- Pilih akun --</option>
          ${window._jurnalAkunOpts || ''}
        </select>
      </td>
      <td class="p-1">
        <input type="number" class="jurnal-debit w-full border rounded px-2 py-1.5 text-sm text-right" min="0" step="any" value="${debit}"
          oninput="Laporan.onJurnalAmountInput(this, 'debit')">
      </td>
      <td class="p-1">
        <input type="number" class="jurnal-kredit w-full border rounded px-2 py-1.5 text-sm text-right" min="0" step="any" value="${kredit}"
          oninput="Laporan.onJurnalAmountInput(this, 'kredit')">
      </td>
      <td class="p-1 text-center">
        <button type="button" onclick="this.closest('tr').remove(); Laporan.recalcJurnalEntries();" class="text-danger-500 px-1" title="Hapus">
          <i class="fas fa-times"></i>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
    if (akunId) {
      const sel = tr.querySelector('.jurnal-akun');
      if (sel) sel.value = akunId;
    }
  },

  onJurnalAmountInput(el, side) {
    const tr = el.closest('tr');
    if (!tr) return;
    const val = Utils.parseNumber(el.value);
    if (val > 0) {
      if (side === 'debit') tr.querySelector('.jurnal-kredit').value = '';
      else tr.querySelector('.jurnal-debit').value = '';
    }
    this.recalcJurnalEntries();
  },

  recalcJurnalEntries() {
    let d = 0, k = 0;
    document.querySelectorAll('#jurnal-entries tbody tr').forEach(tr => {
      d += Utils.parseNumber(tr.querySelector('.jurnal-debit')?.value);
      k += Utils.parseNumber(tr.querySelector('.jurnal-kredit')?.value);
    });
    const elD = document.getElementById('jurnal-total-debit');
    const elK = document.getElementById('jurnal-total-kredit');
    const elMsg = document.getElementById('jurnal-balance-msg');
    if (elD) elD.textContent = Utils.formatRupiah(d);
    if (elK) elK.textContent = Utils.formatRupiah(k);
    if (elMsg) {
      if (d === 0 && k === 0) {
        elMsg.textContent = '';
        elMsg.className = 'p-2 text-center text-xs';
      } else if (Math.round(d) === Math.round(k)) {
        elMsg.textContent = '✓ Balance (Debit = Kredit)';
        elMsg.className = 'p-2 text-center text-xs text-green-600 font-medium';
      } else {
        elMsg.textContent = `✗ Tidak balance — selisih ${Utils.formatRupiah(Math.abs(d - k))}`;
        elMsg.className = 'p-2 text-center text-xs text-danger-500 font-medium';
      }
    }
  },

  applyJurnalPeriode() {
    const bulan = document.getElementById('jurnal-bulan')?.value || '';
    const tahun = document.getElementById('jurnal-tahun')?.value || '';
    sessionStorage.setItem('jurnal_bulan', bulan);
    sessionStorage.setItem('jurnal_tahun', tahun);
    App.navigate('jurnal');
  },

  /** Ambil jurnal sesuai filter periode di UI / session */
  getJurnalByPeriode() {
    const bulan = sessionStorage.getItem('jurnal_bulan') || document.getElementById('jurnal-bulan')?.value || '';
    const tahun = sessionStorage.getItem('jurnal_tahun') || document.getElementById('jurnal-tahun')?.value || '';
    let list = DB.get('jurnal').slice();
    if (tahun) list = list.filter(j => String(j.tanggal || '').startsWith(String(tahun)));
    if (bulan && tahun) list = list.filter(j => String(j.tanggal || '').startsWith(`${tahun}-${bulan}`));
    else if (bulan) {
      const y = tahun || new Date().getFullYear();
      list = list.filter(j => String(j.tanggal || '').startsWith(`${y}-${bulan}`));
    }
    list.sort((a, b) => String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || String(a.noJurnal || '').localeCompare(String(b.noJurnal || '')));
    return { list, bulan, tahun };
  },

  /**
   * Export jurnal ke Excel (CSV UTF-8 BOM, delimiter ; untuk Excel Indonesia)
   * Satu baris per akun (detail entries)
   */
  exportJurnalExcel() {
    const { list, bulan, tahun } = this.getJurnalByPeriode();
    if (!list.length) {
      Utils.showToast('Tidak ada data jurnal untuk periode ini', 'error');
      return;
    }

    const headers = [
      'No Jurnal', 'Tanggal', 'Tipe', 'No Transaksi', 'Status', 'Keterangan',
      'No Akun', 'Nama Akun', 'Debit', 'Kredit'
    ];

    const esc = (v) => {
      const s = v == null ? '' : String(v);
      if (/[;"\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };

    const rows = [headers.join(';')];
    list.forEach(j => {
      const entries = (j.entries && j.entries.length) ? j.entries : [{ noAkun: '', namaAkun: '', debit: 0, kredit: 0 }];
      entries.forEach(e => {
        rows.push([
          esc(j.noJurnal),
          esc(j.tanggal || ''),
          esc(j.tipeTransaksi || ''),
          esc(j.noTransaksi || ''),
          esc(j.status || ''),
          esc(j.keterangan || ''),
          esc(e.noAkun || ''),
          esc(e.namaAkun || ''),
          esc(Number(e.debit) || 0),
          esc(Number(e.kredit) || 0)
        ].join(';'));
      });
    });

    const bom = '\uFEFF';
    const csv = bom + rows.join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const label = bulan && tahun ? `${tahun}-${bulan}` : (tahun || 'all');
    a.href = url;
    a.download = `Jurnal_Umum_${label}_${Utils.today()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    Utils.showToast(`Excel diunduh (${list.length} jurnal, ${rows.length - 1} baris)`);
  },


  async viewJurnal(id) {
    let j = DB.find('jurnal', id);
    if (!j && typeof DB.fetchRecord === 'function') {
      try { j = await DB.fetchRecord('jurnal', id); } catch (_) {}
    }
    if (!j) {
      Utils.showToast('Jurnal tidak ditemukan', 'error');
      return;
    }
    // Lengkapi noAkun / namaAkun dari master jika kosong (jurnal lama / sync hanya kirim akunId)
    const resolveAkun = (e) => {
      let noAkun = e.noAkun || e.kodeAkun || '';
      let namaAkun = e.namaAkun || e.nama || '';
      if ((!noAkun || !namaAkun) && e.akunId) {
        const a = DB.find('akun', e.akunId);
        if (a) {
          if (!noAkun) noAkun = a.noAkun || '';
          if (!namaAkun) namaAkun = a.namaAkun || a.nama || '';
        }
      }
      return { noAkun, namaAkun };
    };
    const entriesHtml = (j.entries || []).map(e => {
      const { noAkun, namaAkun } = resolveAkun(e);
      return `
      <tr>
        <td>${Utils.escapeHtml(noAkun || '—')}</td>
        <td>${Utils.escapeHtml(namaAkun || (e.akunId ? '(' + e.akunId + ')' : '—'))}</td>
        <td class="text-right">${e.debit ? Utils.formatRupiah(e.debit) : ''}</td>
        <td class="text-right">${e.kredit ? Utils.formatRupiah(e.kredit) : ''}</td>
      </tr>`;
    }).join('');
    const totalD = (j.entries || []).reduce((s, e) => s + (Number(e.debit) || 0), 0);
    const totalK = (j.entries || []).reduce((s, e) => s + (Number(e.kredit) || 0), 0);

    App.openModal(`Jurnal ${Utils.escapeHtml(j.noJurnal || id)}`, `
      <div class="text-sm grid grid-cols-2 gap-2 mb-4">
        <div><span class="text-gray-500">Tanggal:</span> ${Utils.formatDate(j.tanggal)}</div>
        <div><span class="text-gray-500">Status:</span> <span class="badge ${j.status==='Draft'?'badge-warning':'badge-success'}">${Utils.escapeHtml(j.status || '')}</span></div>
        <div><span class="text-gray-500">Tipe:</span> ${Utils.escapeHtml(j.tipeTransaksi || '')}</div>
        <div><span class="text-gray-500">No. Transaksi:</span> ${Utils.escapeHtml(j.noTransaksi || '')}</div>
        <div class="col-span-2"><span class="text-gray-500">Keterangan:</span> ${Utils.escapeHtml(j.keterangan || '-')}</div>
      </div>
      <table class="data-table">
        <thead><tr><th>No. Akun</th><th>Nama Akun</th><th class="text-right">Debit</th><th class="text-right">Kredit</th></tr></thead>
        <tbody>${entriesHtml || '<tr><td colspan="4" class="text-center text-gray-400">Tidak ada baris</td></tr>'}</tbody>
        <tfoot>
          <tr class="font-bold border-t-2">
            <td colspan="2" class="text-right">Total</td>
            <td class="text-right">${Utils.formatRupiah(totalD)}</td>
            <td class="text-right">${Utils.formatRupiah(totalK)}</td>
          </tr>
        </tfoot>
      </table>
      ${Math.abs(totalD - totalK) > 1 ? '<p class="mt-2 text-danger-500 text-sm"><i class="fas fa-exclamation-triangle"></i> Debit ≠ Kredit!</p>' : ''}
    `, null);
    document.getElementById('modal-save')?.classList.add('hidden');
  },

  async approveJurnal(id) {
    let j = DB.find('jurnal', id);
    if (!j && typeof DB.fetchRecord === 'function') {
      try { j = await DB.fetchRecord('jurnal', id); } catch (_) {}
    }
    if (!j) {
      Utils.showToast('Jurnal tidak ditemukan. Muat ulang halaman.', 'error');
      return;
    }
    if (typeof this.isPosJurnal === 'function' && this.isPosJurnal(j)) {
      Utils.showToast('Jurnal POS dikelola sistem. Tidak perlu approve manual.', 'error');
      return;
    }
    if (j.status === 'Posted' || j.status === 'Approved') {
      Utils.showToast('Jurnal sudah Posted', 'error');
      return;
    }
    const totalD = (j.entries || []).reduce((s, e) => s + (Number(e.debit) || 0), 0);
    const totalK = (j.entries || []).reduce((s, e) => s + (Number(e.kredit) || 0), 0);
    if (!(j.entries || []).length) {
      Utils.showToast('Jurnal kosong (tidak ada baris akun). Tidak bisa diposting.', 'error');
      return;
    }
    if (Math.abs(totalD - totalK) > 1) {
      Utils.showToast('Jurnal tidak seimbang. Tidak bisa diposting.', 'error');
      return;
    }
    if (!Utils.confirm('Approve dan post jurnal ini?\n\nSetelah Posted, faktur/transaksi sumber tidak bisa dihapus sampai di-Unpost.')) return;
    try {
      if (typeof DB.updateAsync === 'function') {
        await DB.updateAsync('jurnal', id, { status: 'Posted', postedAt: new Date().toISOString() });
      } else {
        DB.update('jurnal', id, { status: 'Posted', postedAt: new Date().toISOString() });
      }
      Utils.showToast('Jurnal berhasil di-posting. Transaksi sumber terkunci.');
      App.navigate('jurnal');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal posting jurnal', 'error');
    }
  },

  async unpostJurnal(id) {
    let j = DB.find('jurnal', id);
    if (!j && typeof DB.fetchRecord === 'function') {
      try { j = await DB.fetchRecord('jurnal', id); } catch (_) {}
    }
    if (!j) {
      Utils.showToast('Jurnal tidak ditemukan. Muat ulang halaman.', 'error');
      return;
    }
    if (typeof this.isPosJurnal === 'function' && this.isPosJurnal(j)) {
      Utils.showToast('Jurnal POS terkunci. Koreksi hanya lewat Kasir POS → Riwayat (Edit/Hapus).', 'error');
      return;
    }
    if (j.status !== 'Posted' && j.status !== 'Approved') {
      Utils.showToast('Hanya jurnal Posted yang bisa di-Unpost', 'error');
      return;
    }
    if (!Utils.confirm('Unpost jurnal ini?\n\nStatus kembali ke Draft. Transaksi sumber bisa diubah/dihapus lagi.')) return;
    try {
      if (typeof DB.updateAsync === 'function') {
        await DB.updateAsync('jurnal', id, { status: 'Draft', postedAt: null, unpostedAt: new Date().toISOString() });
      } else {
        DB.update('jurnal', id, { status: 'Draft', postedAt: null, unpostedAt: new Date().toISOString() });
      }
      Utils.showToast('Jurnal berhasil di-Unpost (status Draft)');
      App.navigate('jurnal');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal unpost jurnal', 'error');
    }
  },

  async deleteJurnal(id) {
    let j = DB.find('jurnal', id);
    if (!j && typeof DB.fetchRecord === 'function') {
      try { j = await DB.fetchRecord('jurnal', id); } catch (_) {}
    }
    if (!j) {
      Utils.showToast('Jurnal tidak ditemukan. Muat ulang halaman.', 'error');
      return;
    }
    if (typeof this.isModuleGeneratedJurnal === 'function' && this.isModuleGeneratedJurnal(j)) {
      Utils.showToast(
        'Jurnal ini dibentuk modul transaksi. Hapus lewat modul asal (Faktur, Pengiriman, Kas & Bank, dll.), bukan dari Jurnal Umum.',
        'error'
      );
      return;
    }
    if (j.status === 'Posted' || j.status === 'Approved') {
      Utils.showToast('Jurnal Posted tidak bisa dihapus. Unpost terlebih dahulu.', 'error');
      return;
    }
    if (!Utils.confirm('Hapus jurnal draft ini?')) return;
    try {
      if (typeof DB.removeAsync === 'function') {
        await DB.removeAsync('jurnal', id);
      } else {
        DB.remove('jurnal', id);
      }
      Utils.showToast('Jurnal dihapus');
      App.navigate('jurnal');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menghapus jurnal', 'error');
    }
  },

  isPosJurnal(j) {
    return false; // modul POS dihapus
  },

  /** Jurnal dari modul transaksi — hapus/edit hanya lewat modul asal */
  isModuleGeneratedJurnal(j) {
    if (!j) return false;
    if (j.isClosing === true || j.tipeTransaksi === 'Penutupan Buku') return false;
    const tipe = String(j.tipeTransaksi || '').trim();
    const MODULE_TIPES = [
      'Pembelian', 'Penjualan', 'Pengiriman', 'Penerimaan',
      'Penerimaan Kas', 'Pengeluaran Kas',
      'POS', 'POS-HPP',
      'Perolehan Aset', 'Penyusutan', 'Disposal', 'Pelepasan Aset'
    ];
    if (MODULE_TIPES.includes(tipe)) return true;
    const MANUAL_TIPES = ['Manual', 'Penyesuaian', 'Saldo Awal', 'Koreksi', 'Memorial', ''];
    if (tipe && !MANUAL_TIPES.includes(tipe)) return true;
    const sumber = String(j.sumber || '').trim().toUpperCase();
    if (sumber && !['MANUAL', 'JURNAL', 'JURNAL_UMUM'].includes(sumber)) return true;
    return false;
  },

  isLockedByPostedJurnal(noTransaksi) {
    if (!noTransaksi) return false;
    const key = String(noTransaksi).trim();
    return DB.get('jurnal').some(j =>
      (j.status === 'Posted' || j.status === 'Approved') &&
      (String(j.noTransaksi || '') === key || String(j.noJurnal || '') === key)
    );
  },

  /** Cek record transaksi terkunci (berdasarkan noTransaksi / noBukti / posNo / sumber POS) */
  isRecordLocked(record) {
    if (!record) return false;
    if (typeof Penutupan !== 'undefined' && Penutupan.isDateLocked(record.tanggal)) return true;
    // (modul POS dihapus — kunci hanya lewat jurnal Posted)
    const keys = [record.noTransaksi, record.noBukti, record.posNo].filter(Boolean);
    if (keys.some(k => this.isLockedByPostedJurnal(k))) return true;
    // Cari jurnal Posted yang mereferensikan posId
    if (record.posId) {
      const pid = String(record.posId);
      const locked = (DB.get('jurnal') || []).some(j =>
        (j.status === 'Posted' || j.status === 'Approved') &&
        String(j.posId || '') === pid
      );
      if (locked) return true;
    }
    return false;
  },


  // ========== BUKU BESAR ==========
  getBBFilter() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const last = new Date(y, now.getMonth() + 1, 0).getDate();
    return {
      akunId: sessionStorage.getItem('bb_akunId') || '',
      start: sessionStorage.getItem('bb_start') || `${y}-${m}-01`,
      end: sessionStorage.getItem('bb_end') || `${y}-${m}-${String(last).padStart(2, '0')}`,
      includeDraft: sessionStorage.getItem('bb_includeDraft') === '1',
      branch_id: this.lockedBranchId() || sessionStorage.getItem('bb_branch_id') || ''
    };
  },

  applyBBFilter() {
    const akunId = document.getElementById('bb-akun')?.value || '';
    const start = document.getElementById('bb-start')?.value || '';
    const end = document.getElementById('bb-end')?.value || '';
    const includeDraft = document.getElementById('bb-draft')?.checked ? '1' : '0';
    const branch_id = document.getElementById('bb-branch')?.value || '';
    sessionStorage.setItem('bb_akunId', akunId);
    sessionStorage.setItem('bb_start', start);
    sessionStorage.setItem('bb_end', end);
    sessionStorage.setItem('bb_includeDraft', includeDraft);
    sessionStorage.setItem('bb_branch_id', branch_id);
    App.navigate('buku-besar');
  },

  /** Preset periode: bulan-ini | tahun-ini */
  setBBPreset(preset) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const last = new Date(y, now.getMonth() + 1, 0).getDate();
    let start, end;
    if (preset === 'tahun-ini') {
      start = y + '-01-01';
      end = y + '-12-31';
    } else {
      // bulan-ini
      start = y + '-' + m + '-01';
      end = y + '-' + m + '-' + String(last).padStart(2, '0');
    }
    const startEl = document.getElementById('bb-start');
    const endEl = document.getElementById('bb-end');
    if (startEl) startEl.value = start;
    if (endEl) endEl.value = end;
    sessionStorage.setItem('bb_start', start);
    sessionStorage.setItem('bb_end', end);
    // simpan akun & draft yang sedang dipilih
    const akunId = document.getElementById('bb-akun')?.value || sessionStorage.getItem('bb_akunId') || '';
    const includeDraft = document.getElementById('bb-draft')?.checked ? '1' : (sessionStorage.getItem('bb_includeDraft') || '0');
    sessionStorage.setItem('bb_akunId', akunId);
    sessionStorage.setItem('bb_includeDraft', includeDraft);
    App.navigate('buku-besar');
  },

  async exportBukuBesarExcel() {
    const f = this.getBBFilter();
    if (!f.akunId) {
      Utils.showToast('Pilih akun terlebih dahulu', 'error');
      return;
    }
    try {
      const report = await this.fetchBukuBesar({
        akunId: f.akunId,
        start: f.start,
        end: f.end,
        includeDraft: f.includeDraft
      });
      if (!report || !(report.rows || []).length) {
        Utils.showToast('Tidak ada data untuk diexport', 'error');
        return;
      }
      const esc = (v) => {
        const s = v == null ? '' : String(v);
        if (/[;"\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
        return s;
      };
      const headers = ['Tanggal', 'No Jurnal', 'No Transaksi', 'Keterangan', 'Debit', 'Kredit', 'Saldo'];
      const rows = [headers.join(';')];
      // info header
      rows.push([
        esc('Akun'), esc((report.akun.noAkun || '') + ' ' + (report.akun.namaAkun || '')),
        esc('Periode'), esc((report.periode && report.periode.start) + ' s/d ' + (report.periode && report.periode.end)),
        '', '', ''
      ].join(';'));
      rows.push([
        esc('Saldo awal'), esc(report.saldoAwal),
        esc('Total debit'), esc(report.totalDebit),
        esc('Total kredit'), esc(report.totalKredit),
        esc(report.saldoAkhir)
      ].join(';'));
      rows.push(''); // blank
      rows.push(headers.join(';'));
      (report.rows || []).forEach(r => {
        if (r.isOpening) {
          rows.push(['', '', '', esc('Saldo awal'), '', '', esc(r.saldo)].join(';'));
        } else {
          rows.push([
            esc(r.tanggal || ''),
            esc(r.noJurnal || ''),
            esc(r.noTransaksi || ''),
            esc(r.keterangan || r.tipeTransaksi || ''),
            esc(Number(r.debit) || 0),
            esc(Number(r.kredit) || 0),
            esc(r.saldo)
          ].join(';'));
        }
      });
      rows.push([
        '', '', '', esc('TOTAL / Saldo akhir'),
        esc(report.totalDebit), esc(report.totalKredit), esc(report.saldoAkhir)
      ].join(';'));

      const bom = '\uFEFF';
      const csv = bom + rows.join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const tag = (report.akun.noAkun || 'akun').replace(/[^a-zA-Z0-9-]/g, '_');
      a.href = url;
      a.download = 'Buku_Besar_' + tag + '_' + (f.start || '') + '_' + (f.end || '') + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      Utils.showToast('Excel Buku Besar diunduh');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal export Buku Besar', 'error');
    }
  },

  async fetchBukuBesar(opts) {
    // Client-side branch filter applied after load (server may ignore branch)
    const report = await (async () => {
      if (DB.isServerMode && DB.token) {
        const params = new URLSearchParams({
          start: opts.start,
          end: opts.end,
          includeDraft: opts.includeDraft ? '1' : '0'
        });
        if (opts.akunId) params.set('akunId', opts.akunId);
        if (opts.noAkun) params.set('noAkun', opts.noAkun);
        if (opts.branch_id) params.set('branch_id', opts.branch_id);
        try {
          const res = await fetch(`/api/laporan/buku-besar?${params}`, {
            headers: { Authorization: `Bearer ${DB.token}` }
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok) return data;
        } catch (_) {}
      }
      return this.buildBukuBesarLocal(opts);
    })();
    return this.applyBranchToBukuBesar(report, opts.branch_id);
  },

  applyBranchToBukuBesar(report, branchKey) {
    if (!report || !branchKey) return report;
    const rows = (report.rows || []).filter(r => {
      if (r.isOpening) return true;
      // Prefer fields on row if present
      if (r.branch_id || r.branchKode || r.branchNama) {
        if (branchKey === 'HQ') return !r.branch_id || r.branchKode === 'HQ' || r.branchNama === 'HQ';
        return String(r.branch_id) === String(branchKey);
      }
      // Fallback: lookup jurnal
      const j = (DB.get('jurnal') || []).find(x => String(x.id) === String(r.jurnalId) || String(x.noJurnal) === String(r.noJurnal));
      if (!j) return true;
      if (branchKey === 'HQ') return !j.branch_id || j.branchKode === 'HQ' || j.branchNama === 'HQ';
      return String(j.branch_id) === String(branchKey);
    });
    // recompute totals from filtered rows (excluding opening)
    let totalDebit = 0, totalKredit = 0;
    rows.forEach(r => {
      if (r.isOpening) return;
      totalDebit += Number(r.debit) || 0;
      totalKredit += Number(r.kredit) || 0;
    });
    return { ...report, rows, totalDebit, totalKredit };
  },

  buildBukuBesarLocal(opts) {
    const akun = (DB.get('akun') || []).find(a => String(a.id) === String(opts.akunId));
    if (!akun) throw new Error('Akun tidak ditemukan');
    const noAkun = String(akun.noAkun || '');
    const isKreditNormal = String(akun.saldoNormal || '').toLowerCase() === 'kredit'
      || (!akun.saldoNormal && /^[234]/.test(noAkun));
    const sign = (d, k) => isKreditNormal ? ((Number(k)||0) - (Number(d)||0)) : ((Number(d)||0) - (Number(k)||0));
    let journals = (DB.get('jurnal') || []).slice();
    if (!opts.includeDraft) {
      journals = journals.filter(j => j.status === 'Posted' || j.status === 'Approved');
    }
    const start = opts.start || '';
    const end = opts.end || '';
    let saldoAwal = 0;
    const inPeriod = [];
    journals.forEach(j => {
      const tgl = String(j.tanggal || '').slice(0, 10);
      (j.entries || []).forEach(e => {
        if (String(e.akunId) !== String(akun.id) && String(e.noAkun||'') !== noAkun) return;
        const mov = {
          tanggal: tgl, jurnalId: j.id, noJurnal: j.noJurnal || '', noTransaksi: j.noTransaksi || '',
          tipeTransaksi: j.tipeTransaksi || '', keterangan: j.keterangan || '', status: j.status || '',
          debit: Number(e.debit)||0, kredit: Number(e.kredit)||0
        };
        if (start && tgl < start) saldoAwal += sign(mov.debit, mov.kredit);
        else if ((!start || tgl >= start) && (!end || tgl <= end)) inPeriod.push(mov);
      });
    });
    inPeriod.sort((a,b) => String(a.tanggal).localeCompare(String(b.tanggal)) || String(a.noJurnal).localeCompare(String(b.noJurnal)));
    let running = saldoAwal, totalDebit = 0, totalKredit = 0;
    const rows = [{ keterangan: 'Saldo awal', debit: 0, kredit: 0, saldo: Math.round(running), isOpening: true }];
    inPeriod.forEach(m => {
      running += sign(m.debit, m.kredit);
      totalDebit += m.debit; totalKredit += m.kredit;
      rows.push(Object.assign({}, m, { saldo: Math.round(running), isOpening: false }));
    });
    return {
      akun: { id: akun.id, noAkun: noAkun, namaAkun: akun.namaAkun, saldoNormal: isKreditNormal ? 'Kredit' : 'Debit' },
      periode: { start: start, end: end },
      saldoAwal: Math.round(saldoAwal),
      totalDebit: Math.round(totalDebit),
      totalKredit: Math.round(totalKredit),
      saldoAkhir: Math.round(running),
      rows: rows
    };
  },

  async renderBukuBesar(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    if (typeof CabangModule !== 'undefined' && CabangModule.load) {
      try { await CabangModule.load(); } catch (_) {}
    }
    const f = this.getBBFilter();
    const akunList = (DB.get('akun') || [])
      .filter(a => Number(a.tingkat || a.level || 4) >= 4 || !a.tingkat)
      .slice()
      .sort((a, b) => String(a.noAkun||'').localeCompare(String(b.noAkun||'')));
    const akunOpts = akunList.map(a =>
      '<option value="' + a.id + '" ' + (String(f.akunId) === String(a.id) ? 'selected' : '') + '>' +
      Utils.escapeHtml(a.noAkun) + ' — ' + Utils.escapeHtml(a.namaAkun || '') + '</option>'
    ).join('');

    let report = null;
    let errMsg = '';
    if (f.akunId && f.start && f.end) {
      try {
        report = await this.fetchBukuBesar({
          akunId: f.akunId,
          start: f.start,
          end: f.end,
          includeDraft: f.includeDraft,
          branch_id: f.branch_id
        });
      } catch (e) {
        errMsg = e.message || 'Gagal memuat data';
      }
    }

    let rowsHtml = '';
    if (report) {
      rowsHtml = (report.rows || []).map(r => {
        if (r.isOpening) {
          return '<tr class="bg-gray-50 font-medium">' +
            '<td colspan="5" class="text-right text-gray-600">Saldo awal</td>' +
            '<td class="text-right">—</td><td class="text-right">—</td>' +
            '<td class="text-right font-semibold">' + Utils.formatRupiah(r.saldo) + '</td></tr>';
        }
        const juLink = r.jurnalId
          ? '<button type="button" class="text-primary-600 hover:underline" onclick="Laporan.viewJurnal(\'' + r.jurnalId + '\')">' +
            Utils.escapeHtml(r.noJurnal || r.jurnalId) + '</button>'
          : Utils.escapeHtml(r.noJurnal || '—');
        const jRef = (DB.get('jurnal') || []).find(x => String(x.id) === String(r.jurnalId) || String(x.noJurnal) === String(r.noJurnal));
        const brLabel = this.formatBranch(jRef || r);
        return '<tr>' +
          '<td>' + Utils.formatDate(r.tanggal) + '</td>' +
          '<td>' + juLink + '</td>' +
          '<td class="text-xs text-gray-600">' + Utils.escapeHtml(brLabel) + '</td>' +
          '<td>' + Utils.escapeHtml(r.noTransaksi || '—') + '</td>' +
          '<td>' + Utils.escapeHtml(r.keterangan || r.tipeTransaksi || '—') + '</td>' +
          '<td class="text-right">' + (r.debit ? Utils.formatRupiah(r.debit) : '') + '</td>' +
          '<td class="text-right">' + (r.kredit ? Utils.formatRupiah(r.kredit) : '') + '</td>' +
          '<td class="text-right font-medium">' + Utils.formatRupiah(r.saldo) + '</td></tr>';
      }).join('');
    }

    let body = '';
    if (!f.akunId) {
      body = '<div class="p-10 text-center text-gray-400">Pilih akun dan periode, lalu klik <strong>Tampilkan</strong>.</div>';
    } else if (errMsg) {
      body = '<div class="p-6 text-center text-red-600">' + Utils.escapeHtml(errMsg) + '</div>';
    } else if (report) {
      body =
        '<div class="px-5 py-3 grid grid-cols-2 md:grid-cols-4 gap-3 border-b text-sm">' +
          '<div class="bg-gray-50 rounded-lg p-3"><div class="text-xs text-gray-500">Akun</div>' +
            '<div class="font-semibold">' + Utils.escapeHtml(report.akun.noAkun) + ' — ' + Utils.escapeHtml(report.akun.namaAkun) + '</div>' +
            '<div class="text-xs text-gray-400">Normal: ' + Utils.escapeHtml(report.akun.saldoNormal) + '</div></div>' +
          '<div class="bg-gray-50 rounded-lg p-3"><div class="text-xs text-gray-500">Saldo awal</div>' +
            '<div class="font-semibold">' + Utils.formatRupiah(report.saldoAwal) + '</div></div>' +
          '<div class="bg-gray-50 rounded-lg p-3"><div class="text-xs text-gray-500">Mutasi D / K</div>' +
            '<div class="font-semibold">' + Utils.formatRupiah(report.totalDebit) + ' / ' + Utils.formatRupiah(report.totalKredit) + '</div></div>' +
          '<div class="bg-primary-50 rounded-lg p-3"><div class="text-xs text-primary-600">Saldo akhir</div>' +
            '<div class="font-bold text-primary-800">' + Utils.formatRupiah(report.saldoAkhir) + '</div></div>' +
        '</div>' +
        '<div class="overflow-x-auto"><table class="data-table">' +
          '<thead><tr><th>Tanggal</th><th>No. Jurnal</th><th>Cabang</th><th>No. Transaksi</th><th>Keterangan</th>' +
          '<th class="text-right">Debit</th><th class="text-right">Kredit</th><th class="text-right">Saldo</th></tr></thead>' +
          '<tbody>' + (rowsHtml || '<tr><td colspan="8" class="text-center text-gray-400 py-8">Tidak ada mutasi di periode ini</td></tr>') + '</tbody>' +
          '<tfoot><tr class="font-bold border-t-2 bg-gray-50">' +
            '<td colspan="5" class="text-right">Total mutasi / Saldo akhir</td>' +
            '<td class="text-right">' + Utils.formatRupiah(report.totalDebit) + '</td>' +
            '<td class="text-right">' + Utils.formatRupiah(report.totalKredit) + '</td>' +
            '<td class="text-right">' + Utils.formatRupiah(report.saldoAkhir) + '</td></tr></tfoot>' +
        '</table></div>';
    }

    container.innerHTML =
      '<div class="bg-white rounded-xl border border-gray-200 overflow-hidden">' +
        '<div class="px-5 py-4 border-b">' +
          '<h3 class="font-semibold">Buku Besar</h3>' +
          '<p class="text-xs text-gray-500 mt-1">Mutasi per akun dengan saldo berjalan. Default: jurnal Posted saja.</p>' +
        '</div>' +
        '<div class="px-5 py-3 border-b bg-gray-50 flex flex-wrap items-end gap-3">' +
          '<div class="min-w-[220px] flex-1"><label class="text-xs text-gray-500 block mb-1">Akun *</label>' +
            '<select id="bb-akun" class="border rounded-lg px-2 py-1.5 text-sm w-full">' +
              '<option value="">-- Pilih akun --</option>' + akunOpts +
            '</select></div>' +
          '<div><label class="text-xs text-gray-500 block mb-1">Cabang</label>' +
            '<select id="bb-branch" class="border rounded-lg px-2 py-1.5 text-sm">' + this.getBranchOptionsHtml(f.branch_id) + '</select></div>' +
          '<div><label class="text-xs text-gray-500 block mb-1">Dari tanggal</label>' +
            '<input type="date" id="bb-start" value="' + Utils.escapeHtml(f.start) + '" class="border rounded-lg px-2 py-1.5 text-sm"></div>' +
          '<div><label class="text-xs text-gray-500 block mb-1">Sampai tanggal</label>' +
            '<input type="date" id="bb-end" value="' + Utils.escapeHtml(f.end) + '" class="border rounded-lg px-2 py-1.5 text-sm"></div>' +
          '<label class="flex items-center gap-1.5 text-xs text-gray-600 pb-2 cursor-pointer">' +
            '<input type="checkbox" id="bb-draft" ' + (f.includeDraft ? 'checked' : '') + '> Sertakan Draft</label>' +
          '<div class="flex flex-wrap gap-1.5 pb-0.5">' +
            '<button type="button" onclick="Laporan.setBBPreset(\'bulan-ini\')" class="px-2.5 py-1.5 border border-gray-300 hover:bg-gray-100 rounded-lg text-xs text-gray-700">Bulan Ini</button>' +
            '<button type="button" onclick="Laporan.setBBPreset(\'tahun-ini\')" class="px-2.5 py-1.5 border border-gray-300 hover:bg-gray-100 rounded-lg text-xs text-gray-700">Tahun Ini</button>' +
            '<button type="button" onclick="Laporan.applyBBFilter()" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm"><i class="fas fa-search"></i> Tampilkan</button>' +
            '<button type="button" onclick="Laporan.exportBukuBesarExcel()" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm"><i class="fas fa-file-excel"></i> Excel</button>' +
          '</div>' +
        '</div>' +
        body +
      '</div>';
  },

  // ========== TRIAL BALANCE ==========
  getTBFilter() {
    const now = new Date();
    const curYear = String(now.getFullYear());
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    return {
      bulan: sessionStorage.getItem('tb_bulan') ?? curMonth,
      tahun: sessionStorage.getItem('tb_tahun') || curYear,
      showZero: sessionStorage.getItem('tb_showZero') === '1',
      includeDraft: sessionStorage.getItem('tb_includeDraft') === '1',
      // saldo = kumulatif s/d akhir periode (default); mutasi = hanya dalam periode
      mode: sessionStorage.getItem('tb_mode') || 'saldo'
    };
  },

  applyTBFilter() {
    const bulan = document.getElementById('tb-bulan')?.value ?? '';
    const tahun = document.getElementById('tb-tahun')?.value || '';
    const showZero = document.getElementById('tb-show-zero')?.checked ? '1' : '0';
    const includeDraft = document.getElementById('tb-include-draft')?.checked ? '1' : '0';
    const mode = document.getElementById('tb-mode')?.value || 'saldo';
    sessionStorage.setItem('tb_bulan', bulan);
    sessionStorage.setItem('tb_tahun', tahun);
    sessionStorage.setItem('tb_showZero', showZero);
    sessionStorage.setItem('tb_includeDraft', includeDraft);
    sessionStorage.setItem('tb_mode', mode);
    const branch_id = document.getElementById('tb-branch')?.value || '';
    sessionStorage.setItem('tb_branch_id', branch_id);
    App.navigate('trial-balance');
  },

  /** Akhir periode filter: YYYY-MM-DD */
  getPeriodEnd(bulan, tahun) {
    if (tahun && bulan) {
      const y = Number(tahun), m = Number(bulan);
      const last = new Date(y, m, 0).getDate();
      return `${tahun}-${String(bulan).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
    }
    if (tahun) return `${tahun}-12-31`;
    return '9999-12-31';
  },

  getPeriodStart(bulan, tahun) {
    if (tahun && bulan) return `${tahun}-${String(bulan).padStart(2, '0')}-01`;
    if (tahun) return `${tahun}-01-01`;
    return '';
  },

  /**
   * Engine Trial Balance dari jurnal Posted (opsional Draft)
   * Mode: mutasi dalam periode (bulan/tahun atau semua tahun)
   */
  buildTrialBalance(opts = {}) {
    const bulan = opts.bulan ?? '';
    const tahun = opts.tahun ?? '';
    const showZero = !!opts.showZero;
    const includeDraft = !!opts.includeDraft;
    const mode = opts.mode || 'saldo'; // 'saldo' | 'mutasi'

    let journals = (DB.get('jurnal') || []).slice();
    if (!includeDraft) {
      journals = journals.filter(j => j.status === 'Posted' || j.status === 'Approved');
    } else {
      journals = journals.filter(j => ['Posted', 'Approved', 'Draft'].includes(j.status) || !j.status);
    }
    if (opts.branch_id || this.lockedBranchId()) {
      journals = this.filterJournalsByBranch(journals, opts.branch_id || this.lockedBranchId());
    }

    const periodEnd = this.getPeriodEnd(bulan, tahun);
    const periodStart = this.getPeriodStart(bulan, tahun);

    if (mode === 'mutasi') {
      // Hanya mutasi dalam periode (tahun/bulan)
      if (tahun) {
        journals = journals.filter(j => String(j.tanggal || '').startsWith(String(tahun)));
      }
      if (bulan && tahun) {
        journals = journals.filter(j => String(j.tanggal || '').startsWith(`${tahun}-${String(bulan).padStart(2, '0')}`));
      } else if (bulan) {
        const y = tahun || new Date().getFullYear();
        journals = journals.filter(j => String(j.tanggal || '').startsWith(`${y}-${String(bulan).padStart(2, '0')}`));
      }
      // Jurnal penutup men-nol-kan akun 4 & 5 — jangan ikut di mutasi Laba Rugi / TB mutasi
      // (kecuali opts.includeClosing === true)
      if (!opts.includeClosing) {
        journals = journals.filter(j =>
          j.tipeTransaksi !== 'Penutupan Buku' && !j.isClosing
        );
      }
    } else {
      // Mode SALDO: semua jurnal s/d akhir periode (termasuk penutup → Laba Ditahan)
      journals = journals.filter(j => String(j.tanggal || '') <= periodEnd);
    }

    // Deteksi jurnal tidak balance
    const unbalanced = [];
    journals.forEach(j => {
      const d = (j.entries || []).reduce((s, e) => s + (Number(e.debit) || 0), 0);
      const k = (j.entries || []).reduce((s, e) => s + (Number(e.kredit) || 0), 0);
      if (Math.round(d) !== Math.round(k)) {
        unbalanced.push({ noJurnal: j.noJurnal, selisih: d - k });
      }
    });

    const map = {}; // key noAkun or akunId
    journals.forEach(j => {
      (j.entries || []).forEach(e => {
        const akun = e.akunId ? DB.find('akun', e.akunId) : null;
        const noAkun = e.noAkun || akun?.noAkun || '';
        const namaAkun = e.namaAkun || akun?.namaAkun || '(Tanpa nama)';
        const key = e.akunId ? String(e.akunId) : (noAkun || namaAkun);
        if (!map[key]) {
          map[key] = {
            akunId: e.akunId || '',
            noAkun,
            namaAkun,
            saldoNormal: akun?.saldoNormal || 'Debit',
            debit: 0,
            kredit: 0
          };
        }
        map[key].debit += Number(e.debit) || 0;
        map[key].kredit += Number(e.kredit) || 0;
        // refresh nama dari master jika ada
        if (akun) {
          map[key].noAkun = akun.noAkun || map[key].noAkun;
          map[key].namaAkun = akun.namaAkun || map[key].namaAkun;
          map[key].saldoNormal = akun.saldoNormal || map[key].saldoNormal;
        }
      });
    });

    let rows = Object.values(map).map(r => {
      const debit = Math.round(r.debit);
      const kredit = Math.round(r.kredit);
      let saldoDebit = 0, saldoKredit = 0;
      if (r.saldoNormal === 'Kredit') {
        const s = kredit - debit;
        if (s >= 0) saldoKredit = s; else saldoDebit = Math.abs(s);
      } else {
        const s = debit - kredit;
        if (s >= 0) saldoDebit = s; else saldoKredit = Math.abs(s);
      }
      return { ...r, debit, kredit, saldoDebit, saldoKredit };
    });

    rows.sort((a, b) => String(a.noAkun).localeCompare(String(b.noAkun), undefined, { numeric: true }));

    if (!showZero) {
      rows = rows.filter(r => r.debit !== 0 || r.kredit !== 0);
    }

    const totals = {
      debit: rows.reduce((s, r) => s + r.debit, 0),
      kredit: rows.reduce((s, r) => s + r.kredit, 0),
      saldoDebit: rows.reduce((s, r) => s + r.saldoDebit, 0),
      saldoKredit: rows.reduce((s, r) => s + r.saldoKredit, 0)
    };
    totals.selisihMutasi = totals.debit - totals.kredit;
    totals.selisihSaldo = totals.saldoDebit - totals.saldoKredit;
    totals.balanced = Math.round(totals.debit) === Math.round(totals.kredit);
    totals.saldoBalanced = Math.round(totals.saldoDebit) === Math.round(totals.saldoKredit);

    return {
      rows,
      totals,
      unbalanced,
      journalCount: journals.length,
      periodeLabel: (bulan && tahun ? `${bulan}/${tahun}` : (tahun ? `Tahun ${tahun}` : 'Semua periode')) + (mode === 'saldo' ? ' (saldo kumulatif)' : ' (mutasi saja)')
    };
  },

  /** Klasifikasi prefix akun */
  accountClass(noAkun) {
    const n = String(noAkun || '');
    if (n.startsWith('1')) return 'aset';
    if (n.startsWith('2')) return 'kewajiban';
    if (n.startsWith('3')) return 'ekuitas';
    if (n.startsWith('4')) return 'pendapatan';
    if (n.startsWith('5')) return 'beban';
    return 'lain';
  },

  /** Saldo nominal akun (positif sesuai sifat) dari baris TB */
  rowSaldoNominal(r) {
    // nilai "alamiah": aset/beban positif di debit; kewajiban/ekuitas/pendapatan positif di kredit
    const cls = this.accountClass(r.noAkun);
    if (cls === 'aset' || cls === 'beban') {
      return (r.saldoDebit || 0) - (r.saldoKredit || 0);
    }
    return (r.saldoKredit || 0) - (r.saldoDebit || 0);
  },

  buildLabaRugiFromTB(rows) {
    const pendapatan = [];
    const beban = [];
    rows.forEach(r => {
      const cls = this.accountClass(r.noAkun);
      const nominal = this.rowSaldoNominal(r);
      if (cls === 'pendapatan' && nominal !== 0) {
        pendapatan.push({ ...r, nominal });
      } else if (cls === 'beban' && nominal !== 0) {
        beban.push({ ...r, nominal });
      }
    });
    // HPP terpisah jika no 5-1000
    const hpp = beban.filter(r => String(r.noAkun).startsWith('5-1') || (r.namaAkun || '').toLowerCase().includes('harga pokok'));
    const bebanLain = beban.filter(r => !hpp.includes(r));
    const totalPendapatan = pendapatan.reduce((s, r) => s + r.nominal, 0);
    const totalHpp = hpp.reduce((s, r) => s + r.nominal, 0);
    const totalBebanLain = bebanLain.reduce((s, r) => s + r.nominal, 0);
    const labaKotor = totalPendapatan - totalHpp;
    const labaBersih = labaKotor - totalBebanLain;
    return {
      pendapatan, hpp, bebanLain,
      totalPendapatan, totalHpp, totalBebanLain, labaKotor, labaBersih
    };
  },

  buildNeracaFromTB(rows, labaBersih) {
    const aset = [];
    const kewajiban = [];
    const ekuitas = [];
    rows.forEach(r => {
      const cls = this.accountClass(r.noAkun);
      const nominal = this.rowSaldoNominal(r);
      if (nominal === 0) return;
      if (cls === 'aset') aset.push({ ...r, nominal });
      else if (cls === 'kewajiban') kewajiban.push({ ...r, nominal });
      else if (cls === 'ekuitas') ekuitas.push({ ...r, nominal });
    });
    const totalAset = aset.reduce((s, r) => s + r.nominal, 0);
    const totalKewajiban = kewajiban.reduce((s, r) => s + r.nominal, 0);
    const totalEkuitasAkun = ekuitas.reduce((s, r) => s + r.nominal, 0);
    const totalEkuitas = totalEkuitasAkun + (labaBersih || 0);
    const totalPasiva = totalKewajiban + totalEkuitas;
    const selisih = totalAset - totalPasiva;
    return {
      aset, kewajiban, ekuitas,
      totalAset, totalKewajiban, totalEkuitasAkun, labaBersih: labaBersih || 0,
      totalEkuitas, totalPasiva, selisih,
      balanced: Math.round(totalAset) === Math.round(totalPasiva)
    };
  },

  async renderTrialBalance(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    if (typeof CabangModule !== 'undefined' && CabangModule.load) {
      try { await CabangModule.load(); } catch (_) {}
    }
    const f = this.getTBFilter();
    const now = new Date();
    const curYear = now.getFullYear();
    const years = [];
    for (let y = curYear; y >= curYear - 10; y--) years.push(y);
    const months = [
      { v: '', l: 'Semua bulan' },
      { v: '01', l: 'Januari' }, { v: '02', l: 'Februari' }, { v: '03', l: 'Maret' },
      { v: '04', l: 'April' }, { v: '05', l: 'Mei' }, { v: '06', l: 'Juni' },
      { v: '07', l: 'Juli' }, { v: '08', l: 'Agustus' }, { v: '09', l: 'September' },
      { v: '10', l: 'Oktober' }, { v: '11', l: 'November' }, { v: '12', l: 'Desember' }
    ];

    const [tb, tbMutasi] = await Promise.all([
      this.fetchTrialBalance(f),
      this.fetchTrialBalance({ ...f, mode: 'mutasi', showZero: true })
    ]);
    const { rows, totals, unbalanced, journalCount, periodeLabel } = tb;
    const lr = this.buildLabaRugiFromTB(tbMutasi.rows);
    // Neraca = saldo kumulatif (aset/kewajiban/ekuitas) + laba rugi periode
    const neraca = this.buildNeracaFromTB(rows, lr.labaBersih);

    const balanceBadge = totals.balanced
      ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800"><i class="fas fa-check-circle"></i> TB Balance</span>`
      : `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800"><i class="fas fa-exclamation-triangle"></i> TB tidak balance (selisih ${Utils.formatRupiah(Math.abs(totals.selisihMutasi))})</span>`;

    const neracaBadge = neraca.balanced
      ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800"><i class="fas fa-check-circle"></i> Neraca Balance</span>`
      : `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800"><i class="fas fa-info-circle"></i> Selisih neraca ${Utils.formatRupiah(Math.abs(neraca.selisih))}</span>`;

    const bodyRows = rows.map(r => `
      <tr>
        <td class="font-mono text-sm">${Utils.escapeHtml(r.noAkun)}</td>
        <td>${Utils.escapeHtml(r.namaAkun)}</td>
        <td class="text-right">${r.debit ? Utils.formatRupiah(r.debit) : ''}</td>
        <td class="text-right">${r.kredit ? Utils.formatRupiah(r.kredit) : ''}</td>
        <td class="text-right text-gray-500">${r.saldoDebit ? Utils.formatRupiah(r.saldoDebit) : ''}</td>
        <td class="text-right text-gray-500">${r.saldoKredit ? Utils.formatRupiah(r.saldoKredit) : ''}</td>
      </tr>
    `).join('') || `<tr><td colspan="6" class="text-center text-gray-400 py-10">Tidak ada mutasi jurnal ${f.includeDraft ? '' : 'Posted '}pada periode ini</td></tr>`;

    const warnHtml = unbalanced.length ? `
      <div class="mx-5 mb-3 px-4 py-2 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
        <i class="fas fa-exclamation-circle mr-1"></i>
        ${unbalanced.length} jurnal tidak balance:
        ${unbalanced.slice(0, 5).map(u => Utils.escapeHtml(u.noJurnal)).join(', ')}${unbalanced.length > 5 ? '…' : ''}
      </div>` : '';

    const lrRow = (label, val, bold = false, color = '') => `
      <tr class="${bold ? 'font-semibold' : ''}">
        <td class="py-1.5 ${bold ? '' : 'pl-4'}">${label}</td>
        <td class="py-1.5 text-right ${color}">${Utils.formatRupiah(val)}</td>
      </tr>`;

    const lrPendapatan = lr.pendapatan.map(r => lrRow(Utils.escapeHtml(r.noAkun + ' ' + r.namaAkun), r.nominal)).join('');
    const lrHpp = lr.hpp.map(r => lrRow(Utils.escapeHtml(r.noAkun + ' ' + r.namaAkun), r.nominal)).join('');
    const lrBeban = lr.bebanLain.map(r => lrRow(Utils.escapeHtml(r.noAkun + ' ' + r.namaAkun), r.nominal)).join('');

    const nrRows = (list) => list.map(r => `
      <tr>
        <td class="py-1 pl-3 text-sm">${Utils.escapeHtml(r.noAkun)} ${Utils.escapeHtml(r.namaAkun)}</td>
        <td class="py-1 text-right text-sm">${Utils.formatRupiah(r.nominal)}</td>
      </tr>`).join('') || `<tr><td colspan="2" class="text-gray-400 text-sm py-2 pl-3">—</td></tr>`;

    container.innerHTML = `
      <div class="space-y-6 print-area" id="trial-balance-print">
        <!-- TRIAL BALANCE -->
        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start no-print">
            <div>
              <h3 class="font-semibold">Trial Balance (Neraca Saldo)</h3>
              <p class="text-xs text-gray-500 mt-1">Periode: <strong>${Utils.escapeHtml(periodeLabel)}</strong> · Mode <em>Saldo kumulatif</em> membawa Modal/Aset dari tahun sebelumnya</p>
            </div>
            <div class="flex flex-wrap items-end gap-2">
              <div>
                <label class="text-xs text-gray-500 block mb-1">Bulan</label>
                <select id="tb-bulan" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyTBFilter()">
                  ${months.map(m => `<option value="${m.v}" ${f.bulan === m.v ? 'selected' : ''}>${m.l}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Tahun</label>
                <select id="tb-tahun" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyTBFilter()">
                  ${years.map(y => `<option value="${y}" ${String(f.tahun) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Cabang</label>
                <select id="tb-branch" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyTBFilter()">
                  ${this.getBranchOptionsHtml(f.branch_id)}
                </select>
              </div>
              <label class="flex items-center gap-1.5 text-xs text-gray-600 pb-2 cursor-pointer">
                <input type="checkbox" id="tb-show-zero" ${f.showZero ? 'checked' : ''} onchange="Laporan.applyTBFilter()"> Saldo 0
              </label>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Mode</label>
                <select id="tb-mode" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyTBFilter()">
                  <option value="saldo" ${f.mode !== 'mutasi' ? 'selected' : ''}>Saldo kumulatif</option>
                  <option value="mutasi" ${f.mode === 'mutasi' ? 'selected' : ''}>Mutasi periode saja</option>
                </select>
              </div>
              <label class="flex items-center gap-1.5 text-xs text-gray-600 pb-2 cursor-pointer">
                <input type="checkbox" id="tb-include-draft" ${f.includeDraft ? 'checked' : ''} onchange="Laporan.applyTBFilter()"> Sertakan Draft
              </label>
              <button onclick="Laporan.exportTrialBalanceExcel()" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm">
                <i class="fas fa-file-excel"></i> Excel
              </button>
              <button onclick="window.print()" class="px-3 py-1.5 bg-gray-700 hover:bg-gray-800 text-white rounded-lg text-sm">
                <i class="fas fa-print"></i> Cetak
              </button>
            </div>
          </div>

          <div class="px-5 py-3 bg-gray-50 border-b flex flex-wrap gap-4 items-center text-sm no-print">
            <span>${journalCount} jurnal · ${tb.source === 'server' ? 'server' : 'cache lokal'}</span>
            <span>${rows.length} akun</span>
            ${balanceBadge}
            ${neracaBadge}
          </div>
          ${warnHtml}

          <div class="px-5 py-3 hidden print-only">
            <h2 class="text-lg font-bold">Trial Balance + Laba Rugi & Neraca Sementara</h2>
            <p class="text-sm">Periode: ${Utils.escapeHtml(periodeLabel)}</p>
          </div>

          <div class="overflow-x-auto">
            <table class="data-table w-full">
              <thead>
                <tr>
                  <th class="text-left">No. Akun</th>
                  <th class="text-left">Nama Akun</th>
                  <th class="text-right">Debit</th>
                  <th class="text-right">Kredit</th>
                  <th class="text-right">Saldo Debit</th>
                  <th class="text-right">Saldo Kredit</th>
                </tr>
              </thead>
              <tbody>${bodyRows}</tbody>
              <tfoot>
                <tr class="border-t-2 font-bold bg-gray-50">
                  <td colspan="2" class="p-2 text-right">TOTAL</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(totals.debit)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(totals.kredit)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(totals.saldoDebit)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(totals.saldoKredit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <!-- LABA RUGI & NERACA SEMENTARA -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- LABA RUGI -->
          <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div class="px-5 py-3 border-b bg-primary-50">
              <h3 class="font-semibold text-primary-900">Laba Rugi Sementara</h3>
              <p class="text-xs text-primary-700 mt-0.5">Akun 4-xxxx (Pendapatan) & 5-xxxx (Beban) · Periode ${Utils.escapeHtml(periodeLabel)}</p>
            </div>
            <div class="p-5">
              <table class="w-full text-sm">
                <tbody>
                  <tr class="font-semibold text-gray-700"><td colspan="2" class="pb-1">Pendapatan</td></tr>
                  ${lrPendapatan || '<tr><td class="pl-4 text-gray-400" colspan="2">Tidak ada</td></tr>'}
                  ${lrRow('Total Pendapatan', lr.totalPendapatan, true)}
                  <tr><td colspan="2" class="pt-3 font-semibold text-gray-700">Harga Pokok Penjualan</td></tr>
                  ${lrHpp || '<tr><td class="pl-4 text-gray-400" colspan="2">Tidak ada</td></tr>'}
                  ${lrRow('Total HPP', lr.totalHpp, true)}
                  ${lrRow('Laba Kotor', lr.labaKotor, true, lr.labaKotor >= 0 ? 'text-green-700' : 'text-red-600')}
                  <tr><td colspan="2" class="pt-3 font-semibold text-gray-700">Beban Operasional & Lainnya</td></tr>
                  ${lrBeban || '<tr><td class="pl-4 text-gray-400" colspan="2">Tidak ada</td></tr>'}
                  ${lrRow('Total Beban', lr.totalBebanLain, true)}
                  <tr class="border-t-2">
                    <td class="pt-3 font-bold text-base">Laba (Rugi) Bersih</td>
                    <td class="pt-3 text-right font-bold text-base ${lr.labaBersih >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(lr.labaBersih)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- NERACA -->
          <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div class="px-5 py-3 border-b bg-slate-50">
              <h3 class="font-semibold text-slate-900">Neraca Sementara</h3>
              <p class="text-xs text-slate-600 mt-0.5">Aset = Kewajiban + Ekuitas + Laba/Rugi berjalan</p>
            </div>
            <div class="p-5 grid grid-cols-1 gap-4 text-sm">
              <div>
                <p class="font-semibold text-gray-700 mb-1">Aset</p>
                <table class="w-full">${nrRows(neraca.aset)}
                  <tr class="font-semibold border-t"><td class="py-1.5">Total Aset</td><td class="py-1.5 text-right">${Utils.formatRupiah(neraca.totalAset)}</td></tr>
                </table>
              </div>
              <div>
                <p class="font-semibold text-gray-700 mb-1">Kewajiban</p>
                <table class="w-full">${nrRows(neraca.kewajiban)}
                  <tr class="font-semibold border-t"><td class="py-1.5">Total Kewajiban</td><td class="py-1.5 text-right">${Utils.formatRupiah(neraca.totalKewajiban)}</td></tr>
                </table>
              </div>
              <div>
                <p class="font-semibold text-gray-700 mb-1">Ekuitas</p>
                <table class="w-full">
                  ${nrRows(neraca.ekuitas)}
                  <tr>
                    <td class="py-1 pl-3 text-sm">Laba (Rugi) Periode Berjalan</td>
                    <td class="py-1 text-right text-sm ${neraca.labaBersih >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(neraca.labaBersih)}</td>
                  </tr>
                  <tr class="font-semibold border-t"><td class="py-1.5">Total Ekuitas</td><td class="py-1.5 text-right">${Utils.formatRupiah(neraca.totalEkuitas)}</td></tr>
                </table>
              </div>
              <div class="border-t-2 pt-3 flex justify-between items-center">
                <div>
                  <p class="font-bold">Total Kewajiban + Ekuitas</p>
                  <p class="text-xs text-gray-500">Harus sama dengan Total Aset</p>
                </div>
                <p class="font-bold text-lg">${Utils.formatRupiah(neraca.totalPasiva)}</p>
              </div>
              ${!neraca.balanced ? `<p class="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">Selisih ${Utils.formatRupiah(Math.abs(neraca.selisih))} — cek jurnal tidak balance, klasifikasi akun, atau periode filter.</p>` : `<p class="text-xs text-green-700 bg-green-50 rounded-lg px-3 py-2"><i class="fas fa-check-circle"></i> Neraca sementara seimbang.</p>`}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  exportTrialBalanceExcel() {
    const f = this.getTBFilter();
    const tb = this.buildTrialBalance(f);
    if (!tb.rows.length) {
      Utils.showToast('Tidak ada data untuk diexport', 'error');
      return;
    }
    const esc = (v) => {
      const s = v == null ? '' : String(v);
      if (/[;"\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    const lines = ['No Akun;Nama Akun;Debit;Kredit;Saldo Debit;Saldo Kredit'];
    tb.rows.forEach(r => {
      lines.push([
        esc(r.noAkun), esc(r.namaAkun),
        r.debit, r.kredit, r.saldoDebit, r.saldoKredit
      ].join(';'));
    });
    lines.push(['TOTAL', '', tb.totals.debit, tb.totals.kredit, tb.totals.saldoDebit, tb.totals.saldoKredit].join(';'));

    const bom = '\uFEFF';
    const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const tag = (f.tahun || '') + (f.bulan ? '-' + f.bulan : '');
    a.download = `trial_balance_${tag || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    Utils.showToast('Trial Balance diexport');
  },



  // ========== HISTORI KAS & BANK ==========
  /** Hanya CoA Kas/Bank: no akun 1-10xx (Kas) atau 1-11xx (Bank) */
  isKasBankCoA(noAkun) {
    const no = String(noAkun || '').trim();
    // 1-10xx = Kas, 1-11xx = Bank (bukan 1-12xx Piutang, 1-13xx Persediaan, dll.)
    return /^1-10\d*/.test(no) || /^1-11\d*/.test(no);
  },

  getKasBankAccounts() {
    const byId = {};
    (DB.get('akun') || []).forEach(a => {
      if (!a || !a.id) return;
      if (Number(a.tingkat) !== 4 && a.tingkat != 4) return;
      if (!this.isKasBankCoA(a.noAkun)) return;
      byId[a.id] = a;
    });
    return Object.values(byId).sort((a, b) =>
      String(a.noAkun || '').localeCompare(String(b.noAkun || ''), undefined, { numeric: true })
    );
  },

  getHistoriKasFilter() {
    const now = new Date();
    const curYear = String(now.getFullYear());
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const accounts = this.getKasBankAccounts();
    let akunId = sessionStorage.getItem('hk_akunId') || '';
    if (!akunId || !accounts.some(a => String(a.id) === String(akunId))) {
      akunId = accounts[0] ? String(accounts[0].id) : '';
    }
    const bulanRaw = sessionStorage.getItem('hk_bulan');
    const bulan = bulanRaw === null ? curMonth : bulanRaw;
    return {
      akunId,
      bulan,
      tahun: sessionStorage.getItem('hk_tahun') || curYear,
      includeDraft: sessionStorage.getItem('hk_includeDraft') === '1'
    };
  },

  applyHistoriKasFilter() {
    const akun = document.getElementById('hk-akun');
    const bulan = document.getElementById('hk-bulan');
    const tahun = document.getElementById('hk-tahun');
    const draft = document.getElementById('hk-include-draft');
    if (akun) sessionStorage.setItem('hk_akunId', akun.value || '');
    if (bulan) sessionStorage.setItem('hk_bulan', bulan.value ?? '');
    if (tahun) sessionStorage.setItem('hk_tahun', tahun.value || '');
    sessionStorage.setItem('hk_includeDraft', draft && draft.checked ? '1' : '0');
    App.navigate('histori-kas');
  },

  /**
   * Histori mutasi rekening kas/bank.
   * Sumber utama: jurnal Posted. Fallback: transaksi kasbank jika belum ada jurnal.
   * Masuk = Debit / penerimaan; Keluar = Kredit / pengeluaran.
   */
  buildKasHistory(opts = {}) {
    const akunId = String(opts.akunId || '');
    const bulan = opts.bulan ?? '';
    const tahun = opts.tahun ?? '';
    const includeDraft = !!opts.includeDraft;
    const akun = akunId ? DB.find('akun', akunId) : null;

    let periodPrefix = '';
    if (tahun && bulan) periodPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;
    else if (tahun) periodPrefix = String(tahun);

    const inPeriod = (tgl) => {
      if (!periodPrefix) return true;
      return String(tgl || '').startsWith(periodPrefix);
    };
    const beforePeriod = (tgl) => {
      if (!periodPrefix) return false;
      const s = String(tgl || '');
      return s && !s.startsWith(periodPrefix) && s < periodPrefix;
    };

    // --- Dari jurnal ---
    let journals = (DB.get('jurnal') || []).slice();
    if (!includeDraft) {
      journals = journals.filter(j => j.status === 'Posted' || j.status === 'Approved');
    }

    const allEntries = [];
    journals.forEach(j => {
      (j.entries || []).forEach(e => {
        if (String(e.akunId) !== akunId) return;
        const debit = Number(e.debit) || 0;
        const kredit = Number(e.kredit) || 0;
        if (!debit && !kredit) return;
        allEntries.push({
          tanggal: j.tanggal || '',
          noJurnal: j.noJurnal || '',
          noTransaksi: j.noTransaksi || '',
          tipe: j.tipeTransaksi || '',
          keterangan: j.keterangan || '',
          status: j.status || '',
          jurnalId: j.id,
          masuk: debit,
          keluar: kredit,
          source: 'jurnal'
        });
      });
    });

    // --- Fallback dari kasbank jika tidak ada entry jurnal untuk akun ini ---
    if (!allEntries.length && akunId) {
      (DB.get('kasbank') || []).forEach(k => {
        if (String(k.akunKasId) !== akunId) return;
        const nilai = Number(k.nilai) || 0;
        if (nilai <= 0) return;
        const isMasuk = ['Penerimaan Kas', 'Penerimaan Piutang'].includes(k.tipe);
        allEntries.push({
          tanggal: k.tanggal || '',
          noJurnal: '(belum dijurnal)',
          noTransaksi: k.noBukti || k.noTransaksi || '',
          tipe: k.tipe || 'Kas/Bank',
          keterangan: k.keterangan || k.catatan || '',
          status: 'KasBank',
          jurnalId: '',
          masuk: isMasuk ? nilai : 0,
          keluar: isMasuk ? 0 : nilai,
          source: 'kasbank',
          kasbankId: k.id
        });
      });
    }

    allEntries.sort((a, b) =>
      String(a.tanggal).localeCompare(String(b.tanggal)) ||
      String(a.noJurnal).localeCompare(String(b.noJurnal)) ||
      String(a.noTransaksi).localeCompare(String(b.noTransaksi))
    );

    let saldoAwal = 0;
    const periodRows = [];
    allEntries.forEach(e => {
      if (!periodPrefix) {
        periodRows.push(e);
      } else if (inPeriod(e.tanggal)) {
        periodRows.push(e);
      } else if (beforePeriod(e.tanggal)) {
        saldoAwal += (e.masuk || 0) - (e.keluar || 0);
      }
    });

    let saldo = saldoAwal;
    let totalMasuk = 0;
    let totalKeluar = 0;
    const rows = periodRows.map(e => {
      saldo += (e.masuk || 0) - (e.keluar || 0);
      totalMasuk += e.masuk || 0;
      totalKeluar += e.keluar || 0;
      let kasbankId = e.kasbankId || '';
      if (!kasbankId && e.noTransaksi) {
        const kb = (DB.get('kasbank') || []).find(k =>
          String(k.noBukti) === String(e.noTransaksi) ||
          String(k.noTransaksi) === String(e.noTransaksi)
        );
        if (kb) kasbankId = kb.id;
      }
      return { ...e, saldo, kasbankId };
    });

    const monthNames = {
      '01': 'Januari', '02': 'Februari', '03': 'Maret', '04': 'April',
      '05': 'Mei', '06': 'Juni', '07': 'Juli', '08': 'Agustus',
      '09': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember'
    };
    const periodeLabel = bulan && tahun
      ? `${monthNames[String(bulan).padStart(2, '0')] || bulan} ${tahun}`
      : (tahun ? `Tahun ${tahun}` : 'Semua periode');

    return {
      akun,
      saldoAwal,
      rows,
      totalMasuk,
      totalKeluar,
      saldoAkhir: saldoAwal + totalMasuk - totalKeluar,
      periodeLabel,
      fromKasbankFallback: allEntries.some(e => e.source === 'kasbank')
    };
  },

  renderHistoriKas(container) {
    try {
      const accounts = this.getKasBankAccounts();
      const f = this.getHistoriKasFilter();
      const now = new Date();
      const curYear = now.getFullYear();
      const years = [];
      for (let y = curYear + 1; y >= curYear - 10; y--) years.push(y);
      const months = [
        { v: '', l: 'Semua bulan' },
        { v: '01', l: 'Januari' }, { v: '02', l: 'Februari' }, { v: '03', l: 'Maret' },
        { v: '04', l: 'April' }, { v: '05', l: 'Mei' }, { v: '06', l: 'Juni' },
        { v: '07', l: 'Juli' }, { v: '08', l: 'Agustus' }, { v: '09', l: 'September' },
        { v: '10', l: 'Oktober' }, { v: '11', l: 'November' }, { v: '12', l: 'Desember' }
      ];

      if (!accounts.length) {
        container.innerHTML = `
          <div class="bg-white rounded-xl border border-gray-200 p-8 text-center max-w-lg mx-auto">
            <div class="w-14 h-14 mx-auto mb-3 rounded-full bg-primary-50 text-primary-600 flex items-center justify-center text-2xl">
              <i class="fas fa-wallet"></i>
            </div>
            <p class="text-gray-800 font-semibold">Belum ada rekening Kas / Bank</p>
            <p class="text-sm text-gray-500 mt-2">Buat akun Kas atau Bank di <strong>Master Data → Daftar Akun</strong> (contoh 1-1000 Kas, 1-1100 Bank), lalu catat transaksi di <strong>Keuangan → Kas &amp; Bank</strong> dan Approve jurnalnya.</p>
            <div class="mt-4 flex flex-wrap gap-2 justify-center">
              <button type="button" onclick="App.navigate('akun')" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm">Daftar Akun</button>
              <button type="button" onclick="App.navigate('kasbank')" class="px-4 py-2 border border-gray-300 rounded-lg text-sm">Kas &amp; Bank</button>
            </div>
          </div>`;
        return;
      }

      const hist = this.buildKasHistory(f);
      const akunLabel = hist.akun
        ? `${hist.akun.noAkun || ''} — ${hist.akun.namaAkun || ''}`
        : '—';

      const bodyRows = hist.rows.map(r => {
        const noJurnalCell = r.jurnalId
          ? `<button type="button" class="text-primary-600 hover:underline font-medium text-left" onclick="Laporan.viewJurnal('${r.jurnalId}')">${Utils.escapeHtml(r.noJurnal)}</button>`
          : `<span class="text-gray-400 text-sm">${Utils.escapeHtml(r.noJurnal || '—')}</span>`;
        return `<tr class="hover:bg-gray-50">
          <td class="whitespace-nowrap">${Utils.formatDate(r.tanggal)}</td>
          <td>${noJurnalCell}</td>
          <td class="text-sm">${Utils.escapeHtml(r.noTransaksi || '—')}</td>
          <td><span class="badge badge-info">${Utils.escapeHtml(r.tipe || '—')}</span></td>
          <td class="text-sm max-w-xs truncate" title="${Utils.escapeHtml(r.keterangan || '')}">${Utils.escapeHtml(r.keterangan || '—')}</td>
          <td class="text-right text-green-700">${r.masuk ? Utils.formatRupiah(r.masuk) : ''}</td>
          <td class="text-right text-red-600">${r.keluar ? Utils.formatRupiah(r.keluar) : ''}</td>
          <td class="text-right font-semibold">${Utils.formatRupiah(r.saldo)}</td>
        </tr>`;
      }).join('') || `<tr><td colspan="8" class="text-center text-gray-400 py-10">Tidak ada mutasi pada periode ini. Coba “Semua bulan”, centang Draft, atau Approve jurnal Kas &amp; Bank.</td></tr>`;

      const fallbackNote = hist.fromKasbankFallback
        ? `<div class="mx-5 mt-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">Menampilkan data dari transaksi Kas &amp; Bank (jurnal Posted belum ada untuk rekening ini). Approve jurnal agar histori resmi dari Buku Besar.</div>`
        : '';

      container.innerHTML = `
        <div class="space-y-4 print-area" id="histori-kas-print">
          <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start no-print">
              <div>
                <h3 class="font-semibold text-gray-900">Histori Kas &amp; Bank</h3>
                <p class="text-xs text-gray-500 mt-1">Mutasi &amp; saldo berjalan · <strong>${Utils.escapeHtml(akunLabel)}</strong> · ${Utils.escapeHtml(hist.periodeLabel)}</p>
              </div>
              <div class="flex flex-wrap items-end gap-2">
                <div>
                  <label class="text-xs text-gray-500 block mb-1">Rekening</label>
                  <select id="hk-akun" class="border rounded-lg px-2 py-1.5 text-sm min-w-[200px]" onchange="Laporan.applyHistoriKasFilter()">
                    ${accounts.map(a => `<option value="${a.id}" ${String(f.akunId) === String(a.id) ? 'selected' : ''}>${Utils.escapeHtml(a.noAkun)} — ${Utils.escapeHtml(a.namaAkun)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="text-xs text-gray-500 block mb-1">Bulan</label>
                  <select id="hk-bulan" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyHistoriKasFilter()">
                    ${months.map(m => `<option value="${m.v}" ${String(f.bulan) === String(m.v) ? 'selected' : ''}>${m.l}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="text-xs text-gray-500 block mb-1">Tahun</label>
                  <select id="hk-tahun" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyHistoriKasFilter()">
                    ${years.map(y => `<option value="${y}" ${String(f.tahun) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
                  </select>
                </div>
                <label class="flex items-center gap-1.5 text-xs text-gray-600 pb-2 cursor-pointer">
                  <input type="checkbox" id="hk-include-draft" ${f.includeDraft ? 'checked' : ''} onchange="Laporan.applyHistoriKasFilter()"> Sertakan Draft
                </label>
                <button type="button" onclick="Laporan.exportHistoriKasExcel()" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm">
                  <i class="fas fa-file-excel"></i> Excel
                </button>
                <button type="button" onclick="window.print()" class="px-3 py-1.5 bg-gray-700 hover:bg-gray-800 text-white rounded-lg text-sm">
                  <i class="fas fa-print"></i> Cetak
                </button>
              </div>
            </div>

            ${fallbackNote}

            <div class="px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border-b">
              <div class="bg-gray-50 rounded-lg p-3">
                <p class="text-xs text-gray-500">Saldo Awal</p>
                <p class="font-semibold text-gray-800">${Utils.formatRupiah(hist.saldoAwal)}</p>
              </div>
              <div class="bg-green-50 rounded-lg p-3">
                <p class="text-xs text-green-700">Total Masuk</p>
                <p class="font-semibold text-green-800">${Utils.formatRupiah(hist.totalMasuk)}</p>
              </div>
              <div class="bg-red-50 rounded-lg p-3">
                <p class="text-xs text-red-600">Total Keluar</p>
                <p class="font-semibold text-red-700">${Utils.formatRupiah(hist.totalKeluar)}</p>
              </div>
              <div class="bg-primary-50 rounded-lg p-3">
                <p class="text-xs text-primary-700">Saldo Akhir</p>
                <p class="font-bold text-primary-900 text-lg">${Utils.formatRupiah(hist.saldoAkhir)}</p>
              </div>
            </div>

            <div class="px-5 py-2 hidden print-only">
              <h2 class="text-lg font-bold">Histori Kas &amp; Bank</h2>
              <p class="text-sm">${Utils.escapeHtml(akunLabel)} · ${Utils.escapeHtml(hist.periodeLabel)}</p>
            </div>

            <div class="overflow-x-auto">
              <table class="data-table w-full">
                <thead>
                  <tr>
                    <th class="text-left">Tanggal</th>
                    <th class="text-left">No. Jurnal</th>
                    <th class="text-left">No. Transaksi</th>
                    <th class="text-left">Tipe</th>
                    <th class="text-left">Keterangan</th>
                    <th class="text-right">Masuk</th>
                    <th class="text-right">Keluar</th>
                    <th class="text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody>${bodyRows}</tbody>
                <tfoot>
                  <tr class="border-t-2 font-bold bg-gray-50">
                    <td colspan="5" class="p-2 text-right">Total periode</td>
                    <td class="p-2 text-right text-green-700">${Utils.formatRupiah(hist.totalMasuk)}</td>
                    <td class="p-2 text-right text-red-600">${Utils.formatRupiah(hist.totalKeluar)}</td>
                    <td class="p-2 text-right">${Utils.formatRupiah(hist.saldoAkhir)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p class="px-5 py-2 text-xs text-gray-400 no-print">${hist.rows.length} baris · Sumber: ${hist.fromKasbankFallback ? 'Kas &amp; Bank (fallback)' : 'Jurnal Posted'} · Klik No. Jurnal untuk detail</p>
          </div>
        </div>`;
    } catch (err) {
      console.error('renderHistoriKas', err);
      container.innerHTML = `<div class="bg-red-50 text-red-700 p-4 rounded-lg border border-red-200">
        <p class="font-semibold">Gagal memuat Histori Kas &amp; Bank</p>
        <p class="text-sm mt-1">${Utils.escapeHtml(err.message || String(err))}</p>
      </div>`;
    }
  },

  exportHistoriKasExcel() {
    const f = this.getHistoriKasFilter();
    const hist = this.buildKasHistory(f);
    if (!hist.akun) {
      Utils.showToast('Pilih rekening terlebih dahulu', 'error');
      return;
    }
    const esc = (v) => {
      const s = v == null ? '' : String(v);
      if (/[;"\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    const lines = [];
    lines.push(`Akun;${esc((hist.akun.noAkun || '') + ' ' + (hist.akun.namaAkun || ''))}`);
    lines.push(`Periode;${esc(hist.periodeLabel)}`);
    lines.push(`Saldo Awal;${hist.saldoAwal}`);
    lines.push('');
    lines.push('Tanggal;No Jurnal;No Transaksi;Tipe;Keterangan;Masuk;Keluar;Saldo');
    hist.rows.forEach(r => {
      lines.push([
        esc(r.tanggal), esc(r.noJurnal), esc(r.noTransaksi), esc(r.tipe),
        esc(r.keterangan), r.masuk || 0, r.keluar || 0, r.saldo
      ].join(';'));
    });
    lines.push(['TOTAL', '', '', '', '', hist.totalMasuk, hist.totalKeluar, hist.saldoAkhir].join(';'));
    const bom = '\uFEFF';
    const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const tag = String(hist.akun.noAkun || 'kas').replace(/[^\w\-]+/g, '_') + '_' + (f.tahun || '') + (f.bulan ? '-' + f.bulan : '');
    a.download = `histori_kas_${tag}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    Utils.showToast('Histori Kas & Bank diexport');
  },



};
window.Laporan = Laporan;

