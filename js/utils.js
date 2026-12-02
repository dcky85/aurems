/**
 * Utility functions for SimpleFIN
 */
const Utils = {
  formatRupiah(num) {
    if (num === null || num === undefined || isNaN(num)) return 'Rp 0';
    return 'Rp ' + Number(num).toLocaleString('id-ID');
  },

  formatNumber(num) {
    if (num === null || num === undefined || isNaN(num)) return '0';
    return Number(num).toLocaleString('id-ID');
  },

  parseNumber(str) {
    if (str === null || str === undefined || str === '') return 0;
    if (typeof str === 'number') return isNaN(str) ? 0 : str;
    let s = String(str).trim().replace(/Rp\s?/gi, '').replace(/\s/g, '');
    if (!s) return 0;
    // Format ID: 31.531.531,53 → 31531531.53
    if (s.includes(',') && s.includes('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.includes(',')) {
      s = s.replace(',', '.');
    } else if ((s.match(/\./g) || []).length > 1) {
      // banyak titik = pemisah ribuan: 31.531.531
      s = s.replace(/\./g, '');
    }
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  },

  /** Hitung PPN dari subtotal (di luar PPN) — hasil bulat rupiah */
  calcPpnFromBase(subtotal, rate) {
    const base = Math.round(Number(subtotal) || 0);
    const r = Number(rate) || 0;
    const ppn = Math.round(base * r / 100);
    return { base, ppn, grand: base + ppn };
  },

  /** Hitung dari total termasuk PPN — grand tetap tepat */
  calcPpnFromInclusive(inclusiveTotal, rate) {
    const grand = Math.round(Number(inclusiveTotal) || 0);
    const r = Number(rate) || 0;
    if (r <= 0) return { base: grand, ppn: 0, grand };
    const base = Math.round(grand * 100 / (100 + r));
    const ppn = grand - base;
    return { base, ppn, grand };
  },


  formatDate(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d)) return dateStr;
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  },

  today() {
    return new Date().toISOString().slice(0, 10);
  },

  generateNo(prefix, counter) {
    const year = new Date().getFullYear();
    return `${prefix}/${year}/${String(counter).padStart(4, '0')}`;
  },

  showToast(msg, type = 'success') {
    const toast = document.getElementById('toast');
    const icon = document.getElementById('toast-icon');
    const msgEl = document.getElementById('toast-msg');
    msgEl.textContent = msg;
    icon.className = type === 'success' ? 'fas fa-check-circle text-green-400' :
                     type === 'error' ? 'fas fa-exclamation-circle text-red-400' :
                     'fas fa-info-circle text-blue-400';
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3000);
  },

  confirm(msg) {
    return window.confirm(msg);
  },

  escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  // ========== PERPETUAL INVENTORY ==========
  /** Harga beli terakhir dari pembelian */
  /** Produk jasa: tidak tracking stok & HPP boleh 0 */
  isServiceProduct(produkOrId) {
    let p = produkOrId;
    if (p && typeof p === 'object' && p.tipeProduk == null && p.id != null) {
      p = (typeof DB !== 'undefined' && DB.find) ? DB.find('produk', p.id) : p;
    } else if (p != null && typeof p !== 'object') {
      p = (typeof DB !== 'undefined' && DB.find) ? DB.find('produk', p) : null;
    }
    if (!p) return false;
    const t = String(p.tipeProduk || p.jenis || '').trim().toLowerCase();
    return t === 'jasa' || t === 'service' || t === 'services';
  },

  getLastPurchasePrice(produkId) {
    const list = DB.get('pembelian')
      .slice()
      .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
    for (const p of list) {
      for (const it of (p.items || [])) {
        if (String(it.produkId) === String(produkId) && Number(it.harga) > 0) {
          return Number(it.harga);
        }
      }
    }
    return 0;
  },

  /** Cache stok dari server (sumber kebenaran saat mode cloud) */
  _stockCache: {},
  _stockCacheAt: 0,

  invalidateStockCache() {
    this._stockCache = {};
    this._stockCacheAt = 0;
  },

  /**
   * Ambil stok batch dari server. Mengisi _stockCache.
   */
  async fetchStocksFromServer(produkIds) {
    if (!DB.isServerMode || !DB.token) return {};
    const ids = [...new Set((produkIds || []).map(String).filter(Boolean))];
    if (!ids.length) return {};
    try {
      const res = await fetch(`/api/stock?ids=${encodeURIComponent(ids.join(','))}`, {
        headers: { Authorization: `Bearer ${DB.token}` }
      });
      if (!res.ok) return {};
      const json = await res.json();
      const stocks = json.stocks || {};
      Object.keys(stocks).forEach(id => {
        this._stockCache[id] = stocks[id];
      });
      this._stockCacheAt = Date.now();
      return stocks;
    } catch (e) {
      console.warn('fetchStocksFromServer', e);
      return {};
    }
  },

  async fetchStockFromServer(produkId) {
    const m = await this.fetchStocksFromServer([produkId]);
    return m[String(produkId)] || this.getStockLocal(produkId);
  },

  /** Muat semua sumber stok agar hitungan per cabang lengkap */
  async ensureStockSources() {
    if (typeof DB.ensureCollections !== 'function') return;
    try {
      await DB.ensureCollections(
        ['penerimaan', 'pengiriman', 'stokPenyesuaian', 'posTransaksi', 'transferCabang', 'produk'],
        { limit: 500, maxAgeMs: 0 }
      );
    } catch (_) {}
  },

  /**
   * Semua mutasi stok (perpetual) diurut tanggal.
   * Sumber: penerimaan (masuk), pengiriman (keluar), stokPenyesuaian
   */
  getStockMovements(produkId) {
    const moves = [];
    DB.get('penerimaan').forEach(p => {
      (p.items || []).forEach(it => {
        if (String(it.produkId) !== String(produkId)) return;
        const qty = Number(it.kuantitas) || 0;
        if (qty <= 0) return;
        const cost = Number(it.unitCost != null ? it.unitCost : it.harga) || this.getLastPurchasePrice(produkId);
        moves.push({
          tanggal: p.tanggal,
          tipe: 'Masuk',
          sumber: 'Penerimaan',
          noRef: p.noTransaksi,
          qty,
          unitCost: cost,
          keterangan: p.keterangan || p.namaPemasok || '',
          branch_id: p.branch_id || null,
          branchNama: p.branchNama || p.branchKode || ''
        });
      });
    });
    DB.get('pengiriman').forEach(p => {
      (p.items || []).forEach(it => {
        if (String(it.produkId) !== String(produkId)) return;
        const qty = Number(it.kuantitas) || 0;
        if (qty <= 0) return;
        moves.push({
          tanggal: p.tanggal,
          tipe: 'Keluar',
          sumber: 'Pengiriman',
          noRef: p.noTransaksi,
          qty,
          unitCost: Number(it.hpp) || 0,
          keterangan: p.keterangan || p.namaPelanggan || '',
          branch_id: p.branch_id || null,
          branchNama: p.branchNama || p.branchKode || ''
        });
      });
    });
    DB.get('stokPenyesuaian').forEach(p => {
      if (String(p.produkId) !== String(produkId)) return;
      const qty = Number(p.qty) || 0;
      if (qty === 0) return;
      moves.push({
        tanggal: p.tanggal,
        tipe: qty > 0 ? 'Masuk' : 'Keluar',
        sumber: 'Penyesuaian',
        noRef: p.noTransaksi || p.id,
        qty: Math.abs(qty),
        unitCost: Number(p.unitCost) || 0,
        keterangan: p.keterangan || '',
        branch_id: p.branch_id || null,
        branchNama: p.branchNama || p.branchKode || ''
      });
    });
    // Transfer antar cabang
    DB.get('transferCabang').forEach(t => {
      const st = t.status || 'Draft';
      if (st === 'Draft') return;
      (t.items || []).forEach(it => {
        if (String(it.produkId) !== String(produkId)) return;
        const qty = Number(it.kuantitas) || 0;
        if (qty <= 0) return;
        moves.push({
          tanggal: t.tanggal,
          tipe: 'Keluar',
          sumber: 'Transfer',
          noRef: t.noTransfer,
          qty,
          unitCost: 0,
          keterangan: 'Ke ' + (t.tujuanNama || ''),
          branch_id: t.asal_id || null,
          branchNama: t.asalNama || ''
        });
        if (st === 'Diterima') {
          moves.push({
            tanggal: t.tanggal,
            tipe: 'Masuk',
            sumber: 'Transfer',
            noRef: t.noTransfer,
            qty,
            unitCost: 0,
            keterangan: 'Dari ' + (t.asalNama || ''),
            branch_id: t.tujuan_id || null,
            branchNama: t.tujuanNama || ''
          });
        }
      });
    });
    // POS merchandise / barang
    DB.get('posTransaksi').forEach(p => {
      (p.items || []).forEach(it => {
        if (it.jenis !== 'barang') return;
        if (String(it.produkId) !== String(produkId)) return;
        const qty = Number(it.qty) || 0;
        if (qty <= 0) return;
        moves.push({
          tanggal: p.tanggal,
          tipe: 'Keluar',
          sumber: 'POS',
          noRef: p.noTransaksi,
          qty,
          unitCost: Number(it.hpp) || 0,
          keterangan: p.keterangan || p.namaMember || '',
          branch_id: p.branch_id || null,
          branchNama: p.branchNama || p.branchKode || ''
        });
      });
    });
    moves.sort((a, b) => {
      const d = String(a.tanggal || '').localeCompare(String(b.tanggal || ''));
      if (d !== 0) return d;
      // Masuk before Keluar same day for average stability
      if (a.tipe === b.tipe) return 0;
      return a.tipe === 'Masuk' ? -1 : 1;
    });
    return moves;
  },

  /**
   * Saldo perpetual + moving average cost
   * return { masuk, keluar, saldo, avgCost, nilai, movements }
   */
  /** Hitung dari cache lokal (bisa kosong di mode server) */
  getStockLocal(produkId) {
    const movements = this.getStockMovements(produkId);
    let masuk = 0, keluar = 0, saldo = 0, avgCost = 0;
    const detailed = [];
    movements.forEach(m => {
      if (m.tipe === 'Masuk') {
        const cost = Number(m.unitCost) || 0;
        const nilaiMasuk = m.qty * cost;
        const nilaiLama = Math.max(0, saldo) * avgCost;
        const newSaldo = saldo + m.qty;
        avgCost = newSaldo > 0 ? (nilaiLama + nilaiMasuk) / newSaldo : 0;
        saldo = newSaldo;
        masuk += m.qty;
        detailed.push({ ...m, saldoAfter: saldo, avgCostAfter: avgCost, nilaiOut: 0 });
      } else {
        // Cegah saldo negatif yang merusak average cost
        const actualOut = Math.min(m.qty, Math.max(0, saldo));
        const nilaiOut = actualOut * avgCost;
        saldo = saldo - m.qty; // tetap catat kekurangan
        keluar += m.qty;
        detailed.push({ ...m, unitCost: avgCost, saldoAfter: saldo, avgCostAfter: avgCost, nilaiOut, actualOut });
      }
    });
    return {
      masuk,
      keluar,
      saldo,
      avgCost,
      nilai: Math.max(0, saldo) * avgCost,
      movements: detailed
    };
  },

  /** Saldo stok di satu cabang. */
  getStockByBranch(produkId, branchId) {
    const all = this.getStockMovements(produkId);
    const bid = branchId ? String(branchId) : '';
    const filtered = all.filter(m => (m.branch_id ? String(m.branch_id) : '') === bid);
    return this._stockFromMoves(filtered);
  },

  /** Ringkas saldo per cabang untuk satu produk. */
  getStockPerBranch(produkId) {
    const moves = this.getStockMovements(produkId);
    const ids = [...new Set(moves.map(m => m.branch_id ? String(m.branch_id) : ''))];
    return ids.map(id => {
      const subset = moves.filter(m => (m.branch_id ? String(m.branch_id) : '') === id);
      const s = this._stockFromMoves(subset);
      const sample = subset.find(m => m.branchNama) || {};
      return {
        branch_id: id || null,
        branchNama: sample.branchNama || (id ? 'Cabang' : 'Tanpa cabang'),
        saldo: s.saldo,
        masuk: s.masuk,
        keluar: s.keluar,
        nilai: s.nilai
      };
    }).sort((a, b) => String(a.branchNama).localeCompare(String(b.branchNama)));
  },

  _stockFromMoves(movements) {
    let masuk = 0, keluar = 0, saldo = 0, avgCost = 0;
    (movements || []).forEach(m => {
      if (m.tipe === 'Masuk') {
        const cost = Number(m.unitCost) || 0;
        const newSaldo = saldo + m.qty;
        avgCost = newSaldo > 0 ? ((Math.max(0, saldo) * avgCost) + m.qty * cost) / newSaldo : 0;
        saldo = newSaldo;
        masuk += m.qty;
      } else {
        saldo -= m.qty;
        keluar += m.qty;
      }
    });
    return { masuk, keluar, saldo, avgCost, nilai: Math.max(0, saldo) * avgCost };
  },

  /**
   * Saldo stok: prioritaskan cache server, fallback lokal.
   * Di mode cloud, panggil fetchStocksFromServer dulu agar akurat.
   */
  getStock(produkId) {
    const id = String(produkId);
    if (this._stockCache[id]) {
      const s = this._stockCache[id];
      return {
        masuk: s.masuk || 0,
        keluar: s.keluar || 0,
        saldo: s.saldo || 0,
        avgCost: s.avgCost || 0,
        nilai: s.nilai != null ? s.nilai : Math.max(0, s.saldo || 0) * (s.avgCost || 0),
        movements: s.movements || []
      };
    }
    return this.getStockLocal(produkId);
  },

  /** Validasi stok cukup untuk daftar item keluar {produkId, kuantitas} */
  validateStockOut(items, excludePengirimanId = null) {
    const need = {};
    (items || []).forEach(it => {
      const id = String(it.produkId);
      need[id] = (need[id] || 0) + (Number(it.kuantitas) || 0);
    });
    const errors = [];
    Object.keys(need).forEach(pid => {
      // Temporary: subtract this document's own qty if editing by recalculating without it
      let stock = this.getStock(pid);
      let available = stock.saldo;
      if (excludePengirimanId) {
        const doc = DB.find('pengiriman', excludePengirimanId);
        if (doc) {
          (doc.items || []).forEach(it => {
            if (String(it.produkId) === pid) available += Number(it.kuantitas) || 0;
          });
        }
      }
      if (need[pid] > available + 1e-9) {
        const prod = DB.find('produk', pid);
        errors.push(`${prod?.namaProduk || pid}: stok ${this.formatNumber(available)}, diminta ${this.formatNumber(need[pid])}`);
      }
    });
    return errors;
  },


  // Outstanding payable for a purchase
  getHutangOutstanding(pembelianId) {
    const pemb = DB.find('pembelian', pembelianId);
    if (!pemb) return 0;
    const total = Number(pemb.totalHargaPPN) || 0;
    const kasbank = DB.get('kasbank').filter(k =>
      k.tipe === 'Pembayaran Hutang' && String(k.refId) === String(pembelianId) &&
      (k.refTipe === 'pembelian' || !k.refTipe)
    );
    const dibayar = kasbank.reduce((s, k) => s + (Number(k.nilai) || 0), 0);
    return Math.max(0, total - dibayar);
  },

  /** Hutang dari perolehan aset (cara bayar Hutang) */
  getHutangAsetOutstanding(asetId) {
    const a = DB.find('aset', asetId);
    if (!a || a.caraBayar !== 'Hutang') return 0;
    const total = Number(a.nilaiPerolehan) || 0;
    const kasbank = DB.get('kasbank').filter(k =>
      k.tipe === 'Pembayaran Hutang' && String(k.refId) === String(asetId) && k.refTipe === 'aset'
    );
    const dibayar = kasbank.reduce((s, k) => s + (Number(k.nilai) || 0), 0);
    return Math.max(0, total - dibayar);
  },


  getPiutangOutstanding(penjualanId) {
    const penj = DB.find('penjualan', penjualanId);
    if (!penj) return 0;
    const total = Number(penj.totalHargaPPN) || 0;
    const kasbank = DB.get('kasbank').filter(k =>
      k.tipe === 'Penerimaan Piutang' && String(k.refId) === String(penjualanId)
    );
    const diterima = kasbank.reduce((s, k) => s + (Number(k.nilai) || 0), 0);
    return Math.max(0, total - diterima);
  },

  // Terbilang (Bahasa Indonesia)
  terbilang(n) {
    n = Math.floor(Math.abs(Number(n) || 0));
    if (n === 0) return 'Nol rupiah';
    const satuan = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
    const toWords = (x) => {
      x = Math.floor(x);
      if (x < 12) return satuan[x];
      if (x < 20) return toWords(x - 10) + ' belas';
      if (x < 100) return toWords(Math.floor(x / 10)) + ' puluh' + (x % 10 ? ' ' + toWords(x % 10) : '');
      if (x < 200) return 'seratus' + (x - 100 ? ' ' + toWords(x - 100) : '');
      if (x < 1000) return toWords(Math.floor(x / 100)) + ' ratus' + (x % 100 ? ' ' + toWords(x % 100) : '');
      if (x < 2000) return 'seribu' + (x - 1000 ? ' ' + toWords(x - 1000) : '');
      if (x < 1000000) return toWords(Math.floor(x / 1000)) + ' ribu' + (x % 1000 ? ' ' + toWords(x % 1000) : '');
      if (x < 1000000000) return toWords(Math.floor(x / 1000000)) + ' juta' + (x % 1000000 ? ' ' + toWords(x % 1000000) : '');
      if (x < 1000000000000) return toWords(Math.floor(x / 1000000000)) + ' miliar' + (x % 1000000000 ? ' ' + toWords(x % 1000000000) : '');
      return toWords(Math.floor(x / 1000000000000)) + ' triliun' + (x % 1000000000000 ? ' ' + toWords(x % 1000000000000) : '');
    };
    const words = toWords(n).replace(/\s+/g, ' ').trim();
    return words.charAt(0).toUpperCase() + words.slice(1) + ' rupiah';
  },

};
