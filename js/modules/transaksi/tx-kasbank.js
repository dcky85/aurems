/**
 * Transaksi — Kas & Bank
 * Extends global Transaksi
 */
Object.assign(Transaksi, {
  getKasBankDateFilter() {
    return {
      from: sessionStorage.getItem('kb_date_from') || '',
      to: sessionStorage.getItem('kb_date_to') || ''
    };
  },

  applyKasBankDateFilter() {
    const from = document.getElementById('kb-date-from')?.value || '';
    const to = document.getElementById('kb-date-to')?.value || '';
    sessionStorage.setItem('kb_date_from', from);
    sessionStorage.setItem('kb_date_to', to);
    App.navigate('kasbank');
  },

  clearKasBankDateFilter() {
    sessionStorage.removeItem('kb_date_from');
    sessionStorage.removeItem('kb_date_to');
    App.navigate('kasbank');
  },

  async renderKasBank(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    const dateF = this.getKasBankDateFilter();
    const pageData = await this._loadPage('kasbank', 'kasbank');
    let all = pageData.items || [];
    // Filter dari tanggal — sampai tanggal (pada halaman saat ini)
    if (dateF.from) {
      all = all.filter(k => String(k.tanggal || '') >= dateF.from);
    }
    if (dateF.to) {
      all = all.filter(k => String(k.tanggal || '') <= dateF.to);
    }
    const totalAll = pageData.total || all.length;
    const tipeOpts = [...new Set(all.map(k => k.tipe).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const filters = [{ key: 'tipe', label: 'Tipe', options: tipeOpts }];
    const items = TableUI.process('kasbank', all, ['noBukti', 'noTransaksi', 'pemohon', 'namaAkunKas', 'keterangan', 'tipe'], filters);

    const rows = items.map(k => `<tr>
      <td>${Utils.escapeHtml(k.noBukti || k.noTransaksi)}</td>
      <td>${Utils.formatDate(k.tanggal)}</td>
      <td class="text-xs text-gray-600">${Utils.escapeHtml(this.formatBranch(k))}</td>
      <td><span class="badge badge-info">${Utils.escapeHtml(k.tipe)}</span></td>
      <td>${Utils.escapeHtml(k.pemohon || '-')}</td>
      <td>${Utils.escapeHtml(k.namaAkunKas || '-')}</td>
      <td class="text-right font-semibold">${Utils.formatRupiah(k.nilai)}</td>
      <td class="actions">
        <button onclick="Transaksi.viewKasBank('${k.id}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
        <button onclick="Transaksi.editKasBank('${k.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>
        <button onclick="Transaksi.removeTransaksi('kasbank','${k.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-8">Tidak ada data${dateF.from || dateF.to ? ' pada rentang tanggal ini' : ''}</td></tr>`;

    const dateActive = dateF.from || dateF.to;
    const rangeLabel = dateActive
      ? `${dateF.from ? Utils.formatDate(dateF.from) : '…'} s/d ${dateF.to ? Utils.formatDate(dateF.to) : '…'}`
      : '';

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-semibold">Kas & Bank <span class="text-gray-400 font-normal">(${items.length}${dateActive || items.length !== totalAll ? ` / ${totalAll}` : ''})</span></h3>
            ${dateActive ? `<p class="text-xs text-primary-600 mt-0.5"><i class="fas fa-calendar-alt"></i> Periode: ${rangeLabel}</p>` : ''}
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="App.navigate('histori-kas')" class="px-4 py-2 border border-primary-600 text-primary-700 hover:bg-primary-50 rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-history"></i> Histori Kas & Bank
            </button>
            <button type="button" onclick="Transaksi.addKasBank()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-plus"></i> Transaksi Baru
            </button>
          </div>
        </div>
        <div class="px-5 py-3 border-b bg-white flex flex-wrap items-end gap-3">
          <div>
            <label class="text-xs text-gray-500 block mb-1">Dari tanggal</label>
            <input type="date" id="kb-date-from" value="${dateF.from}" class="border rounded-lg px-2 py-1.5 text-sm">
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Sampai tanggal</label>
            <input type="date" id="kb-date-to" value="${dateF.to}" class="border rounded-lg px-2 py-1.5 text-sm">
          </div>
          <button type="button" onclick="Transaksi.applyKasBankDateFilter()" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm">
            <i class="fas fa-filter"></i> Terapkan
          </button>
          ${dateActive ? `<button type="button" onclick="Transaksi.clearKasBankDateFilter()" class="px-3 py-1.5 border border-gray-300 hover:bg-gray-50 rounded-lg text-sm text-gray-600">
            <i class="fas fa-times"></i> Reset tanggal
          </button>` : ''}
        </div>
        ${TableUI.toolbar('kasbank', { searchPlaceholder: 'Cari no. bukti, pemohon, akun...', filters, total: all.length, shown: items.length })}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('kasbank','noBukti','No. Bukti')}
              ${TableUI.th('kasbank','tanggal','Tanggal')}
              ${TableUI.th('kasbank','branchKode','Cabang')}
              ${TableUI.th('kasbank','tipe','Tipe')}
              ${TableUI.th('kasbank','pemohon','Pemohon/Penerima')}
              ${TableUI.th('kasbank','namaAkunKas','Akun Kas/Bank')}
              ${TableUI.th('kasbank','nilai','Nilai','text-right')}
              <th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  },


  /** Akun lawan default: Piutang 1-1200 / Hutang 2-1000 */
  getDefaultLawanAkun(tipe) {
    const akun = DB.get('akun') || [];
    if (tipe === 'Penerimaan Piutang') {
      return akun.find(a => a.noAkun === '1-1200')
        || akun.find(a => (a.namaAkun || '').toLowerCase().includes('piutang usaha'))
        || akun.find(a => (a.namaAkun || '').toLowerCase().includes('piutang'));
    }
    if (tipe === 'Pembayaran Hutang') {
      return akun.find(a => a.noAkun === '2-1000')
        || akun.find(a => (a.namaAkun || '').toLowerCase().includes('hutang usaha'))
        || akun.find(a => (a.namaAkun || '').toLowerCase().includes('hutang'));
    }
    return null;
  },

  /** Isi otomatis baris akun lawan di form Kas & Bank */
  applyDefaultLawanAkun(tipe) {
    const akun = this.getDefaultLawanAkun(tipe);
    if (!akun) return false;
    const form = document.getElementById('modal-body');
    if (!form) return false;
    const rows = form.querySelectorAll('#kas-items tbody tr');
    if (!rows.length) {
      this.addKasLine({ akunId: akun.id, nilai: 0 });
      return true;
    }
    // Isi baris pertama jika kosong, atau paksa untuk tipe Piutang/Hutang
    const sel = rows[0].querySelector('.kas-akun');
    if (sel && (!sel.value || tipe === 'Penerimaan Piutang' || tipe === 'Pembayaran Hutang')) {
      sel.value = String(akun.id);
      if (sel.value !== String(akun.id)) {
        // option mungkin belum ada — set lewat option
        const opt = Array.from(sel.options).find(o => String(o.value) === String(akun.id));
        if (opt) sel.value = opt.value;
      }
    }
    this.recalcKasLines();
    return true;
  },

  addKasBank(prefill = {}) {
    this.openKasBankForm(null, prefill);
  },

  async openKasBankForm(editId, prefill = {}) {
    const existing = editId ? DB.find('kasbank', editId) : null;
    const isEdit = !!existing;
    const akunKas = DB.get('akun').filter(a => a.tingkat == 4 && (String(a.noAkun).startsWith('1-1') || (a.namaAkun || '').toLowerCase().includes('kas') || (a.namaAkun || '').toLowerCase().includes('bank')));
    const akunAll = DB.get('akun').filter(a => a.tingkat == 4);
    const proyekOpts = DB.get('proyek').map(pr =>
      `<option value="${pr.id}" ${((existing && String(existing.proyekId) === String(pr.id)) || (!existing && String(prefill.proyekId) === String(pr.id))) ? 'selected' : ''}>${Utils.escapeHtml(pr.noProyek)} - ${Utils.escapeHtml(pr.namaProyek)}</option>`
    ).join('');
    let noTrans = existing ? (existing.noBukti || existing.noTransaksi) : (prefill.noBukti || '');
    if (!existing && !prefill.noBukti) {
      try { noTrans = await DB.fetchNextDocNo('kasbank', Utils.today()); }
      catch (e) { noTrans = Utils.generateNo('KB', (DB.load().counters || {}).kasbank || 1); }
    }
    const tipeVal = existing?.tipe || prefill.tipe || 'Pengeluaran Kas';

    window._akunTransOpts = akunAll.map(a =>
      `<option value="${a.id}" data-no="${Utils.escapeHtml(a.noAkun)}" data-nama="${Utils.escapeHtml(a.namaAkun)}">${a.noAkun} - ${Utils.escapeHtml(a.namaAkun)}</option>`
    ).join('');

    // Prefill items: from existing.items, or single akun from old format / prefill
    let initItems = [];
    if (existing) {
      if (existing.items && existing.items.length) {
        initItems = existing.items;
      } else if (existing.akunTransaksiId) {
        initItems = [{
          akunId: existing.akunTransaksiId,
          noAkun: existing.noAkunTransaksi || '',
          namaAkun: existing.namaAkunTransaksi || '',
          nilai: existing.nilai || 0
        }];
      }
    } else if (prefill.akunTransaksiId || prefill.nilai) {
      let akunId = prefill.akunTransaksiId || '';
      let namaAkun = prefill.namaAkunTransaksi || '';
      let noAkun = '';
      // Auto-isi akun lawan untuk tipe Piutang / Hutang jika belum diisi
      if (!akunId) {
        if (prefill.tipe === 'Penerimaan Piutang') {
          const a = DB.get('akun').find(x => x.noAkun === '1-1200' || (x.namaAkun || '').toLowerCase().includes('piutang'));
          if (a) { akunId = a.id; namaAkun = a.namaAkun; noAkun = a.noAkun; }
        } else if (prefill.tipe === 'Pembayaran Hutang') {
          const a = DB.get('akun').find(x => x.noAkun === '2-1000' || (x.namaAkun || '').toLowerCase().includes('hutang usaha'));
          if (a) { akunId = a.id; namaAkun = a.namaAkun; noAkun = a.noAkun; }
        }
      } else {
        const a = DB.find('akun', akunId);
        if (a) { noAkun = a.noAkun || ''; namaAkun = namaAkun || a.namaAkun; }
      }
      initItems = [{
        akunId,
        noAkun,
        namaAkun,
        nilai: prefill.nilai || 0
      }];
    }

    App.openModal(isEdit ? `Edit Kas & Bank ${Utils.escapeHtml(noTrans)}` : (prefill.tipe ? 'Pembayaran / Penerimaan' : 'Transaksi Kas & Bank'), `
      <div class="form-grid mb-4">
        <div class="form-group"><label>Tipe Transaksi *</label>
          <select name="tipe" required onchange="Transaksi.applyDefaultLawanAkun(this.value)">
            <option value="Penerimaan Kas" ${tipeVal === 'Penerimaan Kas' ? 'selected' : ''}>Penerimaan Kas</option>
            <option value="Pengeluaran Kas" ${tipeVal === 'Pengeluaran Kas' ? 'selected' : ''}>Pengeluaran Kas</option>
            <option value="Pembayaran Hutang" ${tipeVal === 'Pembayaran Hutang' ? 'selected' : ''}>Pembayaran Hutang</option>
            <option value="Penerimaan Piutang" ${tipeVal === 'Penerimaan Piutang' ? 'selected' : ''}>Penerimaan Piutang</option>
            <option value="Transfer Bank" ${tipeVal === 'Transfer Bank' ? 'selected' : ''}>Transfer Bank</option>
          </select>
        </div>
        <div class="form-group"><label>No. Bukti</label><input name="noBukti" value="${Utils.escapeHtml(noTrans)}"></div>
        <div class="form-group"><label>Tanggal *</label><input type="date" name="tanggal" value="${existing ? (existing.tanggal || '') : (prefill.tanggal || Utils.today())}" required></div>
        <div class="form-group"><label>Proyek <span class="text-amber-600 text-xs">(wajib utk biaya proyek)</span></label><select name="proyekId"><option value="">-- Pilih --</option>${proyekOpts}</select></div>
        <div class="form-group"><label>Pemohon/Penerima</label><input name="pemohon" value="${Utils.escapeHtml(existing?.pemohon || prefill.pemohon || '')}"></div>
        <div class="form-group"><label>No. Transaksi Ref</label><input name="noTransaksi" value="${Utils.escapeHtml(existing?.noTransaksi || prefill.noTransaksi || '')}" ${prefill.refId ? 'readonly class="bg-gray-50"' : ''}></div>
        <div class="form-group col-span-full"><label>Akun Kas/Bank *</label>
          <select name="akunKasId" required>
            <option value="">-- Pilih --</option>
            ${akunKas.map(a => `<option value="${a.id}" ${(existing && String(existing.akunKasId) === String(a.id)) || (!existing && prefill.akunKasId && String(prefill.akunKasId) === String(a.id)) ? 'selected' : ''}>${a.noAkun} - ${Utils.escapeHtml(a.namaAkun)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group col-span-full"><label>Uraian / Keterangan</label><input name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || prefill.keterangan || '')}"></div>
        <div class="form-group col-span-full"><label>Catatan</label><textarea name="catatan" rows="2">${Utils.escapeHtml(existing?.catatan || prefill.catatan || '')}</textarea></div>
      </div>
      <input type="hidden" name="refId" value="${existing?.refId || prefill.refId || ''}">
      <input type="hidden" name="refTipe" value="${existing?.refTipe || prefill.refTipe || ''}">

      <div class="mb-2 flex justify-between items-center">
        <h4 class="font-medium text-sm">Akun Transaksi <span class="text-gray-400 font-normal">(bisa lebih dari satu)</span></h4>
        <button type="button" onclick="Transaksi.addKasLine()" class="text-sm text-primary-600"><i class="fas fa-plus"></i> Tambah Akun</button>
      </div>
      <div class="line-items overflow-x-auto">
        <table id="kas-items" class="w-full text-sm">
          <thead>
            <tr class="bg-gray-50">
              <th class="text-left p-2">Akun Transaksi</th>
              <th class="text-right p-2" width="140">Nilai</th>
              <th width="40"></th>
            </tr>
          </thead>
          <tbody></tbody>
          <tfoot>
            <tr class="border-t font-semibold">
              <td class="p-2 text-right">Total</td>
              <td class="p-2 text-right" id="kas-total">Rp 0</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    `, () => {
      const form = document.getElementById('modal-body');
      const tipe = form.querySelector('[name="tipe"]').value;
      const akunKasId = form.querySelector('[name="akunKasId"]').value;
      if (!akunKasId) { Utils.showToast('Akun Kas/Bank wajib dipilih', 'error'); return; }

      // Auto pilih akun piutang/hutang jika tipe sesuai & baris kosong
      if (tipe === 'Penerimaan Piutang' || tipe === 'Pembayaran Hutang') {
        Transaksi.applyDefaultLawanAkun(tipe);
      }

      const lineItems = [];
      form.querySelectorAll('#kas-items tbody tr').forEach(tr => {
        const sel = tr.querySelector('.kas-akun');
        let akunId = sel?.value;
        const nilai = Utils.parseNumber(tr.querySelector('.kas-nilai')?.value);
        // Fallback terakhir: inject default lawan
        if (!akunId && nilai > 0 && (tipe === 'Penerimaan Piutang' || tipe === 'Pembayaran Hutang')) {
          const def = Transaksi.getDefaultLawanAkun(tipe);
          if (def) {
            akunId = def.id;
            if (sel) sel.value = String(def.id);
          }
        }
        if (akunId && nilai > 0) {
          const opt = sel?.options?.[sel.selectedIndex];
          const akun = DB.find('akun', akunId);
          lineItems.push({
            akunId,
            noAkun: akun?.noAkun || opt?.dataset?.no || '',
            namaAkun: akun?.namaAkun || opt?.dataset?.nama || opt?.text || '',
            nilai
          });
        }
      });
      if (!lineItems.length) {
        Utils.showToast('Minimal 1 akun transaksi dengan nilai > 0', 'error');
        return;
      }

      const totalNilai = lineItems.reduce((s, it) => s + (Number(it.nilai) || 0), 0);
      const akunKas = DB.find('akun', akunKasId);
      const proyekId = form.querySelector('[name="proyekId"]').value;
      const data = {
        tipe,
        noBukti: form.querySelector('[name="noBukti"]').value,
        noTransaksi: form.querySelector('[name="noTransaksi"]').value || form.querySelector('[name="noBukti"]').value,
        tanggal: form.querySelector('[name="tanggal"]').value,
        proyekId: proyekId || '',
        pemohon: form.querySelector('[name="pemohon"]').value,
        akunKasId,
        namaAkunKas: akunKas?.namaAkun || '',
        // backward compat single fields from first line
        akunTransaksiId: lineItems[0].akunId,
        namaAkunTransaksi: lineItems.map(it => it.namaAkun).join(', '),
        nilai: totalNilai,
        items: lineItems,
        keterangan: form.querySelector('[name="keterangan"]').value,
        catatan: form.querySelector('[name="catatan"]').value,
        refId: form.querySelector('[name="refId"]').value || '',
        refTipe: form.querySelector('[name="refTipe"]')?.value || ''
      };

      const isMasuk = ['Penerimaan Kas', 'Penerimaan Piutang'].includes(tipe);
      const entries = [];
      const pack = (akunId, debit, kredit, hint) => {
        const a = DB.find('akun', akunId);
        return {
          akunId,
          noAkun: (hint && hint.noAkun) || a?.noAkun || '',
          namaAkun: (hint && hint.namaAkun) || a?.namaAkun || '',
          debit: Number(debit) || 0,
          kredit: Number(kredit) || 0
        };
      };
      if (isMasuk) {
        entries.push(pack(akunKasId, totalNilai, 0, { noAkun: akunKas?.noAkun, namaAkun: akunKas?.namaAkun }));
        lineItems.forEach(it => entries.push(pack(it.akunId, 0, it.nilai, it)));
      } else {
        lineItems.forEach(it => entries.push(pack(it.akunId, it.nilai, 0, it)));
        entries.push(pack(akunKasId, 0, totalNilai, { noAkun: akunKas?.noAkun, namaAkun: akunKas?.namaAkun }));
      }
      const jurnalKey = data.noBukti || data.noTransaksi;

      if (!data.proyekId && (tipe === 'Pengeluaran Kas' || tipe === 'Pembayaran Hutang')) {
        Utils.showToast('Tips: isi Proyek agar pengeluaran masuk Laporan Proyek / biaya proyek.', 'error');
      }

      (async () => {
        try {
          const result = await Transaksi.saveWithJurnal('kasbank', data, isEdit, editId, {
            tipe,
            noTransaksi: jurnalKey,
            tanggal: data.tanggal,
            entries,
            keterangan: data.keterangan
          });
          if (result.locked) Utils.showToast(isEdit ? 'Kas/Bank diupdate (jurnal Posted tidak diubah)' : 'Kas/Bank disimpan');
          else Utils.showToast(isEdit ? 'Kas/Bank & jurnal draft diupdate' : 'Transaksi kas/bank berhasil disimpan & jurnal dibuat');
          App.closeModal();
          App.navigate('kasbank');
        } catch (e) {
          Utils.showToast(e.message || 'Gagal menyimpan kas/bank', 'error');
        }
      })();
    });

    setTimeout(() => {
      if (initItems.length) {
        initItems.forEach(it => {
          // Pastikan Penerimaan Piutang selalu pakai akun piutang jika kosong
          if ((!it.akunId) && (tipeVal === 'Penerimaan Piutang' || tipeVal === 'Pembayaran Hutang')) {
            const def = Transaksi.getDefaultLawanAkun(tipeVal);
            if (def) {
              it.akunId = def.id;
              it.namaAkun = def.namaAkun;
              it.noAkun = def.noAkun;
            }
          }
          Transaksi.addKasLine(it);
        });
      } else {
        const def = Transaksi.getDefaultLawanAkun(tipeVal);
        Transaksi.addKasLine(def ? { akunId: def.id, nilai: '' } : null);
      }
      Transaksi.applyDefaultLawanAkun(tipeVal);
      Transaksi.recalcKasLines();
    }, 80);
  },

  addKasLine(itemData = null) {
    const tbody = document.querySelector('#kas-items tbody');
    if (!tbody) return;
    const tr = document.createElement('tr');
    const opts = window._akunTransOpts || '';
    const selVal = itemData?.akunId || '';
    const nilaiVal = itemData?.nilai != null ? itemData.nilai : '';
    tr.innerHTML = `
      <td class="p-1">
        <select class="kas-akun w-full border rounded px-2 py-1.5 text-sm" onchange="Transaksi.recalcKasLines()">
          <option value="">-- Pilih akun --</option>
          ${opts}
        </select>
      </td>
      <td class="p-1">
        <input type="number" class="kas-nilai w-full border rounded px-2 py-1.5 text-sm text-right" min="0" step="any" value="${nilaiVal}" oninput="Transaksi.recalcKasLines()" placeholder="0">
      </td>
      <td class="p-1 text-center">
        <button type="button" onclick="this.closest('tr').remove(); Transaksi.recalcKasLines();" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-times"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
    if (selVal) {
      const sel = tr.querySelector('.kas-akun');
      sel.value = String(selVal);
    }
  },

  recalcKasLines() {
    let total = 0;
    document.querySelectorAll('#kas-items tbody tr').forEach(tr => {
      total += Utils.parseNumber(tr.querySelector('.kas-nilai')?.value);
    });
    const el = document.getElementById('kas-total');
    if (el) el.textContent = Utils.formatRupiah(total);
  },

  viewKasBank(id) {
    const k = DB.find('kasbank', id);
    if (!k) return;
    let items = k.items;
    if (!items || !items.length) {
      items = k.akunTransaksiId ? [{
        namaAkun: k.namaAkunTransaksi || '-',
        noAkun: k.noAkunTransaksi || '',
        nilai: k.nilai
      }] : [];
    }
    const itemsHtml = items.map((it, i) => `
      <tr>
        <td class="text-center">${i + 1}</td>
        <td>${Utils.escapeHtml(it.noAkun || '')}</td>
        <td>${Utils.escapeHtml(it.namaAkun || '-')}</td>
        <td class="text-right">${Utils.formatRupiah(it.nilai)}</td>
      </tr>
    `).join('') || '<tr><td colspan="4" class="text-center text-gray-400">Tidak ada detail</td></tr>';

    App.openModal('Detail Kas & Bank', `
      <div class="text-sm space-y-3">
        <div class="grid grid-cols-2 gap-2">
          <div><span class="text-gray-500">No. Bukti:</span> <strong>${Utils.escapeHtml(k.noBukti || k.noTransaksi)}</strong></div>
          <div><span class="text-gray-500">Tanggal:</span> ${Utils.formatDate(k.tanggal)}</div>
          <div><span class="text-gray-500">Tipe:</span> ${Utils.escapeHtml(k.tipe)}</div>
          <div><span class="text-gray-500">Total:</span> <strong>${Utils.formatRupiah(k.nilai)}</strong></div>
          <div><span class="text-gray-500">Pemohon:</span> ${Utils.escapeHtml(k.pemohon || '-')}</div>
          <div><span class="text-gray-500">Akun Kas/Bank:</span> ${Utils.escapeHtml(k.namaAkunKas || '-')}</div>
          <div class="col-span-2"><span class="text-gray-500">Keterangan:</span> ${Utils.escapeHtml(k.keterangan || '-')}</div>
        </div>
        <div>
          <h4 class="font-medium text-sm mb-2">Detail Akun Transaksi</h4>
          <table class="data-table">
            <thead><tr><th>No</th><th>No. Akun</th><th>Nama Akun</th><th class="text-right">Nilai</th></tr></thead>
            <tbody>${itemsHtml}</tbody>
            <tfoot><tr class="font-semibold"><td colspan="3" class="text-right">Total</td><td class="text-right">${Utils.formatRupiah(k.nilai)}</td></tr></tfoot>
          </table>
        </div>
      </div>
    `, null);
    document.getElementById('modal-save').classList.add('hidden');
  }
});
