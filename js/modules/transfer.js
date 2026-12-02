/** Transfer stok antar cabang — SimpleFinaure */
const TransferModule = {
  async ensureData() {
    if (typeof CabangModule !== 'undefined' && CabangModule.load) await CabangModule.load();
    if (typeof DB.ensureCollections === 'function') {
      await DB.ensureCollections(['transferCabang', 'produk'], { limit: 500, maxAgeMs: 15_000 });
    }
  },

  getBranches() {
    return (typeof CabangModule !== 'undefined' && CabangModule.branches) ? CabangModule.branches : [];
  },

  esc(s) {
    if (s == null) return '';
    return String(s).replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
  },

  statusBadge(s) {
    const map = { Draft: 'bg-gray-100 text-gray-600', Dikirim: 'bg-amber-50 text-amber-700', Diterima: 'bg-emerald-50 text-emerald-700' };
    return `<span class="inline-flex px-2 py-0.5 rounded text-xs font-medium ${map[s] || 'bg-gray-100'}">${this.esc(s || 'Draft')}</span>`;
  },

  async render(container) {
    await this.ensureData();
    const list = (DB.get('transferCabang') || []).slice().sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
    const user = DB.currentUser || {};
    const mine = (user.branch_id && !user.isHq && user.role !== 'admin')
      ? list.filter(t => String(t.asal_id) === String(user.branch_id) || String(t.tujuan_id) === String(user.branch_id))
      : list;
    const rows = mine.map(t => `
      <tr class="border-b border-gray-50 text-sm">
        <td class="px-3 py-2 font-mono text-xs">${this.esc(t.noTransfer)}</td>
        <td class="px-3 py-2 font-mono text-xs">${this.esc(t.noSuratJalan || '—')}</td>
        <td class="px-3 py-2">${this.esc(t.tanggal)}</td>
        <td class="px-3 py-2">${this.esc(t.asalNama || '—')}</td>
        <td class="px-3 py-2">${this.esc(t.tujuanNama || '—')}</td>
        <td class="px-3 py-2">${(t.items || []).length} item</td>
        <td class="px-3 py-2">${this.statusBadge(t.status)}</td>
        <td class="px-3 py-2 text-right whitespace-nowrap">
          <button type="button" onclick="TransferModule.view('${this.esc(t.id)}')" class="text-primary-600 px-1" title="Lihat barang"><i class="fas fa-eye"></i></button>
          <button type="button" onclick="Print.printTransfer('${this.esc(t.id)}')" class="text-primary-600 px-1" title="Cetak surat pengiriman"><i class="fas fa-print"></i></button>
          ${t.status === 'Draft' ? `<button type="button" onclick="TransferModule.setStatus('${this.esc(t.id)}','Dikirim')" class="text-amber-600 px-1" title="Kirim"><i class="fas fa-truck"></i></button>` : ''}
          ${t.status === 'Dikirim' ? `<button type="button" onclick="TransferModule.setStatus('${this.esc(t.id)}','Diterima')" class="text-emerald-600 px-1" title="Terima"><i class="fas fa-check"></i></button>` : ''}
          ${t.status === 'Diterima' ? `<button type="button" onclick="TransferModule.setStatus('${this.esc(t.id)}','Dikirim')" class="text-amber-700 px-1" title="Rollback ke Dikirim"><i class="fas fa-undo"></i></button>` : ''}
          ${t.status === 'Dikirim' ? `<button type="button" onclick="TransferModule.setStatus('${this.esc(t.id)}','Draft')" class="text-gray-600 px-1" title="Rollback ke Draft"><i class="fas fa-undo"></i></button>` : ''}
          ${t.status === 'Draft' ? `<button type="button" onclick="TransferModule.remove('${this.esc(t.id)}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>` : ''}
        </td>
      </tr>`).join('') || '<tr><td colspan="7" class="text-center text-gray-400 py-10">Belum ada transfer</td></tr>';

    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-xl font-bold text-gray-800">Transfer Antar Cabang</h2>
            <p class="text-sm text-gray-500">Pindah stok tanpa jual-beli. Dikirim mengurangi asal, diterima menambah tujuan.</p>
          </div>
          <button type="button" onclick="TransferModule.openForm()" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm">Transfer Baru</button>
        </div>
        <div class="bg-white rounded-xl border overflow-hidden">
          <table class="w-full text-left min-w-[700px]">
            <thead class="text-xs uppercase text-gray-500 bg-gray-50"><tr>
              <th class="px-3 py-3">No</th><th class="px-3 py-3">Surat Jalan</th><th class="px-3 py-3">Tanggal</th><th class="px-3 py-3">Asal</th><th class="px-3 py-3">Tujuan</th><th class="px-3 py-3">Item</th><th class="px-3 py-3">Status</th><th></th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  },

  openForm() {
    const branches = this.getBranches();
    const user = DB.currentUser || {};
    const produk = DB.get('produk') || [];
    const branchOpts = branches.map(b => `<option value="${this.esc(b.id)}">${this.esc(b.kode || '')} — ${this.esc(b.nama)}</option>`).join('');
    const prodOpts = produk.map(p => `<option value="${this.esc(p.id)}">${this.esc(p.namaProduk)}</option>`).join('');
    window._trfProdOpts = prodOpts;
    const body = `
      <div class="space-y-3 text-sm">
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs mb-1">Cabang asal *</label>
            <select name="asal_id" class="w-full border rounded-lg px-2 py-1.5" ${user.branch_id && !user.isHq && user.role !== 'admin' ? 'disabled' : ''}>
              ${branchOpts}
            </select>
            ${user.branch_id && !user.isHq && user.role !== 'admin' ? `<input type="hidden" name="asal_id" value="${this.esc(user.branch_id)}">` : ''}
          </div>
          <div>
            <label class="block text-xs mb-1">Cabang tujuan *</label>
            <select name="tujuan_id" class="w-full border rounded-lg px-2 py-1.5">${branchOpts}</select>
          </div>
          <div>
            <label class="block text-xs mb-1">Tanggal *</label>
            <input name="tanggal" type="date" value="${new Date().toISOString().slice(0, 10)}" class="w-full border rounded-lg px-2 py-1.5">
          </div>
          <div>
            <label class="block text-xs mb-1">No. Surat Jalan *</label>
            <input name="noSuratJalan" class="w-full border rounded-lg px-2 py-1.5" placeholder="SJ-TRF/001">
          </div>
          <div class="col-span-2">
            <label class="block text-xs mb-1">Catatan</label>
            <input name="catatan" class="w-full border rounded-lg px-2 py-1.5">
          </div>
        </div>
        <div class="flex items-center justify-between">
          <h4 class="font-medium">Barang</h4>
          <button type="button" onclick="TransferModule.addLine()" class="text-primary-600 text-xs"><i class="fas fa-plus"></i> Tambah produk</button>
        </div>
        <table class="w-full text-sm" id="trf-items">
          <thead><tr class="text-xs text-gray-500"><th class="text-left">Produk</th><th width="90">Qty</th><th width="30"></th></tr></thead>
          <tbody></tbody>
        </table>
      </div>`;
    App.openModal('Transfer Baru', body, () => this.saveForm());
    if (user.branch_id) {
      const sel = document.querySelector('#modal-body [name="asal_id"]');
      if (sel) sel.value = user.branch_id;
    }
    this.addLine();
  },

  addLine() {
    const tbody = document.querySelector('#trf-items tbody');
    if (!tbody) return;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="py-1 pr-2"><select class="trf-produk w-full border rounded px-2 py-1">${window._trfProdOpts || ''}</select></td>
      <td class="py-1 pr-2"><input type="number" min="1" value="1" class="trf-qty w-full border rounded px-2 py-1"></td>
      <td class="py-1"><button type="button" class="text-red-500" onclick="this.closest('tr').remove()"><i class="fas fa-times"></i></button></td>`;
    tbody.appendChild(tr);
  },

  async saveForm() {
    const form = document.getElementById('modal-body');
    const asalId = form.querySelector('input[type="hidden"][name="asal_id"]')?.value || form.querySelector('select[name="asal_id"]')?.value;
    const tujuanId = form.querySelector('[name="tujuan_id"]')?.value;
    const noSuratJalan = (form.querySelector('[name="noSuratJalan"]')?.value || '').trim();
    if (!asalId || !tujuanId) return Utils.showToast('Pilih cabang asal dan tujuan', 'error');
    if (asalId === tujuanId) return Utils.showToast('Asal dan tujuan harus berbeda', 'error');
    if (!noSuratJalan) return Utils.showToast('No. Surat Jalan wajib', 'error');
    const items = [];
    form.querySelectorAll('#trf-items tbody tr').forEach(tr => {
      const produkId = tr.querySelector('.trf-produk')?.value;
      const qty = Number(tr.querySelector('.trf-qty')?.value) || 0;
      if (!produkId || qty < 1) return;
      const prod = (DB.get('produk') || []).find(p => String(p.id) === String(produkId));
      const stock = typeof Utils.getStockByBranch === 'function' ? Utils.getStockByBranch(produkId, asalId) : { saldo: 0 };
      if (qty > (stock.saldo || 0)) {
        items.push({ _err: `${prod?.namaProduk || 'Produk'}: stok asal ${stock.saldo || 0}` });
        return;
      }
      items.push({ produkId, namaProduk: prod ? prod.namaProduk : '', kuantitas: qty });
    });
    if (items.some(i => i._err)) return Utils.showToast(items.find(i => i._err)._err, 'error');
    if (!items.length) return Utils.showToast('Minimal 1 produk', 'error');
    const branches = this.getBranches();
    const asal = branches.find(b => String(b.id) === String(asalId));
    const tujuan = branches.find(b => String(b.id) === String(tujuanId));
    const data = {
      noTransfer: 'TRF-' + Date.now().toString().slice(-6),
      noSuratJalan,
      tanggal: form.querySelector('[name="tanggal"]')?.value,
      asal_id: asalId,
      asalNama: asal ? asal.nama : '',
      tujuan_id: tujuanId,
      tujuanNama: tujuan ? tujuan.nama : '',
      items,
      catatan: form.querySelector('[name="catatan"]')?.value || '',
      status: 'Draft',
      created_at: new Date().toISOString()
    };
    try {
      if (typeof DB.addAsync === 'function') await DB.addAsync('transferCabang', data);
      else DB.add('transferCabang', data);
      Utils.showToast('Transfer dibuat (Draft)');
      App.closeModal();
      App.navigate('transfer-cabang');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menyimpan', 'error');
    }
  },

  view(id) {
    const t = (DB.get('transferCabang') || []).find(x => String(x.id) === String(id));
    if (!t) return;
    const rows = (t.items || []).map(it => `
      <tr class="border-b">
        <td class="px-2 py-1.5">${this.esc(it.namaProduk || it.produkId)}</td>
        <td class="px-2 py-1.5 text-right">${it.kuantitas || 0}</td>
      </tr>`).join('') || '<tr><td colspan="2" class="text-center text-gray-400 py-4">Tidak ada barang</td></tr>';
    const body = `
      <div class="text-sm space-y-2">
        <p><strong>${this.esc(t.noTransfer)}</strong> · SJ ${this.esc(t.noSuratJalan || '—')}</p>
        <p>${this.esc(t.asalNama || '—')} → ${this.esc(t.tujuanNama || '—')} · ${this.statusBadge(t.status)}</p>
        <table class="w-full mt-2">
          <thead><tr class="text-xs text-gray-500"><th class="text-left px-2 py-1">Produk</th><th class="text-right px-2 py-1">Qty</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        ${t.catatan ? `<p class="text-gray-500 mt-2">${this.esc(t.catatan)}</p>` : ''}
        <button type="button" onclick="Print.printTransfer('${this.esc(t.id)}')" class="mt-3 px-3 py-1.5 bg-primary-600 text-white rounded text-xs"><i class="fas fa-print"></i> Cetak Surat Pengiriman</button>
      </div>`;
    App.openModal('Detail Transfer', body, null);
    const saveBtn = document.getElementById('modal-save');
    if (saveBtn) saveBtn.classList.add('hidden');
  },

  async setStatus(id, status) {
    const t = (DB.get('transferCabang') || []).find(x => String(x.id) === String(id));
    if (!t) return;
    if (!confirm(`Ubah status menjadi ${status}?`)) return;
    try {
      if (typeof DB.updateAsync === 'function') await DB.updateAsync('transferCabang', t.id, { status, updated_at: new Date().toISOString() });
      else DB.update('transferCabang', t.id, { status });
      Utils.showToast('Status: ' + status);
      App.navigate('transfer-cabang');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal', 'error');
    }
  },

  async remove(id) {
    if (!confirm('Hapus transfer Draft?')) return;
    try {
      if (typeof DB.removeAsync === 'function') await DB.removeAsync('transferCabang', id);
      else DB.remove('transferCabang', id);
      Utils.showToast('Transfer dihapus');
      App.navigate('transfer-cabang');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal', 'error');
    }
  },

  async renderLaporan(container) {
    await this.ensureData();
    container.innerHTML = '<div class="p-8 text-center text-gray-400"><i class="fas fa-spinner fa-spin"></i> Mengambil stok dari server...</div>';
    let rows = [];
    let fromServer = false;
    if (DB.isServerMode && DB.token) {
      try {
        const res = await fetch('/api/stock/by-branch', { headers: { Authorization: 'Bearer ' + DB.token }, cache: 'no-store' });
        const json = await res.json();
        if (res.ok) { rows = json.rows || []; fromServer = true; }
      } catch (_) {}
    }
    if (!fromServer && typeof Utils.ensureStockSources === 'function') {
      await Utils.ensureStockSources();
    }
    const produk = DB.get('produk') || [];
    const branches = this.getBranches();
    const head = branches.map(b => `<th class="px-2 py-2 text-right">${this.esc(b.nama)}</th>`).join('');
    const body = produk.map(p => {
      let total = 0;
      const cells = branches.map(b => {
        const hit = rows.find(r => String(r.produkId) === String(p.id) && String(r.branch_id || '') === String(b.id));
        const saldo = hit ? Number(hit.saldo) || 0 : (fromServer ? 0 : (Utils.getStockByBranch ? Utils.getStockByBranch(p.id, b.id).saldo : 0));
        total += saldo;
        return `<td class="px-2 py-1.5 text-right ${saldo < 0 ? 'text-red-600' : ''}">${saldo}</td>`;
      }).join('');
      return `<tr class="border-b text-sm"><td class="px-2 py-1.5">${this.esc(p.sku || '')}</td><td class="px-2 py-1.5">${this.esc(p.namaProduk)}</td>${cells}<td class="px-2 py-1.5 text-right font-semibold">${total}</td></tr>`;
    }).join('') || '<tr><td colspan="6" class="text-center text-gray-400 py-8">Belum ada produk</td></tr>';
    container.innerHTML = `
      <div class="bg-white rounded-xl border overflow-hidden">
        <div class="px-5 py-4 border-b">
          <h3 class="font-semibold">Stok per Cabang</h3>
          <p class="text-xs text-gray-500">${fromServer ? 'Diambil langsung dari database server.' : 'Dari cache browser (server tidak terjangkau).'}</p>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left min-w-[600px]">
            <thead class="text-xs uppercase text-gray-500 bg-gray-50"><tr>
              <th class="px-2 py-2">SKU</th><th class="px-2 py-2">Produk</th>${head}<th class="px-2 py-2 text-right">Total</th>
            </tr></thead>
            <tbody>${body}</tbody>
          </table>
        </div>
      </div>`;
  }
};
window.TransferModule = TransferModule;
