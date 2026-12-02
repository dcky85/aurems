/**
 * Laporan — Histori Kas & Bank
 * Extends global Laporan
 */
Object.assign(Laporan, {
  isKasBankCoA(noAkun) {
    const no = String(noAkun || '').trim();
    // 1-10xx = Kas, 1-11xx = Bank (bukan 1-12xx Piutang, 1-13xx Persediaan, dll.)
    return /^1-10\d*/.test(no) || /^1-11\d*/.test(no);
  },

  getKasBankAccounts() {
    const byId = {};
    (DB.get('akun') || []).forEach(a => {
      if (!a || !a.id) return;
      if (Number(a.tingkat) !== 4 && a.tingkat != 4) return;
      if (!this.isKasBankCoA(a.noAkun)) return;
      byId[a.id] = a;
    });
    return Object.values(byId).sort((a, b) =>
      String(a.noAkun || '').localeCompare(String(b.noAkun || ''), undefined, { numeric: true })
    );
  },

  getHistoriKasFilter() {
    const now = new Date();
    const curYear = String(now.getFullYear());
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const accounts = this.getKasBankAccounts();
    let akunId = sessionStorage.getItem('hk_akunId') || '';
    if (!akunId || !accounts.some(a => String(a.id) === String(akunId))) {
      akunId = accounts[0] ? String(accounts[0].id) : '';
    }
    const bulanRaw = sessionStorage.getItem('hk_bulan');
    const bulan = bulanRaw === null ? curMonth : bulanRaw;
    return {
      akunId,
      bulan,
      tahun: sessionStorage.getItem('hk_tahun') || curYear,
      includeDraft: sessionStorage.getItem('hk_includeDraft') === '1'
    };
  },

  applyHistoriKasFilter() {
    const akun = document.getElementById('hk-akun');
    const bulan = document.getElementById('hk-bulan');
    const tahun = document.getElementById('hk-tahun');
    const draft = document.getElementById('hk-include-draft');
    if (akun) sessionStorage.setItem('hk_akunId', akun.value || '');
    if (bulan) sessionStorage.setItem('hk_bulan', bulan.value ?? '');
    if (tahun) sessionStorage.setItem('hk_tahun', tahun.value || '');
    sessionStorage.setItem('hk_includeDraft', draft && draft.checked ? '1' : '0');
    App.navigate('histori-kas');
  },

  /**
   * Histori mutasi rekening kas/bank.
   * Sumber utama: jurnal Posted. Fallback: transaksi kasbank jika belum ada jurnal.
   * Masuk = Debit / penerimaan; Keluar = Kredit / pengeluaran.
   */
  buildKasHistory(opts = {}) {
    const akunId = String(opts.akunId || '');
    const bulan = opts.bulan ?? '';
    const tahun = opts.tahun ?? '';
    const includeDraft = !!opts.includeDraft;
    const akun = akunId ? DB.find('akun', akunId) : null;

    let periodPrefix = '';
    if (tahun && bulan) periodPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;
    else if (tahun) periodPrefix = String(tahun);

    const inPeriod = (tgl) => {
      if (!periodPrefix) return true;
      return String(tgl || '').startsWith(periodPrefix);
    };
    const beforePeriod = (tgl) => {
      if (!periodPrefix) return false;
      const s = String(tgl || '');
      return s && !s.startsWith(periodPrefix) && s < periodPrefix;
    };

    // --- Dari jurnal ---
    let journals = (DB.get('jurnal') || []).slice();
    if (!includeDraft) {
      journals = journals.filter(j => j.status === 'Posted' || j.status === 'Approved');
    }

    const allEntries = [];
    journals.forEach(j => {
      (j.entries || []).forEach(e => {
        if (String(e.akunId) !== akunId) return;
        const debit = Number(e.debit) || 0;
        const kredit = Number(e.kredit) || 0;
        if (!debit && !kredit) return;
        allEntries.push({
          tanggal: j.tanggal || '',
          noJurnal: j.noJurnal || '',
          noTransaksi: j.noTransaksi || '',
          tipe: j.tipeTransaksi || '',
          keterangan: j.keterangan || '',
          status: j.status || '',
          jurnalId: j.id,
          masuk: debit,
          keluar: kredit,
          source: 'jurnal'
        });
      });
    });

    // --- Fallback dari kasbank jika tidak ada entry jurnal untuk akun ini ---
    if (!allEntries.length && akunId) {
      (DB.get('kasbank') || []).forEach(k => {
        if (String(k.akunKasId) !== akunId) return;
        const nilai = Number(k.nilai) || 0;
        if (nilai <= 0) return;
        const isMasuk = ['Penerimaan Kas', 'Penerimaan Piutang'].includes(k.tipe);
        allEntries.push({
          tanggal: k.tanggal || '',
          noJurnal: '(belum dijurnal)',
          noTransaksi: k.noBukti || k.noTransaksi || '',
          tipe: k.tipe || 'Kas/Bank',
          keterangan: k.keterangan || k.catatan || '',
          status: 'KasBank',
          jurnalId: '',
          masuk: isMasuk ? nilai : 0,
          keluar: isMasuk ? 0 : nilai,
          source: 'kasbank',
          kasbankId: k.id
        });
      });
    }

    allEntries.sort((a, b) =>
      String(a.tanggal).localeCompare(String(b.tanggal)) ||
      String(a.noJurnal).localeCompare(String(b.noJurnal)) ||
      String(a.noTransaksi).localeCompare(String(b.noTransaksi))
    );

    let saldoAwal = 0;
    const periodRows = [];
    allEntries.forEach(e => {
      if (!periodPrefix) {
        periodRows.push(e);
      } else if (inPeriod(e.tanggal)) {
        periodRows.push(e);
      } else if (beforePeriod(e.tanggal)) {
        saldoAwal += (e.masuk || 0) - (e.keluar || 0);
      }
    });

    let saldo = saldoAwal;
    let totalMasuk = 0;
    let totalKeluar = 0;
    const rows = periodRows.map(e => {
      saldo += (e.masuk || 0) - (e.keluar || 0);
      totalMasuk += e.masuk || 0;
      totalKeluar += e.keluar || 0;
      let kasbankId = e.kasbankId || '';
      if (!kasbankId && e.noTransaksi) {
        const kb = (DB.get('kasbank') || []).find(k =>
          String(k.noBukti) === String(e.noTransaksi) ||
          String(k.noTransaksi) === String(e.noTransaksi)
        );
        if (kb) kasbankId = kb.id;
      }
      return { ...e, saldo, kasbankId };
    });

    const monthNames = {
      '01': 'Januari', '02': 'Februari', '03': 'Maret', '04': 'April',
      '05': 'Mei', '06': 'Juni', '07': 'Juli', '08': 'Agustus',
      '09': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember'
    };
    const periodeLabel = bulan && tahun
      ? `${monthNames[String(bulan).padStart(2, '0')] || bulan} ${tahun}`
      : (tahun ? `Tahun ${tahun}` : 'Semua periode');

    return {
      akun,
      saldoAwal,
      rows,
      totalMasuk,
      totalKeluar,
      saldoAkhir: saldoAwal + totalMasuk - totalKeluar,
      periodeLabel,
      fromKasbankFallback: allEntries.some(e => e.source === 'kasbank')
    };
  },

  renderHistoriKas(container) {
    try {
      const accounts = this.getKasBankAccounts();
      const f = this.getHistoriKasFilter();
      const now = new Date();
      const curYear = now.getFullYear();
      const years = [];
      for (let y = curYear + 1; y >= curYear - 10; y--) years.push(y);
      const months = [
        { v: '', l: 'Semua bulan' },
        { v: '01', l: 'Januari' }, { v: '02', l: 'Februari' }, { v: '03', l: 'Maret' },
        { v: '04', l: 'April' }, { v: '05', l: 'Mei' }, { v: '06', l: 'Juni' },
        { v: '07', l: 'Juli' }, { v: '08', l: 'Agustus' }, { v: '09', l: 'September' },
        { v: '10', l: 'Oktober' }, { v: '11', l: 'November' }, { v: '12', l: 'Desember' }
      ];

      if (!accounts.length) {
        container.innerHTML = `
          <div class="bg-white rounded-xl border border-gray-200 p-8 text-center max-w-lg mx-auto">
            <div class="w-14 h-14 mx-auto mb-3 rounded-full bg-primary-50 text-primary-600 flex items-center justify-center text-2xl">
              <i class="fas fa-wallet"></i>
            </div>
            <p class="text-gray-800 font-semibold">Belum ada rekening Kas / Bank</p>
            <p class="text-sm text-gray-500 mt-2">Buat akun Kas atau Bank di <strong>Master Data → Daftar Akun</strong> (contoh 1-1000 Kas, 1-1100 Bank), lalu catat transaksi di <strong>Keuangan → Kas &amp; Bank</strong> dan Approve jurnalnya.</p>
            <div class="mt-4 flex flex-wrap gap-2 justify-center">
              <button type="button" onclick="App.navigate('akun')" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm">Daftar Akun</button>
              <button type="button" onclick="App.navigate('kasbank')" class="px-4 py-2 border border-gray-300 rounded-lg text-sm">Kas &amp; Bank</button>
            </div>
          </div>`;
        return;
      }

      const hist = this.buildKasHistory(f);
      const akunLabel = hist.akun
        ? `${hist.akun.noAkun || ''} — ${hist.akun.namaAkun || ''}`
        : '—';

      const bodyRows = hist.rows.map(r => {
        const noJurnalCell = r.jurnalId
          ? `<button type="button" class="text-primary-600 hover:underline font-medium text-left" onclick="Laporan.viewJurnal('${r.jurnalId}')">${Utils.escapeHtml(r.noJurnal)}</button>`
          : `<span class="text-gray-400 text-sm">${Utils.escapeHtml(r.noJurnal || '—')}</span>`;
        return `<tr class="hover:bg-gray-50">
          <td class="whitespace-nowrap">${Utils.formatDate(r.tanggal)}</td>
          <td>${noJurnalCell}</td>
          <td class="text-sm">${Utils.escapeHtml(r.noTransaksi || '—')}</td>
          <td><span class="badge badge-info">${Utils.escapeHtml(r.tipe || '—')}</span></td>
          <td class="text-sm max-w-xs truncate" title="${Utils.escapeHtml(r.keterangan || '')}">${Utils.escapeHtml(r.keterangan || '—')}</td>
          <td class="text-right text-green-700">${r.masuk ? Utils.formatRupiah(r.masuk) : ''}</td>
          <td class="text-right text-red-600">${r.keluar ? Utils.formatRupiah(r.keluar) : ''}</td>
          <td class="text-right font-semibold">${Utils.formatRupiah(r.saldo)}</td>
        </tr>`;
      }).join('') || `<tr><td colspan="8" class="text-center text-gray-400 py-10">Tidak ada mutasi pada periode ini. Coba “Semua bulan”, centang Draft, atau Approve jurnal Kas &amp; Bank.</td></tr>`;

      const fallbackNote = hist.fromKasbankFallback
        ? `<div class="mx-5 mt-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">Menampilkan data dari transaksi Kas &amp; Bank (jurnal Posted belum ada untuk rekening ini). Approve jurnal agar histori resmi dari Buku Besar.</div>`
        : '';

      container.innerHTML = `
        <div class="space-y-4 print-area" id="histori-kas-print">
          <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start no-print">
              <div>
                <h3 class="font-semibold text-gray-900">Histori Kas &amp; Bank</h3>
                <p class="text-xs text-gray-500 mt-1">Mutasi &amp; saldo berjalan · <strong>${Utils.escapeHtml(akunLabel)}</strong> · ${Utils.escapeHtml(hist.periodeLabel)}</p>
              </div>
              <div class="flex flex-wrap items-end gap-2">
                <div>
                  <label class="text-xs text-gray-500 block mb-1">Rekening</label>
                  <select id="hk-akun" class="border rounded-lg px-2 py-1.5 text-sm min-w-[200px]" onchange="Laporan.applyHistoriKasFilter()">
                    ${accounts.map(a => `<option value="${a.id}" ${String(f.akunId) === String(a.id) ? 'selected' : ''}>${Utils.escapeHtml(a.noAkun)} — ${Utils.escapeHtml(a.namaAkun)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="text-xs text-gray-500 block mb-1">Bulan</label>
                  <select id="hk-bulan" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyHistoriKasFilter()">
                    ${months.map(m => `<option value="${m.v}" ${String(f.bulan) === String(m.v) ? 'selected' : ''}>${m.l}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="text-xs text-gray-500 block mb-1">Tahun</label>
                  <select id="hk-tahun" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyHistoriKasFilter()">
                    ${years.map(y => `<option value="${y}" ${String(f.tahun) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
                  </select>
                </div>
                <label class="flex items-center gap-1.5 text-xs text-gray-600 pb-2 cursor-pointer">
                  <input type="checkbox" id="hk-include-draft" ${f.includeDraft ? 'checked' : ''} onchange="Laporan.applyHistoriKasFilter()"> Sertakan Draft
                </label>
                <button type="button" onclick="Laporan.exportHistoriKasExcel()" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm">
                  <i class="fas fa-file-excel"></i> Excel
                </button>
                <button type="button" onclick="window.print()" class="px-3 py-1.5 bg-gray-700 hover:bg-gray-800 text-white rounded-lg text-sm">
                  <i class="fas fa-print"></i> Cetak
                </button>
              </div>
            </div>

            ${fallbackNote}

            <div class="px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border-b">
              <div class="bg-gray-50 rounded-lg p-3">
                <p class="text-xs text-gray-500">Saldo Awal</p>
                <p class="font-semibold text-gray-800">${Utils.formatRupiah(hist.saldoAwal)}</p>
              </div>
              <div class="bg-green-50 rounded-lg p-3">
                <p class="text-xs text-green-700">Total Masuk</p>
                <p class="font-semibold text-green-800">${Utils.formatRupiah(hist.totalMasuk)}</p>
              </div>
              <div class="bg-red-50 rounded-lg p-3">
                <p class="text-xs text-red-600">Total Keluar</p>
                <p class="font-semibold text-red-700">${Utils.formatRupiah(hist.totalKeluar)}</p>
              </div>
              <div class="bg-primary-50 rounded-lg p-3">
                <p class="text-xs text-primary-700">Saldo Akhir</p>
                <p class="font-bold text-primary-900 text-lg">${Utils.formatRupiah(hist.saldoAkhir)}</p>
              </div>
            </div>

            <div class="px-5 py-2 hidden print-only">
              <h2 class="text-lg font-bold">Histori Kas &amp; Bank</h2>
              <p class="text-sm">${Utils.escapeHtml(akunLabel)} · ${Utils.escapeHtml(hist.periodeLabel)}</p>
            </div>

            <div class="overflow-x-auto">
              <table class="data-table w-full">
                <thead>
                  <tr>
                    <th class="text-left">Tanggal</th>
                    <th class="text-left">No. Jurnal</th>
                    <th class="text-left">No. Transaksi</th>
                    <th class="text-left">Tipe</th>
                    <th class="text-left">Keterangan</th>
                    <th class="text-right">Masuk</th>
                    <th class="text-right">Keluar</th>
                    <th class="text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody>${bodyRows}</tbody>
                <tfoot>
                  <tr class="border-t-2 font-bold bg-gray-50">
                    <td colspan="5" class="p-2 text-right">Total periode</td>
                    <td class="p-2 text-right text-green-700">${Utils.formatRupiah(hist.totalMasuk)}</td>
                    <td class="p-2 text-right text-red-600">${Utils.formatRupiah(hist.totalKeluar)}</td>
                    <td class="p-2 text-right">${Utils.formatRupiah(hist.saldoAkhir)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p class="px-5 py-2 text-xs text-gray-400 no-print">${hist.rows.length} baris · Sumber: ${hist.fromKasbankFallback ? 'Kas &amp; Bank (fallback)' : 'Jurnal Posted'} · Klik No. Jurnal untuk detail</p>
          </div>
        </div>`;
    } catch (err) {
      console.error('renderHistoriKas', err);
      container.innerHTML = `<div class="bg-red-50 text-red-700 p-4 rounded-lg border border-red-200">
        <p class="font-semibold">Gagal memuat Histori Kas &amp; Bank</p>
        <p class="text-sm mt-1">${Utils.escapeHtml(err.message || String(err))}</p>
      </div>`;
    }
  },

  exportHistoriKasExcel() {
    const f = this.getHistoriKasFilter();
    const hist = this.buildKasHistory(f);
    if (!hist.akun) {
      Utils.showToast('Pilih rekening terlebih dahulu', 'error');
      return;
    }
    const esc = (v) => {
      const s = v == null ? '' : String(v);
      if (/[;"\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    const lines = [];
    lines.push(`Akun;${esc((hist.akun.noAkun || '') + ' ' + (hist.akun.namaAkun || ''))}`);
    lines.push(`Periode;${esc(hist.periodeLabel)}`);
    lines.push(`Saldo Awal;${hist.saldoAwal}`);
    lines.push('');
    lines.push('Tanggal;No Jurnal;No Transaksi;Tipe;Keterangan;Masuk;Keluar;Saldo');
    hist.rows.forEach(r => {
      lines.push([
        esc(r.tanggal), esc(r.noJurnal), esc(r.noTransaksi), esc(r.tipe),
        esc(r.keterangan), r.masuk || 0, r.keluar || 0, r.saldo
      ].join(';'));
    });
    lines.push(['TOTAL', '', '', '', '', hist.totalMasuk, hist.totalKeluar, hist.saldoAkhir].join(';'));
    const bom = '\uFEFF';
    const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const tag = String(hist.akun.noAkun || 'kas').replace(/[^\w\-]+/g, '_') + '_' + (f.tahun || '') + (f.bulan ? '-' + f.bulan : '');
    a.download = `histori_kas_${tag}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    Utils.showToast('Histori Kas & Bank diexport');
  }
});
