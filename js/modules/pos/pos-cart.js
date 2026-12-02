/**
 * POS — cart, totals, voucher, plan/product pickers
 * Extends global PosModule (classic script, no bundler required)
 */
Object.assign(PosModule, {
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
  }
});
