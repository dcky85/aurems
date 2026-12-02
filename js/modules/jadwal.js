/** Modul Jadwal Kelas — SimpleFinaure */
const JadwalModule = {
  filterTanggal: '',
  filterBranch: '',
  filterStatus: '',
  searchQ: '',

  async ensureData() {
    if (typeof CabangModule !== 'undefined' && CabangModule.load) await CabangModule.load();
    if (typeof DB.ensureCollections === 'function') {
      await DB.ensureCollections(['jadwalKelas', 'coach', 'jenisKelas'], { limit: 500, maxAgeMs: 15_000 });
    }
  },

  getBranches() {
    return (typeof CabangModule !== 'undefined' && CabangModule.branches) ? CabangModule.branches : [];
  },

  getCoaches() {
    const user = DB.currentUser || {};
    return (DB.get('coach') || []).filter(c => {
      const st = String(c.status || 'Aktif').toLowerCase();
      if (!(st === 'aktif' || st === 'active' || !c.status)) return false;
      if (user.branch_id && !user.isHq && user.role !== 'admin') {
        return !c.branch_id || String(c.branch_id) === String(user.branch_id);
      }
      return true;
    }).slice().sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));
  },

  computeStatus(j) {
    if (!j) return 'kosong';
    const now = new Date();
    const end = new Date(`${j.tanggal || ''}T${j.jamSelesai || '23:59'}:00`);
    if (!isNaN(end) && end < now) return 'selesai';
    const kuota = Number(j.kuota) || 0;
    const terisi = Number(j.terisi) || 0;
    if (kuota > 0 && terisi >= kuota) return 'full';
    return 'kosong';
  },

  statusBadge(s) {
    const map = {
      kosong: 'bg-emerald-50 text-emerald-700',
      full: 'bg-red-50 text-red-700',
      selesai: 'bg-gray-100 text-gray-600'
    };
    const label = { kosong: 'Kosong', full: 'Full', selesai: 'Selesai' };
    return `<span class="inline-flex px-2 py-0.5 rounded text-xs font-medium ${map[s] || 'bg-gray-100'}">${label[s] || s}</span>`;
  },

  formatDate(d) {
    if (!d) return '—';
    try {
      const dt = new Date(d);
      return isNaN(dt) ? d : dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (_) { return d; }
  },

  esc(s) {
    if (s == null) return '';
    return String(s).replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
  },

  filtered() {
    let list = DB.get('jadwalKelas') || [];
    const user = DB.currentUser || {};
    if (user.branch_id && !user.isHq && user.role !== 'admin') {
      list = list.filter(j => !j.branch_id || j.branch_id === user.branch_id);
    }
    if (this.filterTanggal) list = list.filter(j => j.tanggal === this.filterTanggal);
    if (this.filterBranch) list = list.filter(j => j.branch_id === this.filterBranch);
    if (this.filterStatus) list = list.filter(j => this.computeStatus(j) === this.filterStatus);
    const q = (this.searchQ || '').trim().toLowerCase();
    if (q) {
      list = list.filter(j =>
        [j.namaKelas, j.coachNama, j.branchNama, j.ruangan].filter(Boolean)
          .some(v => String(v).toLowerCase().includes(q))
      );
    }
    return list.slice().sort((a, b) =>
      String(a.tanggal || '').localeCompare(String(b.tanggal || '')) ||
      String(a.jamMulai || '').localeCompare(String(b.jamMulai || ''))
    );
  },

  async render(container) {
    await this.ensureData();
    const list = this.filtered();
    const branches = this.getBranches();
    const branchOpts = branches.map(b =>
      `<option value="${this.esc(b.id)}" ${this.filterBranch === b.id ? 'selected' : ''}>${this.esc(b.nama)}</option>`
    ).join('');

    const rows = list.map(j => {
      const st = this.computeStatus(j);
      return `
      <tr class="border-b border-gray-50 text-sm hover:bg-gray-50">
        <td class="px-3 py-2.5 whitespace-nowrap">${this.formatDate(j.tanggal)}</td>
        <td class="px-3 py-2.5">${this.esc(j.branchNama || '—')}</td>
        <td class="px-3 py-2.5 font-medium">${this.esc(j.namaKelas)}</td>
        <td class="px-3 py-2.5">${this.esc(j.coachNama || '—')}</td>
        <td class="px-3 py-2.5 whitespace-nowrap">${this.esc(j.jamMulai || '')} – ${this.esc(j.jamSelesai || '')}</td>
        <td class="px-3 py-2.5 text-center">${Number(j.terisi) || 0}/${Number(j.kuota) || 0}</td>
        <td class="px-3 py-2.5">${this.statusBadge(st)}</td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <button type="button" onclick="JadwalModule.openPeserta('${this.esc(j.id)}')" class="text-sky-600 px-1.5" title="Peserta"><i class="fas fa-users"></i></button>
          <button type="button" onclick="JadwalModule.openForm('${this.esc(j.id)}')" class="text-primary-600 px-1.5" title="Edit"><i class="fas fa-edit"></i></button>
          <button type="button" onclick="JadwalModule.remove('${this.esc(j.id)}')" class="text-danger-500 px-1.5" title="Hapus"><i class="fas fa-trash"></i></button>
        </td>
      </tr>`;
    }).join('') || '<tr><td colspan="8" class="text-center text-gray-400 py-10">Belum ada jadwal</td></tr>';

    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2">
              <i class="fas fa-calendar-alt text-primary-600"></i> Jadwal Kelas
            </h2>
            <p class="text-sm text-gray-500">${list.length} jadwal · status otomatis: kosong / full / selesai</p>
          </div>
          <button type="button" onclick="JadwalModule.openForm()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
            <i class="fas fa-plus"></i> Tambah Jadwal
          </button>
          <button type="button" onclick="JadwalModule.openLaporan()" class="px-4 py-2 border border-primary-600 text-primary-700 hover:bg-primary-50 rounded-lg text-sm">
            Laporan
          </button>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-3 flex flex-wrap gap-2 items-end">
          <div>
            <label class="block text-[10px] text-gray-500 mb-1">Tanggal</label>
            <input type="date" value="${this.filterTanggal}" class="border rounded-lg px-2 py-1.5 text-sm" onchange="JadwalModule.filterTanggal=this.value;App.navigate('jadwal-kelas')">
          </div>
          <div>
            <label class="block text-[10px] text-gray-500 mb-1">Lokasi</label>
            <select class="border rounded-lg px-2 py-1.5 text-sm" onchange="JadwalModule.filterBranch=this.value;App.navigate('jadwal-kelas')">
              <option value="">Semua</option>${branchOpts}
            </select>
          </div>
          <div>
            <label class="block text-[10px] text-gray-500 mb-1">Status</label>
            <select class="border rounded-lg px-2 py-1.5 text-sm" onchange="JadwalModule.filterStatus=this.value;App.navigate('jadwal-kelas')">
              <option value="">Semua</option>
              <option value="kosong" ${this.filterStatus === 'kosong' ? 'selected' : ''}>Kosong</option>
              <option value="full" ${this.filterStatus === 'full' ? 'selected' : ''}>Full</option>
              <option value="selesai" ${this.filterStatus === 'selesai' ? 'selected' : ''}>Selesai</option>
            </select>
          </div>
          <div class="flex-1 min-w-[160px]">
            <label class="block text-[10px] text-gray-500 mb-1">Cari</label>
            <input type="text" value="${this.esc(this.searchQ)}" placeholder="Kelas / instruktur..." class="w-full border rounded-lg px-2 py-1.5 text-sm" oninput="JadwalModule.searchQ=this.value;App.navigate('jadwal-kelas')">
          </div>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          <div class="overflow-x-auto">
            <table class="w-full text-left min-w-[800px]">
              <thead class="text-xs uppercase text-gray-500 bg-gray-50 border-b">
                <tr>
                  <th class="px-3 py-3">Tanggal</th>
                  <th class="px-3 py-3">Lokasi</th>
                  <th class="px-3 py-3">Kelas</th>
                  <th class="px-3 py-3">Instruktur</th>
                  <th class="px-3 py-3">Jam</th>
                  <th class="px-3 py-3 text-center">Terisi</th>
                  <th class="px-3 py-3">Status</th>
                  <th class="px-3 py-3"></th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      </div>`;
  },

  openForm(id) {
    const item = id ? (DB.get('jadwalKelas') || []).find(x => String(x.id) === String(id)) : null;
    const branches = this.getBranches();
    const coaches = this.getCoaches();
    const today = new Date().toISOString().slice(0, 10);
    const body = `
      <div class="grid grid-cols-2 gap-3 text-sm">
        <div>
          <label class="block text-xs text-gray-600 mb-1">Tanggal *</label>
          <input name="tanggal" type="date" required value="${item ? item.tanggal : today}" class="w-full border rounded-lg px-3 py-2">
        </div>
        <div>
          <label class="block text-xs text-gray-600 mb-1">Lokasi *</label>
          <select name="branch_id" required class="w-full border rounded-lg px-3 py-2">
            <option value="">— Pilih —</option>
            ${branches.map(b => `<option value="${this.esc(b.id)}" ${item && item.branch_id === b.id ? 'selected' : ''}>${this.esc(b.nama)}</option>`).join('')}
          </select>
        </div>
        <div class="col-span-2">
          <label class="block text-xs text-gray-600 mb-1">Kelas *</label>
          <label class="block text-xs mb-1">Jenis Kelas *</label>
          <select name="namaKelas" required class="w-full border rounded-lg px-3 py-2">
            <option value="">— Pilih —</option>
            ${(DB.get('jenisKelas') || []).filter(j => String(j.is_active) !== '0').map(j =>
              `<option value="${this.esc(j.nama)}" ${item && item.namaKelas === j.nama ? 'selected' : ''}>${this.esc(j.nama)}</option>`
            ).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs text-gray-600 mb-1">Instruktur *</label>
          <select name="coach_id" required class="w-full border rounded-lg px-3 py-2">
            <option value="">— Pilih —</option>
            ${coaches.map(c => `<option value="${this.esc(c.id)}" ${item && String(item.coach_id) === String(c.id) ? 'selected' : ''}>${this.esc(c.nama)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs text-gray-600 mb-1">Tipe</label>
          <select name="tipe" class="w-full border rounded-lg px-3 py-2">
            <option value="group" ${!item || item.tipe !== 'private' ? 'selected' : ''}>Group</option>
            <option value="private" ${item && item.tipe === 'private' ? 'selected' : ''}>Privat</option>
          </select>
        </div>
        <div>
          <label class="block text-xs text-gray-600 mb-1">Jam mulai *</label>
          <input name="jamMulai" type="time" required value="${item ? item.jamMulai || '07:00' : '07:00'}" class="w-full border rounded-lg px-3 py-2">
        </div>
        <div>
          <label class="block text-xs text-gray-600 mb-1">Jam selesai *</label>
          <input name="jamSelesai" type="time" required value="${item ? item.jamSelesai || '08:00' : '08:00'}" class="w-full border rounded-lg px-3 py-2">
        </div>
        <div>
          <label class="block text-xs text-gray-600 mb-1">Kuota *</label>
          <input name="kuota" type="number" min="1" required value="${item ? item.kuota || 8 : 8}" class="w-full border rounded-lg px-3 py-2">
        </div>
        <div>
          <label class="block text-xs text-gray-600 mb-1">Terisi</label>
          <input name="terisi" type="number" min="0" value="${item ? item.terisi || 0 : 0}" class="w-full border rounded-lg px-3 py-2">
        </div>
        <div class="col-span-2">
          <label class="block text-xs text-gray-600 mb-1">Ruangan</label>
          <input name="ruangan" value="${this.esc(item ? item.ruangan : '')}" class="w-full border rounded-lg px-3 py-2" placeholder="Studio A">
        </div>
        <div class="col-span-2">
          <label class="block text-xs text-gray-600 mb-1">Catatan</label>
          <textarea name="catatan" rows="2" class="w-full border rounded-lg px-3 py-2">${this.esc(item ? item.catatan : '')}</textarea>
        </div>
      </div>`;
    App.openModal(item ? 'Ubah Jadwal' : 'Tambah Jadwal', body, () => this.saveForm(item));
  },

  async saveForm(existing) {
    const form = document.getElementById('modal-body');
    const tanggal = form.querySelector('[name="tanggal"]')?.value;
    const branchId = form.querySelector('[name="branch_id"]')?.value;
    const namaKelas = (form.querySelector('[name="namaKelas"]')?.value || '').trim();
    const coachId = form.querySelector('[name="coach_id"]')?.value;
    const jamMulai = form.querySelector('[name="jamMulai"]')?.value;
    const jamSelesai = form.querySelector('[name="jamSelesai"]')?.value;
    const kuota = Number(form.querySelector('[name="kuota"]')?.value) || 0;
    const terisi = Number(form.querySelector('[name="terisi"]')?.value) || 0;
    if (!tanggal || !branchId || !namaKelas || !coachId || !jamMulai || !jamSelesai) {
      return Utils.showToast('Lengkapi field wajib', 'error');
    }
    if (jamSelesai <= jamMulai) return Utils.showToast('Jam selesai harus setelah jam mulai', 'error');
    if (kuota < 1) return Utils.showToast('Kuota minimal 1', 'error');

    const branch = this.getBranches().find(b => b.id === branchId);
    const coach = this.getCoaches().find(c => String(c.id) === String(coachId));
    const data = {
      tanggal,
      branch_id: branchId,
      branchNama: branch ? branch.nama : '',
      namaKelas,
      tipe: form.querySelector('[name="tipe"]')?.value || 'group',
      coach_id: coachId,
      coachNama: coach ? coach.nama : '',
      jamMulai,
      jamSelesai,
      kuota,
      terisi: Math.min(terisi, kuota),
      ruangan: (form.querySelector('[name="ruangan"]')?.value || '').trim(),
      catatan: (form.querySelector('[name="catatan"]')?.value || '').trim(),
      updated_at: new Date().toISOString()
    };
    data.status = this.computeStatus(data);

    try {
      if (existing) {
        if (typeof DB.updateAsync === 'function') await DB.updateAsync('jadwalKelas', existing.id, data);
        else DB.update('jadwalKelas', existing.id, data);
      } else {
        data.created_at = data.updated_at;
        if (typeof DB.addAsync === 'function') await DB.addAsync('jadwalKelas', data);
        else DB.add('jadwalKelas', data);
      }
      Utils.showToast(existing ? 'Jadwal diperbarui' : 'Jadwal ditambahkan');
      App.closeModal();
      App.navigate('jadwal-kelas');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menyimpan', 'error');
    }
  },

  async remove(id) {
    if (!confirm('Hapus jadwal ini?')) return;
    try {
      if (typeof DB.removeAsync === 'function') await DB.removeAsync('jadwalKelas', id);
      else DB.remove('jadwalKelas', id);
      Utils.showToast('Jadwal dihapus');
      App.navigate('jadwal-kelas');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menghapus', 'error');
    }
  },

  // ========== BOOKING PESERTA ==========
  openPeserta(id) {
    const j = (DB.get('jadwalKelas') || []).find(x => String(x.id) === String(id));
    if (!j) return Utils.showToast('Jadwal tidak ditemukan', 'error');
    const peserta = j.peserta || [];
    const st = this.computeStatus(j);
    const members = (DB.get('member') || []).filter(m => m.status !== 'cancelled');
    const rows = peserta.map(p => `
      <tr class="border-b border-gray-50 text-sm">
        <td class="px-2 py-1.5 font-mono text-xs">${this.esc(p.noMember || '')}</td>
        <td class="px-2 py-1.5">${this.esc(p.nama)}</td>
        <td class="px-2 py-1.5 text-xs">${p.hadir ? '<span class="text-emerald-600">Hadir</span>' : '<span class="text-gray-400">Booked</span>'}</td>
        <td class="px-2 py-1.5 text-right">
          <button type="button" onclick="JadwalModule.cancelBooking('${this.esc(j.id)}','${this.esc(p.member_id)}')" class="text-danger-500 text-xs">Batal</button>
        </td>
      </tr>`).join('') || '<tr><td colspan="4" class="text-center text-gray-400 py-4">Belum ada peserta</td></tr>';
    const opts = members.map(m => `<option value="${this.esc(m.id)}">${this.esc(m.noMember)} — ${this.esc(m.nama)}</option>`).join('');
    const body = `
      <div class="space-y-3 text-sm">
        <div class="text-gray-600">${this.esc(j.namaKelas)} · ${this.formatDate(j.tanggal)} · ${j.jamMulai}–${j.jamSelesai} · ${this.statusBadge(st)}</div>
        <div class="text-xs text-gray-500">${peserta.length}/${j.kuota} terisi</div>
        ${st !== 'selesai' && st !== 'full' ? `
        <div class="flex gap-2">
          <select id="jk-member" class="flex-1 border rounded-lg px-2 py-1.5">${opts}</select>
          <button type="button" onclick="JadwalModule.bookMember('${this.esc(j.id)}')" class="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-sm">Booking</button>
        </div>` : ''}
        <div class="overflow-x-auto border rounded-lg max-h-64">
          <table class="w-full"><thead class="text-[10px] uppercase text-gray-500 bg-gray-50"><tr>
            <th class="px-2 py-2 text-left">No</th><th class="px-2 py-2 text-left">Nama</th><th class="px-2 py-2 text-left">Status</th><th></th>
          </tr></thead><tbody>${rows}</tbody></table>
        </div>
      </div>`;
    App.openModal('Peserta Kelas', body, null);
  },

  async bookMember(jadwalId) {
    const memberId = document.getElementById('jk-member')?.value;
    if (!memberId) return Utils.showToast('Pilih member', 'error');
    const j = (DB.get('jadwalKelas') || []).find(x => String(x.id) === String(jadwalId));
    if (!j) return;
    const st = this.computeStatus(j);
    if (st === 'full') return Utils.showToast('Kelas sudah full', 'error');
    if (st === 'selesai') return Utils.showToast('Kelas sudah selesai', 'error');
    const peserta = j.peserta || [];
    if (peserta.some(p => String(p.member_id) === String(memberId))) {
      return Utils.showToast('Member sudah terdaftar', 'error');
    }
    const m = (DB.get('member') || []).find(x => String(x.id) === String(memberId));
    if (!m) return Utils.showToast('Member tidak ditemukan', 'error');
    peserta.push({ member_id: m.id, noMember: m.noMember, nama: m.nama, hadir: false, booked_at: new Date().toISOString() });
    const upd = { peserta, terisi: peserta.length, status: this.computeStatus({ ...j, terisi: peserta.length }) };
    try {
      if (typeof DB.updateAsync === 'function') await DB.updateAsync('jadwalKelas', j.id, upd);
      else DB.update('jadwalKelas', j.id, upd);
      Utils.showToast(`${m.nama} di-booking`);
      this.openPeserta(j.id);
    } catch (e) {
      Utils.showToast(e.message || 'Gagal booking', 'error');
    }
  },

  async cancelBooking(jadwalId, memberId) {
    const j = (DB.get('jadwalKelas') || []).find(x => String(x.id) === String(jadwalId));
    if (!j) return;
    const peserta = (j.peserta || []).filter(p => String(p.member_id) !== String(memberId));
    const upd = { peserta, terisi: peserta.length, status: this.computeStatus({ ...j, terisi: peserta.length }) };
    try {
      if (typeof DB.updateAsync === 'function') await DB.updateAsync('jadwalKelas', j.id, upd);
      else DB.update('jadwalKelas', j.id, upd);
      Utils.showToast('Booking dibatalkan');
      this.openPeserta(j.id);
    } catch (e) {
      Utils.showToast(e.message || 'Gagal membatalkan', 'error');
    }
  },

  // ========== LAPORAN ==========
  openLaporan() {
    const list = DB.get('jadwalKelas') || [];
    const byCoach = {};
    const byKelas = {};
    list.forEach(j => {
      const hadir = (j.peserta || []).filter(p => p.hadir).length;
      const booked = (j.peserta || []).length;
      const ck = j.coachNama || '—';
      const kk = j.namaKelas || '—';
      if (!byCoach[ck]) byCoach[ck] = { kelas: 0, booked: 0, hadir: 0 };
      if (!byKelas[kk]) byKelas[kk] = { kelas: 0, booked: 0, hadir: 0 };
      byCoach[ck].kelas++; byCoach[ck].booked += booked; byCoach[ck].hadir += hadir;
      byKelas[kk].kelas++; byKelas[kk].booked += booked; byKelas[kk].hadir += hadir;
    });
    const coachRows = Object.entries(byCoach).map(([n, v]) =>
      `<tr class="border-b text-sm"><td class="px-2 py-1.5">${this.esc(n)}</td><td class="px-2 py-1.5 text-center">${v.kelas}</td><td class="px-2 py-1.5 text-center">${v.booked}</td><td class="px-2 py-1.5 text-center">${v.hadir}</td></tr>`
    ).join('') || '<tr><td colspan="4" class="text-center text-gray-400 py-4">Belum ada data</td></tr>';
    const kelasRows = Object.entries(byKelas).map(([n, v]) =>
      `<tr class="border-b text-sm"><td class="px-2 py-1.5">${this.esc(n)}</td><td class="px-2 py-1.5 text-center">${v.kelas}</td><td class="px-2 py-1.5 text-center">${v.booked}</td><td class="px-2 py-1.5 text-center">${v.hadir}</td></tr>`
    ).join('') || '<tr><td colspan="4" class="text-center text-gray-400 py-4">Belum ada data</td></tr>';
    const body = `
      <div class="space-y-4">
        <div>
          <h4 class="font-semibold mb-2">Per Instruktur</h4>
          <table class="w-full border rounded"><thead class="text-[10px] uppercase text-gray-500 bg-gray-50"><tr>
            <th class="px-2 py-2 text-left">Instruktur</th><th class="px-2 py-2">Kelas</th><th class="px-2 py-2">Booking</th><th class="px-2 py-2">Hadir</th>
          </tr></thead><tbody>${coachRows}</tbody></table>
        </div>
        <div>
          <h4 class="font-semibold mb-2">Per Kelas</h4>
          <table class="w-full border rounded"><thead class="text-[10px] uppercase text-gray-500 bg-gray-50"><tr>
            <th class="px-2 py-2 text-left">Kelas</th><th class="px-2 py-2">Sesi</th><th class="px-2 py-2">Booking</th><th class="px-2 py-2">Hadir</th>
          </tr></thead><tbody>${kelasRows}</tbody></table>
        </div>
      </div>`;
    App.openModal('Laporan Jadwal', body, null);
  },

  /** Dipanggil dari check-in: tandai hadir */
  async markHadir(jadwalId, memberId) {
    const j = (DB.get('jadwalKelas') || []).find(x => String(x.id) === String(jadwalId));
    if (!j) return;
    const peserta = (j.peserta || []).map(p =>
      String(p.member_id) === String(memberId) ? { ...p, hadir: true, hadir_at: new Date().toISOString() } : p
    );
    if (!peserta.some(p => String(p.member_id) === String(memberId))) {
      const m = (DB.get('member') || []).find(x => String(x.id) === String(memberId));
      if (m) peserta.push({ member_id: m.id, noMember: m.noMember, nama: m.nama, hadir: true, hadir_at: new Date().toISOString() });
    }
    const upd = { peserta, terisi: peserta.length };
    if (typeof DB.updateAsync === 'function') await DB.updateAsync('jadwalKelas', j.id, upd);
    else DB.update('jadwalKelas', j.id, upd);
  }
};
window.JadwalModule = JadwalModule;
