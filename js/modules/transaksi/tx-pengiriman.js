/**
 * Transaksi — Pengiriman Barang
 * Extends global Transaksi
 */
Object.assign(Transaksi, {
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
});
