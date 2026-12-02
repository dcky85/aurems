/**
 * Transaksi — Penerimaan Barang
 * Extends global Transaksi
 */
Object.assign(Transaksi, {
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
});
