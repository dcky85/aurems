/**
 * POS Cabang — jual / perpanjang membership
 * Otomatis: buat/update member + jurnal pendapatan (Debit Kas/Bank, Kredit Pendapatan)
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

  lineTotal(item) {
    const base = (Number(item.harga) || 0) * (Number(item.qty) || 1);
    const d = Number(item.diskon) || 0;
    const tipe = item.diskonTipe || 'nominal';
    const potong = tipe === 'persen' ? Math.round(base * Math.min(100, d) / 100) : Math.min(base, d);
    return Math.max(0, base - potong);
  },

  calcTotals() {
    const lines = (this.cart || []).map(it => ({ ...it, total: this.lineTotal(it) }));
    const subtotal = lines.reduce((s, it) => s + it.total, 0);
    const dt = Number(this.diskonTransaksi) || 0;
    const potongTrx = this.diskonTransaksiTipe === 'persen'
      ? Math.round(subtotal * Math.min(100, dt) / 100)
      : Math.min(subtotal, dt);
    let afterDiskon = Math.max(0, subtotal - potongTrx);
    let voucherNilai = 0;
    if (this.appliedVoucher) {
      const v = this.appliedVoucher;
      if (v.berlakuUntuk === 'transaksi') {
        voucherNilai = v.tipeNilai === 'persen'
          ? Math.round(afterDiskon * Math.min(100, Number(v.nilai) || 0) / 100)
          : Math.min(afterDiskon, Number(v.nilai) || 0);
      } else {
        // produk / kategori: potong hanya item yang cocok
        lines.forEach(it => {
          if (it.jenis !== 'barang') return;
          const prod = DB.find('produk', it.produkId);
          const match = (v.berlakuUntuk === 'produk' && String(it.produkId) === String(v.produkId))
            || (v.berlakuUntuk === 'kategori' && prod && String(prod.kategori) === String(v.kategori));
          if (!match) return;
          const pot = v.tipeNilai === 'persen'
            ? Math.round(it.total * Math.min(100, Number(v.nilai) || 0) / 100)
            : Math.min(it.total, Number(v.nilai) || 0);
          voucherNilai += pot;
        });
        voucherNilai = Math.min(afterDiskon, voucherNilai);
      }
    }
    const total = Math.max(0, afterDiskon - voucherNilai);
    return { lines, subtotal, potongTrx, voucherNilai, total };
  },

  addMembershipToCart(planId, mode) {
    const plan = this.getPlans().find(p => String(p.id) === String(planId));
    if (!plan) return Utils.showToast('Paket tidak ditemukan', 'error');
    this.cart.push({
      id: 'm-' + Date.now(),
      jenis: 'membership',
      planId: plan.id,
      planNama: plan.nama,
      planKode: plan.kode,
      jenisKelas: plan.jenisKelas || '',
      durasiHari: plan.durasiHari,
      jumlahKunjungan: plan.jumlahKunjungan,
      qty: 1,
      harga: Number(plan.harga) || 0,
      diskon: 0,
      diskonTipe: 'nominal',
      mode: mode || this.mode
    });
    this.selectedPlan = plan;
    this.refreshCartUI();
  },

  openPlanPicker() {
    const plans = this.getPlans();
    const body = `
      <div class="space-y-3">
        <input type="text" id="pos-plan-search" class="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Cari nama paket..." oninput="PosModule.filterPlanPicker(this.value)">
        <div id="pos-plan-list" class="max-h-80 overflow-y-auto divide-y border rounded-lg">
          ${this.renderPlanPickerList(plans)}
        </div>
      </div>`;
    App.openModal('Pilih Paket Membership', body, null);
  },

  renderPlanPickerList(list) {
    if (!list.length) return '<p class="text-sm text-gray-400 p-4 text-center">Belum ada paket</p>';
    return list.map(p => `
      <button type="button" onclick="PosModule.pickPlanFromPopup('${this.esc(p.id)}')" class="w-full text-left px-3 py-2.5 hover:bg-primary-50 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="text-[10px] font-semibold text-primary-700 uppercase">${this.esc(p.tipe || '')}</div>
          <div class="font-medium text-gray-800">${this.esc(p.nama)}</div>
          <div class="text-[10px] text-gray-400">${p.durasiHari || 0} hari${p.jumlahKunjungan != null ? ' · ' + p.jumlahKunjungan + 'x' : ' · unlimited'}</div>
        </div>
        <div class="font-semibold text-primary-700 text-sm shrink-0">${this.formatRp(p.harga)}</div>
      </button>`).join('');
  },

  filterPlanPicker(q) {
    const qq = String(q || '').toLowerCase();
    const list = this.getPlans().filter(p =>
      String(p.nama || '').toLowerCase().includes(qq) ||
      String(p.kode || '').toLowerCase().includes(qq)
    );
    const box = document.getElementById('pos-plan-list');
    if (box) box.innerHTML = this.renderPlanPickerList(list);
  },

  pickPlanFromPopup(id) {
    if (!id) return;
    this.addMembershipToCart(id, this.mode);
    App.closeModal();
    Utils.showToast('Paket ditambahkan');
  },

  branchStock(produkId) {
    const user = DB.currentUser || {};
    const useBranch = user.branch_id && !user.isHq && user.role !== 'admin';
    if (useBranch && typeof Utils.getStockByBranch === 'function') {
      return Utils.getStockByBranch(produkId, user.branch_id);
    }
    return (typeof Utils.getStock === 'function') ? Utils.getStock(produkId) : { saldo: 0, avgCost: 0 };
  },

  async openProductPicker() {
    if (typeof Utils.ensureStockSources === 'function') await Utils.ensureStockSources();
    const user = DB.currentUser || {};
    const lockBranch = user.branch_id && !user.isHq && user.role !== 'admin';
    const branches = this.getBranches();
    const selected = this.currentBranchId();
    const opts = branches.map(b => `<option value="${this.esc(b.id)}" ${String(b.id) === String(selected) ? 'selected' : ''}>${this.esc(b.kode || '')} — ${this.esc(b.nama)}</option>`).join('');
    const body = `
      <div class="space-y-3">
        <div>
          <label class="block text-xs mb-1">Cabang</label>
          <select id="pos-produk-branch" class="w-full border rounded-lg px-3 py-2 text-sm" ${lockBranch ? 'disabled' : ''} onchange="PosModule.filterProductPicker(document.getElementById('pos-produk-search')?.value || '')">
            ${lockBranch ? '' : '<option value="">Semua cabang</option>'}
            ${opts}
          </select>
          ${lockBranch ? `<input type="hidden" id="pos-produk-branch-lock" value="${this.esc(user.branch_id)}">` : ''}
        </div>
        <input type="text" id="pos-produk-search" class="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Cari nama atau SKU..." oninput="PosModule.filterProductPicker(this.value)">
        <div id="pos-produk-list" class="max-h-80 overflow-y-auto divide-y border rounded-lg"></div>
      </div>`;
    App.openModal('Pilih Barang', body, null);
    this.filterProductPicker('');
  },

  pickerBranchId() {
    return document.getElementById('pos-produk-branch-lock')?.value
      || document.getElementById('pos-produk-branch')?.value
      || this.currentBranchId();
  },

  productsForBranch(branchId) {
    const all = this.getProducts();
    if (!branchId) return all;
    return all.filter(p => {
      if (p.branch_id && String(p.branch_id) !== String(branchId)) return false;
      const st = typeof Utils.getStockByBranch === 'function' ? Utils.getStockByBranch(p.id, branchId) : { saldo: 0 };
      return (Number(st.saldo) || 0) > 0;
    });
  },

  renderProductPickerList(list, branchId) {
    if (!list.length) return '<p class="text-sm text-gray-400 p-4 text-center">Tidak ada produk di cabang ini</p>';
    return list.map(p => {
      const stock = branchId && typeof Utils.getStockByBranch === 'function'
        ? Utils.getStockByBranch(p.id, branchId)
        : this.branchStock(p.id);
      return `
        <button type="button" onclick="PosModule.pickProduct('${this.esc(p.id)}')" class="w-full text-left px-3 py-2.5 hover:bg-primary-50 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="font-medium text-gray-800 truncate">${this.esc(p.namaProduk)}</div>
            <div class="text-[10px] text-gray-400">${this.esc(p.sku || '')} ${p.kategori ? '· ' + this.esc(p.kategori) : ''}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="font-semibold text-primary-700 text-sm">${this.formatRp(p.hargaJual)}</div>
            <div class="text-[10px] ${stock.saldo > 0 ? 'text-emerald-600' : 'text-red-500'}">Stok cabang: ${stock.saldo || 0}</div>
          </div>
        </button>`;
    }).join('');
  },

  filterProductPicker(q) {
    const qq = String(q || '').toLowerCase();
    const branchId = this.pickerBranchId();
    const list = this.productsForBranch(branchId).filter(p =>
      String(p.namaProduk || '').toLowerCase().includes(qq) ||
      String(p.sku || '').toLowerCase().includes(qq) ||
      String(p.kategori || '').toLowerCase().includes(qq)
    );
    const box = document.getElementById('pos-produk-list');
    if (box) box.innerHTML = this.renderProductPickerList(list, branchId);
  },

  pickProduct(id) {
    if (!id) return;
    this.addProductToCart(id);
    App.closeModal();
    Utils.showToast('Barang ditambahkan');
  },

  addProductToCart(produkId) {
    const p = (DB.get('produk') || []).find(x => String(x.id) === String(produkId));
    if (!p) return Utils.showToast('Produk tidak ditemukan', 'error');
    const existing = this.cart.find(it => it.jenis === 'barang' && String(it.produkId) === String(produkId));
    if (existing) {
      existing.qty = (Number(existing.qty) || 1) + 1;
    } else {
      const stock = this.branchStock(p.id);
      this.cart.push({
        id: 'b-' + Date.now(),
        jenis: 'barang',
        produkId: p.id,
        namaProduk: p.namaProduk,
        sku: p.sku || '',
        kategori: p.kategori || '',
        qty: 1,
        harga: Number(p.hargaJual) || 0,
        diskon: 0,
        diskonTipe: 'nominal',
        hpp: Number(stock.avgCost) || Number(p.hargaBeli) || 0,
        stok: stock.saldo || 0
      });
    }
    this.refreshCartUI();
  },

  removeCartItem(id) {
    this.cart = this.cart.filter(it => String(it.id) !== String(id));
    if (!this.cart.some(it => it.jenis === 'membership')) this.selectedPlan = null;
    this.refreshCartUI();
  },

  updateCartQty(id, qty) {
    const it = this.cart.find(x => String(x.id) === String(id));
    if (!it) return;
    it.qty = Math.max(1, Number(qty) || 1);
    this.refreshCartUI();
  },

  updateCartHarga(id, harga) {
    const it = this.cart.find(x => String(x.id) === String(id));
    if (!it) return;
    it.harga = Math.max(0, Number(harga) || 0);
    this.refreshCartUI();
  },

  updateCartDiskon(id, val, tipe) {
    const it = this.cart.find(x => String(x.id) === String(id));
    if (!it) return;
    it.diskon = Number(val) || 0;
    if (tipe) it.diskonTipe = tipe;
    this.refreshCartUI();
  },

  setDiskonTransaksi(val, tipe) {
    this.diskonTransaksi = Number(val) || 0;
    if (tipe) this.diskonTransaksiTipe = tipe;
    this.refreshCartUI();
  },

  applyVoucherCode(kode) {
    const code = String(kode || '').trim().toUpperCase();
    if (!code) { this.appliedVoucher = null; this.refreshCartUI(); return; }
    const list = DB.get('voucher') || [];
    const v = list.find(x => String(x.kode || '').toUpperCase() === code);
    if (!v) return Utils.showToast('Kode voucher tidak ditemukan', 'error');
    if (String(v.is_active) === '0' || v.is_active === false) return Utils.showToast('Voucher nonaktif', 'error');
    const today = this.today();
    if (v.berlakuDari && today < v.berlakuDari) return Utils.showToast('Voucher belum berlaku', 'error');
    if (v.berlakuSampai && today > v.berlakuSampai) return Utils.showToast('Voucher sudah kedaluwarsa', 'error');
    const kuota = Number(v.kuota) || 0;
    const terpakai = Number(v.terpakai) || 0;
    if (kuota > 0 && terpakai >= kuota) return Utils.showToast('Kuota voucher habis', 'error');
    const totals = this.calcTotals();
    const min = Number(v.minBelanja) || 0;
    if (min > 0 && totals.subtotal < min) return Utils.showToast(`Minimal belanja ${this.formatRp(min)}`, 'error');
    this.appliedVoucher = v;
    Utils.showToast(`Voucher ${v.kode} diterapkan`);
    this.refreshCartUI();
  },

  refreshCartUI() {
    const box = document.getElementById('pos-cart-box');
    const sum = document.getElementById('pos-checkout-summary');
    const totalEl = document.getElementById('pos-total');
    if (!box && !sum) return;
    const t = this.calcTotals();
    if (box) {
      const rows = t.lines.map(it => {
        const nama = it.jenis === 'membership' ? it.planNama : it.namaProduk;
        return `
        <tr class="border-b border-gray-100">
          <td class="px-2 py-2">
            <div class="font-medium text-gray-800">${this.esc(nama)}</div>
            <div class="text-[10px] text-gray-400">${it.jenis === 'membership' ? 'Membership' : 'Barang'}</div>
          </td>
          <td class="px-2 py-2">
            <input type="number" min="0" value="${Number(it.harga) || 0}" class="w-24 border rounded px-2 py-1 text-xs text-right" onchange="PosModule.updateCartHarga('${it.id}', this.value)">
          </td>
          <td class="px-2 py-2">
            ${it.jenis === 'barang'
              ? `<input type="number" min="1" value="${it.qty}" class="w-16 border rounded px-2 py-1 text-xs text-right" onchange="PosModule.updateCartQty('${it.id}', this.value)">`
              : `<span class="text-xs text-gray-500">1</span>`}
          </td>
          <td class="px-2 py-2">
            <div class="flex gap-1 items-center">
              <input type="number" min="0" value="${it.diskon || 0}" class="w-16 border rounded px-2 py-1 text-xs text-right" onchange="PosModule.updateCartDiskon('${it.id}', this.value)">
              <select class="border rounded text-[10px] px-1 py-1" onchange="PosModule.updateCartDiskon('${it.id}', ${it.diskon || 0}, this.value)">
                <option value="nominal" ${it.diskonTipe !== 'persen' ? 'selected' : ''}>Rp</option>
                <option value="persen" ${it.diskonTipe === 'persen' ? 'selected' : ''}>%</option>
              </select>
            </div>
          </td>
          <td class="px-2 py-2 text-right font-semibold">${this.formatRp(it.total)}</td>
          <td class="px-2 py-2 text-center">
            <button type="button" onclick="PosModule.removeCartItem('${it.id}')" class="text-danger-500 text-xs" title="Hapus"><i class="fas fa-times"></i></button>
          </td>
        </tr>`;
      }).join('');
      box.innerHTML = t.lines.length ? `
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="text-[10px] uppercase text-gray-500 bg-gray-50">
              <tr>
                <th class="px-2 py-2 text-left">Nama Produk</th>
                <th class="px-2 py-2 text-left">Harga</th>
                <th class="px-2 py-2 text-left">Banyak</th>
                <th class="px-2 py-2 text-left">Diskon</th>
                <th class="px-2 py-2 text-right">Total</th>
                <th class="px-2 py-2"></th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      ` : '<p class="text-sm text-gray-400 py-4 text-center">Keranjang kosong</p>';
    }
    if (sum) {
      sum.innerHTML = `
        <div class="flex justify-between"><span>Subtotal</span><span>${this.formatRp(t.subtotal)}</span></div>
        <div class="flex justify-between text-amber-700"><span>Diskon transaksi</span><span>- ${this.formatRp(t.potongTrx)}</span></div>
        <div class="flex justify-between text-sky-700"><span>Voucher</span><span>- ${this.formatRp(t.voucherNilai)}</span></div>
        <div class="flex justify-between font-bold text-base pt-1 border-t"><span>Total</span><span>${this.formatRp(t.total)}</span></div>
      `;
    }
    if (totalEl) totalEl.textContent = this.formatRp(t.total);
  },

  async render(container) {
    await this.ensureData();
    const plans = this.getPlans();
    const kasAkun = this.getKasAccounts();
    const branches = this.getBranches();
    const user = DB.currentUser || {};
    const defaultBranch = (this._editMeta && this._editMeta.branch_id)
      || user.branch_id
      || (branches.find(b => !b.is_hq) || branches[0] || {}).id
      || '';
    const recent = (DB.get('posTransaksi') || [])
      .slice()
      .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .slice(0, this.recentLimit);

    const planCards = plans.map(p => `
      <button type="button" onclick="PosModule.pickPlan('${p.id}')"
        class="pos-plan text-left p-3 rounded-xl border-2 border-gray-200 hover:border-primary-500 hover:bg-primary-50 transition ${this.selectedPlan && this.selectedPlan.id === p.id ? 'border-primary-600 bg-primary-50 ring-2 ring-primary-200' : ''}"
        data-plan-id="${p.id}">
        <div class="text-xs font-semibold text-primary-700 uppercase">${this.esc(p.tipe || '')}</div>
        <div class="font-bold text-gray-800 mt-0.5">${this.esc(p.nama)}</div>
        <div class="text-sm text-gray-500 mt-1">${p.durasiHari || 0} hari${p.jumlahKunjungan != null ? ' · ' + p.jumlahKunjungan + 'x' : ' · unlimited'}</div>
        <div class="text-lg font-bold text-primary-700 mt-2">${this.formatRp(p.harga)}</div>
      </button>
    `).join('') || '<p class="text-sm text-gray-400 col-span-full">Belum ada paket. Tambah di Master → Paket Membership.</p>';

    const recentRows = recent.map(t => `
      <tr class="border-b border-gray-50 text-sm">
        <td class="px-2 py-1.5 font-mono text-xs">${this.esc(t.noTransaksi)}</td>
        <td class="px-2 py-1.5">${this.esc(t.namaMember)}${t.closingCoachNama ? `<div class="text-[10px] text-violet-600"><i class="fas fa-user-tie"></i> ${this.esc(t.closingCoachNama)}</div>` : ''}</td>
        <td class="px-2 py-1.5">${this.esc(t.planNama)}</td>
        <td class="px-2 py-1.5 text-right font-medium">${this.formatRp(t.harga)}</td>
        <td class="px-2 py-1.5 text-xs text-gray-500">${this.esc(t.tipe === 'membership_renew' ? 'Perpanjang' : t.tipe === 'merchandise' ? 'Barang' : t.tipe === 'mixed' ? 'Campur' : 'Baru')}</td>
      </tr>
    `).join('') || '<tr><td colspan="5" class="text-center text-gray-400 py-4 text-sm">Belum ada transaksi POS</td></tr>';

    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2"><i class="fas fa-cash-register text-primary-600"></i> ${this.editingId ? 'Ubah Transaksi POS' : 'POS Cabang'}</h2>
            <p class="text-sm text-gray-500">${this.editingId ? 'Mengubah ' + this.esc(this._editMeta?.noTransaksi || '') + ' · tampilan sama dengan kasir' : 'Membership + barang dalam satu transaksi · diskon & voucher'}</p>
          </div>
          <div class="flex gap-2">
            <button type="button" onclick="PosModule.setMode('new')" id="pos-mode-new"
              class="px-3 py-1.5 rounded-lg text-sm font-medium ${this.mode==='new'?'bg-primary-600 text-white':'bg-gray-100 text-gray-700'}">Member Baru</button>
            <button type="button" onclick="PosModule.setMode('renew')" id="pos-mode-renew"
              class="px-3 py-1.5 rounded-lg text-sm font-medium ${this.mode==='renew'?'bg-primary-600 text-white':'bg-gray-100 text-gray-700'}">Perpanjang</button>
            ${this.editingId ? `<button type="button" onclick="PosModule.cancelEdit()" class="px-3 py-1.5 rounded-lg text-sm bg-gray-200 text-gray-700">Batal Ubah</button>` : ''}
          </div>
        </div>

        <div class="grid lg:grid-cols-3 gap-4">
          <!-- Kiri: member + paket -->
          <div class="lg:col-span-2 space-y-4">
            <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
              <h3 class="font-semibold text-gray-800 mb-3"><i class="fas fa-user mr-1 text-primary-600"></i>
                ${this.mode === 'renew' ? 'Cari Member (Perpanjang)' : 'Data Member Baru'}</h3>
              <div id="pos-member-panel">${this.mode === 'renew' ? this.renderRenewSearch() : this.renderNewMemberForm(defaultBranch, branches)}</div>
            </div>

            <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
              <div class="flex items-center justify-between mb-1">
                <h3 class="font-semibold text-gray-800"><i class="fas fa-tags mr-1 text-primary-600"></i> Membership</h3>
                <button type="button" onclick="PosModule.openPlanPicker()" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-1.5">
                  <i class="fas fa-plus"></i> Pilih Paket
                </button>
              </div>
              <p class="text-xs text-gray-400">Klik untuk membuka daftar paket</p>
            </div>

            <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
              <div class="flex items-center justify-between mb-1">
                <h3 class="font-semibold text-gray-800"><i class="fas fa-box mr-1 text-primary-600"></i> Barang</h3>
                <button type="button" onclick="PosModule.openProductPicker()" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-1.5">
                  <i class="fas fa-plus"></i> Tambah Barang
                </button>
              </div>
              <p class="text-xs text-gray-400">Klik untuk membuka daftar produk</p>
            </div>

            <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
              <h3 class="font-semibold text-gray-800 mb-2"><i class="fas fa-shopping-cart mr-1 text-primary-600"></i> Keranjang</h3>
              <div id="pos-cart-box"></div>
            </div>
          </div>

          <!-- Kanan: checkout -->
          <div class="space-y-4">
            <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sticky top-2">
              <h3 class="font-semibold text-gray-800 mb-3"><i class="fas fa-receipt mr-1 text-primary-600"></i> Pembayaran</h3>
              <div id="pos-checkout-summary" class="text-sm text-gray-600 mb-3 space-y-1">
                <p class="text-gray-400">Keranjang kosong</p>
              </div>
              <div class="space-y-3">
                <div class="grid grid-cols-3 gap-2">
                  <div class="col-span-2">
                    <label class="block text-xs font-medium text-gray-600 mb-1">Diskon transaksi</label>
                    <input type="number" id="pos-diskon-trx" min="0" value="0" class="w-full border rounded-lg px-3 py-2 text-sm" oninput="PosModule.setDiskonTransaksi(this.value)">
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-gray-600 mb-1">Tipe</label>
                    <select id="pos-diskon-tipe" class="w-full border rounded-lg px-2 py-2 text-sm" onchange="PosModule.setDiskonTransaksi(document.getElementById('pos-diskon-trx').value, this.value)">
                      <option value="nominal">Rp</option>
                      <option value="persen">%</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-medium text-gray-600 mb-1">Kode Voucher</label>
                  <div class="flex gap-2">
                    <input type="text" id="pos-voucher" class="flex-1 border rounded-lg px-3 py-2 text-sm uppercase" placeholder="KODE">
                    <button type="button" onclick="PosModule.applyVoucherCode(document.getElementById('pos-voucher').value)" class="px-3 py-2 bg-sky-600 text-white rounded-lg text-sm">Cek</button>
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-medium text-gray-600 mb-1">Tanggal</label>
                  <input type="date" id="pos-tanggal" value="${this.esc(this._editMeta?.tanggal || this.today())}" class="w-full border rounded-lg px-3 py-2 text-sm">
                </div>
                <div>
                  <label class="block text-xs font-medium text-gray-600 mb-1">Cabang</label>
                  <select id="pos-branch" class="w-full border rounded-lg px-3 py-2 text-sm" onchange="PosModule.applyPaymentMethodAccount()">
                    ${branches.map(b => `<option value="${this.esc(b.id)}" ${b.id===defaultBranch?'selected':''}>${this.esc(b.kode)} — ${this.esc(b.nama)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-medium text-gray-600 mb-1">Metode Bayar</label>
                  <select id="pos-metode" class="w-full border rounded-lg px-3 py-2 text-sm" onchange="PosModule.applyPaymentMethodAccount()">
                    ${['tunai','transfer','qris'].map(m => {
                      const labels = { tunai: 'Tunai', transfer: 'Transfer Bank', qris: 'QRIS' };
                      const cur = String(this._editMeta?.metodeBayar || 'tunai').toLowerCase();
                      const sel = cur === m || cur === labels[m].toLowerCase() ? 'selected' : '';
                      return `<option value="${m}" ${sel}>${labels[m]}</option>`;
                    }).join('')}
                  </select>
                  <p class="text-[10px] text-gray-400 mt-0.5">Akun COA mengikuti pengaturan metode bayar</p>
                </div>
                <div>
                  <label class="block text-xs font-medium text-gray-600 mb-1">Akun Kas / Bank *</label>
                  <select id="pos-akun-kas" class="w-full border rounded-lg px-3 py-2 text-sm">
                    <option value="">— Pilih —</option>
                    ${kasAkun.map(a => {
                      const eid = this._editMeta?.akunKasId;
                      const eno = this._editMeta?.noAkunKas;
                      const sel = (eid && String(a.id) === String(eid)) || (eno && String(a.noAkun) === String(eno)) ? 'selected' : '';
                      return `<option value="${a.id}" ${sel}>${this.esc(a.noAkun)} — ${this.esc(a.namaAkun)}</option>`;
                    }).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-medium text-gray-600 mb-1">Coach closing <span class="text-gray-400 font-normal">(opsional)</span></label>
                  <select id="pos-closing-coach" class="w-full border rounded-lg px-3 py-2 text-sm">
                    <option value="">— Tidak ada —</option>
                    ${this.getCoaches().map(c => {
                      const sel = this._editMeta?.closingCoach_id && String(c.id) === String(this._editMeta.closingCoach_id) ? 'selected' : '';
                      return `<option value="${this.esc(c.id)}" ${sel}>${this.esc(c.nama)}</option>`;
                    }).join('')}
                  </select>
                  <p class="text-[10px] text-gray-400 mt-0.5">Pilih coach yang melakukan closing (opsional)</p>
                </div>
                <div>
                  <label class="block text-xs font-medium text-gray-600 mb-1">Keterangan</label>
                  <input type="text" id="pos-ket" value="${this.esc(this._editMeta?.keterangan || '')}" class="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Opsional">
                </div>
                <div class="pt-2 border-t">
                  <div class="flex justify-between items-center mb-3">
                    <span class="text-sm text-gray-500">Total</span>
                    <span class="text-2xl font-bold text-primary-700" id="pos-total">${this.formatRp(0)}</span>
                  </div>
                  <button type="button" id="pos-btn-bayar" onclick="PosModule.checkout()"
                    class="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 shadow-sm">
                    <i class="fas fa-check-circle"></i> Bayar & Simpan
                  </button>
                </div>
              </div>
            </div>

            <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
              <div class="flex items-center justify-between mb-2">
                <h3 class="font-semibold text-gray-800 text-sm">Transaksi Terakhir</h3>
                <button type="button" onclick="PosModule.showAllTransactions()" class="text-xs text-primary-600 hover:underline">Lihat semua</button>
              </div>
              <div class="overflow-x-auto max-h-48">
                <table class="w-full text-left">
                  <thead class="text-xs text-gray-500"><tr>
                    <th class="px-2 py-1">No</th><th class="px-2 py-1">Member</th><th class="px-2 py-1">Paket</th>
                    <th class="px-2 py-1 text-right">Nilai</th><th class="px-2 py-1">Tipe</th>
                  </tr></thead>
                  <tbody>${recentRows}</tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    this.applyEditFormValues();
    if (typeof this.refreshCartUI === 'function') this.refreshCartUI();
    else if (typeof this.refreshSummary === 'function') this.refreshSummary();
    // Auto pilih COA dari mapping (jangan override jika mode edit sudah punya akun)
    if (!this.editingId || !this._editMeta?.akunKasId) {
      this.applyPaymentMethodAccount();
    }
  },

  /** Isi field form dari state edit (nama, diskon, voucher, dll.) */
  applyEditFormValues() {
    const meta = this._editMeta || {};
    // Diskon transaksi
    const dEl = document.getElementById('pos-diskon-trx');
    if (dEl) dEl.value = this.diskonTransaksi || 0;
    const dtEl = document.getElementById('pos-diskon-tipe');
    if (dtEl) dtEl.value = this.diskonTransaksiTipe || 'nominal';
    const vEl = document.getElementById('pos-voucher');
    if (vEl && this.appliedVoucher) vEl.value = this.appliedVoucher.kode || '';

    // Member baru (mode new)
    if (this.mode === 'new' && meta.namaMember) {
      const n = document.getElementById('pos-nama');
      if (n) n.value = meta.namaMember;
      const tel = document.getElementById('pos-telepon');
      if (tel) tel.value = meta.memberTelepon || '';
      const em = document.getElementById('pos-email');
      if (em) em.value = meta.memberEmail || '';
      const g = document.getElementById('pos-gender');
      if (g && meta.gender) g.value = meta.gender;
    }

    // Pastikan akun kas terpilih (fallback by noAkun jika id beda)
    const kasSel = document.getElementById('pos-akun-kas');
    if (kasSel && meta.akunKasId) {
      const ok = [...kasSel.options].some(o => o.value && String(o.value) === String(meta.akunKasId));
      if (ok) kasSel.value = String(meta.akunKasId);
      else if (meta.noAkunKas) {
        const akun = (DB.get('akun') || []).find(a => String(a.noAkun) === String(meta.noAkunKas));
        if (akun) {
          // option mungkin belum ada di filter kas — tambahkan
          if (![...kasSel.options].some(o => String(o.value) === String(akun.id))) {
            const opt = document.createElement('option');
            opt.value = akun.id;
            opt.textContent = `${akun.noAkun} — ${akun.namaAkun}`;
            kasSel.appendChild(opt);
          }
          kasSel.value = String(akun.id);
        }
      }
    } else if (kasSel && meta.namaAkunKas && !kasSel.value) {
      const akun = (DB.get('akun') || []).find(a => String(a.namaAkun) === String(meta.namaAkunKas));
      if (akun) {
        if (![...kasSel.options].some(o => String(o.value) === String(akun.id))) {
          const opt = document.createElement('option');
          opt.value = akun.id;
          opt.textContent = `${akun.noAkun} — ${akun.namaAkun}`;
          kasSel.appendChild(opt);
        }
        kasSel.value = String(akun.id);
      }
    }

    // Tombol bayar label saat edit
    const btn = document.getElementById('pos-btn-bayar');
    if (btn && this.editingId) {
      btn.innerHTML = '<i class="fas fa-save"></i> Simpan Perubahan';
    }
  },

  renderNewMemberForm(defaultBranch, branches) {
    const meta = this._editMeta || {};
    return `
      <div class="grid sm:grid-cols-2 gap-3" id="pos-new-member-fields">
        <div>
          <label class="block text-xs font-medium text-gray-600 mb-1">Nama *</label>
          <input id="pos-nama" class="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Nama lengkap" value="${this.esc(meta.namaMember || '')}" oninput="PosModule.refreshSummary()">
        </div>
        <div>
          <label class="block text-xs font-medium text-gray-600 mb-1">Telepon / WA</label>
          <input id="pos-telepon" class="w-full border rounded-lg px-3 py-2 text-sm" placeholder="08…" value="${this.esc(meta.memberTelepon || '')}">
        </div>
        <div>
          <label class="block text-xs font-medium text-gray-600 mb-1">Email</label>
          <input id="pos-email" type="email" class="w-full border rounded-lg px-3 py-2 text-sm" value="${this.esc(meta.memberEmail || '')}">
        </div>
        <div>
          <label class="block text-xs font-medium text-gray-600 mb-1">Gender</label>
          <select id="pos-gender" class="w-full border rounded-lg px-3 py-2 text-sm">
            <option value="">—</option>
            <option value="P" ${meta.gender === 'P' ? 'selected' : ''}>Perempuan</option>
            <option value="L" ${meta.gender === 'L' ? 'selected' : ''}>Laki-laki</option>
          </select>
        </div>
      </div>
      <p class="text-xs text-gray-400 mt-2">${this.editingId ? 'Mengubah data member pada transaksi ini.' : 'No. member akan digenerate otomatis saat pembayaran.'}</p>`;
  },

  renderRenewSearch() {
    const m = this.selectedMember;
    return `
      <div class="relative">
        <input id="pos-member-q" type="text" class="w-full border rounded-lg px-3 py-2 text-sm pl-9"
          placeholder="Ketik nama / no member / telepon…" oninput="PosModule.searchMember(this.value)"
          value="${m ? this.esc(m.nama) : ''}">
        <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm"></i>
        <div id="pos-member-results" class="absolute z-20 left-0 right-0 mt-1 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto hidden"></div>
      </div>
      <div id="pos-selected-member" class="mt-3">${m ? this.renderSelectedMemberCard(m) : '<p class="text-sm text-gray-400">Belum ada member dipilih</p>'}</div>`;
  },

  renderSelectedMemberCard(m) {
    const st = (typeof MemberModule !== 'undefined' && MemberModule.computeStatus)
      ? MemberModule.computeStatus(m) : (m.status || 'aktif');
    return `
      <div class="flex items-start justify-between gap-2 p-3 bg-primary-50 border border-primary-100 rounded-lg">
        <div>
          <div class="font-semibold text-gray-800">${this.esc(m.nama)} <span class="font-mono text-xs text-primary-700">${this.esc(m.noMember)}</span></div>
          <div class="text-xs text-gray-600 mt-0.5">${this.esc(m.telepon || '')} · ${this.esc(m.planNama || '—')}</div>
          <div class="text-xs text-gray-500">${this.formatDate(m.tglMulai)} – ${this.formatDate(m.tglBerakhir)} · ${this.esc(st)}</div>
        </div>
        <button type="button" onclick="PosModule.clearMember()" class="text-gray-400 hover:text-red-500 text-sm"><i class="fas fa-times"></i></button>
      </div>`;
  },

  setMode(mode) {
    this.mode = mode;
    this.selectedMember = null;
    this.selectedPlan = null;
    App.navigate('pos');
  },

  searchMember(q) {
    const box = document.getElementById('pos-member-results');
    if (!box) return;
    q = (q || '').trim().toLowerCase();
    if (q.length < 1) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    const hits = this.getMembers().filter(m =>
      [m.noMember, m.nama, m.telepon, m.email].filter(Boolean).some(v => String(v).toLowerCase().includes(q))
    ).slice(0, 12);
    if (!hits.length) {
      box.innerHTML = '<div class="px-3 py-2 text-sm text-gray-400">Tidak ditemukan</div>';
      box.classList.remove('hidden');
      return;
    }
    box.innerHTML = hits.map(m => `
      <button type="button" class="w-full text-left px-3 py-2 hover:bg-primary-50 text-sm border-b border-gray-50"
        onclick='PosModule.selectMember(${JSON.stringify(String(m.id))})'>
        <span class="font-medium">${this.esc(m.nama)}</span>
        <span class="text-xs text-gray-500 font-mono ml-1">${this.esc(m.noMember)}</span>
        <div class="text-xs text-gray-400">${this.esc(m.telepon || '')} · ${this.esc(m.planNama || '')}</div>
      </button>`).join('');
    box.classList.remove('hidden');
  },

  selectMember(id) {
    const m = this.getMembers().find(x => String(x.id) === String(id));
    this.selectedMember = m || null;
    const box = document.getElementById('pos-member-results');
    if (box) box.classList.add('hidden');
    const panel = document.getElementById('pos-selected-member');
    if (panel && m) panel.innerHTML = this.renderSelectedMemberCard(m);
    const q = document.getElementById('pos-member-q');
    if (q && m) q.value = m.nama;
    this.refreshSummary();
  },

  clearMember() {
    this.selectedMember = null;
    const panel = document.getElementById('pos-selected-member');
    if (panel) panel.innerHTML = '<p class="text-sm text-gray-400">Belum ada member dipilih</p>';
    const q = document.getElementById('pos-member-q');
    if (q) q.value = '';
    this.refreshSummary();
  },

  pickPlan(id) {
    this.addMembershipToCart(id, this.mode);
    document.querySelectorAll('.pos-plan').forEach(el => {
      const on = el.getAttribute('data-plan-id') === id;
      el.classList.toggle('border-primary-600', on);
      el.classList.toggle('bg-primary-50', on);
      el.classList.toggle('ring-2', on);
      el.classList.toggle('ring-primary-200', on);
    });
  },

  refreshSummary() {
    this.refreshCartUI();
  },

  cancelEdit() {
    this.editingId = null;
    this._editMeta = null;
    this.cart = [];
    this.appliedVoucher = null;
    this.diskonTransaksi = 0;
    this.selectedMember = null;
    this.selectedPlan = null;
    App.navigate('pos-transaksi');
  },

  async checkout() {
    if (!this.cart.length) return Utils.showToast('Keranjang kosong', 'error');
    const totals = this.calcTotals();
    const memItems = this.cart.filter(it => it.jenis === 'membership');
    const memItem = memItems[0] || null;
    const barangItems = this.cart.filter(it => it.jenis === 'barang');

    const tanggal = document.getElementById('pos-tanggal')?.value || this.today();
    const branchId = document.getElementById('pos-branch')?.value || null;
    const branch = this.getBranches().find(b => b.id === branchId);
    const metode = document.getElementById('pos-metode')?.value || 'tunai';
    const akunKasId = document.getElementById('pos-akun-kas')?.value;
    const ket = document.getElementById('pos-ket')?.value || '';
    const akunKas = (DB.get('akun') || []).find(a => String(a.id) === String(akunKasId));
    const akunPendapatan = this.getPendapatanAccount();
    const akunPersediaan = (DB.get('akun') || []).find(a => String(a.noAkun || '') === '1-1300');
    const akunHPP = (DB.get('akun') || []).find(a => String(a.noAkun || '') === '5-1000');

    if (!akunKasId || !akunKas) return Utils.showToast('Pilih akun Kas/Bank', 'error');
    if (!akunPendapatan) return Utils.showToast('Akun pendapatan 4-1000 tidak ditemukan', 'error');
    if (barangItems.length && (!akunPersediaan || !akunHPP)) {
      return Utils.showToast('Akun Persediaan (1-1300) atau HPP (5-1000) tidak ditemukan', 'error');
    }

    // Validasi stok barang (cabang login)
    if (barangItems.length) {
      for (const it of barangItems) {
        const st = this.branchStock(it.produkId);
        if ((Number(it.qty) || 0) > (Number(st.saldo) || 0)) {
          return Utils.showToast(`Stok cabang kurang: ${it.namaProduk} tersedia ${st.saldo || 0}`, 'error');
        }
      }
    }

    let member = this.selectedMember;
    let memberPayload = null;
    const now = new Date().toISOString();
    let tglMulai = tanggal, tglBerakhir = tanggal, sisaKunjungan = null;

    if (memItem) {
      const plan = this.getPlans().find(p => String(p.id) === String(memItem.planId)) || memItem;
      tglMulai = tanggal;
      tglBerakhir = this.computeEndDate(tglMulai, memItem.durasiHari || plan.durasiHari);
      sisaKunjungan = memItem.jumlahKunjungan != null ? Number(memItem.jumlahKunjungan) : null;
      if (this.mode === 'renew' || memItem.mode === 'renew') {
        if (!member) return Utils.showToast('Pilih member yang akan diperpanjang', 'error');
        // WAJIB sertakan identitas — saveRecord di server menimpa seluruh record
        memberPayload = {
          id: String(member.id),
          noMember: member.noMember || '',
          nama: member.nama || this._editMeta?.namaMember || '',
          telepon: member.telepon || '',
          email: member.email || '',
          gender: member.gender || '',
          plan_id: memItem.planId, planNama: memItem.planNama, planKode: memItem.planKode,
          tglMulai, tglBerakhir, sisaKunjungan, status: 'aktif',
          branch_id: branchId || member.branch_id,
          branchNama: branch ? branch.nama : (member.branchNama || ''),
          created_at: member.created_at || now,
          updated_at: now
        };
        if (!memberPayload.nama) {
          return Utils.showToast('Nama member kosong. Pilih ulang member.', 'error');
        }
      } else {
        const nama = (document.getElementById('pos-nama')?.value || '').trim();
        if (!nama) return Utils.showToast('Nama member wajib diisi', 'error');
        memberPayload = {
          noMember: this.nextMemberNo(), nama,
          telepon: (document.getElementById('pos-telepon')?.value || '').trim(),
          email: (document.getElementById('pos-email')?.value || '').trim(),
          gender: document.getElementById('pos-gender')?.value || '',
          branch_id: branchId, branchNama: branch ? branch.nama : '',
          plan_id: memItem.planId, planNama: memItem.planNama, planKode: memItem.planKode,
          tglMulai, tglBerakhir, sisaKunjungan, status: 'aktif',
          created_at: now, updated_at: now
        };
      }
    }

    const harga = totals.total;
    const editing = this.editingId ? this.getPosById(this.editingId) : null;
    let noTransaksi = editing ? editing.noTransaksi : await this.nextPosNo(tanggal, branchId);
    const user = DB.currentUser || {};

    const closingCoachId = document.getElementById('pos-closing-coach')?.value || '';
    let closingCoachNama = '', komisiClosing = 0, persenKomisiClosing = 0;
    if (closingCoachId) {
      const cc = this.getCoaches().find(c => String(c.id) === String(closingCoachId));
      if (cc) {
        closingCoachNama = cc.nama || '';
        persenKomisiClosing = Number(cc.persenKomisiClosing) || 0;
        komisiClosing = Math.round(harga * persenKomisiClosing / 100);
      }
    }

    const tipe = memItem && barangItems.length ? 'mixed'
      : memItem ? (memItem.mode === 'renew' || this.mode === 'renew' ? 'membership_renew' : 'membership_new')
      : 'merchandise';

    const posItem = {
      id: editing ? editing.id : (this.editingId || undefined),
      noTransaksi, tanggal, branch_id: branchId || editing?.branch_id,
      branchNama: branch ? branch.nama : '',
      tipe,
      items: totals.lines,
      subtotal: totals.subtotal,
      diskonTransaksi: totals.potongTrx,
      voucherKode: this.appliedVoucher ? this.appliedVoucher.kode : null,
      voucherId: this.appliedVoucher ? this.appliedVoucher.id : null,
      voucherNilai: totals.voucherNilai,
      member_id: member ? member.id : (memberPayload ? memberPayload.id : null),
      noMember: (member && member.noMember) || (memberPayload && memberPayload.noMember) || (this._editMeta && this._editMeta.noMember) || '',
      namaMember: (member && member.nama) || (memberPayload && memberPayload.nama) || (this._editMeta && this._editMeta.namaMember) || (document.getElementById('pos-nama')?.value || '').trim() || 'Walk-in',
      plan_id: memItem ? memItem.planId : null,
      planNama: memItems.length ? memItems.map(b => b.planNama).join(', ') : (barangItems.length ? barangItems.map(b => b.namaProduk).join(', ') : ''),
      harga,
      metodeBayar: metode,
      akunKasId: akunKas.id, noAkunKas: akunKas.noAkun, namaAkunKas: akunKas.namaAkun,
      tglMulai, tglBerakhir, sisaKunjungan,
      closingCoach_id: closingCoachId || null,
      closingCoachNama: closingCoachNama || null,
      persenKomisiClosing, komisiClosing,
      memberEmail: member ? (member.email || '') : (memberPayload ? memberPayload.email : ''),
      keterangan: ket || `POS ${tipe}`,
      created_by: user.username || user.name || 'kasir',
      created_at: now, updated_at: now
    };

    // Jurnal
    const jurnalEntries = [
      { akunId: akunKas.id, noAkun: akunKas.noAkun, namaAkun: akunKas.namaAkun, debit: harga, kredit: 0 },
      { akunId: akunPendapatan.id, noAkun: akunPendapatan.noAkun, namaAkun: akunPendapatan.namaAkun, debit: 0, kredit: harga }
    ];
    const hppLines = [];
    barangItems.forEach(it => {
      let cost = Number(it.hpp) || 0;
      if (!(cost > 0)) {
        const prod = (DB.get('produk') || []).find(p => String(p.id) === String(it.produkId));
        cost = Number(prod?.hargaBeli) || 0;
      }
      if (!(cost > 0) && typeof Utils.getLastPurchasePrice === 'function') {
        cost = Number(Utils.getLastPurchasePrice(it.produkId)) || 0;
      }
      const qty = Number(it.qty) || 1;
      hppLines.push({ ...it, hpp: cost, qty });
    });
    const totalHPP = hppLines.reduce((s, it) => s + (Number(it.hpp) || 0) * (Number(it.qty) || 1), 0);
    if (hppLines.length && akunHPP && akunPersediaan) {
      jurnalEntries.push(
        { akunId: akunHPP.id, noAkun: akunHPP.noAkun, namaAkun: akunHPP.namaAkun, debit: totalHPP, kredit: 0 },
        { akunId: akunPersediaan.id, noAkun: akunPersediaan.noAkun, namaAkun: akunPersediaan.namaAkun, debit: 0, kredit: totalHPP }
      );
    }
    posItem.items = totals.lines.map(it => {
      if (it.jenis !== 'barang') return it;
      const h = hppLines.find(x => String(x.produkId) === String(it.produkId));
      return { ...it, jenis: 'barang', qty: Number(it.qty) || 1, hpp: h ? h.hpp : (it.hpp || 0) };
    });

    const btn = document.getElementById('pos-btn-bayar');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menyimpan…'; }

    // Mode ubah: pertahankan id. Mode baru: pastikan id unik (jangan reuse 1,2,3)
    if (this.editingId) {
      if (!posItem.id) posItem.id = this.editingId;
    } else {
      // Hapus id lama jika ada, biar saveTxAsync / nextId membuat id baru aman
      delete posItem.id;
      if (typeof DB.nextId === 'function') {
        posItem.id = DB.nextId('posTransaksi');
      } else {
        posItem.id = 'pos' + Date.now();
      }
    }

    try {
      // Siapkan member di memori SAJA — simpan ke DB setelah POS+jurnal sukses
      let pendingMember = null;
      if (memItem && memberPayload) {
        if ((this.mode === 'renew' || memItem.mode === 'renew') && member && member.id) {
          pendingMember = {
            ...member,
            ...memberPayload,
            id: String(member.id),
            nama: memberPayload.nama || member.nama || posItem.namaMember || '',
            noMember: memberPayload.noMember || member.noMember || posItem.noMember || '',
            telepon: memberPayload.telepon || member.telepon || '',
            email: memberPayload.email || member.email || ''
          };
          if (!pendingMember.nama) throw new Error('Nama member kosong — tidak bisa menyimpan.');
        } else {
          if (!memberPayload.id) memberPayload.id = DB.nextId('member');
          pendingMember = { ...memberPayload };
          if (!pendingMember.nama) pendingMember.nama = posItem.namaMember || memberPayload.nama;
        }
        const baseMember = (member && member.id)
          ? ((DB.get('member') || []).find(x => String(x.id) === String(member.id)) || member)
          : null;
        const kept = (this.mode === 'renew' || (memItem && memItem.mode === 'renew')) && baseMember
          ? MemberModule.paketList(baseMember).filter(p => String(p.pos_id || '') !== String(posItem.id))
          : [];
        const added = memItems.map((it, i) => {
          const plan = this.getPlans().find(p => String(p.id) === String(it.planId)) || it;
          const raw = it.jumlahKunjungan != null && it.jumlahKunjungan !== '' ? Number(it.jumlahKunjungan) : (plan.jumlahKunjungan != null ? Number(plan.jumlahKunjungan) : null);
          const unlimited = raw == null || Number.isNaN(raw);
          return {
            id: 'mp-' + Date.now() + '-' + i,
            pos_id: posItem.id,
            plan_id: it.planId,
            planNama: it.planNama,
            planKode: it.planKode || plan.kode || '',
            jenisKelas: it.jenisKelas || plan.jenisKelas || '',
            sesi: unlimited ? null : raw,
            terpakai: 0,
            sisa: unlimited ? null : raw,
            unlimited,
            tglMulai: tanggal,
            tglBerakhir: this.computeEndDate(tanggal, it.durasiHari || plan.durasiHari)
          };
        });
        MemberModule.applyPaket(pendingMember, kept.concat(added));
        posItem.member_id = pendingMember.id;
        posItem.noMember = pendingMember.noMember || posItem.noMember;
        posItem.namaMember = pendingMember.nama || posItem.namaMember;
      }

      // clientRequestId untuk idempotent retry save-tx
      if (!posItem.clientRequestId) {
        posItem.clientRequestId = 'pos-' + (posItem.id || Date.now()) + '-' + Date.now();
      }

      let savedPos = posItem;
      const savePos = async (item, withJurnal) => {
        if (typeof DB.saveTxAsync !== 'function') { DB.add('posTransaksi', item); return item; }
        const jurnalSpec = withJurnal ? {
          tipe: 'POS',
          noTransaksi: item.noTransaksi,
          tanggal,
          entries: jurnalEntries,
          keterangan: item.keterangan,
          clientRequestId: item.clientRequestId || ''
        } : null;
        const result = await DB.saveTxAsync('posTransaksi', item, jurnalSpec);
        return result.item || item;
      };
      try {
        savedPos = await savePos(posItem, true);
      } catch (err) {
        const msg = String(err.message || err);
        if (!/sudah digunakan|unique|duplicate|bentrok/i.test(msg)) throw err;
        delete posItem.noTransaksi;
        savedPos = await savePos(posItem, false);
        const finalNo = savedPos.noTransaksi;
        if (finalNo && typeof App !== 'undefined' && App.syncJurnal) {
          await App.syncJurnal('POS', finalNo, tanggal, jurnalEntries, posItem.keterangan);
        }
      }

      // Baru setelah pembayaran/jurnal OK: persist member
      if (pendingMember) {
        try {
          if (typeof DB.saveTxAsync === 'function') {
            await DB.saveTxAsync('member', pendingMember, null);
          } else if (member && member.id && typeof DB.updateAsync === 'function') {
            await DB.updateAsync('member', pendingMember.id, pendingMember);
          } else {
            DB.add('member', pendingMember);
          }
          posItem.member_id = pendingMember.id;
          posItem.noMember = pendingMember.noMember;
          posItem.namaMember = pendingMember.nama;
          if (savedPos) {
            savedPos.member_id = pendingMember.id;
            savedPos.noMember = pendingMember.noMember;
            savedPos.namaMember = pendingMember.nama;
          }
        } catch (eMem) {
          console.error('Member gagal disimpan setelah POS lunas', eMem);
          Utils.showToast(
            'Pembayaran POS berhasil, tetapi data member gagal disimpan. Segera lengkapi di Daftar Member. No: ' +
            (savedPos.noTransaksi || posItem.noTransaksi || ''),
            'error'
          );
        }
      }

      // Naikkan terpakai voucher (tidak menggagalkan pembayaran jika gagal izin)
      if (this.appliedVoucher && this.appliedVoucher.id) {
        try {
          const v = DB.find('voucher', this.appliedVoucher.id);
          if (v) {
            const upd = { terpakai: (Number(v.terpakai) || 0) + 1 };
            if (typeof DB.updateAsync === 'function') await DB.updateAsync('voucher', v.id, upd);
            else DB.update('voucher', v.id, upd);
          }
        } catch (eV) {
          console.warn('update voucher terpakai (non-fatal):', eV);
          Utils.showToast('Pembayaran OK, tapi counter voucher gagal di-update. Hubungi admin.', 'error');
        }
      }

      noTransaksi = savedPos.noTransaksi || noTransaksi;
      // Pastikan nama member tidak hilang di hasil simpan
      if (!savedPos.namaMember && posItem.namaMember) savedPos.namaMember = posItem.namaMember;
      if (!savedPos.noMember && posItem.noMember) savedPos.noMember = posItem.noMember;
      Utils.showToast(
        editing
          ? `Diperbarui: ${noTransaksi}` + (posItem.namaMember ? ` · ${posItem.namaMember}` : '')
          : `Berhasil: ${noTransaksi} · ${posItem.namaMember || ''} · ${this.formatRp(harga)}`
      );
      this.editingId = null;
      this._editMeta = null;
      this.showSuccessActions(savedPos);
      this.cart = [];
      this.appliedVoucher = null;
      this.diskonTransaksi = 0;
      this.selectedMember = null;
      this.selectedPlan = null;
      if (typeof this.refreshCartUI === 'function') this.refreshCartUI();
      App.navigate('pos');
    } catch (err) {
      console.error(err);
      Utils.showToast(err.message || 'Gagal menyimpan transaksi POS', 'error');
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check-circle"></i> Bayar & Simpan'; }
    }
  },


  async renderTransactionPage(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    if (typeof DB !== 'undefined' && DB._collectionFetchedAt) {
      DB._collectionFetchedAt.posTransaksi = 0;
    }
    await this.ensureData();
    if (typeof DB.ensureCollections === 'function') {
      try { await DB.ensureCollections(['jurnal'], { limit: 300, maxAgeMs: 30_000 }); } catch (_) {}
    }

    const f = this.listFilters || { q: '', from: '', to: '', branch: '', tipe: '', sort: 'tanggal_desc' };
    const loadInfo = await this.loadAllPosTransactions({ filters: { q: f.q, from: f.from, to: f.to } });
    let list = (loadInfo.items || []).slice();
    const user = DB.currentUser || {};
    const isBranchOnly = user.branch_id && !user.isHq && user.role !== 'admin' && !(user.permissions || []).includes('*');

    // Filter cabang user
    if (isBranchOnly) {
      list = list.filter(tx => !tx.branch_id || String(tx.branch_id) === String(user.branch_id));
    }
    // Filter cabang manual (admin)
    if (f.branch) {
      if (f.branch === 'HQ') list = list.filter(tx => !tx.branch_id || tx.branchKode === 'HQ' || tx.branchNama === 'HQ');
      else list = list.filter(tx => String(tx.branch_id) === String(f.branch));
    }
    // Filter tipe
    if (f.tipe) {
      list = list.filter(tx => String(tx.tipe || '') === f.tipe);
    }
    // Client search tambahan
    if (f.q) {
      const qq = f.q.toLowerCase();
      list = list.filter(tx =>
        [tx.noTransaksi, tx.namaMember, tx.noMember, tx.planNama, tx.keterangan]
          .filter(Boolean).some(v => String(v).toLowerCase().includes(qq))
      );
    }
    // Client date filter (jika server tidak filter)
    if (f.from) list = list.filter(tx => String(tx.tanggal || '') >= f.from);
    if (f.to) list = list.filter(tx => String(tx.tanggal || '') <= f.to);

    // Urut
    const sortKey = f.sort || 'tanggal_desc';
    list.sort((a, b) => {
      if (sortKey === 'tanggal_asc') {
        return String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || String(a.noTransaksi || '').localeCompare(String(b.noTransaksi || ''));
      }
      if (sortKey === 'nilai_desc') return (Number(b.harga) || 0) - (Number(a.harga) || 0);
      if (sortKey === 'nilai_asc') return (Number(a.harga) || 0) - (Number(b.harga) || 0);
      if (sortKey === 'no_asc') return String(a.noTransaksi || '').localeCompare(String(b.noTransaksi || ''));
      if (sortKey === 'no_desc') return String(b.noTransaksi || '').localeCompare(String(a.noTransaksi || ''));
      // default tanggal_desc
      return String(b.tanggal || '').localeCompare(String(a.tanggal || '')) ||
        String(b.created_at || '').localeCompare(String(a.created_at || '')) ||
        String(b.noTransaksi || '').localeCompare(String(a.noTransaksi || ''));
    });

    this._posListCount = list.length;
    this._posServerTotal = loadInfo.total;

    const branches = this.getBranches();
    const branchOpts = branches.map(b =>
      `<option value="${this.esc(b.id)}" ${String(f.branch) === String(b.id) ? 'selected' : ''}>${this.esc(b.kode)} — ${this.esc(b.nama)}</option>`
    ).join('');

    const rows = list.map(tx => {
      const locked = this.isPosLocked(tx);
      const j = this.findPosJurnal(tx);
      const jBadge = j
        ? `<span class="text-[10px] px-1.5 py-0.5 rounded ${j.status === 'Posted' || j.status === 'Approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">${this.esc(j.status || 'Draft')}</span>`
        : '<span class="text-[10px] text-gray-400">—</span>';
      const tipeLabel = tx.tipe === 'membership_renew' ? 'Perpanjang' : tx.tipe === 'merchandise' ? 'Barang' : tx.tipe === 'mixed' ? 'Campur' : 'Baru';
      return `
      <tr class="border-b border-gray-50 text-sm hover:bg-gray-50/80">
        <td class="px-3 py-2.5 font-mono text-xs">${this.esc(tx.noTransaksi)}</td>
        <td class="px-3 py-2.5 whitespace-nowrap">${this.formatDate(tx.tanggal)}</td>
        <td class="px-3 py-2.5">${this.esc(tx.namaMember || '—')}<div class="text-xs text-gray-400 font-mono">${this.esc(tx.noMember || '')}</div></td>
        <td class="px-3 py-2.5">${this.esc(tx.planNama || '—')}</td>
        <td class="px-3 py-2.5 text-xs">${this.esc(tx.branchKode || tx.branchNama || '—')}</td>
        <td class="px-3 py-2.5 text-right font-medium">${this.formatRp(tx.harga)}</td>
        <td class="px-3 py-2.5 text-xs">${tipeLabel}</td>
        <td class="px-3 py-2.5">${jBadge}</td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <button type="button" onclick="PosModule.viewTransaction('${this.esc(tx.id)}')" class="text-primary-600 px-1.5" title="Lihat"><i class="fas fa-eye"></i></button>
          ${locked
            ? `<button type="button" disabled class="text-gray-300 px-1.5 cursor-not-allowed" title="Jurnal Posted"><i class="fas fa-edit"></i></button>
               <button type="button" disabled class="text-gray-300 px-1.5 cursor-not-allowed" title="Jurnal Posted"><i class="fas fa-trash"></i></button>`
            : `<button type="button" onclick="PosModule.editTransaction('${this.esc(tx.id)}')" class="text-primary-600 px-1.5" title="Ubah"><i class="fas fa-edit"></i></button>
               <button type="button" onclick="PosModule.deleteTransaction('${this.esc(tx.id)}')" class="text-danger-500 px-1.5" title="Hapus"><i class="fas fa-trash"></i></button>`
          }
        </td>
      </tr>`;
    }).join('') || '<tr><td colspan="9" class="text-center text-gray-400 py-12">Tidak ada transaksi sesuai filter</td></tr>';

    const serverNote = loadInfo.serverOk
      ? `Server: <strong>${loadInfo.total}</strong> record`
      : `<span class="text-amber-600">Server tidak terbaca${loadInfo.error ? ': ' + this.esc(loadInfo.error) : ''} — menampilkan cache lokal</span>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        <div class="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="font-semibold text-gray-800">Transaksi POS</h3>
            <p class="text-xs text-gray-500 mt-0.5">
              Filter: <strong>${list.length}</strong> ditampilkan · ${serverNote}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="App.navigate('pos')" class="px-3 py-1.5 text-sm border border-primary-600 text-primary-700 hover:bg-primary-50 rounded-lg">
              <i class="fas fa-cash-register mr-1"></i> Ke Kasir
            </button>
            <button type="button" onclick="PosModule.resetListFilters()" class="px-3 py-1.5 text-sm border rounded-lg hover:bg-gray-50">Reset</button>
            <button type="button" onclick="App.navigate('pos-transaksi')" class="px-3 py-1.5 text-sm bg-primary-600 hover:bg-primary-700 text-white rounded-lg">
              <i class="fas fa-sync-alt mr-1"></i> Refresh
            </button>
          </div>
        </div>

        <div class="px-4 py-3 border-b bg-gray-50 flex flex-wrap gap-2 items-end">
          <div class="min-w-[140px] flex-1">
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Cari</label>
            <input id="pos-f-q" type="text" value="${this.esc(f.q || '')}" placeholder="No / nama / member…"
              class="w-full border rounded-lg px-2 py-1.5 text-sm" onkeydown="if(event.key==='Enter')PosModule.applyListFilters()">
          </div>
          <div>
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Dari</label>
            <input id="pos-f-from" type="date" value="${this.esc(f.from || '')}" class="border rounded-lg px-2 py-1.5 text-sm">
          </div>
          <div>
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Sampai</label>
            <input id="pos-f-to" type="date" value="${this.esc(f.to || '')}" class="border rounded-lg px-2 py-1.5 text-sm">
          </div>
          ${!isBranchOnly ? `
          <div>
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Cabang</label>
            <select id="pos-f-branch" class="border rounded-lg px-2 py-1.5 text-sm">
              <option value="">Semua</option>
              <option value="HQ" ${f.branch === 'HQ' ? 'selected' : ''}>HQ</option>
              ${branchOpts}
            </select>
          </div>` : ''}
          <div>
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Tipe</label>
            <select id="pos-f-tipe" class="border rounded-lg px-2 py-1.5 text-sm">
              <option value="">Semua</option>
              <option value="membership_new" ${f.tipe === 'membership_new' ? 'selected' : ''}>Member Baru</option>
              <option value="membership_renew" ${f.tipe === 'membership_renew' ? 'selected' : ''}>Perpanjang</option>
              <option value="merchandise" ${f.tipe === 'merchandise' ? 'selected' : ''}>Barang</option>
              <option value="mixed" ${f.tipe === 'mixed' ? 'selected' : ''}>Campur</option>
            </select>
          </div>
          <div>
            <label class="text-[10px] uppercase text-gray-500 block mb-0.5">Urut</label>
            <select id="pos-f-sort" class="border rounded-lg px-2 py-1.5 text-sm">
              <option value="tanggal_desc" ${sortKey === 'tanggal_desc' ? 'selected' : ''}>Tanggal terbaru</option>
              <option value="tanggal_asc" ${sortKey === 'tanggal_asc' ? 'selected' : ''}>Tanggal terlama</option>
              <option value="nilai_desc" ${sortKey === 'nilai_desc' ? 'selected' : ''}>Nilai terbesar</option>
              <option value="nilai_asc" ${sortKey === 'nilai_asc' ? 'selected' : ''}>Nilai terkecil</option>
              <option value="no_desc" ${sortKey === 'no_desc' ? 'selected' : ''}>No. POS ↓</option>
              <option value="no_asc" ${sortKey === 'no_asc' ? 'selected' : ''}>No. POS ↑</option>
            </select>
          </div>
          <button type="button" onclick="PosModule.applyListFilters()" class="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-sm">
            <i class="fas fa-filter mr-1"></i> Terapkan
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left min-w-[800px]">
            <thead class="text-xs uppercase text-gray-500 bg-gray-50 border-b">
              <tr>
                <th class="px-3 py-3">No. POS</th>
                <th class="px-3 py-3">Tanggal</th>
                <th class="px-3 py-3">Member</th>
                <th class="px-3 py-3">Paket</th>
                <th class="px-3 py-3">Cabang</th>
                <th class="px-3 py-3 text-right">Nilai</th>
                <th class="px-3 py-3">Tipe</th>
                <th class="px-3 py-3">Jurnal</th>
                <th class="px-3 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  },

  applyListFilters() {
    this.listFilters = {
      q: (document.getElementById('pos-f-q')?.value || '').trim(),
      from: document.getElementById('pos-f-from')?.value || '',
      to: document.getElementById('pos-f-to')?.value || '',
      branch: document.getElementById('pos-f-branch')?.value || '',
      tipe: document.getElementById('pos-f-tipe')?.value || '',
      sort: document.getElementById('pos-f-sort')?.value || 'tanggal_desc'
    };
    App.navigate('pos-transaksi');
  },

  resetListFilters() {
    this.listFilters = { q: '', from: '', to: '', branch: '', tipe: '', sort: 'tanggal_desc' };
    App.navigate('pos-transaksi');
  },

  isPosLocked(tx) {
    if (!tx) return false;
    const keys = [tx.noTransaksi, tx.posNo, tx.noBukti].filter(Boolean).map(String);
    const jurnal = DB.get('jurnal') || [];
    return jurnal.some(j =>
      (j.status === 'Posted' || j.status === 'Approved') &&
      keys.some(k => String(j.noTransaksi || '') === k || String(j.noJurnal || '') === k)
    );
  },

  findPosJurnal(tx) {
    if (!tx) return null;
    const keys = [tx.noTransaksi].filter(Boolean).map(String);
    const jurnal = DB.get('jurnal') || [];
    return jurnal.find(j =>
      keys.some(k => String(j.noTransaksi || '') === k) ||
      (tx.id && String(j.posId || '') === String(tx.id))
    ) || null;
  },

  getPosById(id) {
    return (DB.get('posTransaksi') || []).find(x => String(x.id) === String(id)) || null;
  },

  async showAllTransactions() {
    await this.ensureData();
    if (typeof DB.ensureCollections === 'function') {
      try { await DB.ensureCollections(['jurnal'], { limit: 300, maxAgeMs: 30_000 }); } catch (_) {}
    }
    const loadInfo = await this.loadAllPosTransactions(true);
    let list = (loadInfo.items || DB.get('posTransaksi') || []).slice();
    const user = DB.currentUser || {};
    const isBranchOnly = user.branch_id && !user.isHq && user.role !== 'admin' && !(user.permissions || []).includes('*');
    if (isBranchOnly) {
      list = list.filter(tx => !tx.branch_id || String(tx.branch_id) === String(user.branch_id));
    }
    list.sort((a, b) =>
      String(b.tanggal || '').localeCompare(String(a.tanggal || '')) ||
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );

    const rows = list.map(tx => {
      const locked = this.isPosLocked(tx);
      const j = this.findPosJurnal(tx);
      const jBadge = j
        ? `<span class="text-[10px] px-1.5 py-0.5 rounded ${j.status === 'Posted' || j.status === 'Approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">${this.esc(j.status || 'Draft')}</span>`
        : '<span class="text-[10px] text-gray-400">—</span>';
      return `
      <tr class="border-b border-gray-50 text-sm hover:bg-gray-50">
        <td class="px-3 py-2 font-mono text-xs">${this.esc(tx.noTransaksi)}</td>
        <td class="px-3 py-2">${this.formatDate(tx.tanggal)}</td>
        <td class="px-3 py-2">${this.esc(tx.namaMember)}<div class="text-xs text-gray-400 font-mono">${this.esc(tx.noMember || '')}</div></td>
        <td class="px-3 py-2">${this.esc(tx.planNama || '—')}</td>
        <td class="px-3 py-2 text-xs">${this.esc(tx.branchKode || tx.branchNama || '—')}</td>
        <td class="px-3 py-2 text-right font-medium">${this.formatRp(tx.harga)}</td>
        <td class="px-3 py-2 text-xs">${tx.tipe === 'membership_renew' ? 'Perpanjang' : tx.tipe === 'merchandise' ? 'Barang' : tx.tipe === 'mixed' ? 'Campur' : 'Baru'}</td>
        <td class="px-3 py-2">${jBadge}</td>
        <td class="px-3 py-2 text-right whitespace-nowrap">
          <button type="button" onclick="PosModule.viewTransaction('${this.esc(tx.id)}')" class="text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
          ${locked
            ? `<button type="button" disabled class="text-gray-300 px-1 cursor-not-allowed" title="Jurnal sudah Posted — unpost dulu"><i class="fas fa-edit"></i></button>
               <button type="button" disabled class="text-gray-300 px-1 cursor-not-allowed" title="Jurnal sudah Posted — unpost dulu"><i class="fas fa-trash"></i></button>`
            : `<button type="button" onclick="PosModule.editTransaction('${this.esc(tx.id)}')" class="text-primary-600 px-1" title="Ubah"><i class="fas fa-edit"></i></button>
               <button type="button" onclick="PosModule.deleteTransaction('${this.esc(tx.id)}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-trash"></i></button>`
          }
        </td>
      </tr>`;
    }).join('') || '<tr><td colspan="9" class="text-center text-gray-400 py-8">Belum ada transaksi POS</td></tr>';

    const html = `
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" id="pos-list-modal">
        <div class="bg-white rounded-2xl shadow-xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
          <div class="px-5 py-4 border-b flex items-center justify-between gap-3">
            <div>
              <h3 class="font-semibold text-gray-800">Kelola Transaksi POS</h3>
              <p class="text-xs text-gray-500">${list.length} transaksi · ubah/hapus hanya jika jurnal masih Draft</p>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="PosModule.showAllTransactions()" class="text-xs px-2 py-1 border rounded-lg hover:bg-gray-50"><i class="fas fa-sync-alt"></i> Refresh</button>
              <button type="button" onclick="document.getElementById('pos-list-modal').remove()" class="text-gray-400 hover:text-gray-600 text-lg leading-none px-2">&times;</button>
            </div>
          </div>
          <div class="overflow-auto flex-1 p-2">
            <table class="w-full text-left">
              <thead class="text-xs uppercase text-gray-500 bg-gray-50 sticky top-0">
                <tr>
                  <th class="px-3 py-2">No. POS</th>
                  <th class="px-3 py-2">Tanggal</th>
                  <th class="px-3 py-2">Member</th>
                  <th class="px-3 py-2">Paket</th>
                  <th class="px-3 py-2">Cabang</th>
                  <th class="px-3 py-2 text-right">Nilai</th>
                  <th class="px-3 py-2">Tipe</th>
                  <th class="px-3 py-2">Jurnal</th>
                  <th class="px-3 py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      </div>`;
    document.getElementById('pos-list-modal')?.remove();
    document.body.insertAdjacentHTML('beforeend', html);
  },

  showSuccessActions(tx) {
    const email = tx.memberEmail || '';
    const body = `
      <div class="space-y-4 text-sm">
        <div class="bg-emerald-50 border border-emerald-100 rounded-lg p-3 text-emerald-800">
          <i class="fas fa-check-circle"></i> Transaksi <strong>${this.esc(tx.noTransaksi)}</strong> berhasil disimpan.
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="PosModule.printReceipt('${this.esc(tx.id)}')" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
            <i class="fas fa-print"></i> Cetak Bukti
          </button>
          <button type="button" onclick="PosModule.sendEmailReceipt('${this.esc(tx.id)}')" class="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-sm flex items-center gap-2">
            <i class="fas fa-envelope"></i> Kirim Email
          </button>
        </div>
        ${email ? `<p class="text-xs text-gray-500">Email member: ${this.esc(email)}</p>` : '<p class="text-xs text-amber-600">Member belum memiliki email. Isi manual saat kirim.</p>'}
      </div>`;
    if (typeof App !== 'undefined' && App.openModal) {
      App.openModal('Transaksi Berhasil', body, null);
      const saveBtn = document.getElementById('modal-save');
      if (saveBtn) saveBtn.classList.add('hidden');
    }
  },

  printReceipt(id) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    this.openPrintSizePicker(id);
  },

  openPrintSizePicker(id) {
    const body = `
      <div class="space-y-3">
        <p class="text-sm text-gray-600">Pilih ukuran kertas untuk bukti transaksi.</p>
        <div class="grid grid-cols-3 gap-2">
          <button type="button" onclick="PosModule.doPrintReceipt('${this.esc(id)}','57')" class="border rounded-xl p-3 hover:bg-primary-50 hover:border-primary-500 text-center">
            <div class="font-semibold text-gray-800">57 mm</div>
            <div class="text-[10px] text-gray-400 mt-1">Thermal kecil</div>
          </button>
          <button type="button" onclick="PosModule.doPrintReceipt('${this.esc(id)}','80')" class="border rounded-xl p-3 hover:bg-primary-50 hover:border-primary-500 text-center">
            <div class="font-semibold text-gray-800">80 mm</div>
            <div class="text-[10px] text-gray-400 mt-1">Thermal standar</div>
          </button>
          <button type="button" onclick="PosModule.doPrintReceipt('${this.esc(id)}','A4')" class="border rounded-xl p-3 hover:bg-primary-50 hover:border-primary-500 text-center">
            <div class="font-semibold text-gray-800">A4</div>
            <div class="text-[10px] text-gray-400 mt-1">Dokumen</div>
          </button>
        </div>
      </div>`;
    App.openModal('Cetak Bukti POS', body, null);
  },

  doPrintReceipt(id, size) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    App.closeModal();
    if (typeof Print !== 'undefined' && Print.printPosReceipt) {
      return Print.printPosReceipt(tx, size || '80');
    }
    Utils.showToast('Modul cetak tidak tersedia', 'error');
  },

  async sendEmailReceipt(id) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    const defaultEmail = tx.memberEmail || '';
    const email = prompt('Kirim bukti transaksi ke email:', defaultEmail);
    if (!email) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Utils.showToast('Format email tidak valid', 'error');
    }
    try {
      const res = await fetch('/api/pos/send-receipt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(DB.token ? { Authorization: 'Bearer ' + DB.token } : {})
        },
        body: JSON.stringify({ id: tx.id, email, noTransaksi: tx.noTransaksi })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Gagal mengirim email');
      Utils.showToast(json.message || 'Email berhasil dikirim');
    } catch (e) {
      Utils.showToast(e.message || 'Gagal mengirim email', 'error');
    }
  },

  viewTransaction(id) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    const j = this.findPosJurnal(tx);
    const locked = this.isPosLocked(tx);
    const body = `
      <div class="space-y-3 text-sm">
        <div class="grid grid-cols-2 gap-3">
          <div><span class="text-xs text-gray-500 block">No. POS</span><span class="font-mono font-medium">${this.esc(tx.noTransaksi)}</span></div>
          <div><span class="text-xs text-gray-500 block">Tanggal</span>${this.formatDate(tx.tanggal)}</div>
          <div><span class="text-xs text-gray-500 block">Member</span>${this.esc(tx.namaMember)} <span class="text-xs text-gray-400 font-mono">${this.esc(tx.noMember || '')}</span></div>
          <div><span class="text-xs text-gray-500 block">Paket</span>${this.esc(tx.planNama || '—')}</div>
          <div><span class="text-xs text-gray-500 block">Cabang</span>${this.esc(tx.branchKode || tx.branchNama || '—')}</div>
          <div><span class="text-xs text-gray-500 block">Tipe</span>${tx.tipe === 'membership_renew' ? 'Perpanjang' : 'Member Baru'}</div>
          <div><span class="text-xs text-gray-500 block">Nilai</span><span class="font-semibold text-primary-700">${this.formatRp(tx.harga)}</span></div>
          <div><span class="text-xs text-gray-500 block">Metode Bayar</span>${this.esc(tx.metodeBayar || '—')}</div>
          <div><span class="text-xs text-gray-500 block">Periode</span>${this.formatDate(tx.tglMulai)} — ${this.formatDate(tx.tglBerakhir)}</div>
          <div><span class="text-xs text-gray-500 block">Sisa Kunjungan</span>${tx.sisaKunjungan != null ? tx.sisaKunjungan : '—'}</div>
          <div class="col-span-2"><span class="text-xs text-gray-500 block">Keterangan</span>${this.esc(tx.keterangan || '—')}</div>
          <div><span class="text-xs text-gray-500 block">Jurnal</span>${j ? this.esc(j.noJurnal) + ' · ' + this.esc(j.status) : '—'}${locked ? ' <span class="text-amber-600 text-xs">(terkunci)</span>' : ''}</div>
          <div><span class="text-xs text-gray-500 block">Kasir</span>${this.esc(tx.created_by || '—')}</div>
        </div>
        <div class="flex flex-wrap gap-2 pt-2 border-t">
          <button type="button" onclick="PosModule.printReceipt('${this.esc(tx.id)}')" class="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs flex items-center gap-1.5">
            <i class="fas fa-print"></i> Cetak Bukti
          </button>
          <button type="button" onclick="PosModule.sendEmailReceipt('${this.esc(tx.id)}')" class="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs flex items-center gap-1.5">
            <i class="fas fa-envelope"></i> Kirim Email
          </button>
        </div>
      </div>`;
    if (typeof App !== 'undefined' && App.openModal) {
      App.openModal('Detail Transaksi POS', body, null);
      const saveBtn = document.getElementById('modal-save');
      if (saveBtn) saveBtn.classList.add('hidden');
    } else {
      alert(body.replace(/<[^>]+>/g, ' '));
    }
  },

  editTransaction(id) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    if (this.isPosLocked(tx)) {
      return Utils.showToast('Jurnal sudah Posted/Approved. Unpost jurnal dulu di Jurnal Umum.', 'error');
    }
    this.editingId = tx.id;

    // Member: prefer data dari master; fallback snapshot di transaksi
    let member = null;
    if (tx.member_id) {
      member = DB.find('member', tx.member_id) || null;
      if (!member) {
        member = {
          id: tx.member_id,
          nama: tx.namaMember || '',
          noMember: tx.noMember || '',
          telepon: tx.memberTelepon || '',
          email: tx.memberEmail || '',
          planNama: tx.planNama || '',
          tglMulai: tx.tglMulai || '',
          tglBerakhir: tx.tglBerakhir || '',
          status: 'aktif'
        };
      }
    }
    // Ada member terdaftar → mode renew (form cari/tampil member). Tanpa member_id → form member baru.
    this.mode = member ? 'renew' : (tx.tipe === 'membership_renew' ? 'renew' : 'new');
    this.selectedMember = member;

    // Keranjang dari items; jika kosong (data lama) bangun ulang dari field ringkas
    let cart = (tx.items || []).map((it, i) => ({
      ...it,
      id: it.id || ('e-' + i),
      jenis: it.jenis || (it.planId || it.plan_id ? 'membership' : 'barang'),
      planId: it.planId || it.plan_id || null,
      planNama: it.planNama || it.nama || '',
      namaProduk: it.namaProduk || it.nama || '',
      qty: Number(it.qty) || 1,
      harga: Number(it.harga) || 0,
      diskon: Number(it.diskon) || 0,
      diskonTipe: it.diskonTipe || 'nominal'
    }));
    if (!cart.length && (tx.plan_id || tx.planNama)) {
      cart = [{
        id: 'e-plan',
        jenis: 'membership',
        planId: tx.plan_id || null,
        planNama: tx.planNama || '',
        planKode: tx.planKode || '',
        mode: tx.tipe === 'membership_renew' ? 'renew' : 'new',
        qty: 1,
        harga: Number(tx.harga) || 0,
        diskon: 0,
        diskonTipe: 'nominal'
      }];
    }
    if (!cart.length && Number(tx.harga) > 0 && !tx.plan_id) {
      cart = [{
        id: 'e-line',
        jenis: 'barang',
        namaProduk: tx.planNama || 'Item POS',
        qty: 1,
        harga: Number(tx.harga) || 0,
        diskon: 0,
        diskonTipe: 'nominal'
      }];
    }
    this.cart = cart;
    this.selectedPlan = cart.find(it => it.jenis === 'membership') || null;
    this.diskonTransaksi = Number(tx.diskonTransaksi) || 0;
    this.diskonTransaksiTipe = tx.diskonTransaksiTipe || 'nominal';
    this.appliedVoucher = tx.voucherId
      ? (DB.find('voucher', tx.voucherId) || { id: tx.voucherId, kode: tx.voucherKode || '' })
      : null;

    this._editMeta = {
      noTransaksi: tx.noTransaksi,
      tanggal: tx.tanggal || this.today(),
      metodeBayar: tx.metodeBayar || 'tunai',
      keterangan: tx.keterangan || '',
      akunKasId: tx.akunKasId || '',
      noAkunKas: tx.noAkunKas || '',
      namaAkunKas: tx.namaAkunKas || '',
      branch_id: tx.branch_id || '',
      closingCoach_id: tx.closingCoach_id || '',
      // snapshot member baru (jika mode new)
      namaMember: tx.namaMember || '',
      noMember: tx.noMember || '',
      memberEmail: tx.memberEmail || '',
      memberTelepon: tx.memberTelepon || '',
      gender: tx.gender || ''
    };
    App.navigate('pos');
    Utils.showToast('Mode ubah: ' + (tx.noTransaksi || id));
  },

  async saveTransactionUpdate(tx, updates) {
    if (this.isPosLocked(tx)) throw new Error('Jurnal terkunci (Posted)');
    const kas = this.getKasAccounts()[0];
    const pend = this.getPendapatanAccount();
    const harga = Number(updates.harga);
    const merged = {
      ...tx,
      tanggal: updates.tanggal,
      harga,
      metodeBayar: updates.metodeBayar,
      planNama: updates.planNama,
      keterangan: updates.keterangan || `POS ${tx.tipe === 'membership_renew' ? 'Perpanjang' : 'Baru'} ${tx.namaMember || ''}`
    };

    let jurnalSpec = null;
    if (kas && pend && harga >= 0) {
      jurnalSpec = {
        tipe: 'POS',
        noTransaksi: merged.noTransaksi,
        tanggal: merged.tanggal,
        entries: [
          { akunId: kas.id, noAkun: kas.noAkun, namaAkun: kas.namaAkun, debit: harga, kredit: 0 },
          { akunId: pend.id, noAkun: pend.noAkun, namaAkun: pend.namaAkun, debit: 0, kredit: harga }
        ],
        keterangan: merged.keterangan
      };
    }

    if (typeof DB.saveTxAsync === 'function') {
      await DB.saveTxAsync('posTransaksi', merged, jurnalSpec);
    } else {
      DB.update('posTransaksi', tx.id, merged);
      if (jurnalSpec && typeof App !== 'undefined' && App.syncJurnal) {
        await App.syncJurnal(jurnalSpec.tipe, jurnalSpec.noTransaksi, jurnalSpec.tanggal, jurnalSpec.entries, jurnalSpec.keterangan);
      }
    }
  },

  async deleteTransaction(id) {
    const tx = this.getPosById(id);
    if (!tx) return Utils.showToast('Transaksi tidak ditemukan', 'error');
    if (this.isPosLocked(tx)) {
      return Utils.showToast('Tidak bisa hapus: jurnal sudah Posted/Approved. Unpost dulu di Jurnal Umum.', 'error');
    }
    const j = this.findPosJurnal(tx);
    const ok = confirm(
      `Hapus transaksi POS ${tx.noTransaksi}?\n\n` +
      `Member: ${tx.namaMember || '-'}\nNilai: ${this.formatRp(tx.harga)}\n` +
      (j ? `Jurnal Draft ${j.noJurnal} juga akan dihapus.\n` : '') +
      `\nPaket membership di daftar Member ikut dibatalkan.`
    );
    if (!ok) return;

    try {
      if (tx.voucherId) {
        const v = DB.find('voucher', tx.voucherId);
        if (v) {
          const upd = { terpakai: Math.max(0, (Number(v.terpakai) || 0) - 1) };
          if (typeof DB.updateAsync === 'function') await DB.updateAsync('voucher', v.id, upd);
          else DB.update('voucher', v.id, upd);
        }
      }

      const memberId = tx.member_id;
      const hasPlan = tx.plan_id || (tx.items || []).some(it => it.jenis === 'membership');
      if (memberId && hasPlan) {
        const member = (DB.get('member') || []).find(x => String(x.id) === String(memberId));
        const others = (DB.get('posTransaksi') || []).filter(p =>
          String(p.id) !== String(tx.id) && String(p.member_id) === String(memberId)
        );
        const isNew = tx.tipe === 'membership_new';
        let paket = member ? MemberModule.paketList(member) : [];
        const linked = paket.filter(p => String(p.pos_id) === String(tx.id));
        if (linked.length) paket = paket.filter(p => String(p.pos_id) !== String(tx.id));
        else if (tx.plan_id) {
          const i = paket.findIndex(p => String(p.plan_id) === String(tx.plan_id) && !p.pos_id);
          if (i >= 0) paket.splice(i, 1);
        }
        if (member && isNew && !others.length && !paket.length) {
          if (typeof DB.removeAsync === 'function') await DB.removeAsync('member', memberId);
          else DB.remove('member', memberId);
        } else if (member) {
          const updated = MemberModule.applyPaket({ ...member }, paket);
          updated.updated_at = new Date().toISOString();
          if (!paket.length) updated.status = 'nonaktif';
          if (typeof DB.updateAsync === 'function') await DB.updateAsync('member', memberId, updated);
          else DB.update('member', memberId, updated);
        }
      }

      if (typeof DB.removeAsync === 'function') await DB.removeAsync('posTransaksi', id);
      else DB.remove('posTransaksi', id);

      // Bersihkan jurnal draft dari cache lokal (server sudah menghapusnya)
      if (j && (j.status === 'Draft' || !j.status)) {
        try {
          const jitems = DB.get('jurnal') || [];
          const filtered = jitems.filter(x => String(x.id) !== String(j.id));
          DB.set('jurnal', filtered);
        } catch (_) {}
      }

      Utils.showToast(`POS ${tx.noTransaksi} dihapus`);
      if (App.currentPage === 'pos-transaksi') App.navigate('pos-transaksi');
      else this.showAllTransactions();
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menghapus', 'error');
    }
  }
};
