/**
 * POS — transaction list, view/edit/delete, print & email
 * Extends global PosModule (classic script, no bundler required)
 */
Object.assign(PosModule, {
  async renderTransactionPage(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    if (typeof DB !== 'undefined' && DB._collectionFetchedAt) {
      DB._collectionFetchedAt.posTransaksi = 0;
    }
    await this.ensureData();
    if (typeof DB.ensureCollections === 'function') {
      try { await DB.ensureCollections(['jurnal'], { limit: 300, maxAgeMs: 30_000 }); } catch (_) {}
    }

    const f = this.listFilters || { q: '', from: '', to: '', branch: '', tipe: '', sort: 'tanggal_desc' };
    const loadInfo = await this.loadAllPosTransactions({ filters: { q: f.q, from: f.from, to: f.to } });
    let list = (loadInfo.items || []).slice();
    const user = DB.currentUser || {};
    const isBranchOnly = user.branch_id && !user.isHq && user.role !== 'admin' && !(user.permissions || []).includes('*');

    // Filter cabang user
    if (isBranchOnly) {
      list = list.filter(tx => !tx.branch_id || String(tx.branch_id) === String(user.branch_id));
    }
    // Filter cabang manual (admin)
    if (f.branch) {
      if (f.branch === 'HQ') list = list.filter(tx => !tx.branch_id || tx.branchKode === 'HQ' || tx.branchNama === 'HQ');
      else list = list.filter(tx => String(tx.branch_id) === String(f.branch));
    }
    // Filter tipe
    if (f.tipe) {
      list = list.filter(tx => String(tx.tipe || '') === f.tipe);
    }
    // Client search tambahan
    if (f.q) {
      const qq = f.q.toLowerCase();
      list = list.filter(tx =>
        [tx.noTransaksi, tx.namaMember, tx.noMember, tx.planNama, tx.keterangan]
          .filter(Boolean).some(v => String(v).toLowerCase().includes(qq))
      );
    }
    // Client date filter (jika server tidak filter)
    if (f.from) list = list.filter(tx => String(tx.tanggal || '') >= f.from);
    if (f.to) list = list.filter(tx => String(tx.tanggal || '') <= f.to);

    // Urut
    const sortKey = f.sort || 'tanggal_desc';
    list.sort((a, b) => {
      if (sortKey === 'tanggal_asc') {
        return String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || String(a.noTransaksi || '').localeCompare(String(b.noTransaksi || ''));
      }
      if (sortKey === 'nilai_desc') return (Number(b.harga) || 0) - (Number(a.harga) || 0);
      if (sortKey === 'nilai_asc') return (Number(a.harga) || 0) - (Number(b.harga) || 0);
      if (sortKey === 'no_asc') return String(a.noTransaksi || '').localeCompare(String(b.noTransaksi || ''));
      if (sortKey === 'no_desc') return String(b.noTransaksi || '').localeCompare(String(a.noTransaksi || ''));
      // default tanggal_desc
      return String(b.tanggal || '').localeCompare(String(a.tanggal || '')) ||
        String(b.created_at || '').localeCompare(String(a.created_at || '')) ||
        String(b.noTransaksi || '').localeCompare(String(a.noTransaksi || ''));
    });

    this._posListCount = list.length;
    this._posServerTotal = loadInfo.total;

    const branches = this.getBranches();
    const branchOpts = branches.map(b =>
      `<option value="${this.esc(b.id)}" ${String(f.branch) === String(b.id) ? 'selected' : ''}>${this.esc(b.kode)} — ${this.esc(b.nama)}</option>`
    ).join('');

    const rows = list.map(tx => {
      const locked = this.isPosLocked(tx);
      const j = this.findPosJurnal(tx);
      const jBadge = j
        ? `<span class="text-[10px] px-1.5 py-0.5 rounded ${j.status === 'Posted' || j.status === 'Approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">${this.esc(j.status || 'Draft')}</span>`
        : '<span class="text-[10px] text-gray-400">—</span>';
      const tipeLabel = tx.tipe === 'membership_renew' ? 'Perpanjang' : tx.tipe === 'merchandise' ? 'Barang' : tx.tipe === 'mixed' ? 'Campur' : 'Baru';
      return `
      <tr class="border-b border-gray-50 text-sm hover:bg-gray-50/80">
        <td class="px-3 py-2.5 font-mono text-xs">${this.esc(tx.noTransaksi)}</td>
        <td class="px-3 py-2.5 whitespace-nowrap">${this.formatDate(tx.tanggal)}</td>
        <td class="px-3 py-2.5">${this.esc(tx.namaMember || '—')}<div class="text-xs text-gray-400 font-mono">${this.esc(tx.noMember || '')}</div></td>
        <td class="px-3 py-2.5">${this.esc(tx.planNama || '—')}</td>
        <td class="px-3 py-2.5 text-xs">${this.esc(tx.branchKode || tx.branchNama || '—')}</td>
        <td class="px-3 py-2.5 text-right font-medium">${this.formatRp(tx.harga)}</td>
        <td class="px-3 py-2.5 text-xs">${tipeLabel}</td>
        <td class="px-3 py-2.5">${jBadge}</td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <button type="button" onclick="PosModule.viewTransaction('${this.esc(tx.id)}')" class="text-primary-600 px-1.5" title="Lihat"><i class="fas fa-eye"></i></button>
          ${locked
            ? `<button type="button" disabled class="text-gray-300 px-1.5 cursor-not-allowed" title="Jurnal Posted"><i class="fas fa-edit"></i></button>
               <button type="button" disabled class="text-gray-300 px-1.5 cursor-not-allowed" title="Jurnal Posted"><i class="fas fa-trash"></i></button>`
            : `<button type="button" onclick="PosModule.editTransaction('${this.esc(tx.id)}')" class="text-primary-600 px-1.5" title="Ubah"><i class="fas fa-edit"></i></button>
               <button type="button" onclick="PosModule.deleteTransaction('${this.esc(tx.id)}')" class="text-danger-500 px-1.5" title="Hapus"><i class="fas fa-trash"></i></button>`
          }
        </td>
      </tr>`;
    }).join('') || '<tr><td colspan="9" class="text-center text-gray-400 py-12">Tidak ada transaksi sesuai filter</td></tr>';

    const serverNote = loadInfo.serverOk
      ? `Server: <strong>${loadInfo.total}</strong> record`
      : `<span class="text-amber-600">Server tidak terbaca${loadInfo.error ? ': ' + this.esc(loadInfo.error) : ''} — menampilkan cache lokal</span>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        <div class="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="font-semibold text-gray-800">Transaksi POS</h3>
            <p class="text-xs text-gray-500 mt-0.5">
              Filter: <strong>${list.length}</strong> ditampilkan · ${serverNote}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="App.navigate('pos')" class="px-3 py-1.5 text-sm border border-primary-600 text-primary-700 hover:bg-primary-50 rounded-lg">
              <i class="fas fa-cash-register mr-1"></i> Ke Kasir
            </button>
            <button type="button" onclick="PosModule.resetListFilters()" class="px-3 py-1.5 text-sm border rounded-lg hover:bg-gray-50">Reset</button>
            <button type="button" onclick="App.navigate('pos-transaksi')" class="px-3 py-1.5 text-sm bg-primary-600 hover:bg-primary-700 text-white rounded-lg">
              <i class="fas fa-sync-alt mr-1"></i> Refresh
            </button>
          </div>
        </div>

        <div class="px-4 py-3 border-b bg-gray-50 flex flex-wrap gap-2 items-end">
          <div class="min-w-[140px] flex-1">
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Cari</label>
            <input id="pos-f-q" type="text" value="${this.esc(f.q || '')}" placeholder="No / nama / member…"
              class="w-full border rounded-lg px-2 py-1.5 text-sm" onkeydown="if(event.key==='Enter')PosModule.applyListFilters()">
          </div>
          <div>
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Dari</label>
            <input id="pos-f-from" type="date" value="${this.esc(f.from || '')}" class="border rounded-lg px-2 py-1.5 text-sm">
          </div>
          <div>
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Sampai</label>
            <input id="pos-f-to" type="date" value="${this.esc(f.to || '')}" class="border rounded-lg px-2 py-1.5 text-sm">
          </div>
          ${!isBranchOnly ? `
          <div>
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Cabang</label>
            <select id="pos-f-branch" class="border rounded-lg px-2 py-1.5 text-sm">
              <option value="">Semua</option>
              <option value="HQ" ${f.branch === 'HQ' ? 'selected' : ''}>HQ</option>
              ${branchOpts}
            </select>
          </div>` : ''}
          <div>
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Tipe</label>
            <select id="pos-f-tipe" class="border rounded-lg px-2 py-1.5 text-sm">
              <option value="">Semua</option>
              <option value="membership_new" ${f.tipe === 'membership_new' ? 'selected' : ''}>Member Baru</option>
              <option value="membership_renew" ${f.tipe === 'membership_renew' ? 'selected' : ''}>Perpanjang</option>
              <option value="merchandise" ${f.tipe === 'merchandise' ? 'selected' : ''}>Barang</option>
              <option value="mixed" ${f.tipe === 'mixed' ? 'selected' : ''}>Campur</option>
            </select>
          </div>
          <div>
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Urut</label>
            <select id="pos-f-sort" class="border rounded-lg px-2 py-1.5 text-sm">
              <option value="tanggal_desc" ${sortKey === 'tanggal_desc' ? 'selected' : ''}>Tanggal terbaru</option>
              <option value="tanggal_asc" ${sortKey === 'tanggal_asc' ? 'selected' : ''}>Tanggal terlama</option>
              <option value="nilai_desc" ${sortKey === 'nilai_desc' ? 'selected' : ''}>Nilai terbesar</option>
              <option value="nilai_asc" ${sortKey === 'nilai_asc' ? 'selected' : ''}>Nilai terkecil</option>
              <option value="no_desc" ${sortKey === 'no_desc' ? 'selected' : ''}>No. POS ↓</option>
              <option value="no_asc" ${sortKey === 'no_asc' ? 'selected' : ''}>No. POS ↑</option>
            </select>
          </div>
          <button type="button" onclick="PosModule.applyListFilters()" class="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-sm">
            <i class="fas fa-filter mr-1"></i> Terapkan
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left min-w-[800px]">
            <thead class="text-xs uppercase text-gray-500 bg-gray-50 border-b">
              <tr>
                <th class="px-3 py-3">No. POS</th>
                <th class="px-3 py-3">Tanggal</th>
                <th class="px-3 py-3">Member</th>
                <th class="px-3 py-3">Paket</th>
                <th class="px-3 py-3">Cabang</th>
                <th class="px-3 py-3 text-right">Nilai</th>
                <th class="px-3 py-3">Tipe</th>
                <th class="px-3 py-3">Jurnal</th>
                <th class="px-3 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  },

  applyListFilters() {
    this.listFilters = {
      q: (document.getElementById('pos-f-q')?.value || '').trim(),
      from: document.getElementById('pos-f-from')?.value || '',
      to: document.getElementById('pos-f-to')?.value || '',
      branch: document.getElementById('pos-f-branch')?.value || '',
      tipe: document.getElementById('pos-f-tipe')?.value || '',
      sort: document.getElementById('pos-f-sort')?.value || 'tanggal_desc'
    };
    App.navigate('pos-transaksi');
  },

  resetListFilters() {
    this.listFilters = { q: '', from: '', to: '', branch: '', tipe: '', sort: 'tanggal_desc' };
    App.navigate('pos-transaksi');
  },

  isPosLocked(tx) {
    if (!tx) return false;
    const keys = [tx.noTransaksi, tx.posNo, tx.noBukti].filter(Boolean).map(String);
    const jurnal = DB.get('jurnal') || [];
    return jurnal.some(j =>
      (j.status === 'Posted' || j.status === 'Approved') &&
      keys.some(k => String(j.noTransaksi || '') === k || String(j.noJurnal || '') === k)
    );
  },

  findPosJurnal(tx) {
    if (!tx) return null;
    const keys = [tx.noTransaksi].filter(Boolean).map(String);
    const jurnal = DB.get('jurnal') || [];
    return jurnal.find(j =>
      keys.some(k => String(j.noTransaksi || '') === k) ||
      (tx.id && String(j.posId || '') === String(tx.id))
    ) || null;
  },

  getPosById(id) {
    return (DB.get('posTransaksi') || []).find(x => String(x.id) === String(id)) || null;
  },

  async showAllTransactions() {
    await this.ensureData();
    if (typeof DB.ensureCollections === 'function') {
      try { await DB.ensureCollections(['jurnal'], { limit: 300, maxAgeMs: 30_000 }); } catch (_) {}
    }
    const loadInfo = await this.loadAllPosTransactions(true);
    let list = (loadInfo.items || DB.get('posTransaksi') || []).slice();
    const user = DB.currentUser || {};
    const isBranchOnly = user.branch_id && !user.isHq && user.role !== 'admin' && !(user.permissions || []).includes('*');
    if (isBranchOnly) {
      list = list.filter(tx => !tx.branch_id || String(tx.branch_id) === String(user.branch_id));
    }
    list.sort((a, b) =>
      String(b.tanggal || '').localeCompare(String(a.tanggal || '')) ||
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );

    const rows = list.map(tx => {
      const locked = this.isPosLocked(tx);
      const j = this.findPosJurnal(tx);
      const jBadge = j
        ? `<span class="text-[10px] px-1.5 py-0.5 rounded ${j.status === 'Posted' || j.status === 'Approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">${this.esc(j.status || 'Draft')}</span>`
        : '<span class="text-[10px] text-gray-400">—</span>';
      return `
      <tr class="border-b border-gray-50 text-sm hover:bg-gray-50">
        <td class="px-3 py-2 font-mono text-xs">${this.esc(tx.noTransaksi)}</td>
        <td class="px-3 py-2">${this.formatDate(tx.tanggal)}</td>
        <td class="px-3 py-2">${this.esc(tx.namaMember)}<div class="text-xs text-gray-400 font-mono">${this.esc(tx.noMember || '')}</div></td>
        <td class="px-3 py-2">${this.esc(tx.planNama || '—')}</td>
        <td class="px-3 py-2 text-xs">${this.esc(tx.branchKode || tx.branchNama || '—')}</td>
        <td class="px-3 py-2 text-right font-medium">${this.formatRp(tx.harga)}</td>
        <td class="px-3 py-2 text-xs">${tx.tipe === 'membership_renew' ? 'Perpanjang' : tx.tipe === 'merchandise' ? 'Barang' : tx.tipe === 'mixed' ? 'Campur' : 'Baru'}</td>
        <td class="px-3 py-2">${jBadge}</td>
        <td class="px-3 py-2 text-right whitespace-nowrap">
          <button type="button" onclick="PosModule.viewTransaction('${this.esc(tx.id)}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
          ${locked
            ? `<button type="button" disabled class="text-gray-300 px-1 cursor-not-allowed" title="Jurnal sudah Posted — unpost dulu"><i class="fas fa-edit"></i></button>
               <button type="button" disabled class="text-gray-300 px-1 cursor-not-allowed" title="Jurnal sudah Posted — unpost dulu"><i class="fas fa-trash"></i></button>`
            : `<button type="button" onclick="PosModule.editTransaction('${this.esc(tx.id)}')" class="text-primary-600 px-1" title="Ubah"><i class="fas fa-edit"></i></button>
               <button type="button" onclick="PosModule.deleteTransaction('${this.esc(tx.id)}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>`
          }
        </td>
      </tr>`;
    }).join('') || '<tr><td colspan="9" class="text-center text-gray-400 py-8">Belum ada transaksi POS</td></tr>';

    const html = `
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" id="pos-list-modal">
        <div class="bg-white rounded-2xl shadow-xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
          <div class="px-5 py-4 border-b flex items-center justify-between gap-3">
            <div>
              <h3 class="font-semibold text-gray-800">Kelola Transaksi POS</h3>
              <p class="text-xs text-gray-500">${list.length} transaksi · ubah/hapus hanya jika jurnal masih Draft</p>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="PosModule.showAllTransactions()" class="text-xs px-2 py-1 border rounded-lg hover:bg-gray-50"><i class="fas fa-sync-alt"></i> Refresh</button>
              <button type="button" onclick="document.getElementById('pos-list-modal').remove()" class="text-gray-400 hover:text-gray-600 text-lg leading-none px-2">&times;</button>
            </div>
          </div>
          <div class="overflow-auto flex-1 p-2">
            <table class="w-full text-left">
              <thead class="text-xs uppercase text-gray-500 bg-gray-50 sticky top-0">
                <tr>
                  <th class="px-3 py-2">No. POS</th>
                  <th class="px-3 py-2">Tanggal</th>
                  <th class="px-3 py-2">Member</th>
                  <th class="px-3 py-2">Paket</th>
                  <th class="px-3 py-2">Cabang</th>
                  <th class="px-3 py-2 text-right">Nilai</th>
                  <th class="px-3 py-2">Tipe</th>
                  <th class="px-3 py-2">Jurnal</th>
                  <th class="px-3 py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      </div>`;
    document.getElementById('pos-list-modal')?.remove();
    document.body.insertAdjacentHTML('beforeend', html);
  },

  showSuccessActions(tx) {
    const email = tx.memberEmail || '';
    const body = `
      <div class="space-y-4 text-sm">
        <div class="bg-emerald-50 border border-emerald-100 rounded-lg p-3 text-emerald-800">
          <i class="fas fa-check-circle"></i> Transaksi <strong>${this.esc(tx.noTransaksi)}</strong> berhasil disimpan.
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="PosModule.printReceipt('${this.esc(tx.id)}')" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
            <i class="fas fa-print"></i> Cetak Bukti
          </button>
          <button type="button" onclick="PosModule.sendEmailReceipt('${this.esc(tx.id)}')" class="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-sm flex items-center gap-2">
            <i class="fas fa-envelope"></i> Kirim Email
          </button>
        </div>
        ${email ? `<p class="text-xs text-gray-500">Email member: ${this.esc(email)}</p>` : '<p class="text-xs text-amber-600">Member belum memiliki email. Isi manual saat kirim.</p>'}
      </div>`;
    if (typeof App !== 'undefined' && App.openModal) {
      App.openModal('Transaksi Berhasil', body, null);
      const saveBtn = document.getElementById('modal-save');
      if (saveBtn) saveBtn.classList.add('hidden');
    }
  },

  printReceipt(id) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    this.openPrintSizePicker(id);
  },

  openPrintSizePicker(id) {
    const body = `
      <div class="space-y-3">
        <p class="text-sm text-gray-600">Pilih ukuran kertas untuk bukti transaksi.</p>
        <div class="grid grid-cols-3 gap-2">
          <button type="button" onclick="PosModule.doPrintReceipt('${this.esc(id)}','57')" class="border rounded-xl p-3 hover:bg-primary-50 hover:border-primary-500 text-center">
            <div class="font-semibold text-gray-800">57 mm</div>
            <div class="text-[10px] text-gray-400 mt-1">Thermal kecil</div>
          </button>
          <button type="button" onclick="PosModule.doPrintReceipt('${this.esc(id)}','80')" class="border rounded-xl p-3 hover:bg-primary-50 hover:border-primary-500 text-center">
            <div class="font-semibold text-gray-800">80 mm</div>
            <div class="text-[10px] text-gray-400 mt-1">Thermal standar</div>
          </button>
          <button type="button" onclick="PosModule.doPrintReceipt('${this.esc(id)}','A4')" class="border rounded-xl p-3 hover:bg-primary-50 hover:border-primary-500 text-center">
            <div class="font-semibold text-gray-800">A4</div>
            <div class="text-[10px] text-gray-400 mt-1">Dokumen</div>
          </button>
        </div>
      </div>`;
    App.openModal('Cetak Bukti POS', body, null);
  },

  doPrintReceipt(id, size) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    App.closeModal();
    if (typeof Print !== 'undefined' && Print.printPosReceipt) {
      return Print.printPosReceipt(tx, size || '80');
    }
    Utils.showToast('Modul cetak tidak tersedia', 'error');
  },

  async sendEmailReceipt(id) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    const defaultEmail = tx.memberEmail || '';
    const email = prompt('Kirim bukti transaksi ke email:', defaultEmail);
    if (!email) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Utils.showToast('Format email tidak valid', 'error');
    }
    try {
      const res = await fetch('/api/pos/send-receipt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(DB.token ? { Authorization: 'Bearer ' + DB.token } : {})
        },
        body: JSON.stringify({ id: tx.id, email, noTransaksi: tx.noTransaksi })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Gagal mengirim email');
      Utils.showToast(json.message || 'Email berhasil dikirim');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal mengirim email', 'error');
    }
  },

  viewTransaction(id) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    const j = this.findPosJurnal(tx);
    const locked = this.isPosLocked(tx);
    const body = `
      <div class="space-y-3 text-sm">
        <div class="grid grid-cols-2 gap-3">
          <div><span class="text-xs text-gray-500 block">No. POS</span><span class="font-mono font-medium">${this.esc(tx.noTransaksi)}</span></div>
          <div><span class="text-xs text-gray-500 block">Tanggal</span>${this.formatDate(tx.tanggal)}</div>
          <div><span class="text-xs text-gray-500 block">Member</span>${this.esc(tx.namaMember)} <span class="text-xs text-gray-400 font-mono">${this.esc(tx.noMember || '')}</span></div>
          <div><span class="text-xs text-gray-500 block">Paket</span>${this.esc(tx.planNama || '—')}</div>
          <div><span class="text-xs text-gray-500 block">Cabang</span>${this.esc(tx.branchKode || tx.branchNama || '—')}</div>
          <div><span class="text-xs text-gray-500 block">Tipe</span>${tx.tipe === 'membership_renew' ? 'Perpanjang' : 'Member Baru'}</div>
          <div><span class="text-xs text-gray-500 block">Nilai</span><span class="font-semibold text-primary-700">${this.formatRp(tx.harga)}</span></div>
          <div><span class="text-xs text-gray-500 block">Metode Bayar</span>${this.esc(tx.metodeBayar || '—')}</div>
          <div><span class="text-xs text-gray-500 block">Periode</span>${this.formatDate(tx.tglMulai)} — ${this.formatDate(tx.tglBerakhir)}</div>
          <div><span class="text-xs text-gray-500 block">Sisa Kunjungan</span>${tx.sisaKunjungan != null ? tx.sisaKunjungan : '—'}</div>
          <div class="col-span-2"><span class="text-xs text-gray-500 block">Keterangan</span>${this.esc(tx.keterangan || '—')}</div>
          <div><span class="text-xs text-gray-500 block">Jurnal</span>${j ? this.esc(j.noJurnal) + ' · ' + this.esc(j.status) : '—'}${locked ? ' <span class="text-amber-600 text-xs">(terkunci)</span>' : ''}</div>
          <div><span class="text-xs text-gray-500 block">Kasir</span>${this.esc(tx.created_by || '—')}</div>
        </div>
        <div class="flex flex-wrap gap-2 pt-2 border-t">
          <button type="button" onclick="PosModule.printReceipt('${this.esc(tx.id)}')" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs flex items-center gap-1.5">
            <i class="fas fa-print"></i> Cetak Bukti
          </button>
          <button type="button" onclick="PosModule.sendEmailReceipt('${this.esc(tx.id)}')" class="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs flex items-center gap-1.5">
            <i class="fas fa-envelope"></i> Kirim Email
          </button>
        </div>
      </div>`;
    if (typeof App !== 'undefined' && App.openModal) {
      App.openModal('Detail Transaksi POS', body, null);
      const saveBtn = document.getElementById('modal-save');
      if (saveBtn) saveBtn.classList.add('hidden');
    } else {
      alert(body.replace(/<[^>]+>/g, ' '));
    }
  },

  editTransaction(id) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    if (this.isPosLocked(tx)) {
      return Utils.showToast('Jurnal sudah Posted/Approved. Unpost jurnal dulu di Jurnal Umum.', 'error');
    }
    this.editingId = tx.id;

    // Member: prefer data dari master; fallback snapshot di transaksi
    let member = null;
    if (tx.member_id) {
      member = DB.find('member', tx.member_id) || null;
      if (!member) {
        member = {
          id: tx.member_id,
          nama: tx.namaMember || '',
          noMember: tx.noMember || '',
          telepon: tx.memberTelepon || '',
          email: tx.memberEmail || '',
          planNama: tx.planNama || '',
          tglMulai: tx.tglMulai || '',
          tglBerakhir: tx.tglBerakhir || '',
          status: 'aktif'
        };
      }
    }
    // Ada member terdaftar → mode renew (form cari/tampil member). Tanpa member_id → form member baru.
    this.mode = member ? 'renew' : (tx.tipe === 'membership_renew' ? 'renew' : 'new');
    this.selectedMember = member;

    // Keranjang dari items; jika kosong (data lama) bangun ulang dari field ringkas
    let cart = (tx.items || []).map((it, i) => ({
      ...it,
      id: it.id || ('e-' + i),
      jenis: it.jenis || (it.planId || it.plan_id ? 'membership' : 'barang'),
      planId: it.planId || it.plan_id || null,
      planNama: it.planNama || it.nama || '',
      namaProduk: it.namaProduk || it.nama || '',
      qty: Number(it.qty) || 1,
      harga: Number(it.harga) || 0,
      diskon: Number(it.diskon) || 0,
      diskonTipe: it.diskonTipe || 'nominal'
    }));
    if (!cart.length && (tx.plan_id || tx.planNama)) {
      cart = [{
        id: 'e-plan',
        jenis: 'membership',
        planId: tx.plan_id || null,
        planNama: tx.planNama || '',
        planKode: tx.planKode || '',
        mode: tx.tipe === 'membership_renew' ? 'renew' : 'new',
        qty: 1,
        harga: Number(tx.harga) || 0,
        diskon: 0,
        diskonTipe: 'nominal'
      }];
    }
    if (!cart.length && Number(tx.harga) > 0 && !tx.plan_id) {
      cart = [{
        id: 'e-line',
        jenis: 'barang',
        namaProduk: tx.planNama || 'Item POS',
        qty: 1,
        harga: Number(tx.harga) || 0,
        diskon: 0,
        diskonTipe: 'nominal'
      }];
    }
    this.cart = cart;
    this.selectedPlan = cart.find(it => it.jenis === 'membership') || null;
    this.diskonTransaksi = Number(tx.diskonTransaksi) || 0;
    this.diskonTransaksiTipe = tx.diskonTransaksiTipe || 'nominal';
    this.appliedVoucher = tx.voucherId
      ? (DB.find('voucher', tx.voucherId) || { id: tx.voucherId, kode: tx.voucherKode || '' })
      : null;

    this._editMeta = {
      noTransaksi: tx.noTransaksi,
      tanggal: tx.tanggal || this.today(),
      metodeBayar: tx.metodeBayar || 'tunai',
      keterangan: tx.keterangan || '',
      akunKasId: tx.akunKasId || '',
      noAkunKas: tx.noAkunKas || '',
      namaAkunKas: tx.namaAkunKas || '',
      branch_id: tx.branch_id || '',
      closingCoach_id: tx.closingCoach_id || '',
      // snapshot member baru (jika mode new)
      namaMember: tx.namaMember || '',
      noMember: tx.noMember || '',
      memberEmail: tx.memberEmail || '',
      memberTelepon: tx.memberTelepon || '',
      gender: tx.gender || ''
    };
    App.navigate('pos');
    Utils.showToast('Mode ubah: ' + (tx.noTransaksi || id));
  },

  async saveTransactionUpdate(tx, updates) {
    if (this.isPosLocked(tx)) throw new Error('Jurnal terkunci (Posted)');
    const kas = this.getKasAccounts()[0];
    const pend = this.getPendapatanAccount();
    const harga = Number(updates.harga);
    const merged = {
      ...tx,
      tanggal: updates.tanggal,
      harga,
      metodeBayar: updates.metodeBayar,
      planNama: updates.planNama,
      keterangan: updates.keterangan || `POS ${tx.tipe === 'membership_renew' ? 'Perpanjang' : 'Baru'} ${tx.namaMember || ''}`
    };

    let jurnalSpec = null;
    if (kas && pend && harga >= 0) {
      jurnalSpec = {
        tipe: 'POS',
        noTransaksi: merged.noTransaksi,
        tanggal: merged.tanggal,
        entries: [
          { akunId: kas.id, noAkun: kas.noAkun, namaAkun: kas.namaAkun, debit: harga, kredit: 0 },
          { akunId: pend.id, noAkun: pend.noAkun, namaAkun: pend.namaAkun, debit: 0, kredit: harga }
        ],
        keterangan: merged.keterangan
      };
    }

    if (typeof DB.saveTxAsync === 'function') {
      await DB.saveTxAsync('posTransaksi', merged, jurnalSpec);
    } else {
      DB.update('posTransaksi', tx.id, merged);
      if (jurnalSpec && typeof App !== 'undefined' && App.syncJurnal) {
        await App.syncJurnal(jurnalSpec.tipe, jurnalSpec.noTransaksi, jurnalSpec.tanggal, jurnalSpec.entries, jurnalSpec.keterangan);
      }
    }
  },

  async deleteTransaction(id) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    if (this.isPosLocked(tx)) {
      return Utils.showToast('Tidak bisa hapus: jurnal sudah Posted/Approved. Unpost dulu di Jurnal Umum.', 'error');
    }
    const j = this.findPosJurnal(tx);
    const ok = confirm(
      `Hapus transaksi POS ${tx.noTransaksi}?\n\n` +
      `Member: ${tx.namaMember || '-'}\nNilai: ${this.formatRp(tx.harga)}\n` +
      (j ? `Jurnal Draft ${j.noJurnal} juga akan dihapus.\n` : '') +
      `\nPaket membership di daftar Member ikut dibatalkan.`
    );
    if (!ok) return;

    try {
      if (tx.voucherId) {
        const v = DB.find('voucher', tx.voucherId);
        if (v) {
          const upd = { terpakai: Math.max(0, (Number(v.terpakai) || 0) - 1) };
          if (typeof DB.updateAsync === 'function') await DB.updateAsync('voucher', v.id, upd);
          else DB.update('voucher', v.id, upd);
        }
      }

      const memberId = tx.member_id;
      const hasPlan = tx.plan_id || (tx.items || []).some(it => it.jenis === 'membership');
      if (memberId && hasPlan) {
        const member = (DB.get('member') || []).find(x => String(x.id) === String(memberId));
        const others = (DB.get('posTransaksi') || []).filter(p =>
          String(p.id) !== String(tx.id) && String(p.member_id) === String(memberId)
        );
        const isNew = tx.tipe === 'membership_new';
        let paket = member ? MemberModule.paketList(member) : [];
        const linked = paket.filter(p => String(p.pos_id) === String(tx.id));
        if (linked.length) paket = paket.filter(p => String(p.pos_id) !== String(tx.id));
        else if (tx.plan_id) {
          const i = paket.findIndex(p => String(p.plan_id) === String(tx.plan_id) && !p.pos_id);
          if (i >= 0) paket.splice(i, 1);
        }
        if (member && isNew && !others.length && !paket.length) {
          if (typeof DB.removeAsync === 'function') await DB.removeAsync('member', memberId);
          else DB.remove('member', memberId);
        } else if (member) {
          const updated = MemberModule.applyPaket({ ...member }, paket);
          updated.updated_at = new Date().toISOString();
          if (!paket.length) updated.status = 'nonaktif';
          if (typeof DB.updateAsync === 'function') await DB.updateAsync('member', memberId, updated);
          else DB.update('member', memberId, updated);
        }
      }

      if (typeof DB.removeAsync === 'function') await DB.removeAsync('posTransaksi', id);
      else DB.remove('posTransaksi', id);

      // Bersihkan jurnal draft dari cache lokal (server sudah menghapusnya)
      if (j && (j.status === 'Draft' || !j.status)) {
        try {
          const jitems = DB.get('jurnal') || [];
          const filtered = jitems.filter(x => String(x.id) !== String(j.id));
          DB.set('jurnal', filtered);
        } catch (_) {}
      }

      Utils.showToast(`POS ${tx.noTransaksi} dihapus`);
      if (App.currentPage === 'pos-transaksi') App.navigate('pos-transaksi');
      else this.showAllTransactions();
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menghapus', 'error');
    }
  }
});
