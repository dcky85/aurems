/**
 * Laporan — Persediaan & penyesuaian stok
 * Extends global Laporan
 */
Object.assign(Laporan, {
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
});
