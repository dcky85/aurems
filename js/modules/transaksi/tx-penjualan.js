/**
 * Transaksi — Faktur Penjualan
 * Extends global Transaksi
 */
Object.assign(Transaksi, {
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
});
