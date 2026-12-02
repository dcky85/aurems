/** Modul Master Cabang — status, aktivasi, hapus ketat */
const CabangModule = {
  branches: [],
  async load() {
    if (!DB.isServerMode || !DB.token) { this.branches = []; return; }
    try {
      const res = await fetch('/api/branches', { headers: { Authorization: 'Bearer ' + DB.token } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal load cabang');
      this.branches = data.branches || [];
    } catch (e) {
      console.error(e);
      Utils.showToast(e.message || 'Gagal memuat cabang', 'error');
      this.branches = [];
    }
  },
  esc(s) {
    if (s == null) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },
  statusBadge(b) {
    const st = String(b.status || (b.is_active ? 'active' : 'inactive')).toLowerCase();
    const map = {
      draft: 'bg-gray-100 text-gray-700',
      setup: 'bg-sky-100 text-sky-800',
      active: 'bg-green-100 text-green-800',
      inactive: 'bg-rose-100 text-rose-800'
    };
    const label = { draft: 'Draft', setup: 'Persiapan', active: 'Aktif', inactive: 'Nonaktif' }[st] || st;
    return `<span class="inline-flex px-2 py-0.5 rounded text-xs font-medium ${map[st] || map.draft}">${label}</span>`;
  },
  async render(container) {
    await this.load();
    const isAdmin = DB.currentUser && (DB.currentUser.role === 'admin' || (DB.currentUser.permissions || []).includes('*'));
    const rows = this.branches.map(b => {
      const st = String(b.status || (b.is_active ? 'active' : 'inactive')).toLowerCase();
      let actions = '—';
      if (isAdmin) {
        actions = `
          <button onclick="CabangModule.edit('${b.id}')" class="text-primary-600 hover:text-primary-800 px-1.5" title="Edit"><i class="fas fa-edit"></i></button>`;
        if (!b.is_hq) {
          if (st !== 'active') {
            actions += `<button onclick="CabangModule.activate('${b.id}')" class="text-emerald-600 hover:text-emerald-800 px-1.5" title="Aktifkan"><i class="fas fa-check-circle"></i></button>`;
          } else {
            actions += `<button onclick="CabangModule.deactivate('${b.id}')" class="text-amber-600 hover:text-amber-800 px-1.5" title="Nonaktifkan"><i class="fas fa-ban"></i></button>`;
          }
          actions += `<button onclick="CabangModule.remove('${b.id}')" class="text-danger-500 hover:text-danger-700 px-1.5" title="Hapus permanen (hanya jika kosong)"><i class="fas fa-trash"></i></button>`;
        }
      }
      return `
      <tr class="border-b border-gray-100 hover:bg-gray-50">
        <td class="px-3 py-2.5 font-mono text-sm font-semibold text-primary-700">${this.esc(b.kode)}</td>
        <td class="px-3 py-2.5">
          <div class="font-medium text-gray-800">${this.esc(b.nama)}</div>
          ${b.is_hq ? '<span class="text-xs bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">HQ</span>' : ''}
        </td>
        <td class="px-3 py-2.5 text-sm text-gray-600">${this.esc(b.kota || '—')}</td>
        <td class="px-3 py-2.5 text-sm text-gray-600">${this.esc(b.manager_name || '—')}</td>
        <td class="px-3 py-2.5 text-sm text-gray-600">${this.esc(b.tanggal_buka || '—')}</td>
        <td class="px-3 py-2.5 text-center">${this.statusBadge(b)}</td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">${actions}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-10">Belum ada data cabang</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        <div class="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="font-semibold text-gray-800">Daftar Cabang</h3>
            <p class="text-xs text-gray-500 mt-0.5">Cabang baru berstatus <strong>Persiapan</strong> hingga diaktifkan. Hapus permanen hanya jika tanpa histori.</p>
          </div>
          ${isAdmin ? `<button onclick="CabangModule.add()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm">
            <i class="fas fa-plus mr-1"></i> Tambah Cabang
          </button>` : ''}
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left min-w-[720px]">
            <thead class="text-xs uppercase text-gray-500 bg-gray-50 border-b">
              <tr>
                <th class="px-3 py-3">Kode</th>
                <th class="px-3 py-3">Nama</th>
                <th class="px-3 py-3">Kota</th>
                <th class="px-3 py-3">Penanggung jawab</th>
                <th class="px-3 py-3">Tgl buka</th>
                <th class="px-3 py-3 text-center">Status</th>
                <th class="px-3 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  },
  openForm(branch) {
    const isEdit = !!branch;
    const b = branch || {};
    const st = String(b.status || (b.is_active ? 'active' : 'setup')).toLowerCase();
    const html = `
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" id="cabang-modal">
        <div class="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
          <div class="px-5 py-4 border-b flex items-center justify-between">
            <h3 class="font-semibold text-gray-800">${isEdit ? 'Edit Cabang' : 'Tambah Cabang'}</h3>
            <button onclick="document.getElementById('cabang-modal').remove()" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times"></i></button>
          </div>
          <form id="cabang-form" class="p-5 space-y-4">
            <div class="grid grid-cols-2 gap-3">
              <div><label class="block text-sm font-medium text-gray-700 mb-1">Kode *</label>
                <input name="kode" required maxlength="12" value="${this.esc(b.kode || '')}" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm uppercase" ${b.is_hq ? 'readonly' : ''}></div>
              <div><label class="block text-sm font-medium text-gray-700 mb-1">Nama *</label>
                <input name="nama" required value="${this.esc(b.nama || '')}" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"></div>
            </div>
            <div><label class="block text-sm font-medium text-gray-700 mb-1">Alamat</label>
              <textarea name="alamat" rows="2" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">${this.esc(b.alamat || '')}</textarea></div>
            <div class="grid grid-cols-2 gap-3">
              <div><label class="block text-sm font-medium text-gray-700 mb-1">Kota</label>
                <input name="kota" value="${this.esc(b.kota || '')}" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"></div>
              <div><label class="block text-sm font-medium text-gray-700 mb-1">Tanggal buka</label>
                <input type="date" name="tanggal_buka" value="${this.esc(b.tanggal_buka || '')}" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"></div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div><label class="block text-sm font-medium text-gray-700 mb-1">Telepon</label>
                <input name="telepon" value="${this.esc(b.telepon || '')}" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"></div>
              <div><label class="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input name="email" type="email" value="${this.esc(b.email || '')}" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"></div>
            </div>
            <div><label class="block text-sm font-medium text-gray-700 mb-1">Penanggung jawab (teks, bukan akun login)</label>
              <input name="manager_name" value="${this.esc(b.manager_name || '')}" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"></div>
            <div><label class="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select name="status" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                <option value="draft" ${st === 'draft' ? 'selected' : ''}>Draft</option>
                <option value="setup" ${st === 'setup' || (!isEdit && !b.is_hq) ? 'selected' : ''}>Persiapan (setup)</option>
                <option value="active" ${st === 'active' ? 'selected' : ''}>Aktif</option>
                <option value="inactive" ${st === 'inactive' ? 'selected' : ''}>Nonaktif</option>
              </select>
              <p class="text-[10px] text-gray-400 mt-1">Cabang baru disarankan status Persiapan hingga rekening & user siap. Aktivasi formal lewat tombol Aktifkan.</p>
            </div>
            <div><label class="block text-sm font-medium text-gray-700 mb-1">Catatan</label>
              <input name="catatan" value="${this.esc(b.catatan || '')}" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"></div>
            ${b.is_hq ? '<p class="text-xs text-amber-700 bg-amber-50 px-2 py-1 rounded">Cabang HQ</p>' : ''}
            <div class="flex justify-end gap-2 pt-2 border-t">
              <button type="button" onclick="document.getElementById('cabang-modal').remove()" class="px-4 py-2 text-sm border rounded-lg">Batal</button>
              <button type="submit" class="px-4 py-2 text-sm bg-primary-600 hover:bg-primary-700 text-white rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      </div>`;
    document.getElementById('cabang-modal')?.remove();
    document.body.insertAdjacentHTML('beforeend', html);
    document.getElementById('cabang-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        kode: fd.get('kode'),
        nama: fd.get('nama'),
        alamat: fd.get('alamat'),
        kota: fd.get('kota'),
        telepon: fd.get('telepon'),
        email: fd.get('email'),
        manager_name: fd.get('manager_name'),
        catatan: fd.get('catatan'),
        tanggal_buka: fd.get('tanggal_buka') || null,
        status: fd.get('status') || 'setup',
        is_hq: b.is_hq ? true : false
      };
      try {
        const url = isEdit ? `/api/branches/${b.id}` : '/api/branches';
        const res = await fetch(url, {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + DB.token },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal menyimpan');
        document.getElementById('cabang-modal')?.remove();
        Utils.showToast(data.message || 'Cabang disimpan');
        App.navigate('cabang');
      } catch (err) {
        Utils.showToast(err.message, 'error');
      }
    };
  },
  add() { this.openForm(null); },
  async edit(id) {
    if (!this.branches.length) await this.load();
    const branch = this.branches.find(x => x.id === id);
    if (!branch) return Utils.showToast('Cabang tidak ditemukan', 'error');
    this.openForm(branch);
  },
  async activate(id) {
    if (!confirm('Aktifkan cabang ini? Checklist: minimal 1 user terikat cabang (dan rekening default POS jika master rekening sudah dipakai).')) return;
    try {
      const res = await fetch(`/api/branches/${id}/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + DB.token },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal aktifkan');
      Utils.showToast(data.message || 'Cabang aktif');
      App.navigate('cabang');
    } catch (err) {
      Utils.showToast(err.message, 'error');
    }
  },
  async deactivate(id) {
    if (!confirm('Nonaktifkan cabang? Transaksi baru akan ditolak; histori tetap tersimpan.')) return;
    try {
      const res = await fetch(`/api/branches/${id}/deactivate`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + DB.token }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal nonaktifkan');
      Utils.showToast(data.message || 'Cabang nonaktif');
      App.navigate('cabang');
    } catch (err) {
      Utils.showToast(err.message, 'error');
    }
  },
  async remove(id) {
    if (!confirm('Hapus PERMANEN cabang ini?\nHanya berhasil jika belum ada user dan belum ada histori transaksi.\nJika sudah beroperasi, gunakan Nonaktifkan.')) return;
    try {
      const res = await fetch(`/api/branches/${id}`, { method: 'DELETE', headers: { Authorization: 'Bearer ' + DB.token } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal hapus');
      Utils.showToast(data.message || 'Cabang dihapus');
      App.navigate('cabang');
    } catch (err) {
      Utils.showToast(err.message, 'error');
    }
  }
};
window.CabangModule = CabangModule;
