/**
 * SimpleFinaure Main Application
 */
const App = {
  currentPage: 'dashboard',
  modalCallback: null,

  async init() {
    this.bindEvents();
    try {
      const status = await DB.init();
      this.updateUserUI();

      if (DB.isServerMode && !status.authenticated) {
        this.showLoginModal();
      } else {
        this.hideLoginModal();
        this.applyRolePermissions();
        const landingPage = this.getFirstAccessiblePage();
        this.navigate(landingPage);
      }
    } catch (e) {
      console.error('App init error:', e);
      this.navigate('dashboard');
    }
  },

  bindEvents() {
    // Navigation
    document.querySelectorAll('.nav-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const page = link.dataset.page;
        if (page) this.navigate(page);
      });
    });

    // Sidebar groups
    document.querySelectorAll('.nav-group').forEach(btn => {
      btn.addEventListener('click', () => {
        const group = btn.dataset.group;
        const submenu = document.getElementById('submenu-' + group);
        btn.classList.toggle('open');
        submenu.classList.toggle('open');
        submenu.classList.toggle('hidden');
      });
    });

    // Open first groups by default
    document.querySelectorAll('.nav-group').forEach(btn => {
      btn.classList.add('open');
      const group = btn.dataset.group;
      const submenu = document.getElementById('submenu-' + group);
      if (submenu) {
        submenu.classList.add('open');
        submenu.classList.remove('hidden');
      }
    });

    // Modal
    document.getElementById('modal-close').addEventListener('click', () => this.closeModal());
    document.getElementById('modal-cancel').addEventListener('click', () => this.closeModal());
    document.getElementById('modal-save').addEventListener('click', () => {
      if (this.modalCallback) this.modalCallback();
    });

    // User menu dropdown toggle
    const userMenuBtn = document.getElementById('btn-user-menu');
    const userDropdown = document.getElementById('user-dropdown-menu');
    if (userMenuBtn && userDropdown) {
      userMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        userDropdown.classList.toggle('hidden');
      });
      document.addEventListener('click', (e) => {
        if (!userMenuBtn.contains(e.target) && !userDropdown.contains(e.target)) {
          userDropdown.classList.add('hidden');
        }
      });
    }

    // Logout button
    document.getElementById('btn-logout')?.addEventListener('click', () => {
      userDropdown?.classList.add('hidden');
      DB.logout();
    });

    // Manage users button
    document.getElementById('btn-manage-users')?.addEventListener('click', () => {
      userDropdown?.classList.add('hidden');
      this.navigate('user-management');
    });

    // Change password button
    document.getElementById('btn-change-password')?.addEventListener('click', () => {
      userDropdown?.classList.add('hidden');
      this.openChangePasswordModal();
    });

    // Import file (dipakai dari halaman Pengaturan Data)
        document.getElementById('import-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!Utils.confirm(`Restore dari file "${file.name}"?\n\nData saat ini akan diganti dengan isi backup. Lanjutkan?`)) {
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          Utils.showToast('Memulihkan data...');
          const success = await DB.import(ev.target.result);
          if (success) {
            Utils.showToast('Recovery berhasil — data dipulihkan dari backup');
            this.navigate('dashboard');
          } else {
            Utils.showToast('Gagal recovery data', 'error');
          }
        } catch (err) {
          Utils.showToast(err.message || 'Gagal recovery data', 'error');
        }
        e.target.value = '';
      };
      reader.onerror = () => {
        Utils.showToast('Gagal membaca file', 'error');
        e.target.value = '';
      };
      reader.readAsText(file);
    });

    // Sidebar toggle mobile
    document.getElementById('btn-toggle-sidebar')?.addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
    });
  },

  updateUserUI() {
    const user = DB.currentUser || { name: 'Admin', username: 'admin', role: 'admin' };
    const nameEl = document.getElementById('user-display-name');
    const avatarEl = document.getElementById('user-avatar');
    const roleEl = document.getElementById('dropdown-user-role');
    const userMenuContainer = document.getElementById('user-menu-container');
    const branchBadge = document.getElementById('header-branch-badge');
    const branchText = document.getElementById('header-branch-text');
    const ddBranch = document.getElementById('dropdown-user-branch');
    const ddBranchLabel = document.getElementById('dropdown-branch-label');

    if (!DB.isServerMode) {
      if (userMenuContainer) userMenuContainer.classList.add('hidden');
      if (branchBadge) branchBadge.classList.add('hidden');
      return;
    }

    if (userMenuContainer) userMenuContainer.classList.remove('hidden');
    if (nameEl) nameEl.textContent = user.name || user.username || 'User';
    if (avatarEl) avatarEl.textContent = (user.name || user.username || 'U').charAt(0).toUpperCase();
    if (roleEl) {
      roleEl.textContent = (user.roleName || user.role || 'User') + ' · @' + (user.username || '');
    }

    // Indikator cabang aktif (selalu terlihat di header)
    let branchLabel = '';
    if (user.branchName || user.branchKode) {
      branchLabel = (user.branchKode ? user.branchKode + ' — ' : '') + (user.branchName || '');
    } else if (user.role === 'admin' || user.isHq) {
      branchLabel = 'HQ (Semua Cabang)';
    } else {
      branchLabel = 'Belum diikat cabang';
    }
    if (branchBadge && branchText) {
      branchText.textContent = branchLabel;
      branchBadge.classList.remove('hidden');
      branchBadge.classList.add('inline-flex');
      if (!user.branch_id && !(user.role === 'admin' || user.isHq)) {
        branchBadge.classList.remove('bg-primary-50', 'border-primary-200');
        branchBadge.classList.add('bg-amber-50', 'border-amber-200');
        if (branchText) branchText.classList.add('text-amber-800');
      }
    }
    if (ddBranch && ddBranchLabel) {
      ddBranchLabel.textContent = branchLabel;
      ddBranch.classList.remove('hidden');
    }

    // Hide admin-only menu for non-admins
    const manageUsersBtn = document.getElementById('btn-manage-users');
    const manageUsersSidebar = document.querySelector('.nav-link[data-page="user-management"]');
    const pengaturanDataSidebar = document.querySelector('.nav-link[data-page="pengaturan-data"]');
    const desainCetakSidebar = document.querySelector('.nav-link[data-page="desain-cetak"]');
    const activityLogSidebar = document.querySelector('.nav-link[data-page="activity-log"]');
    const isAdmin = user.role === 'admin'
      || (Array.isArray(user.permissions) && user.permissions.includes('*'))
      || /admin/i.test(String(user.roleName || user.role || ''));
    [manageUsersBtn, manageUsersSidebar, pengaturanDataSidebar, desainCetakSidebar, activityLogSidebar].forEach(el => {
      if (!el) return;
      if (isAdmin) el.classList.remove('hidden');
      else el.classList.add('hidden');
    });
  },

  canAccess(page) {
    if (!DB.isServerMode) return true;
    const user = DB.currentUser;
    if (!user) return false;
    if (user.role === 'admin' || (Array.isArray(user.permissions) && user.permissions.includes('*'))) return true;
    const perms = user.permissions || [];
    if (perms.includes(page)) return true;
    const isManager = user.role === 'branch_manager' || /manager/i.test(String(user.roleName || user.role || ''));
    if (isManager && (page === 'pos' || page === 'pos-transaksi')) return true;
    if ((page === 'pos' || page === 'pos-transaksi') && (perms.includes('pos') || perms.includes('pos-transaksi'))) return true;
    if (page === 'pengaturan-data' && (perms.includes('pengaturan-data') || perms.includes('user-management'))) return true;
    if (page === 'activity-log' && perms.includes('activity-log')) return true;
    if (page === 'user-management' && perms.includes('user-management')) return true;
    // Alias: laporan GL memakai permission jurnal
    if ((page === 'buku-besar' || page === 'trial-balance' || page === 'penutupan-buku') && perms.includes('jurnal')) {
      return true;
    }
    // Alias modul Kasir
    if (page === 'pos-transaksi' && (perms.includes('pos') || perms.includes('pos-transaksi'))) return true;
    if (page === 'coach' && (perms.includes('coach') || perms.includes('karyawan') || perms.includes('member'))) return true;
    if (page === 'payroll' && (perms.includes('payroll') || perms.includes('karyawan') || perms.includes('coach') || perms.includes('*'))) return true;
    if (page === 'membership-plan' && (perms.includes('membership-plan') || perms.includes('member'))) return true;
    if ((page === 'voucher' || page === 'diskon') && (perms.includes('produk') || perms.includes('pos') || perms.includes('*'))) return true;
    if (page === 'jenis-kelas' && (perms.includes('checkin') || perms.includes('membership-plan') || perms.includes('pos'))) return true;
    if (page === 'laporan-coach' && (perms.includes('checkin') || perms.includes('coach') || perms.includes('payroll') || perms.includes('pos'))) return true;
    if (page === 'order-pembelian' && perms.includes('penerimaan')) return true;
    if ((page === 'transfer-cabang' || page === 'stok-cabang') && (perms.includes('pengiriman') || perms.includes('persediaan') || perms.includes('penerimaan'))) return true;
    return false;
  },

  getFirstAccessiblePage() {
    if (this.canAccess('dashboard')) return 'dashboard';
    const user = DB.currentUser;
    if (user && Array.isArray(user.permissions)) {
      for (const p of user.permissions) {
        if (p !== '*' && p !== 'user-management') return p;
      }
    }
    return 'dashboard';
  },

  applyRolePermissions() {
    const user = DB.currentUser;
    if (!DB.isServerMode || !user) return;

    // Filter each nav-link
    document.querySelectorAll('.nav-link').forEach(link => {
      const page = link.dataset.page;
      if (page) {
        if (this.canAccess(page)) {
          link.classList.remove('hidden');
        } else {
          link.classList.add('hidden');
        }
      }
    });

    // Filter each nav-group
    document.querySelectorAll('.nav-group').forEach(btn => {
      const group = btn.dataset.group;
      const submenu = document.getElementById('submenu-' + group);
      if (submenu) {
        const visibleLinks = submenu.querySelectorAll('.nav-link:not(.hidden)');
        const groupContainer = btn.closest('.px-3');
        if (visibleLinks.length === 0) {
          if (groupContainer) groupContainer.classList.add('hidden');
          else btn.classList.add('hidden');
          submenu.classList.add('hidden');
        } else {
          if (groupContainer) groupContainer.classList.remove('hidden');
          else btn.classList.remove('hidden');
        }
      }
    });
  },

  showLoginModal() {
    const modal = document.getElementById('login-screen');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      document.getElementById('login-username')?.focus();
    }
  },

  hideLoginModal() {
    const modal = document.getElementById('login-screen');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
    const errBox = document.getElementById('login-error');
    if (errBox) errBox.classList.add('hidden');
  },

  async handleLogin() {
    const usernameInput = document.getElementById('login-username');
    const passwordInput = document.getElementById('login-password');
    const errBox = document.getElementById('login-error');
    const errText = document.getElementById('login-error-text');
    const submitBtn = document.getElementById('btn-login-submit');

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
      errBox.classList.remove('hidden');
      errText.textContent = 'Harap isi username dan password.';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memverifikasi...';
    errBox.classList.add('hidden');

    try {
      const result = await DB.login(username, password);
      if (result.success) {
        this.hideLoginModal();
        this.updateUserUI();
        this.applyRolePermissions();
        const landingPage = this.getFirstAccessiblePage();
        this.navigate(landingPage);
        Utils.showToast(`Selamat datang kembali, ${result.user?.name || username}!`);
        passwordInput.value = '';
      } else {
        errBox.classList.remove('hidden');
        errText.textContent = result.error || 'Username atau password salah.';
      }
    } catch (err) {
      errBox.classList.remove('hidden');
      errText.textContent = 'Terjadi kesalahan sistem: ' + err.message;
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<span>Masuk ke Sistem</span>';
    }
  },

  togglePasswordVisibility(inputId, btn) {
    const input = document.getElementById(inputId);
    if (!input) return;
    const icon = btn.querySelector('i');
    if (input.type === 'password') {
      input.type = 'text';
      if (icon) {
        icon.classList.remove('fa-eye');
        icon.classList.add('fa-eye-slash');
      }
    } else {
      input.type = 'password';
      if (icon) {
        icon.classList.remove('fa-eye-slash');
        icon.classList.add('fa-eye');
      }
    }
  },

  openChangePasswordModal() {
    const modal = document.getElementById('modal-change-password');
    const errBox = document.getElementById('cp-error');
    if (errBox) errBox.classList.add('hidden');
    document.getElementById('change-password-form')?.reset();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.getElementById('cp-current')?.focus();
  },

  async handleChangePasswordSubmit() {
    const cur = document.getElementById('cp-current').value;
    const pwd = document.getElementById('cp-new').value;
    const conf = document.getElementById('cp-confirm').value;
    const errBox = document.getElementById('cp-error');

    if (pwd !== conf) {
      errBox.classList.remove('hidden');
      errBox.textContent = 'Password baru dan konfirmasi tidak cocok.';
      return;
    }

    if (pwd.length < 6) {
      errBox.classList.remove('hidden');
      errBox.textContent = 'Password baru minimal 6 karakter.';
      return;
    }

    errBox.classList.add('hidden');
    const res = await DB.changePassword(cur, pwd);
    if (res.success) {
      const modal = document.getElementById('modal-change-password');
      modal.classList.add('hidden');
      modal.classList.remove('flex');
      Utils.showToast('Password berhasil diperbarui.');
    } else {
      errBox.classList.remove('hidden');
      errBox.textContent = res.error || 'Gagal mengubah password.';
    }
  },

  navigate(page) {
    this.currentPage = page;
    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    document.querySelector(`.nav-link[data-page="${page}"]`)?.classList.add('active');

    const titles = {
      dashboard: 'Dashboard',
      cabang: 'Daftar Cabang',
      'membership-plan': 'Paket Membership',
      'jenis-kelas': 'Jenis Kelas',
      member: 'Daftar Member',
      pos: 'POS Cabang',
      'pos-transaksi': 'Transaksi POS',
      checkin: 'Check-in Member',
      'jadwal-kelas': 'Jadwal Kelas',
      'transfer-cabang': 'Transfer Antar Cabang',
      'stok-cabang': 'Stok per Cabang',
      payroll: 'Payroll',
      coach: 'Daftar Coach',
      proyek: 'Daftar Proyek',
      akun: 'Daftar Akun',
      produk: 'Daftar Produk',
      voucher: 'Daftar Voucher',
      diskon: 'Daftar Diskon',
      'kategori-produk': 'Daftar Kategori Produk',
      satuan: 'Daftar Satuan',
      merek: 'Daftar Merek',
      pemasok: 'Daftar Pemasok',
      'rekening-kas': 'Rekening Kas/Bank',
      pelanggan: 'Daftar Pelanggan',
      karyawan: 'Daftar Karyawan',
      'desain-cetak': 'Desain Cetakan',
      'order-pembelian': 'Order Pembelian',
      'surat-pesanan': 'Surat Pesanan Penjualan',
      pembelian: 'Faktur Pembelian',
      penjualan: 'Faktur Penjualan',
      penerimaan: 'Penerimaan Barang',
      pengiriman: 'Pengiriman Barang',
      persediaan: 'Daftar Persediaan',
      kasbank: 'Kas & Bank',
      'histori-kas': 'Histori Kas & Bank',
      hutang: 'Modul Hutang',
      piutang: 'Modul Piutang',
      aset: 'Daftar Aset Tetap',
      penyusutan: 'Hitung Penyusutan',
      jurnal: 'Jurnal Umum',
      'buku-besar': 'Buku Besar',
      'trial-balance': 'Trial Balance (Neraca Saldo)',
      'penutupan-buku': 'Penutupan Buku',
      'laba-rugi': 'Laporan Laba Rugi',
      neraca: 'Laporan Neraca',
      'arus-kas': 'Laporan Arus Kas',
      'laporan-proyek': 'Laporan Proyek',
      'laporan-coach': 'Laporan Kehadiran Coach',
      'user-management': 'Pengaturan Pengguna & Role',
      'pengaturan-data': 'Pengaturan Database',
      'activity-log': 'Log Aktivitas'
    };
    document.getElementById('page-title').textContent = titles[page] || page;

    // Access control permission guard
    if (!this.canAccess(page)) {
      document.getElementById('page-title').textContent = 'Akses Dibatasi';
      const content = document.getElementById('content');
      const user = DB.currentUser || {};
      const fallback = this.getFirstAccessiblePage();
      content.innerHTML = `
        <div class="max-w-md mx-auto my-12 bg-white rounded-2xl border border-amber-200 shadow-sm p-6 text-center">
          <div class="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-amber-200">
            <i class="fas fa-shield-alt text-2xl"></i>
          </div>
          <h3 class="text-lg font-bold text-gray-800">Akses Dibatasi</h3>
          <p class="text-xs text-gray-600 mt-2 leading-relaxed">
            Role Anda (<strong>${Utils.escapeHtml(user.roleName || user.role || 'Pengguna')}</strong>) tidak memiliki izin untuk mengakses halaman ini.
          </p>
          <div class="mt-6">
            <button onclick="App.navigate('${fallback}')" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium transition shadow-sm">
              <i class="fas fa-arrow-left mr-1.5"></i> Ke Halaman yang Diizinkan
            </button>
          </div>
        </div>
      `;
      return;
    }

    const content = document.getElementById('content');
    content.innerHTML = '<div class="flex justify-center py-20"><i class="fas fa-spinner fa-spin text-3xl text-primary-500"></i></div>';

    setTimeout(() => {
      try {
        if (page === 'dashboard') Dashboard.render(content);
        else if (page === 'cabang') CabangModule.render(content);
        else if (page === 'member') MemberModule.render(content);
        else if (page === 'pos') PosModule.render(content);
        else if (page === 'pos-transaksi') PosModule.renderTransactionPage(content);
        else if (page === 'checkin') CheckinModule.render(content);
        else if (page === 'jadwal-kelas') JadwalModule.render(content);
        else if (page === 'transfer-cabang') TransferModule.render(content);
        else if (page === 'stok-cabang') TransferModule.renderLaporan(content);
        else if (page === 'payroll') PayrollModule.render(content);
        else if (['proyek','akun','produk','kategori-produk','satuan','merek','pemasok','pelanggan','karyawan','membership-plan','jenis-kelas','coach','voucher','diskon','rekening-kas'].includes(page)) Master.render(page, content);
        else if (['order-pembelian','surat-pesanan'].includes(page)) Order.render(page, content);
        else if (['pembelian','penjualan','penerimaan','pengiriman','kasbank'].includes(page)) Transaksi.render(page, content);
        else if (['aset','penyusutan'].includes(page)) Aset.render(page, content);
        else if (page === 'histori-kas') {
          if (typeof Laporan !== 'undefined' && typeof Laporan.renderHistoriKas === 'function') {
            Laporan.renderHistoriKas(content);
          } else {
            content.innerHTML = '<div class="bg-red-50 text-red-700 p-4 rounded-lg">Modul Histori Kas belum termuat. Hard-refresh (Ctrl+F5) atau pastikan file <code>js/modules/laporan.js</code> ada.</div>';
          }
        }
        else if (page === 'penutupan-buku') {
          if (typeof Penutupan !== 'undefined') Penutupan.render(content);
          else content.innerHTML = '<div class="bg-red-50 text-red-700 p-4 rounded-lg">Modul Penutupan Buku belum termuat.</div>';
        }
        else if (['hutang','piutang','persediaan','jurnal','trial-balance','buku-besar'].includes(page)) Laporan.render(page, content);
        else if (page === 'desain-cetak') Print.renderDesignPage(content);
        else if (page === 'laporan-coach') {
          if (typeof LaporanCoach !== 'undefined') LaporanCoach.render(content);
          else content.innerHTML = '<div class="bg-red-50 text-red-700 p-4 rounded-lg">Modul Laporan Coach belum termuat.</div>';
        }
        else if (page === 'laporan-proyek') {
          if (typeof LaporanProyek !== 'undefined') LaporanProyek.render(content);
          else content.innerHTML = '<div class="bg-red-50 text-red-700 p-4 rounded-lg">Modul Laporan Proyek belum termuat.</div>';
        }
        else if (['laba-rugi','neraca','arus-kas'].includes(page)) Laporan.renderKeuangan(page, content);
        else if (page === 'user-management') {
          if (typeof UserModule !== 'undefined') UserModule.render(content);
          else content.innerHTML = '<div class="bg-red-50 text-red-700 p-4 rounded-lg">Modul Pengaturan Pengguna belum termuat.</div>';
        }
        else if (page === 'pengaturan-data') {
          this.renderPengaturanData(content);
        }
        else if (page === 'activity-log') {
          if (typeof ActivityLog !== 'undefined') ActivityLog.render(content);
          else content.innerHTML = '<div class="bg-red-50 text-red-700 p-4 rounded-lg">Modul Log Aktivitas belum termuat.</div>';
        }
        else content.innerHTML = '<p class="text-gray-500">Halaman tidak ditemukan</p>';
      } catch (err) {
        console.error(err);
        content.innerHTML = `<div class="bg-red-50 text-red-700 p-4 rounded-lg">Error: ${err.message}</div>`;
      }
    }, 50);
  },

  openModal(title, bodyHtml, onSave) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHtml;
    this.modalCallback = onSave;
    const saveBtn = document.getElementById('modal-save');
    if (onSave) {
      saveBtn.classList.remove('hidden');
    } else {
      saveBtn.classList.add('hidden');
    }
    const modal = document.getElementById('modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  },


  closeModal() {
    const modal = document.getElementById('modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    this.modalCallback = null;
  },

  // Create automatic journal entry
  createJurnal(tipe, noTransaksi, tanggal, entries, keterangan) {
    return this.syncJurnal(tipe, noTransaksi, tanggal, entries, keterangan, { forceNew: true });
  },

  /**
   * Sinkronkan jurnal draft dengan transaksi.
   * - Jika ada jurnal Draft dengan noTransaksi sama → update entries/tanggal/keterangan
   * - Jika jurnal Posted → tidak diubah (return null)
   * - Jika belum ada → buat jurnal Draft baru
   */
  /** Map entries + isi noAkun/namaAkun dari master */
  mapJurnalEntries(entries) {
    return (entries || []).map(e => {
      const akun = DB.find('akun', e.akunId);
      return {
        akunId: e.akunId,
        noAkun: akun?.noAkun || e.noAkun || '',
        namaAkun: akun?.namaAkun || e.namaAkun || '',
        debit: Number(e.debit) || 0,
        kredit: Number(e.kredit) || 0
      };
    });
  },

  /** Offline / fallback lokal (jangan dipakai di mode server) */
  syncJurnalLocal(tipe, noTransaksi, tanggal, entries, keterangan, opts = {}) {
    const mapped = this.mapJurnalEntries(entries);
    const key = String(noTransaksi || '').trim();
    if (!key) return null;
    const existing = (DB.get('jurnal') || []).find(j =>
      String(j.noTransaksi || '') === key || String(j.noJurnal || '') === key
    );
    if (existing) {
      if (existing.status === 'Posted' || existing.status === 'Approved') return null;
      DB.update('jurnal', existing.id, {
        tanggal, tipeTransaksi: tipe, noTransaksi: key,
        keterangan: keterangan || '', entries: mapped, updatedAt: new Date().toISOString()
      });
      return DB.find('jurnal', existing.id);
    }
    if (opts.forceNew === false && opts.skipCreate) return null;
    const noJurnal = Utils.generateNo('JU', DB.load().counters.jurnal);
    const jurnal = {
      id: DB.nextId('jurnal'), tanggal, noJurnal, tipeTransaksi: tipe,
      noTransaksi: key, keterangan: keterangan || '', status: 'Draft', entries: mapped
    };
    DB.add('jurnal', jurnal);
    return jurnal;
  },

  /**
   * Sync jurnal lewat server (mode cloud). Return Promise<jurnal|null>.
   */
  async syncJurnal(tipe, noTransaksi, tanggal, entries, keterangan, opts = {}) {
    const mapped = this.mapJurnalEntries(entries);
    const key = String(noTransaksi || '').trim();
    if (!key) return null;

    if (DB.isServerMode && DB.token) {
      const res = await fetch('/api/data/sync-jurnal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${DB.token}`
        },
        body: JSON.stringify({
          tipe, noTransaksi: key, tanggal, entries: mapped, keterangan: keterangan || ''
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal sync jurnal');
      }
      if (data.locked) return null;
      if (data.jurnal) {
        const jitems = DB.get('jurnal') || [];
        const jidx = jitems.findIndex(x => String(x.id) === String(data.jurnal.id));
        if (jidx >= 0) jitems[jidx] = data.jurnal;
        else jitems.push(data.jurnal);
        DB.set('jurnal', jitems);
      }
      return data.jurnal || null;
    }

    return this.syncJurnalLocal(tipe, noTransaksi, tanggal, entries, keterangan, opts);
  },

  // ===== Pengaturan Database (Backup / Recovery / Delete) =====
  async doExport() {
    try {
      if (DB.isServerMode && DB.token) {
        Utils.showToast('Menyiapkan backup...');
        const res = await fetch('/api/data/export', {
          method: 'GET',
          headers: { Authorization: `Bearer ${DB.token}` }
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Gagal export (${res.status})`);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `simplefinaure_backup_${Utils.today()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        Utils.showToast('Backup berhasil diunduh');
      } else {
        const data = DB.export();
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `simplefinaure_backup_${Utils.today()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        Utils.showToast('Backup berhasil diunduh');
      }
    } catch (e) {
      Utils.showToast(e.message || 'Gagal membuat backup', 'error');
    }
  },

  doImport() {
    document.getElementById('import-file')?.click();
  },

  async doReset(mode = 'transactions') {
    const isAll = mode === 'all';
    const msg = isAll
      ? 'HAPUS SEMUA DATA (master + transaksi)?\n\n• Produk, pelanggan, member, coach, proyek, aset, dll. akan dihapus\n• Chart of Accounts (akun) & pengguna login TETAP\n• TIDAK DAPAT DIBATALkan\n\nKetik OK hanya jika Anda sudah punya backup.'
      : 'Hapus SEMUA data transaksi?\n\n• Faktur, jurnal, POS, check-in, kas/bank, penerimaan/pengiriman akan dihapus\n• Master data (akun, produk, pelanggan, member, dll.) TETAP\n• TIDAK DAPAT DIBATALkan\n\nLanjut?';
    if (!Utils.confirm(msg)) return;

    // Konfirmasi kedua untuk mode all
    if (isAll) {
      const phrase = prompt('Ketik HAPUS SEMUA untuk konfirmasi:');
      if (phrase !== 'HAPUS SEMUA') {
        Utils.showToast('Dibatalkan — frasa konfirmasi tidak cocok', 'error');
        return;
      }
    }

    try {
      Utils.showToast(isAll ? 'Menghapus semua data...' : 'Mereset data transaksi...');
      await DB.reset(mode);
      Utils.showToast(isAll ? 'Semua data berhasil dihapus' : 'Data transaksi berhasil direset');
      this.navigate('dashboard');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menghapus data', 'error');
    }
  },

  async renderPengaturanData(container) {
    const isAdmin = !DB.isServerMode || (DB.currentUser && (DB.currentUser.role === 'admin' || (DB.currentUser.permissions || []).includes('*')));
    if (!isAdmin) {
      container.innerHTML = `
        <div class="max-w-md mx-auto my-12 bg-white rounded-2xl border border-amber-200 shadow-sm p-6 text-center">
          <div class="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-amber-200">
            <i class="fas fa-shield-alt text-2xl"></i>
          </div>
          <h3 class="text-lg font-bold text-gray-800">Akses Dibatasi</h3>
          <p class="text-sm text-gray-600 mt-2">Hanya Administrator yang dapat mengakses Pengaturan Database.</p>
        </div>`;
      return;
    }

    container.innerHTML = `
      <div class="max-w-3xl mx-auto space-y-6">
        <div>
          <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2">
            <i class="fas fa-database text-primary-600"></i> Pengaturan Database
          </h2>
          <p class="text-sm text-gray-500 mt-1">Backup, recovery (restore), dan hapus data aplikasi.</p>
        </div>

        <!-- Stats -->
        <div class="bg-white rounded-2xl border border-gray-200 shadow-sm p-5" id="db-stats-card">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <i class="fas fa-chart-bar text-primary-500"></i> Status Database
            </h3>
            <span class="text-[11px] text-gray-400" id="db-stats-meta">Memuat...</span>
          </div>
          <div id="db-stats-body" class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div class="col-span-full text-gray-400 text-xs"><i class="fas fa-spinner fa-spin"></i> Memuat statistik...</div>
          </div>
        </div>

        <!-- BACKUP -->
        <div class="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div class="px-6 py-4 border-b border-gray-100 bg-blue-50/60">
            <h3 class="text-base font-semibold text-gray-800 flex items-center gap-2">
              <i class="fas fa-download text-blue-600"></i> Backup
            </h3>
            <p class="text-xs text-gray-500 mt-1">Unduh salinan lengkap data sebagai file JSON.</p>
          </div>
          <div class="p-6">
            <div class="flex flex-col sm:flex-row sm:items-center gap-4">
              <div class="flex-1 text-sm text-gray-600 leading-relaxed">
                File backup berisi seluruh master data & transaksi (termasuk member, POS, check-in).
                Simpan di lokasi aman di luar server. Disarankan backup berkala sebelum import atau hapus data.
              </div>
              <button type="button" onclick="App.doExport()"
                class="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-medium transition shadow-sm flex items-center gap-2 whitespace-nowrap">
                <i class="fas fa-download"></i> Unduh Backup JSON
              </button>
            </div>
          </div>
        </div>

        <!-- RECOVERY -->
        <div class="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div class="px-6 py-4 border-b border-gray-100 bg-emerald-50/60">
            <h3 class="text-base font-semibold text-gray-800 flex items-center gap-2">
              <i class="fas fa-upload text-emerald-600"></i> Recovery (Restore)
            </h3>
            <p class="text-xs text-gray-500 mt-1">Pulihkan data dari file backup JSON.</p>
          </div>
          <div class="p-6 space-y-3">
            <div class="flex flex-col sm:flex-row sm:items-center gap-4">
              <div class="flex-1 text-sm text-gray-600 leading-relaxed">
                Data di server/local akan diganti sesuai isi file backup.
                <strong class="text-amber-700">Backup dulu</strong> sebelum restore jika data saat ini masih dibutuhkan.
              </div>
              <button type="button" onclick="App.doImport()"
                class="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-medium transition shadow-sm flex items-center gap-2 whitespace-nowrap">
                <i class="fas fa-upload"></i> Pilih File Backup
              </button>
            </div>
            <p class="text-[11px] text-gray-400 flex items-start gap-1.5">
              <i class="fas fa-info-circle mt-0.5"></i>
              Format yang diterima: file <code class="bg-gray-100 px-1 rounded">.json</code> hasil Export/Backup aplikasi ini.
            </p>
          </div>
        </div>

        <!-- DELETE -->
        <div class="bg-white rounded-2xl border border-red-200 shadow-sm overflow-hidden">
          <div class="px-6 py-4 border-b border-red-100 bg-red-50/70">
            <h3 class="text-base font-semibold text-red-800 flex items-center gap-2">
              <i class="fas fa-trash-alt text-red-600"></i> Hapus Data
            </h3>
            <p class="text-xs text-red-600/80 mt-1">Tindakan permanen — tidak dapat dibatalkan. Backup terlebih dahulu.</p>
          </div>
          <div class="p-6 space-y-4">
            <!-- Reset transaksi -->
            <div class="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl border border-amber-200 bg-amber-50/40">
              <div class="flex-1">
                <div class="font-medium text-amber-900 text-sm flex items-center gap-2">
                  <i class="fas fa-eraser"></i> Hapus Data Transaksi
                </div>
                <p class="text-xs text-amber-800/80 mt-1 leading-relaxed">
                  Menghapus faktur, jurnal, POS, check-in, kas/bank, penerimaan &amp; pengiriman.
                  Master data (akun, produk, pelanggan, member, coach) <strong>tetap</strong>.
                </p>
              </div>
              <button type="button" onclick="App.doReset('transactions')"
                class="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-medium transition shadow-sm flex items-center gap-2 whitespace-nowrap">
                <i class="fas fa-eraser"></i> Hapus Transaksi
              </button>
            </div>

            <!-- Hapus semua -->
            <div class="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl border border-red-300 bg-red-50/50">
              <div class="flex-1">
                <div class="font-medium text-red-800 text-sm flex items-center gap-2">
                  <i class="fas fa-skull-crossbones"></i> Hapus Semua Data
                </div>
                <p class="text-xs text-red-700/90 mt-1 leading-relaxed">
                  Menghapus master + transaksi (produk, pelanggan, member, coach, proyek, aset, dll.).
                  Hanya <strong>Chart of Accounts</strong> dan <strong>akun pengguna</strong> yang dipertahankan.
                </p>
              </div>
              <button type="button" onclick="App.doReset('all')"
                class="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-medium transition shadow-sm flex items-center gap-2 whitespace-nowrap">
                <i class="fas fa-trash-alt"></i> Hapus Semua
              </button>
            </div>
          </div>
        </div>

        <!-- Penomoran dokumen -->
        <div class="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden" id="numbering-settings-card">
          <div class="px-6 py-4 border-b border-gray-100 bg-gray-50">
            <h3 class="text-base font-semibold text-gray-800 flex items-center gap-2">
              <i class="fas fa-hashtag text-primary-600"></i> Penomoran Dokumen
            </h3>
            <p class="text-xs text-gray-500 mt-1">Prefix kustom &amp; format nomor (unik di server). Perubahan hanya berlaku untuk dokumen baru.</p>
          </div>
          <div class="p-6" id="numbering-settings-body">
            <p class="text-sm text-gray-400"><i class="fas fa-spinner fa-spin"></i> Memuat...</p>
          </div>
        </div>

        <!-- Mapping metode bayar POS → COA -->
        <div class="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden" id="pos-payment-settings-card">
          <div class="px-6 py-4 border-b border-gray-100 bg-gray-50">
            <h3 class="text-base font-semibold text-gray-800 flex items-center gap-2">
              <i class="fas fa-money-check-alt text-primary-600"></i> Akun Kas POS (Tunai / Transfer / QRIS)
            </h3>
            <p class="text-xs text-gray-500 mt-1">Saat kasir memilih metode bayar, akun COA terisi otomatis. Bisa diganti manual di form POS bila perlu.</p>
          </div>
          <div class="p-6" id="pos-payment-settings-body">
            <p class="text-sm text-gray-400"><i class="fas fa-spinner fa-spin"></i> Memuat...</p>
          </div>
        </div>

        <div class="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800 flex gap-2">
          <i class="fas fa-info-circle mt-0.5"></i>
          <span>Lakukan <strong>Backup</strong> secara berkala. Simpan file di lokasi aman di luar server / perangkat kerja.</span>
        </div>
      </div>`;

    this.loadNumberingSettings();
    this.loadPosPaymentSettings();
    this.loadDbStats();
  },

  async loadDbStats() {
    const body = document.getElementById('db-stats-body');
    const meta = document.getElementById('db-stats-meta');
    if (!body) return;
    try {
      const stats = await DB.getDbStats();
      const c = stats.counts || {};
      const pick = (keys) => keys.reduce((s, k) => s + (Number(c[k]) || 0), 0);
      const master = pick(['akun','produk','kategoriProduk','satuan','merek','pemasok','pelanggan','karyawan','proyek','membershipPlan','member','coach','aset']);
      const tx = pick(['pembelian','penjualan','penerimaan','pengiriman','kasbank','jurnal','orderPembelian','suratPesanan','stokPenyesuaian','posTransaksi','checkin','asetPenyusutan','asetDisposal','periodeBuku']);
      const modeLabel = DB.isServerMode ? 'Server (SQLite)' : 'Lokal (browser)';
      if (meta) {
        meta.textContent = modeLabel + (stats.version ? ' · v' + stats.version : '');
      }
      body.innerHTML = `
        <div class="rounded-xl border border-gray-100 bg-gray-50 p-3">
          <p class="text-[10px] uppercase text-gray-400 font-semibold">Total record</p>
          <p class="text-xl font-bold text-gray-800">${Number(stats.total || 0).toLocaleString('id-ID')}</p>
        </div>
        <div class="rounded-xl border border-gray-100 bg-gray-50 p-3">
          <p class="text-[10px] uppercase text-gray-400 font-semibold">Master data</p>
          <p class="text-xl font-bold text-primary-700">${master.toLocaleString('id-ID')}</p>
        </div>
        <div class="rounded-xl border border-gray-100 bg-gray-50 p-3">
          <p class="text-[10px] uppercase text-gray-400 font-semibold">Transaksi</p>
          <p class="text-xl font-bold text-amber-700">${tx.toLocaleString('id-ID')}</p>
        </div>
        <div class="rounded-xl border border-gray-100 bg-gray-50 p-3">
          <p class="text-[10px] uppercase text-gray-400 font-semibold">Mode</p>
          <p class="text-sm font-semibold text-gray-800 mt-1">${modeLabel}</p>
        </div>`;
    } catch (e) {
      body.innerHTML = `<div class="col-span-full text-xs text-red-500">Gagal memuat statistik</div>`;
      if (meta) meta.textContent = '';
    }
  },

  async loadNumberingSettings() {
    const body = document.getElementById('numbering-settings-body');
    if (!body) return;
    let n = {
      PO: 'PO', SO: 'SO', RCV: 'RCV', DLV: 'DLV', PB: 'PB', PJ: 'PJ', KB: 'KB', JU: 'JU', SA: 'SA',
      digits: 4, includeYear: true
    };
    try {
      if (DB.isServerMode && DB.token) {
        const res = await fetch('/api/data/numbering', {
          headers: { Authorization: 'Bearer ' + DB.token }
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.numbering) n = { ...n, ...json.numbering };
      }
    } catch (e) {
      console.warn(e);
    }
    const rows = [
      ['PO', 'Order Pembelian'],
      ['SO', 'Surat Pesanan'],
      ['RCV', 'Penerimaan Barang'],
      ['DLV', 'Pengiriman'],
      ['PB', 'Faktur Pembelian'],
      ['PJ', 'Faktur Penjualan'],
      ['KB', 'Kas & Bank'],
      ['JU', 'Jurnal Umum'],
      ['SA', 'Penyesuaian Stok']
    ];
    const example = n.includeYear !== false
      ? `${n.PO || 'PO'}/${new Date().getFullYear()}/${String(1).padStart(n.digits || 4, '0')}`
      : `${n.PO || 'PO'}/${String(1).padStart(n.digits || 4, '0')}`;
    body.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        ${rows.map(([k, label]) => `
          <div class="form-group">
            <label class="text-xs text-gray-500">${label} (prefix)</label>
            <input id="num-prefix-${k}" value="${Utils.escapeHtml(n[k] || k)}" class="border rounded-lg px-3 py-2 text-sm w-full" maxlength="20">
          </div>`).join('')}
      </div>
      <div class="flex flex-wrap gap-4 items-end mb-4">
        <div>
          <label class="text-xs text-gray-500 block mb-1">Digit nomor</label>
          <input type="number" id="num-digits" min="3" max="8" value="${n.digits || 4}" class="border rounded-lg px-3 py-2 text-sm w-24">
        </div>
        <label class="flex items-center gap-2 text-sm text-gray-700 pb-2 cursor-pointer">
          <input type="checkbox" id="num-year" ${n.includeYear !== false ? 'checked' : ''}> Sertakan tahun
        </label>
        <p class="text-xs text-gray-500 pb-2">Contoh: <code class="bg-gray-100 px-1 rounded">${Utils.escapeHtml(example)}</code></p>
      </div>
      <button type="button" onclick="App.saveNumberingSettings()" class="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium">
        <i class="fas fa-save"></i> Simpan Penomoran
      </button>`;
  },

  async saveNumberingSettings() {
    const keys = ['PO','SO','RCV','DLV','PB','PJ','KB','JU','SA'];
    const body = {};
    keys.forEach(k => {
      const el = document.getElementById('num-prefix-' + k);
      if (el) body[k] = el.value.trim() || k;
    });
    body.digits = parseInt(document.getElementById('num-digits')?.value, 10) || 4;
    body.includeYear = !!document.getElementById('num-year')?.checked;
    try {
      if (!(DB.isServerMode && DB.token)) {
        Utils.showToast('Mode server diperlukan untuk menyimpan penomoran', 'error');
        return;
      }
      const res = await fetch('/api/data/numbering', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + DB.token
        },
        body: JSON.stringify(body)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || res.status);
      Utils.showToast('Pengaturan penomoran disimpan');
      this.loadNumberingSettings();
    } catch (e) {
      Utils.showToast(e.message || 'Gagal simpan', 'error');
    }
  },

  async loadPosPaymentSettings() {
    const body = document.getElementById('pos-payment-settings-body');
    if (!body) return;
    let cfg = { tunai: '', transfer: '', qris: '', byBranch: {} };
    try {
      if (DB.isServerMode && DB.token) {
        const res = await fetch('/api/data/pos-payment-accounts', {
          headers: { Authorization: 'Bearer ' + DB.token }
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.posPaymentAccounts) cfg = { ...cfg, ...json.posPaymentAccounts };
      }
    } catch (e) { console.warn(e); }
    this._posPayCfg = cfg;

    if (typeof CabangModule !== 'undefined' && CabangModule.load) {
      try { await CabangModule.load(); } catch (_) {}
    }
    const branches = (typeof CabangModule !== 'undefined' && CabangModule.branches)
      ? CabangModule.branches.filter(b => b.is_active !== false && String(b.status || 'active') !== 'inactive')
      : [];

    let akun = (DB.get('akun') || []).filter(a => {
      const no = String(a.noAkun || a.kode || '');
      return (a.tingkat == 4 || a.level == 4) && (no.startsWith('1-1') || no.startsWith('11') || no.startsWith('1-10') || no.startsWith('1-11'));
    });
    if (!akun.length) {
      akun = (DB.get('akun') || []).filter(a => (a.tingkat == 4 || a.level == 4) && String(a.noAkun || '').startsWith('1'));
    }
    this._posPayAkun = akun;

    const opt = (selected) =>
      '<option value="">— Belum diset —</option>' +
      akun.map(a => {
        const sel = String(a.id) === String(selected) ? 'selected' : '';
        return `<option value="${Utils.escapeHtml(String(a.id))}" ${sel}>${Utils.escapeHtml(a.noAkun)} — ${Utils.escapeHtml(a.namaAkun)}</option>`;
      }).join('');

    const akunLabel = (id) => {
      if (!id) return '—';
      const a = akun.find(x => String(x.id) === String(id));
      return a ? `${a.noAkun} — ${a.namaAkun}` : id;
    };

    const byBranch = cfg.byBranch || {};
    const branchRows = branches.map(b => {
      const ov = byBranch[b.id] || {};
      const has = ov.tunai || ov.transfer || ov.qris;
      return `<tr class="border-b border-gray-50 text-sm">
        <td class="px-3 py-2 font-mono text-xs font-semibold text-primary-700">${Utils.escapeHtml(b.kode)}</td>
        <td class="px-3 py-2">${Utils.escapeHtml(b.nama)}</td>
        <td class="px-3 py-2 text-xs">${Utils.escapeHtml(akunLabel(ov.tunai))}</td>
        <td class="px-3 py-2 text-xs">${Utils.escapeHtml(akunLabel(ov.transfer))}</td>
        <td class="px-3 py-2 text-xs">${Utils.escapeHtml(akunLabel(ov.qris))}</td>
        <td class="px-3 py-2 text-right whitespace-nowrap">
          <button type="button" onclick="App.editPosPayBranch('${Utils.escapeHtml(b.id)}')" class="text-primary-600 hover:underline text-xs px-1">Edit</button>
          ${has ? `<button type="button" onclick="App.clearPosPayBranch('${Utils.escapeHtml(b.id)}')" class="text-rose-600 hover:underline text-xs px-1">Hapus</button>` : ''}
        </td>
      </tr>`;
    }).join('') || '<tr><td colspan="6" class="text-center text-gray-400 py-6 text-sm">Belum ada cabang</td></tr>';

    body.innerHTML = `
      <div class="mb-6">
        <h4 class="text-sm font-semibold text-gray-800 mb-1">Default global</h4>
        <p class="text-xs text-gray-500 mb-3">Dipakai jika cabang belum punya mapping sendiri.</p>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-3">
          <div>
            <label class="text-xs font-medium text-gray-600 block mb-1">Tunai → Akun</label>
            <select id="pos-pay-tunai" class="w-full border rounded-lg px-3 py-2 text-sm">${opt(cfg.tunai)}</select>
          </div>
          <div>
            <label class="text-xs font-medium text-gray-600 block mb-1">Transfer → Akun</label>
            <select id="pos-pay-transfer" class="w-full border rounded-lg px-3 py-2 text-sm">${opt(cfg.transfer)}</select>
          </div>
          <div>
            <label class="text-xs font-medium text-gray-600 block mb-1">QRIS → Akun</label>
            <select id="pos-pay-qris" class="w-full border rounded-lg px-3 py-2 text-sm">${opt(cfg.qris)}</select>
          </div>
        </div>
        <button type="button" onclick="App.savePosPaymentSettings()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium">
          <i class="fas fa-save"></i> Simpan Default Global
        </button>
      </div>

      <div class="border-t pt-5">
        <h4 class="text-sm font-semibold text-gray-800 mb-1">Per cabang</h4>
        <p class="text-xs text-gray-500 mb-3">Override akun Tunai / Transfer / QRIS untuk cabang tertentu. POS memakai ini jika diisi.</p>
        <div class="overflow-x-auto border rounded-xl">
          <table class="w-full text-left min-w-[640px]">
            <thead class="text-[10px] uppercase text-gray-400 bg-gray-50">
              <tr>
                <th class="px-3 py-2">Kode</th>
                <th class="px-3 py-2">Cabang</th>
                <th class="px-3 py-2">Tunai</th>
                <th class="px-3 py-2">Transfer</th>
                <th class="px-3 py-2">QRIS</th>
                <th class="px-3 py-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>${branchRows}</tbody>
          </table>
        </div>
      </div>`;
  },

  async savePosPaymentSettings() {
    const body = {
      tunai: document.getElementById('pos-pay-tunai')?.value || '',
      transfer: document.getElementById('pos-pay-transfer')?.value || '',
      qris: document.getElementById('pos-pay-qris')?.value || '',
      byBranch: (this._posPayCfg && this._posPayCfg.byBranch) || {}
    };
    try {
      if (!(DB.isServerMode && DB.token)) {
        Utils.showToast('Mode server diperlukan', 'error');
        return;
      }
      const res = await fetch('/api/data/pos-payment-accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + DB.token
        },
        body: JSON.stringify(body)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || res.status);
      if (typeof PosModule !== 'undefined') {
        PosModule._paymentAccountMap = json.posPaymentAccounts || body;
      }
      this._posPayCfg = json.posPaymentAccounts || body;
      Utils.showToast('Mapping global POS disimpan');
      this.loadPosPaymentSettings();
    } catch (e) {
      Utils.showToast(e.message || 'Gagal simpan', 'error');
    }
  },

  editPosPayBranch(branchId) {
    const cfg = this._posPayCfg || { byBranch: {} };
    const ov = (cfg.byBranch && cfg.byBranch[branchId]) || { tunai: '', transfer: '', qris: '' };
    const branches = (typeof CabangModule !== 'undefined' && CabangModule.branches) || [];
    const b = branches.find(x => String(x.id) === String(branchId));
    const akun = this._posPayAkun || [];
    const opt = (selected) =>
      '<option value="">— Pakai default global —</option>' +
      akun.map(a => {
        const sel = String(a.id) === String(selected) ? 'selected' : '';
        return `<option value="${Utils.escapeHtml(String(a.id))}" ${sel}>${Utils.escapeHtml(a.noAkun)} — ${Utils.escapeHtml(a.namaAkun)}</option>`;
      }).join('');

    const html = `
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" id="pos-pay-branch-modal">
        <div class="bg-white rounded-xl shadow-xl w-full max-w-md">
          <div class="px-5 py-4 border-b flex justify-between items-center">
            <h3 class="font-semibold text-gray-800">Akun POS — ${Utils.escapeHtml(b ? (b.kode + ' ' + b.nama) : branchId)}</h3>
            <button type="button" onclick="document.getElementById('pos-pay-branch-modal').remove()" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times"></i></button>
          </div>
          <div class="p-5 space-y-3">
            <div>
              <label class="text-xs font-medium text-gray-600 block mb-1">Tunai</label>
              <select id="pos-br-tunai" class="w-full border rounded-lg px-3 py-2 text-sm">${opt(ov.tunai)}</select>
            </div>
            <div>
              <label class="text-xs font-medium text-gray-600 block mb-1">Transfer</label>
              <select id="pos-br-transfer" class="w-full border rounded-lg px-3 py-2 text-sm">${opt(ov.transfer)}</select>
            </div>
            <div>
              <label class="text-xs font-medium text-gray-600 block mb-1">QRIS</label>
              <select id="pos-br-qris" class="w-full border rounded-lg px-3 py-2 text-sm">${opt(ov.qris)}</select>
            </div>
            <div class="flex justify-end gap-2 pt-2 border-t">
              <button type="button" onclick="document.getElementById('pos-pay-branch-modal').remove()" class="px-4 py-2 text-sm border rounded-lg">Batal</button>
              <button type="button" onclick="App.savePosPayBranch('${Utils.escapeHtml(branchId)}')" class="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg">Simpan</button>
            </div>
          </div>
        </div>
      </div>`;
    document.getElementById('pos-pay-branch-modal')?.remove();
    document.body.insertAdjacentHTML('beforeend', html);
  },

  async savePosPayBranch(branchId) {
    const branchTunai = document.getElementById('pos-br-tunai')?.value || '';
    const branchTransfer = document.getElementById('pos-br-transfer')?.value || '';
    const branchQris = document.getElementById('pos-br-qris')?.value || '';
    const cfg = this._posPayCfg || { tunai: '', transfer: '', qris: '', byBranch: {} };
    try {
      const res = await fetch('/api/data/pos-payment-accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + DB.token
        },
        body: JSON.stringify({
          tunai: cfg.tunai || '',
          transfer: cfg.transfer || '',
          qris: cfg.qris || '',
          byBranch: cfg.byBranch || {},
          branch_id: branchId,
          branchTunai,
          branchTransfer,
          branchQris
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || res.status);
      if (typeof PosModule !== 'undefined') {
        PosModule._paymentAccountMap = json.posPaymentAccounts;
      }
      this._posPayCfg = json.posPaymentAccounts;
      document.getElementById('pos-pay-branch-modal')?.remove();
      Utils.showToast('Mapping cabang disimpan');
      this.loadPosPaymentSettings();
    } catch (e) {
      Utils.showToast(e.message || 'Gagal simpan', 'error');
    }
  },

  async clearPosPayBranch(branchId) {
    if (!confirm('Hapus override akun POS untuk cabang ini? Akan memakai default global.')) return;
    const cfg = this._posPayCfg || { byBranch: {} };
    const byBranch = { ...(cfg.byBranch || {}) };
    delete byBranch[branchId];
    try {
      const res = await fetch('/api/data/pos-payment-accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + DB.token
        },
        body: JSON.stringify({
          tunai: cfg.tunai || '',
          transfer: cfg.transfer || '',
          qris: cfg.qris || '',
          byBranch
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || res.status);
      if (typeof PosModule !== 'undefined') PosModule._paymentAccountMap = json.posPaymentAccounts;
      this._posPayCfg = json.posPaymentAccounts;
      Utils.showToast('Override cabang dihapus');
      this.loadPosPaymentSettings();
    } catch (e) {
      Utils.showToast(e.message || 'Gagal', 'error');
    }
  }
};


window.App = App;
document.addEventListener('DOMContentLoaded', () => App.init());
