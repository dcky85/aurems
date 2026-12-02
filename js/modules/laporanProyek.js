/**
 * Laporan Proyek — tracking SO → … → bayar hutang/piutang
 */
const LaporanProyek = {
  getFilter() {
    const now = new Date();
    return {
      bulan: sessionStorage.getItem('lp_bulan') ?? '',
      tahun: sessionStorage.getItem('lp_tahun') || String(now.getFullYear()),
      proyekId: sessionStorage.getItem('lp_proyekId') || '',
      detailId: sessionStorage.getItem('lp_detailId') || '',
      detailTab: sessionStorage.getItem('lp_detailTab') || 'ringkas'
    };
  },

  applyFilter() {
    sessionStorage.setItem('lp_bulan', document.getElementById('lp-bulan')?.value ?? '');
    sessionStorage.setItem('lp_tahun', document.getElementById('lp-tahun')?.value || '');
    sessionStorage.setItem('lp_proyekId', document.getElementById('lp-proyek')?.value || '');
    sessionStorage.setItem('lp_detailId', '');
    App.navigate('laporan-proyek');
  },

  openDetail(proyekId, tab) {
    sessionStorage.setItem('lp_detailId', String(proyekId || ''));
    if (tab) sessionStorage.setItem('lp_detailTab', tab);
    App.navigate('laporan-proyek');
  },

  closeDetail() {
    sessionStorage.setItem('lp_detailId', '');
    App.navigate('laporan-proyek');
  },

  setTab(tab) {
    sessionStorage.setItem('lp_detailTab', tab);
    App.navigate('laporan-proyek');
  },

  inPeriod(tanggal, bulan, tahun) {
    const t = String(tanggal || '');
    if (!tahun) return true;
    if (bulan) return t.startsWith(`${tahun}-${String(bulan).padStart(2, '0')}`);
    return t.startsWith(String(tahun));
  },

  docNilai(doc) {
    return Number(doc.totalHargaPPN ?? doc.total ?? doc.nilai ?? doc.grandTotal ?? 0) || 0;
  },

  /** Resolve proyek dari kasbank bayar hutang/piutang */
  getProjectIdFromKasBank(kb) {
    if (!kb) return '';
    if (kb.proyekId) return String(kb.proyekId);
    if (kb.refId) {
      if (kb.tipe === 'Penerimaan Piutang' || kb.refTipe === 'penjualan') {
        const p = DB.find('penjualan', kb.refId);
        if (p?.proyekId) return String(p.proyekId);
      }
      if (kb.tipe === 'Pembayaran Hutang') {
        if (kb.refTipe === 'aset') return '';
        const p = DB.find('pembelian', kb.refId);
        if (p?.proyekId) return String(p.proyekId);
      }
    }
    // fallback noTransaksi = no faktur
    const key = String(kb.noTransaksi || '').trim();
    if (key) {
      if (kb.tipe === 'Penerimaan Piutang') {
        const p = (DB.get('penjualan') || []).find(x => String(x.noTransaksi) === key);
        if (p?.proyekId) return String(p.proyekId);
      }
      if (kb.tipe === 'Pembayaran Hutang') {
        const p = (DB.get('pembelian') || []).find(x => String(x.noTransaksi) === key);
        if (p?.proyekId) return String(p.proyekId);
      }
    }
    return '';
  },

  emptyBucket() {
    return {
      so: { count: 0, nilai: 0, docs: [] },
      po: { count: 0, nilai: 0, docs: [] },
      penerimaan: { count: 0, nilai: 0, docs: [] },
      pengiriman: { count: 0, nilai: 0, docs: [] },
      penjualan: { count: 0, nilai: 0, docs: [] },
      pembelian: { count: 0, nilai: 0, docs: [] },
      bayarPiutang: { count: 0, nilai: 0, docs: [] },
      bayarHutang: { count: 0, nilai: 0, docs: [] },
      piutangOs: 0,
      hutangOs: 0,
      marginFaktur: 0,
      marginKas: 0,
      barang: [],
      qtySoTotal: 0,
      qtyKirimTotal: 0,
      progressBarang: 0
    };
  },

  itemKey(it) {
    if (it.produkId) return 'p:' + String(it.produkId);
    const kode = String(it.kode || it.sku || '').trim();
    const nama = String(it.namaBarang || it.namaProduk || '').trim().toLowerCase();
    return 'n:' + (kode || nama || 'unknown');
  },

  itemMeta(it) {
    const produk = it.produkId ? DB.find('produk', it.produkId) : null;
    return {
      produkId: it.produkId || '',
      kode: it.kode || it.sku || produk?.sku || '',
      nama: it.namaBarang || it.namaProduk || produk?.namaProduk || '(Tanpa nama)',
      satuan: it.satuan || produk?.satuan || ''
    };
  },

  /**
   * Agregat barang per proyek: qty SO/PO/terima/kirim/faktur + progres kirim vs SO
   * Qty progress memakai semua dokumen proyek (tidak difilter periode) agar progres akurat.
   */
  buildBarangForProject(proyekId) {
    const pid = String(proyekId);
    const map = {};

    const add = (source, docs) => {
      (docs || []).forEach(d => {
        if (String(d.proyekId) !== pid) return;
        (d.items || []).forEach(it => {
          const key = this.itemKey(it);
          const meta = this.itemMeta(it);
          if (!map[key]) {
            map[key] = {
              ...meta,
              qtySO: 0, qtyPO: 0, qtyTerima: 0, qtyKirim: 0,
              qtyFakturJual: 0, qtyFakturBeli: 0,
              nilaiSO: 0, nilaiKirim: 0
            };
          }
          const qty = Number(it.kuantitas) || 0;
          const harga = Number(it.harga) || Number(it.unitCost) || 0;
          if (source === 'so') { map[key].qtySO += qty; map[key].nilaiSO += qty * harga; }
          else if (source === 'po') map[key].qtyPO += qty;
          else if (source === 'penerimaan') map[key].qtyTerima += qty;
          else if (source === 'pengiriman') { map[key].qtyKirim += qty; map[key].nilaiKirim += qty * harga; }
          else if (source === 'penjualan') map[key].qtyFakturJual += qty;
          else if (source === 'pembelian') map[key].qtyFakturBeli += qty;
          // refresh nama if empty
          if (!map[key].nama || map[key].nama === '(Tanpa nama)') {
            Object.assign(map[key], meta);
          }
        });
      });
    };

    add('so', DB.get('suratPesanan'));
    add('po', DB.get('orderPembelian'));
    add('penerimaan', DB.get('penerimaan'));
    add('pengiriman', DB.get('pengiriman'));
    add('penjualan', DB.get('penjualan'));
    add('pembelian', DB.get('pembelian'));

    const list = Object.values(map).map(row => {
      const basis = row.qtySO > 0 ? row.qtySO : row.qtyFakturJual;
      const sisa = Math.max(0, basis - row.qtyKirim);
      const progress = basis > 0 ? Math.min(100, Math.round((row.qtyKirim / basis) * 100)) : (row.qtyKirim > 0 ? 100 : 0);
      let status = 'Belum';
      if (basis <= 0 && row.qtyKirim <= 0) status = '—';
      else if (progress >= 100) status = 'Selesai';
      else if (row.qtyKirim > 0) status = 'Sebagian';
      return { ...row, basis, sisa, progress, status };
    }).sort((a, b) => String(a.nama).localeCompare(String(b.nama), 'id'));

    const qtySoTotal = list.reduce((s, r) => s + (r.qtySO || r.qtyFakturJual || 0), 0);
    // prefer SO basis
    const basisTotal = list.reduce((s, r) => s + r.basis, 0);
    const qtyKirimTotal = list.reduce((s, r) => s + r.qtyKirim, 0);
    const progressBarang = basisTotal > 0 ? Math.min(100, Math.round((qtyKirimTotal / basisTotal) * 100)) : 0;

    // Progres terima: qty terima vs qty PO (atau qty faktur beli)
    const qtyPoTotal = list.reduce((s, r) => s + (Number(r.qtyPO) || 0), 0);
    const qtyFakturBeliTotal = list.reduce((s, r) => s + (Number(r.qtyFakturBeli) || 0), 0);
    const basisTerima = qtyPoTotal > 0 ? qtyPoTotal : qtyFakturBeliTotal;
    const qtyTerimaTotal = list.reduce((s, r) => s + (Number(r.qtyTerima) || 0), 0);
    const progressTerima = basisTerima > 0
      ? Math.min(100, Math.round((qtyTerimaTotal / basisTerima) * 100))
      : (qtyTerimaTotal > 0 ? 100 : 0);

    return {
      list,
      qtySoTotal: basisTotal,
      qtyKirimTotal,
      progressBarang,
      qtyPoTotal: basisTerima,
      qtyTerimaTotal,
      progressTerima
    };
  },

  pushDoc(bucket, key, doc, nilai) {
    bucket[key].count += 1;
    bucket[key].nilai += nilai;
    bucket[key].docs.push(doc);
  },

  buildLaporanProyek(opts = {}) {
    const bulan = opts.bulan ?? '';
    const tahun = opts.tahun ?? '';
    const onlyId = opts.proyekId ? String(opts.proyekId) : '';

    const projects = (DB.get('proyek') || []).filter(p => !onlyId || String(p.id) === onlyId);
    const map = {};
    projects.forEach(p => {
      map[String(p.id)] = {
        proyekId: String(p.id),
        noProyek: p.noProyek || '',
        namaProyek: p.namaProyek || '',
        nilaiProyek: Number(p.nilaiProyek) || 0,
        tglMulai: p.tglMulai || '',
        tglBerakhir: p.tglBerakhir || '',
        ...this.emptyBucket()
      };
    });

    const ensure = (pid) => {
      if (!pid) return null;
      const id = String(pid);
      if (!map[id]) {
        if (onlyId && id !== onlyId) return null;
        const p = DB.find('proyek', id);
        if (!p && onlyId) return null;
        map[id] = {
          proyekId: id,
          noProyek: p?.noProyek || '',
          namaProyek: p?.namaProyek || '(Proyek tidak di master)',
          nilaiProyek: Number(p?.nilaiProyek) || 0,
          tglMulai: p?.tglMulai || '',
          tglBerakhir: p?.tglBerakhir || '',
          ...this.emptyBucket()
        };
      }
      return map[id];
    };

    const inP = (tgl) => this.inPeriod(tgl, bulan, tahun);

    (DB.get('suratPesanan') || []).forEach(d => {
      if (!d.proyekId || !inP(d.tanggal)) return;
      const b = ensure(d.proyekId);
      if (b) this.pushDoc(b, 'so', d, this.docNilai(d));
    });
    (DB.get('orderPembelian') || []).forEach(d => {
      if (!d.proyekId || !inP(d.tanggal)) return;
      const b = ensure(d.proyekId);
      if (b) this.pushDoc(b, 'po', d, this.docNilai(d));
    });
    (DB.get('penerimaan') || []).forEach(d => {
      if (!d.proyekId || !inP(d.tanggal)) return;
      const b = ensure(d.proyekId);
      if (!b) return;
      let nilai = this.docNilai(d);
      if (!nilai && d.items) {
        nilai = d.items.reduce((s, it) => s + (Number(it.kuantitas) || 0) * (Number(it.harga) || Number(it.unitCost) || 0), 0);
      }
      this.pushDoc(b, 'penerimaan', d, nilai);
    });
    (DB.get('pengiriman') || []).forEach(d => {
      if (!d.proyekId || !inP(d.tanggal)) return;
      const b = ensure(d.proyekId);
      if (!b) return;
      let nilai = this.docNilai(d);
      if (!nilai && d.items) {
        nilai = d.items.reduce((s, it) => s + (Number(it.kuantitas) || 0) * (Number(it.harga) || Number(it.unitCost) || 0), 0);
      }
      this.pushDoc(b, 'pengiriman', d, nilai);
    });
    (DB.get('penjualan') || []).forEach(d => {
      if (!d.proyekId || !inP(d.tanggal)) return;
      const b = ensure(d.proyekId);
      if (b) this.pushDoc(b, 'penjualan', d, this.docNilai(d));
    });
    (DB.get('pembelian') || []).forEach(d => {
      if (!d.proyekId || !inP(d.tanggal)) return;
      const b = ensure(d.proyekId);
      if (b) this.pushDoc(b, 'pembelian', d, this.docNilai(d));
    });

    (DB.get('kasbank') || []).forEach(kb => {
      if (!inP(kb.tanggal)) return;
      const pid = this.getProjectIdFromKasBank(kb);
      if (!pid) return;
      const b = ensure(pid);
      if (!b) return;
      const nilai = Number(kb.nilai) || 0;
      if (kb.tipe === 'Penerimaan Piutang') this.pushDoc(b, 'bayarPiutang', kb, nilai);
      else if (kb.tipe === 'Pembayaran Hutang') this.pushDoc(b, 'bayarHutang', kb, nilai);
    });

    // Outstanding: all-time on project invoices (not only period) — more useful for OS
    Object.values(map).forEach(b => {
      let piutangOs = 0;
      let hutangOs = 0;
      (DB.get('penjualan') || []).forEach(d => {
        if (String(d.proyekId) !== b.proyekId) return;
        piutangOs += Utils.getPiutangOutstanding(d.id);
      });
      (DB.get('pembelian') || []).forEach(d => {
        if (String(d.proyekId) !== b.proyekId) return;
        hutangOs += Utils.getHutangOutstanding(d.id);
      });
      b.piutangOs = piutangOs;
      b.hutangOs = hutangOs;
      b.marginFaktur = b.penjualan.nilai - b.pembelian.nilai;
      b.marginKas = b.bayarPiutang.nilai - b.bayarHutang.nilai;
      const soN = b.so.nilai || 0;
      b.progressKirim = soN > 0 ? Math.min(100, Math.round((b.pengiriman.nilai / soN) * 100)) : (b.pengiriman.count ? 100 : 0);
      const fj = b.penjualan.nilai || 0;
      b.progressBayar = fj > 0 ? Math.min(100, Math.round((b.bayarPiutang.nilai / fj) * 100)) : 0;
      const brg = this.buildBarangForProject(b.proyekId);
      b.barang = brg.list;
      b.qtySoTotal = brg.qtySoTotal;
      b.qtyKirimTotal = brg.qtyKirimTotal;
      b.progressBarang = brg.progressBarang;
      b.qtyPoTotal = brg.qtyPoTotal || 0;
      b.qtyTerimaTotal = brg.qtyTerimaTotal || 0;
      b.progressTerima = brg.progressTerima || 0;
    });

    const rows = Object.values(map).sort((a, b) =>
      String(a.noProyek).localeCompare(String(b.noProyek), undefined, { numeric: true })
    );

    const totals = rows.reduce((t, r) => {
      t.nilaiProyek += r.nilaiProyek;
      t.so += r.so.nilai; t.po += r.po.nilai;
      t.penerimaan += r.penerimaan.nilai; t.pengiriman += r.pengiriman.nilai;
      t.penjualan += r.penjualan.nilai; t.pembelian += r.pembelian.nilai;
      t.bayarPiutang += r.bayarPiutang.nilai; t.bayarHutang += r.bayarHutang.nilai;
      t.piutangOs += r.piutangOs; t.hutangOs += r.hutangOs;
      t.marginFaktur += r.marginFaktur; t.marginKas += r.marginKas;
      return t;
    }, {
      nilaiProyek: 0, so: 0, po: 0, penerimaan: 0, pengiriman: 0,
      penjualan: 0, pembelian: 0, bayarPiutang: 0, bayarHutang: 0,
      piutangOs: 0, hutangOs: 0, marginFaktur: 0, marginKas: 0
    });

    return { rows, totals, bulan, tahun };
  },

  periodeLabel(f) {
    const months = {
      '01': 'Januari', '02': 'Februari', '03': 'Maret', '04': 'April',
      '05': 'Mei', '06': 'Juni', '07': 'Juli', '08': 'Agustus',
      '09': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember'
    };
    if (f.bulan && f.tahun) return `${months[f.bulan] || f.bulan} ${f.tahun}`;
    if (f.tahun) return `Tahun ${f.tahun}`;
    return 'Semua periode';
  },

  /**
   * Muat transaksi terkait proyek dari server ke cache (laporan butuh data penuh, bukan partial page).
   */
  async ensureReportData() {
    if (typeof DB.ensureCollections === 'function') {
      await DB.ensureCollections([
        'proyek', 'orderPembelian', 'penerimaan', 'pembelian',
        'suratPesanan', 'pengiriman', 'penjualan', 'kasbank', 'jurnal'
      ], { limit: 150, maxAgeMs: 30_000 });
    }
  },

  async fetchProyekBiaya(f = {}) {
    if (!(DB.isServerMode && DB.token)) return null;
    try {
      const q = new URLSearchParams();
      if (f.tahun) q.set('tahun', f.tahun);
      if (f.bulan) q.set('bulan', f.bulan);
      if (f.proyekId || f.detailId) q.set('proyekId', f.proyekId || f.detailId);
      const res = await fetch('/api/laporan/proyek-biaya?' + q.toString(), {
        headers: { Authorization: 'Bearer ' + DB.token, Accept: 'application/json' },
        cache: 'no-store'
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || res.status);
      return json;
    } catch (e) {
      console.warn('fetchProyekBiaya', e);
      return null;
    }
  },

  async render(container) {
    container.innerHTML = '<div class="flex justify-center py-16"><i class="fas fa-spinner fa-spin text-2xl text-primary-500"></i></div>';
    try {
      await this.ensureReportData();
      const f = this.getFilter();
      const biaya = await this.fetchProyekBiaya(f);
      this._biayaCache = biaya;
      if (f.detailId) this.renderDetail(container, f);
      else this.renderList(container, f);
    } catch (err) {
      console.error(err);
      container.innerHTML = `<div class="bg-red-50 text-red-700 p-4 rounded-lg">Error: ${Utils.escapeHtml(err.message)}</div>`;
    }
  },

  renderList(container, f) {
    const data = this.buildLaporanProyek(f);
    // Merge biaya server (Fase B)
    const biayaMap = {};
    (this._biayaCache?.rows || []).forEach(r => { biayaMap[String(r.proyekId)] = r; });
    data.rows.forEach(r => {
      const b = biayaMap[String(r.proyekId)];
      if (b) {
        r.bebanLain = b.bebanLain || 0;
        r.bebanKas = b.bebanKas || 0;
        r.bebanJurnal = b.bebanJurnal || 0;
        r.totalBiaya = b.totalBiaya != null ? b.totalBiaya : (r.bebanLain || 0);
        r.marginPenuh = b.marginPenuh != null ? b.marginPenuh : ((r.penjualan?.nilai || 0) - (r.pembelian?.nilai || 0) - (r.bebanLain || 0));
        r._biayaDocs = b.docs;
      } else {
        r.bebanLain = r.bebanLain || 0;
        r.totalBiaya = r.bebanLain || 0;
        r.marginPenuh = (r.penjualan?.nilai || 0) - (r.pembelian?.nilai || 0) - (r.bebanLain || 0);
      }
    });
    if (data.totals) {
      data.totals.bebanLain = data.rows.reduce((s, r) => s + (r.bebanLain || 0), 0);
      data.totals.totalBiaya = data.rows.reduce((s, r) => s + (r.totalBiaya || 0), 0);
      data.totals.marginPenuh = data.rows.reduce((s, r) => s + (r.marginPenuh || 0), 0);
    }
    const label = this.periodeLabel(f);
    // hitung dokumen tanpa proyek (debug user)
    const noProjCount = ['orderPembelian','penerimaan','pembelian']
      .reduce((n, col) => n + (DB.get(col) || []).filter(d => !d.proyekId).length, 0);

    const now = new Date();
    const years = [];
    for (let y = now.getFullYear() + 1; y >= now.getFullYear() - 12; y--) years.push(y);
    const months = [
      { v: '', l: 'Semua bulan' },
      { v: '01', l: 'Januari' }, { v: '02', l: 'Februari' }, { v: '03', l: 'Maret' },
      { v: '04', l: 'April' }, { v: '05', l: 'Mei' }, { v: '06', l: 'Juni' },
      { v: '07', l: 'Juli' }, { v: '08', l: 'Agustus' }, { v: '09', l: 'September' },
      { v: '10', l: 'Oktober' }, { v: '11', l: 'November' }, { v: '12', l: 'Desember' }
    ];
    const proyekOpts = (DB.get('proyek') || []).map(p =>
      `<option value="${p.id}" ${String(f.proyekId) === String(p.id) ? 'selected' : ''}>${Utils.escapeHtml(p.noProyek)} — ${Utils.escapeHtml(p.namaProyek)}</option>`
    ).join('');

    const rows = data.rows.map(r => `
      <tr class="hover:bg-gray-50">
        <td class="font-mono text-sm whitespace-nowrap">${Utils.escapeHtml(r.noProyek)}</td>
        <td>
          <button type="button" class="text-primary-600 hover:underline font-medium text-left"
            onclick="LaporanProyek.openDetail('${r.proyekId}')">${Utils.escapeHtml(r.namaProyek)}</button>
        </td>
        <td class="text-right text-sm">${Utils.formatRupiah(r.nilaiProyek)}</td>
        <td class="text-right text-sm" title="${r.so.count} dok">${Utils.formatRupiah(r.so.nilai)}</td>
        <td class="text-right text-sm" title="${r.po.count} dok">${Utils.formatRupiah(r.po.nilai)}</td>
        <td class="text-right text-sm">${Utils.formatRupiah(r.penjualan.nilai)}</td>
        <td class="text-right text-sm">${Utils.formatRupiah(r.pembelian.nilai)}</td>
        <td class="text-right text-sm text-orange-700">${Utils.formatRupiah(r.bebanLain || 0)}</td>
        <td class="text-right text-sm font-medium">${Utils.formatRupiah(r.totalBiaya || 0)}</td>
        <td class="text-right text-sm text-green-700">${Utils.formatRupiah(r.bayarPiutang.nilai)}</td>
        <td class="text-right text-sm text-red-600">${Utils.formatRupiah(r.bayarHutang.nilai)}</td>
        <td class="text-right text-sm text-amber-600">${Utils.formatRupiah(r.piutangOs)}</td>
        <td class="text-right text-sm text-amber-700">${Utils.formatRupiah(r.hutangOs)}</td>
        <td class="text-center text-sm">
          <div class="inline-flex flex-col items-center gap-0.5 min-w-[72px]">
            <span class="font-semibold ${(r.progressTerima||0) >= 100 ? 'text-green-700' : (r.progressTerima||0) > 0 ? 'text-amber-600' : 'text-gray-500'}">${r.progressTerima||0}%</span>
            <div class="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden">
              <div class="h-full ${(r.progressTerima||0) >= 100 ? 'bg-green-500' : 'bg-sky-500'}" style="width:${Math.min(100, r.progressTerima||0)}%"></div>
            </div>
            <span class="text-[10px] text-gray-400">${r.qtyTerimaTotal||0}/${r.qtyPoTotal||0}</span>
          </div>
        </td>
        <td class="text-center text-sm">
          <div class="inline-flex flex-col items-center gap-0.5 min-w-[72px]">
            <span class="font-semibold ${r.progressBarang >= 100 ? 'text-green-700' : r.progressBarang > 0 ? 'text-amber-600' : 'text-gray-500'}">${r.progressBarang}%</span>
            <div class="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden">
              <div class="h-full ${r.progressBarang >= 100 ? 'bg-green-500' : 'bg-primary-500'}" style="width:${Math.min(100, r.progressBarang)}%"></div>
            </div>
            <span class="text-[10px] text-gray-400">${r.qtyKirimTotal}/${r.qtySoTotal}</span>
          </div>
        </td>
        <td class="text-right text-sm font-medium ${r.marginFaktur >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(r.marginFaktur)}</td>
        <td class="text-right text-sm font-medium ${(r.marginPenuh||0) >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(r.marginPenuh || 0)}</td>
        <td class="text-right text-sm ${r.marginKas >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(r.marginKas)}</td>
      </tr>
    `).join('') || `<tr><td colspan="17" class="text-center text-gray-400 py-10">Belum ada data proyek / transaksi bertag proyek pada periode ini. Isi <strong>Proyek</strong> di SO &amp; PO.</td></tr>`;

    const t = data.totals;
    container.innerHTML = `
      <div class="space-y-4 print-area">
        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start no-print">
            <div>
              <h3 class="font-semibold">Laporan Proyek</h3>
          <p class="text-xs text-amber-700 mt-1">Hanya dokumen yang mengisi field <strong>Proyek</strong> yang masuk laporan. PO / Penerimaan / Faktur tanpa proyek tidak dihitung.${typeof noProjCount !== 'undefined' && noProjCount ? ' <span class="font-medium">(' + noProjCount + ' dok. pembelian tanpa proyek di cache)</span>' : ''}</p>
              <p class="text-xs text-gray-500 mt-1">Tracking SO → Kirim → Faktur → Bayar Piutang · PO → Terima → Faktur → Bayar Hutang · <strong>${Utils.escapeHtml(label)}</strong></p>
            </div>
            <div class="flex flex-wrap items-end gap-2">
              <div>
                <label class="text-xs text-gray-500 block mb-1">Bulan</label>
                <select id="lp-bulan" class="border rounded-lg px-2 py-1.5 text-sm" onchange="LaporanProyek.applyFilter()">
                  ${months.map(m => `<option value="${m.v}" ${String(f.bulan) === m.v ? 'selected' : ''}>${m.l}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Tahun</label>
                <select id="lp-tahun" class="border rounded-lg px-2 py-1.5 text-sm" onchange="LaporanProyek.applyFilter()">
                  ${years.map(y => `<option value="${y}" ${String(f.tahun) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="text-xs text-gray-500 block mb-1">Proyek</label>
                <select id="lp-proyek" class="border rounded-lg px-2 py-1.5 text-sm min-w-[160px]" onchange="LaporanProyek.applyFilter()">
                  <option value="">Semua</option>
                  ${proyekOpts}
                </select>
              </div>
              <button type="button" onclick="LaporanProyek.exportExcel()" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm">
                <i class="fas fa-file-excel"></i> Excel
              </button>
              <button type="button" onclick="window.print()" class="px-3 py-1.5 bg-gray-700 text-white rounded-lg text-sm">
                <i class="fas fa-print"></i> Cetak
              </button>
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="data-table w-full text-sm">
              <thead>
                <tr>
                  <th>No</th><th>Nama Proyek</th><th class="text-right">Kontrak</th>
                  <th class="text-right">SO</th><th class="text-right">PO</th>
                  <th class="text-right">Faktur Jual</th><th class="text-right">Faktur Beli</th>
                  <th class="text-right">Beban Lain</th><th class="text-right">Total Biaya</th>
                  <th class="text-right">Bayar Piutang</th><th class="text-right">Bayar Hutang</th>
                  <th class="text-right">Piutang OS</th><th class="text-right">Hutang OS</th>
                  <th class="text-center">Progres Terima</th>
                  <th class="text-center">Progres Kirim</th>
                  <th class="text-right">Margin Faktur</th><th class="text-right">Margin Penuh</th><th class="text-right">Margin Kas</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
              <tfoot>
                <tr class="font-bold bg-gray-50 border-t-2">
                  <td colspan="2" class="p-2 text-right">TOTAL</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.nilaiProyek)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.so)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.po)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.penjualan)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.pembelian)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.bebanLain || 0)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.totalBiaya || 0)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.bayarPiutang)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.bayarHutang)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.piutangOs)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.hutangOs)}</td>
                  <td class="p-2 text-center text-gray-400">—</td>
                  <td class="p-2 text-center text-gray-400">—</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.marginFaktur)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.marginPenuh || 0)}</td>
                  <td class="p-2 text-right">${Utils.formatRupiah(t.marginKas)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p class="px-5 py-2 text-xs text-gray-400 no-print">Klik nama proyek untuk detail. Progres Terima = qty terima / qty PO. Progres Kirim = qty kirim / qty SO. Biaya / Beban lain = kas keluar + jurnal beban (bertag proyek), tanpa faktur beli. Margin penuh = jual − faktur beli − biaya. Margin kas = piutang masuk − hutang keluar − kas beban.</p>
        </div>
      </div>`;
  },

  renderDetail(container, f) {
    const data = this.buildLaporanProyek({ ...f, proyekId: f.detailId });
    const r = data.rows[0];
    if (!r) {
      container.innerHTML = `<div class="p-6"><p class="text-gray-500">Proyek tidak ditemukan.</p>
        <button class="mt-2 text-primary-600" onclick="LaporanProyek.closeDetail()">← Kembali</button></div>`;
      return;
    }
    const bRow = (this._biayaCache?.rows || []).find(x => String(x.proyekId) === String(r.proyekId));
    if (bRow) {
      r.bebanLain = bRow.bebanLain || 0;
      r.bebanKas = bRow.bebanKas || 0;
      r.bebanJurnal = bRow.bebanJurnal || 0;
      r.totalBiaya = bRow.totalBiaya || 0;
      r.marginPenuh = bRow.marginPenuh || 0;
      r._biayaDocs = bRow.docs || {};
    }
    const tab = f.detailTab || 'ringkas';
    const tabs = [
      { id: 'ringkas', l: 'Ringkas' },
      { id: 'biaya', l: 'Biaya' },
      { id: 'barang', l: 'Barang & Progres' },
      { id: 'so', l: 'SO' },
      { id: 'po', l: 'PO' },
      { id: 'penerimaan', l: 'Penerimaan' },
      { id: 'pengiriman', l: 'Pengiriman' },
      { id: 'faktur', l: 'Faktur' },
      { id: 'pelunasan', l: 'Pelunasan' }
    ];

    const docTable = (docs, cols) => {
      if (!docs.length) return `<p class="text-sm text-gray-400 py-6 text-center">Tidak ada dokumen di periode ini</p>`;
      const head = cols.map(c => `<th class="${c.right ? 'text-right' : ''}">${c.l}</th>`).join('');
      const body = docs.map(d => {
        const tds = cols.map(c => {
          let v = c.get(d);
          if (c.rupiah) v = Utils.formatRupiah(v);
          else if (c.date) v = Utils.formatDate(v);
          else v = Utils.escapeHtml(v ?? '—');
          return `<td class="${c.right ? 'text-right' : ''} text-sm">${v}</td>`;
        }).join('');
        return `<tr>${tds}</tr>`;
      }).join('');
      return `<div class="overflow-x-auto"><table class="data-table w-full"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
    };

    let tabBody = '';
    if (tab === 'ringkas') {
      const totalBiaya = r.totalBiaya != null ? r.totalBiaya : (r.bebanLain || 0);
      const marginPenuh = r.marginPenuh != null ? r.marginPenuh : ((r.penjualan?.nilai || 0) - (r.pembelian?.nilai || 0) - totalBiaya);
      tabBody = `
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-4">
          <div class="bg-gray-50 rounded-lg p-3 border border-gray-100">
            <p class="text-xs text-gray-500">Nilai Kontrak</p>
            <p class="font-semibold text-gray-900">${Utils.formatRupiah(r.nilaiProyek)}</p>
          </div>
          <div class="bg-green-50 rounded-lg p-3 border border-green-100">
            <p class="text-xs text-green-700">Faktur Jual</p>
            <p class="font-semibold text-green-800">${Utils.formatRupiah(r.penjualan.nilai)}</p>
          </div>
          <div class="bg-red-50 rounded-lg p-3 border border-red-100">
            <p class="text-xs text-red-600">Faktur Beli</p>
            <p class="font-semibold text-red-700">${Utils.formatRupiah(r.pembelian.nilai)}</p>
          </div>
          <div class="bg-orange-50 rounded-lg p-3 border border-orange-100">
            <p class="text-xs text-orange-800">Biaya</p>
            <p class="font-semibold text-orange-900">${Utils.formatRupiah(totalBiaya)}</p>
            <p class="text-[10px] text-orange-700/80 mt-0.5">Kas + jurnal beban</p>
          </div>
          <div class="bg-primary-50 rounded-lg p-3 border border-primary-100">
            <p class="text-xs text-primary-700">Margin</p>
            <p class="font-bold ${marginPenuh >= 0 ? 'text-green-700' : 'text-red-600'}">${Utils.formatRupiah(marginPenuh)}</p>
            <p class="text-[10px] text-primary-600/80 mt-0.5">Jual − beli − biaya</p>
          </div>
          <div class="bg-amber-50 rounded-lg p-3 border border-amber-100">
            <p class="text-xs text-amber-700">Piutang OS</p>
            <p class="font-semibold text-amber-900">${Utils.formatRupiah(r.piutangOs)}</p>
          </div>
          <div class="bg-amber-50 rounded-lg p-3 border border-amber-100">
            <p class="text-xs text-amber-800">Hutang OS</p>
            <p class="font-semibold text-amber-950">${Utils.formatRupiah(r.hutangOs)}</p>
          </div>
          <div class="bg-emerald-50 rounded-lg p-3 border border-emerald-100">
            <p class="text-xs text-emerald-700">Bayar Piutang</p>
            <p class="font-semibold text-emerald-800">${Utils.formatRupiah(r.bayarPiutang.nilai)}</p>
          </div>
          <div class="bg-rose-50 rounded-lg p-3 border border-rose-100">
            <p class="text-xs text-rose-600">Bayar Hutang</p>
            <p class="font-semibold text-rose-700">${Utils.formatRupiah(r.bayarHutang.nilai)}</p>
          </div>
        </div>
        <div class="text-sm space-y-2 border rounded-lg p-4 bg-slate-50">
          <p><strong>Pipeline jual:</strong> SO ${r.so.count} → Kirim ${r.pengiriman.count} → Faktur ${r.penjualan.count} → Bayar Piutang ${r.bayarPiutang.count}</p>
          <p><strong>Pipeline beli:</strong> PO ${r.po.count} → Terima ${r.penerimaan.count} → Faktur ${r.pembelian.count} → Bayar Hutang ${r.bayarHutang.count}</p>
          <p><strong>Progress nilai kirim vs SO:</strong> ${r.progressKirim}% · <strong>Progress qty barang:</strong> ${r.progressBarang}% (${r.qtyKirimTotal}/${r.qtySoTotal}) · <strong>Bayar vs faktur:</strong> ${r.progressBayar}%</p>
          <p><strong>Margin penuh:</strong> <span class="${(r.marginPenuh != null ? r.marginPenuh : r.marginFaktur) >= 0 ? 'text-green-700' : 'text-red-600'} font-semibold">${Utils.formatRupiah(r.marginPenuh != null ? r.marginPenuh : r.marginFaktur)}</span>
            · <strong>Margin kas:</strong> <span class="${r.marginKas >= 0 ? 'text-green-700' : 'text-red-600'} font-semibold">${Utils.formatRupiah(r.marginKas)}</span></p>
          ${(r.barang || []).length ? `
          <div class="mt-3 overflow-x-auto">
            <p class="text-xs font-medium text-gray-600 mb-1">Ringkas barang (qty)</p>
            <table class="data-table w-full text-xs">
              <thead><tr><th>Barang</th><th class="text-right">SO</th><th class="text-right">Kirim</th><th class="text-right">Sisa</th><th class="text-center">Progres</th></tr></thead>
              <tbody>
                ${r.barang.slice(0, 8).map(it => `
                  <tr>
                    <td>${Utils.escapeHtml(it.kode ? it.kode + ' — ' : '')}${Utils.escapeHtml(it.nama)}</td>
                    <td class="text-right">${it.basis}</td>
                    <td class="text-right">${it.qtyKirim}</td>
                    <td class="text-right">${it.sisa}</td>
                    <td class="text-center font-medium ${it.progress >= 100 ? 'text-green-700' : it.progress > 0 ? 'text-amber-600' : ''}">${it.progress}%</td>
                  </tr>`).join('')}
              </tbody>
            </table>
            ${r.barang.length > 8 ? `<p class="text-xs text-gray-400 mt-1">+${r.barang.length - 8} item lain — lihat tab <button type="button" class="text-primary-600 underline" onclick="LaporanProyek.setTab('barang')">Barang &amp; Progres</button></p>` : ''}
          </div>` : '<p class="text-xs text-gray-400 mt-2">Belum ada line item SO/pengiriman untuk proyek ini.</p>'}
        </div>`;
    } else if (tab === 'biaya') {
      const docs = r._biayaDocs || {};
      const docMini = (title, list) => {
        const arr = list || [];
        if (!arr.length) return `<div class="mb-4"><h5 class="font-medium text-sm mb-1">${title}</h5><p class="text-xs text-gray-400">Tidak ada</p></div>`;
        return `<div class="mb-4"><h5 class="font-medium text-sm mb-1">${title} (${arr.length})</h5>
          <table class="data-table w-full text-xs"><thead><tr><th>Tanggal</th><th>No</th><th>Keterangan</th><th class="text-right">Nilai</th></tr></thead>
          <tbody>${arr.map(d => `<tr>
            <td>${Utils.formatDate(d.tanggal)}</td>
            <td class="font-mono">${Utils.escapeHtml(d.no || '')}</td>
            <td>${Utils.escapeHtml(d.keterangan || '')}</td>
            <td class="text-right">${Utils.formatRupiah(d.nilai)}</td>
          </tr>`).join('')}</tbody></table></div>`;
      };
      tabBody = `
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <div class="bg-white border rounded-lg p-3"><p class="text-xs text-gray-500">Faktur Beli</p><p class="font-semibold">${Utils.formatRupiah(r.pembelian?.nilai || bRow?.pembelian || 0)}</p></div>
          <div class="bg-orange-50 border rounded-lg p-3"><p class="text-xs text-orange-800">Beban Kas</p><p class="font-semibold">${Utils.formatRupiah(r.bebanKas || 0)}</p></div>
          <div class="bg-orange-50 border rounded-lg p-3"><p class="text-xs text-orange-800">Beban Jurnal</p><p class="font-semibold">${Utils.formatRupiah(r.bebanJurnal || 0)}</p></div>
          <div class="bg-slate-100 border rounded-lg p-3"><p class="text-xs text-gray-600">Total Biaya (tanpa faktur beli)</p><p class="font-bold">${Utils.formatRupiah(r.totalBiaya || 0)}</p></div>
          <div class="bg-green-50 border rounded-lg p-3"><p class="text-xs text-green-800">Faktur Jual</p><p class="font-semibold">${Utils.formatRupiah(r.penjualan?.nilai || bRow?.penjualan || 0)}</p></div>
          <div class="bg-green-50 border rounded-lg p-3 col-span-2"><p class="text-xs text-green-800">Margin Penuh (jual − beli − biaya)</p><p class="font-bold ${(r.marginPenuh||0)>=0?'text-green-700':'text-red-600'}">${Utils.formatRupiah(r.marginPenuh || 0)}</p></div>
        </div>
        <p class="text-xs text-gray-500 mb-3">Bayar hutang tidak dihitung sebagai beban lain (hindari dobel dengan faktur beli). Hanya dokumen bertag <strong>Proyek</strong>.</p>
        ${docMini('Faktur Pembelian', docs.pembelian)}
        ${docMini('Pengeluaran Kas (beban)', docs.bebanKas)}
        ${docMini('Jurnal Beban (akun 5-xxxx)', docs.bebanJurnal)}
      `;
    } else if (tab === 'barang') {
      const items = r.barang || [];
      tabBody = items.length ? `
        <div class="mb-3 flex flex-wrap gap-3 text-sm">
          <div class="bg-primary-50 rounded-lg px-3 py-2">Progres qty: <strong>${r.progressBarang}%</strong> (${r.qtyKirimTotal} / ${r.qtySoTotal})</div>
          <div class="bg-gray-50 rounded-lg px-3 py-2">${items.length} jenis barang</div>
        </div>
        <div class="overflow-x-auto">
          <table class="data-table w-full text-sm">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nama Barang</th>
                <th>Satuan</th>
                <th class="text-right">Qty SO</th>
                <th class="text-right">Qty PO</th>
                <th class="text-right">Qty Terima</th>
                <th class="text-right">Qty Kirim</th>
                <th class="text-right">Qty Faktur Jual</th>
                <th class="text-right">Sisa Kirim</th>
                <th class="text-center">Progres Kirim</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(it => `
                <tr>
                  <td class="font-mono text-xs">${Utils.escapeHtml(it.kode || '—')}</td>
                  <td>${Utils.escapeHtml(it.nama)}</td>
                  <td class="text-xs text-gray-500">${Utils.escapeHtml(it.satuan || '—')}</td>
                  <td class="text-right">${it.qtySO || '—'}</td>
                  <td class="text-right">${it.qtyPO || '—'}</td>
                  <td class="text-right">${it.qtyTerima || '—'}</td>
                  <td class="text-right font-medium">${it.qtyKirim || 0}</td>
                  <td class="text-right">${it.qtyFakturJual || '—'}</td>
                  <td class="text-right ${it.sisa > 0 ? 'text-amber-600 font-medium' : 'text-green-700'}">${it.sisa}</td>
                  <td class="text-center">
                    <div class="inline-flex flex-col items-center gap-0.5">
                      <span class="font-semibold ${it.progress >= 100 ? 'text-green-700' : it.progress > 0 ? 'text-amber-600' : 'text-gray-500'}">${it.progress}%</span>
                      <div class="w-20 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div class="h-full ${it.progress >= 100 ? 'bg-green-500' : 'bg-primary-500'}" style="width:${Math.min(100, it.progress)}%"></div>
                      </div>
                    </div>
                  </td>
                  <td><span class="badge ${it.status === 'Selesai' ? 'badge-success' : it.status === 'Sebagian' ? 'badge-warning' : 'badge-info'}">${it.status}</span></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
        <p class="text-xs text-gray-400 mt-3">Progres kirim = Qty Kirim ÷ Qty SO (atau Qty Faktur Jual jika SO kosong). Data qty tidak dibatasi filter periode agar progres tetap akurat.</p>`
        : `<p class="text-sm text-gray-400 py-8 text-center">Belum ada daftar barang. Buat SO/PO/pengiriman dengan line item dan tag proyek.</p>`;
    } else if (tab === 'so') {
      tabBody = docTable(r.so.docs, [
        { l: 'Tanggal', get: d => d.tanggal, date: true },
        { l: 'No. SO', get: d => d.noSO || d.noTransaksi },
        { l: 'Pelanggan', get: d => d.namaPelanggan },
        { l: 'Status', get: d => d.status || '—' },
        { l: 'Nilai', get: d => this.docNilai(d), rupiah: true, right: true }
      ]);
    } else if (tab === 'po') {
      tabBody = docTable(r.po.docs, [
        { l: 'Tanggal', get: d => d.tanggal, date: true },
        { l: 'No. PO', get: d => d.noPO || d.noTransaksi },
        { l: 'Pemasok', get: d => d.namaPemasok },
        { l: 'Status', get: d => d.status || '—' },
        { l: 'Nilai', get: d => this.docNilai(d), rupiah: true, right: true }
      ]);
    } else if (tab === 'penerimaan') {
      tabBody = docTable(r.penerimaan.docs, [
        { l: 'Tanggal', get: d => d.tanggal, date: true },
        { l: 'No', get: d => d.noTransaksi },
        { l: 'Pemasok', get: d => d.namaPemasok },
        { l: 'No. PO', get: d => d.noPO || '—' },
        { l: 'Nilai', get: d => this.docNilai(d) || (d.items || []).reduce((s, it) => s + (Number(it.kuantitas) || 0) * (Number(it.unitCost) || Number(it.harga) || 0), 0), rupiah: true, right: true }
      ]);
    } else if (tab === 'pengiriman') {
      tabBody = docTable(r.pengiriman.docs, [
        { l: 'Tanggal', get: d => d.tanggal, date: true },
        { l: 'No', get: d => d.noTransaksi },
        { l: 'Pelanggan', get: d => d.namaPelanggan },
        { l: 'No. SO', get: d => d.noSO || '—' },
        { l: 'Nilai', get: d => this.docNilai(d), rupiah: true, right: true }
      ]);
    } else if (tab === 'faktur') {
      const jual = r.penjualan.docs.map(d => ({ ...d, _jenis: 'Jual' }));
      const beli = r.pembelian.docs.map(d => ({ ...d, _jenis: 'Beli' }));
      tabBody = docTable([...jual, ...beli].sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal))), [
        { l: 'Tanggal', get: d => d.tanggal, date: true },
        { l: 'Jenis', get: d => d._jenis },
        { l: 'No', get: d => d.noTransaksi },
        { l: 'Lawan', get: d => d.namaPelanggan || d.namaPemasok || '—' },
        { l: 'Nilai', get: d => this.docNilai(d), rupiah: true, right: true }
      ]);
    } else if (tab === 'pelunasan') {
      const all = [
        ...r.bayarPiutang.docs.map(d => ({ ...d, _jenis: 'Bayar Piutang' })),
        ...r.bayarHutang.docs.map(d => ({ ...d, _jenis: 'Bayar Hutang' }))
      ].sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
      tabBody = docTable(all, [
        { l: 'Tanggal', get: d => d.tanggal, date: true },
        { l: 'Jenis', get: d => d._jenis },
        { l: 'No Bukti', get: d => d.noBukti || d.noTransaksi },
        { l: 'Keterangan', get: d => d.keterangan || '—' },
        { l: 'Nilai', get: d => Number(d.nilai) || 0, rupiah: true, right: true }
      ]);
    }

    container.innerHTML = `
      <div class="space-y-4">
        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-2 items-start">
            <div>
              <button type="button" class="text-sm text-primary-600 mb-1 no-print" onclick="LaporanProyek.closeDetail()">
                <i class="fas fa-arrow-left"></i> Kembali ke daftar
              </button>
              <h3 class="font-semibold">${Utils.escapeHtml(r.noProyek)} — ${Utils.escapeHtml(r.namaProyek)}</h3>
              <p class="text-xs text-gray-500">Periode laporan: ${Utils.escapeHtml(this.periodeLabel(f))}</p>
            </div>
          </div>
          <div class="px-5 py-2 border-b flex flex-wrap gap-1 no-print">
            ${tabs.map(t => `
              <button type="button" onclick="LaporanProyek.setTab('${t.id}')"
                class="px-3 py-1.5 rounded-lg text-sm ${tab === t.id ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}">${t.l}</button>
            `).join('')}
          </div>
          <div class="p-5">${tabBody}</div>
        </div>
      </div>`;
  },

  exportExcel() {
    const f = this.getFilter();
    const data = this.buildLaporanProyek(f);
    if (!data.rows.length) {
      Utils.showToast('Tidak ada data', 'error');
      return;
    }
    const esc = (v) => {
      const s = v == null ? '' : String(v);
      if (/[;"\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    const lines = [
      'No Proyek;Nama;Kontrak;SO;PO;Terima;Kirim;Faktur Jual;Faktur Beli;Bayar Piutang;Bayar Hutang;Piutang OS;Hutang OS;Margin Faktur;Margin Kas'
    ];
    data.rows.forEach(r => {
      lines.push([
        esc(r.noProyek), esc(r.namaProyek), r.nilaiProyek,
        r.so.nilai, r.po.nilai, r.penerimaan.nilai, r.pengiriman.nilai,
        r.penjualan.nilai, r.pembelian.nilai, r.bayarPiutang.nilai, r.bayarHutang.nilai,
        r.piutangOs, r.hutangOs, r.marginFaktur, r.marginKas
      ].join(';'));
    });
    const t = data.totals;
    lines.push(['TOTAL', '', t.nilaiProyek, t.so, t.po, t.penerimaan, t.pengiriman, t.penjualan, t.pembelian, t.bayarPiutang, t.bayarHutang, t.piutangOs, t.hutangOs, t.marginFaktur, t.marginKas].join(';'));
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `laporan_proyek_${f.tahun || 'all'}${f.bulan ? '-' + f.bulan : ''}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    Utils.showToast('Laporan Proyek diexport');
  }
};

window.LaporanProyek = LaporanProyek;
