/**
 * Laporan — Buku Besar
 * Extends global Laporan
 */
Object.assign(Laporan, {
  getBBFilter() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const last = new Date(y, now.getMonth() + 1, 0).getDate();
    return {
      akunId: sessionStorage.getItem('bb_akunId') || '',
      start: sessionStorage.getItem('bb_start') || `${y}-${m}-01`,
      end: sessionStorage.getItem('bb_end') || `${y}-${m}-${String(last).padStart(2, '0')}`,
      includeDraft: sessionStorage.getItem('bb_includeDraft') === '1',
      branch_id: this.lockedBranchId() || sessionStorage.getItem('bb_branch_id') || ''
    };
  },

  applyBBFilter() {
    const akunId = document.getElementById('bb-akun')?.value || '';
    const start = document.getElementById('bb-start')?.value || '';
    const end = document.getElementById('bb-end')?.value || '';
    const includeDraft = document.getElementById('bb-draft')?.checked ? '1' : '0';
    const branch_id = document.getElementById('bb-branch')?.value || '';
    sessionStorage.setItem('bb_akunId', akunId);
    sessionStorage.setItem('bb_start', start);
    sessionStorage.setItem('bb_end', end);
    sessionStorage.setItem('bb_includeDraft', includeDraft);
    sessionStorage.setItem('bb_branch_id', branch_id);
    App.navigate('buku-besar');
  },

  /** Preset periode: bulan-ini | tahun-ini */
  setBBPreset(preset) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const last = new Date(y, now.getMonth() + 1, 0).getDate();
    let start, end;
    if (preset === 'tahun-ini') {
      start = y + '-01-01';
      end = y + '-12-31';
    } else {
      // bulan-ini
      start = y + '-' + m + '-01';
      end = y + '-' + m + '-' + String(last).padStart(2, '0');
    }
    const startEl = document.getElementById('bb-start');
    const endEl = document.getElementById('bb-end');
    if (startEl) startEl.value = start;
    if (endEl) endEl.value = end;
    sessionStorage.setItem('bb_start', start);
    sessionStorage.setItem('bb_end', end);
    // simpan akun & draft yang sedang dipilih
    const akunId = document.getElementById('bb-akun')?.value || sessionStorage.getItem('bb_akunId') || '';
    const includeDraft = document.getElementById('bb-draft')?.checked ? '1' : (sessionStorage.getItem('bb_includeDraft') || '0');
    sessionStorage.setItem('bb_akunId', akunId);
    sessionStorage.setItem('bb_includeDraft', includeDraft);
    App.navigate('buku-besar');
  },

  async exportBukuBesarExcel() {
    const f = this.getBBFilter();
    if (!f.akunId) {
      Utils.showToast('Pilih akun terlebih dahulu', 'error');
      return;
    }
    try {
      const report = await this.fetchBukuBesar({
        akunId: f.akunId,
        start: f.start,
        end: f.end,
        includeDraft: f.includeDraft
      });
      if (!report || !(report.rows || []).length) {
        Utils.showToast('Tidak ada data untuk diexport', 'error');
        return;
      }
      const esc = (v) => {
        const s = v == null ? '' : String(v);
        if (/[;"\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
        return s;
      };
      const headers = ['Tanggal', 'No Jurnal', 'No Transaksi', 'Keterangan', 'Debit', 'Kredit', 'Saldo'];
      const rows = [headers.join(';')];
      // info header
      rows.push([
        esc('Akun'), esc((report.akun.noAkun || '') + ' ' + (report.akun.namaAkun || '')),
        esc('Periode'), esc((report.periode && report.periode.start) + ' s/d ' + (report.periode && report.periode.end)),
        '', '', ''
      ].join(';'));
      rows.push([
        esc('Saldo awal'), esc(report.saldoAwal),
        esc('Total debit'), esc(report.totalDebit),
        esc('Total kredit'), esc(report.totalKredit),
        esc(report.saldoAkhir)
      ].join(';'));
      rows.push(''); // blank
      rows.push(headers.join(';'));
      (report.rows || []).forEach(r => {
        if (r.isOpening) {
          rows.push(['', '', '', esc('Saldo awal'), '', '', esc(r.saldo)].join(';'));
        } else {
          rows.push([
            esc(r.tanggal || ''),
            esc(r.noJurnal || ''),
            esc(r.noTransaksi || ''),
            esc(r.keterangan || r.tipeTransaksi || ''),
            esc(Number(r.debit) || 0),
            esc(Number(r.kredit) || 0),
            esc(r.saldo)
          ].join(';'));
        }
      });
      rows.push([
        '', '', '', esc('TOTAL / Saldo akhir'),
        esc(report.totalDebit), esc(report.totalKredit), esc(report.saldoAkhir)
      ].join(';'));

      const bom = '\uFEFF';
      const csv = bom + rows.join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const tag = (report.akun.noAkun || 'akun').replace(/[^a-zA-Z0-9-]/g, '_');
      a.href = url;
      a.download = 'Buku_Besar_' + tag + '_' + (f.start || '') + '_' + (f.end || '') + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      Utils.showToast('Excel Buku Besar diunduh');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal export Buku Besar', 'error');
    }
  },

  async fetchBukuBesar(opts) {
    // Client-side branch filter applied after load (server may ignore branch)
    const report = await (async () => {
      if (DB.isServerMode && DB.token) {
        const params = new URLSearchParams({
          start: opts.start,
          end: opts.end,
          includeDraft: opts.includeDraft ? '1' : '0'
        });
        if (opts.akunId) params.set('akunId', opts.akunId);
        if (opts.noAkun) params.set('noAkun', opts.noAkun);
        if (opts.branch_id) params.set('branch_id', opts.branch_id);
        try {
          const res = await fetch(`/api/laporan/buku-besar?${params}`, {
            headers: { Authorization: `Bearer ${DB.token}` }
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok) return data;
        } catch (_) {}
      }
      return this.buildBukuBesarLocal(opts);
    })();
    return this.applyBranchToBukuBesar(report, opts.branch_id);
  },

  applyBranchToBukuBesar(report, branchKey) {
    if (!report || !branchKey) return report;
    const rows = (report.rows || []).filter(r => {
      if (r.isOpening) return true;
      // Prefer fields on row if present
      if (r.branch_id || r.branchKode || r.branchNama) {
        if (branchKey === 'HQ') return !r.branch_id || r.branchKode === 'HQ' || r.branchNama === 'HQ';
        return String(r.branch_id) === String(branchKey);
      }
      // Fallback: lookup jurnal
      const j = (DB.get('jurnal') || []).find(x => String(x.id) === String(r.jurnalId) || String(x.noJurnal) === String(r.noJurnal));
      if (!j) return true;
      if (branchKey === 'HQ') return !j.branch_id || j.branchKode === 'HQ' || j.branchNama === 'HQ';
      return String(j.branch_id) === String(branchKey);
    });
    // recompute totals from filtered rows (excluding opening)
    let totalDebit = 0, totalKredit = 0;
    rows.forEach(r => {
      if (r.isOpening) return;
      totalDebit += Number(r.debit) || 0;
      totalKredit += Number(r.kredit) || 0;
    });
    return { ...report, rows, totalDebit, totalKredit };
  },

  buildBukuBesarLocal(opts) {
    const akun = (DB.get('akun') || []).find(a => String(a.id) === String(opts.akunId));
    if (!akun) throw new Error('Akun tidak ditemukan');
    const noAkun = String(akun.noAkun || '');
    const isKreditNormal = String(akun.saldoNormal || '').toLowerCase() === 'kredit'
      || (!akun.saldoNormal && /^[234]/.test(noAkun));
    const sign = (d, k) => isKreditNormal ? ((Number(k)||0) - (Number(d)||0)) : ((Number(d)||0) - (Number(k)||0));
    let journals = (DB.get('jurnal') || []).slice();
    if (!opts.includeDraft) {
      journals = journals.filter(j => j.status === 'Posted' || j.status === 'Approved');
    }
    const start = opts.start || '';
    const end = opts.end || '';
    let saldoAwal = 0;
    const inPeriod = [];
    journals.forEach(j => {
      const tgl = String(j.tanggal || '').slice(0, 10);
      (j.entries || []).forEach(e => {
        if (String(e.akunId) !== String(akun.id) && String(e.noAkun||'') !== noAkun) return;
        const mov = {
          tanggal: tgl, jurnalId: j.id, noJurnal: j.noJurnal || '', noTransaksi: j.noTransaksi || '',
          tipeTransaksi: j.tipeTransaksi || '', keterangan: j.keterangan || '', status: j.status || '',
          debit: Number(e.debit)||0, kredit: Number(e.kredit)||0
        };
        if (start && tgl < start) saldoAwal += sign(mov.debit, mov.kredit);
        else if ((!start || tgl >= start) && (!end || tgl <= end)) inPeriod.push(mov);
      });
    });
    inPeriod.sort((a,b) => String(a.tanggal).localeCompare(String(b.tanggal)) || String(a.noJurnal).localeCompare(String(b.noJurnal)));
    let running = saldoAwal, totalDebit = 0, totalKredit = 0;
    const rows = [{ keterangan: 'Saldo awal', debit: 0, kredit: 0, saldo: Math.round(running), isOpening: true }];
    inPeriod.forEach(m => {
      running += sign(m.debit, m.kredit);
      totalDebit += m.debit; totalKredit += m.kredit;
      rows.push(Object.assign({}, m, { saldo: Math.round(running), isOpening: false }));
    });
    return {
      akun: { id: akun.id, noAkun: noAkun, namaAkun: akun.namaAkun, saldoNormal: isKreditNormal ? 'Kredit' : 'Debit' },
      periode: { start: start, end: end },
      saldoAwal: Math.round(saldoAwal),
      totalDebit: Math.round(totalDebit),
      totalKredit: Math.round(totalKredit),
      saldoAkhir: Math.round(running),
      rows: rows
    };
  },

  async renderBukuBesar(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    if (typeof CabangModule !== 'undefined' && CabangModule.load) {
      try { await CabangModule.load(); } catch (_) {}
    }
    const f = this.getBBFilter();
    const akunList = (DB.get('akun') || [])
      .filter(a => Number(a.tingkat || a.level || 4) >= 4 || !a.tingkat)
      .slice()
      .sort((a, b) => String(a.noAkun||'').localeCompare(String(b.noAkun||'')));
    const akunOpts = akunList.map(a =>
      '<option value="' + a.id + '" ' + (String(f.akunId) === String(a.id) ? 'selected' : '') + '>' +
      Utils.escapeHtml(a.noAkun) + ' — ' + Utils.escapeHtml(a.namaAkun || '') + '</option>'
    ).join('');

    let report = null;
    let errMsg = '';
    if (f.akunId && f.start && f.end) {
      try {
        report = await this.fetchBukuBesar({
          akunId: f.akunId,
          start: f.start,
          end: f.end,
          includeDraft: f.includeDraft,
          branch_id: f.branch_id
        });
      } catch (e) {
        errMsg = e.message || 'Gagal memuat data';
      }
    }

    let rowsHtml = '';
    if (report) {
      rowsHtml = (report.rows || []).map(r => {
        if (r.isOpening) {
          return '<tr class="bg-gray-50 font-medium">' +
            '<td colspan="5" class="text-right text-gray-600">Saldo awal</td>' +
            '<td class="text-right">—</td><td class="text-right">—</td>' +
            '<td class="text-right font-semibold">' + Utils.formatRupiah(r.saldo) + '</td></tr>';
        }
        const juLink = r.jurnalId
          ? '<button type="button" class="text-primary-600 hover:underline" onclick="Laporan.viewJurnal(\'' + r.jurnalId + '\')">' +
            Utils.escapeHtml(r.noJurnal || r.jurnalId) + '</button>'
          : Utils.escapeHtml(r.noJurnal || '—');
        const jRef = (DB.get('jurnal') || []).find(x => String(x.id) === String(r.jurnalId) || String(x.noJurnal) === String(r.noJurnal));
        const brLabel = this.formatBranch(jRef || r);
        return '<tr>' +
          '<td>' + Utils.formatDate(r.tanggal) + '</td>' +
          '<td>' + juLink + '</td>' +
          '<td class="text-xs text-gray-600">' + Utils.escapeHtml(brLabel) + '</td>' +
          '<td>' + Utils.escapeHtml(r.noTransaksi || '—') + '</td>' +
          '<td>' + Utils.escapeHtml(r.keterangan || r.tipeTransaksi || '—') + '</td>' +
          '<td class="text-right">' + (r.debit ? Utils.formatRupiah(r.debit) : '') + '</td>' +
          '<td class="text-right">' + (r.kredit ? Utils.formatRupiah(r.kredit) : '') + '</td>' +
          '<td class="text-right font-medium">' + Utils.formatRupiah(r.saldo) + '</td></tr>';
      }).join('');
    }

    let body = '';
    if (!f.akunId) {
      body = '<div class="p-10 text-center text-gray-400">Pilih akun dan periode, lalu klik <strong>Tampilkan</strong>.</div>';
    } else if (errMsg) {
      body = '<div class="p-6 text-center text-red-600">' + Utils.escapeHtml(errMsg) + '</div>';
    } else if (report) {
      body =
        '<div class="px-5 py-3 grid grid-cols-2 md:grid-cols-4 gap-3 border-b text-sm">' +
          '<div class="bg-gray-50 rounded-lg p-3"><div class="text-xs text-gray-500">Akun</div>' +
            '<div class="font-semibold">' + Utils.escapeHtml(report.akun.noAkun) + ' — ' + Utils.escapeHtml(report.akun.namaAkun) + '</div>' +
            '<div class="text-xs text-gray-400">Normal: ' + Utils.escapeHtml(report.akun.saldoNormal) + '</div></div>' +
          '<div class="bg-gray-50 rounded-lg p-3"><div class="text-xs text-gray-500">Saldo awal</div>' +
            '<div class="font-semibold">' + Utils.formatRupiah(report.saldoAwal) + '</div></div>' +
          '<div class="bg-gray-50 rounded-lg p-3"><div class="text-xs text-gray-500">Mutasi D / K</div>' +
            '<div class="font-semibold">' + Utils.formatRupiah(report.totalDebit) + ' / ' + Utils.formatRupiah(report.totalKredit) + '</div></div>' +
          '<div class="bg-primary-50 rounded-lg p-3"><div class="text-xs text-primary-600">Saldo akhir</div>' +
            '<div class="font-bold text-primary-800">' + Utils.formatRupiah(report.saldoAkhir) + '</div></div>' +
        '</div>' +
        '<div class="overflow-x-auto"><table class="data-table">' +
          '<thead><tr><th>Tanggal</th><th>No. Jurnal</th><th>Cabang</th><th>No. Transaksi</th><th>Keterangan</th>' +
          '<th class="text-right">Debit</th><th class="text-right">Kredit</th><th class="text-right">Saldo</th></tr></thead>' +
          '<tbody>' + (rowsHtml || '<tr><td colspan="8" class="text-center text-gray-400 py-8">Tidak ada mutasi di periode ini</td></tr>') + '</tbody>' +
          '<tfoot><tr class="font-bold border-t-2 bg-gray-50">' +
            '<td colspan="5" class="text-right">Total mutasi / Saldo akhir</td>' +
            '<td class="text-right">' + Utils.formatRupiah(report.totalDebit) + '</td>' +
            '<td class="text-right">' + Utils.formatRupiah(report.totalKredit) + '</td>' +
            '<td class="text-right">' + Utils.formatRupiah(report.saldoAkhir) + '</td></tr></tfoot>' +
        '</table></div>';
    }

    container.innerHTML =
      '<div class="bg-white rounded-xl border border-gray-200 overflow-hidden">' +
        '<div class="px-5 py-4 border-b">' +
          '<h3 class="font-semibold">Buku Besar</h3>' +
          '<p class="text-xs text-gray-500 mt-1">Mutasi per akun dengan saldo berjalan. Default: jurnal Posted saja.</p>' +
        '</div>' +
        '<div class="px-5 py-3 border-b bg-gray-50 flex flex-wrap items-end gap-3">' +
          '<div class="min-w-[220px] flex-1"><label class="text-xs text-gray-500 block mb-1">Akun *</label>' +
            '<select id="bb-akun" class="border rounded-lg px-2 py-1.5 text-sm w-full">' +
              '<option value="">-- Pilih akun --</option>' + akunOpts +
            '</select></div>' +
          '<div><label class="text-xs text-gray-500 block mb-1">Cabang</label>' +
            '<select id="bb-branch" class="border rounded-lg px-2 py-1.5 text-sm">' + this.getBranchOptionsHtml(f.branch_id) + '</select></div>' +
          '<div><label class="text-xs text-gray-500 block mb-1">Dari tanggal</label>' +
            '<input type="date" id="bb-start" value="' + Utils.escapeHtml(f.start) + '" class="border rounded-lg px-2 py-1.5 text-sm"></div>' +
          '<div><label class="text-xs text-gray-500 block mb-1">Sampai tanggal</label>' +
            '<input type="date" id="bb-end" value="' + Utils.escapeHtml(f.end) + '" class="border rounded-lg px-2 py-1.5 text-sm"></div>' +
          '<label class="flex items-center gap-1.5 text-xs text-gray-600 pb-2 cursor-pointer">' +
            '<input type="checkbox" id="bb-draft" ' + (f.includeDraft ? 'checked' : '') + '> Sertakan Draft</label>' +
          '<div class="flex flex-wrap gap-1.5 pb-0.5">' +
            '<button type="button" onclick="Laporan.setBBPreset(\'bulan-ini\')" class="px-2.5 py-1.5 border border-gray-300 hover:bg-gray-100 rounded-lg text-xs text-gray-700">Bulan Ini</button>' +
            '<button type="button" onclick="Laporan.setBBPreset(\'tahun-ini\')" class="px-2.5 py-1.5 border border-gray-300 hover:bg-gray-100 rounded-lg text-xs text-gray-700">Tahun Ini</button>' +
            '<button type="button" onclick="Laporan.applyBBFilter()" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm"><i class="fas fa-search"></i> Tampilkan</button>' +
            '<button type="button" onclick="Laporan.exportBukuBesarExcel()" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm"><i class="fas fa-file-excel"></i> Excel</button>' +
          '</div>' +
        '</div>' +
        body +
      '</div>';
  },

  // ========== TRIAL BALANCE ==========
});
