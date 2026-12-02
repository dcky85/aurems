/**
 * Dashboard — Cabang (operasional) vs HQ (perbandingan & pengawasan)
 * Angka dari server: GET /api/dashboard/summary
 */
const Dashboard = {
  period: 'today',
  mode: null, // 'branch' | 'hq'
  branch_id: null,
  data: null,
  loading: false,
  error: null,

  isHqUser() {
    const u = DB.currentUser || {};
    return u.role === 'admin' || u.isHq || !u.branch_id || (u.permissions || []).includes('*');
  },

  formatRp(n) {
    return typeof Utils !== 'undefined' && Utils.formatRupiah
      ? Utils.formatRupiah(n)
      : 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  },

  formatTime(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return d.toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      }) + ' WIB';
    } catch (_) {
      return iso;
    }
  },

  periodLabel(p) {
    return { today: 'Hari Ini', '7d': '7 Hari', month: 'Bulan Ini' }[p] || p;
  },

  async fetchSummary() {
    this.loading = true;
    this.error = null;
    const isHq = this.isHqUser();
    if (this.mode == null) this.mode = isHq ? 'hq' : 'branch';
    if (!isHq) {
      this.mode = 'branch';
      this.branch_id = (DB.currentUser || {}).branch_id || null;
    }

    if (!DB.isServerMode || !DB.token) {
      this.error = 'Dashboard membutuhkan koneksi server.';
      this.loading = false;
      this.data = null;
      return;
    }

    const q = new URLSearchParams({
      period: this.period || 'today',
      mode: this.mode || 'branch'
    });
    if (this.branch_id) q.set('branch_id', this.branch_id);

    try {
      const res = await fetch('/api/dashboard/summary?' + q.toString(), {
        headers: { Authorization: 'Bearer ' + DB.token },
        cache: 'no-store'
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Gagal memuat dashboard');
      this.data = json.data || null;
      if (!this.data) throw new Error('Respons dashboard kosong');
    } catch (e) {
      console.error(e);
      this.error = e.message || String(e);
      this.data = null;
    } finally {
      this.loading = false;
    }
  },

  async render(container) {
    container.innerHTML = `
      <div class="flex items-center justify-center py-20 text-gray-500">
        <i class="fas fa-spinner fa-spin text-2xl mr-3 text-primary-600"></i> Memuat dashboard…
      </div>`;
    await this.fetchSummary();
    this.paint(container);
  },

  async setPeriod(p) {
    this.period = p;
    const el = document.getElementById('main-content') || document.getElementById('content-area');
    if (el) await this.render(el);
    else App.navigate('dashboard');
  },

  async setMode(mode) {
    this.mode = mode;
    if (mode === 'hq') this.branch_id = null;
    App.navigate('dashboard');
  },

  async setBranch(id) {
    this.branch_id = id || null;
    this.mode = id ? 'branch' : 'hq';
    App.navigate('dashboard');
  },

  paint(container) {
    if (this.error) {
      container.innerHTML = `
        <div class="bg-amber-50 border border-amber-200 rounded-xl p-6 text-amber-900">
          <div class="font-semibold mb-1"><i class="fas fa-exclamation-triangle mr-2"></i>Dashboard tidak tersedia</div>
          <p class="text-sm">${this.esc(this.error)}</p>
          <p class="text-xs mt-2 text-amber-700">Angka tidak ditampilkan sebagai nol agar tidak menyesatkan.</p>
          <button type="button" onclick="App.navigate('dashboard')" class="mt-3 px-3 py-1.5 bg-amber-600 text-white rounded-lg text-sm">Coba lagi</button>
        </div>`;
      return;
    }
    const d = this.data;
    if (!d) {
      container.innerHTML = '<p class="text-gray-400 p-8">Tidak ada data.</p>';
      return;
    }

    if (d.mode === 'hq') this.paintHq(container, d);
    else this.paintBranch(container, d);
  },

  esc(s) {
    if (s == null) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  headerBar(d, isHq) {
    const periods = [
      { id: 'today', label: 'Hari Ini' },
      { id: '7d', label: '7 Hari' },
      { id: 'month', label: 'Bulan Ini' }
    ];
    const periodBtns = periods.map(p => `
      <button type="button" onclick="Dashboard.setPeriod('${p.id}')"
        class="px-3 py-1.5 rounded-lg text-sm ${this.period === p.id ? 'bg-primary-600 text-white' : 'bg-white border text-gray-700 hover:bg-gray-50'}">
        ${p.label}
      </button>`).join('');

    let branchSelect = '';
    if (isHq && typeof CabangModule !== 'undefined') {
      const branches = CabangModule.branches || [];
      const opts = branches.map(b =>
        `<option value="${this.esc(b.id)}" ${String(this.branch_id) === String(b.id) ? 'selected' : ''}>${this.esc(b.kode)} — ${this.esc(b.nama)}</option>`
      ).join('');
      branchSelect = `
        <select onchange="Dashboard.setBranch(this.value)" class="border rounded-lg px-2 py-1.5 text-sm bg-white">
          <option value="">Semua cabang (HQ)</option>
          ${opts}
        </select>`;
    }

    return `
      <div class="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h2 class="text-xl font-bold text-gray-800">
            ${isHq && d.mode === 'hq' ? 'Dashboard HQ' : 'Dashboard Cabang'}
          </h2>
          <p class="text-sm text-gray-500 mt-0.5">
            <i class="fas fa-store mr-1"></i>${this.esc(d.branchNama || '—')}
            <span class="mx-2">·</span>
            Periode: <strong>${this.periodLabel(d.period)}</strong>
            <span class="text-xs text-gray-400">(${this.esc(d.start)} – ${this.esc(d.end)})</span>
          </p>
          <p class="text-xs text-gray-400 mt-1">Diperbarui: ${this.formatTime(d.generatedAt)}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          ${branchSelect}
          ${periodBtns}
          <button type="button" onclick="App.navigate('dashboard')" class="px-3 py-1.5 rounded-lg text-sm border hover:bg-gray-50" title="Refresh">
            <i class="fas fa-sync-alt"></i>
          </button>
        </div>
      </div>`;
  },

  card(title, value, sub, icon, color, onclick) {
    const colors = {
      emerald: 'bg-emerald-50 text-emerald-600',
      sky: 'bg-sky-50 text-sky-600',
      violet: 'bg-violet-50 text-violet-600',
      amber: 'bg-amber-50 text-amber-700',
      rose: 'bg-rose-50 text-rose-600',
      slate: 'bg-slate-100 text-slate-600'
    };
    const c = colors[color] || colors.slate;
    const click = onclick ? `onclick="${onclick}" class="cursor-pointer hover:shadow-md transition"` : '';
    return `
      <div ${click} class="bg-white rounded-xl border border-gray-200 p-4 shadow-sm ${onclick ? 'hover:border-primary-300' : ''}">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">${title}</p>
            <p class="text-xl font-bold text-gray-900 mt-1 truncate">${value}</p>
            ${sub ? `<p class="text-xs text-gray-500 mt-1">${sub}</p>` : ''}
          </div>
          <div class="w-10 h-10 rounded-xl ${c} flex items-center justify-center flex-shrink-0">
            <i class="fas ${icon}"></i>
          </div>
        </div>
      </div>`;
  },

  paintBranch(container, d) {
    const c = d.cards || {};
    const f = d.followUp || {};
    const isHq = this.isHqUser();

    const expRows = (f.expiring || []).slice(0, 8).map(m => `
      <tr class="border-b border-gray-50 text-sm hover:bg-gray-50 cursor-pointer" onclick="App.navigate('member')">
        <td class="px-3 py-2 font-mono text-xs">${this.esc(m.noMember)}</td>
        <td class="px-3 py-2">${this.esc(m.nama)}</td>
        <td class="px-3 py-2 text-xs text-gray-500">${this.esc(m.planNama || '—')}</td>
        <td class="px-3 py-2 whitespace-nowrap">${this.esc(String(m.tglBerakhir || '').slice(0, 10))}</td>
        <td class="px-3 py-2 text-right"><span class="text-xs px-1.5 py-0.5 rounded ${m.daysLeft <= 7 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}">${m.daysLeft}h</span></td>
      </tr>`).join('') || '<tr><td colspan="5" class="text-center text-gray-400 py-6 text-sm">Tidak ada membership mendekati kedaluwarsa</td></tr>';

    const draftRows = (f.draftJurnal || []).slice(0, 6).map(j => `
      <tr class="border-b border-gray-50 text-sm">
        <td class="px-3 py-2 font-mono text-xs">${this.esc(j.noJurnal)}</td>
        <td class="px-3 py-2 whitespace-nowrap text-xs">${this.esc(j.tanggal)}</td>
        <td class="px-3 py-2 text-xs">${this.esc(j.tipe || '')}</td>
        <td class="px-3 py-2 text-xs text-gray-500 truncate max-w-[180px]">${this.esc(j.keterangan)}</td>
      </tr>`).join('') || '<tr><td colspan="4" class="text-center text-gray-400 py-6 text-sm">Tidak ada jurnal Draft</td></tr>';

    const kelasRows = (d.kelasToday || []).map(k => `
      <tr class="border-b border-gray-50 text-sm">
        <td class="px-3 py-2">${this.esc(k.nama)}</td>
        <td class="px-3 py-2 text-xs">${this.esc(k.jam)}</td>
        <td class="px-3 py-2 text-xs">${this.esc(k.coach)}</td>
        <td class="px-3 py-2 text-right text-xs">${k.booking}/${k.kuota || '—'}</td>
      </tr>`).join('') || '<tr><td colspan="4" class="text-center text-gray-400 py-6 text-sm">Tidak ada jadwal hari ini</td></tr>';

    container.innerHTML = `
      ${this.headerBar(d, isHq)}

      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-6">
        ${this.card('Penjualan POS neto', this.formatRp(c.posNeto),
          `${c.posCount || 0} trx · Baru ${this.formatRp(c.posMembershipNew)} · Perpanjang ${this.formatRp(c.posRenew)} · Retail ${this.formatRp(c.posRetail)}`,
          'fa-cash-register', 'emerald', "App.navigate('pos-transaksi')")}
        ${this.card('Penerimaan pembayaran', this.formatRp((c.penerimaan || {}).total),
          `Tunai ${this.formatRp((c.penerimaan || {}).tunai)} · Transfer ${this.formatRp((c.penerimaan || {}).transfer)} · QRIS ${this.formatRp((c.penerimaan || {}).qris)}`,
          'fa-wallet', 'sky', "App.navigate('pos-transaksi')")}
        ${this.card('Kunjungan', String(c.kunjungan?.total || 0),
          `${c.kunjungan?.uniqueMembers || 0} member unik`,
          'fa-clipboard-check', 'violet', "App.navigate('checkin')")}
        ${this.card('Member aktif', String(c.memberAktif || 0),
          'Sesuai masa berlaku',
          'fa-users', 'slate', "App.navigate('member')")}
        ${this.card('Membership akan berakhir', String(c.expiring30 || 0),
          `${c.expiring7 || 0} dalam 7 hari · ${c.expiring30 || 0} dalam 30 hari`,
          'fa-hourglass-half', 'amber', "App.navigate('member')")}
        ${this.card('Kelas hari ini', String(c.kelasHariIni || 0),
          (f.kelasAlmostFull || []).length ? `${(f.kelasAlmostFull || []).length} hampir penuh` : 'Jadwal hari ini',
          'fa-calendar-day', 'rose', "App.navigate('jadwal-kelas')")}
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
        <button type="button" onclick="App.navigate('pos')" class="px-3 py-2.5 rounded-xl bg-primary-600 text-white text-sm font-medium hover:bg-primary-700">
          <i class="fas fa-cash-register mr-1.5"></i> POS
        </button>
        <button type="button" onclick="App.navigate('checkin')" class="px-3 py-2.5 rounded-xl border bg-white text-sm font-medium hover:bg-gray-50">
          <i class="fas fa-clipboard-check mr-1.5"></i> Check-in
        </button>
        <button type="button" onclick="App.navigate('member')" class="px-3 py-2.5 rounded-xl border bg-white text-sm font-medium hover:bg-gray-50">
          <i class="fas fa-users mr-1.5"></i> Member
        </button>
        <button type="button" onclick="App.navigate('jadwal-kelas')" class="px-3 py-2.5 rounded-xl border bg-white text-sm font-medium hover:bg-gray-50">
          <i class="fas fa-calendar mr-1.5"></i> Jadwal
        </button>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div class="px-4 py-3 border-b flex justify-between items-center">
            <h3 class="font-semibold text-gray-800 text-sm">Membership mendekati kedaluwarsa</h3>
            <button type="button" onclick="App.navigate('member')" class="text-xs text-primary-600 hover:underline">Lihat semua</button>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left">
              <thead class="text-[10px] uppercase text-gray-400 bg-gray-50"><tr>
                <th class="px-3 py-2">No</th><th class="px-3 py-2">Nama</th><th class="px-3 py-2">Paket</th><th class="px-3 py-2">Berakhir</th><th class="px-3 py-2 text-right">Sisa</th>
              </tr></thead>
              <tbody>${expRows}</tbody>
            </table>
          </div>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div class="px-4 py-3 border-b flex justify-between items-center">
            <h3 class="font-semibold text-gray-800 text-sm">Jurnal Draft (periode)</h3>
            <button type="button" onclick="App.navigate('jurnal')" class="text-xs text-primary-600 hover:underline">Jurnal Umum</button>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left">
              <thead class="text-[10px] uppercase text-gray-400 bg-gray-50"><tr>
                <th class="px-3 py-2">No</th><th class="px-3 py-2">Tgl</th><th class="px-3 py-2">Tipe</th><th class="px-3 py-2">Ket</th>
              </tr></thead>
              <tbody>${draftRows}</tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div class="px-4 py-3 border-b flex justify-between items-center">
          <h3 class="font-semibold text-gray-800 text-sm">Jadwal kelas hari ini</h3>
          <button type="button" onclick="App.navigate('jadwal-kelas')" class="text-xs text-primary-600 hover:underline">Kelola</button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left">
            <thead class="text-[10px] uppercase text-gray-400 bg-gray-50"><tr>
              <th class="px-3 py-2">Kelas</th><th class="px-3 py-2">Jam</th><th class="px-3 py-2">Coach</th><th class="px-3 py-2 text-right">Booking</th>
            </tr></thead>
            <tbody>${kelasRows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  paintHq(container, d) {
    const c = d.cards || {};
    const isHq = true;
    const rows = (d.byBranch || []).map(b => `
      <tr class="border-b border-gray-50 text-sm hover:bg-gray-50 cursor-pointer" onclick="Dashboard.setBranch('${this.esc(b.branch_id || '')}')">
        <td class="px-3 py-2.5 font-medium">${this.esc(b.kode)} <span class="text-gray-500 font-normal">${this.esc(b.nama)}</span></td>
        <td class="px-3 py-2.5 text-right font-medium">${this.formatRp(b.posNeto)}</td>
        <td class="px-3 py-2.5 text-right">${b.posCount}</td>
        <td class="px-3 py-2.5 text-right">${b.kunjungan}</td>
        <td class="px-3 py-2.5 text-right">${b.memberAktif}</td>
        <td class="px-3 py-2.5 text-right ${b.draftJurnal ? 'text-amber-700 font-medium' : 'text-gray-400'}">${b.draftJurnal}</td>
      </tr>`).join('') || '<tr><td colspan="6" class="text-center text-gray-400 py-8">Belum ada data cabang</td></tr>';

    const totalPos = (d.byBranch || []).reduce((s, b) => s + (Number(b.posNeto) || 0), 0);
    const totalVisit = (d.byBranch || []).reduce((s, b) => s + (Number(b.kunjungan) || 0), 0);
    const totalDraft = (d.byBranch || []).reduce((s, b) => s + (Number(b.draftJurnal) || 0), 0);

    container.innerHTML = `
      ${this.headerBar(d, isHq)}

      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        ${this.card('Penjualan jaringan', this.formatRp(c.posNeto || totalPos),
          `${c.posCount || 0} transaksi POS`, 'fa-network-wired', 'emerald')}
        ${this.card('Kunjungan', String(c.kunjungan?.total || totalVisit),
          `${c.kunjungan?.uniqueMembers || 0} member unik (ID unik)`, 'fa-walking', 'violet')}
        ${this.card('Member aktif', String(c.memberAktif || 0),
          'ID unik, tidak dijumlahkan lintas cabang', 'fa-users', 'sky')}
        ${this.card('Jurnal Draft', String(totalDraft || (d.followUp?.draftJurnal || []).length),
          'Perlu post/review', 'fa-file-invoice', 'amber', "App.navigate('jurnal')")}
      </div>

      <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden mb-4">
        <div class="px-4 py-3 border-b">
          <h3 class="font-semibold text-gray-800 text-sm">Perbandingan cabang</h3>
          <p class="text-xs text-gray-500">Klik baris untuk membuka dashboard cabang tersebut</p>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left min-w-[640px]">
            <thead class="text-[10px] uppercase text-gray-400 bg-gray-50"><tr>
              <th class="px-3 py-2">Cabang</th>
              <th class="px-3 py-2 text-right">POS neto</th>
              <th class="px-3 py-2 text-right">Trx</th>
              <th class="px-3 py-2 text-right">Kunjungan</th>
              <th class="px-3 py-2 text-right">Member aktif</th>
              <th class="px-3 py-2 text-right">Draft jurnal</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <h3 class="font-semibold text-gray-800 text-sm mb-2">Komposisi penjualan POS</h3>
          <ul class="text-sm space-y-1.5 text-gray-700">
            <li class="flex justify-between"><span>Membership baru</span><strong>${this.formatRp(c.posMembershipNew)}</strong></li>
            <li class="flex justify-between"><span>Perpanjangan</span><strong>${this.formatRp(c.posRenew)}</strong></li>
            <li class="flex justify-between"><span>Retail / barang</span><strong>${this.formatRp(c.posRetail)}</strong></li>
          </ul>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <h3 class="font-semibold text-gray-800 text-sm mb-2">Pengawasan</h3>
          <p class="text-xs text-gray-500 mb-2">Laba-rugi per cabang ditampilkan setelah penandaan cabang pada jurnal tervalidasi.</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="App.navigate('jurnal')" class="px-3 py-1.5 text-sm border rounded-lg hover:bg-gray-50">Jurnal Draft</button>
            <button type="button" onclick="App.navigate('activity')" class="px-3 py-1.5 text-sm border rounded-lg hover:bg-gray-50">Log aktivitas</button>
            <button type="button" onclick="App.navigate('laporan-laba-rugi')" class="px-3 py-1.5 text-sm border rounded-lg hover:bg-gray-50">Laba rugi</button>
          </div>
        </div>
      </div>
    `;
  }
};
window.Dashboard = Dashboard;
