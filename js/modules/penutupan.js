/**
 * Modul Penutupan Buku (Year-end closing)
 */
const Penutupan = {
  render(container) {
    try {
      this.renderPage(container);
    } catch (err) {
      console.error(err);
      container.innerHTML = `<div class="bg-red-50 text-red-700 p-4 rounded-lg">Error: ${Utils.escapeHtml(err.message)}</div>`;
    }
  },

  getSelectedYear() {
    const now = new Date();
    return sessionStorage.getItem('pb_tahun') || String(now.getFullYear() - 1);
  },

  setYear(y) {
    sessionStorage.setItem('pb_tahun', String(y));
    App.navigate('penutupan-buku');
  },

  /**
   * Urutan Ekuitas: 3-1000 Modal Disetor → 3-1100 Ikhtisar → 3-1200 Laba Ditahan
   */
  ensureClosingAccounts() {
    try {
      const data = DB.load();
      if (typeof DB.ensureEquityAccounts === 'function') {
        DB.ensureEquityAccounts(data);
        DB.save(data);
      }
    } catch (e) { console.warn(e); }

    const findByNo = (no) => (DB.get('akun') || []).find(a => String(a.noAkun) === no);

    let ikhtisar = findByNo('3-1100');
    if (!ikhtisar) {
      ikhtisar = {
        id: DB.nextId('akun'),
        noAkun: '3-1100',
        namaAkun: 'Ikhtisar Laba Rugi',
        tingkat: 4,
        saldoNormal: 'Kredit',
        system: true
      };
      DB.add('akun', ikhtisar);
    }
    let labaDitahan = findByNo('3-1200');
    if (!labaDitahan) {
      labaDitahan = {
        id: DB.nextId('akun'),
        noAkun: '3-1200',
        namaAkun: 'Laba Ditahan',
        tingkat: 4,
        saldoNormal: 'Kredit',
        system: true
      };
      DB.add('akun', labaDitahan);
    }
    if (!findByNo('3-1000')) {
      DB.add('akun', {
        id: DB.nextId('akun'),
        noAkun: '3-1000',
        namaAkun: 'Modal Disetor',
        tingkat: 4,
        saldoNormal: 'Kredit',
        system: true
      });
    }
    return {
      ikhtisar: DB.find('akun', ikhtisar.id),
      labaDitahan: DB.find('akun', labaDitahan.id)
    };
  },

  isYearClosed(tahun) {
    return (DB.get('periodeBuku') || []).some(
      p => String(p.tahun) === String(tahun) && p.status === 'Closed'
    );
  },

  getClosedRecord(tahun) {
    return (DB.get('periodeBuku') || []).find(
      p => String(p.tahun) === String(tahun) && p.status === 'Closed'
    );
  },

  /** Apakah tanggal transaksi berada di tahun yang dikunci */
  isDateLocked(tanggal) {
    if (!tanggal) return false;
    const y = String(tanggal).slice(0, 4);
    return this.isYearClosed(y);
  },

  getPostedJournalsInYear(tahun) {
    return (DB.get('jurnal') || []).filter(j =>
      (j.status === 'Posted' || j.status === 'Approved') &&
      String(j.tanggal || '').startsWith(String(tahun)) &&
      j.tipeTransaksi !== 'Penutupan Buku'
    );
  },

  getDraftsInYear(tahun) {
    return (DB.get('jurnal') || []).filter(j =>
      j.status === 'Draft' &&
      String(j.tanggal || '').startsWith(String(tahun))
    );
  },

  /** Mutasi nominal akun 4/5 dalam tahun (sesuai sifat) */
  buildYearPL(tahun) {
    const journals = this.getPostedJournalsInYear(tahun);
    const map = {};
    journals.forEach(j => {
      (j.entries || []).forEach(e => {
        const akun = e.akunId ? DB.find('akun', e.akunId) : null;
        const no = e.noAkun || akun?.noAkun || '';
        if (!no.startsWith('4') && !no.startsWith('5')) return;
        const key = e.akunId || no;
        if (!map[key]) {
          map[key] = {
            akunId: e.akunId || (akun && akun.id) || '',
            noAkun: no,
            namaAkun: e.namaAkun || akun?.namaAkun || '',
            saldoNormal: akun?.saldoNormal || (no.startsWith('4') ? 'Kredit' : 'Debit'),
            debit: 0,
            kredit: 0
          };
        }
        map[key].debit += Number(e.debit) || 0;
        map[key].kredit += Number(e.kredit) || 0;
      });
    });

    const pendapatan = [];
    const beban = [];
    Object.values(map).forEach(r => {
      let nominal = 0;
      if (r.saldoNormal === 'Kredit') {
        nominal = r.kredit - r.debit;
      } else {
        nominal = r.debit - r.kredit;
      }
      if (Math.round(nominal) === 0) return;
      const row = { ...r, nominal: Math.round(nominal) };
      if (String(r.noAkun).startsWith('4')) pendapatan.push(row);
      else beban.push(row);
    });

    pendapatan.sort((a, b) => String(a.noAkun).localeCompare(String(b.noAkun)));
    beban.sort((a, b) => String(a.noAkun).localeCompare(String(b.noAkun)));

    const totalPendapatan = pendapatan.reduce((s, r) => s + r.nominal, 0);
    const totalBeban = beban.reduce((s, r) => s + r.nominal, 0);
    const labaBersih = totalPendapatan - totalBeban;

    return { pendapatan, beban, totalPendapatan, totalBeban, labaBersih };
  },

  validateYear(tahun) {
    const errors = [];
    const warnings = [];
    if (this.isYearClosed(tahun)) {
      errors.push(`Tahun ${tahun} sudah ditutup.`);
    }
    const drafts = this.getDraftsInYear(tahun);
    if (drafts.length) {
      errors.push(`Masih ada ${drafts.length} jurnal Draft di tahun ${tahun}. Approve/Posting atau hapus dulu.`);
    }
    const journals = this.getPostedJournalsInYear(tahun);
    if (!journals.length) {
      warnings.push(`Tidak ada jurnal Posted (non-penutupan) di tahun ${tahun}.`);
    }
    // Cek balance tiap jurnal
    const unbalanced = [];
    journals.forEach(j => {
      const d = (j.entries || []).reduce((s, e) => s + (Number(e.debit) || 0), 0);
      const k = (j.entries || []).reduce((s, e) => s + (Number(e.kredit) || 0), 0);
      if (Math.round(d) !== Math.round(k)) unbalanced.push(j.noJurnal);
    });
    if (unbalanced.length) {
      errors.push(`${unbalanced.length} jurnal tidak balance: ${unbalanced.slice(0, 5).join(', ')}`);
    }
    // TB mutasi tahun
    if (typeof Laporan !== 'undefined' && Laporan.buildTrialBalance) {
      const tb = Laporan.buildTrialBalance({
        tahun: String(tahun),
        bulan: '',
        mode: 'mutasi',
        showZero: true,
        includeDraft: false
      });
      if (!tb.totals.balanced) {
        errors.push(`Trial Balance mutasi ${tahun} tidak balance (selisih ${Utils.formatRupiah(Math.abs(tb.totals.selisihMutasi || 0))}).`);
      }
    }
    const pl = this.buildYearPL(tahun);
    return { errors, warnings, journals, pl, ok: errors.length === 0 };
  },

  /**
   * Susun entries jurnal penutup (belum disimpan)
   * Tanggal: 31 Des tahun
   */
  buildClosingEntries(tahun) {
    const { ikhtisar, labaDitahan } = this.ensureClosingAccounts();
    const pl = this.buildYearPL(tahun);
    const tanggal = `${tahun}-12-31`;
    const journalsToCreate = [];

    // 1) Tutup pendapatan → Ikhtisar
    if (pl.pendapatan.length) {
      const entries = [];
      pl.pendapatan.forEach(r => {
        entries.push({
          akunId: r.akunId,
          noAkun: r.noAkun,
          namaAkun: r.namaAkun,
          debit: r.nominal,
          kredit: 0
        });
      });
      entries.push({
        akunId: ikhtisar.id,
        noAkun: ikhtisar.noAkun,
        namaAkun: ikhtisar.namaAkun,
        debit: 0,
        kredit: pl.totalPendapatan
      });
      journalsToCreate.push({
        step: 1,
        label: 'Tutup Pendapatan ke Ikhtisar Laba Rugi',
        tanggal,
        noTransaksi: `CLOSE-REV-${tahun}`,
        keterangan: `Penutupan buku ${tahun} — tutup akun pendapatan`,
        entries
      });
    }

    // 2) Tutup beban → Ikhtisar
    if (pl.beban.length) {
      const entries = [];
      entries.push({
        akunId: ikhtisar.id,
        noAkun: ikhtisar.noAkun,
        namaAkun: ikhtisar.namaAkun,
        debit: pl.totalBeban,
        kredit: 0
      });
      pl.beban.forEach(r => {
        entries.push({
          akunId: r.akunId,
          noAkun: r.noAkun,
          namaAkun: r.namaAkun,
          debit: 0,
          kredit: r.nominal
        });
      });
      journalsToCreate.push({
        step: 2,
        label: 'Tutup Beban ke Ikhtisar Laba Rugi',
        tanggal,
        noTransaksi: `CLOSE-EXP-${tahun}`,
        keterangan: `Penutupan buku ${tahun} — tutup akun beban`,
        entries
      });
    }

    // 3) Tutup Ikhtisar → Laba Ditahan
    if (pl.labaBersih !== 0 || pl.pendapatan.length || pl.beban.length) {
      const entries = [];
      if (pl.labaBersih >= 0) {
        entries.push({
          akunId: ikhtisar.id,
          noAkun: ikhtisar.noAkun,
          namaAkun: ikhtisar.namaAkun,
          debit: Math.abs(pl.labaBersih),
          kredit: 0
        });
        entries.push({
          akunId: labaDitahan.id,
          noAkun: labaDitahan.noAkun,
          namaAkun: labaDitahan.namaAkun,
          debit: 0,
          kredit: Math.abs(pl.labaBersih)
        });
      } else {
        entries.push({
          akunId: labaDitahan.id,
          noAkun: labaDitahan.noAkun,
          namaAkun: labaDitahan.namaAkun,
          debit: Math.abs(pl.labaBersih),
          kredit: 0
        });
        entries.push({
          akunId: ikhtisar.id,
          noAkun: ikhtisar.noAkun,
          namaAkun: ikhtisar.namaAkun,
          debit: 0,
          kredit: Math.abs(pl.labaBersih)
        });
      }
      journalsToCreate.push({
        step: 3,
        label: pl.labaBersih >= 0
          ? 'Tutup Ikhtisar ke Laba Ditahan (Laba)'
          : 'Tutup Ikhtisar ke Laba Ditahan (Rugi)',
        tanggal,
        noTransaksi: `CLOSE-RE-${tahun}`,
        keterangan: `Penutupan buku ${tahun} — ${pl.labaBersih >= 0 ? 'laba' : 'rugi'} bersih ${Utils.formatRupiah(Math.abs(pl.labaBersih))}`,
        entries
      });
    }

    return { journalsToCreate, pl, ikhtisar, labaDitahan, tanggal };
  },

  postClosing(tahun) {
    const v = this.validateYear(tahun);
    if (!v.ok) {
      Utils.showToast(v.errors[0] || 'Validasi gagal', 'error');
      return;
    }
    const { journalsToCreate, pl } = this.buildClosingEntries(tahun);
    if (!journalsToCreate.length) {
      if (!Utils.confirm(`Tidak ada mutasi pendapatan/beban di ${tahun}. Tetap kunci tahun ${tahun}?`)) return;
    } else {
      if (!Utils.confirm(
        `Tutup buku tahun ${tahun}?\n\n` +
        `Pendapatan: ${Utils.formatRupiah(pl.totalPendapatan)}\n` +
        `Beban: ${Utils.formatRupiah(pl.totalBeban)}\n` +
        `Laba (Rugi) Bersih: ${Utils.formatRupiah(pl.labaBersih)}\n\n` +
        `${journalsToCreate.length} jurnal penutup akan di-POSTING & tahun dikunci.`
      )) return;
    }

    const createdIds = [];
    journalsToCreate.forEach(spec => {
      const noJurnal = Utils.generateNo('JU', DB.load().counters.jurnal);
      const jurnal = {
        id: DB.nextId('jurnal'),
        tanggal: spec.tanggal,
        noJurnal,
        tipeTransaksi: 'Penutupan Buku',
        noTransaksi: spec.noTransaksi,
        keterangan: spec.keterangan,
        status: 'Posted',
        entries: spec.entries,
        isClosing: true,
        closingYear: String(tahun)
      };
      DB.add('jurnal', jurnal);
      createdIds.push(jurnal.id);
    });

    const rec = {
      id: DB.nextId('periodeBuku'),
      tahun: String(tahun),
      status: 'Closed',
      closedAt: new Date().toISOString(),
      labaBersih: pl.labaBersih,
      totalPendapatan: pl.totalPendapatan,
      totalBeban: pl.totalBeban,
      jurnalIds: createdIds
    };
    // periodeBuku may need counter
    try {
      DB.add('periodeBuku', rec);
    } catch (e) {
      // fallback if nextId fails for unknown collection
      const data = DB.load();
      if (!data.periodeBuku) data.periodeBuku = [];
      if (!rec.id) rec.id = 'pb_' + Date.now();
      data.periodeBuku.push(rec);
      DB.save(data);
    }

    Utils.showToast(`Buku tahun ${tahun} berhasil ditutup`);
    App.navigate('penutupan-buku');
  },

  uncloseYear(tahun) {
    const rec = this.getClosedRecord(tahun);
    if (!rec) {
      Utils.showToast('Tahun ini tidak dalam status Closed', 'error');
      return;
    }
    if (!Utils.confirm(
      `Buka kembali tahun ${tahun}?\n\nJurnal penutup akan dihapus dan periode tidak lagi terkunci.`
    )) return;

    // Hapus jurnal penutup terkait
    const ids = rec.jurnalIds || [];
    (DB.get('jurnal') || []).forEach(j => {
      if (ids.includes(j.id) || (j.isClosing && String(j.closingYear) === String(tahun))) {
        DB.remove('jurnal', j.id);
      }
    });
    DB.remove('periodeBuku', rec.id);
    Utils.showToast(`Tahun ${tahun} dibuka kembali`);
    App.navigate('penutupan-buku');
  },

  renderPage(container) {
    this.ensureClosingAccounts();
    const now = new Date();
    const curYear = now.getFullYear();
    const years = [];
    for (let y = curYear; y >= curYear - 15; y--) years.push(y);
    const tahun = this.getSelectedYear();
    const closed = this.isYearClosed(tahun);
    const closedRec = this.getClosedRecord(tahun);
    const validation = this.validateYear(tahun);
    const closing = closed ? null : this.buildClosingEntries(tahun);
    const pl = closed && closedRec
      ? {
          totalPendapatan: closedRec.totalPendapatan || 0,
          totalBeban: closedRec.totalBeban || 0,
          labaBersih: closedRec.labaBersih || 0,
          pendapatan: [],
          beban: []
        }
      : validation.pl;

    const history = (DB.get('periodeBuku') || [])
      .filter(p => p.status === 'Closed')
      .sort((a, b) => String(b.tahun).localeCompare(String(a.tahun)));

    const errHtml = validation.errors.map(e =>
      `<li class="text-red-700 text-sm">${Utils.escapeHtml(e)}</li>`
    ).join('');
    const warnHtml = validation.warnings.map(e =>
      `<li class="text-amber-700 text-sm">${Utils.escapeHtml(e)}</li>`
    ).join('');

    let previewHtml = '';
    if (!closed && closing) {
      previewHtml = closing.journalsToCreate.map(j => {
        const rows = j.entries.map(e => `
          <tr>
            <td class="font-mono text-xs">${Utils.escapeHtml(e.noAkun)}</td>
            <td class="text-sm">${Utils.escapeHtml(e.namaAkun)}</td>
            <td class="text-right text-sm">${e.debit ? Utils.formatRupiah(e.debit) : ''}</td>
            <td class="text-right text-sm">${e.kredit ? Utils.formatRupiah(e.kredit) : ''}</td>
          </tr>`).join('');
        return `
          <div class="border rounded-lg overflow-hidden mb-3">
            <div class="px-3 py-2 bg-gray-50 text-sm font-medium">${j.step}. ${Utils.escapeHtml(j.label)}</div>
            <table class="data-table w-full">
              <thead><tr><th>No. Akun</th><th>Nama</th><th class="text-right">Debit</th><th class="text-right">Kredit</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
            <p class="px-3 py-1 text-xs text-gray-400">${Utils.escapeHtml(j.noTransaksi)} · ${j.tanggal}</p>
          </div>`;
      }).join('') || `<p class="text-sm text-gray-500">Tidak ada jurnal penutup (tidak ada mutasi pendapatan/beban).</p>`;
    }

    container.innerHTML = `
      <div class="space-y-6">
        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
            <div>
              <h3 class="font-semibold text-gray-900">Penutupan Buku</h3>
              <p class="text-xs text-gray-500 mt-1">
                Menutup akun Pendapatan (4-xxxx) &amp; Beban (5-xxxx) ke <strong>Ikhtisar Laba Rugi</strong> lalu ke <strong>Laba Ditahan</strong>.
                Tahun yang ditutup akan dikunci (tidak bisa ubah/hapus transaksi &amp; jurnal di tahun tersebut).
              </p>
            </div>
            <div class="flex flex-wrap items-end gap-2">
              <div>
                <label class="text-xs text-gray-500 block mb-1">Tahun tutup</label>
                <select id="pb-tahun" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Penutupan.setYear(this.value)">
                  ${years.map(y => `<option value="${y}" ${String(tahun) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
                </select>
              </div>
            </div>
          </div>

          <div class="px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border-b">
            <div class="bg-gray-50 rounded-lg p-3">
              <p class="text-xs text-gray-500">Status ${tahun}</p>
              <p class="font-semibold ${closed ? 'text-green-700' : 'text-amber-700'}">${closed ? 'Closed (Terkunci)' : 'Open'}</p>
            </div>
            <div class="bg-green-50 rounded-lg p-3">
              <p class="text-xs text-green-700">Pendapatan</p>
              <p class="font-semibold text-green-800">${Utils.formatRupiah(pl.totalPendapatan || 0)}</p>
            </div>
            <div class="bg-red-50 rounded-lg p-3">
              <p class="text-xs text-red-600">Beban</p>
              <p class="font-semibold text-red-700">${Utils.formatRupiah(pl.totalBeban || 0)}</p>
            </div>
            <div class="bg-primary-50 rounded-lg p-3">
              <p class="text-xs text-primary-700">Laba (Rugi) Bersih</p>
              <p class="font-bold text-primary-900 ${(pl.labaBersih || 0) >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(pl.labaBersih || 0)}</p>
            </div>
          </div>

          ${errHtml ? `<div class="mx-5 mt-4 px-4 py-3 bg-red-50 border border-red-200 rounded-lg"><p class="text-sm font-medium text-red-800 mb-1">Perlu diperbaiki sebelum tutup buku</p><ul class="list-disc pl-5 space-y-0.5">${errHtml}</ul></div>` : ''}
          ${warnHtml ? `<div class="mx-5 mt-4 px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg"><ul class="list-disc pl-5 space-y-0.5">${warnHtml}</ul></div>` : ''}

          ${closed ? `
            <div class="px-5 py-4">
              <div class="bg-green-50 border border-green-200 rounded-lg p-4 text-sm text-green-900">
                <p class="font-medium"><i class="fas fa-lock mr-1"></i> Tahun ${tahun} sudah ditutup</p>
                <p class="mt-1 text-xs">Ditutup: ${closedRec?.closedAt ? Utils.formatDate(String(closedRec.closedAt).slice(0, 10)) : '—'}
                  · Laba/Rugi: ${Utils.formatRupiah(closedRec?.labaBersih || 0)}</p>
                <p class="mt-2 text-xs text-green-800">Akun pendapatan &amp; beban tahun ${tahun} sudah nol (setelah jurnal penutup). Saldo laba/rugi ada di <strong>Laba Ditahan (3-1200)</strong>.</p>
                <button type="button" onclick="Penutupan.uncloseYear('${tahun}')" class="mt-3 px-3 py-1.5 border border-amber-400 text-amber-800 bg-amber-50 rounded-lg text-sm">
                  <i class="fas fa-unlock"></i> Buka kembali tahun ${tahun}
                </button>
              </div>
            </div>
          ` : `
            <div class="px-5 py-4">
              <h4 class="font-medium text-sm mb-3">Preview Jurnal Penutup (31 Des ${tahun})</h4>
              ${previewHtml}
              <div class="mt-4 flex flex-wrap gap-2">
                <button type="button" onclick="Penutupan.postClosing('${tahun}')"
                  class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm ${validation.ok ? '' : 'opacity-50 cursor-not-allowed'}"
                  ${validation.ok ? '' : 'disabled'}>
                  <i class="fas fa-book"></i> Proses Tutup Buku ${tahun}
                </button>
                <button type="button" onclick="App.navigate('trial-balance')" class="px-4 py-2 border rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                  Lihat Trial Balance
                </button>
                <button type="button" onclick="App.navigate('jurnal')" class="px-4 py-2 border rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                  Jurnal Umum
                </button>
              </div>
            </div>
          `}
        </div>

        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div class="px-5 py-3 border-b font-medium text-sm">Riwayat Tahun Ditutup</div>
          <div class="overflow-x-auto">
            <table class="data-table w-full">
              <thead>
                <tr>
                  <th>Tahun</th>
                  <th>Status</th>
                  <th class="text-right">Pendapatan</th>
                  <th class="text-right">Beban</th>
                  <th class="text-right">Laba (Rugi)</th>
                  <th>Ditutup pada</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${history.map(h => `
                  <tr>
                    <td class="font-semibold">${Utils.escapeHtml(h.tahun)}</td>
                    <td><span class="badge badge-success">Closed</span></td>
                    <td class="text-right">${Utils.formatRupiah(h.totalPendapatan || 0)}</td>
                    <td class="text-right">${Utils.formatRupiah(h.totalBeban || 0)}</td>
                    <td class="text-right font-medium">${Utils.formatRupiah(h.labaBersih || 0)}</td>
                    <td class="text-sm">${h.closedAt ? Utils.formatDate(String(h.closedAt).slice(0, 10)) : '—'}</td>
                    <td>
                      <button type="button" class="text-amber-600 text-sm" onclick="Penutupan.uncloseYear('${h.tahun}')">Buka kembali</button>
                    </td>
                  </tr>`).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-6">Belum ada tahun yang ditutup</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
          <p class="font-medium mb-1"><i class="fas fa-info-circle text-primary-600"></i> Catatan penting</p>
          <ul class="list-disc pl-5 space-y-1 text-xs">
            <li>Penutupan <strong>tidak</strong> mengulang transaksi operasional. Yang dibuat hanya jurnal penutup akun 4 &amp; 5.</li>
            <li>Setelah tutup ${tahun}, di tahun berikutnya akun pendapatan/beban mulai dari nol; <strong>Modal/Laba Ditahan &amp; aset</strong> tetap ada (saldo kumulatif).</li>
            <li>Jurnal penutup bertipe <em>Penutupan Buku</em>, tanggal 31 Desember, status Posted.</li>
            <li>Urutan Ekuitas: <code>3-1000 Modal Disetor</code> → <code>3-1100 Ikhtisar Laba Rugi</code> → <code>3-1200 Laba Ditahan</code>.</li>
          </ul>
        </div>
      </div>
    `;
  }
};

window.Penutupan = Penutupan;
