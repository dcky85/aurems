/**
 * SimpleFinaure Database Layer - Hybrid localStorage & Server SQLite Sync
 */
const DB = {
  KEY: 'simplefin_data_v1',
  TOKEN_KEY: 'sf_auth_token',
  USER_KEY: 'sf_auth_user',

  isServerMode: false,
  isLoggedIn: false,
  currentUser: null,
  token: null,
  _cache: null,
  _version: 0,
  _syncTimeout: null,
  _pageCache: {},   // { penjualan: { items, total, page, ... } }
  _counts: {},
  _collectionFetchedAt: {},  // { collection: timestamp }
  _ensureInflight: {},       // dedupe parallel ensure
  _prefetchDone: false,

  TX_COLLECTIONS: [
    'orderPembelian', 'suratPesanan', 'pembelian', 'penjualan',
    'penerimaan', 'pengiriman', 'stokPenyesuaian', 'kasbank', 'jurnal', 'posTransaksi', 'checkin', 'payroll'
  ],

  isTxCollection(name) {
    return this.TX_COLLECTIONS.includes(name);
  },

  defaults: {
    proyek: [],
    akun: [
      { id: '1', noAkun: '1-1000', namaAkun: 'Kas', tingkat: 4, saldoNormal: 'Debit' },
      { id: '2', noAkun: '1-1100', namaAkun: 'Bank', tingkat: 4, saldoNormal: 'Debit' },
      { id: '3', noAkun: '1-1200', namaAkun: 'Piutang Usaha', tingkat: 4, saldoNormal: 'Debit' },
      { id: '4', noAkun: '1-1300', namaAkun: 'Persediaan', tingkat: 4, saldoNormal: 'Debit' },
      { id: '16', noAkun: '1-1500', namaAkun: 'Aset Tetap', tingkat: 4, saldoNormal: 'Debit' },
      { id: '17', noAkun: '1-1510', namaAkun: 'Akumulasi Penyusutan', tingkat: 4, saldoNormal: 'Kredit' },
      { id: '5', noAkun: '2-1000', namaAkun: 'Hutang Usaha', tingkat: 4, saldoNormal: 'Kredit' },
      { id: '6', noAkun: '2-1100', namaAkun: 'PPN Keluaran', tingkat: 4, saldoNormal: 'Kredit' },
      { id: '7', noAkun: '2-1200', namaAkun: 'PPN Masukan', tingkat: 4, saldoNormal: 'Debit' },
      { id: '8', noAkun: '4-1000', namaAkun: 'Pendapatan Penjualan', tingkat: 4, saldoNormal: 'Kredit' },
      { id: '9', noAkun: '5-1000', namaAkun: 'Harga Pokok Penjualan', tingkat: 4, saldoNormal: 'Debit' },
      { id: '18', noAkun: '5-3000', namaAkun: 'Beban Penyusutan', tingkat: 4, saldoNormal: 'Debit' },
      { id: '19', noAkun: '5-4000', namaAkun: 'Rugi Pelepasan Aset', tingkat: 4, saldoNormal: 'Debit' },
      { id: '20', noAkun: '4-2000', namaAkun: 'Laba Pelepasan Aset', tingkat: 4, saldoNormal: 'Kredit' },
      { id: '22', noAkun: '3-1000', namaAkun: 'Modal Disetor', tingkat: 4, saldoNormal: 'Kredit' },
      { id: '23', noAkun: '3-1100', namaAkun: 'Ikhtisar Laba Rugi', tingkat: 4, saldoNormal: 'Kredit' },
      { id: '21', noAkun: '3-1200', namaAkun: 'Laba Ditahan', tingkat: 4, saldoNormal: 'Kredit' },
      { id: '10', noAkun: '5-2000', namaAkun: 'Beban Operasional', tingkat: 4, saldoNormal: 'Debit' },
      { id: '11', noAkun: '1-0000', namaAkun: 'Aset', tingkat: 1, saldoNormal: 'Debit' },
      { id: '12', noAkun: '2-0000', namaAkun: 'Kewajiban', tingkat: 1, saldoNormal: 'Kredit' },
      { id: '13', noAkun: '3-0000', namaAkun: 'Ekuitas', tingkat: 1, saldoNormal: 'Kredit' },
      { id: '14', noAkun: '4-0000', namaAkun: 'Pendapatan', tingkat: 1, saldoNormal: 'Kredit' },
      { id: '15', noAkun: '5-0000', namaAkun: 'Beban', tingkat: 1, saldoNormal: 'Debit' },
    ],
    produk: [],
    kategoriProduk: [],
    satuan: [],
    merek: [],
    voucher: [],
    diskon: [],
    jadwalKelas: [],
    transferCabang: [],
    pemasok: [],
    pelanggan: [],
    karyawan: [],
    coach: [],
    payroll: [],
    membershipPlan: [],
    member: [],
    posTransaksi: [],
    rekeningKas: [],
    checkin: [],
    orderPembelian: [],
    suratPesanan: [],
    pembelian: [],
    penjualan: [],
    penerimaan: [],
    pengiriman: [],
    stokPenyesuaian: [],
    kasbank: [],
    jurnal: [],
    periodeBuku: [],
    aset: [],
    asetPenyusutan: [],
    asetDisposal: [],
    printSettings: {
      companyName: 'Nama Perusahaan Anda',
      companyAddress: 'Jl. Contoh No. 123, Jakarta',
      companyPhone: '021-1234567',
      companyEmail: 'info@perusahaan.com',
      companyNpwp: '',
      logoText: 'SF',
      logoDataUrl: '',
      invoiceTitle: 'INVOICE / FAKTUR PENJUALAN',
      poTitle: 'ORDER PEMBELIAN (PURCHASE ORDER)',
      suratJalanTitle: 'SURAT JALAN',
      invoiceFooter: 'Terima kasih atas kepercayaan Anda. Pembayaran harap ditransfer ke rekening perusahaan.',
      poFooter: 'Harap konfirmasi pesanan ini dan kirim barang sesuai spesifikasi serta jadwal yang disepakati.',
      suratJalanFooter: 'Barang telah diterima dalam kondisi baik.',
      showProyek: true,
      showFakturPajak: true,
      showFakturPajakTanggal: false,
      showKeterangan: true,
      showPpn: true,
      showNamaPembuat: true,
      showNamaPenerima: true,
      showTermOfPayment: true,
      showTerbilang: true,
      signatureLeft: 'Dibuat oleh',
      signatureRight: 'Diterima oleh',
      namaPembuat: '',
      namaPenerimaId: '',
      namaPenerima: '',
      paperSize: 'A4',
      primaryColor: '#1e40af'
    },
    counters: {
      proyek: 1, akun: 24, produk: 1, kategoriProduk: 1, satuan: 1, merek: 1, pemasok: 1, pelanggan: 1, karyawan: 1, coach: 1, membershipPlan: 1, member: 1, posTransaksi: 1, checkin: 1, payroll: 1, voucher: 1, diskon: 1,
      orderPembelian: 1, suratPesanan: 1, pembelian: 1, penjualan: 1, penerimaan: 1, pengiriman: 1, stokPenyesuaian: 1, kasbank: 1, jurnal: 1, aset: 1, asetPenyusutan: 1, asetDisposal: 1, periodeBuku: 1
    }
  },

  // ===== INITIALIZATION & SERVER DETECTION =====
  async init() {
    this.token = localStorage.getItem(this.TOKEN_KEY);
    try {
      const cachedUser = localStorage.getItem(this.USER_KEY);
      if (cachedUser) this.currentUser = JSON.parse(cachedUser);
    } catch (e) {}

    // Check if server API is alive
    try {
      const res = await fetch('/api/health', { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        this.isServerMode = true;
      }
    } catch (e) {
      this.isServerMode = false;
    }

    if (this.isServerMode) {
      if (this.token) {
        // Validate token with server
        try {
          const authRes = await fetch('/api/auth/me', {
            headers: { 'Authorization': `Bearer ${this.token}` }
          });
          if (authRes.ok) {
            const authData = await authRes.json();
            this.isLoggedIn = true;
            this.currentUser = authData.user;
            localStorage.setItem(this.USER_KEY, JSON.stringify(authData.user));

            // Fetch server data
            await this.loadFromServer();
            this.startBackgroundVersionCheck();
            return { authenticated: true, serverMode: true };
          } else {
            // Token expired or invalid
            this.logoutLocal();
            return { authenticated: false, serverMode: true };
          }
        } catch (err) {
          console.warn('Auth check error, falling back to local cache', err);
          this.loadFromLocal();
          return { authenticated: true, serverMode: true, offline: true };
        }
      } else {
        // Server mode without token -> require login
        return { authenticated: false, serverMode: true };
      }
    } else {
      // Offline / Static file mode
      this.loadFromLocal();
      return { authenticated: true, serverMode: false };
    }
  },

  // ===== AUTHENTICATION =====
  async login(username, password) {
    if (!this.isServerMode) {
      return { success: true, offline: true };
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Login gagal.' };
      }

      this.token = data.token;
      this.currentUser = data.user;
      this.isLoggedIn = true;
      localStorage.setItem(this.TOKEN_KEY, data.token);
      localStorage.setItem(this.USER_KEY, JSON.stringify(data.user));

      await this.loadFromServer();
      this.startBackgroundVersionCheck();
      return { success: true, user: data.user };
    } catch (err) {
      return { success: false, error: 'Tidak dapat menghubungi server: ' + err.message };
    }
  },

  async logout() {
    try {
      if (this.isServerMode && this.token) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${this.token}` }
        });
      }
    } catch (_) { /* ignore network */ }
    this.logoutLocal();
    if (typeof App !== 'undefined' && typeof App.showLoginModal === 'function') {
      App.showLoginModal();
    }
  },

  logoutLocal() {
    this.token = null;
    this.currentUser = null;
    this.isLoggedIn = false;
    this._cache = null;
    this._pageCache = {};
    this._collectionFetchedAt = {};
    this._ensureInflight = {};
    this._prefetchDone = false;
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
  },

  async changePassword(currentPassword, newPassword) {
    if (!this.isServerMode) {
      return { success: false, error: 'Fitur ganti password hanya tersedia pada mode server.' };
    }

    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Gagal mengubah password.' };
      }
      return { success: true, message: data.message };
    } catch (err) {
      return { success: false, error: err.message };
    }
  },

  // ===== USER MANAGEMENT (ADMIN) =====
  async getUsers() {
    if (!this.isServerMode || !this.token) return [];
    try {
      const res = await fetch('/api/users', {
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      if (res.ok) {
        const json = await res.json();
        return json.users || [];
      }
      return [];
    } catch (e) {
      console.error('Fetch users error:', e);
      return [];
    }
  },

  async getBranches() {
    if (!this.isServerMode || !this.token) return [];
    try {
      const res = await fetch('/api/branches', {
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      if (res.ok) {
        const json = await res.json();
        return json.branches || [];
      }
      return [];
    } catch (e) {
      console.error('Fetch branches error:', e);
      return [];
    }
  },

  async createUser(userData) {
    if (!this.isServerMode || !this.token) {
      return { success: false, error: 'Server tidak tersedia.' };
    }
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify(userData)
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Gagal menambah pengguna.' };
      }
      return { success: true, user: data.user, message: data.message };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async updateUser(id, userData) {
    if (!this.isServerMode || !this.token) {
      return { success: false, error: 'Server tidak tersedia.' };
    }
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify(userData)
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Gagal memperbarui pengguna.' };
      }
      return { success: true, user: data.user, message: data.message };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async deleteUser(id) {
    if (!this.isServerMode || !this.token) {
      return { success: false, error: 'Server tidak tersedia.' };
    }
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Gagal menghapus pengguna.' };
      }
      return { success: true, message: data.message };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  // ===== ROLE & PERMISSION MANAGEMENT (ADMIN) =====
  async getRoles() {
    if (!this.isServerMode || !this.token) {
      return [
        { id: 'admin', name: 'Administrator', description: 'Akses penuh', permissions: ['*'], is_system: 1 },
        { id: 'branch_manager', name: 'Manager Cabang', description: 'Operasional 1 cabang', permissions: ['dashboard','cabang','member','membership-plan','checkin','pos','penjualan','kasbank'], is_system: 1 },
        { id: 'cashier', name: 'Kasir / POS', description: 'POS dan check-in', permissions: ['dashboard','member','membership-plan','checkin','pos','penjualan','kasbank'], is_system: 1 },
        { id: 'keuangan', name: 'Bagian Keuangan', description: 'Modul Keuangan', permissions: ['kasbank', 'histori-kas', 'hutang', 'piutang'], is_system: 1 },
        { id: 'penjualan', name: 'Bagian Penjualan', description: 'Modul Penjualan', permissions: ['surat-pesanan', 'penjualan', 'piutang'], is_system: 1 },
        { id: 'pembelian', name: 'Bagian Pembelian', description: 'Modul Pembelian', permissions: ['order-pembelian', 'pembelian', 'hutang', 'aset'], is_system: 1 }
      ];
    }
    try {
      const res = await fetch('/api/roles', {
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      if (res.ok) {
        const json = await res.json();
        return json.roles || [];
      }
      return [];
    } catch (e) {
      console.error('Fetch roles error:', e);
      return [];
    }
  },

  async createRole(roleData) {
    if (!this.isServerMode || !this.token) {
      return { success: false, error: 'Server tidak tersedia.' };
    }
    try {
      const res = await fetch('/api/roles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify(roleData)
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Gagal membuat role.' };
      }
      return { success: true, role: data.role, message: data.message };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async updateRole(id, roleData) {
    if (!this.isServerMode || !this.token) {
      return { success: false, error: 'Server tidak tersedia.' };
    }
    try {
      const res = await fetch(`/api/roles/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify(roleData)
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Gagal memperbarui role.' };
      }
      return { success: true, role: data.role, message: data.message };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async deleteRole(id) {
    if (!this.isServerMode || !this.token) {
      return { success: false, error: 'Server tidak tersedia.' };
    }
    try {
      const res = await fetch(`/api/roles/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Gagal menghapus role.' };
      }
      return { success: true, message: data.message };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  // ===== DATA LOADING & CACHING =====
  async loadFromServer() {
    try {
      this.setSyncStatus('loading', 'Memuat master data...');
      const res = await fetch('/api/data', {
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      if (res.ok) {
        const json = await res.json();
        let serverData = json.data || {};
        serverData = this.ensureEquityAccounts(serverData);
        // Safety net: saring collection branched di client
        if (serverData && this.currentUser) {
          const branched = ['penjualan','pembelian','penerimaan','pengiriman','kasbank','jurnal',
            'orderPembelian','suratPesanan','stokPenyesuaian','posTransaksi','checkin','member',
            'aset','asetPenyusutan','asetDisposal','rekeningKas','payroll'];
          const u = this.currentUser;
          const isHq = u.role === 'admin' || u.isHq || !u.branch_id || (u.permissions || []).includes('*');
          if (!isHq && u.branch_id) {
            const bid = String(u.branch_id);
            branched.forEach(col => {
              if (Array.isArray(serverData[col])) {
                serverData[col] = serverData[col].filter(it => it && String(it.branch_id || '') === bid);
              }
            });
          }
        }
        this._cache = serverData;
        this._version = serverData._version || Date.now();
        this._counts = serverData._counts || {};
        this._pageCache = {};
        // Samakan counters dengan jumlah record server (hindari ID 1,2,3 menimpa data)
        try {
          if (!serverData.counters) serverData.counters = {};
          Object.keys(this._counts || {}).forEach(col => {
            const cnt = Number(this._counts[col]) || 0;
            const cur = Number(serverData.counters[col]) || 1;
            if (cnt + 1 > cur) serverData.counters[col] = cnt + 1;
          });
          this._cache.counters = serverData.counters;
        } catch (_) {}
        // Hanya cache master ke localStorage (bukan 100k transaksi)
        try {
          const masterOnly = { ...serverData };
          this.TX_COLLECTIONS.forEach(col => { masterOnly[col] = []; });
          localStorage.setItem(this.KEY, JSON.stringify(masterOnly));
        } catch (e) {}
        this.setSyncStatus('synced', 'Data sinkron (server = browser)');
        // Prefetch transaksi terbaru di background agar modul tidak "kosong dulu"
        setTimeout(() => { this.prefetchTxData().catch(() => {}); }, 300);
        return serverData;
      }
      if (res.status === 401) {
        let msg = 'Sesi tidak valid. Silakan login kembali.';
        try {
          const b = await res.json();
          if (b && b.code === 'SESSION_REPLACED') msg = 'Akun ini login di perangkat lain. Anda telah keluar otomatis.';
          else if (b && b.error) msg = b.error;
        } catch (_) {}
        if (typeof Utils !== 'undefined' && Utils.showToast) Utils.showToast(msg, 'error');
        this.logoutLocal();
        if (typeof App !== 'undefined' && App.showLoginModal) App.showLoginModal();
        return this.loadFromLocal();
      }
    } catch (err) {
      console.warn('Gagal memuat data server, menggunakan cache lokal:', err);
    }
    return this.loadFromLocal();
  },

  /**
   * Prefetch koleksi transaksi ke cache (setelah login / idle).
   * Membuat daftar Hutang, Piutang, Laporan Proyek, dll. langsung terisi.
   */
  async prefetchTxData(force = false) {
    if (!this.isServerMode || !this.token) return;
    if (this._prefetchDone && !force) return;
    const cols = [
      'orderPembelian', 'penerimaan', 'pembelian',
      'suratPesanan', 'pengiriman', 'penjualan',
      'kasbank', 'jurnal', 'proyek', 'aset'
    ];
    this.setSyncStatus('loading', 'Menyiapkan data transaksi...');
    try {
      await this.ensureCollections(cols, { limit: 500, maxAgeMs: force ? 0 : 60_000 });
      this._prefetchDone = true;
      this.setSyncStatus('synced', 'Data sinkron (server = browser)');
    } catch (e) {
      console.warn('prefetchTxData', e);
      this.setSyncStatus('synced', 'Data sinkron (server = browser)');
    }
  },

  /**
   * Pastikan collection di cache terisi dari server (dedupe + TTL).
   * @param {string[]} collections
   * @param {{limit?: number, maxAgeMs?: number}} opts
   */
  async ensureCollections(collections, opts = {}) {
    if (!this.isServerMode || !this.token) return;
    const limit = opts.limit || 150;
    const maxAge = opts.maxAgeMs != null ? opts.maxAgeMs : 45_000;
    const now = Date.now();
    const need = (collections || []).filter(col => {
      if (!col) return false;
      if (this._ensureInflight[col]) return false; // sedang di-fetch
      const ts = this._collectionFetchedAt[col] || 0;
      if (maxAge > 0 && ts && (now - ts) < maxAge) return false;
      return true;
    });
    // Tunggu yang sedang inflight
    const waiting = (collections || [])
      .filter(col => this._ensureInflight[col])
      .map(col => this._ensureInflight[col]);

    const tasks = need.map(col => {
      const p = this.fetchList(col, {
        page: 1,
        limit,
        sort: 'tanggal',
        order: 'desc'
      }).then(result => {
        this._collectionFetchedAt[col] = Date.now();
        return result;
      }).catch(err => {
        console.warn('ensureCollections', col, err);
        return null;
      }).finally(() => {
        delete this._ensureInflight[col];
      });
      this._ensureInflight[col] = p;
      return p;
    });

    await Promise.all([...tasks, ...waiting]);
  },

  /**
   * Ambil halaman data transaksi dari server (paginasi).
   * @returns {Promise<{items, total, page, limit, totalPages}>}
   */
  async fetchList(collection, opts = {}) {
    const page = opts.page || 1;
    const limit = opts.limit || 50;
    const q = opts.q || '';
    const sort = opts.sort || 'tanggal';
    const order = opts.order || 'desc';
    const dateStart = opts.start || opts.from || '';
    const dateEnd = opts.end || opts.to || '';

    // Offline / non-server: filter dari cache lokal
    if (!this.isServerMode || !this.token) {
      let items = this.filterByBranchAccess(collection, this.get(collection));
      if (q) {
        const qq = q.toLowerCase();
        items = items.filter(it => JSON.stringify(it).toLowerCase().includes(qq));
      }
      if (dateStart) items = items.filter(it => String(it.tanggal || '') >= dateStart);
      if (dateEnd) items = items.filter(it => String(it.tanggal || '') <= dateEnd);
      const total = items.length;
      const startIdx = (page - 1) * limit;
      const slice = items.slice(startIdx, startIdx + limit);
      return { items: slice, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), collection, start: dateStart || null, end: dateEnd || null };
    }

    const params = new URLSearchParams({ page, limit, sort, order });
    if (q) params.set('q', q);
    if (dateStart) params.set('start', dateStart);
    if (dateEnd) params.set('end', dateEnd);
    const res = await fetch(`/api/data/list/${encodeURIComponent(collection)}?${params}`, {
      headers: { 'Authorization': `Bearer ${this.token}` }
    });
    if (!res.ok) throw new Error('Gagal memuat daftar ' + collection);
    const json = await res.json();
    const result = {
      items: this.filterByBranchAccess(collection, json.items || []),
      total: json.total || 0,
      page: json.page || page,
      limit: json.limit || limit,
      totalPages: json.totalPages || 1,
      collection
    };
    // Simpan ke page cache + merge (hanya data cabang sendiri)
    this._pageCache[collection] = result;
    if (this._cache) {
      const prev = this.filterByBranchAccess(collection, this._cache[collection] || []);
      const byId = new Map(prev.map(x => [String(x.id), x]));
      result.items.forEach(it => byId.set(String(it.id), it));
      const merged = this.filterByBranchAccess(collection, Array.from(byId.values()));
      this._cache[collection] = merged.length > 800 ? merged.slice(-800) : merged;
    }
    this._counts[collection] = result.total;
    this._collectionFetchedAt[collection] = Date.now();
    return result;
  },

  async fetchRecord(collection, id) {
    if (!this.isServerMode || !this.token) {
      return this.find(collection, id) || null;
    }
    // Cek cache dulu
    const cached = this.find(collection, id);
    if (cached) return cached;
    const res = await fetch(`/api/data/record/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`, {
      headers: { 'Authorization': `Bearer ${this.token}` }
    });
    if (!res.ok) return null;
    const json = await res.json();
    const item = json.item;
    if (item && this._cache) {
      const arr = this._cache[collection] || [];
      const idx = arr.findIndex(i => String(i.id) === String(id));
      if (idx >= 0) arr[idx] = item;
      else arr.push(item);
      this._cache[collection] = arr;
    }
    return item;
  },

  getCount(collection) {
    if (this._counts && this._counts[collection] != null) return this._counts[collection];
    return this.get(collection).length;
  },

  loadFromLocal() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw) {
        const data = JSON.parse(raw);
        let merged = {
          ...this.defaults,
          ...data,
          counters: { ...this.defaults.counters, ...(data.counters || {}) },
          printSettings: { ...this.defaults.printSettings, ...(data.printSettings || {}) }
        };
        if (data.akun && data.akun.length) merged.akun = data.akun;
        merged = this.ensureEquityAccounts(merged);
        this._cache = merged;
        return merged;
      }
    } catch (e) {
      console.error('Load error', e);
    }
    const fresh = JSON.parse(JSON.stringify(this.defaults));
    this._cache = this.ensureEquityAccounts(fresh);
    return this._cache;
  },

  /** Synchronous load for existing components */
  load() {
    if (this._cache) return this._cache;
    return this.loadFromLocal();
  },

  save(data) {
    this._cache = data;
    try {
      localStorage.setItem(this.KEY, JSON.stringify(data));
    } catch (e) {}
    // Mode server: simpan per record lewat save-tx / add / update.
    // Jangan bulk-sync — endpoint itu khusus Administrator.
  },

  async syncToServer(type, payload, collection, id) {
    if (!this.isServerMode || !this.token) return;

    try {
      let url = '/api/data/sync';
      let options = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        }
      };

      if (type === 'record_save') {
        url = '/api/data/record';
        options.body = JSON.stringify({ collection, item: payload });
      } else if (type === 'record_delete') {
        url = '/api/data/record';
        options.method = 'DELETE';
        options.body = JSON.stringify({ collection, id });
      } else {
        url = '/api/data/sync';
        options.body = JSON.stringify({ data: payload });
      }

      const res = await fetch(url, options);
      if (res.ok) {
        const json = await res.json();
        if (json.version) this._version = json.version;
        this.setSyncStatus('synced', 'Data sinkron (server = browser)');
        return { success: true, ...(json || {}) };
      } else if (res.status === 401) {
        let msg = 'Sesi kedaluwarsa';
        try {
          const b = await res.json();
          if (b && b.error) msg = b.error;
          if (b && b.code === 'SESSION_REPLACED') {
            msg = 'Akun ini login di perangkat lain. Anda telah keluar otomatis.';
          }
        } catch (_) {}
        this.setSyncStatus('error', msg);
        if (typeof Utils !== 'undefined' && Utils.showToast) Utils.showToast(msg, 'error');
        this.logoutLocal();
        if (typeof App !== 'undefined' && App.showLoginModal) App.showLoginModal();
        return { success: false, error: msg };
      } else {
        let msg = 'Gagal sync server';
        let code = null;
        try {
          const errBody = await res.json();
          if (errBody && errBody.error) msg = errBody.error;
          if (errBody && errBody.code) code = errBody.code;
        } catch (_) {}
        this.setSyncStatus('error', msg);
        if (typeof Utils !== 'undefined' && Utils.showToast) {
          Utils.showToast(msg, 'error');
        }
        return { success: false, error: msg, code };
      }
    } catch (err) {
      this.setSyncStatus('offline', 'Mode Offline (Lokal)');
      return { success: false, error: 'Offline' };
    }
  },

  // Background version polling to auto-update when another device saves
  startBackgroundVersionCheck() {
    // Check on tab focus
    window.addEventListener('focus', () => {
      this.checkServerVersion();
    });

    // Check periodically every 30 seconds
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        this.checkServerVersion();
      }
    }, 30000);
  },

  async checkServerVersion() {
    if (!this.isServerMode || !this.token) return;
    try {
      const res = await fetch('/api/data/version', {
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      if (res.ok) {
        const json = await res.json();
        const sv = Number(json.version) || 0;
        if (sv && sv > Number(this._version || 0)) {
          this.setSyncStatus('loading', 'Server lebih baru — memperbarui...');
          console.log('[SimpleFinaure] Data terbaru di server. Memperbarui...');
          await this.loadFromServer();
          this._version = sv;
          this.setSyncStatus('synced', 'Data sinkron (server = browser)');
          if (typeof App !== 'undefined' && App.currentPage) {
            App.navigate(App.currentPage);
          }
        } else if (sv) {
          // Versi sama → data server & browser selaras (versi global)
          this._version = sv;
          this.setSyncStatus('synced', 'Data sinkron (server = browser)');
        }
      }
    } catch (e) {
      this.setSyncStatus('error', 'Gagal cek sinkron');
    }
  },

  /** Cek manual + toast (bisa dipanggil dari UI) */
  async notifySyncStatus() {
    if (!this.isServerMode || !this.token) {
      if (typeof Utils !== 'undefined') Utils.showToast('Mode offline — data hanya di browser', 'error');
      return { ok: false, offline: true };
    }
    try {
      const res = await fetch('/api/data/version', {
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      if (!res.ok) throw new Error('Gagal menghubungi server');
      const json = await res.json();
      const sv = Number(json.version) || 0;
      const lv = Number(this._version || 0);
      if (sv > lv) {
        this.setSyncStatus('loading', 'Server lebih baru — memperbarui...');
        await this.loadFromServer();
        this._version = sv;
        this.setSyncStatus('synced', 'Data sinkron (server = browser)');
        if (typeof Utils !== 'undefined') Utils.showToast('Data diperbarui dari server — sekarang sinkron', 'success');
        if (typeof App !== 'undefined' && App.currentPage) App.navigate(App.currentPage);
        return { ok: true, updated: true, version: sv };
      }
      this._version = sv || lv;
      this.setSyncStatus('synced', 'Data sinkron (server = browser)');
      if (typeof Utils !== 'undefined') Utils.showToast('Data server dan browser sudah sama', 'success');
      return { ok: true, updated: false, version: this._version };
    } catch (e) {
      this.setSyncStatus('error', 'Gagal cek sinkron');
      if (typeof Utils !== 'undefined') Utils.showToast(e.message || 'Gagal cek sinkron', 'error');
      return { ok: false, error: e.message };
    }
  },

  setSyncStatus(status, text) {
    const el = document.getElementById('sync-indicator');
    if (!el) return;
    el.title = text || status;
    if (status === 'synced') {
      el.className = 'text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5 cursor-pointer';
      el.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-500"></span> ' + (text || 'Data sinkron');
      el.onclick = () => { this.notifySyncStatus(); };
    } else if (status === 'saving' || status === 'loading') {
      el.className = 'text-xs px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1.5';
      el.innerHTML = '<i class="fas fa-spinner fa-spin text-xs"></i> ' + (text || 'Menyimpan...');
      el.onclick = null;
    } else if (status === 'offline') {
      el.className = 'text-xs px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1.5';
      el.innerHTML = '<span class="w-2 h-2 rounded-full bg-amber-500"></span> ' + (text || 'Offline');
      el.onclick = null;
    } else if (status === 'error') {
      el.className = 'text-xs px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1.5 cursor-pointer';
      el.innerHTML = '<span class="w-2 h-2 rounded-full bg-rose-500"></span> ' + (text || 'Error Sync');
      el.onclick = () => { this.notifySyncStatus(); };
    }
  },

  // ===== STANDARD COLLECTIONS ACCESS =====

  /** Filter array records menurut cabang user login (client-side safety net) */
  filterByBranchAccess(collection, items) {
    const branched = {
      penjualan:1, pembelian:1, penerimaan:1, pengiriman:1, kasbank:1, jurnal:1,
      orderPembelian:1, suratPesanan:1, stokPenyesuaian:1, posTransaksi:1, checkin:1,
      member:1, aset:1, asetPenyusutan:1, asetDisposal:1, rekeningKas:1, payroll:1
    };
    if (!branched[collection]) return items || [];
    const u = this.currentUser || {};
    const isHq = u.role === 'admin' || u.isHq || !u.branch_id || (u.permissions || []).includes('*');
    if (isHq) return items || [];
    const bid = String(u.branch_id);
    return (items || []).filter(it => it && String(it.branch_id || '') === bid);
  },

  get(collection) {
    // Server mode: baca dari _cache (bukan localStorage full dump)
    if (this.isServerMode && this._cache) {
      const items = this._cache[collection] || [];
      return this.filterByBranchAccess(collection, items);
    }
    const data = this.load();
    return this.filterByBranchAccess(collection, data[collection] || []);
  },

  set(collection, items) {
    const data = this.load();
    data[collection] = items;
    this.save(data);
  },

  getPrintSettings() {
    const data = this.load();
    return { ...this.defaults.printSettings, ...(data.printSettings || {}) };
  },

  setPrintSettings(settings) {
    const data = this.load();
    data.printSettings = { ...this.defaults.printSettings, ...settings };
    this.save(data);
  },

  nextId(collection) {
    const data = this.load();
    if (!data.counters) data.counters = { ...this.defaults.counters };
    let n = Number(data.counters[collection]) || 1;
    // Ambil max id numerik dari cache agar tidak menimpa record lama
    const items = data[collection] || this.get(collection) || [];
    items.forEach(it => {
      if (!it || it.id == null) return;
      const num = parseInt(String(it.id).replace(/\D/g, ''), 10);
      if (!isNaN(num) && num >= n) n = num + 1;
    });
    // Jika server memberi _counts, pastikan counter di atas jumlah record
    if (this._counts && this._counts[collection] != null) {
      const c = Number(this._counts[collection]) || 0;
      if (c + 1 > n) n = c + 1;
    }
    data.counters[collection] = n + 1;
    this.save(data);
    return String(n);
  },

  add(collection, item) {
    const items = this.get(collection);
    if (!item.id) item.id = this.nextId(collection);
    items.push(item);
    this.set(collection, items);

    if (this.isServerMode && this.token) {
      this.syncToServer('record_save', item, collection, item.id);
    }
    return item;
  },

  update(collection, id, updates) {
    const items = this.get(collection);
    const idx = items.findIndex(i => String(i.id) === String(id));
    if (idx >= 0) {
      items[idx] = { ...items[idx], ...updates };
      this.set(collection, items);

      if (this.isServerMode && this.token) {
        this.syncToServer('record_save', items[idx], collection, id);
      }
      return items[idx];
    }
    return null;
  },

  /**
   * Update dengan pastikan record ada (fetch server jika perlu) + tunggu respons server.
   * @returns {Promise<object>}
   */
  async updateAsync(collection, id, updates) {
    let item = this.find(collection, id);
    if (!item && this.isServerMode && this.token) {
      try { item = await this.fetchRecord(collection, id); } catch (_) {}
    }
    // Upsert: jika tidak ada di cache/server, buat record baru dengan id yang sama
    let merged = item
      ? { ...item, ...updates, id: String(id) }
      : { ...(updates || {}), id: String(id) };
    // Lindungi field identitas member agar tidak tertimpa string kosong
    if (collection === 'member' && item) {
      if (!merged.nama && item.nama) merged.nama = item.nama;
      if (!merged.noMember && item.noMember) merged.noMember = item.noMember;
      if (!merged.telepon && item.telepon) merged.telepon = item.telepon;
      if (!merged.email && item.email) merged.email = item.email;
    }
    if (!item) {
      console.warn('[DB.updateAsync] record tidak ada, upsert:', collection, id);
    }
    // update lokal
    const items = this.get(collection);
    const idx = items.findIndex(i => String(i.id) === String(id));
    if (idx >= 0) items[idx] = merged;
    else items.push(merged);
    this.set(collection, items);

    if (this.isServerMode && this.token) {
      const res = await fetch('/api/data/record', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify({ collection, item: merged })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan ke server.');
      }
      if (data.item) {
        const i2 = this.get(collection).findIndex(i => String(i.id) === String(id));
        if (i2 >= 0) {
          const arr = this.get(collection);
          arr[i2] = data.item;
          this.set(collection, arr);
        }
        return data.item;
      }
    }
    return merged;
  },

  remove(collection, id) {
    const items = this.get(collection).filter(i => String(i.id) !== String(id));
    this.set(collection, items);

    if (this.isServerMode && this.token) {
      this.syncToServer('record_delete', null, collection, id);
    }
  },

  async removeAsync(collection, id) {
    if (this.isServerMode && this.token) {
      // Path-based DELETE (lebih andal daripada body pada method DELETE)
      const url = `/api/data/record/${encodeURIComponent(collection)}/${encodeURIComponent(String(id))}`;
      const res = await fetch(url, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'Content-Type': 'application/json'
        }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || `Gagal menghapus (${res.status})`);
      }
    }
    // hapus lokal setelah server OK (atau mode offline)
    const items = this.get(collection).filter(i => String(i.id) !== String(id));
    this.set(collection, items);
    return true;
  },

  /**
   * Simpan record + opsional sync jurnal di server (satu request).
   * @param {string} collection
   * @param {object} item
   * @param {object|null} jurnal { tipe, noTransaksi, tanggal, entries, keterangan }
   */
  async saveTxAsync(collection, item, jurnal = null) {
    if (!item.id) item.id = this.nextId(collection);
    // Cap cabang dari user login jika belum ada
    if (!item.branch_id && this.currentUser) {
      const u = this.currentUser;
      if (u.branch_id) {
        item.branch_id = u.branch_id;
        item.branchNama = u.branchName || item.branchNama || '';
        item.branchKode = u.branchKode || item.branchKode || '';
      } else if (u.role === 'admin' || u.isHq) {
        item.branchNama = item.branchNama || 'HQ';
        item.branchKode = item.branchKode || 'HQ';
      }
    }

    if (this.isServerMode && this.token) {
      const res = await fetch('/api/data/save-tx', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify({ collection, item, jurnal })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || `Gagal menyimpan (${res.status})`);
      }
      const saved = data.item || item;
      // merge lokal
      const items = this.get(collection);
      const idx = items.findIndex(i => String(i.id) === String(saved.id));
      if (idx >= 0) items[idx] = saved;
      else items.push(saved);
      this.set(collection, items);
      this._collectionFetchedAt[collection] = Date.now();
      if (data.jurnal && data.jurnal.jurnal) {
        const j = data.jurnal.jurnal;
        const jitems = this.get('jurnal');
        const jidx = jitems.findIndex(x => String(x.id) === String(j.id));
        if (jidx >= 0) jitems[jidx] = j;
        else jitems.push(j);
        this.set('jurnal', jitems);
        this._collectionFetchedAt['jurnal'] = Date.now();
      }
      if (data.version) this._version = data.version;
      this.setSyncStatus('synced', 'Data sinkron (server = browser)');
      return { item: saved, jurnal: data.jurnal };
    }

    // Offline fallback
    const items = this.get(collection);
    const idx = items.findIndex(i => String(i.id) === String(item.id));
    if (idx >= 0) items[idx] = item;
    else items.push(item);
    this.set(collection, items);
    let jResult = null;
    if (jurnal && typeof App !== 'undefined' && App.syncJurnalLocal) {
      jResult = App.syncJurnalLocal(jurnal.tipe, jurnal.noTransaksi, jurnal.tanggal, jurnal.entries, jurnal.keterangan);
    }
    return { item, jurnal: jResult ? { jurnal: jResult } : null };
  },

  async fetchNextDocNo(collection, tanggal, opts = {}) {
    const y = (tanggal || '').toString().slice(0, 4) || String(new Date().getFullYear());
    const branchKode = String(opts.branchKode || opts.branch_kode || (this.currentUser && this.currentUser.branchKode) || 'HQ').trim().toUpperCase() || 'HQ';
    const branch_id = opts.branch_id || (this.currentUser && this.currentUser.branch_id) || '';

    if (!this.isServerMode || !this.token) {
      const map = {
        orderPembelian: { f: 'noPO', p: 'PO' },
        suratPesanan: { f: 'noSO', p: 'SO' },
        penerimaan: { f: 'noTransaksi', p: 'RCV' },
        pengiriman: { f: 'noTransaksi', p: 'DLV' },
        pembelian: { f: 'noTransaksi', p: 'PB' },
        penjualan: { f: 'noTransaksi', p: 'PJ' },
        kasbank: { f: 'noTransaksi', p: 'KB' },
        posTransaksi: { f: 'noTransaksi', p: 'POS', branch: true },
        checkin: { f: 'noCheckin', p: 'CI', branch: true },
        jurnal: { f: 'noJurnal', p: 'JU' }
      };
      const m = map[collection] || { f: 'noTransaksi', p: 'DOC' };
      const list = this.get(collection) || [];
      const prefix = m.branch
        ? `${m.p}/${branchKode}/${y}/`
        : `${m.p}/${y}/`;
      let max = 0;
      list.forEach(row => {
        const nj = String(row[m.f] || row.noTransaksi || '');
        if (!nj.startsWith(prefix)) return;
        const n = parseInt(nj.slice(prefix.length), 10);
        if (!isNaN(n) && n > max) max = n;
      });
      return `${prefix}${String(max + 1).padStart(4, '0')}`;
    }
    const q = new URLSearchParams({ collection: collection || 'jurnal' });
    if (tanggal) q.set('tanggal', String(tanggal).slice(0, 10));
    if (branchKode) q.set('branchKode', branchKode);
    if (branch_id) q.set('branch_id', branch_id);
    const res = await fetch('/api/data/next-no?' + q.toString(), {
      headers: { Authorization: 'Bearer ' + this.token },
      cache: 'no-store'
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Gagal ambil nomor');
    return json.no;
  },

  async fetchNextNoJurnal(tanggal) {
    return this.fetchNextDocNo('jurnal', tanggal);
  },

  async addAsync(collection, item) {
    if (!item.id) item.id = this.nextId(collection);
    return this.saveTxAsync(collection, item, null);
  },

  find(collection, id) {
    return this.get(collection).find(i => String(i.id) === String(id));
  },

  export() {
    return JSON.stringify(this.load(), null, 2);
  },

  async import(jsonStr) {
    try {
      const data = JSON.parse(jsonStr);
      if (this.isServerMode && this.token) {
        this.setSyncStatus('loading', 'Mengimpor ke server...');
        const res = await fetch('/api/data/import', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.token}`
          },
          body: JSON.stringify({ data })
        });
        if (res.ok) {
          await this.loadFromServer();
          return true;
        } else {
          return false;
        }
      } else {
        this.save(data);
        return true;
      }
    } catch (e) {
      console.error('Import error', e);
      return false;
    }
  },

  async reset(mode = 'transactions') {
    if (this.isServerMode && this.token) {
      try {
        const res = await fetch('/api/data/reset', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.token}`
          },
          body: JSON.stringify({ mode })
        });
        if (res.ok) {
          await this.loadFromServer();
          return true;
        }
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Gagal reset data');
      } catch (e) {
        throw e;
      }
    }
    // Offline / localStorage mode
    if (mode === 'all') {
      localStorage.removeItem(this.KEY);
      this._cache = null;
      this.loadFromLocal();
    } else {
      const data = this.load();
      const txKeys = [
        'orderPembelian', 'suratPesanan', 'pembelian', 'penjualan',
        'penerimaan', 'pengiriman', 'stokPenyesuaian', 'kasbank', 'jurnal',
        'periodeBuku', 'asetPenyusutan', 'asetDisposal', 'posTransaksi', 'checkin'
      ];
      txKeys.forEach(k => { data[k] = []; });
      if (data.counters) {
        txKeys.forEach(k => { data.counters[k] = 1; });
      }
      this.save(data);
      this._cache = data;
    }
    return true;
  },

  async getDbStats() {
    if (this.isServerMode && this.token) {
      try {
        const res = await fetch('/api/data/stats', {
          headers: { Authorization: `Bearer ${this.token}` }
        });
        if (res.ok) return await res.json();
      } catch (e) {}
    }
    // Offline: hitung dari cache
    const data = this.load();
    const counts = {};
    let total = 0;
    Object.keys(data || {}).forEach(k => {
      if (Array.isArray(data[k])) {
        counts[k] = data[k].length;
        total += data[k].length;
      }
    });
    return { success: true, counts, total, version: 0, serverTime: new Date().toISOString() };
  },

  /**
   * Pastikan urutan Ekuitas:
   * 3-1000 Modal Disetor → 3-1100 Ikhtisar Laba Rugi → 3-1200 Laba Ditahan
   */
  ensureEquityAccounts(data) {
    if (!data.akun) data.akun = [];
    const byNo = {};
    data.akun.forEach(a => { if (a && a.noAkun) byNo[String(a.noAkun)] = a; });

    const addIfMissing = (no, nama, saldoNormal) => {
      if (byNo[no]) return byNo[no];
      const id = String((data.counters && data.counters.akun) || Date.now());
      if (data.counters) data.counters.akun = (data.counters.akun || 1) + 1;
      const row = { id, noAkun: no, namaAkun: nama, tingkat: 4, saldoNormal, system: true };
      data.akun.push(row);
      byNo[no] = row;
      return row;
    };

    // Migrasi: Laba Ditahan masih 3-1100 dan belum ada 3-1200
    const a31100 = byNo['3-1100'];
    if (a31100 && /laba ditahan/i.test(a31100.namaAkun || '') && !byNo['3-1200']) {
      a31100.noAkun = '3-1200';
      byNo['3-1200'] = a31100;
      delete byNo['3-1100'];
    }

    // Migrasi: Ikhtisar masih 3-1000
    const a31000 = byNo['3-1000'];
    if (a31000 && /ikhtisar/i.test(a31000.namaAkun || '')) {
      if (!byNo['3-1100']) {
        a31000.noAkun = '3-1100';
        byNo['3-1100'] = a31000;
        delete byNo['3-1000'];
      }
    }

    // Modal Disetor di 3-1000
    if (!byNo['3-1000']) {
      addIfMissing('3-1000', 'Modal Disetor', 'Kredit');
    }

    addIfMissing('3-1100', 'Ikhtisar Laba Rugi', 'Kredit');
    addIfMissing('3-1200', 'Laba Ditahan', 'Kredit');

    if (byNo['3-1100'] && /laba ditahan/i.test(byNo['3-1100'].namaAkun || '') && byNo['3-1200']) {
      byNo['3-1100'].namaAkun = 'Ikhtisar Laba Rugi';
    }

    return data;
  }
};
