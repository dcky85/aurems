/**
 * Order Pembelian (PO) & Surat Pesanan Penjualan (SO)
 * Data dapat diambil ke: Penerimaan, Pembelian, Penjualan, Pengiriman
 */
const Order = {
  render(page, container) {
    if (page === 'order-pembelian') this.renderOrderPembelian(container);
    else if (page === 'surat-pesanan') this.renderSuratPesanan(container);
  },

  // ========== ORDER PEMBELIAN (PO) ==========
  async renderOrderPembelian(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    const pageKey = 'order-pembelian';
    const st = TableUI.getState(pageKey);
    const dateF = (typeof Transaksi !== 'undefined' && Transaksi.getDateRange)
      ? Transaksi.getDateRange(pageKey)
      : { from: '', to: '' };
    let pageData = { items: DB.get('orderPembelian'), total: DB.getCount('orderPembelian'), page: 1, totalPages: 1 };
    if (DB.isServerMode) {
      try {
        pageData = await DB.fetchList('orderPembelian', {
          page: st.page || 1,
          limit: st.limit || 50,
          q: st.search || '',
          sort: st.sortKey || 'tanggal',
          order: st.sortDir || 'desc',
          start: dateF.from || '',
          end: dateF.to || ''
        });
      } catch (e) { console.error(e); }
    } else {
      let items = DB.get('orderPembelian');
      if (dateF.from) items = items.filter(x => String(x.tanggal || '') >= dateF.from);
      if (dateF.to) items = items.filter(x => String(x.tanggal || '') <= dateF.to);
      pageData = { items, total: items.length, page: 1, totalPages: 1 };
    }
    const all = pageData.items;
    const totalAll = pageData.total;
    const statusOpts = [
      { v: 'Open', l: 'Open' }, { v: 'Partial', l: 'Partial' }, { v: 'Closed', l: 'Closed' }, { v: 'Cancelled', l: 'Cancelled' }
    ];
    const pemasokOpts = [...new Set(all.map(p => p.namaPemasok).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const filters = [
      { key: 'status', label: 'Status', options: statusOpts },
      { key: 'namaPemasok', label: 'Pemasok', options: pemasokOpts }
    ];
    const items = TableUI.process('order-pembelian', all, ['noPO', 'namaPemasok', 'namaProyek', 'keterangan', 'status'], filters);

    const rows = items.map(p => {
      const badge = p.status === 'Open' ? 'badge-info' : p.status === 'Closed' ? 'badge-success' : p.status === 'Cancelled' ? 'badge-danger' : 'badge-warning';
      return `<tr>
        <td class="font-medium">${Utils.escapeHtml(p.noPO)}</td>
        <td>${Utils.formatDate(p.tanggal)}</td>
        <td>${Utils.escapeHtml(p.namaPemasok || '-')}</td>
        <td>${Utils.escapeHtml(p.namaProyek || '-')}</td>
        <td class="text-xs">${(() => { const r = Order.remainingItems(p); const o = r.reduce((s,i)=>s+i.ordered,0); const sisa = r.reduce((s,i)=>s+i.sisa,0); return o ? (o - sisa) + '/' + o : '—'; })()}</td>
        <td class="text-right">${Utils.formatRupiah(p.totalHargaPPN || p.totalHarga || 0)}</td>
        <td><span class="badge ${badge}">${Utils.escapeHtml(p.status || 'Open')}</span></td>
        <td class="actions">
          <button onclick="Order.viewPO('${p.id}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
          <button onclick="Print.printPO('${p.id}')" class="text-primary-600 px-1" title="Cetak PO"><i class="fas fa-print"></i></button>
          <button onclick="Order.editPO('${p.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>
          <button onclick="Order.removeOrder('orderPembelian','${p.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-8">Belum ada Order Pembelian</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex justify-between items-center">
          <div>
            <h3 class="font-semibold">Order Pembelian (PO) <span class="text-gray-400 font-normal">(${totalAll.toLocaleString('id-ID')})</span></h3>
            <p class="text-xs text-gray-500 mt-1">Dapat diambil di <strong>Penerimaan Barang</strong> dan <strong>Modul Pembelian</strong></p>
          </div>
          <button onclick="Order.addPO()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
            <i class="fas fa-plus"></i> Order Baru
          </button>
        </div>
        ${TableUI.toolbar('order-pembelian', { searchPlaceholder: 'Cari no. PO, pemasok...', filters, total: totalAll, shown: items.length })}
        ${typeof Transaksi !== 'undefined' && Transaksi.dateFilterBar ? Transaksi.dateFilterBar('order-pembelian', dateF) : ''}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('order-pembelian','noPO','No. PO')}
              ${TableUI.th('order-pembelian','tanggal','Tanggal')}
              ${TableUI.th('order-pembelian','namaPemasok','Pemasok')}
              ${TableUI.th('order-pembelian','namaProyek','Proyek')}
              <th>Diterima</th>
              ${TableUI.th('order-pembelian','totalHargaPPN','Total','text-right')}
              ${TableUI.th('order-pembelian','status','Status')}
              <th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${TableUI.pager('order-pembelian', pageData.page, pageData.totalPages, totalAll)}
      </div>
    `;
  },

  addPO() { this.openPOForm(null); },
  async editPO(id) {
    let rec = DB.find('orderPembelian', id);
    if (!rec && typeof DB.fetchRecord === 'function') {
      try { rec = await DB.fetchRecord('orderPembelian', id); } catch (_) {}
    }
    if (!rec) {
      Utils.showToast('PO tidak ditemukan', 'error');
      return;
    }
    this.openPOForm(id);
  },

  async openPOForm(editId) {
    const existing = editId ? DB.find('orderPembelian', editId) : null;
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
    window._produkOpts = produkOpts;

    let noPO = existing ? existing.noPO : '';
    if (!existing) {
      try { noPO = await DB.fetchNextDocNo('orderPembelian', Utils.today()); }
      catch (e) { noPO = Utils.generateNo('PO', (DB.load().counters || {}).orderPembelian || 1); }
    }
    const ppnRate = existing && existing.ppnRate != null ? existing.ppnRate : 11;
    const status = existing?.status || 'Open';

    App.openModal(isEdit ? `Edit Order Pembelian ${Utils.escapeHtml(noPO)}` : 'Order Pembelian Baru', `
      <div class="form-grid mb-4">
        <div class="form-group"><label>No. PO</label><input name="noPO" value="${Utils.escapeHtml(noPO)}" readonly class="bg-gray-50"></div>
        <div class="form-group"><label>Tanggal *</label><input type="date" name="tanggal" value="${existing ? (existing.tanggal || '') : Utils.today()}" required></div>
        <div class="form-group"><label>Pemasok *</label><select name="pemasokId" required><option value="">-- Pilih --</option>${pemasokOpts}</select></div>
        <div class="form-group"><label>Proyek</label><select name="proyekId"><option value="">-- Pilih --</option>${proyekOpts}</select></div>
        <div class="form-group"><label>Status</label>
          <select name="status">
            <option value="Open" ${status === 'Open' ? 'selected' : ''}>Open</option>
            <option value="Partial" ${status === 'Partial' ? 'selected' : ''}>Partial</option>
            <option value="Closed" ${status === 'Closed' ? 'selected' : ''}>Closed</option>
            <option value="Cancelled" ${status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
          </select>
        </div>
        <div class="form-group"><label>Tarif PPN (%)</label>
          <input type="number" id="po-ppn-rate" name="ppnRate" value="${ppnRate}" min="0" max="100" step="0.01" oninput="Transaksi.recalcLines('po')">
        </div>
        <div class="form-group flex items-end">
          <label class="flex items-center gap-2 cursor-pointer pb-2">
            <input type="checkbox" id="po-harga-inclusive" ${existing?.hargaInclusive ? 'checked' : ''} onchange="Transaksi.recalcLines('po')">
            <span class="text-sm">Harga termasuk PPN</span>
          </label>
        </div>
        <div class="form-group col-span-full"><label>Keterangan</label><input name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || '')}"></div>
      </div>
      <div class="mb-2 flex justify-between items-center">
        <h4 class="font-medium text-sm">Detail Barang</h4>
        <button type="button" onclick="Transaksi.addLineItem('po')" class="text-sm text-primary-600"><i class="fas fa-plus"></i> Tambah Baris</button>
      </div>
      <div class="line-items overflow-x-auto">
        <table id="po-items">
          <thead><tr>
            <th>Produk</th><th width="80">Kode</th><th width="80">Qty</th><th width="120">Harga</th><th width="120">Total</th><th width="40"></th>
          </tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <div class="mt-3 text-sm text-right space-y-1">
        <div>Subtotal: <span id="po-subtotal">Rp 0</span></div>
        <div id="po-ppn-label">PPN (${ppnRate}%): <span id="po-ppn">Rp 0</span></div>
        <div class="font-bold text-base">Total: <span id="po-grand">Rp 0</span></div>
      </div>
    `, () => {
      const form = document.getElementById('modal-body');
      const pemasokId = form.querySelector('[name="pemasokId"]').value;
      if (!pemasokId) { Utils.showToast('Pemasok wajib', 'error'); return; }
      const pemasok = DB.find('pemasok', pemasokId);
      const lineItems = [];
      form.querySelectorAll('#po-items tbody tr').forEach(tr => {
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
      if (!lineItems.length) { Utils.showToast('Minimal 1 item', 'error'); return; }
      const totals = Transaksi.computeTotalsFromForm('po');
      const rate = totals.rate;
      const totalHarga = totals.base;
      const ppn = totals.ppn;
      const totalHargaPPN = totals.grand;
      if (Transaksi.isHargaInclusive('po') && totals.lineSum > 0) {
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
      const proyekId = form.querySelector('[name="proyekId"]').value;
      const proyek = proyekId ? DB.find('proyek', proyekId) : null;
      const data = {
        noPO: form.querySelector('[name="noPO"]').value,
        tanggal: form.querySelector('[name="tanggal"]').value,
        pemasokId, namaPemasok: pemasok?.namaPemasok || '',
        proyekId: proyekId || '', namaProyek: proyek?.namaProyek || '',
        status: form.querySelector('[name="status"]').value,
        keterangan: form.querySelector('[name="keterangan"]').value,
        items: lineItems,
        ppnRate: rate, hargaInclusive: Transaksi.isHargaInclusive('po'),
        totalHarga, ppn, totalHargaPPN
      };
      (async () => {
        try {
          const item = { ...data };
          if (isEdit) item.id = String(editId);
          else if (!item.id) item.id = DB.nextId('orderPembelian');
          if (typeof DB.saveTxAsync === 'function') {
            await DB.saveTxAsync('orderPembelian', item, null);
          } else if (isEdit) {
            DB.update('orderPembelian', editId, item);
          } else {
            DB.add('orderPembelian', item);
          }
          Utils.showToast(isEdit ? 'Order Pembelian diupdate' : 'Order Pembelian disimpan');
          App.closeModal();
          App.navigate('order-pembelian');
        } catch (e) {
          Utils.showToast(e.message || 'Gagal menyimpan Order Pembelian', 'error');
        }
      })();
    });

    setTimeout(() => {
      if (existing?.items?.length) existing.items.forEach(it => Transaksi.addLineItem('po', it));
      else Transaksi.addLineItem('po');
      Transaksi.recalcLines('po');
    }, 80);
  },

  async viewPO(id) {
    let p = DB.find('orderPembelian', id);
    if (!p && typeof DB.fetchRecord === 'function') {
      try { p = await DB.fetchRecord('orderPembelian', id); } catch (_) {}
    }
    if (!p) {
      Utils.showToast('PO tidak ditemukan', 'error');
      return;
    }
    const itemsHtml = (p.items || []).map(it => `
      <tr>
        <td>${Utils.escapeHtml(it.namaBarang)}</td>
        <td>${Utils.escapeHtml(it.kode || '')}</td>
        <td class="text-right">${Utils.formatNumber(it.kuantitas)}</td>
        <td class="text-right">${Utils.formatRupiah(it.harga)}</td>
        <td class="text-right">${Utils.formatRupiah(it.totalHarga)}</td>
      </tr>`).join('');
    App.openModal(`Order Pembelian ${p.noPO}`, `
      <div class="text-sm grid grid-cols-2 gap-2 mb-4">
        <div>Tanggal: ${Utils.formatDate(p.tanggal)}</div>
        <div>Status: <span class="badge badge-info">${Utils.escapeHtml(p.status || 'Open')}</span></div>
        <div>Pemasok: ${Utils.escapeHtml(p.namaPemasok || '-')}</div>
        <div>Proyek: ${Utils.escapeHtml(p.namaProyek || '-')}</div>
        <div class="col-span-2">Keterangan: ${Utils.escapeHtml(p.keterangan || '-')}</div>
      </div>
      <table class="data-table"><thead><tr><th>Barang</th><th>Kode</th><th class="text-right">Qty</th><th class="text-right">Harga</th><th class="text-right">Total</th></tr></thead>
      <tbody>${itemsHtml}</tbody>
      <tfoot><tr class="font-bold"><td colspan="4" class="text-right">Total + PPN</td><td class="text-right">${Utils.formatRupiah(p.totalHargaPPN || 0)}</td></tr></tfoot>
      </table>
    `, null);
    document.getElementById('modal-save').classList.add('hidden');
    const footer = document.getElementById('modal-footer');
    if (footer && !footer.querySelector('.btn-print-po')) {
      const btn = document.createElement('button');
      btn.className = 'btn-print-po px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm mr-auto';
      btn.innerHTML = '<i class="fas fa-print"></i> Cetak PO';
      btn.onclick = () => Print.printPO(p.id);
      footer.insertBefore(btn, footer.firstChild);
    }
  },

  // ========== SURAT PESANAN (SO) ==========
  async renderSuratPesanan(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    const pageKey = 'surat-pesanan';
    const st = TableUI.getState(pageKey);
    const dateF = (typeof Transaksi !== 'undefined' && Transaksi.getDateRange)
      ? Transaksi.getDateRange(pageKey)
      : { from: '', to: '' };
    let pageData = { items: DB.get('suratPesanan'), total: DB.getCount('suratPesanan'), page: 1, totalPages: 1 };
    if (DB.isServerMode) {
      try {
        pageData = await DB.fetchList('suratPesanan', {
          page: st.page || 1,
          limit: st.limit || 50,
          q: st.search || '',
          sort: st.sortKey || 'tanggal',
          order: st.sortDir || 'desc',
          start: dateF.from || '',
          end: dateF.to || ''
        });
      } catch (e) { console.error(e); }
    } else {
      let items = DB.get('suratPesanan');
      if (dateF.from) items = items.filter(x => String(x.tanggal || '') >= dateF.from);
      if (dateF.to) items = items.filter(x => String(x.tanggal || '') <= dateF.to);
      pageData = { items, total: items.length, page: 1, totalPages: 1 };
    }
    const all = pageData.items;
    const totalAll = pageData.total;
    const statusOpts = [
      { v: 'Open', l: 'Open' }, { v: 'Partial', l: 'Partial' }, { v: 'Closed', l: 'Closed' }, { v: 'Cancelled', l: 'Cancelled' }
    ];
    const pelOpts = [...new Set(all.map(p => p.namaPelanggan).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const filters = [
      { key: 'status', label: 'Status', options: statusOpts },
      { key: 'namaPelanggan', label: 'Pelanggan', options: pelOpts }
    ];
    const items = TableUI.process('surat-pesanan', all, ['noSO', 'namaPelanggan', 'namaProyek', 'keterangan', 'status'], filters);

    const rows = items.map(p => {
      const badge = p.status === 'Open' ? 'badge-info' : p.status === 'Closed' ? 'badge-success' : p.status === 'Cancelled' ? 'badge-danger' : 'badge-warning';
      return `<tr>
        <td class="font-medium">${Utils.escapeHtml(p.noSO)}</td>
        <td>${Utils.formatDate(p.tanggal)}</td>
        <td>${Utils.escapeHtml(p.namaPelanggan || '-')}</td>
        <td>${Utils.escapeHtml(p.namaProyek || '-')}</td>
        <td class="text-right">${Utils.formatRupiah(p.totalHargaPPN || p.totalHarga || 0)}</td>
        <td><span class="badge ${badge}">${Utils.escapeHtml(p.status || 'Open')}</span></td>
        <td class="actions">
          <button onclick="Order.viewSO('${p.id}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
          <button onclick="Order.editSO('${p.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>
          <button onclick="Order.removeOrder('suratPesanan','${p.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-8">Belum ada Surat Pesanan</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex justify-between items-center">
          <div>
            <h3 class="font-semibold">Surat Pesanan Penjualan (SO) <span class="text-gray-400 font-normal">(${totalAll.toLocaleString('id-ID')})</span></h3>
            <p class="text-xs text-gray-500 mt-1">Dapat diambil di <strong>Modul Penjualan</strong> dan <strong>Pengiriman Barang</strong></p>
          </div>
          <button onclick="Order.addSO()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
            <i class="fas fa-plus"></i> SO Baru
          </button>
        </div>
        ${TableUI.toolbar('surat-pesanan', { searchPlaceholder: 'Cari no. SO, pelanggan...', filters, total: totalAll, shown: items.length })}
        ${typeof Transaksi !== 'undefined' && Transaksi.dateFilterBar ? Transaksi.dateFilterBar('surat-pesanan', dateF) : ''}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('surat-pesanan','noSO','No. SO')}
              ${TableUI.th('surat-pesanan','tanggal','Tanggal')}
              ${TableUI.th('surat-pesanan','namaPelanggan','Pelanggan')}
              ${TableUI.th('surat-pesanan','namaProyek','Proyek')}
              ${TableUI.th('surat-pesanan','totalHargaPPN','Total','text-right')}
              ${TableUI.th('surat-pesanan','status','Status')}
              <th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${TableUI.pager('surat-pesanan', pageData.page, pageData.totalPages, totalAll)}
      </div>
    `;
  },

  addSO() { this.openSOForm(null); },
  async editSO(id) {
    let rec = DB.find('suratPesanan', id);
    if (!rec && typeof DB.fetchRecord === 'function') {
      try { rec = await DB.fetchRecord('suratPesanan', id); } catch (_) {}
    }
    if (!rec) {
      Utils.showToast('SO tidak ditemukan', 'error');
      return;
    }
    this.openSOForm(id);
  },

  async openSOForm(editId) {
    const existing = editId ? DB.find('suratPesanan', editId) : null;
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
    window._produkOpts = produkOpts;

    let noSO = existing ? existing.noSO : '';
    if (!existing) {
      try { noSO = await DB.fetchNextDocNo('suratPesanan', Utils.today()); }
      catch (e) { noSO = Utils.generateNo('SO', (DB.load().counters || {}).suratPesanan || 1); }
    }
    const ppnRate = existing && existing.ppnRate != null ? existing.ppnRate : 11;
    const status = existing?.status || 'Open';

    App.openModal(isEdit ? `Edit Surat Pesanan ${Utils.escapeHtml(noSO)}` : 'Surat Pesanan Baru', `
      <div class="form-grid mb-4">
        <div class="form-group"><label>No. SO</label><input name="noSO" value="${Utils.escapeHtml(noSO)}" readonly class="bg-gray-50"></div>
        <div class="form-group"><label>Tanggal *</label><input type="date" name="tanggal" value="${existing ? (existing.tanggal || '') : Utils.today()}" required></div>
        <div class="form-group"><label>Pelanggan *</label><select name="pelangganId" required><option value="">-- Pilih --</option>${pelangganOpts}</select></div>
        <div class="form-group"><label>Proyek</label><select name="proyekId"><option value="">-- Pilih --</option>${proyekOpts}</select></div>
        <div class="form-group"><label>Status</label>
          <select name="status">
            <option value="Open" ${status === 'Open' ? 'selected' : ''}>Open</option>
            <option value="Partial" ${status === 'Partial' ? 'selected' : ''}>Partial</option>
            <option value="Closed" ${status === 'Closed' ? 'selected' : ''}>Closed</option>
            <option value="Cancelled" ${status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
          </select>
        </div>
        <div class="form-group"><label>Tarif PPN (%)</label>
          <input type="number" id="so-ppn-rate" name="ppnRate" value="${ppnRate}" min="0" max="100" step="0.01" oninput="Transaksi.recalcLines('so')">
        </div>
        <div class="form-group flex items-end">
          <label class="flex items-center gap-2 cursor-pointer pb-2">
            <input type="checkbox" id="so-harga-inclusive" ${existing?.hargaInclusive ? 'checked' : ''} onchange="Transaksi.recalcLines('so')">
            <span class="text-sm">Harga termasuk PPN</span>
          </label>
        </div>
        <div class="form-group col-span-full"><label>Keterangan</label><input name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || '')}"></div>
      </div>
      <div class="mb-2 flex justify-between items-center">
        <h4 class="font-medium text-sm">Detail Barang</h4>
        <button type="button" onclick="Transaksi.addLineItem('so')" class="text-sm text-primary-600"><i class="fas fa-plus"></i> Tambah Baris</button>
      </div>
      <div class="line-items overflow-x-auto">
        <table id="so-items">
          <thead><tr>
            <th>Produk</th><th width="80">Kode</th><th width="80">Qty</th><th width="120">Harga</th><th width="120">Total</th><th width="40"></th>
          </tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <div class="mt-3 text-sm text-right space-y-1">
        <div>Subtotal: <span id="so-subtotal">Rp 0</span></div>
        <div id="so-ppn-label">PPN (${ppnRate}%): <span id="so-ppn">Rp 0</span></div>
        <div class="font-bold text-base">Total: <span id="so-grand">Rp 0</span></div>
      </div>
    `, () => {
      const form = document.getElementById('modal-body');
      const pelangganId = form.querySelector('[name="pelangganId"]').value;
      if (!pelangganId) { Utils.showToast('Pelanggan wajib', 'error'); return; }
      const pelanggan = DB.find('pelanggan', pelangganId);
      const lineItems = [];
      form.querySelectorAll('#so-items tbody tr').forEach(tr => {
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
      if (!lineItems.length) { Utils.showToast('Minimal 1 item', 'error'); return; }
      const totals = Transaksi.computeTotalsFromForm('so');
      const rate = totals.rate;
      const totalHarga = totals.base;
      const ppn = totals.ppn;
      const totalHargaPPN = totals.grand;
      if (Transaksi.isHargaInclusive('so') && totals.lineSum > 0) {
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
      const proyekId = form.querySelector('[name="proyekId"]').value;
      const proyek = proyekId ? DB.find('proyek', proyekId) : null;
      const data = {
        noSO: form.querySelector('[name="noSO"]').value,
        tanggal: form.querySelector('[name="tanggal"]').value,
        pelangganId, namaPelanggan: pelanggan?.namaPelanggan || '',
        proyekId: proyekId || '', namaProyek: proyek?.namaProyek || '',
        status: form.querySelector('[name="status"]').value,
        keterangan: form.querySelector('[name="keterangan"]').value,
        items: lineItems,
        ppnRate: rate, hargaInclusive: Transaksi.isHargaInclusive('so'),
        totalHarga, ppn, totalHargaPPN
      };
      (async () => {
        try {
          const item = { ...data };
          if (isEdit) item.id = String(editId);
          else if (!item.id) item.id = DB.nextId('suratPesanan');
          if (typeof DB.saveTxAsync === 'function') {
            await DB.saveTxAsync('suratPesanan', item, null);
          } else if (isEdit) {
            DB.update('suratPesanan', editId, item);
          } else {
            DB.add('suratPesanan', item);
          }
          Utils.showToast(isEdit ? 'Surat Pesanan diupdate' : 'Surat Pesanan disimpan');
          App.closeModal();
          App.navigate('surat-pesanan');
        } catch (e) {
          Utils.showToast(e.message || 'Gagal menyimpan Surat Pesanan', 'error');
        }
      })();
    });

    setTimeout(() => {
      if (existing?.items?.length) existing.items.forEach(it => Transaksi.addLineItem('so', it));
      else Transaksi.addLineItem('so');
      Transaksi.recalcLines('so');
    }, 80);
  },

  async viewSO(id) {
    let p = DB.find('suratPesanan', id);
    if (!p && typeof DB.fetchRecord === 'function') {
      try { p = await DB.fetchRecord('suratPesanan', id); } catch (_) {}
    }
    if (!p) {
      Utils.showToast('SO tidak ditemukan', 'error');
      return;
    }
    const itemsHtml = (p.items || []).map(it => `
      <tr>
        <td>${Utils.escapeHtml(it.namaBarang)}</td>
        <td>${Utils.escapeHtml(it.kode || '')}</td>
        <td class="text-right">${Utils.formatNumber(it.kuantitas)}</td>
        <td class="text-right">${Utils.formatRupiah(it.harga)}</td>
        <td class="text-right">${Utils.formatRupiah(it.totalHarga)}</td>
      </tr>`).join('');
    App.openModal(`Surat Pesanan ${p.noSO}`, `
      <div class="text-sm grid grid-cols-2 gap-2 mb-4">
        <div>Tanggal: ${Utils.formatDate(p.tanggal)}</div>
        <div>Status: <span class="badge badge-info">${Utils.escapeHtml(p.status || 'Open')}</span></div>
        <div>Pelanggan: ${Utils.escapeHtml(p.namaPelanggan || '-')}</div>
        <div>Proyek: ${Utils.escapeHtml(p.namaProyek || '-')}</div>
        <div class="col-span-2">Keterangan: ${Utils.escapeHtml(p.keterangan || '-')}</div>
      </div>
      <table class="data-table"><thead><tr><th>Barang</th><th>Kode</th><th class="text-right">Qty</th><th class="text-right">Harga</th><th class="text-right">Total</th></tr></thead>
      <tbody>${itemsHtml}</tbody>
      <tfoot><tr class="font-bold"><td colspan="4" class="text-right">Total + PPN</td><td class="text-right">${Utils.formatRupiah(p.totalHargaPPN || 0)}</td></tr></tfoot>
      </table>
    `, null);
    document.getElementById('modal-save').classList.add('hidden');
  },

  async removeOrder(collection, id) {
    if (!Utils.confirm('Hapus order ini?')) return;
    try {
      if (typeof DB.removeAsync === 'function') {
        await DB.removeAsync(collection, id);
      } else {
        DB.remove(collection, id);
      }
      Utils.showToast('Order dihapus');
      App.navigate(collection === 'orderPembelian' ? 'order-pembelian' : 'surat-pesanan');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menghapus order', 'error');
    }
  },

  /** Cache daftar PO terbuka (dari server) */
  _openPOList: [],

  /**
   * Muat PO Open/Partial dari server ke cache lokal untuk dropdown.
   */
  async ensureOpenPOs() {
    try {
      if (typeof Utils.ensureStockSources === 'function') await Utils.ensureStockSources();
      if (DB.isServerMode && DB.token && typeof DB.fetchList === 'function') {
        const page = await DB.fetchList('orderPembelian', {
          page: 1,
          limit: 200,
          sort: 'tanggal',
          order: 'desc'
        });
        const all = page.items || [];
        this._openPOList = all.filter(p => !p.status || p.status === 'Open' || p.status === 'Partial');
      } else {
        this._openPOList = (DB.get('orderPembelian') || []).filter(
          p => !p.status || p.status === 'Open' || p.status === 'Partial'
        );
      }
    } catch (e) {
      console.warn('ensureOpenPOs', e);
      this._openPOList = (DB.get('orderPembelian') || []).filter(
        p => !p.status || p.status === 'Open' || p.status === 'Partial'
      );
    }
    return this._openPOList;
  },

  async refreshPOStatus(poId) {
    if (!poId) return;
    let po = DB.find('orderPembelian', poId);
    if (!po && typeof DB.fetchRecord === 'function') {
      try { po = await DB.fetchRecord('orderPembelian', poId); } catch (_) {}
    }
    if (!po) return;
    const rem = this.remainingItems(po);
    const ordered = rem.reduce((s, it) => s + it.ordered, 0);
    const sisa = rem.reduce((s, it) => s + it.sisa, 0);
    let status = 'Open';
    if (ordered > 0 && sisa <= 0) status = 'Closed';
    else if (sisa < ordered) status = 'Partial';
    if ((po.status || 'Open') === status) return;
    const item = { ...po, status };
    try {
      if (typeof DB.saveTxAsync === 'function') await DB.saveTxAsync('orderPembelian', item, null);
      else DB.update('orderPembelian', po.id, { status });
    } catch (_) {}
  },

  /** Options HTML untuk dropdown PO (pakai cache _openPOList) */
  openPOOptions(selectedId = '') {
    const list = this._openPOList && this._openPOList.length
      ? this._openPOList
      : (DB.get('orderPembelian') || []).filter(p => !p.status || p.status === 'Open' || p.status === 'Partial');
    return list
      .map(p => {
        const rem = this.remainingItems(p);
        const sisa = rem.reduce((s, it) => s + it.sisa, 0);
        const ordered = rem.reduce((s, it) => s + it.ordered, 0);
        return `<option value="${p.id}" ${String(p.id) === String(selectedId) ? 'selected' : ''}>${Utils.escapeHtml(p.noPO)} — ${Utils.escapeHtml(p.namaPemasok || '')} · sisa ${sisa}/${ordered}</option>`;
      })
      .join('');
  },

  /** Isi ulang select _loadPO di modal yang sudah terbuka */

  /**
   * Tawarkan ubah status PO/SO setelah dokumen terhubung (Partial / Closed).
   * @param {'orderPembelian'|'suratPesanan'} collection
   * @param {string} orderId
   * @param {string} [docLabel] label dokumen sumber (Faktur, Penerimaan, ...)
   */
  async askUpdateStatus(collection, orderId, docLabel = 'Dokumen') {
    if (!orderId) return null;
    let rec = DB.find(collection, orderId);
    if (!rec && typeof DB.fetchRecord === 'function') {
      try { rec = await DB.fetchRecord(collection, orderId); } catch (_) {}
    }
    if (!rec) return null;

    const isPO = collection === 'orderPembelian';
    const no = isPO ? (rec.noPO || orderId) : (rec.noSO || orderId);
    const label = isPO ? 'PO' : 'SO';
    const cur = rec.status || 'Open';
    if (cur === 'Closed') return null; // sudah selesai

    return new Promise((resolve) => {
      const body = `
        <div class="text-sm space-y-3">
          <p>${Utils.escapeHtml(docLabel)} terhubung ke <strong>${label} ${Utils.escapeHtml(no)}</strong>.</p>
          <p>Status saat ini: <span class="badge badge-info">${Utils.escapeHtml(cur)}</span></p>
          <p class="text-gray-600">Apakah order sudah terpenuhi? Pilih status baru:</p>
          <div class="flex flex-wrap gap-2 pt-2">
            <button type="button" id="ord-status-keep" class="px-3 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 text-sm">
              Biarkan ${Utils.escapeHtml(cur)}
            </button>
            <button type="button" id="ord-status-partial" class="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-sm text-amber-800">
              Partial (sebagian)
            </button>
            <button type="button" id="ord-status-closed" class="px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-sm text-emerald-800">
              Closed (selesai)
            </button>
          </div>
        </div>`;
      App.openModal(`Status ${label} ${Utils.escapeHtml(no)}`, body, null);
      const saveBtn = document.getElementById('modal-save');
      if (saveBtn) saveBtn.classList.add('hidden');
      const cancelBtn = document.getElementById('modal-cancel');
      if (cancelBtn) cancelBtn.textContent = 'Tutup';

      const finish = async (newStatus) => {
        try {
          if (newStatus && newStatus !== cur) {
            const item = { ...rec, status: newStatus };
            if (typeof DB.saveTxAsync === 'function') {
              await DB.saveTxAsync(collection, item, null);
            } else {
              DB.update(collection, rec.id, { status: newStatus });
            }
            Utils.showToast(`${label} ${no} → status ${newStatus}`);
            if (isPO && typeof Order.ensureOpenPOs === 'function') await Order.ensureOpenPOs();
            if (!isPO && typeof Order.ensureOpenSOs === 'function') await Order.ensureOpenSOs();
          }
          App.closeModal();
          resolve(newStatus || cur);
        } catch (e) {
          Utils.showToast(e.message || 'Gagal update status order', 'error');
          resolve(null);
        }
      };

      setTimeout(() => {
        document.getElementById('ord-status-keep')?.addEventListener('click', () => finish(null));
        document.getElementById('ord-status-partial')?.addEventListener('click', () => finish('Partial'));
        document.getElementById('ord-status-closed')?.addEventListener('click', () => finish('Closed'));
      }, 50);
    });
  },

  fillPOSelect(selectedId = '') {
    const sel = document.querySelector('#modal-body select[name="_loadPO"]');
    if (!sel) return;
    const cur = selectedId || sel.value || '';
    sel.innerHTML = `<option value="">-- Pilih PO (opsional) --</option>${this.openPOOptions(cur)}`;
    if (cur) sel.value = cur;
  },

  _openSOList: [],

  async ensureOpenSOs() {
    try {
      if (DB.isServerMode && DB.token && typeof DB.fetchList === 'function') {
        const page = await DB.fetchList('suratPesanan', {
          page: 1, limit: 200, sort: 'tanggal', order: 'desc'
        });
        const all = page.items || [];
        this._openSOList = all.filter(p => !p.status || p.status === 'Open' || p.status === 'Partial');
      } else {
        this._openSOList = (DB.get('suratPesanan') || []).filter(
          p => !p.status || p.status === 'Open' || p.status === 'Partial'
        );
      }
    } catch (e) {
      console.warn('ensureOpenSOs', e);
      this._openSOList = (DB.get('suratPesanan') || []).filter(
        p => !p.status || p.status === 'Open' || p.status === 'Partial'
      );
    }
    return this._openSOList;
  },

  openSOOptions(selectedId = '') {
    const list = this._openSOList && this._openSOList.length
      ? this._openSOList
      : (DB.get('suratPesanan') || []).filter(p => !p.status || p.status === 'Open' || p.status === 'Partial');
    return list
      .map(p => `<option value="${p.id}" ${String(p.id) === String(selectedId) ? 'selected' : ''}>${Utils.escapeHtml(p.noSO)} — ${Utils.escapeHtml(p.namaPelanggan || '')} (${Utils.formatDate(p.tanggal)})</option>`)
      .join('');
  },


  /** Load PO into pembelian form (with prices) */
  async loadPOToPembelian(poId) {
    if (!poId) return;
    let po = DB.find('orderPembelian', poId);
    if (!po && typeof DB.fetchRecord === 'function') {
      try { po = await DB.fetchRecord('orderPembelian', poId); } catch (_) {}
    }
    if (!po) {
      Utils.showToast('PO tidak ditemukan di server. Muat ulang atau cek daftar Order Pembelian.', 'error');
      return;
    }
    const form = document.getElementById('modal-body');
    if (!form) return;
    if (po.pemasokId) {
      const sel = form.querySelector('[name="pemasokId"]');
      if (sel) sel.value = po.pemasokId;
    }
    if (po.proyekId) {
      const sel = form.querySelector('[name="proyekId"]');
      if (sel) sel.value = po.proyekId;
    }
    if (po.keterangan) {
      const el = form.querySelector('[name="keterangan"]');
      if (el && !el.value) el.value = `Dari PO ${po.noPO}` + (po.keterangan ? ` — ${po.keterangan}` : '');
    }
    if (po.ppnRate != null) {
      const el = document.getElementById('pb-ppn-rate');
      if (el) el.value = po.ppnRate;
    }
    const tbody = document.querySelector('#pb-items tbody');
    if (tbody) tbody.innerHTML = '';
    (po.items || []).forEach(it => Transaksi.addLineItem('pb', it));
    Transaksi.recalcLines('pb');
    // hidden ref
    let hid = form.querySelector('[name="poId"]');
    if (!hid) {
      hid = document.createElement('input');
      hid.type = 'hidden';
      hid.name = 'poId';
      form.appendChild(hid);
    }
    hid.value = po.id;
    let hidNo = form.querySelector('[name="noPO"]');
    if (!hidNo) {
      hidNo = document.createElement('input');
      hidNo.type = 'hidden';
      hidNo.name = 'noPO';
      form.appendChild(hidNo);
    }
    hidNo.value = po.noPO;
    Utils.showToast(`Data PO ${po.noPO} dimuat`);
  },

  receivedQtyMap(po) {
    const map = {};
    const list = DB.get('penerimaan') || [];
    list.forEach(r => {
      if (String(r.poId || '') !== String(po.id) && String(r.noPO || '') !== String(po.noPO || '')) return;
      (r.items || []).forEach(it => {
        const k = String(it.produkId || '');
        if (!k) return;
        map[k] = (map[k] || 0) + (Number(it.kuantitas) || 0);
      });
    });
    return map;
  },

  remainingItems(po) {
    const got = this.receivedQtyMap(po);
    return (po.items || []).map(it => {
      const ordered = Number(it.kuantitas) || 0;
      const received = got[String(it.produkId)] || 0;
      return { ...it, ordered, received, sisa: Math.max(0, ordered - received) };
    });
  },

  /** Load PO into penerimaan (sisa qty saja) */
  async loadPOToPenerimaan(poId) {
    if (!poId) return;
    if (typeof Utils.ensureStockSources === 'function') await Utils.ensureStockSources();
    let po = DB.find('orderPembelian', poId);
    if (!po && typeof DB.fetchRecord === 'function') {
      try { po = await DB.fetchRecord('orderPembelian', poId); } catch (_) {}
    }
    if (!po) {
      Utils.showToast('PO tidak ditemukan di server. Muat ulang atau cek daftar Order Pembelian.', 'error');
      return;
    }
    const form = document.getElementById('modal-body');
    if (!form) return;
    if (po.pemasokId) {
      const sel = form.querySelector('[name="pemasokId"]');
      if (sel) sel.value = po.pemasokId;
    }
    if (po.proyekId) {
      const sel = form.querySelector('[name="proyekId"]');
      if (sel) sel.value = po.proyekId;
    }
    const noPO = form.querySelector('[name="noPO"]');
    if (noPO) noPO.value = po.noPO || '';
    if (po.keterangan) {
      const el = form.querySelector('[name="keterangan"]');
      if (el && !el.value) el.value = `Dari PO ${po.noPO}`;
    }
    const tbody = document.querySelector('#rcv-items tbody');
    if (tbody) tbody.innerHTML = '';
    const remain = this.remainingItems(po);
    const openLines = remain.filter(it => it.sisa > 0);
    if (!openLines.length) {
      Utils.showToast('PO ini sudah diterima penuh', 'error');
      return;
    }
    openLines.forEach(it => {
      Transaksi.addLineItemSimple('rcv', {
        produkId: it.produkId,
        kuantitas: it.sisa,
        unitCost: it.harga,
        harga: it.harga
      });
    });
    let hid = form.querySelector('[name="poId"]');
    if (!hid) {
      hid = document.createElement('input');
      hid.type = 'hidden';
      hid.name = 'poId';
      form.appendChild(hid);
    }
    hid.value = po.id;
    Utils.showToast(`Data PO ${po.noPO} dimuat ke penerimaan`);
  },

  /** Load SO into penjualan */
  async loadSOToPenjualan(soId) {
    if (!soId) return;
    let so = DB.find('suratPesanan', soId);
    if (!so && typeof DB.fetchRecord === 'function') {
      try { so = await DB.fetchRecord('suratPesanan', soId); } catch (_) {}
    }
    if (!so) {
      Utils.showToast('SO tidak ditemukan di server.', 'error');
      return;
    }
    const form = document.getElementById('modal-body');
    if (!form) return;
    if (so.pelangganId) {
      const sel = form.querySelector('[name="pelangganId"]');
      if (sel) sel.value = so.pelangganId;
    }
    if (so.proyekId) {
      const sel = form.querySelector('[name="proyekId"]');
      if (sel) sel.value = so.proyekId;
    }
    if (so.keterangan) {
      const el = form.querySelector('[name="keterangan"]');
      if (el && !el.value) el.value = `Dari SO ${so.noSO}` + (so.keterangan ? ` — ${so.keterangan}` : '');
    }
    if (so.ppnRate != null) {
      const el = document.getElementById('pj-ppn-rate');
      if (el) el.value = so.ppnRate;
    }
    const tbody = document.querySelector('#pj-items tbody');
    if (tbody) tbody.innerHTML = '';
    (so.items || []).forEach(it => Transaksi.addLineItem('pj', it));
    Transaksi.recalcLines('pj');
    let hid = form.querySelector('[name="soId"]');
    if (!hid) {
      hid = document.createElement('input');
      hid.type = 'hidden';
      hid.name = 'soId';
      form.appendChild(hid);
    }
    hid.value = so.id;
    let hidNo = form.querySelector('[name="noSO"]');
    if (!hidNo) {
      hidNo = document.createElement('input');
      hidNo.type = 'hidden';
      hidNo.name = 'noSO';
      form.appendChild(hidNo);
    }
    hidNo.value = so.noSO;
    Utils.showToast(`Data SO ${so.noSO} dimuat`);
  },

  /** Load SO into pengiriman */
  async loadSOToPengiriman(soId) {
    if (!soId) return;
    let so = DB.find('suratPesanan', soId);
    if (!so && typeof DB.fetchRecord === 'function') {
      try { so = await DB.fetchRecord('suratPesanan', soId); } catch (_) {}
    }
    if (!so) {
      Utils.showToast('SO tidak ditemukan di server.', 'error');
      return;
    }
    const form = document.getElementById('modal-body');
    if (!form) return;
    if (so.pelangganId) {
      const sel = form.querySelector('[name="pelangganId"]');
      if (sel) sel.value = so.pelangganId;
    }
    if (so.proyekId) {
      const sel = form.querySelector('[name="proyekId"]');
      if (sel) sel.value = so.proyekId;
    }
    const noSO = form.querySelector('[name="noSO"]');
    if (noSO) noSO.value = so.noSO || '';
    if (so.keterangan) {
      const el = form.querySelector('[name="keterangan"]');
      if (el && !el.value) el.value = `Dari SO ${so.noSO}`;
    }
    const tbody = document.querySelector('#dlv-items tbody');
    if (tbody) tbody.innerHTML = '';
    (so.items || []).forEach(it => {
      Transaksi.addLineItemSimple('dlv', { produkId: it.produkId, kuantitas: it.kuantitas });
    });
    let hid = form.querySelector('[name="soId"]');
    if (!hid) {
      hid = document.createElement('input');
      hid.type = 'hidden';
      hid.name = 'soId';
      form.appendChild(hid);
    }
    hid.value = so.id;
    Utils.showToast(`Data SO ${so.noSO} dimuat ke pengiriman`);
  }
};
window.Order = Order;

