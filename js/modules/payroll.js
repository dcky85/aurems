/**
 * Modul Payroll — Gaji Karyawan & Coach
 * Slip gaji per periode, jurnal otomatis, status Draft → Posted → Paid
 */
const PayrollModule = {
  filterPeriod: '',
  filterTipe: '',      // '' | karyawan | coach
  filterStatus: '',    // '' | Draft | Posted | Paid
  filterBranch: '',
  searchQ: '',

  async ensureData() {
    if (typeof CabangModule !== 'undefined' && CabangModule.load) await CabangModule.load();
    if (typeof DB.ensureCollections === 'function') {
      await DB.ensureCollections(
        ['karyawan', 'coach', 'payroll', 'akun', 'jurnal', 'posTransaksi', 'checkin'],
        { limit: 500, maxAgeMs: 20_000 }
      );
    }
  },

  esc(s) {
    if (s == null) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  formatRp(n) {
    if (n == null || n === '' || isNaN(Number(n))) return 'Rp 0';
    return 'Rp ' + Number(n).toLocaleString('id-ID');
  },

  formatDate(d) {
    if (!d) return '—';
    try {
      const dt = new Date(d);
      return isNaN(dt) ? d : dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (_) { return d; }
  },

  formatPeriod(ym) {
    if (!ym) return '—';
    const [y, m] = String(ym).split('-');
    const names = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    return `${names[Number(m)] || m} ${y}`;
  },

  branchLabel(item) {
    if (!item) return '—';
    if (item.branchKode && item.branchNama) return `${item.branchKode}`;
    if (item.branchKode) return item.branchKode;
    if (item.branchNama) return item.branchNama;
    if (item.branch_id) {
      const b = this.getBranches().find(x => String(x.id) === String(item.branch_id));
      if (b) return b.kode || b.nama || '—';
    }
    return '—';
  },

  currentPeriod() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  },

  getBranches() {
    return (typeof CabangModule !== 'undefined' && CabangModule.branches) ? CabangModule.branches : [];
  },

  getKaryawan() {
    let list = DB.get('karyawan') || [];
    const user = DB.currentUser;
    if (user && user.branch_id && !user.isHq && user.role !== 'admin') {
      list = list.filter(k => !k.branch_id || k.branch_id === user.branch_id);
    }
    return list.slice().sort((a, b) =>
      String(a.namaKaryawan || a.nama || '').localeCompare(String(b.namaKaryawan || b.nama || ''))
    );
  },

  getCoaches() {
    let list = DB.get('coach') || [];
    const user = DB.currentUser;
    if (user && user.branch_id && !user.isHq && user.role !== 'admin') {
      list = list.filter(c => !c.branch_id || c.branch_id === user.branch_id);
    }
    return list.slice().sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));
  },

  /** Akun kas/bank (prefix 1-1) */
  getKasAkun() {
    return (DB.get('akun') || []).filter(a => {
      const no = String(a.noAkun || '');
      return no.startsWith('1-1') || /kas|bank/i.test(a.namaAkun || '');
    });
  },

  /** Akun beban (prefix 5-) */
  getBebanAkun() {
    return (DB.get('akun') || []).filter(a => {
      const no = String(a.noAkun || '');
      return no.startsWith('5-') || /beban|gaji|upah/i.test(a.namaAkun || '');
    });
  },

  /** Akun hutang gaji jika ada */
  getHutangGajiAkun() {
    return (DB.get('akun') || []).filter(a =>
      /hutang.*gaji|gaji.*hutang|payable.*salary|salary.*payable/i.test(a.namaAkun || '')
    );
  },

  statusBadge(s) {
    const map = {
      Draft: 'bg-gray-100 text-gray-700',
      Posted: 'bg-blue-100 text-blue-800',
      Paid: 'bg-emerald-100 text-emerald-800'
    };
    return `<span class="inline-flex px-2 py-0.5 rounded text-xs font-medium ${map[s] || 'bg-gray-100 text-gray-600'}">${this.esc(s || 'Draft')}</span>`;
  },

  tipeBadge(t) {
    if (t === 'coach') {
      return '<span class="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-violet-100 text-violet-800">Coach</span>';
    }
    return '<span class="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-sky-100 text-sky-800">Karyawan</span>';
  },

  filteredList() {
    let list = DB.get('payroll') || [];
    const user = DB.currentUser;
    if (user && user.branch_id && !user.isHq && user.role !== 'admin') {
      list = list.filter(p => !p.branch_id || p.branch_id === user.branch_id);
    }
    const q = (this.searchQ || '').trim().toLowerCase();
    if (q) {
      list = list.filter(p =>
        [p.noPayroll, p.namaPerson, p.kodePerson, p.periode, p.keterangan]
          .filter(Boolean).some(v => String(v).toLowerCase().includes(q))
      );
    }
    if (this.filterPeriod) list = list.filter(p => String(p.periode) === this.filterPeriod);
    if (this.filterTipe) list = list.filter(p => p.tipePerson === this.filterTipe);
    if (this.filterStatus) list = list.filter(p => (p.status || 'Draft') === this.filterStatus);
    if (this.filterBranch) list = list.filter(p => String(p.branch_id || '') === String(this.filterBranch));

    return list.slice().sort((a, b) => {
      const d = String(b.periode || '').localeCompare(String(a.periode || ''));
      if (d !== 0) return d;
      return String(b.noPayroll || '').localeCompare(String(a.noPayroll || ''));
    });
  },

  periodOptions() {
    const set = new Set();
    (DB.get('payroll') || []).forEach(p => { if (p.periode) set.add(p.periode); });
    set.add(this.currentPeriod());
    // 6 bulan ke belakang
    const d = new Date();
    for (let i = 0; i < 6; i++) {
      const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
      set.add(x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'));
    }
    return [...set].sort().reverse();
  },

  nextNo() {
    const list = DB.get('payroll') || [];
    const y = new Date().getFullYear();
    const prefix = 'PR' + String(y).slice(-2);
    let max = 0;
    list.forEach(p => {
      const no = String(p.noPayroll || '');
      if (no.startsWith(prefix)) {
        const n = parseInt(no.slice(prefix.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    });
    return prefix + String(max + 1).padStart(4, '0');
  },

  calcTotals(row) {
    const gajiPokok = Math.round(Number(row.gajiPokok) || 0);
    const tunjangan = Math.round(Number(row.tunjangan) || 0);
    const lembur = Math.round(Number(row.lembur) || 0);
    const bonus = Math.round(Number(row.bonus) || 0);
    const bonusClosing = Math.round(Number(row.bonusClosing) || 0);
    const honorSesi = Math.round(Number(row.honorSesi) || 0);
    const honorGroup = Math.round(Number(row.honorGroup) || 0);
    const potongan = Math.round(Number(row.potongan) || 0);
    const pph = Math.round(Number(row.pph) || 0);
    const totalPendapatan = gajiPokok + tunjangan + lembur + bonus + bonusClosing + honorSesi + honorGroup;
    const totalPotongan = potongan + pph;
    const netto = totalPendapatan - totalPotongan;
    return {
      gajiPokok, tunjangan, lembur, bonus, bonusClosing, honorSesi, honorGroup,
      potongan, pph, totalPendapatan, totalPotongan, netto
    };
  },

  /**
   * Hitung sesi coach dari check-in dalam periode YYYY-MM.
   * 1 check-in aktif = 1 sesi (private atau group).
   */
  countCoachSessions(coachId, periode) {
    const [y, m] = String(periode || '').split('-');
    if (!y || !m) return { privateCount: 0, groupCount: 0, items: [] };
    const prefix = `${y}-${m}`;
    const items = (DB.get('checkin') || []).filter(c => {
      if (c.dibatalkan) return false;
      if (String(c.coach_id) !== String(coachId)) return false;
      return String(c.tanggal || '').startsWith(prefix);
    });
    let privateCount = 0, groupCount = 0;
    items.forEach(c => {
      if (c.tipeSesi === 'group') groupCount++;
      else privateCount++; // default private (termasuk data lama tanpa tipeSesi)
    });
    return { privateCount, groupCount, items };
  },

  /** Cari paket membership dari check-in (plan_id / planNama). */
  resolvePlanForCheckin(c, plans) {
    const list = plans || DB.get('membershipPlan') || [];
    if (c.plan_id) {
      const byId = list.find(p => String(p.id) === String(c.plan_id));
      if (byId) return byId;
    }
    if (c.planNama) {
      const byName = list.find(p => String(p.nama || '').toLowerCase() === String(c.planNama).toLowerCase());
      if (byName) return byName;
    }
    return null;
  },

  /**
   * Komisi 1 kehadiran dari nilai paket kelas:
   *   (harga_paket / jumlah_sesi) × (persenBagiHasil / 100)
   * Contoh: Reformer 4x Rp 379.000 → 379.000/4 = 94.750 → × 30% = 28.425 per hadir.
   * Unlimited / tanpa jumlahKunjungan → null (pakai fallback).
   */
  calcPackageSessionRate(plan, coach) {
    if (!plan) return null;
    const harga = Number(plan.harga) || 0;
    const sesi = Number(plan.jumlahKunjungan || plan.sesi) || 0;
    const pct = Number(coach && coach.persenBagiHasil) || 0;
    if (harga <= 0 || sesi <= 0 || pct <= 0) return null;
    const nilaiPerSesi = harga / sesi;
    const rate = Math.round(nilaiPerSesi * (pct / 100));
    return {
      rate,
      harga,
      sesi,
      pct,
      nilaiPerSesi: Math.round(nilaiPerSesi),
      planId: plan.id,
      planNama: plan.nama || plan.kode || ''
    };
  },

  /**
   * Honor privat = prioritas:
   * 1) honorPerSesi tetap (override manual di master coach)
   * 2) per check-in: (harga paket / sesi) × % bagi hasil  ← rumus Aure
   * 3) fallback lama: tarifSesiPrivat × %
   */
  calcPrivateHonor(coach, privateCount, privateItems) {
    const n = Number(privateCount) || 0;
    if (n <= 0) return { honor: 0, rate: 0, mode: 'none', lines: [] };

    const honorTetap = Number(coach.honorPerSesi) || 0;
    if (honorTetap > 0) {
      return {
        honor: Math.round(n * honorTetap),
        rate: honorTetap,
        mode: 'honor_tetap',
        lines: []
      };
    }

    // Mode paket kelas: jumlahkan rate per kehadiran
    const plans = DB.get('membershipPlan') || [];
    const items = Array.isArray(privateItems) ? privateItems : [];
    if (items.length) {
      let honor = 0;
      let packageHits = 0;
      const lines = [];
      const byPlan = {};
      items.forEach(c => {
        const plan = this.resolvePlanForCheckin(c, plans);
        const pack = this.calcPackageSessionRate(plan, coach);
        if (pack) {
          packageHits++;
          honor += pack.rate;
          const key = String(pack.planId || pack.planNama);
          if (!byPlan[key]) {
            byPlan[key] = { ...pack, count: 0, subtotal: 0 };
          }
          byPlan[key].count += 1;
          byPlan[key].subtotal += pack.rate;
        }
      });
      if (packageHits > 0) {
        // Sesi tanpa paket valid: fallback tarif lama per sisa
        const sisa = n - packageHits;
        let extra = 0;
        let fallbackRate = 0;
        if (sisa > 0) {
          const tarif = Number(coach.tarifSesiPrivat) || 0;
          const pct = Number(coach.persenBagiHasil) || 0;
          fallbackRate = Math.round(tarif * (pct / 100));
          extra = Math.round(sisa * fallbackRate);
          honor += extra;
        }
        return {
          honor: Math.round(honor),
          rate: packageHits ? Math.round(honor / n) : fallbackRate,
          mode: 'paket_kelas',
          lines: Object.values(byPlan),
          packageHits,
          sisaTanpaPaket: sisa,
          fallbackRate
        };
      }
    }

    // Fallback: tarif tetap × %
    const tarif = Number(coach.tarifSesiPrivat) || 0;
    const pct = Number(coach.persenBagiHasil) || 0;
    const rate = Math.round(tarif * (pct / 100));
    return { honor: Math.round(n * rate), rate, mode: 'bagi_hasil', tarif, pct, lines: [] };
  },

  calcGroupHonor(coach, groupCount) {
    const n = Number(groupCount) || 0;
    const rate = Number(coach.tarifKelasGroup) || 0;
    return { honor: Math.round(n * rate), rate };
  },

  /** Bangun breakdown sesi untuk coach + periode */
  buildCoachSessionBreakdown(coachId, periode) {
    const coach = (DB.get('coach') || []).find(c => String(c.id) === String(coachId)) || {};
    const { privateCount, groupCount, items } = this.countCoachSessions(coachId, periode);
    const privateItems = items.filter(c => c.tipeSesi !== 'group');
    const priv = this.calcPrivateHonor(coach, privateCount, privateItems);
    const grp = this.calcGroupHonor(coach, groupCount);
    return {
      privateCount,
      groupCount,
      sessionCount: privateCount + groupCount,
      honorSesi: priv.honor,
      honorGroup: grp.honor,
      privateRate: priv.rate,
      groupRate: grp.rate,
      privateMode: priv.mode,
      packageLines: priv.lines || [],
      packageHits: priv.packageHits || 0,
      tarifSesiPrivat: Number(coach.tarifSesiPrivat) || 0,
      persenBagiHasil: Number(coach.persenBagiHasil) || 0,
      items
    };
  },


  /**
   * Komisi closing dari POS di periode YYYY-MM untuk coach ini.
   * Sumber: posTransaksi.closingCoach_id + komisiClosing (disimpan saat penjualan).
   */
  countClosingCommission(coachId, periode) {
    const [y, m] = String(periode || '').split('-');
    if (!y || !m) return { total: 0, count: 0, items: [] };
    const prefix = `${y}-${m}`;
    const items = (DB.get('posTransaksi') || []).filter(tx => {
      if (tx.dibatalkan || tx.status === 'batal' || tx.status === 'void') return false;
      if (String(tx.closingCoach_id || '') !== String(coachId)) return false;
      return String(tx.tanggal || '').startsWith(prefix);
    });
    let total = 0;
    items.forEach(tx => {
      // Prefer stored komisiClosing; fallback recompute from harga × %
      let k = Number(tx.komisiClosing);
      if (!(k > 0)) {
        const pct = Number(tx.persenKomisiClosing) || 0;
        k = Math.round((Number(tx.harga) || 0) * pct / 100);
      }
      total += k;
    });
    return { total: Math.round(total), count: items.length, items };
  },

  async render(container) {
    await this.ensureData();
    if (!this.filterPeriod) this.filterPeriod = this.currentPeriod();

    const list = this.filteredList();
    const branches = this.getBranches();
    const periods = this.periodOptions();

    const totalNetto = list.reduce((s, p) => s + (Number(p.netto) || 0), 0);
    const countDraft = list.filter(p => (p.status || 'Draft') === 'Draft').length;
    const countPaid = list.filter(p => p.status === 'Paid').length;

    const periodOpts = periods.map(p =>
      `<option value="${this.esc(p)}" ${this.filterPeriod === p ? 'selected' : ''}>${this.esc(this.formatPeriod(p))}</option>`
    ).join('');

    const branchOpts = branches.map(b =>
      `<option value="${this.esc(b.id)}" ${this.filterBranch === b.id ? 'selected' : ''}>${this.esc(b.kode)} — ${this.esc(b.nama)}</option>`
    ).join('');

    const rows = list.length ? list.map(p => `
      <tr class="border-b border-gray-50 hover:bg-gray-50">
        <td class="px-3 py-2.5 text-xs font-mono text-gray-600">${this.esc(p.noPayroll || '—')}</td>
        <td class="px-3 py-2.5 text-sm whitespace-nowrap">${this.esc(this.formatPeriod(p.periode))}</td>
        <td class="px-3 py-2.5">${this.tipeBadge(p.tipePerson)}</td>
        <td class="px-3 py-2.5">
          <div class="font-medium text-gray-800 text-sm">${this.esc(p.namaPerson || '—')}</div>
          <div class="text-xs text-gray-500 font-mono">${this.esc(p.kodePerson || '')}</div>
        </td>
        <td class="px-3 py-2.5 text-sm text-gray-700 whitespace-nowrap">${this.esc(this.branchLabel(p))}</td>
        <td class="px-3 py-2.5 text-right text-sm text-gray-700">${this.formatRp(p.totalPendapatan)}</td>
        <td class="px-3 py-2.5 text-right text-sm text-gray-500">${this.formatRp(p.totalPotongan)}</td>
        <td class="px-3 py-2.5 text-right text-sm font-semibold text-gray-900">${this.formatRp(p.netto)}</td>
        <td class="px-3 py-2.5">${this.statusBadge(p.status || 'Draft')}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-right">
          <button type="button" onclick="PayrollModule.view('${this.esc(p.id)}')" class="text-gray-500 hover:text-primary-600 px-1" title="Lihat"><i class="fas fa-eye"></i></button>
          ${(p.status || 'Draft') === 'Draft' ? `
            <button type="button" onclick="PayrollModule.openForm('${this.esc(p.id)}')" class="text-primary-600 hover:text-primary-800 px-1" title="Edit"><i class="fas fa-edit"></i></button>
            <button type="button" onclick="PayrollModule.post('${this.esc(p.id)}')" class="text-blue-600 hover:text-blue-800 px-1" title="Posting jurnal"><i class="fas fa-check"></i></button>
            <button type="button" onclick="PayrollModule.remove('${this.esc(p.id)}')" class="text-red-500 hover:text-red-700 px-1" title="Hapus"><i class="fas fa-trash-alt"></i></button>
          ` : p.status === 'Posted' ? `
            <button type="button" onclick="PayrollModule.markPaid('${this.esc(p.id)}')" class="text-emerald-600 hover:text-emerald-800 px-1" title="Tandai dibayar"><i class="fas fa-money-bill-wave"></i></button>
            <button type="button" onclick="PayrollModule.unpost('${this.esc(p.id)}')" class="text-amber-600 hover:text-amber-800 px-1" title="Unpost"><i class="fas fa-undo"></i></button>
          ` : `
            <button type="button" onclick="PayrollModule.unpay('${this.esc(p.id)}')" class="text-amber-600 hover:text-amber-800 px-1" title="Batalkan bayar"><i class="fas fa-undo"></i></button>
          `}
        </td>
      </tr>`).join('')
      : `<tr><td colspan="10" class="text-center text-gray-400 py-12 text-sm">Belum ada slip gaji. Klik <strong>Buat Slip Gaji</strong> untuk menambah.</td></tr>`;

    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2">
              <i class="fas fa-money-check-alt text-primary-600"></i> Payroll
            </h2>
            <p class="text-sm text-gray-500">Penggajian Karyawan &amp; Coach — slip, jurnal, pembayaran</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="PayrollModule.openBatchForm()"
              class="px-3 py-2 rounded-xl border border-primary-200 text-primary-700 text-sm hover:bg-primary-50 flex items-center gap-1.5">
              <i class="fas fa-layer-group"></i> Generate Batch
            </button>
            <button type="button" onclick="PayrollModule.openForm()"
              class="px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium flex items-center gap-1.5 shadow-sm">
              <i class="fas fa-plus"></i> Buat Slip Gaji
            </button>
          </div>
        </div>

        <!-- Summary cards -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="bg-white rounded-xl border border-gray-200 p-3.5">
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Slip (filter)</p>
            <p class="text-xl font-bold text-gray-800">${list.length}</p>
          </div>
          <div class="bg-white rounded-xl border border-gray-200 p-3.5">
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Total Netto</p>
            <p class="text-lg font-bold text-primary-700">${this.formatRp(totalNetto)}</p>
          </div>
          <div class="bg-white rounded-xl border border-gray-200 p-3.5">
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Draft</p>
            <p class="text-xl font-bold text-gray-600">${countDraft}</p>
          </div>
          <div class="bg-white rounded-xl border border-gray-200 p-3.5">
            <p class="text-[10px] uppercase text-gray-400 font-semibold">Sudah dibayar</p>
            <p class="text-xl font-bold text-emerald-600">${countPaid}</p>
          </div>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div class="px-4 py-3 border-b bg-gray-50 flex flex-wrap items-end gap-3">
            <div class="relative flex-1 min-w-[140px] max-w-xs">
              <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm"></i>
              <input type="text" value="${this.esc(this.searchQ)}" placeholder="Cari nama / no slip..."
                oninput="PayrollModule.searchQ=this.value;PayrollModule.refresh()"
                class="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-0.5">Periode</label>
              <select onchange="PayrollModule.filterPeriod=this.value;PayrollModule.refresh()"
                class="border border-gray-300 rounded-lg text-sm px-2 py-1.5 bg-white">
                <option value="">Semua</option>
                ${periodOpts}
              </select>
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-0.5">Tipe</label>
              <select onchange="PayrollModule.filterTipe=this.value;PayrollModule.refresh()"
                class="border border-gray-300 rounded-lg text-sm px-2 py-1.5 bg-white">
                <option value="" ${!this.filterTipe ? 'selected' : ''}>Semua</option>
                <option value="karyawan" ${this.filterTipe === 'karyawan' ? 'selected' : ''}>Karyawan</option>
                <option value="coach" ${this.filterTipe === 'coach' ? 'selected' : ''}>Coach</option>
              </select>
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-0.5">Status</label>
              <select onchange="PayrollModule.filterStatus=this.value;PayrollModule.refresh()"
                class="border border-gray-300 rounded-lg text-sm px-2 py-1.5 bg-white">
                <option value="" ${!this.filterStatus ? 'selected' : ''}>Semua</option>
                <option value="Draft" ${this.filterStatus === 'Draft' ? 'selected' : ''}>Draft</option>
                <option value="Posted" ${this.filterStatus === 'Posted' ? 'selected' : ''}>Posted</option>
                <option value="Paid" ${this.filterStatus === 'Paid' ? 'selected' : ''}>Paid</option>
              </select>
            </div>
            ${branches.length ? `
            <div>
              <label class="block text-[10px] text-gray-500 mb-0.5">Cabang</label>
              <select onchange="PayrollModule.filterBranch=this.value;PayrollModule.refresh()"
                class="border border-gray-300 rounded-lg text-sm px-2 py-1.5 bg-white min-w-[110px]">
                <option value="">Semua</option>
                ${branchOpts}
              </select>
            </div>` : ''}
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left">
              <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                <tr>
                  <th class="px-3 py-2.5 font-semibold">No. Slip</th>
                  <th class="px-3 py-2.5 font-semibold">Periode</th>
                  <th class="px-3 py-2.5 font-semibold">Tipe</th>
                  <th class="px-3 py-2.5 font-semibold">Nama</th>
                  <th class="px-3 py-2.5 font-semibold">Cabang</th>
                  <th class="px-3 py-2.5 font-semibold text-right">Pendapatan</th>
                  <th class="px-3 py-2.5 font-semibold text-right">Potongan</th>
                  <th class="px-3 py-2.5 font-semibold text-right">Netto</th>
                  <th class="px-3 py-2.5 font-semibold">Status</th>
                  <th class="px-3 py-2.5 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>

        <div class="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 text-xs text-blue-800 flex gap-2">
          <i class="fas fa-info-circle mt-0.5"></i>
          <span>
            <strong>Alur:</strong> Buat slip (Draft) → Posting (jurnal Beban Gaji / Kas atau Hutang) → Tandai Paid saat dibayar.
            <strong>Coach:</strong> tarif sesi, % bagi hasil, dan <em>% komisi closing</em> di Daftar Coach.
            Check-in: tipe Privat/Group. POS: pilih coach closing saat jual paket.
            Payroll menghitung honor sesi + komisi closing otomatis per periode.
          </span>
        </div>
      </div>`;
  },

  refresh() {
    App.navigate('payroll');
  },

  /* ========== FORM SLIP ========== */
  openForm(editId) {
    const existing = editId ? (DB.get('payroll') || []).find(x => String(x.id) === String(editId)) : null;
    if (existing && (existing.status || 'Draft') !== 'Draft') {
      return Utils.showToast('Hanya slip Draft yang bisa diedit', 'error');
    }

    const karyawan = this.getKaryawan();
    const coaches = this.getCoaches();
    const kasAkun = this.getKasAkun();
    const bebanAkun = this.getBebanAkun();
    const branches = this.getBranches();

    const e = existing || {
      periode: this.filterPeriod || this.currentPeriod(),
      tanggal: Utils.today(),
      tipePerson: 'karyawan',
      status: 'Draft',
      gajiPokok: 0, tunjangan: 0, lembur: 0, bonus: 0, honorSesi: 0, honorGroup: 0, potongan: 0, pph: 0, jmlSesiPrivat: 0, jmlSesiGroup: 0
    };

    const karyOpts = karyawan.map(k => {
      const nama = k.namaKaryawan || k.nama || '';
      const kode = k.idKaryawan || k.kode || '';
      const sel = existing && existing.tipePerson === 'karyawan' && String(existing.person_id) === String(k.id) ? 'selected' : '';
      return `<option value="${this.esc(k.id)}" data-nama="${this.esc(nama)}" data-kode="${this.esc(kode)}" data-gaji="${Number(k.gajiPokok) || 0}" data-tunj="${Number(k.tunjangan) || 0}" ${sel}>${this.esc(kode ? kode + ' — ' : '')}${this.esc(nama)}</option>`;
    }).join('');

    const coachOpts = coaches.map(c => {
      const sel = existing && existing.tipePerson === 'coach' && String(existing.person_id) === String(c.id) ? 'selected' : '';
      return `<option value="${this.esc(c.id)}" data-nama="${this.esc(c.nama || '')}" data-kode="${this.esc(c.kode || '')}" data-gaji="${Number(c.gajiPokok) || 0}" data-tunj="${Number(c.tunjangan) || 0}" ${sel}>${this.esc(c.kode ? c.kode + ' — ' : '')}${this.esc(c.nama || '')}</option>`;
    }).join('');

    const bebanOpts = bebanAkun.map(a =>
      `<option value="${this.esc(a.id)}" ${String(e.akunBebanId) === String(a.id) ? 'selected' : ''}>${this.esc(a.noAkun)} — ${this.esc(a.namaAkun)}</option>`
    ).join('');

    const kasOpts = kasAkun.map(a =>
      `<option value="${this.esc(a.id)}" ${String(e.akunBayarId) === String(a.id) ? 'selected' : ''}>${this.esc(a.noAkun)} — ${this.esc(a.namaAkun)}</option>`
    ).join('');

    const branchOpts = branches.map(b =>
      `<option value="${this.esc(b.id)}" ${String(e.branch_id) === String(b.id) ? 'selected' : ''}>${this.esc(b.kode)} — ${this.esc(b.nama)}</option>`
    ).join('');

    const body = `
      <form id="payroll-form" class="space-y-4 text-sm max-h-[70vh] overflow-y-auto pr-1">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Periode *</label>
            <input type="month" name="periode" required value="${this.esc(e.periode || this.currentPeriod())}"
              onchange="PayrollModule.recalcSessions()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Tanggal slip *</label>
            <input type="date" name="tanggal" required value="${this.esc(e.tanggal || Utils.today())}"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Tipe *</label>
            <select name="tipePerson" id="pr-tipe" onchange="PayrollModule.onTipeChange()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
              <option value="karyawan" ${e.tipePerson !== 'coach' ? 'selected' : ''}>Karyawan</option>
              <option value="coach" ${e.tipePerson === 'coach' ? 'selected' : ''}>Coach</option>
            </select>
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Pilih orang *</label>
          <select name="person_id" id="pr-person" required onchange="PayrollModule.onPersonChange()"
            class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
            <option value="">— Pilih —</option>
            <optgroup id="pr-opt-karyawan" label="Karyawan" ${e.tipePerson === 'coach' ? 'hidden' : ''}>${karyOpts}</optgroup>
            <optgroup id="pr-opt-coach" label="Coach" ${e.tipePerson !== 'coach' ? 'hidden' : ''}>${coachOpts}</optgroup>
          </select>
        </div>

        <div id="pr-session-box" class="hidden bg-violet-50 border border-violet-100 rounded-lg p-3 text-xs space-y-1">
          <p class="font-semibold text-violet-800 flex items-center gap-1"><i class="fas fa-calculator"></i> Hitung dari Check-in &amp; POS closing (periode slip)</p>
          <p id="pr-session-info" class="text-violet-700">Pilih coach & periode untuk menghitung.</p>
          <button type="button" onclick="PayrollModule.recalcSessions()" class="mt-1 px-2.5 py-1 rounded-lg bg-violet-600 text-white text-xs hover:bg-violet-700">
            <i class="fas fa-sync-alt mr-1"></i> Hitung ulang dari Check-in &amp; POS
          </button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Gaji Pokok</label>
            <input type="number" name="gajiPokok" id="pr-gaji" min="0" step="1" value="${Number(e.gajiPokok) || 0}"
              oninput="PayrollModule.previewTotals()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Tunjangan</label>
            <input type="number" name="tunjangan" id="pr-tunj" min="0" step="1" value="${Number(e.tunjangan) || 0}"
              oninput="PayrollModule.previewTotals()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Honor sesi privat</label>
            <input type="number" name="honorSesi" id="pr-honor-sesi" min="0" step="1" value="${Number(e.honorSesi) || 0}"
              oninput="PayrollModule.previewTotals()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
            <input type="hidden" name="jmlSesiPrivat" id="pr-jml-privat" value="${Number(e.jmlSesiPrivat) || 0}">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Honor kelas group</label>
            <input type="number" name="honorGroup" id="pr-honor-group" min="0" step="1" value="${Number(e.honorGroup) || 0}"
              oninput="PayrollModule.previewTotals()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
            <input type="hidden" name="jmlSesiGroup" id="pr-jml-group" value="${Number(e.jmlSesiGroup) || 0}">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Lembur</label>
            <input type="number" name="lembur" id="pr-lembur" min="0" step="1" value="${Number(e.lembur) || 0}"
              oninput="PayrollModule.previewTotals()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Komisi closing (auto)</label>
            <input type="number" name="bonusClosing" id="pr-bonus-closing" min="0" step="1" value="${Number(e.bonusClosing) || 0}"
              oninput="PayrollModule.previewTotals()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
            <input type="hidden" name="jmlClosing" id="pr-jml-closing" value="${Number(e.jmlClosing) || 0}">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Bonus lain</label>
            <input type="number" name="bonus" id="pr-bonus" min="0" step="1" value="${Number(e.bonus) || 0}"
              oninput="PayrollModule.previewTotals()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Potongan lain</label>
            <input type="number" name="potongan" id="pr-pot" min="0" step="1" value="${Number(e.potongan) || 0}"
              oninput="PayrollModule.previewTotals()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">PPh 21</label>
            <input type="number" name="pph" id="pr-pph" min="0" step="1" value="${Number(e.pph) || 0}"
              oninput="PayrollModule.previewTotals()"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
          </div>
        </div>

        <div id="pr-preview" class="bg-gray-50 rounded-lg p-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div><p class="text-gray-400">Pendapatan</p><p class="font-bold text-gray-800" id="pr-prev-pend">—</p></div>
          <div><p class="text-gray-400">Potongan</p><p class="font-bold text-red-600" id="pr-prev-pot">—</p></div>
          <div><p class="text-gray-400">Netto</p><p class="font-bold text-primary-700 text-base" id="pr-prev-netto">—</p></div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Akun Beban Gaji</label>
            <select name="akunBebanId" class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
              <option value="">— Pilih (untuk jurnal) —</option>
              ${bebanOpts}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Akun Kas/Bank (pembayaran)</label>
            <select name="akunBayarId" class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
              <option value="">— Pilih —</option>
              ${kasOpts}
            </select>
          </div>
        </div>

        ${branches.length ? `
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Cabang</label>
          <select name="branch_id" class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
            <option value="">— Default —</option>
            ${branchOpts}
          </select>
        </div>` : ''}

        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Keterangan</label>
          <input type="text" name="keterangan" value="${this.esc(e.keterangan || '')}"
            placeholder="Mis. Gaji Maret 2026"
            class="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500">
        </div>
      </form>`;

    App.openModal(existing ? 'Edit Slip Gaji' : 'Buat Slip Gaji', body, () => PayrollModule.saveForm(editId || null));
    setTimeout(() => {
      this.onTipeChange(true);
      this.recalcSessions();
      this.previewTotals();
    }, 30);
  },

  onTipeChange(keepSelection) {
    const tipe = document.getElementById('pr-tipe')?.value || 'karyawan';
    const ogK = document.getElementById('pr-opt-karyawan');
    const ogC = document.getElementById('pr-opt-coach');
    if (ogK) ogK.hidden = tipe !== 'karyawan';
    if (ogC) ogC.hidden = tipe !== 'coach';
    const box = document.getElementById('pr-session-box');
    if (box) box.classList.toggle('hidden', tipe !== 'coach');
    if (!keepSelection) {
      const sel = document.getElementById('pr-person');
      if (sel) sel.value = '';
      if (tipe !== 'coach') {
        const hs = document.getElementById('pr-honor-sesi');
        const hg = document.getElementById('pr-honor-group');
        if (hs) hs.value = 0;
        if (hg) hg.value = 0;
      }
    }
    this.previewTotals();
  },

  onPersonChange() {
    const sel = document.getElementById('pr-person');
    if (!sel || !sel.selectedOptions.length) return;
    const opt = sel.selectedOptions[0];
    const gaji = Number(opt.dataset.gaji) || 0;
    const tunj = Number(opt.dataset.tunj) || 0;
    const gajiEl = document.getElementById('pr-gaji');
    const tunjEl = document.getElementById('pr-tunj');
    if (gajiEl && (!gajiEl.value || Number(gajiEl.value) === 0) && gaji) gajiEl.value = gaji;
    if (tunjEl && (!tunjEl.value || Number(tunjEl.value) === 0) && tunj) tunjEl.value = tunj;
    this.recalcSessions();
    this.previewTotals();
  },

  recalcSessions() {
    const form = document.getElementById('payroll-form');
    const info = document.getElementById('pr-session-info');
    if (!form) return;
    const tipe = form.tipePerson?.value || document.getElementById('pr-tipe')?.value || 'karyawan';
    if (tipe !== 'coach') {
      if (info) info.textContent = 'Hanya untuk tipe Coach.';
      return;
    }
    const personId = form.person_id?.value;
    const periode = form.periode?.value;
    if (!personId || !periode) {
      if (info) info.textContent = 'Pilih coach dan periode terlebih dahulu.';
      return;
    }
    const bd = this.buildCoachSessionBreakdown(personId, periode);
    const hs = document.getElementById('pr-honor-sesi');
    const hg = document.getElementById('pr-honor-group');
    const jp = document.getElementById('pr-jml-privat');
    const jg = document.getElementById('pr-jml-group');
    if (hs) hs.value = bd.honorSesi;
    if (hg) hg.value = bd.honorGroup;
    if (jp) jp.value = bd.privateCount;
    if (jg) jg.value = bd.groupCount;

    // Komisi closing dari POS
    const cl = this.countClosingCommission(personId, periode);
    const bc = document.getElementById('pr-bonus-closing');
    const jc = document.getElementById('pr-jml-closing');
    if (bc) bc.value = cl.total;
    if (jc) jc.value = cl.count;

    let detail = `${bd.privateCount} kehadiran privat = ${this.formatRp(bd.honorSesi)}`;
    if (bd.privateMode === 'paket_kelas' && bd.packageLines && bd.packageLines.length) {
      const parts = bd.packageLines.map(ln =>
        `${ln.count}× ${ln.planNama || 'paket'} (Rp${Number(ln.harga).toLocaleString('id-ID')}/${ln.sesi} × ${ln.pct}% = ${this.formatRp(ln.rate)}/hadir)`
      );
      detail += ` [${parts.join('; ')}]`;
    } else if (bd.privateMode === 'bagi_hasil') {
      detail += ` (tarif ${this.formatRp(bd.tarifSesiPrivat)} × ${bd.persenBagiHasil}%)`;
    } else if (bd.privateMode === 'honor_tetap') {
      detail += ' (honor/sesi tetap)';
    }
    detail += ` · ${bd.groupCount} kelas group`;
    if (bd.groupRate) detail += ` × ${this.formatRp(bd.groupRate)}`;
    detail += ` = ${this.formatRp(bd.honorGroup)}`;
    detail += ` · Closing: ${cl.count} trx = ${this.formatRp(cl.total)}`;
    if (!bd.sessionCount && !cl.count) {
      detail = 'Tidak ada check-in / closing POS coach ini di periode terpilih.';
    }
    if (info) info.textContent = detail;
    this.previewTotals();
  },

  previewTotals() {
    const form = document.getElementById('payroll-form');
    if (!form) return;
    const t = this.calcTotals({
      gajiPokok: form.gajiPokok?.value,
      tunjangan: form.tunjangan?.value,
      lembur: form.lembur?.value,
      bonus: form.bonus?.value,
      honorSesi: form.honorSesi?.value,
      honorGroup: form.honorGroup?.value,
      bonusClosing: form.bonusClosing?.value,
      potongan: form.potongan?.value,
      pph: form.pph?.value
    });
    const elP = document.getElementById('pr-prev-pend');
    const elPo = document.getElementById('pr-prev-pot');
    const elN = document.getElementById('pr-prev-netto');
    if (elP) elP.textContent = this.formatRp(t.totalPendapatan);
    if (elPo) elPo.textContent = this.formatRp(t.totalPotongan);
    if (elN) elN.textContent = this.formatRp(t.netto);
  },

  async saveForm(editId) {
    const form = document.getElementById('payroll-form');
    if (!form) return;

    const tipe = form.tipePerson?.value || 'karyawan';
    const personId = form.person_id?.value;
    if (!personId) return Utils.showToast('Pilih karyawan/coach', 'error');

    const sel = form.person_id;
    const opt = sel.selectedOptions[0];
    const nama = opt?.dataset?.nama || opt?.textContent || '';
    const kode = opt?.dataset?.kode || '';

    const totals = this.calcTotals({
      gajiPokok: form.gajiPokok?.value,
      tunjangan: form.tunjangan?.value,
      lembur: form.lembur?.value,
      bonus: form.bonus?.value,
      honorSesi: form.honorSesi?.value,
      honorGroup: form.honorGroup?.value,
      bonusClosing: form.bonusClosing?.value,
      potongan: form.potongan?.value,
      pph: form.pph?.value
    });

    if (totals.netto < 0) return Utils.showToast('Netto tidak boleh negatif', 'error');

    const periode = form.periode?.value;
    if (!periode) return Utils.showToast('Periode wajib diisi', 'error');

    // Cek duplikat periode + person (kecuali edit yang sama)
    const dup = (DB.get('payroll') || []).find(p =>
      String(p.person_id) === String(personId) &&
      p.tipePerson === tipe &&
      String(p.periode) === String(periode) &&
      !p.dibatalkan &&
      String(p.id) !== String(editId || '')
    );
    if (dup) {
      return Utils.showToast(`Sudah ada slip ${this.formatPeriod(periode)} untuk orang ini (${dup.noPayroll})`, 'error');
    }

    const user = DB.currentUser || {};
    const branchId = form.branch_id?.value || user.branch_id || null;
    const branch = this.getBranches().find(b => String(b.id) === String(branchId));

    const payload = {
      periode,
      tanggal: form.tanggal?.value || Utils.today(),
      tipePerson: tipe,
      person_id: personId,
      namaPerson: nama,
      kodePerson: kode,
      ...totals,
      jmlSesiPrivat: Number(form.jmlSesiPrivat?.value) || 0,
      jmlSesiGroup: Number(form.jmlSesiGroup?.value) || 0,
      jmlClosing: Number(form.jmlClosing?.value) || 0,
      akunBebanId: form.akunBebanId?.value || null,
      akunBayarId: form.akunBayarId?.value || null,
      keterangan: (form.keterangan?.value || '').trim(),
      branch_id: branchId,
      branchKode: branch?.kode || user.branchKode || '',
      branchNama: branch?.nama || user.branchName || '',
      status: 'Draft',
      updated_at: new Date().toISOString()
    };

    try {
      if (editId) {
        await DB.update('payroll', editId, payload);
        Utils.showToast('Slip gaji diperbarui');
      } else {
        payload.id = String(Date.now()) + Math.random().toString(36).slice(2, 5);
        payload.noPayroll = this.nextNo();
        payload.created_at = new Date().toISOString();
        payload.createdBy = user.username || '';
        if (typeof DB.add === 'function') await DB.add('payroll', payload);
        else await DB.save('payroll', payload);
        Utils.showToast('Slip gaji dibuat: ' + payload.noPayroll);
      }
      App.closeModal();
      this.refresh();
    } catch (err) {
      console.error(err);
      Utils.showToast(err.message || 'Gagal menyimpan', 'error');
    }
  },

  /* ========== BATCH GENERATE ========== */
  openBatchForm() {
    const karyawan = this.getKaryawan();
    const coaches = this.getCoaches();
    const bebanAkun = this.getBebanAkun();
    const kasAkun = this.getKasAkun();

    const bebanOpts = bebanAkun.map(a =>
      `<option value="${this.esc(a.id)}">${this.esc(a.noAkun)} — ${this.esc(a.namaAkun)}</option>`
    ).join('');
    const kasOpts = kasAkun.map(a =>
      `<option value="${this.esc(a.id)}">${this.esc(a.noAkun)} — ${this.esc(a.namaAkun)}</option>`
    ).join('');

    const body = `
      <form id="payroll-batch-form" class="space-y-4 text-sm">
        <p class="text-xs text-gray-500 leading-relaxed">
          Membuat slip Draft untuk semua Karyawan/Coach aktif yang belum punya slip di periode yang dipilih.
          Karyawan: gaji pokok + tunjangan dari master.
          Coach: honor sesi (check-in) + komisi closing (POS) dihitung otomatis untuk periode ini.
        </p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Periode *</label>
            <input type="month" name="periode" required value="${this.esc(this.currentPeriod())}"
              class="w-full border border-gray-300 rounded-lg px-3 py-2">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Tanggal slip *</label>
            <input type="date" name="tanggal" required value="${this.esc(Utils.today())}"
              class="w-full border border-gray-300 rounded-lg px-3 py-2">
          </div>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Cakup</label>
          <div class="flex flex-wrap gap-4 mt-1">
            <label class="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" name="incKaryawan" checked class="rounded border-gray-300"> Karyawan (${karyawan.length})
            </label>
            <label class="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" name="incCoach" checked class="rounded border-gray-300"> Coach (${coaches.length})
            </label>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Akun Beban Gaji (default)</label>
            <select name="akunBebanId" class="w-full border border-gray-300 rounded-lg px-3 py-2">
              <option value="">— Opsional —</option>${bebanOpts}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Akun Kas/Bank (default)</label>
            <select name="akunBayarId" class="w-full border border-gray-300 rounded-lg px-3 py-2">
              <option value="">— Opsional —</option>${kasOpts}
            </select>
          </div>
        </div>
      </form>`;

    App.openModal('Generate Batch Slip Gaji', body, () => PayrollModule.runBatch());
  },

  async runBatch() {
    const form = document.getElementById('payroll-batch-form');
    if (!form) return;
    const periode = form.periode?.value;
    const tanggal = form.tanggal?.value || Utils.today();
    if (!periode) return Utils.showToast('Periode wajib', 'error');

    const incK = form.incKaryawan?.checked;
    const incC = form.incCoach?.checked;
    if (!incK && !incC) return Utils.showToast('Pilih minimal satu tipe', 'error');

    const existing = DB.get('payroll') || [];
    const has = (tipe, id) => existing.some(p =>
      p.tipePerson === tipe && String(p.person_id) === String(id) && String(p.periode) === periode && !p.dibatalkan
    );

    const user = DB.currentUser || {};
    let created = 0;
    let skipped = 0;

    const make = async (tipe, person) => {
      const id = person.id;
      if (has(tipe, id)) { skipped++; return; }
      const nama = tipe === 'karyawan' ? (person.namaKaryawan || person.nama || '') : (person.nama || '');
      const kode = tipe === 'karyawan' ? (person.idKaryawan || person.kode || '') : (person.kode || '');
      let honorSesi = 0, honorGroup = 0, jmlSesiPrivat = 0, jmlSesiGroup = 0;
      let bonusClosing = 0, jmlClosing = 0;
      if (tipe === 'coach') {
        const bd = this.buildCoachSessionBreakdown(id, periode);
        honorSesi = bd.honorSesi;
        honorGroup = bd.honorGroup;
        jmlSesiPrivat = bd.privateCount;
        jmlSesiGroup = bd.groupCount;
        const cl = this.countClosingCommission(id, periode);
        bonusClosing = cl.total;
        jmlClosing = cl.count;
      }
      const totals = this.calcTotals({
        gajiPokok: person.gajiPokok || 0,
        tunjangan: person.tunjangan || 0,
        lembur: 0, bonus: 0, potongan: 0, pph: 0,
        honorSesi, honorGroup, bonusClosing
      });
      const payload = {
        id: String(Date.now()) + Math.random().toString(36).slice(2, 6),
        noPayroll: this.nextNo(),
        periode, tanggal,
        tipePerson: tipe,
        person_id: id,
        namaPerson: nama,
        kodePerson: kode,
        ...totals,
        jmlSesiPrivat,
        jmlSesiGroup,
        jmlClosing,
        akunBebanId: form.akunBebanId?.value || null,
        akunBayarId: form.akunBayarId?.value || null,
        keterangan: `Gaji ${this.formatPeriod(periode)}`,
        branch_id: person.branch_id || user.branch_id || null,
        branchKode: user.branchKode || '',
        branchNama: user.branchName || '',
        status: 'Draft',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        createdBy: user.username || ''
      };
      if (typeof DB.add === 'function') await DB.add('payroll', payload);
      else await DB.save('payroll', payload);
      created++;
      // nextNo relies on DB — small delay not needed if we bump locally
      // Force re-read by mutating local list for nextNo accuracy:
      (DB.get('payroll') || []).push(payload);
    };

    try {
      Utils.showToast('Membuat slip batch...');
      if (incK) {
        for (const k of this.getKaryawan()) await make('karyawan', k);
      }
      if (incC) {
        for (const c of this.getCoaches()) await make('coach', c);
      }
      App.closeModal();
      Utils.showToast(`Batch selesai: ${created} dibuat, ${skipped} dilewati (sudah ada)`);
      this.filterPeriod = periode;
      this.refresh();
    } catch (err) {
      console.error(err);
      Utils.showToast(err.message || 'Gagal generate batch', 'error');
    }
  },

  /* ========== VIEW ========== */
  view(id) {
    const p = (DB.get('payroll') || []).find(x => String(x.id) === String(id));
    if (!p) return Utils.showToast('Slip tidak ditemukan', 'error');

    const body = `
      <div class="space-y-4 text-sm">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-xs font-mono text-gray-500">${this.esc(p.noPayroll)}</p>
            <h3 class="text-lg font-bold text-gray-800">${this.esc(p.namaPerson)}</h3>
            <p class="text-xs text-gray-500">${this.esc(p.kodePerson || '')} · ${this.formatPeriod(p.periode)}</p>
          </div>
          <div class="flex flex-col items-end gap-1">
            ${this.tipeBadge(p.tipePerson)}
            ${this.statusBadge(p.status || 'Draft')}
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2 bg-gray-50 rounded-lg p-3">
          <div><p class="text-[10px] text-gray-400 uppercase">Gaji Pokok</p><p class="font-medium">${this.formatRp(p.gajiPokok)}</p></div>
          <div><p class="text-[10px] text-gray-400 uppercase">Tunjangan</p><p class="font-medium">${this.formatRp(p.tunjangan)}</p></div>
          <div><p class="text-[10px] text-gray-400 uppercase">Honor sesi privat</p><p class="font-medium">${this.formatRp(p.honorSesi)}${p.jmlSesiPrivat ? ` <span class="text-xs text-gray-400">(${p.jmlSesiPrivat} sesi)</span>` : ''}</p></div>
          <div><p class="text-[10px] text-gray-400 uppercase">Honor kelas group</p><p class="font-medium">${this.formatRp(p.honorGroup)}${p.jmlSesiGroup ? ` <span class="text-xs text-gray-400">(${p.jmlSesiGroup} kelas)</span>` : ''}</p></div>
          <div><p class="text-[10px] text-gray-400 uppercase">Komisi closing</p><p class="font-medium">${this.formatRp(p.bonusClosing)}${p.jmlClosing ? ` <span class="text-xs text-gray-400">(${p.jmlClosing} trx)</span>` : ''}</p></div>
          <div><p class="text-[10px] text-gray-400 uppercase">Lembur</p><p class="font-medium">${this.formatRp(p.lembur)}</p></div>
          <div><p class="text-[10px] text-gray-400 uppercase">Bonus lain</p><p class="font-medium">${this.formatRp(p.bonus)}</p></div>
          <div><p class="text-[10px] text-gray-400 uppercase">Potongan</p><p class="font-medium text-red-600">${this.formatRp(p.potongan)}</p></div>
          <div><p class="text-[10px] text-gray-400 uppercase">PPh 21</p><p class="font-medium text-red-600">${this.formatRp(p.pph)}</p></div>
        </div>

        <div class="flex justify-between items-center border-t pt-3">
          <div>
            <p class="text-xs text-gray-500">Total pendapatan ${this.formatRp(p.totalPendapatan)} − potongan ${this.formatRp(p.totalPotongan)}</p>
          </div>
          <div class="text-right">
            <p class="text-[10px] text-gray-400 uppercase">Netto dibayar</p>
            <p class="text-xl font-bold text-primary-700">${this.formatRp(p.netto)}</p>
          </div>
        </div>

        ${p.keterangan ? `<p class="text-xs text-gray-500"><i class="fas fa-sticky-note mr-1"></i>${this.esc(p.keterangan)}</p>` : ''}
        <p class="text-[11px] text-gray-400 border-t pt-2">
          Tanggal slip: ${this.formatDate(p.tanggal)}
          ${p.postedAt ? ' · Posted: ' + this.formatDate(p.postedAt) : ''}
          ${p.paidAt ? ' · Paid: ' + this.formatDate(p.paidAt) : ''}
        </p>
      </div>`;

    App.openModal('Detail Slip Gaji', body, null);
  },

  /* ========== POST / PAY / DELETE ========== */
  async post(id) {
    const p = (DB.get('payroll') || []).find(x => String(x.id) === String(id));
    if (!p) return;
    if ((p.status || 'Draft') !== 'Draft') return Utils.showToast('Hanya Draft yang bisa diposting', 'error');
    if (!p.akunBebanId || !p.akunBayarId) {
      return Utils.showToast('Lengkapi akun Beban Gaji dan Kas/Bank di slip sebelum posting', 'error');
    }
    if (!(Number(p.netto) > 0)) return Utils.showToast('Netto harus lebih dari 0', 'error');

    if (!confirm(`Posting slip ${p.noPayroll} — ${p.namaPerson}?\nJurnal: Debit Beban Gaji / Kredit Kas-Bank ${this.formatRp(p.netto)}`)) return;

    try {
      const entries = [
        { akunId: p.akunBebanId, debit: Number(p.netto), kredit: 0 },
        { akunId: p.akunBayarId, debit: 0, kredit: Number(p.netto) }
      ];
      // Jika ada PPh, bisa diperluas: kredit hutang PPh — untuk versi ini netto saja

      if (typeof App.syncJurnal === 'function') {
        await App.syncJurnal(
          'Payroll',
          p.noPayroll,
          p.tanggal || Utils.today(),
          entries,
          p.keterangan || `Gaji ${p.namaPerson} ${this.formatPeriod(p.periode)}`
        );
      }

      await DB.update('payroll', p.id, {
        status: 'Posted',
        postedAt: new Date().toISOString(),
        postedBy: (DB.currentUser || {}).username || '',
        updated_at: new Date().toISOString()
      });
      Utils.showToast('Slip diposting & jurnal dibuat');
      this.refresh();
    } catch (err) {
      console.error(err);
      Utils.showToast(err.message || 'Gagal posting', 'error');
    }
  },

  async unpost(id) {
    const p = (DB.get('payroll') || []).find(x => String(x.id) === String(id));
    if (!p || p.status !== 'Posted') return;
    if (!confirm(`Unpost slip ${p.noPayroll}? Status kembali ke Draft. Jurnal Draft terkait akan dihapus.`)) return;
    try {
      await DB.update('payroll', p.id, {
        status: 'Draft',
        postedAt: null,
        updated_at: new Date().toISOString()
      });
      // Hapus jurnal draft yang memakai noPayroll
      try {
        const jitems = DB.get('jurnal') || [];
        for (const j of jitems) {
          if (String(j.noTransaksi || '') !== String(p.noPayroll)) continue;
          if (j.status === 'Posted' || j.status === 'Approved') continue;
          if (typeof DB.remove === 'function') await DB.remove('jurnal', j.id);
        }
        const left = (DB.get('jurnal') || []).filter(x => String(x.noTransaksi || '') !== String(p.noPayroll));
        DB.set('jurnal', left);
      } catch (_) {}
      Utils.showToast('Slip di-unpost');
      this.refresh();
    } catch (err) {
      Utils.showToast(err.message || 'Gagal unpost', 'error');
    }
  },

  async markPaid(id) {
    const p = (DB.get('payroll') || []).find(x => String(x.id) === String(id));
    if (!p || p.status !== 'Posted') return Utils.showToast('Hanya slip Posted yang bisa ditandai dibayar', 'error');
    if (!confirm(`Tandai ${p.noPayroll} — ${p.namaPerson} sudah dibayar?`)) return;
    try {
      await DB.update('payroll', p.id, {
        status: 'Paid',
        paidAt: new Date().toISOString(),
        paidBy: (DB.currentUser || {}).username || '',
        updated_at: new Date().toISOString()
      });
      Utils.showToast('Slip ditandai Paid');
      this.refresh();
    } catch (err) {
      Utils.showToast(err.message || 'Gagal', 'error');
    }
  },

  async unpay(id) {
    const p = (DB.get('payroll') || []).find(x => String(x.id) === String(id));
    if (!p || p.status !== 'Paid') return;
    if (!confirm('Batalkan status Paid? Kembali ke Posted.')) return;
    try {
      await DB.update('payroll', p.id, {
        status: 'Posted',
        paidAt: null,
        updated_at: new Date().toISOString()
      });
      Utils.showToast('Status kembali Posted');
      this.refresh();
    } catch (err) {
      Utils.showToast(err.message || 'Gagal', 'error');
    }
  },

  async remove(id) {
    const p = (DB.get('payroll') || []).find(x => String(x.id) === String(id));
    if (!p) return;
    if ((p.status || 'Draft') !== 'Draft') {
      return Utils.showToast('Hanya slip Draft yang bisa dihapus. Unpost dulu jika perlu.', 'error');
    }
    if (!confirm(`Hapus slip ${p.noPayroll} — ${p.namaPerson}?\nJurnal Draft terkait juga akan dihapus.`)) return;
    try {
      if (typeof DB.remove === 'function') await DB.remove('payroll', p.id);
      else await DB.update('payroll', p.id, { dibatalkan: true, updated_at: new Date().toISOString() });
      // Bersihkan jurnal draft dari cache lokal
      try {
        const jitems = DB.get('jurnal') || [];
        const filtered = jitems.filter(x =>
          String(x.noTransaksi || '') !== String(p.noPayroll) &&
          String(x.noJurnal || '') !== String(p.noPayroll)
        );
        DB.set('jurnal', filtered);
      } catch (_) {}
      Utils.showToast('Slip dihapus');
      this.refresh();
    } catch (err) {
      Utils.showToast(err.message || 'Gagal hapus', 'error');
    }
  }
};
