/**
 * Transaksi — Faktur Pembelian
 * Extends global Transaksi
 */
Object.assign(Transaksi, {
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
});
