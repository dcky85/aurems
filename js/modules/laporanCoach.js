/** Laporan bulanan kehadiran coach */
const LaporanCoach = {
  bulan: '',
  coachId: '',
  branchId: '',

  esc(s) {
    if (s == null) return '';
    return String(s).replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
  },

  currentMonth() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  },

  formatDate(d) {
    if (!d) return '—';
    try {
      const dt = new Date(d);
      return isNaN(dt) ? d : dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (_) { return d; }
  },

  monthLabel(ym) {
    if (!ym) return '';
    const [y, m] = String(ym).split('-');
    const names = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    return (names[Number(m) - 1] || m) + ' ' + y;
  },

  async ensure() {
    if (typeof DB.ensureCollections === 'function') {
      await DB.ensureCollections(['checkin', 'posTransaksi', 'coach', 'cabang', 'jadwalKelas'], { limit: 1000, maxAgeMs: 15_000 });
    }
    if (typeof CabangModule !== 'undefined' && CabangModule.load) await CabangModule.load();
  },

  branches() {
    return (typeof CabangModule !== 'undefined' && CabangModule.branches) ? CabangModule.branches : [];
  },

  coaches() {
    const user = DB.currentUser || {};
    let list = DB.get('coach') || [];
    if (user.branch_id && !user.isHq && user.role !== 'admin') {
      list = list.filter(c => !c.branch_id || String(c.branch_id) === String(user.branch_id));
    } else if (this.branchId) {
      list = list.filter(c => String(c.branch_id) === String(this.branchId));
    }
    return list.slice().sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));
  },

  inMonth(tanggal, bulan) {
    return String(tanggal || '').slice(0, 7) === bulan;
  },

  jamOf(c) {
    if (c.jadwal_id) {
      const j = (DB.get('jadwalKelas') || []).find(x => String(x.id) === String(c.jadwal_id));
      if (j && j.jamMulai) return j.jamSelesai ? (j.jamMulai + '–' + j.jamSelesai) : j.jamMulai;
    }
    const src = c.waktu || c.created_at;
    if (!src) return '—';
    const dt = new Date(src);
    if (isNaN(dt)) return '—';
    return String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
  },

  build() {
    const bulan = this.bulan || this.currentMonth();
    const coaches = this.coaches().filter(c => !this.coachId || String(c.id) === String(this.coachId));
    const checkins = (DB.get('checkin') || []).filter(c => !c.dibatalkan && this.inMonth(c.tanggal, bulan));
    const sales = (DB.get('posTransaksi') || []).filter(t => t.closingCoach_id && this.inMonth(t.tanggal, bulan));
    return coaches.map(coach => {
      const hadir = checkins.filter(c => String(c.coach_id) === String(coach.id));
      const groups = {};
      hadir.forEach(c => {
        const jam = this.jamOf(c);
        const key = (c.tanggal || '') + '|' + (c.jenisKelas || '—') + '|' + (c.jadwal_id || jam);
        if (!groups[key]) groups[key] = { tanggal: c.tanggal, jam, jenis: c.jenisKelas || '—', members: [] };
        const nama = c.namaMember || '—';
        if (!groups[key].members.some(m => m.nama === nama && String(m.id) === String(c.member_id || ''))) {
          groups[key].members.push({ id: c.member_id || '', nama, no: c.noMember || '' });
        }
      });
      const kelas = Object.values(groups).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)) || String(a.jam).localeCompare(String(b.jam)) || String(a.jenis).localeCompare(String(b.jenis)));
      const diajak = sales
        .filter(t => String(t.closingCoach_id) === String(coach.id))
        .map(t => ({
          tanggal: t.tanggal,
          nama: t.namaMember || '—',
          no: t.noMember || '',
          paket: t.planNama || '—',
          noTransaksi: t.noTransaksi || ''
        }))
        .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
      const memberUnik = new Set(hadir.map(c => String(c.member_id || c.namaMember)));
      return { coach, kelas, diajak, sesi: hadir.length, memberHadir: memberUnik.size };
    }).filter(r => r.kelas.length || r.diajak.length || this.coachId);
  },

  async render(container) {
    await this.ensure();
    if (!this.bulan) this.bulan = this.currentMonth();
    const user = DB.currentUser || {};
    const lockBranch = user.branch_id && !user.isHq && user.role !== 'admin';
    const rows = this.build();
    const coachOpts = this.coaches().map(c =>
      `<option value="${this.esc(c.id)}" ${String(this.coachId) === String(c.id) ? 'selected' : ''}>${this.esc(c.nama)}</option>`
    ).join('');
    const branchOpts = this.branches().map(b =>
      `<option value="${this.esc(b.id)}" ${String(this.branchId) === String(b.id) ? 'selected' : ''}>${this.esc(b.kode || '')} — ${this.esc(b.nama)}</option>`
    ).join('');

    const blocks = rows.map(r => {
      const kelasRows = r.kelas.map(k => `
        <tr class="border-b border-gray-50 text-sm">
          <td class="px-3 py-2 whitespace-nowrap">${this.formatDate(k.tanggal)}</td>
          <td class="px-3 py-2 whitespace-nowrap">${this.esc(k.jam)}</td>
          <td class="px-3 py-2 font-medium">${this.esc(k.jenis)}</td>
          <td class="px-3 py-2">${k.members.map(m => this.esc(m.nama) + (m.no ? ` <span class="text-gray-400 font-mono text-xs">${this.esc(m.no)}</span>` : '')).join('<br>')}</td>
          <td class="px-3 py-2 text-center">${k.members.length}</td>
        </tr>`).join('') || '<tr><td colspan="5" class="px-3 py-4 text-center text-gray-400 text-sm">Tidak mengisi kelas bulan ini</td></tr>';
      const ajakRows = r.diajak.map(d => `
        <tr class="border-b border-gray-50 text-sm">
          <td class="px-3 py-2 whitespace-nowrap">${this.formatDate(d.tanggal)}</td>
          <td class="px-3 py-2">${this.esc(d.nama)} <span class="text-gray-400 font-mono text-xs">${this.esc(d.no)}</span></td>
          <td class="px-3 py-2">${this.esc(d.paket)}</td>
          <td class="px-3 py-2 font-mono text-xs">${this.esc(d.noTransaksi)}</td>
        </tr>`).join('') || '<tr><td colspan="4" class="px-3 py-4 text-center text-gray-400 text-sm">Belum ada member yang diajak</td></tr>';
      return `
        <section class="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div class="px-4 py-3 border-b bg-gray-50 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-semibold text-gray-800">${this.esc(r.coach.nama)}</h3>
              <p class="text-xs text-gray-500">${this.esc(r.coach.branchNama || r.coach.spesialisasi || '')}</p>
            </div>
            <div class="flex gap-3 text-xs text-gray-600">
              <span><strong>${r.sesi}</strong> kehadiran</span>
              <span><strong>${r.kelas.length}</strong> kelas</span>
              <span><strong>${r.memberHadir}</strong> member hadir</span>
              <span><strong>${r.diajak.length}</strong> member diajak</span>
            </div>
          </div>
          <div class="p-4 space-y-4">
            <div>
              <h4 class="text-sm font-semibold text-gray-700 mb-2">Kelas yang diisi</h4>
              <div class="overflow-x-auto border rounded-lg">
                <table class="w-full text-left">
                  <thead class="bg-gray-50 text-[10px] uppercase text-gray-500"><tr>
                    <th class="px-3 py-2">Tanggal</th><th class="px-3 py-2">Jam</th><th class="px-3 py-2">Jenis kelas</th><th class="px-3 py-2">Member yang ikut</th><th class="px-3 py-2 text-center">Jumlah</th>
                  </tr></thead>
                  <tbody>${kelasRows}</tbody>
                </table>
              </div>
            </div>
            <div>
              <h4 class="text-sm font-semibold text-gray-700 mb-2">Member yang diajak (closing)</h4>
              <div class="overflow-x-auto border rounded-lg">
                <table class="w-full text-left">
                  <thead class="bg-gray-50 text-[10px] uppercase text-gray-500"><tr>
                    <th class="px-3 py-2">Tanggal</th><th class="px-3 py-2">Member</th><th class="px-3 py-2">Paket</th><th class="px-3 py-2">No. POS</th>
                  </tr></thead>
                  <tbody>${ajakRows}</tbody>
                </table>
              </div>
            </div>
          </div>
        </section>`;
    }).join('') || '<div class="bg-white border rounded-xl p-8 text-center text-gray-400">Tidak ada data coach pada bulan ini</div>';

    container.innerHTML = `
      <div class="space-y-4" id="laporan-coach-root">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-gray-800">Laporan Kehadiran Coach</h2>
            <p class="text-sm text-gray-500">${this.monthLabel(this.bulan)} · kelas yang diisi, member hadir, dan member yang diajak</p>
          </div>
          <button type="button" onclick="LaporanCoach.exportCsv()" class="px-3 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm">Excel</button>
        </div>
        <div class="bg-white rounded-xl border p-3 flex flex-wrap gap-2 items-end">
          <div>
            <label class="block text-xs text-gray-500 mb-1">Bulan</label>
            <input type="month" value="${this.esc(this.bulan)}" class="border rounded-lg px-3 py-2 text-sm" onchange="LaporanCoach.bulan=this.value;App.navigate('laporan-coach')">
          </div>
          <div>
            <label class="block text-xs text-gray-500 mb-1">Coach</label>
            <select class="border rounded-lg px-3 py-2 text-sm" onchange="LaporanCoach.coachId=this.value;App.navigate('laporan-coach')">
              <option value="">Semua coach</option>${coachOpts}
            </select>
          </div>
          ${lockBranch ? '' : `<div>
            <label class="block text-xs text-gray-500 mb-1">Cabang</label>
            <select class="border rounded-lg px-3 py-2 text-sm" onchange="LaporanCoach.branchId=this.value;App.navigate('laporan-coach')">
              <option value="">Semua cabang</option>${branchOpts}
            </select>
          </div>`}
        </div>
        ${blocks}
      </div>`;
  },

  exportCsv() {
    const rows = this.build();
    const lines = [['Coach', 'Bulan', 'Bagian', 'Tanggal', 'Jam', 'Kelas / Paket', 'Member', 'No', 'Jumlah']];
    rows.forEach(r => {
      r.kelas.forEach(k => {
        lines.push([r.coach.nama, this.bulan, 'Kelas', k.tanggal, k.jam, k.jenis, k.members.map(m => m.nama).join('; '), '', k.members.length]);
      });
      r.diajak.forEach(d => {
        lines.push([r.coach.nama, this.bulan, 'Diajak', d.tanggal, '', d.paket, d.nama, d.no, d.noTransaksi]);
      });
    });
    const csv = lines.map(row => row.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'laporan-coach-' + this.bulan + '.csv';
    a.click();
  }
};
window.LaporanCoach = LaporanCoach;
