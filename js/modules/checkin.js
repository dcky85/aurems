/**
 * Check-in Member — catat kehadiran, daftar histori (lihat / edit / hapus)
 */
const CheckinModule = {
  selectedMember: null,
  selectedCoachId: '',
  searchQ: '',

  /** Tab aktif: 'form' | 'list' */
  activeTab: 'form',

  /** Filter daftar */
  listSearch: '',
  listDateFrom: '',
  listDateTo: '',
  listStatus: '',   // '' | 'aktif' | 'dibatalkan'
  listBranch: '',

  async ensureData() {
    if (typeof CabangModule !== 'undefined' && CabangModule.load) await CabangModule.load();
    if (typeof DB.ensureCollections === 'function') {
      await DB.ensureCollections(['member', 'membershipPlan', 'checkin', 'coach', 'jenisKelas', 'jadwalKelas'], { limit: 500, maxAgeMs: 15_000 });
    }
  },

  getCoaches() {
    const list = DB.get('coach') || [];
    return list.filter(c => {
      const st = String(c.status || 'Aktif').toLowerCase();
      return st === 'aktif' || st === 'active' || !c.status;
    }).slice().sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));
  },

  getAllCoaches() {
    return (DB.get('coach') || []).slice().sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));
  },

  getMembers() {
    let list = DB.get('member') || [];
    const user = DB.currentUser;
    if (user && user.branch_id && !user.isHq && user.role !== 'admin') {
      list = list.filter(m => !m.branch_id || m.branch_id === user.branch_id);
    }
    return list;
  },

  getBranches() {
    return (typeof CabangModule !== 'undefined' && CabangModule.branches) ? CabangModule.branches : [];
  },

  computeStatus(m) {
    if (typeof MemberModule !== 'undefined' && MemberModule.computeStatus) return MemberModule.computeStatus(m);
    if (m.status === 'cancelled' || m.status === 'freeze') return m.status;
    if (!m.tglBerakhir) return m.status || 'aktif';
    const end = new Date(m.tglBerakhir);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return end < today ? 'expired' : 'aktif';
  },

  statusBadge(s) {
    const map = {
      aktif: 'bg-green-100 text-green-800',
      expired: 'bg-red-100 text-red-800',
      freeze: 'bg-amber-100 text-amber-800',
      cancelled: 'bg-gray-100 text-gray-600'
    };
    const label = { aktif: 'Aktif', expired: 'Expired', freeze: 'Freeze', cancelled: 'Batal' };
    return `<span class="inline-flex px-2 py-0.5 rounded text-xs font-medium ${map[s] || 'bg-gray-100 text-gray-600'}">${label[s] || s}</span>`;
  },

  checkinStatusBadge(c) {
    if (c.dibatalkan) {
      return '<span class="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">Dibatalkan</span>';
    }
    return '<span class="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-800">Aktif</span>';
  },

  formatDate(d) {
    if (!d) return '—';
    try {
      const dt = new Date(d);
      return isNaN(dt) ? d : dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (_) { return d; }
  },

  formatTime(iso) {
    if (!iso) return '';
    try {
      const dt = new Date(iso);
      return dt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    } catch (_) { return ''; }
  },

  branchLabel(item) {
    if (!item) return '—';
    if (item.branchKode) return item.branchKode;
    if (item.branchNama) return item.branchNama;
    if (item.branch_id) {
      const b = this.getBranches().find(x => String(x.id) === String(item.branch_id));
      if (b) return b.kode || b.nama || '—';
    }
    return '—';
  },

  formatDateTime(iso) {
    if (!iso) return '—';
    try {
      const dt = new Date(iso);
      if (isNaN(dt)) return iso;
      return dt.toLocaleString('id-ID', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    } catch (_) { return iso; }
  },

  esc(s) {
    if (s == null) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  today() {
    return new Date().toISOString().slice(0, 10);
  },

  isUnlimited(m) {
    return m.sisaKunjungan == null || m.sisaKunjungan === '' || Number.isNaN(Number(m.sisaKunjungan));
  },

  alreadyCheckedInToday(memberId) {
    const today = this.today();
    return (DB.get('checkin') || []).some(c =>
      String(c.member_id) === String(memberId) &&
      String(c.tanggal) === today &&
      !c.dibatalkan
    );
  },

  todayCheckins() {
    const today = this.today();
    let list = (DB.get('checkin') || []).filter(c => String(c.tanggal) === today && !c.dibatalkan);
    const user = DB.currentUser;
    if (user && user.branch_id && !user.isHq && user.role !== 'admin') {
      list = list.filter(c => !c.branch_id || c.branch_id === user.branch_id);
    }
    return list.slice().sort((a, b) => String(b.waktu || b.created_at || '').localeCompare(String(a.waktu || a.created_at || '')));
  },

  /** Semua check-in dengan filter daftar */
  filteredCheckins() {
    let list = DB.get('checkin') || [];
    const user = DB.currentUser;
    if (user && user.branch_id && !user.isHq && user.role !== 'admin') {
      list = list.filter(c => !c.branch_id || c.branch_id === user.branch_id);
    }

    const q = (this.listSearch || '').trim().toLowerCase();
    if (q) {
      list = list.filter(c =>
        [c.noCheckin, c.namaMember, c.noMember, c.coachNama, c.catatan]
          .filter(Boolean)
          .some(v => String(v).toLowerCase().includes(q))
      );
    }

    if (this.listDateFrom) {
      list = list.filter(c => String(c.tanggal || '') >= this.listDateFrom);
    }
    if (this.listDateTo) {
      list = list.filter(c => String(c.tanggal || '') <= this.listDateTo);
    }

    if (this.listStatus === 'aktif') {
      list = list.filter(c => !c.dibatalkan);
    } else if (this.listStatus === 'dibatalkan') {
      list = list.filter(c => !!c.dibatalkan);
    }

    if (this.listBranch) {
      list = list.filter(c => String(c.branch_id || '') === String(this.listBranch));
    }

    return list.slice().sort((a, b) => {
      const da = String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
      if (da !== 0) return da;
      return String(b.waktu || b.created_at || '').localeCompare(String(a.waktu || a.created_at || ''));
    });
  },

  nextCheckinNo() {
    const list = DB.get('checkin') || [];
    const y = new Date().getFullYear();
    const prefix = 'CI' + String(y).slice(-2);
    let max = 0;
    list.forEach(c => {
      const no = String(c.noCheckin || '');
      if (no.startsWith(prefix)) {
        const n = parseInt(no.slice(prefix.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    });
    return prefix + String(max + 1).padStart(4, '0');
  },

  setTab(tab) {
    this.activeTab = tab === 'list' ? 'list' : tab === 'hadir' ? 'hadir' : 'form';
    App.navigate('checkin');
  },

  async render(container) {
    await this.ensureData();

    // Default tanggal filter ke 7 hari terakhir jika belum di-set
    if (!this.listDateFrom && !this.listDateTo && this.activeTab === 'list') {
      const t = new Date();
      this.listDateTo = t.toISOString().slice(0, 10);
      const from = new Date(t); from.setDate(from.getDate() - 7);
      this.listDateFrom = from.toISOString().slice(0, 10);
    }

    const todayList = this.todayCheckins();
    const tabForm = this.activeTab === 'form' || !this.activeTab;
    const tabList = this.activeTab === 'list';
    const tabHadir = this.activeTab === 'hadir';

    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2">
              <i class="fas fa-clipboard-check text-primary-600"></i> Check-in Member
            </h2>
            <p class="text-sm text-gray-500">Catat kehadiran, lihat histori, edit & hapus check-in</p>
          </div>
          <div class="text-sm text-gray-600 bg-white border rounded-lg px-3 py-1.5">
            Hari ini: <strong class="text-primary-700">${todayList.length}</strong> check-in
          </div>
        </div>

        <!-- Tabs -->
        <div class="flex gap-1 border-b border-gray-200">
          <button type="button" onclick="CheckinModule.setTab('form')"
            class="px-4 py-2.5 text-sm font-medium border-b-2 transition
              ${tabForm ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700'}">
            <i class="fas fa-user-check mr-1.5"></i> Check-in
          </button>
          <button type="button" onclick="CheckinModule.setTab('list')"
            class="px-4 py-2.5 text-sm font-medium border-b-2 transition
              ${tabList ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700'}">
            <i class="fas fa-list mr-1.5"></i> Daftar Check-in
          </button>
          <button type="button" onclick="CheckinModule.setTab('hadir')"
            class="px-4 py-2.5 text-sm font-medium border-b-2 transition
              ${tabHadir ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700'}">
            <i class="fas fa-calendar-check mr-1.5"></i> Kehadiran
          </button>
        </div>

        ${tabForm ? this.renderFormTab(todayList) : tabHadir ? this.renderHadirTab() : this.renderListTab()}
      </div>`;

    if (tabForm) {
      setTimeout(() => document.getElementById('ci-search')?.focus(), 100);
    }
  },

  /* ========== TAB FORM (check-in baru) ========== */
  renderFormTab(todayList) {
    const m = this.selectedMember;
    return `
      <div class="grid lg:grid-cols-5 gap-4">
        <div class="lg:col-span-3 space-y-4">
          <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
            <label class="block text-sm font-semibold text-gray-700 mb-2">Cari Member</label>
            <div class="relative">
              <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
              <input id="ci-search" type="text" autofocus
                class="w-full border border-gray-300 rounded-xl pl-10 pr-3 py-3 text-base focus:ring-2 focus:ring-primary-500"
                placeholder="Nama / no member / telepon — tekan Enter"
                value="${this.esc(this.searchQ)}"
                oninput="CheckinModule.onSearchInput(this.value)"
                onkeydown="if(event.key==='Enter'){event.preventDefault();CheckinModule.onSearchEnter();}">
              <div id="ci-results" class="absolute z-30 left-0 right-0 mt-1 bg-white border rounded-xl shadow-lg max-h-64 overflow-y-auto hidden"></div>
            </div>
            <p class="text-xs text-gray-400 mt-2">Tips: ketik minimal 1 karakter, klik hasil, atau Enter untuk pilih pertama.</p>
          </div>

          <div id="ci-member-card" class="bg-white rounded-xl border border-gray-200 shadow-sm p-5 min-h-[200px]">
            ${m ? this.renderMemberCard(m) : `
              <div class="flex flex-col items-center justify-center text-gray-400 py-10">
                <i class="fas fa-user-check text-4xl mb-3 opacity-40"></i>
                <p class="text-sm">Pilih member untuk check-in</p>
              </div>`}
          </div>
        </div>

        <div class="lg:col-span-2">
          <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="font-semibold text-gray-800 text-sm">Check-in Hari Ini</h3>
              <button type="button" onclick="CheckinModule.setTab('list')" class="text-xs text-primary-600 hover:underline">
                Lihat semua →
              </button>
            </div>
            <div class="overflow-y-auto max-h-[28rem] space-y-2" id="ci-today-list">
              ${this.renderTodayList(todayList)}
            </div>
          </div>
        </div>
      </div>`;
  },

  /* ========== TAB KEHADIRAN (latihan + coach) ========== */
  renderHadirTab() {
    let list = (DB.get('checkin') || []).filter(c => !c.dibatalkan);
    const user = DB.currentUser || {};
    if (user.branch_id && !user.isHq && user.role !== 'admin') {
      list = list.filter(c => !c.branch_id || c.branch_id === user.branch_id);
    }
    list.sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.created_at || '').localeCompare(String(a.created_at || '')));

    const rows = list.map(c => `
      <tr class="border-b border-gray-50 text-sm hover:bg-gray-50">
        <td class="px-3 py-2 whitespace-nowrap">${this.formatDate(c.tanggal)}<div class="text-[10px] text-gray-400">${this.formatTime(c.waktu || c.created_at)}</div></td>
        <td class="px-3 py-2"><div class="font-medium">${this.esc(c.namaMember || '—')}</div><div class="text-[10px] text-gray-400 font-mono">${this.esc(c.noMember || '')}</div></td>
        <td class="px-3 py-2 font-medium text-gray-800">${this.esc(c.jenisKelas || c.catatan || '—')}</td>
        <td class="px-3 py-2">${this.esc(c.coachNama || '—')}</td>
        <td class="px-3 py-2 text-xs">${this.esc(c.jenisKelas || '—')}</td>
        <td class="px-3 py-2 text-xs text-gray-500">${this.esc(this.branchLabel(c))}</td>
      </tr>`).join('') || '<tr><td colspan="6" class="text-center text-gray-400 py-10">Belum ada kehadiran</td></tr>';

    return `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        <div class="px-5 py-4 border-b">
          <h3 class="font-semibold text-gray-800">Daftar Kehadiran Latihan</h3>
          <p class="text-xs text-gray-500 mt-0.5">${list.length} kehadiran · latihan dan coach</p>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left min-w-[700px]">
            <thead class="text-xs uppercase text-gray-500 bg-gray-50 border-b">
              <tr>
                <th class="px-3 py-3">Tanggal</th>
                <th class="px-3 py-3">Member</th>
                <th class="px-3 py-3">Latihan</th>
                <th class="px-3 py-3">Coach</th>
                <th class="px-3 py-3">Tipe</th>
                <th class="px-3 py-3">Cabang</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  },

  /* ========== TAB DAFTAR (lihat / edit / hapus) ========== */
  renderListTab() {
    const list = this.filteredCheckins();
    const branches = this.getBranches();
    const branchOpts = branches.map(b =>
      `<option value="${this.esc(b.id)}" ${this.listBranch === b.id ? 'selected' : ''}>${this.esc(b.kode)} — ${this.esc(b.nama)}</option>`
    ).join('');

    const rows = list.length
      ? list.map(c => `
          <tr class="border-b border-gray-50 hover:bg-gray-50 ${c.dibatalkan ? 'opacity-60' : ''}">
            <td class="px-3 py-2.5 text-xs font-mono text-gray-600 whitespace-nowrap">${this.esc(c.noCheckin || '—')}</td>
            <td class="px-3 py-2.5 text-sm whitespace-nowrap">
              <div class="font-medium text-gray-800">${this.formatDate(c.tanggal)}</div>
              <div class="text-xs text-gray-400">${this.formatTime(c.waktu || c.created_at)}</div>
            </td>
            <td class="px-3 py-2.5">
              <div class="font-medium text-gray-800 text-sm">${this.esc(c.namaMember || '—')}</div>
              <div class="text-xs text-gray-500 font-mono">${this.esc(c.noMember || '')}</div>
            </td>
            <td class="px-3 py-2.5 text-sm text-gray-700 whitespace-nowrap">${this.esc(this.branchLabel(c))}</td>
            <td class="px-3 py-2.5 text-sm text-gray-700">
              ${c.coachNama ? `<i class="fas fa-user-tie text-primary-500 mr-1"></i>${this.esc(c.coachNama)}` : '<span class="text-gray-400">—</span>'}
              <div class="text-[10px] mt-0.5">${this.esc(c.jenisKelas || '—')}</div>
            </td>
            <td class="px-3 py-2.5 text-xs text-gray-600">
              ${c.isUnlimited ? 'Unlimited' : `${c.sisaSebelum ?? '—'} → ${c.sisaSesudah ?? '—'}`}
            </td>
            <td class="px-3 py-2.5 text-sm text-gray-600 max-w-[140px] truncate" title="${this.esc(c.catatan || '')}">
              ${this.esc(c.catatan || '—')}
            </td>
            <td class="px-3 py-2.5">${this.checkinStatusBadge(c)}</td>
            <td class="px-3 py-2.5 whitespace-nowrap text-right">
              <button type="button" onclick="CheckinModule.viewCheckin('${this.esc(c.id)}')"
                class="text-gray-500 hover:text-primary-600 px-1.5" title="Lihat detail">
                <i class="fas fa-eye"></i>
              </button>
              <button type="button" onclick="CheckinModule.openEditForm('${this.esc(c.id)}')"
                class="${c.dibatalkan ? 'text-gray-300 cursor-not-allowed px-1.5' : 'text-primary-600 hover:text-primary-800 px-1.5'}" title="Edit"
                ${c.dibatalkan ? 'disabled' : ''}>
                <i class="fas fa-edit"></i>
              </button>
              <button type="button" onclick="CheckinModule.deleteCheckin('${this.esc(c.id)}')"
                class="text-red-500 hover:text-red-700 px-1.5" title="Hapus">
                <i class="fas fa-trash-alt"></i>
              </button>
            </td>
          </tr>`).join('')
      : `<tr><td colspan="9" class="text-center text-gray-400 py-10 text-sm">Tidak ada data check-in sesuai filter</td></tr>`;

    return `
      <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <!-- Toolbar filter -->
        <div class="px-4 py-3 border-b bg-gray-50 flex flex-wrap items-end gap-3">
          <div class="relative flex-1 min-w-[160px] max-w-xs">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm"></i>
            <input type="text" value="${this.esc(this.listSearch)}"
              placeholder="Cari nama / no member / coach..."
              oninput="CheckinModule.listSearch=this.value;CheckinModule.refreshList()"
              class="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none">
          </div>
          <div>
            <label class="block text-[10px] text-gray-500 mb-0.5">Dari</label>
            <input type="date" value="${this.esc(this.listDateFrom)}"
              onchange="CheckinModule.listDateFrom=this.value;CheckinModule.refreshList()"
              class="border border-gray-300 rounded-lg text-sm px-2 py-1.5">
          </div>
          <div>
            <label class="block text-[10px] text-gray-500 mb-0.5">Sampai</label>
            <input type="date" value="${this.esc(this.listDateTo)}"
              onchange="CheckinModule.listDateTo=this.value;CheckinModule.refreshList()"
              class="border border-gray-300 rounded-lg text-sm px-2 py-1.5">
          </div>
          <div>
            <label class="block text-[10px] text-gray-500 mb-0.5">Status</label>
            <select onchange="CheckinModule.listStatus=this.value;CheckinModule.refreshList()"
              class="border border-gray-300 rounded-lg text-sm px-2 py-1.5 bg-white">
              <option value="" ${!this.listStatus ? 'selected' : ''}>Semua</option>
              <option value="aktif" ${this.listStatus === 'aktif' ? 'selected' : ''}>Aktif</option>
              <option value="dibatalkan" ${this.listStatus === 'dibatalkan' ? 'selected' : ''}>Dibatalkan</option>
            </select>
          </div>
          ${branches.length ? `
          <div>
            <label class="block text-[10px] text-gray-500 mb-0.5">Cabang</label>
            <select onchange="CheckinModule.listBranch=this.value;CheckinModule.refreshList()"
              class="border border-gray-300 rounded-lg text-sm px-2 py-1.5 bg-white min-w-[120px]">
              <option value="">Semua</option>
              ${branchOpts}
            </select>
          </div>` : ''}
          <button type="button" onclick="CheckinModule.resetListFilter()"
            class="text-xs text-gray-500 hover:text-gray-700 px-2 py-1.5 border rounded-lg bg-white">
            <i class="fas fa-redo mr-1"></i>Reset
          </button>
          <span class="text-xs text-gray-500 ml-auto self-center">
            ${list.length} data
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left">
            <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
              <tr>
                <th class="px-3 py-2.5 font-semibold">No. Check-in</th>
                <th class="px-3 py-2.5 font-semibold">Tanggal</th>
                <th class="px-3 py-2.5 font-semibold">Member</th>
                <th class="px-3 py-2.5 font-semibold">Cabang</th>
                <th class="px-3 py-2.5 font-semibold">Coach</th>
                <th class="px-3 py-2.5 font-semibold">Sisa</th>
                <th class="px-3 py-2.5 font-semibold">Catatan</th>
                <th class="px-3 py-2.5 font-semibold">Status</th>
                <th class="px-3 py-2.5 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody id="ci-list-body">
              ${rows}
            </tbody>
          </table>
        </div>
      </div>`;
  },

  refreshList() {
    if (this.activeTab !== 'list') return;
    App.navigate('checkin');
  },

  resetListFilter() {
    this.listSearch = '';
    this.listStatus = '';
    this.listBranch = '';
    const t = new Date();
    this.listDateTo = t.toISOString().slice(0, 10);
    const from = new Date(t); from.setDate(from.getDate() - 7);
    this.listDateFrom = from.toISOString().slice(0, 10);
    this.refreshList();
  },

  /* ========== LIHAT DETAIL ========== */
  viewCheckin(id) {
    const c = (DB.get('checkin') || []).find(x => String(x.id) === String(id));
    if (!c) return Utils.showToast('Data check-in tidak ditemukan', 'error');

    const branch = this.getBranches().find(b => String(b.id) === String(c.branch_id));
    const body = `
      <div class="space-y-4 text-sm">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-xs text-gray-500 font-mono">${this.esc(c.noCheckin || '—')}</p>
            <h3 class="text-lg font-bold text-gray-800 mt-0.5">${this.esc(c.namaMember || '—')}</h3>
            <p class="text-gray-500 font-mono text-xs">${this.esc(c.noMember || '')}</p>
          </div>
          ${this.checkinStatusBadge(c)}
        </div>

        <div class="grid grid-cols-2 gap-3 bg-gray-50 rounded-lg p-3">
          <div>
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Tanggal</p>
            <p class="font-medium text-gray-800">${this.formatDate(c.tanggal)}</p>
          </div>
          <div>
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Waktu</p>
            <p class="font-medium text-gray-800">${this.formatTime(c.waktu || c.created_at) || '—'}</p>
          </div>
          <div>
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Coach</p>
            <p class="font-medium text-gray-800">${this.esc(c.coachNama || '—')}</p>
          </div>
          <div>
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Tipe sesi</p>
            <p class="font-medium text-gray-800">${this.esc(c.jenisKelas || '—')}</p>
          </div>
          <div>
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Sisa kunjungan</p>
            <p class="font-medium text-gray-800">${c.isUnlimited ? 'Unlimited' : `${c.sisaSebelum ?? '—'} → ${c.sisaSesudah ?? '—'}`}</p>
          </div>
          <div>
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Cabang</p>
            <p class="font-medium text-gray-800">${branch ? this.esc(branch.nama) : (c.branch_id || '—')}</p>
          </div>
          <div>
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Dicatat oleh</p>
            <p class="font-medium text-gray-800">${this.esc(c.createdBy || '—')}</p>
          </div>
        </div>

        ${c.catatan ? `
        <div>
          <p class="text-[10px] uppercase text-gray-400 font-semibold mb-1">Catatan</p>
          <p class="text-gray-700 bg-white border rounded-lg px-3 py-2">${this.esc(c.catatan)}</p>
        </div>` : ''}

        ${c.dibatalkan ? `
        <div class="bg-red-50 border border-red-200 rounded-lg p-3 text-red-700 text-xs">
          <i class="fas fa-ban mr-1"></i> Dibatalkan
          ${c.dibatalkanAt ? ' pada ' + this.formatDateTime(c.dibatalkanAt) : ''}
          ${c.dibatalkanBy ? ' oleh ' + this.esc(c.dibatalkanBy) : ''}
        </div>` : ''}

        <div class="text-[11px] text-gray-400 pt-1 border-t">
          Dibuat: ${this.formatDateTime(c.created_at || c.waktu)}
          ${c.updated_at ? ' · Diubah: ' + this.formatDateTime(c.updated_at) : ''}
        </div>

        ${!c.dibatalkan ? `
        <div class="pt-2">
          <button type="button" onclick="App.closeModal();CheckinModule.openEditForm('${this.esc(c.id)}')"
            class="px-3 py-1.5 rounded-lg bg-primary-600 text-white text-xs hover:bg-primary-700">
            <i class="fas fa-edit mr-1"></i> Edit data ini
          </button>
        </div>` : ''}
      </div>`;

    App.openModal('Detail Check-in', body, null);
  },

  /* ========== EDIT ========== */
  openEditForm(id) {
    const c = (DB.get('checkin') || []).find(x => String(x.id) === String(id));
    if (!c) return Utils.showToast('Data check-in tidak ditemukan', 'error');
    if (c.dibatalkan) return Utils.showToast('Check-in yang sudah dibatalkan tidak dapat diedit', 'error');

    const coaches = this.getAllCoaches();
    const coachOpts = coaches.map(ch =>
      `<option value="${this.esc(ch.id)}" ${String(c.coach_id) === String(ch.id) ? 'selected' : ''}>${this.esc(ch.nama)}${ch.spesialisasi ? ' · ' + this.esc(ch.spesialisasi) : ''}</option>`
    ).join('');

    let timeVal = '';
    try {
      const dt = new Date(c.waktu || c.created_at);
      if (!isNaN(dt)) {
        timeVal = String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
      }
    } catch (_) {}

    const body = `
      <form id="ci-edit-form" class="space-y-4 text-sm">
        <div class="bg-gray-50 rounded-lg p-3">
          <p class="font-semibold text-gray-800">${this.esc(c.namaMember)}</p>
          <p class="text-xs text-gray-500 font-mono">${this.esc(c.noCheckin)} · ${this.esc(c.noMember)}</p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Tanggal *</label>
            <input type="date" name="tanggal" required value="${this.esc(c.tanggal || '')}"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 outline-none">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Waktu</label>
            <input type="time" name="waktu" value="${this.esc(timeVal)}"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 outline-none">
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Coach *</label>
          <select name="coach_id" required
            class="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 outline-none">
            <option value="">— Pilih coach —</option>
            ${coachOpts}
          </select>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Jenis Kelas *</label>
          <select name="jenisKelas" required class="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 outline-none">
            <option value="">— Pilih jenis kelas —</option>
            ${this.jenisKelasOptions(c.jenisKelas)}
          </select>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Catatan</label>
          <input type="text" name="catatan" value="${this.esc(c.catatan || '')}"
            placeholder="Mis. Reformer class / Private"
            class="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 outline-none">
        </div>
      </form>`;

    App.openModal('Edit Check-in', body, () => CheckinModule.saveEdit(id));
  },

  async saveEdit(id) {
    const form = document.getElementById('ci-edit-form');
    if (!form) return;

    const c = (DB.get('checkin') || []).find(x => String(x.id) === String(id));
    if (!c) return Utils.showToast('Data tidak ditemukan', 'error');
    if (c.dibatalkan) return Utils.showToast('Check-in dibatalkan tidak dapat diedit', 'error');

    const tanggal = (form.tanggal?.value || '').trim();
    const waktuStr = (form.waktu?.value || '').trim();
    const coachId = (form.coach_id?.value || '').trim();
    const catatan = (form.catatan?.value || '').trim();

    if (!tanggal) return Utils.showToast('Tanggal wajib diisi', 'error');
    if (!coachId) return Utils.showToast('Coach wajib dipilih', 'error');

    const coach = this.getAllCoaches().find(ch => String(ch.id) === String(coachId));
    if (!coach) return Utils.showToast('Coach tidak ditemukan', 'error');

    let waktuIso = c.waktu || c.created_at || new Date().toISOString();
    if (waktuStr) {
      try {
        const [hh, mm] = waktuStr.split(':').map(Number);
        const d = new Date(tanggal + 'T00:00:00');
        d.setHours(hh || 0, mm || 0, 0, 0);
        waktuIso = d.toISOString();
      } catch (_) {}
    } else {
      try {
        const old = new Date(c.waktu || c.created_at);
        const d = new Date(tanggal + 'T00:00:00');
        if (!isNaN(old)) d.setHours(old.getHours(), old.getMinutes(), 0, 0);
        waktuIso = d.toISOString();
      } catch (_) {
        waktuIso = new Date(tanggal + 'T12:00:00').toISOString();
      }
    }

    try {
      const jenisKelas = (form.jenisKelas?.value || '').trim();
    if (!jenisKelas) return Utils.showToast('Jenis kelas wajib diisi', 'error');
      await DB.update('checkin', c.id, {
        tanggal,
        waktu: waktuIso,
        coach_id: coach.id,
        coachNama: coach.nama,
        jenisKelas,
        catatan,
        updated_at: new Date().toISOString(),
        updatedBy: (DB.currentUser || {}).username || ''
      });
      Utils.showToast('Check-in berhasil diubah');
      App.closeModal();
      this.activeTab = 'list';
      App.navigate('checkin');
    } catch (err) {
      console.error(err);
      Utils.showToast(err.message || 'Gagal menyimpan', 'error');
    }
  },

  async restoreSession(c) {
    if (!c || c.dibatalkan || c.isUnlimited || c.member_id == null) return;
    const m = (DB.get('member') || []).find(x => String(x.id) === String(c.member_id));
    if (!m || typeof MemberModule === 'undefined' || !MemberModule.paketList) return;
    let hit = false;
    const paket = MemberModule.paketList(m).map(p => {
      const match = (c.memberPaketId && String(p.id) === String(c.memberPaketId))
        || (!c.memberPaketId && c.plan_id && String(p.plan_id) === String(c.plan_id)
          && String(p.jenisKelas || '').toLowerCase() === String(c.jenisKelas || '').toLowerCase());
      if (!match || hit) return p;
      hit = true;
      return {
        ...p,
        sisa: p.unlimited ? null : (Number(p.sisa) || 0) + 1,
        terpakai: Math.max(0, (Number(p.terpakai) || 0) - 1)
      };
    });
    if (!hit) return;
    const updated = MemberModule.applyPaket({ ...m }, paket);
    updated.updated_at = new Date().toISOString();
    await DB.update('member', m.id, updated);
  },

  /* ========== HAPUS ========== */
  async deleteCheckin(id) {
    const c = (DB.get('checkin') || []).find(x => String(x.id) === String(id));
    if (!c) return Utils.showToast('Data check-in tidak ditemukan', 'error');

    const restoreNote = (!c.dibatalkan && !c.isUnlimited)
      ? '\nSisa kunjungan member akan dikembalikan (+1).'
      : '';
    if (!confirm(`Hapus check-in ${c.namaMember} (${c.noCheckin || c.id})?${restoreNote}\n\nTindakan ini tidak dapat dibatalkan.`)) {
      return;
    }

    try {
      // Kembalikan sisa kunjungan hanya jika belum dibatalkan & bukan unlimited
      if (!c.dibatalkan && !c.isUnlimited && c.member_id != null) {
        await this.restoreSession(c);
      }

      if (typeof DB.remove === 'function') {
        await DB.remove('checkin', c.id);
      } else {
        // fallback soft-delete
        await DB.update('checkin', c.id, {
          dibatalkan: true,
          dibatalkanAt: new Date().toISOString(),
          dibatalkanBy: (DB.currentUser || {}).username || '',
          updated_at: new Date().toISOString()
        });
      }

      Utils.showToast('Check-in dihapus');
      this.activeTab = 'list';
      App.navigate('checkin');
    } catch (err) {
      console.error(err);
      Utils.showToast(err.message || 'Gagal menghapus', 'error');
    }
  },

  /* ========== FORM HELPERS (existing) ========== */
  renderTodayList(list) {
    if (!list.length) return '<p class="text-sm text-gray-400 text-center py-6">Belum ada check-in hari ini</p>';
    return list.map(c => `
      <div class="flex items-start justify-between gap-2 p-2.5 rounded-lg border border-gray-100 hover:bg-gray-50">
        <div class="min-w-0 cursor-pointer" onclick="CheckinModule.viewCheckin('${this.esc(c.id)}')">
          <div class="font-medium text-gray-800 text-sm truncate">${this.esc(c.namaMember)}</div>
          <div class="text-xs text-gray-500 font-mono">${this.esc(c.noMember)} · ${this.formatTime(c.waktu || c.created_at)}</div>
          <div class="text-xs text-gray-400 mt-0.5">
            ${c.isUnlimited ? 'Unlimited' : `Sisa: ${c.sisaSebelum} → ${c.sisaSesudah}`}
            ${c.coachNama ? ` · <span class="text-primary-600"><i class="fas fa-user-tie"></i> ${this.esc(c.coachNama)}</span>` : ''}
            · ${this.esc(c.jenisKelas || '—')}
          </div>
        </div>
        <div class="flex items-center gap-0.5 shrink-0">
          <button type="button" onclick="CheckinModule.viewCheckin('${this.esc(c.id)}')" class="text-xs text-gray-400 hover:text-primary-600 px-1" title="Lihat">
            <i class="fas fa-eye"></i>
          </button>
          <button type="button" onclick="CheckinModule.openEditForm('${this.esc(c.id)}')" class="text-xs text-primary-500 hover:text-primary-700 px-1" title="Edit">
            <i class="fas fa-edit"></i>
          </button>
          <button type="button" onclick="CheckinModule.undo('${this.esc(c.id)}')" class="text-xs text-red-500 hover:text-red-700 px-1.5 py-1" title="Batalkan check-in">
            <i class="fas fa-undo"></i>
          </button>
        </div>
      </div>`).join('');
  },

  renderMemberCard(m) {
    const st = this.computeStatus(m);
    const paket = (typeof MemberModule !== 'undefined' && MemberModule.paketList) ? MemberModule.paketList(m) : [];
    const anyOpen = paket.some(p => p.unlimited || Number(p.sisa) > 0);
    const already = this.alreadyCheckedInToday(m.id);
    const canCheckin = st === 'aktif' && (paket.length ? anyOpen : (this.isUnlimited(m) || Number(m.sisaKunjungan) > 0));

    let warn = '';
    if (st === 'expired') warn = 'Membership sudah expired. Perpanjang dulu di POS.';
    else if (st === 'freeze') warn = 'Membership sedang freeze.';
    else if (st === 'cancelled') warn = 'Membership dibatalkan.';
    else if (!anyOpen && paket.length) warn = 'Semua sisa sesi habis. Perpanjang atau beli paket baru.';
    else if (already) warn = 'Sudah check-in hari ini (bisa check-in lagi jika perlu).';

    const saldoHtml = paket.length
      ? paket.map(p => `<div class="text-sm"><span class="text-gray-500">${this.esc(p.jenisKelas || p.planNama)}</span> <strong class="${Number(p.sisa) === 0 ? 'text-red-600' : 'text-primary-700'}">${p.unlimited || p.sisa == null ? '∞' : p.sisa}</strong></div>`).join('')
      : (this.isUnlimited(m) ? '<span class="text-lg font-bold text-primary-700">Unlimited</span>' : `<span class="text-3xl font-bold text-primary-700">${m.sisaKunjungan ?? '—'}</span>`);

    return `
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <h3 class="text-xl font-bold text-gray-800">${this.esc(m.nama)}</h3>
            ${this.statusBadge(st)}
          </div>
          <p class="text-sm text-gray-500 font-mono mt-0.5">${this.esc(m.noMember)} · ${this.esc(m.telepon || '—')}</p>
          <p class="text-sm text-gray-600 mt-2">
            <i class="fas fa-tag text-gray-400 mr-1"></i>${this.esc(m.planNama || '—')}
          </p>
        </div>
        <div class="text-right">${saldoHtml}</div>
      </div>

      ${warn ? `<div class="mt-4 p-3 rounded-lg text-sm ${already && canCheckin ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-red-50 text-red-700 border border-red-200'}">
        <i class="fas fa-info-circle mr-1"></i>${this.esc(warn)}
      </div>` : ''}

      <div class="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="sm:col-span-3">
          <label class="block text-xs font-semibold text-gray-600 mb-1">Jadwal kelas (opsional)</label>
          <select id="ci-jadwal" class="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm" onchange="CheckinModule.applyJadwal(this.value)">
            <option value="">— Tanpa jadwal —</option>
            ${this.todayJadwalOptions()}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Coach yang bertugas *</label>
          <select id="ci-coach" class="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 outline-none"
            onchange="CheckinModule.selectedCoachId = this.value">
            <option value="">— Pilih coach —</option>
            ${this.getCoaches().map(c =>
              `<option value="${this.esc(c.id)}" ${String(this.selectedCoachId) === String(c.id) ? 'selected' : ''}>${this.esc(c.nama)}${c.spesialisasi ? ' · ' + this.esc(c.spesialisasi) : ''}</option>`
            ).join('')}
          </select>
          ${!this.getCoaches().length ? '<p class="text-[11px] text-amber-600 mt-1">Belum ada coach aktif. Tambah di menu Daftar Coach.</p>' : ''}
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Jenis Kelas *</label>
          <select id="ci-jenis-kelas" class="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm">
            <option value="">— Pilih jenis kelas —</option>
            ${this.jenisKelasOptions()}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Catatan (opsional)</label>
          <input id="ci-catatan" type="text" class="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm" placeholder="Mis. Reformer / HIIT">
        </div>
      </div>

      <div class="mt-5 flex flex-wrap gap-2">
        <button type="button" id="ci-btn-go" onclick="CheckinModule.doCheckin()"
          class="px-6 py-3 rounded-xl text-white font-semibold text-sm flex items-center gap-2 shadow-sm
            ${canCheckin ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-gray-300 cursor-not-allowed'}"
          ${canCheckin ? '' : 'disabled'}>
          <i class="fas fa-check-circle"></i> Check-in Sekarang
        </button>
        <button type="button" onclick="CheckinModule.clearSelection()" class="px-4 py-3 rounded-xl border text-sm text-gray-600 hover:bg-gray-50">
          Batal
        </button>
      </div>`;
  },

  jenisKelasOptions(selected) {
    const list = (DB.get('jenisKelas') || []).filter(j => String(j.is_active) !== '0');
    return list.map(j => `<option value="${this.esc(j.nama)}" ${String(selected || '') === String(j.nama) ? 'selected' : ''}>${this.esc(j.nama)}</option>`).join('');
  },

  todayJadwalOptions() {
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const user = DB.currentUser || {};
    const member = this.selectedMember;
    const branchId = (member && member.branch_id) || user.branch_id || '';
    const lockBranch = user.branch_id && !user.isHq && user.role !== 'admin';
    let list = (DB.get('jadwalKelas') || []).filter(j => j.tanggal === today);
    if (lockBranch && branchId) list = list.filter(j => !j.branch_id || String(j.branch_id) === String(branchId));
    return list.map(j =>
      `<option value="${this.esc(j.id)}">${this.esc(j.jamMulai)} ${this.esc(j.namaKelas)} · ${this.esc(j.coachNama || '')}</option>`
    ).join('');
  },

  ensureOption(select, value, label) {
    if (!select || value == null || value === '') return;
    const v = String(value);
    const found = [...select.options].some(o => String(o.value) === v);
    if (!found) {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = label || v;
      select.appendChild(opt);
    }
    select.value = v;
  },

  applyJadwal(id) {
    this.selectedJadwalId = id || '';
    if (!id) return;
    const j = (DB.get('jadwalKelas') || []).find(x => String(x.id) === String(id));
    if (!j) return;
    const coachSel = document.getElementById('ci-coach');
    const jenis = document.getElementById('ci-jenis-kelas');
    if (coachSel && j.coach_id) {
      this.ensureOption(coachSel, j.coach_id, j.coachNama || j.coach_id);
      this.selectedCoachId = String(j.coach_id);
    }
    if (jenis && j.namaKelas) this.ensureOption(jenis, j.namaKelas, j.namaKelas);
  },

  onSearchInput(q) {
    this.searchQ = q;
    const box = document.getElementById('ci-results');
    if (!box) return;
    q = (q || '').trim().toLowerCase();
    if (q.length < 1) { box.classList.add('hidden'); box.innerHTML = ''; return; }

    const hits = this.getMembers().filter(m =>
      [m.noMember, m.nama, m.telepon, m.email].filter(Boolean).some(v => String(v).toLowerCase().includes(q))
    ).slice(0, 15);

    if (!hits.length) {
      box.innerHTML = '<div class="px-3 py-3 text-sm text-gray-400">Tidak ditemukan</div>';
      box.classList.remove('hidden');
      return;
    }

    box.innerHTML = hits.map(m => {
      const st = this.computeStatus(m);
      const sisa = this.isUnlimited(m) ? '∞' : String(m.sisaKunjungan);
      return `
        <button type="button" class="w-full text-left px-3 py-2.5 hover:bg-primary-50 border-b border-gray-50"
          onclick="CheckinModule.selectMember('${m.id}')">
          <div class="flex justify-between gap-2">
            <span class="font-medium text-gray-800">${this.esc(m.nama)}</span>
            ${this.statusBadge(st)}
          </div>
          <div class="text-xs text-gray-500 mt-0.5">
            <span class="font-mono">${this.esc(m.noMember)}</span>
            ${m.telepon ? ' · ' + this.esc(m.telepon) : ''}
            · Sisa: ${sisa}
          </div>
        </button>`;
    }).join('');
    box.classList.remove('hidden');
  },

  onSearchEnter() {
    const box = document.getElementById('ci-results');
    const first = box?.querySelector('button');
    if (first) first.click();
  },

  selectMember(id) {
    const m = this.getMembers().find(x => String(x.id) === String(id));
    this.selectedMember = m || null;
    const box = document.getElementById('ci-results');
    if (box) box.classList.add('hidden');
    const q = document.getElementById('ci-search');
    if (q && m) q.value = m.nama;
    const card = document.getElementById('ci-member-card');
    if (card) card.innerHTML = m ? this.renderMemberCard(m) : '';
  },

  clearSelection() {
    this.selectedMember = null;
    this.searchQ = '';
    App.navigate('checkin');
  },

  async doCheckin() {
    const m = this.selectedMember;
    if (!m) return Utils.showToast('Pilih member dulu', 'error');

    const fresh = (DB.get('member') || []).find(x => String(x.id) === String(m.id)) || m;
    const st = this.computeStatus(fresh);
    const jenisKelas = (document.getElementById('ci-jenis-kelas')?.value || '').trim();
    if (!jenisKelas) return Utils.showToast('Jenis kelas wajib diisi', 'error');
    const target = (typeof MemberModule !== 'undefined' && MemberModule.findPaketForJenis)
      ? MemberModule.findPaketForJenis(fresh, jenisKelas) : null;
    const unlimited = target ? !!target.unlimited : this.isUnlimited(fresh);
    const sisaSebelum = target ? (unlimited ? null : Number(target.sisa)) : (unlimited ? null : Number(fresh.sisaKunjungan));

    if (st !== 'aktif') return Utils.showToast('Member tidak aktif (' + st + ')', 'error');
    if (!target) return Utils.showToast('Tidak ada sisa paket untuk jenis kelas ' + jenisKelas, 'error');
    if (!unlimited && sisaSebelum <= 0) return Utils.showToast('Sisa sesi ' + jenisKelas + ' habis', 'error');

    if (this.alreadyCheckedInToday(fresh.id)) {
      if (!confirm('Member sudah check-in hari ini. Lanjut check-in lagi?')) return;
    }

    const coachId = this.selectedCoachId || document.getElementById('ci-coach')?.value || '';
    if (!coachId) return Utils.showToast('Pilih coach yang bertugas', 'error');
    const coach = this.getCoaches().find(c => String(c.id) === String(coachId))
      || this.getAllCoaches().find(c => String(c.id) === String(coachId));
    if (!coach) return Utils.showToast('Coach tidak ditemukan. Perbarui daftar coach.', 'error');

    const catatan = (document.getElementById('ci-catatan')?.value || '').trim();
    const jadwalId = document.getElementById('ci-jadwal')?.value || this.selectedJadwalId || '';
    const btn = document.getElementById('ci-btn-go');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menyimpan…'; }

    try {
      const sisaSesudah = unlimited ? null : (sisaSebelum - 1);
      const now = new Date();
      const user = DB.currentUser || {};
      const branchIdCi = fresh.branch_id || user.branch_id || null;
      const branchObjCi = branchIdCi ? this.getBranches().find(x => String(x.id) === String(branchIdCi)) : null;
      const record = {
        id: String(Date.now()) + Math.random().toString(36).slice(2, 6),
        noCheckin: this.nextCheckinNo(),
        member_id: fresh.id,
        noMember: fresh.noMember,
        namaMember: fresh.nama,
        plan_id: target.plan_id || fresh.plan_id || null,
        planNama: target.planNama || '',
        memberPaketId: target.id,
        tanggal: this.today(),
        waktu: now.toISOString(),
        coach_id: coach.id,
        coachNama: coach.nama,
        jenisKelas,
        isUnlimited: unlimited,
        sisaSebelum,
        sisaSesudah,
        catatan,
        jadwal_id: jadwalId || null,
        branch_id: branchIdCi,
        branchKode: branchObjCi ? (branchObjCi.kode || '') : (user.branchKode || ''),
        branchNama: branchObjCi ? (branchObjCi.nama || '') : (user.branchName || ''),
        createdBy: user.username || '',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
        dibatalkan: false
      };

      const paket = MemberModule.paketList(fresh).map(p => {
        if (String(p.id) !== String(target.id)) return p;
        return {
          ...p,
          terpakai: (Number(p.terpakai) || 0) + 1,
          sisa: unlimited ? null : sisaSesudah,
          unlimited
        };
      });
      const updatedMember = MemberModule.applyPaket({ ...fresh }, paket);
      updatedMember.updated_at = now.toISOString();
      await DB.update('member', fresh.id, updatedMember);

      if (typeof DB.add === 'function') {
        await DB.add('checkin', record);
      } else if (typeof DB.save === 'function') {
        await DB.save('checkin', record);
      } else {
        await DB.add('checkin', record);
      }

      if (jadwalId && typeof JadwalModule !== 'undefined' && JadwalModule.markHadir) {
        try { await JadwalModule.markHadir(jadwalId, fresh.id); } catch (_) {}
      }

      this.selectedMember = (DB.get('member') || []).find(x => String(x.id) === String(fresh.id)) || {
        ...fresh,
        sisaKunjungan: sisaSesudah
      };

      Utils.showToast(
        unlimited
          ? `Check-in ${fresh.nama} · Coach ${coach.nama} (unlimited)`
          : `Check-in ${fresh.nama} · Coach ${coach.nama} · sisa ${sisaSesudah}`
      );

      this.activeTab = 'form';
      App.navigate('checkin');
      setTimeout(() => {
        CheckinModule.selectedMember = (DB.get('member') || []).find(x => String(x.id) === String(fresh.id)) || null;
        const card = document.getElementById('ci-member-card');
        if (card && CheckinModule.selectedMember) {
          card.innerHTML = CheckinModule.renderMemberCard(CheckinModule.selectedMember);
        }
        const list = document.getElementById('ci-today-list');
        if (list) list.innerHTML = CheckinModule.renderTodayList(CheckinModule.todayCheckins());
      }, 50);
    } catch (err) {
      console.error(err);
      Utils.showToast(err.message || 'Gagal check-in', 'error');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-check-circle"></i> Check-in Sekarang';
      }
    }
  },

  async undo(checkinId) {
    const list = DB.get('checkin') || [];
    const c = list.find(x => String(x.id) === String(checkinId));
    if (!c || c.dibatalkan) return;
    if (!confirm(`Batalkan check-in ${c.namaMember}? Sisa kunjungan akan dikembalikan.`)) return;

    try {
      if (!c.isUnlimited && c.member_id != null) await this.restoreSession(c);

      await DB.update('checkin', c.id, {
        dibatalkan: true,
        dibatalkanAt: new Date().toISOString(),
        dibatalkanBy: (DB.currentUser || {}).username || '',
        updated_at: new Date().toISOString()
      });

      Utils.showToast('Check-in dibatalkan');
      App.navigate('checkin');
    } catch (err) {
      Utils.showToast(err.message || 'Gagal membatalkan', 'error');
    }
  }
};
