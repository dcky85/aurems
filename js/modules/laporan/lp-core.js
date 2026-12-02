/**
 * Laporan — core helpers & branch filter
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
};

if (typeof window !== "undefined") window.Laporan = Laporan;
