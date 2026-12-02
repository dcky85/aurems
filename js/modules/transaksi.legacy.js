/**
 * Transaction Modules: Pembelian, Penjualan, Penerimaan, Pengiriman, KasBank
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
  async renderPembelian(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    const pageData = await this._loadPage('pembelian', 'pembelian');
    const items = pageData.items;
    const total = pageData.total;
    const filters = [];

    const rows = items.map(p => `<tr>
      <td>${Utils.escapeHtml(p.noTransaksi)}</td>
      <td>${Utils.formatDate(p.tanggal)}</td>
      <td class="text-xs text-gray-600">${Utils.escapeHtml(this.formatBranch(p))}</td>
      <td>${Utils.escapeHtml(p.namaPemasok || '-')}</td>
      <td>${Utils.escapeHtml(p.namaProyek || '-')}</td>
      <td class="text-right">${Utils.formatRupiah(p.totalHarga)}</td>
      <td class="text-right">${Utils.formatRupiah(p.ppn)}</td>
      <td class="text-right font-semibold">${Utils.formatRupiah(p.totalHargaPPN)}</td>
      <td class="actions">
        <button onclick="Transaksi.viewPembelian('${p.id}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
        <button onclick="Transaksi.editPembelian('${p.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>
        <button onclick="Transaksi.removeTransaksi('pembelian','${p.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('') || `<tr><td colspan="9" class="text-center text-gray-400 py-8">Tidak ada data</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex items-center justify-between">
          <h3 class="font-semibold">Daftar Pembelian <span class="text-gray-400 font-normal">(${total.toLocaleString('id-ID')})</span></h3>
          <button onclick="Transaksi.addPembelian()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
            <i class="fas fa-plus"></i> Transaksi Baru
          </button>
        </div>
        ${TableUI.toolbar('pembelian', { searchPlaceholder: 'Cari no. transaksi, pemasok, proyek...', filters, total, shown: items.length })}
        ${this.dateFilterBar('pembelian', this.getDateRange('pembelian'))}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('pembelian','noTransaksi','No. Transaksi')}
              ${TableUI.th('pembelian','tanggal','Tanggal')}
              ${TableUI.th('pembelian','branchKode','Cabang')}
              ${TableUI.th('pembelian','namaPemasok','Pemasok')}
              ${TableUI.th('pembelian','namaProyek','Proyek')}
              ${TableUI.th('pembelian','totalHarga','Total Harga','text-right')}
              ${TableUI.th('pembelian','ppn','PPN','text-right')}
              ${TableUI.th('pembelian','totalHargaPPN','Total + PPN','text-right')}
              <th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${TableUI.pager('pembelian', pageData.page, pageData.totalPages, total)}
      </div>
    `;
  },


  async addPembelian() {
    await this.openPembelianForm(null);
  },

  async openPembelianForm(editId) {
    if (typeof Order !== 'undefined' && Order.ensureOpenPOs) {
      await Order.ensureOpenPOs();
    }
    let existing = editId ? DB.find('pembelian', editId) : null;
    if (editId && !existing && typeof DB.fetchRecord === 'function') {
      try { existing = await DB.fetchRecord('pembelian', editId); } catch (_) {}
    }
    const isEdit = !!existing;
    const pemasokOpts = DB.get('pemasok').map(p =>
      `<option value="${p.id}" ${existing && String(p.id) === String(existing.pemasokId) ? 'selected' : ''}>${Utils.escapeHtml(p.namaPemasok)}</option>`
    ).join('');
    const proyekOpts = DB.get('proyek').map(p =>
      `<option value="${p.id}" ${existing && String(p.id) === String(existing.proyekId) ? 'selected' : ''}>${Utils.escapeHtml(p.noProyek)} - ${Utils.escapeHtml(p.namaProyek)}</option>`
    ).join('');
    const produkOpts = DB.get('produk').map(p =>
      `<option value="${p.id}" data-nama="${Utils.escapeHtml(p.namaProduk)}" data-sku="${Utils.escapeHtml(p.sku || '')}">${Utils.escapeHtml(p.namaProduk)} (${p.sku || '-'})</option>`
    ).join('');

    let noTrans = existing ? existing.noTransaksi : '';
    if (!existing) {
      try { noTrans = await DB.fetchNextDocNo('pembelian', Utils.today()); }
      catch (e) { noTrans = Utils.generateNo('PB', (DB.load().counters || {}).pembelian || 1); }
    }
    const ppnRate = existing && existing.ppnRate != null ? existing.ppnRate : 11;

    const body = `
      <div class="form-grid mb-4">
        <div class="form-group col-span-full">
          <label>Ambil dari Order Pembelian</label>
          <select name="_loadPO" onchange="if(this.value) Order.loadPOToPembelian(this.value)">
            <option value="">-- Pilih PO (opsional) --</option>
            ${Order.openPOOptions(existing?.poId || '')}
          </select>
        </div>
        <div class="form-group"><label>No. Transaksi</label><input type="text" name="noTransaksi" value="${Utils.escapeHtml(noTrans)}" readonly class="bg-gray-50"></div>
        <div class="form-group"><label>Tanggal *</label><input type="date" name="tanggal" value="${existing ? (existing.tanggal || '') : Utils.today()}" required></div>
        <div class="form-group"><label>Pemasok *</label><select name="pemasokId" required><option value="">-- Pilih --</option>${pemasokOpts}</select></div>
        <div class="form-group"><label>Proyek</label><select name="proyekId"><option value="">-- Pilih --</option>${proyekOpts}</select></div>
        <div class="form-group"><label>No. Faktur Pajak</label><input type="text" name="noFakturPajak" value="${Utils.escapeHtml(existing?.noFakturPajak || '')}"></div>
        <div class="form-group"><label>Tanggal Faktur Pajak</label><input type="date" name="tglFakturPajak" value="${existing?.tglFakturPajak || ''}"></div>
        <div class="form-group"><label>Tarif PPN (%)</label>
          <input type="number" id="pb-ppn-rate" name="ppnRate" value="${ppnRate}" min="0" max="100" step="0.01"
            oninput="Transaksi.recalcLines('pb')" class="w-full">
        </div>
        <div class="form-group flex items-end">
          <label class="flex items-center gap-2 cursor-pointer pb-2">
            <input type="checkbox" id="pb-harga-inclusive" ${existing?.hargaInclusive ? 'checked' : ''} onchange="Transaksi.recalcLines('pb')">
            <span class="text-sm">Harga termasuk PPN</span>
          </label>
        </div>
        <div class="form-group col-span-full"><label>Keterangan</label><input type="text" name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || '')}"></div>
      </div>
      <div class="mb-2 flex justify-between items-center">
        <h4 class="font-medium text-sm">Detail Barang</h4>
        <button type="button" onclick="Transaksi.addLineItem('pb')" class="text-sm text-primary-600 hover:underline"><i class="fas fa-plus"></i> Tambah Baris</button>
      </div>
      <div class="line-items overflow-x-auto">
        <table id="pb-items">
          <thead><tr>
            <th>Produk</th><th width="80">Kode</th><th width="80">Qty</th><th width="120">Harga</th><th width="120">Total</th><th width="40"></th>
          </tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <div class="mt-4 flex flex-wrap justify-end gap-6 text-sm">
        <div>Subtotal: <strong id="pb-subtotal">Rp 0</strong></div>
        <div><span id="pb-ppn-label">PPN (${ppnRate}%):</span> <strong id="pb-ppn">Rp 0</strong></div>
        <div>Grand Total: <strong id="pb-grand" class="text-lg text-primary-700">Rp 0</strong></div>
      </div>
    `;
    window._produkOpts = produkOpts;

    App.openModal(isEdit ? `Edit Pembelian ${noTrans}` : 'Transaksi Pembelian Baru', body, () => {
      const form = document.getElementById('modal-body');
      const pemasokId = form.querySelector('[name="pemasokId"]').value;
      if (!pemasokId) { Utils.showToast('Pemasok wajib dipilih', 'error'); return; }
      const pemasok = DB.find('pemasok', pemasokId);
      const proyekId = form.querySelector('[name="proyekId"]').value;
      const proyek = proyekId ? DB.find('proyek', proyekId) : null;

      const lineItems = [];
      form.querySelectorAll('#pb-items tbody tr').forEach(tr => {
        const produkId = tr.querySelector('.item-produk')?.value;
        const qty = Utils.parseNumber(tr.querySelector('.item-qty')?.value);
        const harga = Utils.parseNumber(tr.querySelector('.item-harga')?.value);
        if (produkId && qty > 0) {
          const prod = DB.find('produk', produkId);
          lineItems.push({
            produkId, namaBarang: prod?.namaProduk || '', kode: prod?.sku || '',
            kuantitas: qty, harga, totalHarga: qty * harga
          });
        }
      });
      if (lineItems.length === 0) { Utils.showToast('Minimal 1 item barang', 'error'); return; }

      const totals = Transaksi.computeTotalsFromForm('pb');
      const rate = totals.rate;
      const totalHarga = totals.base;
      const ppn = totals.ppn;
      const totalHargaPPN = totals.grand;
      if (Transaksi.isHargaInclusive('pb') && totals.lineSum > 0) {
        const factor = totals.base / totals.lineSum;
        lineItems.forEach(it => {
          it.hargaInclusive = it.harga;
          it.harga = Math.round((it.harga * factor) * 100) / 100;
          it.totalHarga = Math.round(it.kuantitas * it.harga);
        });
        const sumItems = lineItems.reduce((s, i) => s + i.totalHarga, 0);
        if (lineItems.length && sumItems !== totalHarga) {
          lineItems[lineItems.length - 1].totalHarga += (totalHarga - sumItems);
        }
      }

      const data = {
        noTransaksi: form.querySelector('[name="noTransaksi"]').value,
        tanggal: form.querySelector('[name="tanggal"]').value,
        pemasokId, namaPemasok: pemasok?.namaPemasok || '',
        proyekId: proyekId || '', namaProyek: proyek?.namaProyek || '',
        noFakturPajak: form.querySelector('[name="noFakturPajak"]').value,
        tglFakturPajak: form.querySelector('[name="tglFakturPajak"]').value,
        keterangan: form.querySelector('[name="keterangan"]').value,
        items: lineItems,
        ppnRate: rate,
        hargaInclusive: Transaksi.isHargaInclusive('pb'),
        totalHarga, ppn, totalHargaPPN,
        poId: form.querySelector('[name="poId"]')?.value || existing?.poId || '',
        noPO: form.querySelector('[name="noPO"]')?.value || existing?.noPO || ''
      };

      const akunPersediaan = DB.get('akun').find(a => a.noAkun === '1-1300');
      const akunPPNMasukan = DB.get('akun').find(a => a.noAkun === '2-1200');
      const akunHutang = DB.get('akun').find(a => a.noAkun === '2-1000');
      const entries = [];
      if (akunPersediaan && akunHutang) {
        entries.push({ akunId: akunPersediaan.id, noAkun: akunPersediaan.noAkun, namaAkun: akunPersediaan.namaAkun, debit: totalHarga, kredit: 0 });
        if (ppn > 0 && akunPPNMasukan) entries.push({ akunId: akunPPNMasukan.id, noAkun: akunPPNMasukan.noAkun, namaAkun: akunPPNMasukan.namaAkun, debit: ppn, kredit: 0 });
        entries.push({ akunId: akunHutang.id, noAkun: akunHutang.noAkun, namaAkun: akunHutang.namaAkun, debit: 0, kredit: totalHargaPPN });
      } else {
        const missing = [];
        if (!akunPersediaan) missing.push('1-1300 Persediaan');
        if (!akunHutang) missing.push('2-1000 Hutang');
        Utils.showToast(
          'Tidak bisa buat jurnal: akun ' + missing.join(' & ') + ' tidak ditemukan di Daftar Akun. Faktur tetap bisa disimpan tanpa jurnal.',
          'error'
        );
      }
      if (ppn > 0 && !akunPPNMasukan && akunPersediaan && akunHutang) {
        Utils.showToast('Peringatan: akun 2-1200 PPN Masukan tidak ada — PPN tidak dijurnal.', 'error');
      }

      if (!data.proyekId) {
        Utils.showToast('Tips: isi Proyek agar faktur masuk Laporan Proyek.', 'error');
      }
      (async () => {
        try {
          const result = await Transaksi.saveWithJurnal('pembelian', data, isEdit, editId, entries.length ? {
            tipe: 'Pembelian',
            noTransaksi: data.noTransaksi,
            tanggal: data.tanggal,
            entries,
            keterangan: data.keterangan || `Pembelian dari ${data.namaPemasok}`
          } : null);
          if (entries.length) {
            if (result.locked) Utils.showToast(isEdit ? 'Pembelian diupdate (jurnal Posted tidak diubah)' : 'Pembelian disimpan (jurnal terkunci)');
            else Utils.showToast(isEdit ? 'Pembelian & jurnal draft diupdate' : 'Pembelian berhasil disimpan & jurnal draft dibuat');
          } else {
            Utils.showToast(isEdit ? 'Pembelian berhasil diupdate' : 'Pembelian berhasil disimpan');
          }
          App.closeModal();
          const poId = data.poId || form.querySelector('[name="poId"]')?.value;
          if (poId && typeof Order !== 'undefined' && Order.askUpdateStatus) {
            await Order.askUpdateStatus('orderPembelian', poId, 'Faktur Pembelian');
          }
          App.navigate('pembelian');
        } catch (e) {
          Utils.showToast(e.message || 'Gagal menyimpan pembelian', 'error');
        }
      })();
    });

    setTimeout(() => {
      if (existing && existing.items && existing.items.length) {
        existing.items.forEach(it => Transaksi.addLineItem('pb', it));
      } else {
        Transaksi.addLineItem('pb');
      }
      Transaksi.recalcLines('pb');
    }, 100);
  },


  addLineItem(prefix, itemData = null) {
    const tbody = document.querySelector(`#${prefix}-items tbody`);
    if (!tbody) return;
    const opts = window._produkOpts || '';
    const qty = itemData ? (itemData.kuantitas ?? 1) : 1;
    const harga = itemData ? (itemData.harga ?? 0) : 0;
    const total = qty * harga;
    const produkId = itemData ? String(itemData.produkId || '') : '';
    const kode = itemData ? (itemData.kode || '') : '';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><select class="item-produk" onchange="Transaksi.onProdukChange(this)">${opts ? '<option value="">-- Pilih --</option>' + opts : '<option value="">Tidak ada produk</option>'}</select></td>
      <td><input type="text" class="item-kode" readonly class="bg-gray-50" value="${Utils.escapeHtml(kode)}"></td>
      <td><input type="number" class="item-qty" value="${qty}" min="0" step="any" oninput="Transaksi.recalcLines('${prefix}')"></td>
      <td><input type="number" class="item-harga" value="${harga}" min="0" step="any" oninput="Transaksi.recalcLines('${prefix}')"></td>
      <td><input type="text" class="item-total" value="${total.toLocaleString('id-ID')}" readonly class="bg-gray-50"></td>
      <td><button type="button" onclick="this.closest('tr').remove();Transaksi.recalcLines('${prefix}')" class="text-danger-500"><i class="fas fa-times"></i></button></td>
    `;
    tbody.appendChild(tr);
    if (produkId) {
      const sel = tr.querySelector('.item-produk');
      if (sel) sel.value = produkId;
    }
  },

  addLineItemSimple(prefix, itemData = null) {
    const tbody = document.querySelector(`#${prefix}-items tbody`);
    if (!tbody) return;
    const tr = document.createElement('tr');
    const qty = itemData ? (itemData.kuantitas ?? 1) : 1;
    const produkId = itemData ? String(itemData.produkId || '') : '';
    const cost = itemData ? (itemData.unitCost ?? itemData.harga ?? '') : '';
    const costCol = prefix === 'rcv'
      ? `<td><input type="number" class="item-cost" value="${cost}" min="0" step="any" placeholder="Auto"></td>`
      : '';
    tr.innerHTML = `
      <td><select class="item-produk" onchange="Transaksi.onProdukSelect(this, '${prefix}')"><option value="">-- Pilih --</option>${window._produkOpts || ''}</select></td>
      <td><input class="item-kode bg-gray-50" readonly></td>
      <td><input type="number" class="item-qty" value="${qty}" min="0" step="any"></td>
      ${costCol}
      <td><button type="button" onclick="this.closest('tr').remove()" class="text-danger-500"><i class="fas fa-times"></i></button></td>
    `;
    tbody.appendChild(tr);
    if (produkId) {
      const sel = tr.querySelector('.item-produk');
      if (sel) sel.value = produkId;
      Transaksi.onProdukSelect(sel, prefix);
    }
    if (prefix === 'rcv' && !cost && produkId) {
      const c = Utils.getLastPurchasePrice(produkId);
      if (c) tr.querySelector('.item-cost').value = c;
    }
  },

  onProdukChange(sel) {
    const opt = sel.selectedOptions[0];
    const tr = sel.closest('tr');
    if (opt && opt.dataset.sku !== undefined) {
      tr.querySelector('.item-kode').value = opt.dataset.sku || '';
    }
  },

  onProdukSelect(sel, prefix) {
    this.onProdukChange(sel);
    if (prefix === 'rcv') {
      const tr = sel.closest('tr');
      const costInput = tr.querySelector('.item-cost');
      if (costInput && !costInput.value && sel.value) {
        const last = Utils.getLastPurchasePrice(sel.value);
        if (last) costInput.value = last;
      }
    }
  },

  getPpnRate(prefix) {
    const el = document.getElementById(`${prefix}-ppn-rate`);
    if (!el) return 11;
    const rate = parseFloat(el.value);
    return isNaN(rate) ? 11 : rate;
  },

  isHargaInclusive(prefix) {
    const el = document.getElementById(`${prefix}-harga-inclusive`);
    return !!(el && el.checked);
  },

  /**
   * Hitung subtotal baris + PPN.
   * Jika "Harga termasuk PPN" aktif: harga x qty = nilai termasuk pajak,
   * DPP dibalik dari total agar Grand Total tepat (tanpa selisih 1 rupiah).
   */
  recalcLines(prefix) {
    let lineSum = 0;
    document.querySelectorAll(`#${prefix}-items tbody tr`).forEach(tr => {
      const qty = Utils.parseNumber(tr.querySelector('.item-qty')?.value);
      const harga = Utils.parseNumber(tr.querySelector('.item-harga')?.value);
      const total = qty * harga;
      const totEl = tr.querySelector('.item-total');
      if (totEl) {
        // tampilkan utuh; jangan potong desimal saat input
        totEl.value = Number.isInteger(total)
          ? total.toLocaleString('id-ID')
          : total.toLocaleString('id-ID', { maximumFractionDigits: 4 });
      }
      lineSum += total;
    });
    const rate = this.getPpnRate(prefix);
    const inclusive = this.isHargaInclusive(prefix);
    let base, ppn, grand;
    if (inclusive) {
      ({ base, ppn, grand } = Utils.calcPpnFromInclusive(lineSum, rate));
    } else {
      ({ base, ppn, grand } = Utils.calcPpnFromBase(lineSum, rate));
    }
    const elSub = document.getElementById(`${prefix}-subtotal`);
    const elPpn = document.getElementById(`${prefix}-ppn`);
    const elGrand = document.getElementById(`${prefix}-grand`);
    const elLabel = document.getElementById(`${prefix}-ppn-label`);
    if (elSub) elSub.textContent = Utils.formatRupiah(base);
    if (elPpn) elPpn.textContent = Utils.formatRupiah(ppn);
    if (elGrand) elGrand.textContent = Utils.formatRupiah(grand);
    if (elLabel) {
      elLabel.textContent = inclusive
        ? `PPN (${rate}% dari harga termasuk pajak):`
        : `PPN (${rate}%):`;
    }
  },

  /** Ambil totalHarga, ppn, totalHargaPPN dari form baris saat ini */
  computeTotalsFromForm(prefix) {
    let lineSum = 0;
    document.querySelectorAll(`#${prefix}-items tbody tr`).forEach(tr => {
      const qty = Utils.parseNumber(tr.querySelector('.item-qty')?.value);
      const harga = Utils.parseNumber(tr.querySelector('.item-harga')?.value);
      lineSum += qty * harga;
    });
    const rate = this.getPpnRate(prefix);
    if (this.isHargaInclusive(prefix)) {
      return { ...Utils.calcPpnFromInclusive(lineSum, rate), rate, lineSum };
    }
    return { ...Utils.calcPpnFromBase(lineSum, rate), rate, lineSum };
  },



  viewPembelian(id) {
    const p = DB.find('pembelian', id);
    if (!p) return;
    const itemsHtml = (p.items || []).map(it => `
      <tr><td>${Utils.escapeHtml(it.namaBarang)}</td><td>${Utils.escapeHtml(it.kode)}</td>
      <td class="text-right">${Utils.formatNumber(it.kuantitas)}</td>
      <td class="text-right">${Utils.formatRupiah(it.harga)}</td>
      <td class="text-right">${Utils.formatRupiah(it.totalHarga)}</td></tr>
    `).join('');
    App.openModal('Detail Pembelian', `
      <div class="text-sm space-y-2 mb-4">
        <div class="grid grid-cols-2 gap-2">
          <div><span class="text-gray-500">No. Transaksi:</span> <strong>${Utils.escapeHtml(p.noTransaksi)}</strong></div>
          <div><span class="text-gray-500">Tanggal:</span> ${Utils.formatDate(p.tanggal)}</div>
          <div><span class="text-gray-500">Pemasok:</span> ${Utils.escapeHtml(p.namaPemasok)}</div>
          <div><span class="text-gray-500">Proyek:</span> ${Utils.escapeHtml(p.namaProyek || '-')}</div>
          <div><span class="text-gray-500">Faktur Pajak:</span> ${Utils.escapeHtml(p.noFakturPajak || '-')}</div>
          <div><span class="text-gray-500">Keterangan:</span> ${Utils.escapeHtml(p.keterangan || '-')}</div>
        </div>
      </div>
      <table class="data-table"><thead><tr><th>Barang</th><th>Kode</th><th class="text-right">Qty</th><th class="text-right">Harga</th><th class="text-right">Total</th></tr></thead>
      <tbody>${itemsHtml}</tbody></table>
      <div class="mt-3 text-right text-sm space-y-1">
        <div>Subtotal: ${Utils.formatRupiah(p.totalHarga)}</div>
        <div>PPN: ${Utils.formatRupiah(p.ppn)}</div>
        <div class="font-bold text-base">Total: ${Utils.formatRupiah(p.totalHargaPPN)}</div>
      </div>
    `, null);
    document.getElementById('modal-save').classList.add('hidden');
  },

  // ========== PENJUALAN ==========
  async renderPenjualan(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    const pageData = await this._loadPage('penjualan', 'penjualan');
    const items = pageData.items;
    const total = pageData.total;
    const filters = [];

    const rows = items.map(p => {
      const fromPos = String(p.sumber || '').toUpperCase() === 'POS' || p.posId || p.posNo;
      const lockTitle = fromPos ? 'Dari POS — ubah/hapus di Kasir POS' : '';
      return `<tr>
      <td>${Utils.escapeHtml(p.noTransaksi)}${fromPos ? ' <span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">POS</span>' : ''}</td>
      <td>${Utils.formatDate(p.tanggal)}</td>
      <td class="text-xs text-gray-600">${Utils.escapeHtml(this.formatBranch(p))}</td>
      <td>${Utils.escapeHtml(p.namaPelanggan || '-')}</td>
      <td>${Utils.escapeHtml(p.namaProyek || '-')}</td>
      <td class="text-right">${Utils.formatRupiah(p.totalHarga)}</td>
      <td class="text-right">${Utils.formatRupiah(p.ppn)}</td>
      <td class="text-right font-semibold">${Utils.formatRupiah(p.totalHargaPPN)}</td>
      <td class="actions">
        <button onclick="Transaksi.viewPenjualan('${p.id}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
        <button onclick="Print.printInvoice('${p.id}')" class="text-primary-600 px-1" title="Cetak Invoice"><i class="fas fa-print"></i></button>
        ${fromPos ? `
        <button disabled class="text-gray-300 px-1 cursor-not-allowed" title="${lockTitle}"><i class="fas fa-edit"></i></button>
        <button disabled class="text-gray-300 px-1 cursor-not-allowed" title="${lockTitle}"><i class="fas fa-trash"></i></button>
        ` : `
        <button onclick="Transaksi.editPenjualan('${p.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>
        <button onclick="Transaksi.removeTransaksi('penjualan','${p.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>
        `}
      </td>
    </tr>`;
    }).join('') || `<tr><td colspan="10" class="text-center text-gray-400 py-8">Tidak ada data</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex items-center justify-between">
          <h3 class="font-semibold">Daftar Penjualan <span class="text-gray-400 font-normal">(${total.toLocaleString('id-ID')})</span></h3>
          <div class="flex gap-2">
            <button onclick="Print.openDesignEditor()" class="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm flex items-center gap-2" title="Edit Desain Cetakan">
              <i class="fas fa-paint-brush"></i> <span class="hidden sm:inline">Desain</span>
            </button>
            <button onclick="Transaksi.addPenjualan()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-plus"></i> Transaksi Baru
            </button>
          </div>
        </div>
        ${TableUI.toolbar('penjualan', { searchPlaceholder: 'Cari no. transaksi, pelanggan, proyek...', filters, total, shown: items.length })}
        ${this.dateFilterBar('penjualan', this.getDateRange('penjualan'))}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('penjualan','noTransaksi','No. Transaksi')}
              ${TableUI.th('penjualan','tanggal','Tanggal')}
              ${TableUI.th('penjualan','branchKode','Cabang')}
              ${TableUI.th('penjualan','namaPelanggan','Pelanggan')}
              ${TableUI.th('penjualan','namaProyek','Proyek')}
              ${TableUI.th('penjualan','totalHarga','Total Harga','text-right')}
              ${TableUI.th('penjualan','ppn','PPN','text-right')}
              ${TableUI.th('penjualan','totalHargaPPN','Total + PPN','text-right')}
              <th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${TableUI.pager('penjualan', pageData.page, pageData.totalPages, total)}
      </div>
    `;
  },


  async addPenjualan() {
    await this.openPenjualanForm(null);
  },

  async openPenjualanForm(editId) {
    if (typeof Order !== 'undefined' && Order.ensureOpenSOs) {
      await Order.ensureOpenSOs();
    }
    let existing = editId ? DB.find('penjualan', editId) : null;
    if (editId && !existing) existing = await DB.fetchRecord('penjualan', editId);
    const isEdit = !!existing;
    const pelangganOpts = DB.get('pelanggan').map(p =>
      `<option value="${p.id}" ${existing && String(p.id) === String(existing.pelangganId) ? 'selected' : ''}>${Utils.escapeHtml(p.namaPelanggan)}</option>`
    ).join('');
    const proyekOpts = DB.get('proyek').map(p =>
      `<option value="${p.id}" ${existing && String(p.id) === String(existing.proyekId) ? 'selected' : ''}>${Utils.escapeHtml(p.noProyek)} - ${Utils.escapeHtml(p.namaProyek)}</option>`
    ).join('');
    const produkOpts = DB.get('produk').map(p =>
      `<option value="${p.id}" data-nama="${Utils.escapeHtml(p.namaProduk)}" data-sku="${Utils.escapeHtml(p.sku || '')}">${Utils.escapeHtml(p.namaProduk)} (${p.sku || '-'})</option>`
    ).join('');
    let noTrans = existing ? existing.noTransaksi : '';
    if (!existing) {
      try { noTrans = await DB.fetchNextDocNo('penjualan', Utils.today()); }
      catch (e) { noTrans = Utils.generateNo('PJ', (DB.load().counters || {}).penjualan || 1); }
    }
    const ppnRate = existing && existing.ppnRate != null ? existing.ppnRate : 11;

    const body = `
      <div class="form-grid mb-4">
        <div class="form-group col-span-full">
          <label>Ambil dari Surat Pesanan</label>
          <select name="_loadSO" onchange="if(this.value) Order.loadSOToPenjualan(this.value)">
            <option value="">-- Pilih SO (opsional) --</option>
            ${Order.openSOOptions(existing?.soId || '')}
          </select>
        </div>
        <div class="form-group"><label>No. Transaksi</label><input type="text" name="noTransaksi" value="${Utils.escapeHtml(noTrans)}" readonly class="bg-gray-50"></div>
        <div class="form-group"><label>Tanggal *</label><input type="date" name="tanggal" value="${existing ? (existing.tanggal || '') : Utils.today()}" required></div>
        <div class="form-group"><label>Pelanggan *</label><select name="pelangganId" required><option value="">-- Pilih --</option>${pelangganOpts}</select></div>
        <div class="form-group"><label>Proyek</label><select name="proyekId"><option value="">-- Pilih --</option>${proyekOpts}</select></div>
        <div class="form-group"><label>No. Faktur Pajak</label><input type="text" name="noFakturPajak" value="${Utils.escapeHtml(existing?.noFakturPajak || '')}"></div>
        <div class="form-group"><label>Tanggal Faktur Pajak</label><input type="date" name="tglFakturPajak" value="${existing?.tglFakturPajak || ''}"></div>
        <div class="form-group"><label>Tarif PPN (%)</label>
          <input type="number" id="pj-ppn-rate" name="ppnRate" value="${ppnRate}" min="0" max="100" step="0.01"
            oninput="Transaksi.recalcLines('pj')" class="w-full">
        </div>
        <div class="form-group flex items-end">
          <label class="flex items-center gap-2 cursor-pointer pb-2">
            <input type="checkbox" id="pj-harga-inclusive" ${existing?.hargaInclusive ? 'checked' : ''} onchange="Transaksi.recalcLines('pj')">
            <span class="text-sm">Harga termasuk PPN</span>
          </label>
        </div>
        <div class="form-group col-span-full"><label>Keterangan</label><input type="text" name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || '')}"></div>
      </div>
      <div class="mb-2 flex justify-between items-center">
        <h4 class="font-medium text-sm">Detail Barang</h4>
        <button type="button" onclick="Transaksi.addLineItem('pj')" class="text-sm text-primary-600 hover:underline"><i class="fas fa-plus"></i> Tambah Baris</button>
      </div>
      <div class="line-items overflow-x-auto">
        <table id="pj-items">
          <thead><tr><th>Produk</th><th width="80">Kode</th><th width="80">Qty</th><th width="120">Harga</th><th width="120">Total</th><th width="40"></th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <div class="mt-4 flex flex-wrap justify-end gap-6 text-sm">
        <div>Subtotal: <strong id="pj-subtotal">Rp 0</strong></div>
        <div><span id="pj-ppn-label">PPN (${ppnRate}%):</span> <strong id="pj-ppn">Rp 0</strong></div>
        <div>Grand Total: <strong id="pj-grand" class="text-lg text-primary-700">Rp 0</strong></div>
      </div>
    `;
    window._produkOpts = produkOpts;

    App.openModal(isEdit ? `Edit Penjualan ${noTrans}` : 'Transaksi Penjualan Baru', body, () => {
      const form = document.getElementById('modal-body');
      const pelangganId = form.querySelector('[name="pelangganId"]').value;
      if (!pelangganId) { Utils.showToast('Pelanggan wajib dipilih', 'error'); return; }
      const pelanggan = DB.find('pelanggan', pelangganId);
      const proyekId = form.querySelector('[name="proyekId"]').value;
      const proyek = proyekId ? DB.find('proyek', proyekId) : null;

      const lineItems = [];
      form.querySelectorAll('#pj-items tbody tr').forEach(tr => {
        const produkId = tr.querySelector('.item-produk')?.value;
        const qty = Utils.parseNumber(tr.querySelector('.item-qty')?.value);
        const harga = Utils.parseNumber(tr.querySelector('.item-harga')?.value);
        if (produkId && qty > 0) {
          const prod = DB.find('produk', produkId);
          lineItems.push({ produkId, namaBarang: prod?.namaProduk || '', kode: prod?.sku || '', kuantitas: qty, harga, totalHarga: qty * harga });
        }
      });
      if (lineItems.length === 0) { Utils.showToast('Minimal 1 item barang', 'error'); return; }

      const totals = Transaksi.computeTotalsFromForm('pj');
      const rate = totals.rate;
      const totalHarga = totals.base;
      const ppn = totals.ppn;
      const totalHargaPPN = totals.grand;
      if (Transaksi.isHargaInclusive('pj') && totals.lineSum > 0) {
        const factor = totals.base / totals.lineSum;
        lineItems.forEach(it => {
          it.hargaInclusive = it.harga;
          it.harga = Math.round((it.harga * factor) * 100) / 100;
          it.totalHarga = Math.round(it.kuantitas * it.harga);
        });
        const sumItems = lineItems.reduce((s, i) => s + i.totalHarga, 0);
        if (lineItems.length && sumItems !== totalHarga) {
          lineItems[lineItems.length - 1].totalHarga += (totalHarga - sumItems);
        }
      }

      const data = {
        noTransaksi: form.querySelector('[name="noTransaksi"]').value,
        tanggal: form.querySelector('[name="tanggal"]').value,
        pelangganId, namaPelanggan: pelanggan?.namaPelanggan || '',
        proyekId: proyekId || '', namaProyek: proyek?.namaProyek || '',
        noFakturPajak: form.querySelector('[name="noFakturPajak"]').value,
        tglFakturPajak: form.querySelector('[name="tglFakturPajak"]').value,
        keterangan: form.querySelector('[name="keterangan"]').value,
        items: lineItems,
        ppnRate: rate,
        hargaInclusive: Transaksi.isHargaInclusive('pj'),
        totalHarga, ppn, totalHargaPPN,
        soId: form.querySelector('[name="soId"]')?.value || existing?.soId || '',
        noSO: form.querySelector('[name="noSO"]')?.value || existing?.noSO || ''
      };

      const akunPiutang = DB.get('akun').find(a => a.noAkun === '1-1200');
      const akunPendapatan = DB.get('akun').find(a => a.noAkun === '4-1000');
      const akunPPNKeluaran = DB.get('akun').find(a => a.noAkun === '2-1100');
      const entries = [];
      if (akunPiutang && akunPendapatan) {
        entries.push({ akunId: akunPiutang.id, noAkun: akunPiutang.noAkun, namaAkun: akunPiutang.namaAkun, debit: totalHargaPPN, kredit: 0 });
        entries.push({ akunId: akunPendapatan.id, noAkun: akunPendapatan.noAkun, namaAkun: akunPendapatan.namaAkun, debit: 0, kredit: totalHarga });
        if (ppn > 0 && akunPPNKeluaran) entries.push({ akunId: akunPPNKeluaran.id, noAkun: akunPPNKeluaran.noAkun, namaAkun: akunPPNKeluaran.namaAkun, debit: 0, kredit: ppn });
      } else {
        const missing = [];
        if (!akunPiutang) missing.push('1-1200 Piutang');
        if (!akunPendapatan) missing.push('4-1000 Pendapatan');
        Utils.showToast(
          'Tidak bisa buat jurnal: akun ' + missing.join(' & ') + ' tidak ditemukan. Faktur tetap bisa disimpan tanpa jurnal.',
          'error'
        );
      }
      if (ppn > 0 && !akunPPNKeluaran && akunPiutang && akunPendapatan) {
        Utils.showToast('Peringatan: akun 2-1100 PPN Keluaran tidak ada — PPN tidak dijurnal.', 'error');
      }

      (async () => {
        try {
          const result = await Transaksi.saveWithJurnal('penjualan', data, isEdit, editId, entries.length ? {
            tipe: 'Penjualan',
            noTransaksi: data.noTransaksi,
            tanggal: data.tanggal,
            entries,
            keterangan: data.keterangan || `Penjualan ke ${data.namaPelanggan}`
          } : null);
          if (entries.length) {
            if (result.locked) Utils.showToast(isEdit ? 'Penjualan diupdate (jurnal Posted tidak diubah)' : 'Penjualan disimpan');
            else Utils.showToast(isEdit ? 'Penjualan & jurnal draft diupdate' : 'Penjualan berhasil disimpan & jurnal draft dibuat');
          } else {
            Utils.showToast(isEdit ? 'Penjualan berhasil diupdate' : 'Penjualan berhasil disimpan');
          }
          App.closeModal();
          const soId = data.soId || form.querySelector('[name="soId"]')?.value;
          if (soId && typeof Order !== 'undefined' && Order.askUpdateStatus) {
            await Order.askUpdateStatus('suratPesanan', soId, 'Faktur Penjualan');
          }
          App.navigate('penjualan');
        } catch (e) {
          Utils.showToast(e.message || 'Gagal menyimpan penjualan', 'error');
        }
      })();
    });

    setTimeout(() => {
      if (existing && existing.items && existing.items.length) {
        existing.items.forEach(it => Transaksi.addLineItem('pj', it));
      } else {
        Transaksi.addLineItem('pj');
      }
      Transaksi.recalcLines('pj');
    }, 100);
  },


  viewPenjualan(id) {
    const p = DB.find('penjualan', id);
    if (!p) return;
    const itemsHtml = (p.items || []).map(it => `
      <tr><td>${Utils.escapeHtml(it.namaBarang)}</td><td>${Utils.escapeHtml(it.kode)}</td>
      <td class="text-right">${Utils.formatNumber(it.kuantitas)}</td>
      <td class="text-right">${Utils.formatRupiah(it.harga)}</td>
      <td class="text-right">${Utils.formatRupiah(it.totalHarga)}</td></tr>`).join('');
    App.openModal('Detail Penjualan', `
      <div class="text-sm space-y-2 mb-4 grid grid-cols-2 gap-2">
        <div><span class="text-gray-500">No. Transaksi:</span> <strong>${Utils.escapeHtml(p.noTransaksi)}</strong></div>
        <div><span class="text-gray-500">Tanggal:</span> ${Utils.formatDate(p.tanggal)}</div>
        <div><span class="text-gray-500">Pelanggan:</span> ${Utils.escapeHtml(p.namaPelanggan)}</div>
        <div><span class="text-gray-500">Proyek:</span> ${Utils.escapeHtml(p.namaProyek || '-')}</div>
      </div>
      <table class="data-table"><thead><tr><th>Barang</th><th>Kode</th><th class="text-right">Qty</th><th class="text-right">Harga</th><th class="text-right">Total</th></tr></thead>
      <tbody>${itemsHtml}</tbody></table>
      <div class="mt-3 text-right text-sm space-y-1">
        <div>Subtotal: ${Utils.formatRupiah(p.totalHarga)}</div>
        <div>PPN: ${Utils.formatRupiah(p.ppn)}</div>
        <div class="font-bold">Total: ${Utils.formatRupiah(p.totalHargaPPN)}</div>
      </div>
    `, null);
    document.getElementById('modal-save').classList.add('hidden');
  },

  // ========== PENERIMAAN BARANG ==========
  async renderPenerimaan(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    const pageData = await this._loadPage('penerimaan', 'penerimaan');
    const all = pageData.items;
    const __total = pageData.total;
    const pemasokOpts = [...new Set(all.map(p => p.namaPemasok).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const filters = [{ key: 'namaPemasok', label: 'Pemasok', options: pemasokOpts }];
    const items = TableUI.process('penerimaan', all, ['noTransaksi', 'namaPemasok', 'namaProyek', 'noPO', 'noSuratJalan', 'keterangan'], filters);

    const rows = items.map(p => `<tr>
      <td>${Utils.escapeHtml(p.noTransaksi)}</td>
      <td>${Utils.formatDate(p.tanggal)}</td>
      <td class="text-xs text-gray-600">${Utils.escapeHtml(this.formatBranch(p))}</td>
      <td>${Utils.escapeHtml(p.namaPemasok || '-')}</td>
      <td>${Utils.escapeHtml(p.namaProyek || '-')}</td>
      <td>${Utils.escapeHtml(p.noPO || '-')}</td>
      <td>${Utils.escapeHtml(p.noSuratJalan || '-')}</td>
      <td>${(p.items || []).length} item</td>
      <td class="actions">
        <button onclick="Transaksi.viewPenerimaan('${p.id}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
        <button onclick="Transaksi.editPenerimaan('${p.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>
        <button onclick="Transaksi.removeTransaksi('penerimaan','${p.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-8">Tidak ada data</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex items-center justify-between">
          <h3 class="font-semibold">Penerimaan Barang <span class="text-gray-400 font-normal">(${(__total != null ? __total : all.length).toLocaleString('id-ID')})</span></h3>
          <button onclick="Transaksi.addPenerimaan()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
            <i class="fas fa-plus"></i> Penerimaan Baru
          </button>
        </div>
        ${TableUI.toolbar('penerimaan', { searchPlaceholder: 'Cari no. transaksi, pemasok, PO...', filters, total: __total, shown: items.length })}
        ${this.dateFilterBar('penerimaan', this.getDateRange('penerimaan'))}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('penerimaan','noTransaksi','No. Transaksi')}
              ${TableUI.th('penerimaan','tanggal','Tanggal')}
              ${TableUI.th('penerimaan','branchKode','Cabang')}
              ${TableUI.th('penerimaan','namaPemasok','Pemasok')}
              ${TableUI.th('penerimaan','namaProyek','Proyek')}
              ${TableUI.th('penerimaan','noPO','No. PO')}
              ${TableUI.th('penerimaan','noSuratJalan','No. Surat Jalan')}
              <th>Items</th><th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${TableUI.pager('penerimaan', pageData.page, pageData.totalPages, __total)}
      </div>
    `;
  },


  async addPenerimaan() {
    await this.openPenerimaanForm(null);
  },

  async openPenerimaanForm(editId) {
    if (typeof CabangModule !== 'undefined' && CabangModule.load) await CabangModule.load();
    if (typeof Order !== 'undefined' && Order.ensureOpenPOs) {
      await Order.ensureOpenPOs();
    }
    const existing = editId ? DB.find('penerimaan', editId) : null;
    const isEdit = !!existing;
    const pemasokOpts = DB.get('pemasok').map(p =>
      `<option value="${p.id}" ${existing && String(p.id) === String(existing.pemasokId) ? 'selected' : ''}>${Utils.escapeHtml(p.namaPemasok)}</option>`
    ).join('');
    const proyekOpts = DB.get('proyek').map(p =>
      `<option value="${p.id}" ${existing && String(p.id) === String(existing.proyekId) ? 'selected' : ''}>${Utils.escapeHtml(p.noProyek)} - ${Utils.escapeHtml(p.namaProyek)}</option>`
    ).join('');
    const produkOpts = DB.get('produk').map(p =>
      `<option value="${p.id}" data-sku="${Utils.escapeHtml(p.sku || '')}">${Utils.escapeHtml(p.namaProduk)}</option>`
    ).join('');
    let noTrans = existing ? existing.noTransaksi : '';
    if (!existing) {
      try { noTrans = await DB.fetchNextDocNo('penerimaan', Utils.today()); }
      catch (e) { noTrans = Utils.generateNo('RCV', (DB.load().counters || {}).penerimaan || 1); }
    }
    window._produkOpts = produkOpts;
    const branches = (typeof CabangModule !== 'undefined' && CabangModule.branches) ? CabangModule.branches : [];
    const user = DB.currentUser || {};
    const defaultBranch = existing?.branch_id || user.branch_id || '';
    const branchOpts = branches.map(b =>
      `<option value="${Utils.escapeHtml(b.id)}" ${String(defaultBranch) === String(b.id) ? 'selected' : ''}>${Utils.escapeHtml(b.kode || '')} — ${Utils.escapeHtml(b.nama)}</option>`
    ).join('');
    const branchLocked = user.branch_id && !user.isHq && user.role !== 'admin';

    App.openModal(isEdit ? `Edit Penerimaan ${noTrans}` : 'Penerimaan Barang Baru', `
      <div class="form-grid mb-4">
        <div class="form-group col-span-full">
          <label>Ambil dari Order Pembelian</label>
          <select name="_loadPO" onchange="if(this.value) Order.loadPOToPenerimaan(this.value)">
            <option value="">-- Pilih PO (opsional) --</option>
            ${Order.openPOOptions(existing?.poId || '')}
          </select>
        </div>
        <div class="form-group"><label>No. Transaksi</label><input name="noTransaksi" value="${Utils.escapeHtml(noTrans)}" readonly class="bg-gray-50"></div>
        <div class="form-group"><label>Tanggal *</label><input type="date" name="tanggal" value="${existing ? (existing.tanggal || '') : Utils.today()}" required></div>
        <div class="form-group">
          <label>Cabang penerima *</label>
          <select name="branch_id" required ${branchLocked ? 'disabled' : ''}>
            <option value="">-- Pilih cabang --</option>
            ${branchOpts}
          </select>
          ${branchLocked ? `<input type="hidden" name="branch_id" value="${Utils.escapeHtml(defaultBranch)}">` : ''}
        </div>
        <div class="form-group"><label>Pemasok *</label><select name="pemasokId" required><option value="">-- Pilih --</option>${pemasokOpts}</select></div>
        <div class="form-group"><label>Proyek <span class="text-amber-600 text-xs">(untuk Laporan Proyek)</span></label><select name="proyekId"><option value="">-- Pilih --</option>${proyekOpts}</select></div>
        <div class="form-group"><label>No. PO</label><input name="noPO" value="${Utils.escapeHtml(existing?.noPO || '')}"></div>
        <div class="form-group"><label>No. Surat Jalan</label><input name="noSuratJalan" value="${Utils.escapeHtml(existing?.noSuratJalan || '')}"></div>
        <div class="form-group col-span-full"><label>Keterangan</label><input name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || '')}"></div>
      </div>
      <div class="mb-2 flex justify-between"><h4 class="font-medium text-sm">Detail Barang</h4>
        <button type="button" onclick="Transaksi.addLineItemSimple('rcv')" class="text-sm text-primary-600"><i class="fas fa-plus"></i> Tambah</button></div>
      <div class="line-items"><table id="rcv-items"><thead><tr><th>Produk</th><th width="80">Kode</th><th width="100">Qty</th><th width="120">Harga/Unit (HPP)</th><th width="40"></th></tr></thead><tbody></tbody></table></div>
      <p class="text-xs text-gray-400 mt-1">Harga/Unit dipakai untuk perhitungan stok perpetual (rata-rata bergerak). Kosongkan = ambil harga beli terakhir.</p>
    `, () => {
      const form = document.getElementById('modal-body');
      const pemasokId = form.querySelector('[name="pemasokId"]').value;
      if (!pemasokId) { Utils.showToast('Pemasok wajib', 'error'); return; }
      const branchId = form.querySelector('input[type="hidden"][name="branch_id"]')?.value
        || form.querySelector('select[name="branch_id"]')?.value
        || (DB.currentUser && DB.currentUser.branch_id)
        || '';
      if (!branchId) { Utils.showToast('Cabang penerima wajib', 'error'); return; }
      const branch = ((typeof CabangModule !== 'undefined' && CabangModule.branches) || []).find(b => String(b.id) === String(branchId));
      const pemasok = DB.find('pemasok', pemasokId);
      const lineItems = [];
      form.querySelectorAll('#rcv-items tbody tr').forEach(tr => {
        const produkId = tr.querySelector('.item-produk')?.value;
        const qty = Utils.parseNumber(tr.querySelector('.item-qty')?.value);
        let unitCost = Utils.parseNumber(tr.querySelector('.item-cost')?.value);
        if (produkId && qty > 0) {
          const prod = DB.find('produk', produkId);
          if (!unitCost) unitCost = Utils.getLastPurchasePrice(produkId);
          lineItems.push({
            produkId,
            namaBarang: prod?.namaProduk || '',
            kode: prod?.sku || '',
            kuantitas: qty,
            unitCost,
            harga: unitCost
          });
        }
      });
      if (!lineItems.length) { Utils.showToast('Minimal 1 item', 'error'); return; }
      const proyekId = form.querySelector('[name="proyekId"]').value;
      const proyek = proyekId ? DB.find('proyek', proyekId) : null;
      const data = {
        noTransaksi: form.querySelector('[name="noTransaksi"]').value,
        tanggal: form.querySelector('[name="tanggal"]').value,
        branch_id: branchId,
        branchNama: branch ? branch.nama : '',
        branchKode: branch ? (branch.kode || '') : '',
        pemasokId, namaPemasok: pemasok?.namaPemasok || '',
        proyekId: proyekId || '', namaProyek: proyek?.namaProyek || '',
        noPO: form.querySelector('[name="noPO"]').value,
        poId: form.querySelector('[name="poId"]')?.value || existing?.poId || '',
        noSuratJalan: form.querySelector('[name="noSuratJalan"]').value,
        keterangan: form.querySelector('[name="keterangan"]').value,
        items: lineItems
      };
      (async () => {
        try {
          await Transaksi.saveWithJurnal('penerimaan', data, isEdit, editId, null);
          Utils.showToast(isEdit ? 'Penerimaan barang berhasil diupdate' : 'Penerimaan barang berhasil disimpan');
          App.closeModal();
          const poIdR = data.poId || form.querySelector('[name="poId"]')?.value;
          if (poIdR && typeof Order !== 'undefined' && Order.refreshPOStatus) {
            await Order.refreshPOStatus(poIdR);
          }
          if (poIdR && typeof Order !== 'undefined' && Order.askUpdateStatus) {
            await Order.askUpdateStatus('orderPembelian', poIdR, 'Penerimaan Barang');
          }
          App.navigate('penerimaan');
        } catch (e) {
          Utils.showToast(e.message || 'Gagal menyimpan penerimaan', 'error');
        }
      })();
    });
    setTimeout(() => {
      if (existing && existing.items && existing.items.length) {
        existing.items.forEach(it => Transaksi.addLineItemSimple('rcv', it));
      } else {
        Transaksi.addLineItemSimple('rcv');
      }
    }, 100);
  },


  viewPenerimaan(id) {

    const p = DB.find('penerimaan', id);
    if (!p) return;
    const itemsHtml = (p.items || []).map(it => `<tr><td>${Utils.escapeHtml(it.namaBarang)}</td><td>${Utils.escapeHtml(it.kode)}</td><td class="text-right">${Utils.formatNumber(it.kuantitas)}</td></tr>`).join('');
    App.openModal('Detail Penerimaan', `
      <div class="text-sm grid grid-cols-2 gap-2 mb-4">
        <div>No: <strong>${Utils.escapeHtml(p.noTransaksi)}</strong></div>
        <div>Tanggal: ${Utils.formatDate(p.tanggal)}</div>
        <div>Pemasok: ${Utils.escapeHtml(p.namaPemasok)}</div>
        <div>No.PO: ${Utils.escapeHtml(p.noPO || '-')}</div>
      </div>
      <table class="data-table"><thead><tr><th>Barang</th><th>Kode</th><th class="text-right">Qty</th></tr></thead><tbody>${itemsHtml}</tbody></table>
    `, null);
    document.getElementById('modal-save').classList.add('hidden');
  },

  // ========== PENGIRIMAN BARANG ==========
  async renderPengiriman(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    const pageData = await this._loadPage('pengiriman', 'pengiriman');
    const all = pageData.items;
    const __total = pageData.total;
    const pelangganOpts = [...new Set(all.map(p => p.namaPelanggan).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const filters = [{ key: 'namaPelanggan', label: 'Pelanggan', options: pelangganOpts }];
    const items = TableUI.process('pengiriman', all, ['noTransaksi', 'namaPelanggan', 'namaProyek', 'noSO', 'noSuratJalan', 'keterangan'], filters);

    const rows = items.map(p => `<tr>
      <td>${Utils.escapeHtml(p.noTransaksi)}</td>
      <td>${Utils.formatDate(p.tanggal)}</td>
      <td class="text-xs text-gray-600">${Utils.escapeHtml(this.formatBranch(p))}</td>
      <td>${Utils.escapeHtml(p.namaPelanggan || '-')}</td>
      <td>${Utils.escapeHtml(p.namaProyek || '-')}</td>
      <td>${Utils.escapeHtml(p.noSO || '-')}</td>
      <td>${Utils.escapeHtml(p.noSuratJalan || '-')}</td>
      <td>${(p.items || []).length} item</td>
      <td class="actions">
        <button onclick="Transaksi.viewPengiriman('${p.id}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
        <button onclick="Print.printSuratJalan('${p.id}')" class="text-primary-600 px-1" title="Cetak Surat Jalan"><i class="fas fa-print"></i></button>
        <button onclick="Transaksi.editPengiriman('${p.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>
        <button onclick="Transaksi.removeTransaksi('pengiriman','${p.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-8">Tidak ada data</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex items-center justify-between">
          <h3 class="font-semibold">Pengiriman Barang <span class="text-gray-400 font-normal">(${(__total != null ? __total : all.length).toLocaleString('id-ID')})</span></h3>
          <div class="flex gap-2">
            <button onclick="Print.openDesignEditor()" class="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm flex items-center gap-2" title="Edit Desain Cetakan">
              <i class="fas fa-paint-brush"></i> <span class="hidden sm:inline">Desain</span>
            </button>
            <button onclick="Transaksi.addPengiriman()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-plus"></i> Pengiriman Baru
            </button>
          </div>
        </div>
        ${TableUI.toolbar('pengiriman', { searchPlaceholder: 'Cari no. transaksi, pelanggan, SO...', filters, total: __total, shown: items.length })}
        ${this.dateFilterBar('pengiriman', this.getDateRange('pengiriman'))}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('pengiriman','noTransaksi','No. Transaksi')}
              ${TableUI.th('pengiriman','tanggal','Tanggal')}
              ${TableUI.th('pengiriman','branchKode','Cabang')}
              ${TableUI.th('pengiriman','namaPelanggan','Pelanggan')}
              ${TableUI.th('pengiriman','namaProyek','Proyek')}
              ${TableUI.th('pengiriman','noSO','No. SO')}
              ${TableUI.th('pengiriman','noSuratJalan','No. Surat Jalan')}
              <th>Items</th><th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${TableUI.pager('pengiriman', pageData.page, pageData.totalPages, __total)}
      </div>
    `;
  },


  async addPengiriman() {
    await this.openPengirimanForm(null);
  },

  async openPengirimanForm(editId) {
    if (typeof Order !== 'undefined' && Order.ensureOpenSOs) {
      await Order.ensureOpenSOs();
    }
    const existing = editId ? DB.find('pengiriman', editId) : null;
    const isEdit = !!existing;
    const pelangganOpts = DB.get('pelanggan').map(p =>
      `<option value="${p.id}" ${existing && String(p.id) === String(existing.pelangganId) ? 'selected' : ''}>${Utils.escapeHtml(p.namaPelanggan)}</option>`
    ).join('');
    const proyekOpts = DB.get('proyek').map(p =>
      `<option value="${p.id}" ${existing && String(p.id) === String(existing.proyekId) ? 'selected' : ''}>${Utils.escapeHtml(p.noProyek)} - ${Utils.escapeHtml(p.namaProyek)}</option>`
    ).join('');
    const produkOpts = DB.get('produk').map(p =>
      `<option value="${p.id}" data-sku="${Utils.escapeHtml(p.sku || '')}">${Utils.escapeHtml(p.namaProduk)}</option>`
    ).join('');
    let noTrans = existing ? existing.noTransaksi : '';
    if (!existing) {
      try { noTrans = await DB.fetchNextDocNo('pengiriman', Utils.today()); }
      catch (e) { noTrans = Utils.generateNo('DLV', (DB.load().counters || {}).pengiriman || 1); }
    }
    window._produkOpts = produkOpts;

    App.openModal(isEdit ? `Edit Pengiriman ${noTrans}` : 'Pengiriman Barang Baru', `
      <div class="form-grid mb-4">
        <div class="form-group col-span-full">
          <label>Ambil dari Surat Pesanan</label>
          <select name="_loadSO" onchange="if(this.value) Order.loadSOToPengiriman(this.value)">
            <option value="">-- Pilih SO (opsional) --</option>
            ${Order.openSOOptions(existing?.soId || '')}
          </select>
        </div>
        <div class="form-group"><label>No. Transaksi</label><input name="noTransaksi" value="${Utils.escapeHtml(noTrans)}" readonly class="bg-gray-50"></div>
        <div class="form-group"><label>Tanggal *</label><input type="date" name="tanggal" value="${existing ? (existing.tanggal || '') : Utils.today()}" required></div>
        <div class="form-group"><label>Pelanggan *</label><select name="pelangganId" required><option value="">-- Pilih --</option>${pelangganOpts}</select></div>
        <div class="form-group"><label>Proyek</label><select name="proyekId"><option value="">-- Pilih --</option>${proyekOpts}</select></div>
        <div class="form-group"><label>No. SO</label><input name="noSO" value="${Utils.escapeHtml(existing?.noSO || '')}"></div>
        <div class="form-group"><label>No. Surat Jalan</label><input name="noSuratJalan" value="${Utils.escapeHtml(existing?.noSuratJalan || '')}"></div>
        <div class="form-group col-span-full"><label>Keterangan</label><input name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || '')}"></div>
      </div>
      <div class="mb-2 flex justify-between"><h4 class="font-medium text-sm">Detail Barang</h4>
        <button type="button" onclick="Transaksi.addLineItemSimple('dlv')" class="text-sm text-primary-600"><i class="fas fa-plus"></i> Tambah</button></div>
      <div class="line-items"><table id="dlv-items"><thead><tr><th>Produk</th><th width="80">Kode</th><th width="100">Qty</th><th width="40"></th></tr></thead><tbody></tbody></table></div>
    `, async () => {
      const form = document.getElementById('modal-body');
      const pelangganId = form.querySelector('[name="pelangganId"]').value;
      if (!pelangganId) { Utils.showToast('Pelanggan wajib', 'error'); return; }
      const pelanggan = DB.find('pelanggan', pelangganId);

      // Kumpulkan item dulu
      const rawLines = [];
      form.querySelectorAll('#dlv-items tbody tr').forEach(tr => {
        const produkId = tr.querySelector('.item-produk')?.value;
        const qty = Utils.parseNumber(tr.querySelector('.item-qty')?.value);
        if (produkId && qty > 0) {
          const prod = DB.find('produk', produkId);
          rawLines.push({
            produkId,
            namaBarang: prod?.namaProduk || '',
            kode: prod?.sku || '',
            kuantitas: qty
          });
        }
      });
      if (!rawLines.length) { Utils.showToast('Minimal 1 item', 'error'); return; }

      // Muat stok & HPP dari server (cache lokal sering kosong → HPP=0 / stok=0 → simpan gagal)
      const pids = [...new Set(rawLines.map(it => it.produkId))];
      if (typeof Utils.fetchStocksFromServer === 'function') {
        try { await Utils.fetchStocksFromServer(pids); } catch (e) { console.warn('stock fetch', e); }
      }

      const lineItems = rawLines.map(it => {
        const stock = Utils.getStock(it.produkId);
        let avg = Number(stock.avgCost) || 0;
        if (!avg && typeof Utils.getLastPurchasePrice === 'function') {
          avg = Number(Utils.getLastPurchasePrice(it.produkId)) || 0;
        }
        if (isEdit && existing && !avg) {
          avg = Number(existing.items?.find(x => String(x.produkId) === String(it.produkId))?.hpp) || 0;
        }
        return {
          ...it,
          hpp: avg,
          totalHpp: Math.round((Number(it.kuantitas) || 0) * avg)
        };
      });

      const stockErr = Utils.validateStockOut(lineItems, isEdit ? editId : null);
      if (stockErr.length) {
        Utils.showToast('Stok tidak cukup:\n' + stockErr.join('\n'), 'error');
        return;
      }

      const proyekId = form.querySelector('[name="proyekId"]').value;
      const proyek = proyekId ? DB.find('proyek', proyekId) : null;
      let totalHpp = lineItems.reduce((s, it) => s + (Number(it.totalHpp) || 0), 0);
      const data = {
        noTransaksi: form.querySelector('[name="noTransaksi"]').value,
        tanggal: form.querySelector('[name="tanggal"]').value,
        pelangganId, namaPelanggan: pelanggan?.namaPelanggan || '',
        proyekId: proyekId || '', namaProyek: proyek?.namaProyek || '',
        noSO: form.querySelector('[name="noSO"]').value,
        soId: form.querySelector('[name="soId"]')?.value || existing?.soId || '',
        noSuratJalan: form.querySelector('[name="noSuratJalan"]').value,
        keterangan: form.querySelector('[name="keterangan"]').value,
        items: lineItems,
        totalHpp
      };

      // Jurnal perpetual: Dr HPP / Cr Persediaan — jasa tidak tracking stok
      const barangItems = (lineItems || []).filter(it =>
        !(typeof Utils.isServiceProduct === 'function' && Utils.isServiceProduct(it.produkId))
      );
      if (!barangItems.length) {
        Utils.showToast(
          'Pengiriman hanya untuk barang. Item jasa tidak perlu pengiriman (cukup lewat faktur penjualan).',
          'error'
        );
        return;
      }
      data.items = barangItems;
      totalHpp = barangItems.reduce((s, it) => s + (Number(it.totalHpp) || (Number(it.hpp) || 0) * (Number(it.kuantitas) || 0)), 0);
      data.totalHpp = totalHpp;
      if (!(totalHpp > 0)) {
        Utils.showToast(
          'Tidak bisa simpan pengiriman: HPP barang = 0. Pastikan sudah ada Penerimaan Barang dengan harga unit untuk produk ini.',
          'error'
        );
        return;
      }
      const akunHPP = DB.get('akun').find(a => a.noAkun === '5-1000');
      const akunPersediaan = DB.get('akun').find(a => a.noAkun === '1-1300');
      if (!akunHPP || !akunPersediaan) {
        Utils.showToast('Akun HPP (5-1000) atau Persediaan (1-1300) tidak ditemukan.', 'error');
        return;
      }
      const jurnalEntries = [];
      jurnalEntries.push({ akunId: akunHPP.id, noAkun: akunHPP.noAkun, namaAkun: akunHPP.namaAkun, debit: totalHpp, kredit: 0 });
      jurnalEntries.push({ akunId: akunPersediaan.id, noAkun: akunPersediaan.noAkun, namaAkun: akunPersediaan.namaAkun, debit: 0, kredit: totalHpp });
      const ketJurnal = data.keterangan || `Pengiriman ke ${data.namaPelanggan}` + (data.noSuratJalan ? ` (SJ ${data.noSuratJalan})` : '');

      (async () => {
        try {
          const result = await Transaksi.saveWithJurnal('pengiriman', data, isEdit, editId, {
            tipe: 'Pengiriman',
            noTransaksi: data.noTransaksi,
            tanggal: data.tanggal,
            entries: jurnalEntries,
            keterangan: ketJurnal
          });
          if (result.locked) Utils.showToast(isEdit ? 'Pengiriman diupdate (jurnal Posted tidak diubah)' : 'Pengiriman disimpan');
          else Utils.showToast(isEdit ? 'Pengiriman & jurnal HPP diupdate' : 'Pengiriman disimpan, stok berkurang & jurnal HPP dibuat');
          App.closeModal();
          const soIdD = data.soId || form.querySelector('[name="soId"]')?.value;
          if (soIdD && typeof Order !== 'undefined' && Order.askUpdateStatus) {
            await Order.askUpdateStatus('suratPesanan', soIdD, 'Pengiriman Barang');
          }
          App.navigate('pengiriman');
        } catch (e) {
          Utils.showToast(e.message || 'Gagal menyimpan pengiriman', 'error');
        }
      })();
    });
    setTimeout(() => {
      if (existing && existing.items && existing.items.length) {
        existing.items.forEach(it => Transaksi.addLineItemSimple('dlv', it));
      } else {
        Transaksi.addLineItemSimple('dlv');
      }
    }, 100);
  },


  viewPengiriman(id) {
    const p = DB.find('pengiriman', id);
    if (!p) return;
    const itemsHtml = (p.items || []).map(it => `<tr><td>${Utils.escapeHtml(it.namaBarang)}</td><td>${Utils.escapeHtml(it.kode)}</td><td class="text-right">${Utils.formatNumber(it.kuantitas)}</td></tr>`).join('');
    App.openModal('Detail Pengiriman', `
      <div class="text-sm grid grid-cols-2 gap-2 mb-4">
        <div>No: <strong>${Utils.escapeHtml(p.noTransaksi)}</strong></div>
        <div>Tanggal: ${Utils.formatDate(p.tanggal)}</div>
        <div>Pelanggan: ${Utils.escapeHtml(p.namaPelanggan)}</div>
        <div>No.SO: ${Utils.escapeHtml(p.noSO || '-')}</div>
      </div>
      <table class="data-table"><thead><tr><th>Barang</th><th>Kode</th><th class="text-right">Qty</th></tr></thead><tbody>${itemsHtml}</tbody></table>
    `, null);
    document.getElementById('modal-save').classList.add('hidden');
  },

  // ========== KAS & BANK ==========
  getKasBankDateFilter() {
    return {
      from: sessionStorage.getItem('kb_date_from') || '',
      to: sessionStorage.getItem('kb_date_to') || ''
    };
  },

  applyKasBankDateFilter() {
    const from = document.getElementById('kb-date-from')?.value || '';
    const to = document.getElementById('kb-date-to')?.value || '';
    sessionStorage.setItem('kb_date_from', from);
    sessionStorage.setItem('kb_date_to', to);
    App.navigate('kasbank');
  },

  clearKasBankDateFilter() {
    sessionStorage.removeItem('kb_date_from');
    sessionStorage.removeItem('kb_date_to');
    App.navigate('kasbank');
  },

  async renderKasBank(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    const dateF = this.getKasBankDateFilter();
    const pageData = await this._loadPage('kasbank', 'kasbank');
    let all = pageData.items || [];
    // Filter dari tanggal — sampai tanggal (pada halaman saat ini)
    if (dateF.from) {
      all = all.filter(k => String(k.tanggal || '') >= dateF.from);
    }
    if (dateF.to) {
      all = all.filter(k => String(k.tanggal || '') <= dateF.to);
    }
    const totalAll = pageData.total || all.length;
    const tipeOpts = [...new Set(all.map(k => k.tipe).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const filters = [{ key: 'tipe', label: 'Tipe', options: tipeOpts }];
    const items = TableUI.process('kasbank', all, ['noBukti', 'noTransaksi', 'pemohon', 'namaAkunKas', 'keterangan', 'tipe'], filters);

    const rows = items.map(k => `<tr>
      <td>${Utils.escapeHtml(k.noBukti || k.noTransaksi)}</td>
      <td>${Utils.formatDate(k.tanggal)}</td>
      <td class="text-xs text-gray-600">${Utils.escapeHtml(this.formatBranch(k))}</td>
      <td><span class="badge badge-info">${Utils.escapeHtml(k.tipe)}</span></td>
      <td>${Utils.escapeHtml(k.pemohon || '-')}</td>
      <td>${Utils.escapeHtml(k.namaAkunKas || '-')}</td>
      <td class="text-right font-semibold">${Utils.formatRupiah(k.nilai)}</td>
      <td class="actions">
        <button onclick="Transaksi.viewKasBank('${k.id}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
        <button onclick="Transaksi.editKasBank('${k.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>
        <button onclick="Transaksi.removeTransaksi('kasbank','${k.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-8">Tidak ada data${dateF.from || dateF.to ? ' pada rentang tanggal ini' : ''}</td></tr>`;

    const dateActive = dateF.from || dateF.to;
    const rangeLabel = dateActive
      ? `${dateF.from ? Utils.formatDate(dateF.from) : '…'} s/d ${dateF.to ? Utils.formatDate(dateF.to) : '…'}`
      : '';

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-semibold">Kas & Bank <span class="text-gray-400 font-normal">(${items.length}${dateActive || items.length !== totalAll ? ` / ${totalAll}` : ''})</span></h3>
            ${dateActive ? `<p class="text-xs text-primary-600 mt-0.5"><i class="fas fa-calendar-alt"></i> Periode: ${rangeLabel}</p>` : ''}
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="App.navigate('histori-kas')" class="px-4 py-2 border border-primary-600 text-primary-700 hover:bg-primary-50 rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-history"></i> Histori Kas & Bank
            </button>
            <button type="button" onclick="Transaksi.addKasBank()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-plus"></i> Transaksi Baru
            </button>
          </div>
        </div>
        <div class="px-5 py-3 border-b bg-white flex flex-wrap items-end gap-3">
          <div>
            <label class="text-xs text-gray-500 block mb-1">Dari tanggal</label>
            <input type="date" id="kb-date-from" value="${dateF.from}" class="border rounded-lg px-2 py-1.5 text-sm">
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Sampai tanggal</label>
            <input type="date" id="kb-date-to" value="${dateF.to}" class="border rounded-lg px-2 py-1.5 text-sm">
          </div>
          <button type="button" onclick="Transaksi.applyKasBankDateFilter()" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm">
            <i class="fas fa-filter"></i> Terapkan
          </button>
          ${dateActive ? `<button type="button" onclick="Transaksi.clearKasBankDateFilter()" class="px-3 py-1.5 border border-gray-300 hover:bg-gray-50 rounded-lg text-sm text-gray-600">
            <i class="fas fa-times"></i> Reset tanggal
          </button>` : ''}
        </div>
        ${TableUI.toolbar('kasbank', { searchPlaceholder: 'Cari no. bukti, pemohon, akun...', filters, total: all.length, shown: items.length })}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('kasbank','noBukti','No. Bukti')}
              ${TableUI.th('kasbank','tanggal','Tanggal')}
              ${TableUI.th('kasbank','branchKode','Cabang')}
              ${TableUI.th('kasbank','tipe','Tipe')}
              ${TableUI.th('kasbank','pemohon','Pemohon/Penerima')}
              ${TableUI.th('kasbank','namaAkunKas','Akun Kas/Bank')}
              ${TableUI.th('kasbank','nilai','Nilai','text-right')}
              <th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  },


  /** Akun lawan default: Piutang 1-1200 / Hutang 2-1000 */
  getDefaultLawanAkun(tipe) {
    const akun = DB.get('akun') || [];
    if (tipe === 'Penerimaan Piutang') {
      return akun.find(a => a.noAkun === '1-1200')
        || akun.find(a => (a.namaAkun || '').toLowerCase().includes('piutang usaha'))
        || akun.find(a => (a.namaAkun || '').toLowerCase().includes('piutang'));
    }
    if (tipe === 'Pembayaran Hutang') {
      return akun.find(a => a.noAkun === '2-1000')
        || akun.find(a => (a.namaAkun || '').toLowerCase().includes('hutang usaha'))
        || akun.find(a => (a.namaAkun || '').toLowerCase().includes('hutang'));
    }
    return null;
  },

  /** Isi otomatis baris akun lawan di form Kas & Bank */
  applyDefaultLawanAkun(tipe) {
    const akun = this.getDefaultLawanAkun(tipe);
    if (!akun) return false;
    const form = document.getElementById('modal-body');
    if (!form) return false;
    const rows = form.querySelectorAll('#kas-items tbody tr');
    if (!rows.length) {
      this.addKasLine({ akunId: akun.id, nilai: 0 });
      return true;
    }
    // Isi baris pertama jika kosong, atau paksa untuk tipe Piutang/Hutang
    const sel = rows[0].querySelector('.kas-akun');
    if (sel && (!sel.value || tipe === 'Penerimaan Piutang' || tipe === 'Pembayaran Hutang')) {
      sel.value = String(akun.id);
      if (sel.value !== String(akun.id)) {
        // option mungkin belum ada — set lewat option
        const opt = Array.from(sel.options).find(o => String(o.value) === String(akun.id));
        if (opt) sel.value = opt.value;
      }
    }
    this.recalcKasLines();
    return true;
  },

  addKasBank(prefill = {}) {
    this.openKasBankForm(null, prefill);
  },

  async openKasBankForm(editId, prefill = {}) {
    const existing = editId ? DB.find('kasbank', editId) : null;
    const isEdit = !!existing;
    const akunKas = DB.get('akun').filter(a => a.tingkat == 4 && (String(a.noAkun).startsWith('1-1') || (a.namaAkun || '').toLowerCase().includes('kas') || (a.namaAkun || '').toLowerCase().includes('bank')));
    const akunAll = DB.get('akun').filter(a => a.tingkat == 4);
    const proyekOpts = DB.get('proyek').map(pr =>
      `<option value="${pr.id}" ${((existing && String(existing.proyekId) === String(pr.id)) || (!existing && String(prefill.proyekId) === String(pr.id))) ? 'selected' : ''}>${Utils.escapeHtml(pr.noProyek)} - ${Utils.escapeHtml(pr.namaProyek)}</option>`
    ).join('');
    let noTrans = existing ? (existing.noBukti || existing.noTransaksi) : (prefill.noBukti || '');
    if (!existing && !prefill.noBukti) {
      try { noTrans = await DB.fetchNextDocNo('kasbank', Utils.today()); }
      catch (e) { noTrans = Utils.generateNo('KB', (DB.load().counters || {}).kasbank || 1); }
    }
    const tipeVal = existing?.tipe || prefill.tipe || 'Pengeluaran Kas';

    window._akunTransOpts = akunAll.map(a =>
      `<option value="${a.id}" data-no="${Utils.escapeHtml(a.noAkun)}" data-nama="${Utils.escapeHtml(a.namaAkun)}">${a.noAkun} - ${Utils.escapeHtml(a.namaAkun)}</option>`
    ).join('');

    // Prefill items: from existing.items, or single akun from old format / prefill
    let initItems = [];
    if (existing) {
      if (existing.items && existing.items.length) {
        initItems = existing.items;
      } else if (existing.akunTransaksiId) {
        initItems = [{
          akunId: existing.akunTransaksiId,
          noAkun: existing.noAkunTransaksi || '',
          namaAkun: existing.namaAkunTransaksi || '',
          nilai: existing.nilai || 0
        }];
      }
    } else if (prefill.akunTransaksiId || prefill.nilai) {
      let akunId = prefill.akunTransaksiId || '';
      let namaAkun = prefill.namaAkunTransaksi || '';
      let noAkun = '';
      // Auto-isi akun lawan untuk tipe Piutang / Hutang jika belum diisi
      if (!akunId) {
        if (prefill.tipe === 'Penerimaan Piutang') {
          const a = DB.get('akun').find(x => x.noAkun === '1-1200' || (x.namaAkun || '').toLowerCase().includes('piutang'));
          if (a) { akunId = a.id; namaAkun = a.namaAkun; noAkun = a.noAkun; }
        } else if (prefill.tipe === 'Pembayaran Hutang') {
          const a = DB.get('akun').find(x => x.noAkun === '2-1000' || (x.namaAkun || '').toLowerCase().includes('hutang usaha'));
          if (a) { akunId = a.id; namaAkun = a.namaAkun; noAkun = a.noAkun; }
        }
      } else {
        const a = DB.find('akun', akunId);
        if (a) { noAkun = a.noAkun || ''; namaAkun = namaAkun || a.namaAkun; }
      }
      initItems = [{
        akunId,
        noAkun,
        namaAkun,
        nilai: prefill.nilai || 0
      }];
    }

    App.openModal(isEdit ? `Edit Kas & Bank ${Utils.escapeHtml(noTrans)}` : (prefill.tipe ? 'Pembayaran / Penerimaan' : 'Transaksi Kas & Bank'), `
      <div class="form-grid mb-4">
        <div class="form-group"><label>Tipe Transaksi *</label>
          <select name="tipe" required onchange="Transaksi.applyDefaultLawanAkun(this.value)">
            <option value="Penerimaan Kas" ${tipeVal === 'Penerimaan Kas' ? 'selected' : ''}>Penerimaan Kas</option>
            <option value="Pengeluaran Kas" ${tipeVal === 'Pengeluaran Kas' ? 'selected' : ''}>Pengeluaran Kas</option>
            <option value="Pembayaran Hutang" ${tipeVal === 'Pembayaran Hutang' ? 'selected' : ''}>Pembayaran Hutang</option>
            <option value="Penerimaan Piutang" ${tipeVal === 'Penerimaan Piutang' ? 'selected' : ''}>Penerimaan Piutang</option>
            <option value="Transfer Bank" ${tipeVal === 'Transfer Bank' ? 'selected' : ''}>Transfer Bank</option>
          </select>
        </div>
        <div class="form-group"><label>No. Bukti</label><input name="noBukti" value="${Utils.escapeHtml(noTrans)}"></div>
        <div class="form-group"><label>Tanggal *</label><input type="date" name="tanggal" value="${existing ? (existing.tanggal || '') : (prefill.tanggal || Utils.today())}" required></div>
        <div class="form-group"><label>Proyek <span class="text-amber-600 text-xs">(wajib utk biaya proyek)</span></label><select name="proyekId"><option value="">-- Pilih --</option>${proyekOpts}</select></div>
        <div class="form-group"><label>Pemohon/Penerima</label><input name="pemohon" value="${Utils.escapeHtml(existing?.pemohon || prefill.pemohon || '')}"></div>
        <div class="form-group"><label>No. Transaksi Ref</label><input name="noTransaksi" value="${Utils.escapeHtml(existing?.noTransaksi || prefill.noTransaksi || '')}" ${prefill.refId ? 'readonly class="bg-gray-50"' : ''}></div>
        <div class="form-group col-span-full"><label>Akun Kas/Bank *</label>
          <select name="akunKasId" required>
            <option value="">-- Pilih --</option>
            ${akunKas.map(a => `<option value="${a.id}" ${(existing && String(existing.akunKasId) === String(a.id)) || (!existing && prefill.akunKasId && String(prefill.akunKasId) === String(a.id)) ? 'selected' : ''}>${a.noAkun} - ${Utils.escapeHtml(a.namaAkun)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group col-span-full"><label>Uraian / Keterangan</label><input name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || prefill.keterangan || '')}"></div>
        <div class="form-group col-span-full"><label>Catatan</label><textarea name="catatan" rows="2">${Utils.escapeHtml(existing?.catatan || prefill.catatan || '')}</textarea></div>
      </div>
      <input type="hidden" name="refId" value="${existing?.refId || prefill.refId || ''}">
      <input type="hidden" name="refTipe" value="${existing?.refTipe || prefill.refTipe || ''}">

      <div class="mb-2 flex justify-between items-center">
        <h4 class="font-medium text-sm">Akun Transaksi <span class="text-gray-400 font-normal">(bisa lebih dari satu)</span></h4>
        <button type="button" onclick="Transaksi.addKasLine()" class="text-sm text-primary-600"><i class="fas fa-plus"></i> Tambah Akun</button>
      </div>
      <div class="line-items overflow-x-auto">
        <table id="kas-items" class="w-full text-sm">
          <thead>
            <tr class="bg-gray-50">
              <th class="text-left p-2">Akun Transaksi</th>
              <th class="text-right p-2" width="140">Nilai</th>
              <th width="40"></th>
            </tr>
          </thead>
          <tbody></tbody>
          <tfoot>
            <tr class="border-t font-semibold">
              <td class="p-2 text-right">Total</td>
              <td class="p-2 text-right" id="kas-total">Rp 0</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    `, () => {
      const form = document.getElementById('modal-body');
      const tipe = form.querySelector('[name="tipe"]').value;
      const akunKasId = form.querySelector('[name="akunKasId"]').value;
      if (!akunKasId) { Utils.showToast('Akun Kas/Bank wajib dipilih', 'error'); return; }

      // Auto pilih akun piutang/hutang jika tipe sesuai & baris kosong
      if (tipe === 'Penerimaan Piutang' || tipe === 'Pembayaran Hutang') {
        Transaksi.applyDefaultLawanAkun(tipe);
      }

      const lineItems = [];
      form.querySelectorAll('#kas-items tbody tr').forEach(tr => {
        const sel = tr.querySelector('.kas-akun');
        let akunId = sel?.value;
        const nilai = Utils.parseNumber(tr.querySelector('.kas-nilai')?.value);
        // Fallback terakhir: inject default lawan
        if (!akunId && nilai > 0 && (tipe === 'Penerimaan Piutang' || tipe === 'Pembayaran Hutang')) {
          const def = Transaksi.getDefaultLawanAkun(tipe);
          if (def) {
            akunId = def.id;
            if (sel) sel.value = String(def.id);
          }
        }
        if (akunId && nilai > 0) {
          const opt = sel?.options?.[sel.selectedIndex];
          const akun = DB.find('akun', akunId);
          lineItems.push({
            akunId,
            noAkun: akun?.noAkun || opt?.dataset?.no || '',
            namaAkun: akun?.namaAkun || opt?.dataset?.nama || opt?.text || '',
            nilai
          });
        }
      });
      if (!lineItems.length) {
        Utils.showToast('Minimal 1 akun transaksi dengan nilai > 0', 'error');
        return;
      }

      const totalNilai = lineItems.reduce((s, it) => s + (Number(it.nilai) || 0), 0);
      const akunKas = DB.find('akun', akunKasId);
      const proyekId = form.querySelector('[name="proyekId"]').value;
      const data = {
        tipe,
        noBukti: form.querySelector('[name="noBukti"]').value,
        noTransaksi: form.querySelector('[name="noTransaksi"]').value || form.querySelector('[name="noBukti"]').value,
        tanggal: form.querySelector('[name="tanggal"]').value,
        proyekId: proyekId || '',
        pemohon: form.querySelector('[name="pemohon"]').value,
        akunKasId,
        namaAkunKas: akunKas?.namaAkun || '',
        // backward compat single fields from first line
        akunTransaksiId: lineItems[0].akunId,
        namaAkunTransaksi: lineItems.map(it => it.namaAkun).join(', '),
        nilai: totalNilai,
        items: lineItems,
        keterangan: form.querySelector('[name="keterangan"]').value,
        catatan: form.querySelector('[name="catatan"]').value,
        refId: form.querySelector('[name="refId"]').value || '',
        refTipe: form.querySelector('[name="refTipe"]')?.value || ''
      };

      const isMasuk = ['Penerimaan Kas', 'Penerimaan Piutang'].includes(tipe);
      const entries = [];
      const pack = (akunId, debit, kredit, hint) => {
        const a = DB.find('akun', akunId);
        return {
          akunId,
          noAkun: (hint && hint.noAkun) || a?.noAkun || '',
          namaAkun: (hint && hint.namaAkun) || a?.namaAkun || '',
          debit: Number(debit) || 0,
          kredit: Number(kredit) || 0
        };
      };
      if (isMasuk) {
        entries.push(pack(akunKasId, totalNilai, 0, { noAkun: akunKas?.noAkun, namaAkun: akunKas?.namaAkun }));
        lineItems.forEach(it => entries.push(pack(it.akunId, 0, it.nilai, it)));
      } else {
        lineItems.forEach(it => entries.push(pack(it.akunId, it.nilai, 0, it)));
        entries.push(pack(akunKasId, 0, totalNilai, { noAkun: akunKas?.noAkun, namaAkun: akunKas?.namaAkun }));
      }
      const jurnalKey = data.noBukti || data.noTransaksi;

      if (!data.proyekId && (tipe === 'Pengeluaran Kas' || tipe === 'Pembayaran Hutang')) {
        Utils.showToast('Tips: isi Proyek agar pengeluaran masuk Laporan Proyek / biaya proyek.', 'error');
      }

      (async () => {
        try {
          const result = await Transaksi.saveWithJurnal('kasbank', data, isEdit, editId, {
            tipe,
            noTransaksi: jurnalKey,
            tanggal: data.tanggal,
            entries,
            keterangan: data.keterangan
          });
          if (result.locked) Utils.showToast(isEdit ? 'Kas/Bank diupdate (jurnal Posted tidak diubah)' : 'Kas/Bank disimpan');
          else Utils.showToast(isEdit ? 'Kas/Bank & jurnal draft diupdate' : 'Transaksi kas/bank berhasil disimpan & jurnal dibuat');
          App.closeModal();
          App.navigate('kasbank');
        } catch (e) {
          Utils.showToast(e.message || 'Gagal menyimpan kas/bank', 'error');
        }
      })();
    });

    setTimeout(() => {
      if (initItems.length) {
        initItems.forEach(it => {
          // Pastikan Penerimaan Piutang selalu pakai akun piutang jika kosong
          if ((!it.akunId) && (tipeVal === 'Penerimaan Piutang' || tipeVal === 'Pembayaran Hutang')) {
            const def = Transaksi.getDefaultLawanAkun(tipeVal);
            if (def) {
              it.akunId = def.id;
              it.namaAkun = def.namaAkun;
              it.noAkun = def.noAkun;
            }
          }
          Transaksi.addKasLine(it);
        });
      } else {
        const def = Transaksi.getDefaultLawanAkun(tipeVal);
        Transaksi.addKasLine(def ? { akunId: def.id, nilai: '' } : null);
      }
      Transaksi.applyDefaultLawanAkun(tipeVal);
      Transaksi.recalcKasLines();
    }, 80);
  },

  addKasLine(itemData = null) {
    const tbody = document.querySelector('#kas-items tbody');
    if (!tbody) return;
    const tr = document.createElement('tr');
    const opts = window._akunTransOpts || '';
    const selVal = itemData?.akunId || '';
    const nilaiVal = itemData?.nilai != null ? itemData.nilai : '';
    tr.innerHTML = `
      <td class="p-1">
        <select class="kas-akun w-full border rounded px-2 py-1.5 text-sm" onchange="Transaksi.recalcKasLines()">
          <option value="">-- Pilih akun --</option>
          ${opts}
        </select>
      </td>
      <td class="p-1">
        <input type="number" class="kas-nilai w-full border rounded px-2 py-1.5 text-sm text-right" min="0" step="any" value="${nilaiVal}" oninput="Transaksi.recalcKasLines()" placeholder="0">
      </td>
      <td class="p-1 text-center">
        <button type="button" onclick="this.closest('tr').remove(); Transaksi.recalcKasLines();" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-times"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
    if (selVal) {
      const sel = tr.querySelector('.kas-akun');
      sel.value = String(selVal);
    }
  },

  recalcKasLines() {
    let total = 0;
    document.querySelectorAll('#kas-items tbody tr').forEach(tr => {
      total += Utils.parseNumber(tr.querySelector('.kas-nilai')?.value);
    });
    const el = document.getElementById('kas-total');
    if (el) el.textContent = Utils.formatRupiah(total);
  },

  viewKasBank(id) {
    const k = DB.find('kasbank', id);
    if (!k) return;
    let items = k.items;
    if (!items || !items.length) {
      items = k.akunTransaksiId ? [{
        namaAkun: k.namaAkunTransaksi || '-',
        noAkun: k.noAkunTransaksi || '',
        nilai: k.nilai
      }] : [];
    }
    const itemsHtml = items.map((it, i) => `
      <tr>
        <td class="text-center">${i + 1}</td>
        <td>${Utils.escapeHtml(it.noAkun || '')}</td>
        <td>${Utils.escapeHtml(it.namaAkun || '-')}</td>
        <td class="text-right">${Utils.formatRupiah(it.nilai)}</td>
      </tr>
    `).join('') || '<tr><td colspan="4" class="text-center text-gray-400">Tidak ada detail</td></tr>';

    App.openModal('Detail Kas & Bank', `
      <div class="text-sm space-y-3">
        <div class="grid grid-cols-2 gap-2">
          <div><span class="text-gray-500">No. Bukti:</span> <strong>${Utils.escapeHtml(k.noBukti || k.noTransaksi)}</strong></div>
          <div><span class="text-gray-500">Tanggal:</span> ${Utils.formatDate(k.tanggal)}</div>
          <div><span class="text-gray-500">Tipe:</span> ${Utils.escapeHtml(k.tipe)}</div>
          <div><span class="text-gray-500">Total:</span> <strong>${Utils.formatRupiah(k.nilai)}</strong></div>
          <div><span class="text-gray-500">Pemohon:</span> ${Utils.escapeHtml(k.pemohon || '-')}</div>
          <div><span class="text-gray-500">Akun Kas/Bank:</span> ${Utils.escapeHtml(k.namaAkunKas || '-')}</div>
          <div class="col-span-2"><span class="text-gray-500">Keterangan:</span> ${Utils.escapeHtml(k.keterangan || '-')}</div>
        </div>
        <div>
          <h4 class="font-medium text-sm mb-2">Detail Akun Transaksi</h4>
          <table class="data-table">
            <thead><tr><th>No</th><th>No. Akun</th><th>Nama Akun</th><th class="text-right">Nilai</th></tr></thead>
            <tbody>${itemsHtml}</tbody>
            <tfoot><tr class="font-semibold"><td colspan="3" class="text-right">Total</td><td class="text-right">${Utils.formatRupiah(k.nilai)}</td></tr></tfoot>
          </table>
        </div>
      </div>
    `, null);
    document.getElementById('modal-save').classList.add('hidden');
  },

  async removeTransaksi(collection, id) {
    let rec = DB.find(collection, id);
    if (!rec && typeof DB.fetchRecord === 'function') {
      try { rec = await DB.fetchRecord(collection, id); } catch (_) {}
    }
    if (rec && typeof Penutupan !== 'undefined' && Penutupan.isDateLocked(rec.tanggal)) {
      Utils.showToast('Periode tahun ini sudah ditutup (terkunci). Tidak bisa dihapus.', 'error');
      return;
    }
    if (rec && typeof Laporan !== 'undefined' && typeof Laporan.isRecordLocked === 'function' && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal di Jurnal Umum dulu.', 'error');
      return;
    }
    if (!Utils.confirm('Yakin ingin menghapus transaksi ini?\n\nJurnal draft terkait (jika ada) juga akan dihapus.')) return;
    try {
      if (typeof DB.removeAsync === 'function') {
        await DB.removeAsync(collection, id);
      } else {
        // fallback: hapus jurnal draft lokal + record
        if (rec) {
          const keys = [rec.noTransaksi, rec.noBukti, rec.posNo].filter(Boolean).map(String);
          (DB.get('jurnal') || []).filter(j =>
            keys.includes(String(j.noTransaksi || '')) &&
            (j.status === 'Draft' || !j.status)
          ).forEach(j => DB.remove('jurnal', j.id));
        }
        DB.remove(collection, id);
      }
      Utils.showToast('Transaksi dihapus (jurnal draft terkait ikut dihapus jika ada)');
      App.navigate(collection === 'kasbank' ? 'kasbank' : collection);
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menghapus transaksi', 'error');
    }
  },

  async editPembelian(id) {
    let rec = DB.find('pembelian', id);
    if (!rec) rec = await DB.fetchRecord('pembelian', id);
    if (rec && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal dulu.', 'error');
      return;
    }
    this.openPembelianForm(id);
  },

  async editPenjualan(id) {
    let rec = DB.find('penjualan', id);
    if (!rec) rec = await DB.fetchRecord('penjualan', id);
    if (rec && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal dulu.', 'error');
      return;
    }
    this.openPenjualanForm(id);
  },

  editPenerimaan(id) {
    const rec = DB.find('penerimaan', id);
    if (rec && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal dulu.', 'error');
      return;
    }
    this.openPenerimaanForm(id);
  },

  editPengiriman(id) {
    const rec = DB.find('pengiriman', id);
    if (rec && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal dulu.', 'error');
      return;
    }
    this.openPengirimanForm(id);
  },

  editKasBank(id) {
    const rec = DB.find('kasbank', id);
    if (rec && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal dulu.', 'error');
      return;
    }
    this.openKasBankForm(id);
  }
};
window.Transaksi = Transaksi;



