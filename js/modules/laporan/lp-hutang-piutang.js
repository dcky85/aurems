/**
 * Laporan — Hutang & Piutang
 * Extends global Laporan
 */
Object.assign(Laporan, {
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
});
