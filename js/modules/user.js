/**
 * SimpleFinaure User & Role Management Module
 * Mengelola akun login dan kustomisasi hak akses role (RBAC)
 */
const UserModule = {
  currentTab: 'users', // 'users' | 'roles'
  users: [],
  roles: [],
  branches: [],

  // Daftar seluruh modul di SimpleFinaure yang dapat diatur izin aksesnya
  allModules: [
    {
      category: 'Ringkasan',
      modules: [
        { id: 'dashboard', name: 'Dashboard' },
        { id: 'pos', name: 'POS Cabang' },
        { id: 'pos-transaksi', name: 'Transaksi POS' },
        { id: 'checkin', name: 'Check-in Member' },
        { id: 'jadwal-kelas', name: 'Jadwal Kelas' },
        { id: 'coach', name: 'Daftar Coach' }
      ]
    },
    {
      category: 'Master Data',
      modules: [
        { id: 'cabang', name: 'Daftar Cabang' },
        { id: 'membership-plan', name: 'Paket Membership' },
        { id: 'member', name: 'Daftar Member' },
        { id: 'proyek', name: 'Daftar Proyek' },
        { id: 'akun', name: 'Daftar Akun (COA)' },
        { id: 'produk', name: 'Daftar Produk' },
        { id: 'kategori-produk', name: 'Daftar Kategori Produk' },
        { id: 'satuan', name: 'Daftar Satuan' },
        { id: 'merek', name: 'Daftar Merek' },
        { id: 'pemasok', name: 'Daftar Pemasok' },
        { id: 'pelanggan', name: 'Daftar Pelanggan' },
        { id: 'karyawan', name: 'Daftar Karyawan' },
        { id: 'voucher', name: 'Daftar Voucher' },
        { id: 'diskon', name: 'Daftar Diskon' },
        { id: 'payroll', name: 'Payroll' },
        { id: 'desain-cetak', name: 'Desain Cetakan' }
      ]
    },
    {
      category: 'Modul Pembelian',
      modules: [
        { id: 'order-pembelian', name: 'Order Pembelian (PO)' },
        { id: 'pembelian', name: 'Faktur Pembelian' }
      ]
    },
    {
      category: 'Modul Penjualan',
      modules: [
        { id: 'surat-pesanan', name: 'Surat Pesanan Penjualan (SO)' },
        { id: 'penjualan', name: 'Faktur Penjualan' },
      ]
    },
    {
      category: 'Modul Persediaan',
      modules: [
        { id: 'penerimaan', name: 'Penerimaan Barang' },
        { id: 'pengiriman', name: 'Pengiriman Barang' },
        { id: 'transfer-cabang', name: 'Transfer Antar Cabang' },
        { id: 'stok-cabang', name: 'Stok per Cabang' },
        { id: 'persediaan', name: 'Daftar Persediaan' }
      ]
    },
    {
      category: 'Modul Keuangan',
      modules: [
        { id: 'kasbank', name: 'Kas & Bank' },
        { id: 'histori-kas', name: 'Histori Kas & Bank' },
        { id: 'hutang', name: 'Modul Hutang' },
        { id: 'piutang', name: 'Modul Piutang' }
      ]
    },
    {
      category: 'Modul Aset Tetap',
      modules: [
        { id: 'aset', name: 'Daftar Aset Tetap' },
        { id: 'penyusutan', name: 'Hitung Penyusutan' }
      ]
    },
    {
      category: 'Akunting',
      modules: [
        { id: 'jurnal', name: 'Jurnal Umum' },
        { id: 'buku-besar', name: 'Buku Besar' },
        { id: 'trial-balance', name: 'Trial Balance (Neraca Saldo)' },
        { id: 'penutupan-buku', name: 'Penutupan Buku' }
      ]
    },
    {
      category: 'Laporan Keuangan',
      modules: [
        { id: 'laba-rugi', name: 'Laporan Laba Rugi' },
        { id: 'neraca', name: 'Laporan Neraca' },
        { id: 'arus-kas', name: 'Laporan Arus Kas' },
        { id: 'laporan-proyek', name: 'Laporan Proyek' }
      ]
    },
    {
      category: 'Pengaturan Sistem',
      modules: [
        { id: 'user-management', name: 'Pengaturan Pengguna & Role' },
        { id: 'pengaturan-data', name: 'Pengaturan Database' },
        { id: 'activity-log', name: 'Log Aktivitas' }
      ]
    }
  ],

  getModuleName(id) {
    for (const group of this.allModules) {
      const found = group.modules.find(m => m.id === id);
      if (found) return found.name;
    }
    return id;
  },

  async render(container) {
    container.innerHTML = `
      <div class="flex justify-center py-20">
        <i class="fas fa-spinner fa-spin text-3xl text-primary-500"></i>
      </div>
    `;

    try {
      const [users, roles, branches] = await Promise.all([
        DB.getUsers(),
        DB.getRoles(),
        DB.getBranches()
      ]);
      this.users = Array.isArray(users) ? users : [];
      this.roles = Array.isArray(roles) ? roles : [];
      this.branches = Array.isArray(branches) ? branches : [];
      if (!this.roles.length) {
        console.warn('[UserModule] Daftar role kosong — cek /api/roles dan status admin.');
      }
      this.renderMain(container);
    } catch (err) {
      container.innerHTML = `
        <div class="bg-red-50 text-red-700 p-5 rounded-xl border border-red-200">
          <p class="font-semibold"><i class="fas fa-exclamation-triangle"></i> Gagal Memuat Pengaturan</p>
          <p class="text-sm mt-1">${Utils.escapeHtml(err.message)}</p>
        </div>
      `;
    }
  },

  renderMain(container) {
    const isTabUsers = this.currentTab === 'users';

    container.innerHTML = `
      <div class="space-y-6">
        <!-- Tab Navigation Header -->
        <div class="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-2 border-b sm:border-b-0 border-gray-200 w-full sm:w-auto pb-2 sm:pb-0">
            <button onclick="UserModule.switchTab('users')"
              class="px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 ${isTabUsers ? 'bg-primary-50 text-primary-700 border border-primary-200' : 'text-gray-600 hover:bg-gray-100'}">
              <i class="fas fa-users"></i> Daftar Pengguna (${this.users.length})
            </button>
            <button onclick="UserModule.switchTab('roles')"
              class="px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 ${!isTabUsers ? 'bg-primary-50 text-primary-700 border border-primary-200' : 'text-gray-600 hover:bg-gray-100'}">
              <i class="fas fa-shield-alt"></i> Hak Akses & Role (${this.roles.length})
            </button>
          </div>

          <div>
            ${isTabUsers ? `
              <button onclick="UserModule.openAddUserModal()" 
                class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium rounded-lg flex items-center gap-2 shadow-sm transition">
                <i class="fas fa-user-plus"></i> Tambah Pengguna
              </button>
            ` : `
              <button onclick="UserModule.openAddRoleModal()" 
                class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium rounded-lg flex items-center gap-2 shadow-sm transition">
                <i class="fas fa-plus-circle"></i> Tambah Role Baru
              </button>
            `}
          </div>
        </div>

        <!-- Tab Body Content -->
        <div id="tab-content">
          ${isTabUsers ? this.renderUsersTabHtml() : this.renderRolesTabHtml()}
        </div>
      </div>
    `;
  },

  switchTab(tab) {
    this.currentTab = tab;
    const content = document.getElementById('content');
    if (content) this.renderMain(content);
  },

  // ==========================================
  // TAB 1: USERS HTML
  // ==========================================
  renderUsersTabHtml() {
    const currentUser = DB.currentUser || {};
    const rolesMap = {};
    this.roles.forEach(r => { rolesMap[r.id] = r; });

    const rows = this.users.map(u => {
      const isSelf = String(u.id) === String(currentUser.id) || u.username === currentUser.username;
      const roleObj = rolesMap[u.role];
      const roleDisplayName = roleObj ? roleObj.name : u.role;
      const isAdminRole = u.role === 'admin';

      const roleBadge = isAdminRole
        ? '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200"><i class="fas fa-shield-alt text-[10px]"></i> ' + Utils.escapeHtml(roleDisplayName) + '</span>'
        : '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200"><i class="fas fa-user-tag text-[10px]"></i> ' + Utils.escapeHtml(roleDisplayName) + '</span>';

      const initial = (u.name || u.username || 'U').charAt(0).toUpperCase();

      return `
        <tr class="hover:bg-gray-50/70 transition">
          <td class="py-3.5 px-4">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-full bg-gradient-to-tr from-primary-600 to-primary-400 text-white flex items-center justify-center font-bold text-sm shadow-sm">
                ${initial}
              </div>
              <div>
                <p class="font-semibold text-gray-800 flex items-center gap-1.5">
                  ${Utils.escapeHtml(u.name || u.username)}
                  ${isSelf ? '<span class="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-normal">(Anda)</span>' : ''}
                </p>
                <p class="text-xs text-gray-500 font-mono">@${Utils.escapeHtml(u.username)}</p>
              </div>
            </div>
          </td>
          <td class="py-3.5 px-4">${roleBadge}</td>
          <td class="py-3.5 px-4 text-xs text-gray-600">${u.branchName ? Utils.escapeHtml(u.branchName) + (u.branchKode ? ' <span class="text-gray-400">(' + Utils.escapeHtml(u.branchKode) + ')</span>' : '') : '<span class="text-gray-400">— HQ / Semua</span>'}</td>
          <td class="py-3.5 px-4 text-xs text-gray-600">${Utils.formatDate(u.created_at)}</td>
          <td class="py-3.5 px-4 text-right">
            <div class="flex items-center justify-end gap-1">
              <button onclick="UserModule.openEditUserModal('${u.id}')" 
                class="px-2.5 py-1.5 text-xs text-primary-600 hover:bg-primary-50 rounded-lg flex items-center gap-1 transition" title="Ubah Pengguna">
                <i class="fas fa-edit"></i> <span class="hidden sm:inline">Ubah</span>
              </button>
              ${!isSelf ? `
                <button onclick="UserModule.deleteUser('${u.id}', '${Utils.escapeHtml(u.username)}')" 
                  class="px-2.5 py-1.5 text-xs text-danger-500 hover:bg-red-50 rounded-lg flex items-center gap-1 transition" title="Hapus Pengguna">
                  <i class="fas fa-trash"></i> <span class="hidden sm:inline">Hapus</span>
                </button>
              ` : `
                <span class="text-xs text-gray-300 italic px-2">Akun Aktif</span>
              `}
            </div>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="bg-gray-50 text-gray-600 text-xs uppercase font-semibold border-b border-gray-200">
                <th class="py-3 px-4">Pengguna</th>
                <th class="py-3 px-4">Hak Akses / Role</th>
                <th class="py-3 px-4">Cabang</th>
                <th class="py-3 px-4">Dibuat Pada</th>
                <th class="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              ${rows || '<tr><td colspan="4" class="py-8 text-center text-gray-400">Belum ada pengguna</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  // ==========================================
  // TAB 2: ROLES & PERMISSIONS HTML
  // ==========================================
  renderRolesTabHtml() {
    const cards = this.roles.map(r => {
      const isSystem = !!r.is_system;
      const isAdmin = r.id === 'admin' || (r.permissions || []).includes('*');

      let permsHtml = '';
      if (isAdmin) {
        permsHtml = '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-purple-100 text-purple-800"><i class="fas fa-check-double text-[10px]"></i> Akses Penuh (Semua Modul & Pengaturan)</span>';
      } else {
        const pList = r.permissions || [];
        permsHtml = pList.map(p => `
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-slate-100 text-slate-700 border border-slate-200 font-medium">
            <i class="fas fa-check text-[9px] text-emerald-600"></i> ${Utils.escapeHtml(this.getModuleName(p))}
          </span>
        `).join('') || '<span class="text-xs text-gray-400 italic">Tidak ada modul yang diizinkan</span>';
      }

      return `
        <div class="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:border-primary-300 transition flex flex-col justify-between">
          <div>
            <div class="flex items-start justify-between gap-3 mb-2">
              <div class="flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg ${isAdmin ? 'bg-purple-100 text-purple-700' : 'bg-primary-100 text-primary-700'} flex items-center justify-center font-bold text-sm">
                  <i class="fas ${isAdmin ? 'fa-shield-alt' : 'fa-user-tag'}"></i>
                </div>
                <div>
                  <h4 class="font-bold text-gray-900 leading-tight">${Utils.escapeHtml(r.name)}</h4>
                  <p class="text-[11px] text-gray-400 font-mono">Kode: ${Utils.escapeHtml(r.id)}</p>
                </div>
              </div>
              <span class="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded ${isSystem ? 'bg-gray-100 text-gray-600' : 'bg-amber-100 text-amber-800'}">
                ${isSystem ? 'Bawaan Sistem' : 'Kustom'}
              </span>
            </div>

            <p class="text-xs text-gray-600 mt-2 mb-3 leading-relaxed">${Utils.escapeHtml(r.description || 'Tidak ada keterangan.')}</p>

            <div class="border-t border-gray-100 pt-3">
              <p class="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Modul yang Boleh Diakses:</p>
              <div class="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                ${permsHtml}
              </div>
            </div>
          </div>

          <div class="border-t border-gray-100 pt-4 mt-4 flex items-center justify-between">
            <span class="text-xs text-gray-400">
              ${isAdmin ? '<i class="fas fa-lock text-[10px]"></i> Role Utama (akses penuh)' : `${(r.permissions || []).length} Modul Terpilih`}
            </span>
            <div class="flex items-center gap-2">
              <button onclick="UserModule.openEditRoleModal('${r.id}')"
                class="px-2.5 py-1.5 text-xs text-primary-600 hover:bg-primary-50 rounded-lg flex items-center gap-1 transition"
                title="${isAdmin ? 'Admin selalu akses penuh; nama/deskripsi dapat diubah' : 'Ubah modul yang diizinkan'}">
                <i class="fas fa-edit"></i> ${isAdmin ? 'Lihat / Edit' : 'Edit Hak Akses'}
              </button>
              ${!isSystem ? `
                <button onclick="UserModule.deleteRole('${r.id}', '${Utils.escapeHtml(r.name)}')"
                  class="px-2.5 py-1.5 text-xs text-danger-500 hover:bg-red-50 rounded-lg flex items-center gap-1 transition">
                  <i class="fas fa-trash"></i> Hapus
                </button>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="space-y-4">
        <div class="grid md:grid-cols-2 gap-4">
          ${cards}
        </div>
      </div>
    `;
  },

  // ==========================================
  // USER MODALS
  // ==========================================
  openAddUserModal() {
    const roleOptions = (this.roles || []).map(r => {
      let hint = '';
      if (r.id === 'admin') hint = ' (Akses Penuh / HQ)';
      else if (r.id === 'branch_manager') hint = ' (1 Cabang)';
      else if (r.id === 'cashier') hint = ' (POS + Check-in)';
      return `<option value="${Utils.escapeHtml(String(r.id))}">${Utils.escapeHtml(r.name)}${hint}</option>`;
    }).join('');

    const branchOptions = (this.branches || []).map(b =>
      `<option value="${Utils.escapeHtml(b.id)}">${Utils.escapeHtml(b.kode)} — ${Utils.escapeHtml(b.nama)}</option>`
    ).join('');

    const body = `
      <div class="space-y-4">
        <div id="user-form-error" class="hidden p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm flex items-start gap-2">
          <i class="fas fa-exclamation-circle mt-0.5 text-red-500"></i>
          <span id="user-form-error-text"></span>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Username *</label>
          <input type="text" id="nu-username" placeholder="contoh: kasir_cb01" required
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
          <p class="text-[11px] text-gray-400 mt-0.5">Gunakan huruf kecil, angka, atau garis bawah tanpa spasi (min. 3 karakter).</p>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Nama Lengkap *</label>
          <input type="text" id="nu-name" placeholder="contoh: Andi Prasetyo" required
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Hak Akses / Role *</label>
          <select id="nu-role" class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none font-medium text-gray-800">
            ${roleOptions}
          </select>
          <p class="text-[11px] text-gray-400 mt-0.5">Manager Cabang & Kasir sebaiknya diikat ke satu cabang di bawah.</p>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Cabang (Akses Data)</label>
          <select id="nu-branch" class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
            <option value="">— Tidak diikat / HQ (semua cabang) —</option>
            ${branchOptions}
          </select>
          <p class="text-[11px] text-gray-400 mt-0.5">Kosong = akses semua cabang (cocok untuk Admin).</p>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Password *</label>
          <input type="password" id="nu-password" placeholder="Minimal 6 karakter" required minlength="6"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Konfirmasi Password *</label>
          <input type="password" id="nu-confirm-password" placeholder="Ulangi password" required minlength="6"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
        </div>
      </div>
    `;

    App.openModal('Tambah Pengguna Baru', body, async () => {
      const username = document.getElementById('nu-username')?.value.trim().toLowerCase();
      const name = document.getElementById('nu-name')?.value.trim();
      const role = document.getElementById('nu-role')?.value;
      const branch_id = document.getElementById('nu-branch')?.value || null;
      const password = document.getElementById('nu-password')?.value;
      const confirmPassword = document.getElementById('nu-confirm-password')?.value;
      const errBox = document.getElementById('user-form-error');
      const errText = document.getElementById('user-form-error-text');

      if (!username || !name || !password) {
        errBox.classList.remove('hidden');
        errText.textContent = 'Semua field wajib diisi.';
        return;
      }

      if (username.length < 3) {
        errBox.classList.remove('hidden');
        errText.textContent = 'Username minimal 3 karakter.';
        return;
      }

      if (password.length < 6) {
        errBox.classList.remove('hidden');
        errText.textContent = 'Password minimal 6 karakter.';
        return;
      }

      if (password !== confirmPassword) {
        errBox.classList.remove('hidden');
        errText.textContent = 'Password dan konfirmasi password tidak cocok.';
        return;
      }

      errBox.classList.add('hidden');
      const result = await DB.createUser({ username, name, role, password, branch_id });
      if (result.success) {
        App.closeModal();
        Utils.showToast(`Pengguna "${username}" berhasil ditambahkan!`);
        App.navigate('user-management');
      } else {
        errBox.classList.remove('hidden');
        errText.textContent = result.error || 'Gagal menambah pengguna.';
      }
    });
  },

  openEditUserModal(id) {
    const user = (this.users || []).find(u => String(u.id) === String(id));
    if (!user) {
      Utils.showToast('Pengguna tidak ditemukan di daftar. Muat ulang halaman.', 'error');
      return;
    }

    if (!this.roles || !this.roles.length) {
      Utils.showToast('Daftar role kosong. Pastikan Anda login sebagai Admin lalu refresh halaman.', 'error');
      return;
    }

    const roleOptions = (this.roles || []).map(r => {
      let hint = '';
      if (r.id === 'admin') hint = ' (Akses Penuh / HQ)';
      else if (r.id === 'branch_manager') hint = ' (1 Cabang)';
      else if (r.id === 'cashier') hint = ' (POS + Check-in)';
      return `<option value="${Utils.escapeHtml(String(r.id))}" ${String(user.role) === String(r.id) ? 'selected' : ''}>${Utils.escapeHtml(r.name)}${hint}</option>`;
    }).join('');

    const branchOptions = (this.branches || []).map(b =>
      `<option value="${Utils.escapeHtml(b.id)}" ${String(user.branch_id || '') === String(b.id) ? 'selected' : ''}>${Utils.escapeHtml(b.kode)} — ${Utils.escapeHtml(b.nama)}</option>`
    ).join('');

    const body = `
      <div class="space-y-4">
        <div id="user-edit-error" class="hidden p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm flex items-start gap-2">
          <i class="fas fa-exclamation-circle mt-0.5 text-red-500"></i>
          <span id="user-edit-error-text"></span>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-500 uppercase mb-1">Username (Tidak dapat diubah)</label>
          <input type="text" value="@${Utils.escapeHtml(user.username)}" readonly
            class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-500 cursor-not-allowed">
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Nama Lengkap *</label>
          <input type="text" id="eu-name" value="${Utils.escapeHtml(user.name || user.username)}" required
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Hak Akses / Role *</label>
          <select id="eu-role" class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none font-medium text-gray-800">
            ${roleOptions}
          </select>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Cabang (Akses Data)</label>
          <select id="eu-branch" class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
            <option value="">— Tidak diikat / HQ (semua cabang) —</option>
            ${branchOptions}
          </select>
          <p class="text-[11px] text-gray-400 mt-0.5">Manager Cabang & Kasir sebaiknya diikat ke satu cabang.</p>
        </div>

        <div class="pt-2 border-t border-gray-100">
          <p class="text-xs font-bold text-gray-700 mb-2 flex items-center gap-1.5">
            <i class="fas fa-key text-gray-400"></i> Reset Password Pengguna (Opsional)
          </p>
          <div class="space-y-3">
            <div>
              <label class="block text-xs text-gray-600 mb-1">Password Baru (Kosongkan jika tidak ingin ganti)</label>
              <input type="password" id="eu-password" placeholder="Minimal 6 karakter"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
            </div>
            <div>
              <label class="block text-xs text-gray-600 mb-1">Konfirmasi Password Baru</label>
              <input type="password" id="eu-confirm-password" placeholder="Ulangi password baru"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
            </div>
          </div>
        </div>
      </div>
    `;

    App.openModal(`Ubah Pengguna @${user.username}`, body, async () => {
      const name = document.getElementById('eu-name')?.value.trim();
      const role = document.getElementById('eu-role')?.value;
      const branch_id = document.getElementById('eu-branch')?.value || null;
      const password = document.getElementById('eu-password')?.value;
      const confirmPassword = document.getElementById('eu-confirm-password')?.value;
      const errBox = document.getElementById('user-edit-error');
      const errText = document.getElementById('user-edit-error-text');

      if (!name) {
        errBox.classList.remove('hidden');
        errText.textContent = 'Nama lengkap wajib diisi.';
        return;
      }

      if (!role) {
        errBox.classList.remove('hidden');
        errText.textContent = 'Hak akses / role wajib dipilih.';
        return;
      }

      if (password) {
        if (password.length < 8) {
          errBox.classList.remove('hidden');
          errText.textContent = 'Password baru minimal 8 karakter.';
          return;
        }
        if (password !== confirmPassword) {
          errBox.classList.remove('hidden');
          errText.textContent = 'Password baru dan konfirmasi tidak cocok.';
          return;
        }
      }

      errBox.classList.add('hidden');
      const result = await DB.updateUser(id, { name, role, password, branch_id });
      if (result.success) {
        App.closeModal();
        Utils.showToast(`Pengguna "${user.username}" berhasil diperbarui!`);
        App.navigate('user-management');
      } else {
        errBox.classList.remove('hidden');
        errText.textContent = result.error || 'Gagal memperbarui pengguna.';
      }
    });
  },

  async deleteUser(id, username) {
    if (!Utils.confirm(`Yakin ingin menghapus pengguna "${username}"? Pengguna ini tidak akan bisa login lagi.`)) {
      return;
    }

    const res = await DB.deleteUser(id);
    if (res.success) {
      Utils.showToast(`Pengguna "${username}" telah dihapus.`);
      App.navigate('user-management');
    } else {
      Utils.showToast(res.error || 'Gagal menghapus pengguna.', 'error');
    }
  },

  // ==========================================
  // ROLE MODALS (CUSTOM ROLES & PERMISSIONS)
  // ==========================================
  openAddRoleModal() {
    this.showRoleFormModal(null);
  },

  openEditRoleModal(roleId) {
    const role = this.roles.find(r => String(r.id) === String(roleId));
    if (!role) {
      Utils.showToast('Role tidak ditemukan di daftar. Muat ulang halaman.', 'error');
      return;
    }
    this.showRoleFormModal(role);
  },

  showRoleFormModal(existingRole = null) {
    const isEdit = !!existingRole;
    const isAdminRole = isEdit && (existingRole.id === 'admin' || (existingRole.permissions || []).includes('*'));
    const currentPerms = existingRole ? (existingRole.permissions || []) : [];

    const moduleCategoriesHtml = this.allModules.map((group, gIdx) => {
      const itemsHtml = group.modules.map(m => {
        const checked = isAdminRole || currentPerms.includes('*') || currentPerms.includes(m.id) ? 'checked' : '';
        const dis = isAdminRole ? 'disabled' : '';
        return `
          <label class="flex items-center gap-2 text-xs text-gray-700 p-1.5 rounded hover:bg-gray-100 cursor-pointer ${isAdminRole ? 'opacity-70' : ''}">
            <input type="checkbox" name="role_perms" value="${m.id}" ${checked} ${dis} class="rounded text-primary-600 focus:ring-primary-500">
            <span>${Utils.escapeHtml(m.name)}</span>
          </label>
        `;
      }).join('');

      return `
        <div class="role-perm-category bg-gray-50 border border-gray-200 rounded-lg p-3" data-role-cat="${gIdx}">
          <div class="flex items-center justify-between mb-2 pb-1 border-b border-gray-200">
            <span class="text-xs font-bold text-gray-800 uppercase tracking-wider">${Utils.escapeHtml(group.category)}</span>
            ${!isAdminRole ? `
            <div class="flex gap-2 text-[10px]">
              <button type="button" onclick="UserModule.toggleCategoryCheckboxes(this, true)" class="text-primary-600 hover:underline">Pilih Semua</button>
              <span class="text-gray-300">|</span>
              <button type="button" onclick="UserModule.toggleCategoryCheckboxes(this, false)" class="text-gray-500 hover:underline">Hapus</button>
            </div>` : '<span class="text-[10px] text-purple-600">Akses penuh</span>'}
          </div>
          <div class="grid sm:grid-cols-2 gap-1">
            ${itemsHtml}
          </div>
        </div>
      `;
    }).join('');

    const body = `
      <div class="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
        <div id="role-form-error" class="hidden p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm flex items-start gap-2">
          <i class="fas fa-exclamation-circle mt-0.5 text-red-500"></i>
          <span id="role-form-error-text"></span>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Nama Role / Jabatan *</label>
          <input type="text" id="rf-name" placeholder="contoh: Staf Gudang & Logistik" value="${Utils.escapeHtml(existingRole?.name || '')}" required
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-700 uppercase mb-1">Keterangan / Deskripsi</label>
          <input type="text" id="rf-desc" placeholder="contoh: Mengelola pesanan, stok barang, dan penerimaan" value="${Utils.escapeHtml(existingRole?.description || '')}"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
        </div>

        <div class="pt-2">
          <div class="flex items-center justify-between mb-2">
            <label class="block text-xs font-bold text-gray-800 uppercase">Pilih Modul yang Diizinkan:</label>
            <div class="flex gap-3 text-xs">
              <button type="button" onclick="UserModule.toggleAllCheckboxes(true)" class="text-primary-600 font-semibold hover:underline">
                <i class="fas fa-check-square"></i> Pilih Semua Modul
              </button>
              <button type="button" onclick="UserModule.toggleAllCheckboxes(false)" class="text-gray-500 hover:underline">
                <i class="fas fa-square"></i> Hapus Semua
              </button>
            </div>
          </div>
          <div class="space-y-3">
            ${moduleCategoriesHtml}
          </div>
        </div>
      </div>
    `;

    App.openModal(isEdit ? `Edit Role: ${existingRole.name}` : 'Tambah Role Kustom Baru', body, async () => {
      const name = document.getElementById('rf-name')?.value.trim();
      const description = document.getElementById('rf-desc')?.value.trim();
      const errBox = document.getElementById('role-form-error');
      const errText = document.getElementById('role-form-error-text');

      if (!name) {
        errBox.classList.remove('hidden');
        errText.textContent = 'Nama role wajib diisi.';
        return;
      }

      let checkedPerms = [];
      document.querySelectorAll('input[name="role_perms"]:checked').forEach(cb => {
        checkedPerms.push(cb.value);
      });

      // Role admin selalu akses penuh
      if (isEdit && existingRole && (existingRole.id === 'admin' || isAdminRole)) {
        checkedPerms = ['*'];
      }

      if (checkedPerms.length === 0) {
        errBox.classList.remove('hidden');
        errText.textContent = 'Pilih minimal satu modul untuk role ini.';
        return;
      }

      errBox.classList.add('hidden');

      let result;
      if (isEdit) {
        result = await DB.updateRole(existingRole.id, { name, description, permissions: checkedPerms });
      } else {
        result = await DB.createRole({ name, description, permissions: checkedPerms });
      }

      if (result.success) {
        App.closeModal();
        Utils.showToast(isEdit ? `Role "${name}" berhasil diperbarui!` : `Role "${name}" berhasil dibuat!`);
        App.navigate('user-management');
      } else {
        errBox.classList.remove('hidden');
        errText.textContent = result.error || 'Gagal menyimpan role.';
      }
    });
  },

  toggleCategoryCheckboxes(btn, check) {
    const parent = btn.closest('.role-perm-category') || btn.closest('[data-role-cat]');
    if (!parent) return;
    parent.querySelectorAll('input[name="role_perms"]').forEach(cb => {
      if (!cb.disabled) cb.checked = check;
    });
  },

  toggleAllCheckboxes(check) {
    document.querySelectorAll('input[name="role_perms"]').forEach(cb => {
      cb.checked = check;
    });
  },

  async deleteRole(id, name) {
    if (!Utils.confirm(`Yakin ingin menghapus role "${name}"?`)) {
      return;
    }

    const res = await DB.deleteRole(id);
    if (res.success) {
      Utils.showToast(`Role "${name}" berhasil dihapus.`);
      App.navigate('user-management');
    } else {
      Utils.showToast(res.error || 'Gagal menghapus role.', 'error');
    }
  }
};
