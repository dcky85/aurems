/**
 * Transaksi — helpers, date filter, page loader
 */
const Transaksi = {
  /**
   * Simpan transaksi + jurnal lewat server.
   * @returns {Promise<{item, jurnalResult}>}
   */
  /** Label cabang untuk tampilan list */
  formatBranch(item) {
    if (!item) return '—';
    if (item.branchKode && item.branchNama) return `${item.branchKode}`;
    if (item.branchNama) return item.branchNama;
    if (item.branchKode) return item.branchKode;
    if (item.branch_id) return String(item.branch_id).slice(0, 8);
    return '—';
  },

  /** Cap cabang dari user login (client-side, sebelum kirim server) */
  stampBranch(item) {
    if (!item || item.branch_id) return item;
    const u = DB.currentUser || {};
    if (u.branch_id) {
      item.branch_id = u.branch_id;
      item.branchNama = u.branchName || '';
      item.branchKode = u.branchKode || '';
    } else if (u.role === 'admin' || u.isHq) {
      item.branchNama = item.branchNama || 'HQ';
      item.branchKode = item.branchKode || 'HQ';
    }
    return item;
  },

  async saveWithJurnal(collection, data, isEdit, editId, jurnalSpec) {
    const item = { ...data };
    if (isEdit) item.id = String(editId);
    else if (!item.id) item.id = DB.nextId(collection);
    this.stampBranch(item);

    let jurnal = null;
    if (jurnalSpec && jurnalSpec.entries && jurnalSpec.entries.length) {
      jurnal = {
        tipe: jurnalSpec.tipe,
        noTransaksi: jurnalSpec.noTransaksi || item.noTransaksi || item.noBukti,
        tanggal: jurnalSpec.tanggal || item.tanggal,
        entries: jurnalSpec.entries,
        keterangan: jurnalSpec.keterangan || item.keterangan || ''
      };
    }

    if (typeof DB.saveTxAsync === 'function') {
      const result = await DB.saveTxAsync(collection, item, jurnal);
      return {
        item: result.item,
        jurnalResult: result.jurnal,
        locked: !!(result.jurnal && result.jurnal.locked)
      };
    }
    // fallback offline
    if (isEdit) DB.update(collection, editId, item);
    else DB.add(collection, item);
    let j = null;
    if (jurnal) {
      j = await App.syncJurnal(jurnal.tipe, jurnal.noTransaksi, jurnal.tanggal, jurnal.entries, jurnal.keterangan);
    }
    return { item, jurnalResult: j ? { jurnal: j } : null, locked: !j && !!jurnal };
  },

  render(page, container) {
    if (page === 'pembelian') this.renderPembelian(container);
    else if (page === 'penjualan') this.renderPenjualan(container);
    else if (page === 'penerimaan') this.renderPenerimaan(container);
    else if (page === 'pengiriman') this.renderPengiriman(container);
    else if (page === 'kasbank') this.renderKasBank(container);
  },

  /** Default rentang: bulan berjalan (1 s/d akhir bulan) */
  getDefaultMonthRange() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const from = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(y, m + 1, 0).getDate();
    const to = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return { from, to };
  },

  getDateRange(pageKey) {
    const kFrom = `sf_date_from_${pageKey}`;
    const kTo = `sf_date_to_${pageKey}`;
    const kInit = `sf_date_init_${pageKey}`;
    if (!sessionStorage.getItem(kInit)) {
      const def = this.getDefaultMonthRange();
      sessionStorage.setItem(kFrom, def.from);
      sessionStorage.setItem(kTo, def.to);
      sessionStorage.setItem(kInit, '1');
    }
    return {
      from: sessionStorage.getItem(kFrom) || '',
      to: sessionStorage.getItem(kTo) || ''
    };
  },

  applyDateRange(pageKey) {
    const from = document.getElementById(`date-from-${pageKey}`)?.value || '';
    const to = document.getElementById(`date-to-${pageKey}`)?.value || '';
    sessionStorage.setItem(`sf_date_from_${pageKey}`, from);
    sessionStorage.setItem(`sf_date_to_${pageKey}`, to);
    sessionStorage.setItem(`sf_date_init_${pageKey}`, '1');
    TableUI.getState(pageKey).page = 1;
    TableUI.refresh(pageKey);
  },

  resetDateRange(pageKey) {
    const def = this.getDefaultMonthRange();
    sessionStorage.setItem(`sf_date_from_${pageKey}`, def.from);
    sessionStorage.setItem(`sf_date_to_${pageKey}`, def.to);
    sessionStorage.setItem(`sf_date_init_${pageKey}`, '1');
    TableUI.getState(pageKey).page = 1;
    TableUI.refresh(pageKey);
  },

  clearDateRange(pageKey) {
    sessionStorage.setItem(`sf_date_from_${pageKey}`, '');
    sessionStorage.setItem(`sf_date_to_${pageKey}`, '');
    sessionStorage.setItem(`sf_date_init_${pageKey}`, '1');
    TableUI.getState(pageKey).page = 1;
    TableUI.refresh(pageKey);
  },

  dateFilterBar(pageKey, dateF) {
    const rangeLabel = (dateF.from || dateF.to)
      ? `${dateF.from ? Utils.formatDate(dateF.from) : '…'} s/d ${dateF.to ? Utils.formatDate(dateF.to) : '…'}`
      : 'Semua tanggal';
    return `
      <div class="px-5 py-3 border-b bg-white flex flex-wrap items-end gap-3">
        <div>
          <label class="text-xs text-gray-500 block mb-1">Dari tanggal</label>
          <input type="date" id="date-from-${pageKey}" value="${dateF.from || ''}" class="border rounded-lg px-2 py-1.5 text-sm">
        </div>
        <div>
          <label class="text-xs text-gray-500 block mb-1">Sampai tanggal</label>
          <input type="date" id="date-to-${pageKey}" value="${dateF.to || ''}" class="border rounded-lg px-2 py-1.5 text-sm">
        </div>
        <button type="button" onclick="Transaksi.applyDateRange('${pageKey}')"
          class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm">
          <i class="fas fa-filter"></i> Terapkan
        </button>
        <button type="button" onclick="Transaksi.resetDateRange('${pageKey}')"
          class="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm" title="Kembali ke bulan berjalan">
          Bulan ini
        </button>
        <button type="button" onclick="Transaksi.clearDateRange('${pageKey}')"
          class="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm" title="Tampilkan semua tanggal">
          Semua
        </button>
        <span class="text-xs text-gray-500 ml-auto self-center">
          <i class="fas fa-calendar-alt text-primary-500"></i> ${rangeLabel}
        </span>
      </div>`;
  },

  /** Helper: load halaman transaksi dari server (paginasi + tanggal) */
  async _loadPage(collection, pageKey) {
    const st = TableUI.getState(pageKey);
    const dateF = this.getDateRange(pageKey);
    try {
      return await DB.fetchList(collection, {
        page: st.page || 1,
        limit: st.limit || 50,
        q: st.search || '',
        sort: st.sortKey || 'tanggal',
        order: st.sortDir || 'desc',
        start: dateF.from || '',
        end: dateF.to || ''
      });
    } catch (e) {
      console.error(e);
      Utils.showToast('Gagal memuat data', 'error');
      return { items: [], total: 0, page: 1, totalPages: 1, limit: 50 };
    }
  },

  // ========== PEMBELIAN ==========
};

if (typeof window !== "undefined") window.Transaksi = Transaksi;
