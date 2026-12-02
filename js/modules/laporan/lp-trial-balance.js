/**
 * Laporan — Trial Balance builders & render
 * Extends global Laporan
 */
Object.assign(Laporan, {
  getTBFilter() {
    const now = new Date();
    const curYear = String(now.getFullYear());
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    return {
      bulan: sessionStorage.getItem('tb_bulan') ?? curMonth,
      tahun: sessionStorage.getItem('tb_tahun') || curYear,
      showZero: sessionStorage.getItem('tb_showZero') === '1',
      includeDraft: sessionStorage.getItem('tb_includeDraft') === '1',
      // saldo = kumulatif s/d akhir periode (default); mutasi = hanya dalam periode
      mode: sessionStorage.getItem('tb_mode') || 'saldo'
    };
  },

  applyTBFilter() {
    const bulan = document.getElementById('tb-bulan')?.value ?? '';
    const tahun = document.getElementById('tb-tahun')?.value || '';
    const showZero = document.getElementById('tb-show-zero')?.checked ? '1' : '0';
    const includeDraft = document.getElementById('tb-include-draft')?.checked ? '1' : '0';
    const mode = document.getElementById('tb-mode')?.value || 'saldo';
    sessionStorage.setItem('tb_bulan', bulan);
    sessionStorage.setItem('tb_tahun', tahun);
    sessionStorage.setItem('tb_showZero', showZero);
    sessionStorage.setItem('tb_includeDraft', includeDraft);
    sessionStorage.setItem('tb_mode', mode);
    const branch_id = document.getElementById('tb-branch')?.value || '';
    sessionStorage.setItem('tb_branch_id', branch_id);
    App.navigate('trial-balance');
  },

  /** Akhir periode filter: YYYY-MM-DD */
  getPeriodEnd(bulan, tahun) {
    if (tahun && bulan) {
      const y = Number(tahun), m = Number(bulan);
      const last = new Date(y, m, 0).getDate();
      return `${tahun}-${String(bulan).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
    }
    if (tahun) return `${tahun}-12-31`;
    return '9999-12-31';
  },

  getPeriodStart(bulan, tahun) {
    if (tahun && bulan) return `${tahun}-${String(bulan).padStart(2, '0')}-01`;
    if (tahun) return `${tahun}-01-01`;
    return '';
  },

  /**
   * Engine Trial Balance dari jurnal Posted (opsional Draft)
   * Mode: mutasi dalam periode (bulan/tahun atau semua tahun)
   */
  buildTrialBalance(opts = {}) {
    const bulan = opts.bulan ?? '';
    const tahun = opts.tahun ?? '';
    const showZero = !!opts.showZero;
    const includeDraft = !!opts.includeDraft;
    const mode = opts.mode || 'saldo'; // 'saldo' | 'mutasi'

    let journals = (DB.get('jurnal') || []).slice();
    if (!includeDraft) {
      journals = journals.filter(j => j.status === 'Posted' || j.status === 'Approved');
    } else {
      journals = journals.filter(j => ['Posted', 'Approved', 'Draft'].includes(j.status) || !j.status);
    }
    if (opts.branch_id || this.lockedBranchId()) {
      journals = this.filterJournalsByBranch(journals, opts.branch_id || this.lockedBranchId());
    }

    const periodEnd = this.getPeriodEnd(bulan, tahun);
    const periodStart = this.getPeriodStart(bulan, tahun);

    if (mode === 'mutasi') {
      // Hanya mutasi dalam periode (tahun/bulan)
      if (tahun) {
        journals = journals.filter(j => String(j.tanggal || '').startsWith(String(tahun)));
      }
      if (bulan && tahun) {
        journals = journals.filter(j => String(j.tanggal || '').startsWith(`${tahun}-${String(bulan).padStart(2, '0')}`));
      } else if (bulan) {
        const y = tahun || new Date().getFullYear();
        journals = journals.filter(j => String(j.tanggal || '').startsWith(`${y}-${String(bulan).padStart(2, '0')}`));
      }
      // Jurnal penutup men-nol-kan akun 4 & 5 — jangan ikut di mutasi Laba Rugi / TB mutasi
      // (kecuali opts.includeClosing === true)
      if (!opts.includeClosing) {
        journals = journals.filter(j =>
          j.tipeTransaksi !== 'Penutupan Buku' && !j.isClosing
        );
      }
    } else {
      // Mode SALDO: semua jurnal s/d akhir periode (termasuk penutup → Laba Ditahan)
      journals = journals.filter(j => String(j.tanggal || '') <= periodEnd);
    }

    // Deteksi jurnal tidak balance
    const unbalanced = [];
    journals.forEach(j => {
      const d = (j.entries || []).reduce((s, e) => s + (Number(e.debit) || 0), 0);
      const k = (j.entries || []).reduce((s, e) => s + (Number(e.kredit) || 0), 0);
      if (Math.round(d) !== Math.round(k)) {
        unbalanced.push({ noJurnal: j.noJurnal, selisih: d - k });
      }
    });

    const map = {}; // key noAkun or akunId
    journals.forEach(j => {
      (j.entries || []).forEach(e => {
        const akun = e.akunId ? DB.find('akun', e.akunId) : null;
        const noAkun = e.noAkun || akun?.noAkun || '';
        const namaAkun = e.namaAkun || akun?.namaAkun || '(Tanpa nama)';
        const key = e.akunId ? String(e.akunId) : (noAkun || namaAkun);
        if (!map[key]) {
          map[key] = {
            akunId: e.akunId || '',
            noAkun,
            namaAkun,
            saldoNormal: akun?.saldoNormal || 'Debit',
            debit: 0,
            kredit: 0
          };
        }
        map[key].debit += Number(e.debit) || 0;
        map[key].kredit += Number(e.kredit) || 0;
        // refresh nama dari master jika ada
        if (akun) {
          map[key].noAkun = akun.noAkun || map[key].noAkun;
          map[key].namaAkun = akun.namaAkun || map[key].namaAkun;
          map[key].saldoNormal = akun.saldoNormal || map[key].saldoNormal;
        }
      });
    });

    let rows = Object.values(map).map(r => {
      const debit = Math.round(r.debit);
      const kredit = Math.round(r.kredit);
      let saldoDebit = 0, saldoKredit = 0;
      if (r.saldoNormal === 'Kredit') {
        const s = kredit - debit;
        if (s >= 0) saldoKredit = s; else saldoDebit = Math.abs(s);
      } else {
        const s = debit - kredit;
        if (s >= 0) saldoDebit = s; else saldoKredit = Math.abs(s);
      }
      return { ...r, debit, kredit, saldoDebit, saldoKredit };
    });

    rows.sort((a, b) => String(a.noAkun).localeCompare(String(b.noAkun), undefined, { numeric: true }));

    if (!showZero) {
      rows = rows.filter(r => r.debit !== 0 || r.kredit !== 0);
    }

    const totals = {
      debit: rows.reduce((s, r) => s + r.debit, 0),
      kredit: rows.reduce((s, r) => s + r.kredit, 0),
      saldoDebit: rows.reduce((s, r) => s + r.saldoDebit, 0),
      saldoKredit: rows.reduce((s, r) => s + r.saldoKredit, 0)
    };
    totals.selisihMutasi = totals.debit - totals.kredit;
    totals.selisihSaldo = totals.saldoDebit - totals.saldoKredit;
    totals.balanced = Math.round(totals.debit) === Math.round(totals.kredit);
    totals.saldoBalanced = Math.round(totals.saldoDebit) === Math.round(totals.saldoKredit);

    return {
      rows,
      totals,
      unbalanced,
      journalCount: journals.length,
      periodeLabel: (bulan && tahun ? `${bulan}/${tahun}` : (tahun ? `Tahun ${tahun}` : 'Semua periode')) + (mode === 'saldo' ? ' (saldo kumulatif)' : ' (mutasi saja)')
    };
  },

  /** Klasifikasi prefix akun */
  accountClass(noAkun) {
    const n = String(noAkun || '');
    if (n.startsWith('1')) return 'aset';
    if (n.startsWith('2')) return 'kewajiban';
    if (n.startsWith('3')) return 'ekuitas';
    if (n.startsWith('4')) return 'pendapatan';
    if (n.startsWith('5')) return 'beban';
    return 'lain';
  },

  /** Saldo nominal akun (positif sesuai sifat) dari baris TB */
  rowSaldoNominal(r) {
    // nilai "alamiah": aset/beban positif di debit; kewajiban/ekuitas/pendapatan positif di kredit
    const cls = this.accountClass(r.noAkun);
    if (cls === 'aset' || cls === 'beban') {
      return (r.saldoDebit || 0) - (r.saldoKredit || 0);
    }
    return (r.saldoKredit || 0) - (r.saldoDebit || 0);
  },

  buildLabaRugiFromTB(rows) {
    const pendapatan = [];
    const beban = [];
    rows.forEach(r => {
      const cls = this.accountClass(r.noAkun);
      const nominal = this.rowSaldoNominal(r);
      if (cls === 'pendapatan' && nominal !== 0) {
        pendapatan.push({ ...r, nominal });
      } else if (cls === 'beban' && nominal !== 0) {
        beban.push({ ...r, nominal });
      }
    });
    // HPP terpisah jika no 5-1000
    const hpp = beban.filter(r => String(r.noAkun).startsWith('5-1') || (r.namaAkun || '').toLowerCase().includes('harga pokok'));
    const bebanLain = beban.filter(r => !hpp.includes(r));
    const totalPendapatan = pendapatan.reduce((s, r) => s + r.nominal, 0);
    const totalHpp = hpp.reduce((s, r) => s + r.nominal, 0);
    const totalBebanLain = bebanLain.reduce((s, r) => s + r.nominal, 0);
    const labaKotor = totalPendapatan - totalHpp;
    const labaBersih = labaKotor - totalBebanLain;
    return {
      pendapatan, hpp, bebanLain,
      totalPendapatan, totalHpp, totalBebanLain, labaKotor, labaBersih
    };
  },

  buildNeracaFromTB(rows, labaBersih) {
    const aset = [];
    const kewajiban = [];
    const ekuitas = [];
    rows.forEach(r => {
      const cls = this.accountClass(r.noAkun);
      const nominal = this.rowSaldoNominal(r);
      if (nominal === 0) return;
      if (cls === 'aset') aset.push({ ...r, nominal });
      else if (cls === 'kewajiban') kewajiban.push({ ...r, nominal });
      else if (cls === 'ekuitas') ekuitas.push({ ...r, nominal });
    });
    const totalAset = aset.reduce((s, r) => s + r.nominal, 0);
    const totalKewajiban = kewajiban.reduce((s, r) => s + r.nominal, 0);
    const totalEkuitasAkun = ekuitas.reduce((s, r) => s + r.nominal, 0);
    const totalEkuitas = totalEkuitasAkun + (labaBersih || 0);
    const totalPasiva = totalKewajiban + totalEkuitas;
    const selisih = totalAset - totalPasiva;
    return {
      aset, kewajiban, ekuitas,
      totalAset, totalKewajiban, totalEkuitasAkun, labaBersih: labaBersih || 0,
      totalEkuitas, totalPasiva, selisih,
      balanced: Math.round(totalAset) === Math.round(totalPasiva)
    };
  },

  async renderTrialBalance(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    if (typeof CabangModule !== 'undefined' && CabangModule.load) {
      try { await CabangModule.load(); } catch (_) {}
    }
    const f = this.getTBFilter();
    const now = new Date();
    const curYear = now.getFullYear();
    const years = [];
    for (let y = curYear; y >= curYear - 10; y--) years.push(y);
    const months = [
      { v: '', l: 'Semua bulan' },
      { v: '01', l: 'Januari' }, { v: '02', l: 'Februari' }, { v: '03', l: 'Maret' },
      { v: '04', l: 'April' }, { v: '05', l: 'Mei' }, { v: '06', l: 'Juni' },
      { v: '07', l: 'Juli' }, { v: '08', l: 'Agustus' }, { v: '09', l: 'September' },
      { v: '10', l: 'Oktober' }, { v: '11', l: 'November' }, { v: '12', l: 'Desember' }
    ];

    const [tb, tbMutasi] = await Promise.all([
      this.fetchTrialBalance(f),
      this.fetchTrialBalance({ ...f, mode: 'mutasi', showZero: true })
    ]);
    const { rows, totals, unbalanced, journalCount, periodeLabel } = tb;
    const lr = this.buildLabaRugiFromTB(tbMutasi.rows);
    // Neraca = saldo kumulatif (aset/kewajiban/ekuitas) + laba rugi periode
    const neraca = this.buildNeracaFromTB(rows, lr.labaBersih);

    const balanceBadge = totals.balanced
      ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800"><i class="fas fa-check-circle"></i> TB Balance</span>`
      : `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800"><i class="fas fa-exclamation-triangle"></i> TB tidak balance (selisih ${Utils.formatRupiah(Math.abs(totals.selisihMutasi))})</span>`;

    const neracaBadge = neraca.balanced
      ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800"><i class="fas fa-check-circle"></i> Neraca Balance</span>`
      : `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800"><i class="fas fa-info-circle"></i> Selisih neraca ${Utils.formatRupiah(Math.abs(neraca.selisih))}</span>`;

    const bodyRows = rows.map(r => `
      <tr>
        <td class="font-mono text-sm">${Utils.escapeHtml(r.noAkun)}</td>
        <td>${Utils.escapeHtml(r.namaAkun)}</td>
        <td class="text-right">${r.debit ? Utils.formatRupiah(r.debit) : ''}</td>
        <td class="text-right">${r.kredit ? Utils.formatRupiah(r.kredit) : ''}</td>
        <td class="text-right text-gray-500">${r.saldoDebit ? Utils.formatRupiah(r.saldoDebit) : ''}</td>
        <td class="text-right text-gray-500">${r.saldoKredit ? Utils.formatRupiah(r.saldoKredit) : ''}</td>
      </tr>
    `).join('') || `<tr><td colspan="6" class="text-center text-gray-400 py-10">Tidak ada mutasi jurnal ${f.includeDraft ? '' : 'Posted '}pada periode ini</td></tr>`;

    const warnHtml = unbalanced.length ? `
      <div class="mx-5 mb-3 px-4 py-2 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
        <i class="fas fa-exclamation-circle mr-1"></i>
        ${unbalanced.length} jurnal tidak balance:
        ${unbalanced.slice(0, 5).map(u => Utils.escapeHtml(u.noJurnal)).join(', ')}${unbalanced.length > 5 ? '…' : ''}
      </div>` : '';

    const lrRow = (label, val, bold = false, color = '') => `
      <tr class="${bold ? 'font-semibold' : ''}">
        <td class="py-1.5 ${bold ? '' : 'pl-4'}">${label}</td>
        <td class="py-1.5 text-right ${color}">${Utils.formatRupiah(val)}</td>
      </tr>`;

    const lrPendapatan = lr.pendapatan.map(r => lrRow(Utils.escapeHtml(r.noAkun + ' ' + r.namaAkun), r.nominal)).join('');
    const lrHpp = lr.hpp.map(r => lrRow(Utils.escapeHtml(r.noAkun + ' ' + r.namaAkun), r.nominal)).join('');
    const lrBeban = lr.bebanLain.map(r => lrRow(Utils.escapeHtml(r.noAkun + ' ' + r.namaAkun), r.nominal)).join('');

    const nrRows = (list) => list.map(r => `
      <tr>
        <td class="py-1 pl-3 text-sm">${Utils.escapeHtml(r.noAkun)} ${Utils.escapeHtml(r.namaAkun)}</td>
        <td class="py-1 text-right text-sm">${Utils.formatRupiah(r.nominal)}</td>
      </tr>`).join('') || `<tr><td colspan="2" class="text-gray-400 text-sm py-2 pl-3">—</td></tr>`;

    container.innerHTML = `
      <div class="space-y-6 print-area" id="trial-balance-print">
        <!-- TRIAL BALANCE -->
        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start no-print">
            <div>
              <h3 class="font-semibold">Trial Balance (Neraca Saldo)</h3>
              <p class="text-xs text-gray-500 mt-1">Periode: <strong>${Utils.escapeHtml(periodeLabel)}</strong> · Mode <em>Saldo kumulatif</em> membawa Modal/Aset dari tahun sebelumnya</p>
            </div>
            <div class="flex flex-wrap items-end gap-2">
              <div>
                <label class="text-xs text-gray-500 block mb-1">Bulan</label>
                <select id="tb-bulan" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyTBFilter()">
                  ${months.map(m => `<option value="${m.v}" ${f.bulan === m.v ? 'selected' : ''}>${m.l}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Tahun</label>
                <select id="tb-tahun" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyTBFilter()">
                  ${years.map(y => `<option value="${y}" ${String(f.tahun) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Cabang</label>
                <select id="tb-branch" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyTBFilter()">
                  ${this.getBranchOptionsHtml(f.branch_id)}
                </select>
              </div>
              <label class="flex items-center gap-1.5 text-xs text-gray-600 pb-2 cursor-pointer">
                <input type="checkbox" id="tb-show-zero" ${f.showZero ? 'checked' : ''} onchange="Laporan.applyTBFilter()"> Saldo 0
              </label>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Mode</label>
                <select id="tb-mode" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyTBFilter()">
                  <option value="saldo" ${f.mode !== 'mutasi' ? 'selected' : ''}>Saldo kumulatif</option>
                  <option value="mutasi" ${f.mode === 'mutasi' ? 'selected' : ''}>Mutasi periode saja</option>
                </select>
              </div>
              <label class="flex items-center gap-1.5 text-xs text-gray-600 pb-2 cursor-pointer">
                <input type="checkbox" id="tb-include-draft" ${f.includeDraft ? 'checked' : ''} onchange="Laporan.applyTBFilter()"> Sertakan Draft
              </label>
              <button onclick="Laporan.exportTrialBalanceExcel()" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm">
                <i class="fas fa-file-excel"></i> Excel
              </button>
              <button onclick="window.print()" class="px-3 py-1.5 bg-gray-700 hover:bg-gray-800 text-white rounded-lg text-sm">
                <i class="fas fa-print"></i> Cetak
              </button>
            </div>
          </div>

          <div class="px-5 py-3 bg-gray-50 border-b flex flex-wrap gap-4 items-center text-sm no-print">
            <span>${journalCount} jurnal · ${tb.source === 'server' ? 'server' : 'cache lokal'}</span>
            <span>${rows.length} akun</span>
            ${balanceBadge}
            ${neracaBadge}
          </div>
          ${warnHtml}

          <div class="px-5 py-3 hidden print-only">
            <h2 class="text-lg font-bold">Trial Balance + Laba Rugi & Neraca Sementara</h2>
            <p class="text-sm">Periode: ${Utils.escapeHtml(periodeLabel)}</p>
          </div>

          <div class="overflow-x-auto">
            <table class="data-table w-full">
              <thead>
                <tr>
                  <th class="text-left">No. Akun</th>
                  <th class="text-left">Nama Akun</th>
                  <th class="text-right">Debit</th>
                  <th class="text-right">Kredit</th>
                  <th class="text-right">Saldo Debit</th>
                  <th class="text-right">Saldo Kredit</th>
                </tr>
              </thead>
              <tbody>${bodyRows}</tbody>
              <tfoot>
                <tr class="border-t-2 font-bold bg-gray-50">
                  <td colspan="2" class="p-2 text-right">TOTAL</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(totals.debit)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(totals.kredit)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(totals.saldoDebit)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(totals.saldoKredit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <!-- LABA RUGI & NERACA SEMENTARA -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- LABA RUGI -->
          <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div class="px-5 py-3 border-b bg-primary-50">
              <h3 class="font-semibold text-primary-900">Laba Rugi Sementara</h3>
              <p class="text-xs text-primary-700 mt-0.5">Akun 4-xxxx (Pendapatan) & 5-xxxx (Beban) · Periode ${Utils.escapeHtml(periodeLabel)}</p>
            </div>
            <div class="p-5">
              <table class="w-full text-sm">
                <tbody>
                  <tr class="font-semibold text-gray-700"><td colspan="2" class="pb-1">Pendapatan</td></tr>
                  ${lrPendapatan || '<tr><td class="pl-4 text-gray-400" colspan="2">Tidak ada</td></tr>'}
                  ${lrRow('Total Pendapatan', lr.totalPendapatan, true)}
                  <tr><td colspan="2" class="pt-3 font-semibold text-gray-700">Harga Pokok Penjualan</td></tr>
                  ${lrHpp || '<tr><td class="pl-4 text-gray-400" colspan="2">Tidak ada</td></tr>'}
                  ${lrRow('Total HPP', lr.totalHpp, true)}
                  ${lrRow('Laba Kotor', lr.labaKotor, true, lr.labaKotor >= 0 ? 'text-green-700' : 'text-red-600')}
                  <tr><td colspan="2" class="pt-3 font-semibold text-gray-700">Beban Operasional & Lainnya</td></tr>
                  ${lrBeban || '<tr><td class="pl-4 text-gray-400" colspan="2">Tidak ada</td></tr>'}
                  ${lrRow('Total Beban', lr.totalBebanLain, true)}
                  <tr class="border-t-2">
                    <td class="pt-3 font-bold text-base">Laba (Rugi) Bersih</td>
                    <td class="pt-3 text-right font-bold text-base ${lr.labaBersih >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(lr.labaBersih)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- NERACA -->
          <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div class="px-5 py-3 border-b bg-slate-50">
              <h3 class="font-semibold text-slate-900">Neraca Sementara</h3>
              <p class="text-xs text-slate-600 mt-0.5">Aset = Kewajiban + Ekuitas + Laba/Rugi berjalan</p>
            </div>
            <div class="p-5 grid grid-cols-1 gap-4 text-sm">
              <div>
                <p class="font-semibold text-gray-700 mb-1">Aset</p>
                <table class="w-full">${nrRows(neraca.aset)}
                  <tr class="font-semibold border-t"><td class="py-1.5">Total Aset</td><td class="py-1.5 text-right">${Utils.formatRupiah(neraca.totalAset)}</td></tr>
                </table>
              </div>
              <div>
                <p class="font-semibold text-gray-700 mb-1">Kewajiban</p>
                <table class="w-full">${nrRows(neraca.kewajiban)}
                  <tr class="font-semibold border-t"><td class="py-1.5">Total Kewajiban</td><td class="py-1.5 text-right">${Utils.formatRupiah(neraca.totalKewajiban)}</td></tr>
                </table>
              </div>
              <div>
                <p class="font-semibold text-gray-700 mb-1">Ekuitas</p>
                <table class="w-full">
                  ${nrRows(neraca.ekuitas)}
                  <tr>
                    <td class="py-1 pl-3 text-sm">Laba (Rugi) Periode Berjalan</td>
                    <td class="py-1 text-right text-sm ${neraca.labaBersih >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(neraca.labaBersih)}</td>
                  </tr>
                  <tr class="font-semibold border-t"><td class="py-1.5">Total Ekuitas</td><td class="py-1.5 text-right">${Utils.formatRupiah(neraca.totalEkuitas)}</td></tr>
                </table>
              </div>
              <div class="border-t-2 pt-3 flex justify-between items-center">
                <div>
                  <p class="font-bold">Total Kewajiban + Ekuitas</p>
                  <p class="text-xs text-gray-500">Harus sama dengan Total Aset</p>
                </div>
                <p class="font-bold text-lg">${Utils.formatRupiah(neraca.totalPasiva)}</p>
              </div>
              ${!neraca.balanced ? `<p class="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">Selisih ${Utils.formatRupiah(Math.abs(neraca.selisih))} — cek jurnal tidak balance, klasifikasi akun, atau periode filter.</p>` : `<p class="text-xs text-green-700 bg-green-50 rounded-lg px-3 py-2"><i class="fas fa-check-circle"></i> Neraca sementara seimbang.</p>`}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  exportTrialBalanceExcel() {
    const f = this.getTBFilter();
    const tb = this.buildTrialBalance(f);
    if (!tb.rows.length) {
      Utils.showToast('Tidak ada data untuk diexport', 'error');
      return;
    }
    const esc = (v) => {
      const s = v == null ? '' : String(v);
      if (/[;"\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    const lines = ['No Akun;Nama Akun;Debit;Kredit;Saldo Debit;Saldo Kredit'];
    tb.rows.forEach(r => {
      lines.push([
        esc(r.noAkun), esc(r.namaAkun),
        r.debit, r.kredit, r.saldoDebit, r.saldoKredit
      ].join(';'));
    });
    lines.push(['TOTAL', '', tb.totals.debit, tb.totals.kredit, tb.totals.saldoDebit, tb.totals.saldoKredit].join(';'));

    const bom = '\uFEFF';
    const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const tag = (f.tahun || '') + (f.bulan ? '-' + f.bulan : '');
    a.download = `trial_balance_${tag || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    Utils.showToast('Trial Balance diexport');
  },



  // ========== HISTORI KAS & BANK ==========
  /** Hanya CoA Kas/Bank: no akun 1-10xx (Kas) atau 1-11xx (Bank) */
});
