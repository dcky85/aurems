/**
 * POS — core state, data loaders, numbering, helpers
 * Part of modular POS (see js/modules/pos/)
 */
const PosModule = {
  mode: 'new', // 'new' | 'renew'
  selectedMember: null,
  selectedPlan: null,
  cart: [], // { id, jenis, ... }
  diskonTransaksi: 0,
  diskonTransaksiTipe: 'nominal', // nominal | persen
  appliedVoucher: null,
  recentLimit: 20,
  editingId: null,
  listFilters: {
    q: '',
    from: '',
    to: '',
    branch: '',
    tipe: '',
    sort: 'tanggal_desc' // tanggal_desc|tanggal_asc|nilai_desc|nilai_asc|no_asc|no_desc
  },


  async ensureData() {
    if (typeof CabangModule !== 'undefined' && CabangModule.load) {
      try { await CabangModule.load(); } catch (e) { console.warn('cabang', e); }
    }
    if (typeof DB.ensureCollections === 'function') {
      await DB.ensureCollections(['membershipPlan', 'member', 'posTransaksi', 'akun', 'coach', 'produk', 'voucher', 'diskon'], { limit: 200, maxAgeMs: 15_000 });
    }
    await this.loadAllPosTransactions();
    await this.loadPaymentAccountMap();
  },

  async loadPaymentAccountMap() {
    this._paymentAccountMap = this._paymentAccountMap || { tunai: '', transfer: '', qris: '', byBranch: {} };
    if (!DB.isServerMode || !DB.token) return this._paymentAccountMap;
    try {
      const res = await fetch('/api/data/pos-payment-accounts', {
        headers: { Authorization: 'Bearer ' + DB.token },
        cache: 'no-store'
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.posPaymentAccounts) {
        this._paymentAccountMap = json.posPaymentAccounts;
      }
    } catch (e) {
      console.warn('loadPaymentAccountMap', e);
    }
    return this._paymentAccountMap;
  },

  /** Akun COA id untuk metode bayar (global atau override cabang) */
  resolvePaymentAkunId(metode, branchId) {
    const map = this._paymentAccountMap || {};
    const m = String(metode || 'tunai').toLowerCase();
    const key = m.includes('transfer') ? 'transfer' : m.includes('qris') ? 'qris' : 'tunai';
    if (branchId && map.byBranch && map.byBranch[branchId] && map.byBranch[branchId][key]) {
      return String(map.byBranch[branchId][key]);
    }
    return map[key] ? String(map[key]) : '';
  },

  applyPaymentMethodAccount() {
    const metode = document.getElementById('pos-metode')?.value || 'tunai';
    const branchId = document.getElementById('pos-branch')?.value || (DB.currentUser || {}).branch_id || '';
    const akunId = this.resolvePaymentAkunId(metode, branchId);
    const sel = document.getElementById('pos-akun-kas');
    if (!sel || !akunId) return;
    const ok = [...sel.options].some(o => o.value && String(o.value) === String(akunId));
    if (ok) {
      sel.value = String(akunId);
    } else {
      // Tambah opsi jika akun di map tapi tidak di filter kas sempit
      const akun = (DB.get('akun') || []).find(a => String(a.id) === String(akunId));
      if (akun) {
        const opt = document.createElement('option');
        opt.value = akun.id;
        opt.textContent = `${akun.noAkun} — ${akun.namaAkun}`;
        sel.appendChild(opt);
        sel.value = String(akun.id);
      }
    }
  },


  /**
   * Muat seluruh halaman posTransaksi dari server, merge ke cache.
   */
  async loadAllPosTransactions(opts = {}) {
    const f = opts.filters || {};
    if (!DB.isServerMode || !DB.token || typeof DB.fetchList !== 'function') {
      const local = DB.get('posTransaksi') || [];
      return { items: local, total: local.length, serverOk: false };
    }
    try {
      const byId = {};
      // Jangan buang cache lama kecuali force full reload tanpa filter
      if (!f.q && !f.from && !f.to) {
        (DB.get('posTransaksi') || []).forEach(x => { byId[String(x.id)] = x; });
      }
      const pageSize = 500;
      let page = 1;
      let total = 0;
      let totalPages = 1;
      let firstError = null;
      do {
        const params = {
          page,
          limit: pageSize,
          sort: 'tanggal',
          order: 'desc'
        };
        if (f.q) params.q = f.q;
        if (f.from) params.start = f.from;
        if (f.to) params.end = f.to;
        const result = await DB.fetchList('posTransaksi', params);
        const items = result.items || [];
        total = Number(result.total) || 0;
        totalPages = Number(result.totalPages) || Math.max(1, Math.ceil((total || 1) / pageSize) || 1);
        items.forEach(x => { if (x && x.id != null) byId[String(x.id)] = x; });
        if (!items.length) break;
        page += 1;
      } while (page <= totalPages && page <= 50);

      const merged = Object.values(byId);
      // Update cache hanya jika load penuh (tanpa filter teks/tanggal ketat)
      if (!f.q && !f.from && !f.to) {
        DB.set('posTransaksi', merged);
      }
      this._posServerTotal = total;
      return { items: merged, total, serverOk: true, pagesLoaded: page - 1 };
    } catch (e) {
      console.warn('loadAllPosTransactions', e);
      const local = DB.get('posTransaksi') || [];
      return { items: local, total: local.length, serverOk: false, error: e.message || String(e) };
    }
  },

  getPlans() {
    const list = (DB.get('membershipPlan') || []).filter(p => p.is_active !== false);
    const branchId = this.currentBranchId();
    const user = DB.currentUser || {};
    const lockBranch = user.branch_id && !user.isHq && user.role !== 'admin';
    if (!branchId && !lockBranch) return list;
    const bid = String(branchId || user.branch_id || '');
    return list.filter(p => p.berlakuSemuaCabang === true || p.berlakuSemuaCabang === 'true' || !p.branch_id || String(p.branch_id) === bid);
  },

  currentBranchId() {
    const fromForm = document.getElementById('pos-branch')?.value;
    if (fromForm) return fromForm;
    const user = DB.currentUser || {};
    return user.branch_id || '';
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

  getCoaches() {
    const list = DB.get('coach') || [];
    const user = DB.currentUser || {};
    const branchId = this.currentBranchId() || user.branch_id;
    return list.filter(c => {
      const st = String(c.status || 'Aktif').toLowerCase();
      if (!(st === 'aktif' || st === 'active' || !c.status)) return false;
      if (user.branch_id && !user.isHq && user.role !== 'admin') {
        return !c.branch_id || String(c.branch_id) === String(branchId);
      }
      return true;
    }).slice().sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));
  },

  getKasAccounts() {
    const akun = DB.get('akun') || [];
    const list = akun.filter(a => {
      const no = String(a.noAkun || a.kode || '');
      return (a.tingkat == 4 || a.level == 4) && (
        no.startsWith('1-10') || no.startsWith('1-11') || no.startsWith('1-12') ||
        no.startsWith('110') || no.startsWith('111') || no.startsWith('112') ||
        no.startsWith('1-1')
      );
    });
    // Pastikan akun dari mapping metode bayar ikut muncul
    const map = this._paymentAccountMap || {};
    ['tunai', 'transfer', 'qris'].forEach(k => {
      const id = map[k];
      if (!id) return;
      if (list.some(a => String(a.id) === String(id))) return;
      const a = akun.find(x => String(x.id) === String(id));
      if (a) list.push(a);
    });
    return list;
  },

  getPendapatanAccount() {
    const akun = DB.get('akun') || [];
    return akun.find(a => String(a.noAkun || '') === '4-1000')
      || akun.find(a => String(a.noAkun || '').startsWith('4-') && (a.tingkat == 4 || a.level == 4));
  },

  formatRp(n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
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
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  today() {
    return new Date().toISOString().slice(0, 10);
  },

  computeEndDate(start, durasiHari) {
    const d = new Date(start || this.today());
    d.setDate(d.getDate() + (Number(durasiHari) || 1) - 1);
    return d.toISOString().slice(0, 10);
  },

  /**
   * Nomor POS: POS/{kodeCabang}/{tahun}/{seq}
   * Contoh: POS/JKT/2026/0001
   */
  resolveBranchKode(branchId) {
    const user = DB.currentUser || {};
    if (branchId) {
      const b = this.getBranches().find(x => String(x.id) === String(branchId));
      if (b && b.kode) return String(b.kode).trim().toUpperCase();
    }
    if (user.branchKode) return String(user.branchKode).trim().toUpperCase();
    if (user.branch_id) {
      const b = this.getBranches().find(x => String(x.id) === String(user.branch_id));
      if (b && b.kode) return String(b.kode).trim().toUpperCase();
    }
    return 'HQ';
  },

  nextPosNoLocal(tanggal, branchKode) {
    const list = DB.get('posTransaksi') || [];
    const y = String(tanggal || this.today()).slice(0, 4) || String(new Date().getFullYear());
    const kode = String(branchKode || 'HQ').toUpperCase();
    const prefixSlash = `POS/${kode}/${y}/`;
    const prefixLegacy = `POS/${y}/`;
    const prefixOld = 'POS' + String(y).slice(-2);
    let max = 0;
    list.forEach(row => {
      const no = String(row.noTransaksi || '');
      if (no.startsWith(prefixSlash)) {
        const n = parseInt(no.slice(prefixSlash.length), 10);
        if (!isNaN(n) && n > max) max = n;
      } else if (no.startsWith(prefixLegacy) && kode === 'HQ') {
        const n = parseInt(no.slice(prefixLegacy.length), 10);
        if (!isNaN(n) && n > max) max = n;
      } else if (no.startsWith(prefixOld)) {
        const n = parseInt(no.slice(prefixOld.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    });
    return `${prefixSlash}${String(max + 1).padStart(4, '0')}`;
  },

  async nextPosNo(tanggal, branchId) {
    const branchKode = this.resolveBranchKode(branchId || document.getElementById('pos-branch')?.value);
    try {
      if (typeof DB.fetchNextDocNo === 'function' && DB.isServerMode && DB.token) {
        const no = await DB.fetchNextDocNo('posTransaksi', tanggal || this.today(), {
          branchKode,
          branch_id: branchId || (DB.currentUser && DB.currentUser.branch_id) || ''
        });
        if (no) return no;
      }
    } catch (e) {
      console.warn('fetchNextDocNo posTransaksi failed', e);
    }
    return this.nextPosNoLocal(tanggal, branchKode);
  },

  nextMemberNo() {
    if (typeof MemberModule !== 'undefined' && MemberModule.nextMemberNo) return MemberModule.nextMemberNo();
    const list = DB.get('member') || [];
    const y = new Date().getFullYear();
    const prefix = 'MB' + String(y).slice(-2);
    let max = 0;
    list.forEach(m => {
      const no = String(m.noMember || '');
      if (no.startsWith(prefix)) {
        const n = parseInt(no.slice(prefix.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    });
    return prefix + String(max + 1).padStart(4, '0');
  },

  // ========== KERANJANG ==========
  getProducts() {
    return (DB.get('produk') || []).filter(p => {
      const t = String(p.tipeProduk || '').toLowerCase();
      return t !== 'jasa' && t !== 'service';
    });
  },

};

if (typeof window !== "undefined") window.PosModule = PosModule;
