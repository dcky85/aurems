/**
 * Laporan — Jurnal Umum
 * Extends global Laporan
 */
Object.assign(Laporan, {
  async renderJurnal(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    // restore period from session if any
    const savedBulan = sessionStorage.getItem('jurnal_bulan') || '';
    const savedTahun = sessionStorage.getItem('jurnal_tahun') || String(curYear);

    const st = TableUI.getState('jurnal');
    let pageData = { items: DB.get('jurnal'), total: DB.getCount('jurnal'), page: 1, totalPages: 1 };
    if (DB.isServerMode) {
      try {
        const listOpts = {
          page: st.page || 1,
          limit: st.limit || 50,
          sort: 'tanggal',
          order: 'desc'
        };
        if (st.search) listOpts.q = st.search;
        // Filter tahun/bulan lewat rentang tanggal (jangan q=tahun — bisa salah match & seolah data hilang)
        if (savedTahun && savedBulan) {
          const last = new Date(Number(savedTahun), Number(savedBulan), 0).getDate();
          listOpts.start = `${savedTahun}-${savedBulan}-01`;
          listOpts.end = `${savedTahun}-${savedBulan}-${String(last).padStart(2, '0')}`;
        } else if (savedTahun) {
          listOpts.start = `${savedTahun}-01-01`;
          listOpts.end = `${savedTahun}-12-31`;
        }
        pageData = await DB.fetchList('jurnal', listOpts);
      } catch (e) { console.error(e); }
    }

    let allJurnal = (pageData.items || []).map(j => ({
      ...j,
      totalDebit: (j.entries || []).reduce((s, e) => s + (e.debit || 0), 0)
    }));

    // Filter periode
    if (savedTahun) {
      allJurnal = allJurnal.filter(j => String(j.tanggal || '').startsWith(String(savedTahun)));
    }
    if (savedBulan) {
      const ym = `${savedTahun || curYear}-${savedBulan}`;
      allJurnal = allJurnal.filter(j => String(j.tanggal || '').startsWith(ym));
    }

    const tipeOpts = [...new Set(allJurnal.map(j => j.tipeTransaksi).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const statusOpts = [
      { v: 'Draft', l: 'Draft' }, { v: 'Approved', l: 'Approved' }, { v: 'Posted', l: 'Posted' }
    ];
    const filters = [
      { key: 'status', label: 'Status', options: statusOpts },
      { key: 'tipeTransaksi', label: 'Tipe', options: tipeOpts }
    ];
    const items = TableUI.process('jurnal', allJurnal, ['noJurnal', 'noTransaksi', 'tipeTransaksi', 'keterangan', 'status'], filters);

    const years = [];
    for (let y = curYear; y >= curYear - 10; y--) years.push(y);
    const months = [
      { v: '', l: 'Semua bulan' },
      { v: '01', l: 'Januari' }, { v: '02', l: 'Februari' }, { v: '03', l: 'Maret' },
      { v: '04', l: 'April' }, { v: '05', l: 'Mei' }, { v: '06', l: 'Juni' },
      { v: '07', l: 'Juli' }, { v: '08', l: 'Agustus' }, { v: '09', l: 'September' },
      { v: '10', l: 'Oktober' }, { v: '11', l: 'November' }, { v: '12', l: 'Desember' }
    ];

    const rows = items.map(j => {
      const statusBadge = j.status === 'Draft' ? 'badge-warning' :
                          j.status === 'Approved' ? 'badge-info' : 'badge-success';
      return `<tr>
        <td>${Utils.formatDate(j.tanggal)}</td>
        <td class="font-medium">${Utils.escapeHtml(j.noJurnal)}</td>
        <td class="text-xs text-gray-600">${Utils.escapeHtml(this.formatBranch(j))}</td>
        <td><span class="badge badge-info">${Utils.escapeHtml(j.tipeTransaksi)}</span></td>
        <td>${Utils.escapeHtml(j.noTransaksi)}</td>
        <td class="text-right">${Utils.formatRupiah(j.totalDebit)}</td>
        <td><span class="badge ${statusBadge}">${j.status}</span></td>
        <td class="actions">
          <button onclick="Laporan.viewJurnal('${j.id}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
          ${j.status === 'Draft' ? `
            <button onclick="Laporan.approveJurnal('${j.id}')" class="text-success-600 px-1" title="Approve & Post"><i class="fas fa-check"></i></button>
            ${(typeof Laporan.isModuleGeneratedJurnal === 'function' && Laporan.isModuleGeneratedJurnal(j)) ? `
              <span class="text-[10px] text-gray-400 px-1" title="Jurnal dari modul — hapus lewat modul asal"><i class="fas fa-lock"></i></span>
            ` : `
              <button onclick="Laporan.editJurnalManual('${j.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>
              <button onclick="Laporan.deleteJurnal('${j.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>
            `}
          ` : (j.status === 'Posted' || j.status === 'Approved') ? `
            <button onclick="Laporan.unpostJurnal('${j.id}')" class="text-amber-600 px-1" title="Unposting"><i class="fas fa-undo"></i></button>
          ` : ''}
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-8">Tidak ada data periode ini</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
          <div>
            <h3 class="font-semibold">Jurnal Umum <span class="text-gray-400 font-normal">(${items.length})</span></h3>
            <p class="text-xs text-gray-500 mt-1">Approve = Posted (terkunci). Unpost = kembali Draft. Export Excel per baris akun.</p>
          </div>
          <div class="flex flex-wrap items-end gap-2">
            <div>
              <label class="text-xs text-gray-500 block mb-1">Bulan</label>
              <select id="jurnal-bulan" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyJurnalPeriode()">
                ${months.map(m => `<option value="${m.v}" ${savedBulan === m.v ? 'selected' : ''}>${m.l}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="text-xs text-gray-500 block mb-1">Tahun</label>
              <select id="jurnal-tahun" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Laporan.applyJurnalPeriode()">
                ${years.map(y => `<option value="${y}" ${String(savedTahun) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
              </select>
            </div>
            <button onclick="Laporan.exportJurnalExcel()" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-file-excel"></i> Download Excel
            </button>
            <button onclick="Laporan.addJurnalManual()" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-plus"></i> Jurnal Manual
            </button>
          </div>
        </div>
        ${TableUI.toolbar('jurnal', { searchPlaceholder: 'Cari no. jurnal, no. transaksi, tipe...', filters, total: allJurnal.length, shown: items.length })}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('jurnal','tanggal','Tanggal')}
              ${TableUI.th('jurnal','noJurnal','No. Jurnal')}
              ${TableUI.th('jurnal','branchKode','Cabang')}
              ${TableUI.th('jurnal','tipeTransaksi','Tipe')}
              ${TableUI.th('jurnal','noTransaksi','No. Transaksi')}
              ${TableUI.th('jurnal','totalDebit','Nilai','text-right')}
              ${TableUI.th('jurnal','status','Status')}
              <th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  addJurnalManual() {
    this.openJurnalManualForm(null);
  },

  editJurnalManual(id) {
    const j = DB.find('jurnal', id);
    if (!j) return;
    if (typeof this.isModuleGeneratedJurnal === 'function' && this.isModuleGeneratedJurnal(j)) {
      Utils.showToast('Jurnal dari modul tidak bisa diedit di Jurnal Umum. Ubah lewat modul asal; di sini hanya Posting.', 'error');
      return;
    }
    if (j.status === 'Posted' || j.status === 'Approved') {
      Utils.showToast('Jurnal Posted tidak bisa diedit. Unpost terlebih dahulu.', 'error');
      return;
    }
    this.openJurnalManualForm(id);
  },

  async openJurnalManualForm(editId) {
    const existing = editId ? (DB.find('jurnal', editId) || (DB.isServerMode ? await DB.fetchRecord('jurnal', editId).catch(() => null) : null)) : null;
    const isEdit = !!existing;
    const akunOpts = DB.get('akun')
      .filter(a => a.tingkat == 4)
      .map(a => `<option value="${a.id}">${Utils.escapeHtml(a.noAkun)} — ${Utils.escapeHtml(a.namaAkun)}</option>`)
      .join('');
    window._jurnalAkunOpts = akunOpts;

    let noJurnal = existing ? existing.noJurnal : '';
    if (!isEdit) {
      try {
        noJurnal = await DB.fetchNextNoJurnal(Utils.today());
      } catch (e) {
        noJurnal = Utils.generateNo('JU', (DB.load().counters && DB.load().counters.jurnal) || 1);
        console.warn('next no jurnal fallback', e);
      }
    }
    const noTrans = existing ? (existing.noTransaksi || '') : ('MAN/' + String(noJurnal).replace(/\//g, '-'));
    const tipeVal = existing?.tipeTransaksi || 'Manual';
    const tipeList = [
      'Manual', 'Penyesuaian', 'Saldo Awal', 'Koreksi', 'Memorial',
      'Pembelian', 'Penjualan', 'Pengiriman', 'Penerimaan Kas', 'Pengeluaran Kas'
    ];
    // include existing tipe if not in list
    if (tipeVal && !tipeList.includes(tipeVal)) tipeList.unshift(tipeVal);

    App.openModal(isEdit ? `Edit Jurnal ${Utils.escapeHtml(noJurnal)}` : 'Input Jurnal Umum Manual', `
      <div class="form-grid mb-4 text-sm">
        <div class="form-group"><label>No. Jurnal</label>
          <input name="noJurnal" value="${Utils.escapeHtml(noJurnal)}" readonly class="bg-gray-50">
        </div>
        <div class="form-group"><label>Tanggal *</label>
          <input type="date" name="tanggal" value="${existing ? (existing.tanggal || '') : Utils.today()}" required>
        </div>
        <div class="form-group"><label>Tipe</label>
          <select name="tipeTransaksi">
            ${tipeList.map(tp => `<option value="${Utils.escapeHtml(tp)}" ${tipeVal === tp ? 'selected' : ''}>${Utils.escapeHtml(tp)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>No. Transaksi / Ref</label>
          <input name="noTransaksi" value="${Utils.escapeHtml(noTrans)}" placeholder="No. referensi">
        </div>
        <div class="form-group"><label>Proyek <span class="text-amber-600 text-xs">(untuk biaya proyek)</span></label>
          <select name="proyekId"><option value="">-- Opsional --</option>
            ${(DB.get('proyek')||[]).map(p => `<option value="${p.id}" ${existing && String(existing.proyekId)===String(p.id)?'selected':''}>${Utils.escapeHtml(p.noProyek)} - ${Utils.escapeHtml(p.namaProyek)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group col-span-full"><label>Keterangan</label>
          <input name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || '')}" placeholder="Uraian jurnal">
        </div>
      </div>

      <div class="mb-2 flex justify-between items-center">
        <h4 class="font-medium text-sm">Detail Akun <span class="text-gray-400 font-normal">(minimal 2 baris, Debit = Kredit)</span></h4>
        <button type="button" onclick="Laporan.addJurnalEntryLine()" class="text-sm text-primary-600"><i class="fas fa-plus"></i> Tambah Baris</button>
      </div>
      <div class="line-items overflow-x-auto">
        <table id="jurnal-entries" class="w-full text-sm">
          <thead>
            <tr class="bg-gray-50">
              <th class="text-left p-2">Akun</th>
              <th class="text-right p-2" width="130">Debit</th>
              <th class="text-right p-2" width="130">Kredit</th>
              <th width="40"></th>
            </tr>
          </thead>
          <tbody></tbody>
          <tfoot>
            <tr class="border-t font-semibold">
              <td class="p-2 text-right">Total</td>
              <td class="p-2 text-right" id="jurnal-total-debit">Rp 0</td>
              <td class="p-2 text-right" id="jurnal-total-kredit">Rp 0</td>
              <td></td>
            </tr>
            <tr>
              <td colspan="4" class="p-2 text-center text-xs" id="jurnal-balance-msg"></td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p class="text-xs text-gray-400 mt-2">Jurnal disimpan sebagai <strong>Draft</strong>. Gunakan Approve di daftar untuk mem-posting.</p>
    `, () => {
      const form = document.getElementById('modal-body');
      const tanggal = form.querySelector('[name="tanggal"]').value;
      if (!tanggal) { Utils.showToast('Tanggal wajib', 'error'); return; }

      const entries = [];
      let lineError = false;
      form.querySelectorAll('#jurnal-entries tbody tr').forEach(tr => {
        if (lineError) return;
        const akunId = tr.querySelector('.jurnal-akun')?.value;
        const debit = Utils.parseNumber(tr.querySelector('.jurnal-debit')?.value);
        const kredit = Utils.parseNumber(tr.querySelector('.jurnal-kredit')?.value);
        if (!akunId) return;
        if (debit <= 0 && kredit <= 0) return;
        if (debit > 0 && kredit > 0) {
          Utils.showToast('Satu baris hanya boleh Debit atau Kredit, bukan keduanya', 'error');
          lineError = true;
          return;
        }
        const akun = DB.find('akun', akunId);
        entries.push({
          akunId,
          noAkun: akun?.noAkun || '',
          namaAkun: akun?.namaAkun || '',
          debit: debit > 0 ? debit : 0,
          kredit: kredit > 0 ? kredit : 0
        });
      });
      if (lineError) return;

      if (entries.length < 2) {
        Utils.showToast('Minimal 2 baris akun', 'error');
        return;
      }
      const totalD = entries.reduce((s, e) => s + e.debit, 0);
      const totalK = entries.reduce((s, e) => s + e.kredit, 0);
      if (Math.round(totalD) !== Math.round(totalK)) {
        Utils.showToast(`Debit (${Utils.formatRupiah(totalD)}) ≠ Kredit (${Utils.formatRupiah(totalK)})`, 'error');
        return;
      }
      if (totalD <= 0) {
        Utils.showToast('Total jurnal harus > 0', 'error');
        return;
      }

      const proyekId = form.querySelector('[name="proyekId"]')?.value || '';
      const proyek = proyekId ? DB.find('proyek', proyekId) : null;
      const payload = {
        tanggal,
        noJurnal: form.querySelector('[name="noJurnal"]').value,
        tipeTransaksi: form.querySelector('[name="tipeTransaksi"]').value || 'Manual',
        noTransaksi: form.querySelector('[name="noTransaksi"]').value || form.querySelector('[name="noJurnal"]').value,
        keterangan: form.querySelector('[name="keterangan"]').value,
        proyekId: proyekId || '',
        namaProyek: proyek?.namaProyek || '',
        entries,
        status: existing?.status || 'Draft',
        manual: true,
        sumber: 'MANUAL'
      };

      const btn = form.querySelector('button[type="submit"]') || form.closest('.modal')?.querySelector('.btn-primary');
      if (form.dataset.saving === '1') return;
      form.dataset.saving = '1';
      if (btn) { btn.disabled = true; btn.classList.add('opacity-60'); }

      (async () => {
        try {
          // Cek duplikat no jurnal di cache + server path
          const nj = String(payload.noJurnal || '').trim();
          const dup = (DB.get('jurnal') || []).find(j =>
            String(j.noJurnal || '').trim() === nj &&
            (!isEdit || String(j.id) !== String(editId))
          );
          if (dup) {
            // Ambil nomor baru dari server
            const fresh = await DB.fetchNextNoJurnal(payload.tanggal);
            payload.noJurnal = fresh;
            const inp = form.querySelector('[name="noJurnal"]');
            if (inp) inp.value = fresh;
            Utils.showToast('No. Jurnal diganti ke ' + fresh + ' karena bentrok', 'error');
          }

          if (isEdit) {
            await DB.updateAsync('jurnal', editId, {
              ...payload,
              status: 'Draft'
            });
            Utils.showToast('Jurnal manual berhasil diupdate');
          } else {
            // Re-fetch nomor final dari server sebelum create
            try {
              payload.noJurnal = await DB.fetchNextNoJurnal(payload.tanggal);
              const inp = form.querySelector('[name="noJurnal"]');
              if (inp) inp.value = payload.noJurnal;
            } catch (_) {}
            if (!payload.id) payload.id = DB.nextId('jurnal');
            await DB.addAsync('jurnal', {
              ...payload,
              status: 'Draft'
            });
            Utils.showToast('Jurnal manual berhasil disimpan (Draft) — ' + payload.noJurnal);
          }
          App.closeModal();
          App.navigate('jurnal');
        } catch (e) {
          if (e && e.message === 'invalid line') return;
          console.error(e);
          Utils.showToast(e.message || 'Gagal menyimpan jurnal', 'error');
          form.dataset.saving = '0';
          if (btn) { btn.disabled = false; btn.classList.remove('opacity-60'); }
        }
      })();
    });

    setTimeout(() => {
      const init = existing?.entries?.length ? existing.entries : [{}, {}];
      init.forEach(e => Laporan.addJurnalEntryLine(e));
      Laporan.recalcJurnalEntries();
    }, 80);
  },

  addJurnalEntryLine(item = null) {
    const tbody = document.querySelector('#jurnal-entries tbody');
    if (!tbody) return;
    const tr = document.createElement('tr');
    const debit = item && item.debit ? item.debit : '';
    const kredit = item && item.kredit ? item.kredit : '';
    const akunId = item?.akunId ? String(item.akunId) : '';
    tr.innerHTML = `
      <td class="p-1">
        <select class="jurnal-akun w-full border rounded px-2 py-1.5 text-sm">
          <option value="">-- Pilih akun --</option>
          ${window._jurnalAkunOpts || ''}
        </select>
      </td>
      <td class="p-1">
        <input type="number" class="jurnal-debit w-full border rounded px-2 py-1.5 text-sm text-right" min="0" step="any" value="${debit}"
          oninput="Laporan.onJurnalAmountInput(this, 'debit')">
      </td>
      <td class="p-1">
        <input type="number" class="jurnal-kredit w-full border rounded px-2 py-1.5 text-sm text-right" min="0" step="any" value="${kredit}"
          oninput="Laporan.onJurnalAmountInput(this, 'kredit')">
      </td>
      <td class="p-1 text-center">
        <button type="button" onclick="this.closest('tr').remove(); Laporan.recalcJurnalEntries();" class="text-danger-500 px-1" title="Hapus">
          <i class="fas fa-times"></i>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
    if (akunId) {
      const sel = tr.querySelector('.jurnal-akun');
      if (sel) sel.value = akunId;
    }
  },

  onJurnalAmountInput(el, side) {
    const tr = el.closest('tr');
    if (!tr) return;
    const val = Utils.parseNumber(el.value);
    if (val > 0) {
      if (side === 'debit') tr.querySelector('.jurnal-kredit').value = '';
      else tr.querySelector('.jurnal-debit').value = '';
    }
    this.recalcJurnalEntries();
  },

  recalcJurnalEntries() {
    let d = 0, k = 0;
    document.querySelectorAll('#jurnal-entries tbody tr').forEach(tr => {
      d += Utils.parseNumber(tr.querySelector('.jurnal-debit')?.value);
      k += Utils.parseNumber(tr.querySelector('.jurnal-kredit')?.value);
    });
    const elD = document.getElementById('jurnal-total-debit');
    const elK = document.getElementById('jurnal-total-kredit');
    const elMsg = document.getElementById('jurnal-balance-msg');
    if (elD) elD.textContent = Utils.formatRupiah(d);
    if (elK) elK.textContent = Utils.formatRupiah(k);
    if (elMsg) {
      if (d === 0 && k === 0) {
        elMsg.textContent = '';
        elMsg.className = 'p-2 text-center text-xs';
      } else if (Math.round(d) === Math.round(k)) {
        elMsg.textContent = '✓ Balance (Debit = Kredit)';
        elMsg.className = 'p-2 text-center text-xs text-green-600 font-medium';
      } else {
        elMsg.textContent = `✗ Tidak balance — selisih ${Utils.formatRupiah(Math.abs(d - k))}`;
        elMsg.className = 'p-2 text-center text-xs text-danger-500 font-medium';
      }
    }
  },

  applyJurnalPeriode() {
    const bulan = document.getElementById('jurnal-bulan')?.value || '';
    const tahun = document.getElementById('jurnal-tahun')?.value || '';
    sessionStorage.setItem('jurnal_bulan', bulan);
    sessionStorage.setItem('jurnal_tahun', tahun);
    App.navigate('jurnal');
  },

  /** Ambil jurnal sesuai filter periode di UI / session */
  getJurnalByPeriode() {
    const bulan = sessionStorage.getItem('jurnal_bulan') || document.getElementById('jurnal-bulan')?.value || '';
    const tahun = sessionStorage.getItem('jurnal_tahun') || document.getElementById('jurnal-tahun')?.value || '';
    let list = DB.get('jurnal').slice();
    if (tahun) list = list.filter(j => String(j.tanggal || '').startsWith(String(tahun)));
    if (bulan && tahun) list = list.filter(j => String(j.tanggal || '').startsWith(`${tahun}-${bulan}`));
    else if (bulan) {
      const y = tahun || new Date().getFullYear();
      list = list.filter(j => String(j.tanggal || '').startsWith(`${y}-${bulan}`));
    }
    list.sort((a, b) => String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || String(a.noJurnal || '').localeCompare(String(b.noJurnal || '')));
    return { list, bulan, tahun };
  },

  /**
   * Export jurnal ke Excel (CSV UTF-8 BOM, delimiter ; untuk Excel Indonesia)
   * Satu baris per akun (detail entries)
   */
  exportJurnalExcel() {
    const { list, bulan, tahun } = this.getJurnalByPeriode();
    if (!list.length) {
      Utils.showToast('Tidak ada data jurnal untuk periode ini', 'error');
      return;
    }

    const headers = [
      'No Jurnal', 'Tanggal', 'Tipe', 'No Transaksi', 'Status', 'Keterangan',
      'No Akun', 'Nama Akun', 'Debit', 'Kredit'
    ];

    const esc = (v) => {
      const s = v == null ? '' : String(v);
      if (/[;"\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };

    const rows = [headers.join(';')];
    list.forEach(j => {
      const entries = (j.entries && j.entries.length) ? j.entries : [{ noAkun: '', namaAkun: '', debit: 0, kredit: 0 }];
      entries.forEach(e => {
        rows.push([
          esc(j.noJurnal),
          esc(j.tanggal || ''),
          esc(j.tipeTransaksi || ''),
          esc(j.noTransaksi || ''),
          esc(j.status || ''),
          esc(j.keterangan || ''),
          esc(e.noAkun || ''),
          esc(e.namaAkun || ''),
          esc(Number(e.debit) || 0),
          esc(Number(e.kredit) || 0)
        ].join(';'));
      });
    });

    const bom = '\uFEFF';
    const csv = bom + rows.join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const label = bulan && tahun ? `${tahun}-${bulan}` : (tahun || 'all');
    a.href = url;
    a.download = `Jurnal_Umum_${label}_${Utils.today()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    Utils.showToast(`Excel diunduh (${list.length} jurnal, ${rows.length - 1} baris)`);
  },


  async viewJurnal(id) {
    let j = DB.find('jurnal', id);
    if (!j && typeof DB.fetchRecord === 'function') {
      try { j = await DB.fetchRecord('jurnal', id); } catch (_) {}
    }
    if (!j) {
      Utils.showToast('Jurnal tidak ditemukan', 'error');
      return;
    }
    // Lengkapi noAkun / namaAkun dari master jika kosong (jurnal lama / sync hanya kirim akunId)
    const resolveAkun = (e) => {
      let noAkun = e.noAkun || e.kodeAkun || '';
      let namaAkun = e.namaAkun || e.nama || '';
      if ((!noAkun || !namaAkun) && e.akunId) {
        const a = DB.find('akun', e.akunId);
        if (a) {
          if (!noAkun) noAkun = a.noAkun || '';
          if (!namaAkun) namaAkun = a.namaAkun || a.nama || '';
        }
      }
      return { noAkun, namaAkun };
    };
    const entriesHtml = (j.entries || []).map(e => {
      const { noAkun, namaAkun } = resolveAkun(e);
      return `
      <tr>
        <td>${Utils.escapeHtml(noAkun || '—')}</td>
        <td>${Utils.escapeHtml(namaAkun || (e.akunId ? '(' + e.akunId + ')' : '—'))}</td>
        <td class="text-right">${e.debit ? Utils.formatRupiah(e.debit) : ''}</td>
        <td class="text-right">${e.kredit ? Utils.formatRupiah(e.kredit) : ''}</td>
      </tr>`;
    }).join('');
    const totalD = (j.entries || []).reduce((s, e) => s + (Number(e.debit) || 0), 0);
    const totalK = (j.entries || []).reduce((s, e) => s + (Number(e.kredit) || 0), 0);

    App.openModal(`Jurnal ${Utils.escapeHtml(j.noJurnal || id)}`, `
      <div class="text-sm grid grid-cols-2 gap-2 mb-4">
        <div><span class="text-gray-500">Tanggal:</span> ${Utils.formatDate(j.tanggal)}</div>
        <div><span class="text-gray-500">Status:</span> <span class="badge ${j.status==='Draft'?'badge-warning':'badge-success'}">${Utils.escapeHtml(j.status || '')}</span></div>
        <div><span class="text-gray-500">Tipe:</span> ${Utils.escapeHtml(j.tipeTransaksi || '')}</div>
        <div><span class="text-gray-500">No. Transaksi:</span> ${Utils.escapeHtml(j.noTransaksi || '')}</div>
        <div class="col-span-2"><span class="text-gray-500">Keterangan:</span> ${Utils.escapeHtml(j.keterangan || '-')}</div>
      </div>
      <table class="data-table">
        <thead><tr><th>No. Akun</th><th>Nama Akun</th><th class="text-right">Debit</th><th class="text-right">Kredit</th></tr></thead>
        <tbody>${entriesHtml || '<tr><td colspan="4" class="text-center text-gray-400">Tidak ada baris</td></tr>'}</tbody>
        <tfoot>
          <tr class="font-bold border-t-2">
            <td colspan="2" class="text-right">Total</td>
            <td class="text-right">${Utils.formatRupiah(totalD)}</td>
            <td class="text-right">${Utils.formatRupiah(totalK)}</td>
          </tr>
        </tfoot>
      </table>
      ${Math.abs(totalD - totalK) > 1 ? '<p class="mt-2 text-danger-500 text-sm"><i class="fas fa-exclamation-triangle"></i> Debit ≠ Kredit!</p>' : ''}
    `, null);
    document.getElementById('modal-save')?.classList.add('hidden');
  },

  async approveJurnal(id) {
    let j = DB.find('jurnal', id);
    if (!j && typeof DB.fetchRecord === 'function') {
      try { j = await DB.fetchRecord('jurnal', id); } catch (_) {}
    }
    if (!j) {
      Utils.showToast('Jurnal tidak ditemukan. Muat ulang halaman.', 'error');
      return;
    }
    if (typeof this.isPosJurnal === 'function' && this.isPosJurnal(j)) {
      Utils.showToast('Jurnal POS dikelola sistem. Tidak perlu approve manual.', 'error');
      return;
    }
    if (j.status === 'Posted' || j.status === 'Approved') {
      Utils.showToast('Jurnal sudah Posted', 'error');
      return;
    }
    const totalD = (j.entries || []).reduce((s, e) => s + (Number(e.debit) || 0), 0);
    const totalK = (j.entries || []).reduce((s, e) => s + (Number(e.kredit) || 0), 0);
    if (!(j.entries || []).length) {
      Utils.showToast('Jurnal kosong (tidak ada baris akun). Tidak bisa diposting.', 'error');
      return;
    }
    if (Math.abs(totalD - totalK) > 1) {
      Utils.showToast('Jurnal tidak seimbang. Tidak bisa diposting.', 'error');
      return;
    }
    if (!Utils.confirm('Approve dan post jurnal ini?\n\nSetelah Posted, faktur/transaksi sumber tidak bisa dihapus sampai di-Unpost.')) return;
    try {
      if (typeof DB.updateAsync === 'function') {
        await DB.updateAsync('jurnal', id, { status: 'Posted', postedAt: new Date().toISOString() });
      } else {
        DB.update('jurnal', id, { status: 'Posted', postedAt: new Date().toISOString() });
      }
      Utils.showToast('Jurnal berhasil di-posting. Transaksi sumber terkunci.');
      App.navigate('jurnal');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal posting jurnal', 'error');
    }
  },

  async unpostJurnal(id) {
    let j = DB.find('jurnal', id);
    if (!j && typeof DB.fetchRecord === 'function') {
      try { j = await DB.fetchRecord('jurnal', id); } catch (_) {}
    }
    if (!j) {
      Utils.showToast('Jurnal tidak ditemukan. Muat ulang halaman.', 'error');
      return;
    }
    if (typeof this.isPosJurnal === 'function' && this.isPosJurnal(j)) {
      Utils.showToast('Jurnal POS terkunci. Koreksi hanya lewat Kasir POS → Riwayat (Edit/Hapus).', 'error');
      return;
    }
    if (j.status !== 'Posted' && j.status !== 'Approved') {
      Utils.showToast('Hanya jurnal Posted yang bisa di-Unpost', 'error');
      return;
    }
    if (!Utils.confirm('Unpost jurnal ini?\n\nStatus kembali ke Draft. Transaksi sumber bisa diubah/dihapus lagi.')) return;
    try {
      if (typeof DB.updateAsync === 'function') {
        await DB.updateAsync('jurnal', id, { status: 'Draft', postedAt: null, unpostedAt: new Date().toISOString() });
      } else {
        DB.update('jurnal', id, { status: 'Draft', postedAt: null, unpostedAt: new Date().toISOString() });
      }
      Utils.showToast('Jurnal berhasil di-Unpost (status Draft)');
      App.navigate('jurnal');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal unpost jurnal', 'error');
    }
  },

  async deleteJurnal(id) {
    let j = DB.find('jurnal', id);
    if (!j && typeof DB.fetchRecord === 'function') {
      try { j = await DB.fetchRecord('jurnal', id); } catch (_) {}
    }
    if (!j) {
      Utils.showToast('Jurnal tidak ditemukan. Muat ulang halaman.', 'error');
      return;
    }
    if (typeof this.isModuleGeneratedJurnal === 'function' && this.isModuleGeneratedJurnal(j)) {
      Utils.showToast(
        'Jurnal ini dibentuk modul transaksi. Hapus lewat modul asal (Faktur, Pengiriman, Kas & Bank, dll.), bukan dari Jurnal Umum.',
        'error'
      );
      return;
    }
    if (j.status === 'Posted' || j.status === 'Approved') {
      Utils.showToast('Jurnal Posted tidak bisa dihapus. Unpost terlebih dahulu.', 'error');
      return;
    }
    if (!Utils.confirm('Hapus jurnal draft ini?')) return;
    try {
      if (typeof DB.removeAsync === 'function') {
        await DB.removeAsync('jurnal', id);
      } else {
        DB.remove('jurnal', id);
      }
      Utils.showToast('Jurnal dihapus');
      App.navigate('jurnal');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menghapus jurnal', 'error');
    }
  },

  isPosJurnal(j) {
    return false; // modul POS dihapus
  },

  /** Jurnal dari modul transaksi — hapus/edit hanya lewat modul asal */
  isModuleGeneratedJurnal(j) {
    if (!j) return false;
    if (j.isClosing === true || j.tipeTransaksi === 'Penutupan Buku') return false;
    const tipe = String(j.tipeTransaksi || '').trim();
    const MODULE_TIPES = [
      'Pembelian', 'Penjualan', 'Pengiriman', 'Penerimaan',
      'Penerimaan Kas', 'Pengeluaran Kas',
      'POS', 'POS-HPP',
      'Perolehan Aset', 'Penyusutan', 'Disposal', 'Pelepasan Aset'
    ];
    if (MODULE_TIPES.includes(tipe)) return true;
    const MANUAL_TIPES = ['Manual', 'Penyesuaian', 'Saldo Awal', 'Koreksi', 'Memorial', ''];
    if (tipe && !MANUAL_TIPES.includes(tipe)) return true;
    const sumber = String(j.sumber || '').trim().toUpperCase();
    if (sumber && !['MANUAL', 'JURNAL', 'JURNAL_UMUM'].includes(sumber)) return true;
    return false;
  },

  isLockedByPostedJurnal(noTransaksi) {
    if (!noTransaksi) return false;
    const key = String(noTransaksi).trim();
    return DB.get('jurnal').some(j =>
      (j.status === 'Posted' || j.status === 'Approved') &&
      (String(j.noTransaksi || '') === key || String(j.noJurnal || '') === key)
    );
  },

  /** Cek record transaksi terkunci (berdasarkan noTransaksi / noBukti / posNo / sumber POS) */
  isRecordLocked(record) {
    if (!record) return false;
    if (typeof Penutupan !== 'undefined' && Penutupan.isDateLocked(record.tanggal)) return true;
    // (modul POS dihapus — kunci hanya lewat jurnal Posted)
    const keys = [record.noTransaksi, record.noBukti, record.posNo].filter(Boolean);
    if (keys.some(k => this.isLockedByPostedJurnal(k))) return true;
    // Cari jurnal Posted yang mereferensikan posId
    if (record.posId) {
      const pid = String(record.posId);
      const locked = (DB.get('jurnal') || []).some(j =>
        (j.status === 'Posted' || j.status === 'Approved') &&
        String(j.posId || '') === pid
      );
      if (locked) return true;
    }
    return false;
  },


  // ========== BUKU BESAR ==========
});
