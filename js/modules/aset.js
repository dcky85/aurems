/**
 * Modul Aset Tetap — Perolehan, Penyusutan (garis lurus), Penghapusan
 */
const Aset = {
  formatBranch(item) {
    if (!item) return '—';
    if (item.branchKode) return item.branchKode;
    if (item.branchNama) return item.branchNama;
    if (item.branch_id) return String(item.branch_id).slice(0, 8);
    return '—';
  },

  stampBranch(data) {
    if (!data || data.branch_id) return data;
    const u = DB.currentUser || {};
    if (u.branch_id) {
      data.branch_id = u.branch_id;
      data.branchNama = u.branchName || '';
      data.branchKode = u.branchKode || '';
    } else {
      data.branchNama = data.branchNama || 'HQ';
      data.branchKode = data.branchKode || 'HQ';
    }
    return data;
  },

  render(page, container) {
    if (page === 'aset') this.renderDaftar(container);
    else if (page === 'penyusutan') this.renderPenyusutan(container);
  },

  ensureAccounts() {
    const need = [
      { noAkun: '1-1500', namaAkun: 'Aset Tetap', tingkat: 4, saldoNormal: 'Debit' },
      { noAkun: '1-1510', namaAkun: 'Akumulasi Penyusutan', tingkat: 4, saldoNormal: 'Kredit' },
      { noAkun: '5-3000', namaAkun: 'Beban Penyusutan', tingkat: 4, saldoNormal: 'Debit' },
      { noAkun: '5-4000', namaAkun: 'Rugi Pelepasan Aset', tingkat: 4, saldoNormal: 'Debit' },
      { noAkun: '4-2000', namaAkun: 'Laba Pelepasan Aset', tingkat: 4, saldoNormal: 'Kredit' },
      { noAkun: '3-1100', namaAkun: 'Laba Ditahan', tingkat: 4, saldoNormal: 'Kredit' }
    ];
    const all = DB.get('akun');
    let changed = false;
    need.forEach(a => {
      if (!all.find(x => x.noAkun === a.noAkun)) {
        all.push({ id: DB.nextId('akun'), ...a });
        changed = true;
      }
    });
    if (changed) DB.set('akun', all);
  },

  findAkun(no) {
    return DB.get('akun').find(a => a.noAkun === no);
  },

  /** Susut bulanan teoritis (belum dibatasi sisa) */
  monthlyDep(a) {
    const cost = Number(a.nilaiPerolehan) || 0;
    const residu = Number(a.nilaiResidu) || 0;
    const bulan = Number(a.umurManfaatBulan) || 0;
    if (bulan <= 0) return 0;
    const dasar = Math.max(0, cost - residu);
    return Math.round(dasar / bulan);
  },

  /** Nominal susut untuk 1 periode (setelah cek sisa & fully dep) */
  calcDepForPeriod(a, periodeKey) {
    if (!a || a.status === 'Disposed' || a.status === 'Draft') return 0;
    const start = String(a.tanggalMulaiSusut || a.tanggalPerolehan || '').slice(0, 7);
    if (start && periodeKey < start) return 0;
    // sudah ada penyusutan periode ini?
    const exists = DB.get('asetPenyusutan').some(p =>
      String(p.asetId) === String(a.id) && p.periodeKey === periodeKey
    );
    if (exists) return 0;

    const cost = Number(a.nilaiPerolehan) || 0;
    const residu = Number(a.nilaiResidu) || 0;
    const akum = Number(a.akumulasiSusut) || 0;
    const nilaiBuku = cost - akum;
    const sisaBoleh = Math.max(0, nilaiBuku - residu);
    if (sisaBoleh <= 0) return 0;

    let nominal = this.monthlyDep(a);
    if (nominal > sisaBoleh) nominal = sisaBoleh;
    return nominal;
  },

  refreshNilai(a) {
    const cost = Number(a.nilaiPerolehan) || 0;
    const akum = Number(a.akumulasiSusut) || 0;
    const residu = Number(a.nilaiResidu) || 0;
    const nilaiBuku = cost - akum;
    let status = a.status;
    if (status !== 'Disposed' && status !== 'Draft') {
      status = nilaiBuku <= residu + 0.5 ? 'FullyDepreciated' : 'Aktif';
    }
    return { akumulasiSusut: akum, nilaiBuku, status };
  },

  // ========== DAFTAR ASET ==========
  renderDaftar(container) {
    this.ensureAccounts();
    const all = DB.get('aset').map(a => {
      const nb = (Number(a.nilaiPerolehan) || 0) - (Number(a.akumulasiSusut) || 0);
      return { ...a, nilaiBuku: nb };
    });
    const statusOpts = [
      { v: 'Aktif', l: 'Aktif' }, { v: 'FullyDepreciated', l: 'Fully Depreciated' },
      { v: 'Disposed', l: 'Disposed' }, { v: 'Draft', l: 'Draft' }
    ];
    const katOpts = [...new Set(all.map(a => a.kategori).filter(Boolean))].sort().map(n => ({ v: n, l: n }));
    const filters = [
      { key: 'status', label: 'Status', options: statusOpts },
      { key: 'kategori', label: 'Kategori', options: katOpts }
    ];
    const items = TableUI.process('aset', all, ['kodeAset', 'namaAset', 'kategori', 'lokasi', 'status'], filters);
    const totalNB = items.reduce((s, a) => s + ((Number(a.nilaiPerolehan) || 0) - (Number(a.akumulasiSusut) || 0)), 0);

    const rows = items.map(a => {
      const nb = (Number(a.nilaiPerolehan) || 0) - (Number(a.akumulasiSusut) || 0);
      const badge = a.status === 'Aktif' ? 'badge-success' :
        a.status === 'Disposed' ? 'badge-danger' :
        a.status === 'FullyDepreciated' ? 'badge-info' : 'badge-warning';
      return `<tr>
        <td class="font-medium">${Utils.escapeHtml(a.kodeAset)}</td>
        <td>${Utils.escapeHtml(a.namaAset)}</td>
        <td class="text-xs text-gray-600">${Utils.escapeHtml(this.formatBranch(a))}</td>
        <td>${Utils.escapeHtml(a.kategori || '-')}</td>
        <td>${Utils.formatDate(a.tanggalPerolehan)}</td>
        <td class="text-right">${Utils.formatRupiah(a.nilaiPerolehan)}</td>
        <td class="text-right">${Utils.formatRupiah(a.akumulasiSusut)}</td>
        <td class="text-right font-semibold">${Utils.formatRupiah(nb)}</td>
        <td><span class="badge ${badge}">${Utils.escapeHtml(a.status || 'Aktif')}</span></td>
        <td class="actions">
          <button onclick="Aset.viewKartu('${a.id}')" class="text-primary-600 px-1" title="Kartu Aset"><i class="fas fa-book"></i></button>
          ${a.status !== 'Disposed' ? `<button onclick="Aset.editAset('${a.id}')" class="text-primary-600 px-1" title="Edit"><i class="fas fa-edit"></i></button>` : ''}
          ${a.status === 'Aktif' || a.status === 'FullyDepreciated' ? `<button onclick="Aset.openDisposal('${a.id}')" class="text-amber-600 px-1" title="Penghapusan"><i class="fas fa-trash-alt"></i></button>` : ''}
          ${a.status === 'Draft' || (!DB.get('asetPenyusutan').some(p => String(p.asetId) === String(a.id)) && a.status !== 'Disposed')
            ? `<button onclick="Aset.removeAset('${a.id}')" class="text-danger-500 px-1" title="Hapus"><i class="fas fa-times"></i></button>` : ''}
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="10" class="text-center text-gray-400 py-8">Belum ada data aset</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-start">
          <div>
            <h3 class="font-semibold">Daftar Aset Tetap <span class="text-gray-400 font-normal">(${all.length})</span></h3>
            <p class="text-xs text-gray-500 mt-1">Perolehan → Penyusutan garis lurus → Penghapusan. Jurnal otomatis ke Jurnal Umum.</p>
          </div>
          <div class="text-right">
            <p class="text-xs text-gray-500">Total Nilai Buku</p>
            <p class="text-lg font-bold text-primary-700">${Utils.formatRupiah(totalNB)}</p>
            <button onclick="Aset.addAset()" class="mt-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm">
              <i class="fas fa-plus"></i> Perolehan Aset
            </button>
          </div>
        </div>
        ${TableUI.toolbar('aset', { searchPlaceholder: 'Cari kode, nama, kategori...', filters, total: all.length, shown: items.length })}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              ${TableUI.th('aset','kodeAset','Kode')}
              ${TableUI.th('aset','namaAset','Nama Aset')}
              ${TableUI.th('aset','branchKode','Cabang')}
              ${TableUI.th('aset','kategori','Kategori')}
              ${TableUI.th('aset','tanggalPerolehan','Tgl Perolehan')}
              ${TableUI.th('aset','nilaiPerolehan','Nilai Perolehan','text-right')}
              ${TableUI.th('aset','akumulasiSusut','Akum. Susut','text-right')}
              ${TableUI.th('aset','nilaiBuku','Nilai Buku','text-right')}
              ${TableUI.th('aset','status','Status')}
              <th>Aksi</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  addAset() { this.openAsetForm(null); },
  editAset(id) { this.openAsetForm(id); },

  openAsetForm(editId) {
    this.ensureAccounts();
    const existing = editId ? DB.find('aset', editId) : null;
    const isEdit = !!existing;
    const hasDep = isEdit && DB.get('asetPenyusutan').some(p => String(p.asetId) === String(editId));
    const pemasokOpts = DB.get('pemasok').map(p =>
      `<option value="${p.id}" ${existing && String(existing.pemasokId) === String(p.id) ? 'selected' : ''}>${Utils.escapeHtml(p.namaPemasok)}</option>`
    ).join('');
    const proyekOpts = DB.get('proyek').map(p =>
      `<option value="${p.id}" ${existing && String(existing.proyekId) === String(p.id) ? 'selected' : ''}>${Utils.escapeHtml(p.noProyek)} - ${Utils.escapeHtml(p.namaProyek)}</option>`
    ).join('');
    const akunKas = DB.get('akun').filter(a => a.tingkat == 4 && (String(a.noAkun).startsWith('1-1') || (a.namaAkun || '').toLowerCase().includes('kas') || (a.namaAkun || '').toLowerCase().includes('bank')));
    const kode = existing ? existing.kodeAset : Utils.generateNo('AST', DB.load().counters.aset);
    const lock = hasDep ? 'readonly class="bg-gray-50"' : '';

    App.openModal(isEdit ? `Edit Aset ${Utils.escapeHtml(kode)}` : 'Perolehan Aset Baru', `
      <div class="form-grid text-sm">
        <div class="form-group"><label>Kode Aset</label><input name="kodeAset" value="${Utils.escapeHtml(kode)}" readonly class="bg-gray-50"></div>
        <div class="form-group"><label>Nama Aset *</label><input name="namaAset" value="${Utils.escapeHtml(existing?.namaAset || '')}" required></div>
        <div class="form-group"><label>Kategori</label>
          <select name="kategori">
            ${['Peralatan','Kendaraan','Bangunan','Inventaris','Lainnya'].map(k =>
              `<option value="${k}" ${existing?.kategori === k ? 'selected' : ''}>${k}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Tanggal Perolehan *</label>
          <input type="date" name="tanggalPerolehan" value="${existing?.tanggalPerolehan || Utils.today()}" required>
        </div>
        <div class="form-group"><label>Mulai Penyusutan</label>
          <input type="date" name="tanggalMulaiSusut" value="${existing?.tanggalMulaiSusut || ''}" placeholder="Default: tgl perolehan">
        </div>
        <div class="form-group"><label>Nilai Perolehan *</label>
          <input type="number" name="nilaiPerolehan" value="${existing?.nilaiPerolehan ?? ''}" min="0" step="any" required ${lock}>
        </div>
        <div class="form-group"><label>Nilai Residu</label>
          <input type="number" name="nilaiResidu" value="${existing?.nilaiResidu ?? 0}" min="0" step="any" ${lock}>
        </div>
        <div class="form-group"><label>Umur Manfaat (bulan) *</label>
          <input type="number" name="umurManfaatBulan" value="${existing?.umurManfaatBulan ?? 36}" min="1" step="1" required ${lock}>
        </div>
        <div class="form-group"><label>Metode</label>
          <input value="Garis Lurus" readonly class="bg-gray-50">
        </div>
        <div class="form-group"><label>Pemasok</label>
          <select name="pemasokId"><option value="">-- Pilih --</option>${pemasokOpts}</select>
        </div>
        <div class="form-group"><label>Proyek</label>
          <select name="proyekId"><option value="">-- Pilih --</option>${proyekOpts}</select>
        </div>
        <div class="form-group"><label>Lokasi</label><input name="lokasi" value="${Utils.escapeHtml(existing?.lokasi || '')}"></div>
        <div class="form-group"><label>No. Seri</label><input name="nomorSeri" value="${Utils.escapeHtml(existing?.nomorSeri || '')}"></div>
        ${!isEdit ? `
        <div class="form-group"><label>Cara Bayar *</label>
          <select name="caraBayar" id="aset-cara-bayar" onchange="Aset.toggleBayarAkun()">
            <option value="KasBank">Kas / Bank</option>
            <option value="Hutang">Hutang Usaha</option>
            <option value="TanpaJurnal">Tanpa jurnal (catat saja)</option>
          </select>
        </div>
        <div class="form-group" id="aset-akun-bayar-wrap">
          <label>Akun Kas/Bank</label>
          <select name="akunBayarId">
            ${akunKas.map(a => `<option value="${a.id}">${a.noAkun} - ${Utils.escapeHtml(a.namaAkun)}</option>`).join('')}
          </select>
        </div>
        ` : ''}
        <div class="form-group col-span-full"><label>Keterangan</label>
          <input name="keterangan" value="${Utils.escapeHtml(existing?.keterangan || '')}">
        </div>
      </div>
      ${hasDep ? '<p class="text-xs text-amber-600 mt-2">Nilai perolehan / residu / umur dikunci karena sudah ada penyusutan.</p>' : ''}
      <p class="text-xs text-gray-400 mt-1">Susut/bulan ≈ (Perolehan − Residu) / Umur bulan. Jurnal perolehan dibuat saat aset baru (kecuali Tanpa jurnal).</p>
    `, () => {
      const form = document.getElementById('modal-body');
      const nama = form.querySelector('[name="namaAset"]').value.trim();
      const nilaiPerolehan = Utils.parseNumber(form.querySelector('[name="nilaiPerolehan"]').value);
      const nilaiResidu = Utils.parseNumber(form.querySelector('[name="nilaiResidu"]').value);
      const umur = parseInt(form.querySelector('[name="umurManfaatBulan"]').value, 10) || 0;
      const tgl = form.querySelector('[name="tanggalPerolehan"]').value;
      if (!nama || !tgl || nilaiPerolehan <= 0 || umur < 1) {
        Utils.showToast('Lengkapi nama, tanggal, nilai perolehan, dan umur', 'error');
        return;
      }
      if (nilaiResidu >= nilaiPerolehan) {
        Utils.showToast('Nilai residu harus lebih kecil dari nilai perolehan', 'error');
        return;
      }
      let tglSusut = form.querySelector('[name="tanggalMulaiSusut"]').value;
      if (!tglSusut) tglSusut = tgl;

      const pemasokId = form.querySelector('[name="pemasokId"]').value;
      const pemasok = pemasokId ? DB.find('pemasok', pemasokId) : null;
      const proyekId = form.querySelector('[name="proyekId"]').value;
      const proyek = proyekId ? DB.find('proyek', proyekId) : null;

      const base = {
        kodeAset: form.querySelector('[name="kodeAset"]').value,
        namaAset: nama,
        kategori: form.querySelector('[name="kategori"]').value,
        tanggalPerolehan: tgl,
        tanggalMulaiSusut: tglSusut,
        nilaiPerolehan,
        nilaiResidu,
        umurManfaatBulan: umur,
        metode: 'GarisLurus',
        pemasokId: pemasokId || '',
        namaPemasok: pemasok?.namaPemasok || '',
        proyekId: proyekId || '',
        namaProyek: proyek?.namaProyek || '',
        lokasi: form.querySelector('[name="lokasi"]').value,
        nomorSeri: form.querySelector('[name="nomorSeri"]').value,
        keterangan: form.querySelector('[name="keterangan"]').value
      };

      if (isEdit) {
        const prev = existing;
        const akum = hasDep ? (Number(prev.akumulasiSusut) || 0) : 0;
        const cost = hasDep ? (Number(prev.nilaiPerolehan) || nilaiPerolehan) : nilaiPerolehan;
        const residu = hasDep ? (Number(prev.nilaiResidu) || 0) : nilaiResidu;
        const data = {
          ...prev,
          ...base,
          nilaiPerolehan: cost,
          nilaiResidu: residu,
          akumulasiSusut: akum,
          nilaiBuku: cost - akum,
          status: prev.status === 'Disposed' ? 'Disposed' : (cost - akum <= residu ? 'FullyDepreciated' : 'Aktif')
        };
        DB.update('aset', editId, data);
        Utils.showToast('Aset diupdate');
      } else {
        const cara = form.querySelector('[name="caraBayar"]')?.value || 'KasBank';
        const data = {
          ...base,
          caraBayar: cara,
          akumulasiSusut: 0,
          nilaiBuku: nilaiPerolehan,
          status: 'Aktif'
        };
        const saved = DB.add('aset', this.stampBranch(data));

        // Jurnal perolehan
        if (cara !== 'TanpaJurnal') {
          const akunAset = this.findAkun('1-1500');
          let akunKredit = null;
          if (cara === 'KasBank') {
            const bayarId = form.querySelector('[name="akunBayarId"]')?.value;
            akunKredit = bayarId ? DB.find('akun', bayarId) : this.findAkun('1-1000');
          } else {
            akunKredit = this.findAkun('2-1000');
          }
          if (akunAset && akunKredit) {
            App.syncJurnal(
              'Perolehan Aset',
              data.kodeAset,
              tgl,
              [
                { akunId: akunAset.id, debit: nilaiPerolehan, kredit: 0 },
                { akunId: akunKredit.id, debit: 0, kredit: nilaiPerolehan }
              ],
              `Perolehan aset ${data.namaAset}` + (cara === 'Hutang' ? ' (hutang)' : '')
            );
          }
        }
        Utils.showToast(
          cara === 'Hutang'
            ? 'Aset dicatat, jurnal draft & hutang ke pemasok dibuat'
            : ('Aset dicatat' + (cara !== 'TanpaJurnal' ? ' & jurnal draft dibuat' : ''))
        );
      }
      App.closeModal();
      App.navigate('aset');
    });
  },

  toggleBayarAkun() {
    const cara = document.getElementById('aset-cara-bayar')?.value;
    const wrap = document.getElementById('aset-akun-bayar-wrap');
    if (wrap) wrap.style.display = cara === 'KasBank' ? '' : 'none';
  },

  removeAset(id) {
    const a = DB.find('aset', id);
    if (!a) return;
    if (DB.get('asetPenyusutan').some(p => String(p.asetId) === String(id))) {
      Utils.showToast('Aset sudah punya histori penyusutan — gunakan Penghapusan', 'error');
      return;
    }
    if (!Utils.confirm('Hapus aset ini?')) return;
    // hapus jurnal draft perolehan
    DB.get('jurnal').filter(j =>
      String(j.noTransaksi) === String(a.kodeAset) && (j.status === 'Draft' || !j.status)
    ).forEach(j => DB.remove('jurnal', j.id));
    DB.remove('aset', id);
    Utils.showToast('Aset dihapus');
    App.navigate('aset');
  },

  viewKartu(id) {
    const a = DB.find('aset', id);
    if (!a) return;
    const nb = (Number(a.nilaiPerolehan) || 0) - (Number(a.akumulasiSusut) || 0);
    const hist = DB.get('asetPenyusutan')
      .filter(p => String(p.asetId) === String(id))
      .sort((x, y) => String(x.periodeKey).localeCompare(String(y.periodeKey)));
    const histHtml = hist.map((p, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${Utils.escapeHtml(p.periodeKey)}</td>
        <td>${Utils.formatDate(p.tanggal)}</td>
        <td class="text-right">${Utils.formatRupiah(p.nominal)}</td>
        <td class="text-right">${Utils.formatRupiah(p.akumulasiSetelah)}</td>
        <td class="text-right">${Utils.formatRupiah(p.nilaiBukuSetelah)}</td>
        <td>${Utils.escapeHtml(p.noJurnal || '-')}</td>
      </tr>
    `).join('') || `<tr><td colspan="7" class="text-center text-gray-400 py-4">Belum ada penyusutan</td></tr>`;

    const disp = DB.get('asetDisposal').filter(d => String(d.asetId) === String(id));
    const dispHtml = disp.map(d => `
      <div class="text-sm border rounded-lg p-3 bg-gray-50 mt-2">
        <div><strong>${Utils.escapeHtml(d.jenis)}</strong> — ${Utils.formatDate(d.tanggal)}</div>
        <div>Nilai jual: ${Utils.formatRupiah(d.nilaiJual)} | Nilai buku: ${Utils.formatRupiah(d.nilaiBukuSaatLepas)}</div>
        <div>Laba/Rugi: <strong class="${d.labaRugi >= 0 ? 'text-green-600' : 'text-danger-500'}">${Utils.formatRupiah(d.labaRugi)}</strong></div>
      </div>
    `).join('');

    App.openModal(`Kartu Aset — ${Utils.escapeHtml(a.kodeAset)}`, `
      <div class="text-sm grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Nama</p><p class="font-medium">${Utils.escapeHtml(a.namaAset)}</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Kategori</p><p class="font-medium">${Utils.escapeHtml(a.kategori || '-')}</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Status</p><p class="font-medium">${Utils.escapeHtml(a.status)}</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Nilai Perolehan</p><p class="font-medium">${Utils.formatRupiah(a.nilaiPerolehan)}</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Akumulasi Susut</p><p class="font-medium">${Utils.formatRupiah(a.akumulasiSusut)}</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Nilai Buku</p><p class="font-bold text-primary-700">${Utils.formatRupiah(nb)}</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Residu</p><p>${Utils.formatRupiah(a.nilaiResidu)}</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Umur</p><p>${a.umurManfaatBulan} bulan</p></div>
        <div class="bg-gray-50 rounded-lg p-3"><p class="text-xs text-gray-500">Susut / bulan</p><p>${Utils.formatRupiah(this.monthlyDep(a))}</p></div>
      </div>
      <h4 class="font-medium text-sm mb-2">Histori Penyusutan</h4>
      <div class="overflow-x-auto max-h-64 mb-3">
        <table class="data-table text-xs">
          <thead><tr><th>No</th><th>Periode</th><th>Tanggal</th><th class="text-right">Nominal</th><th class="text-right">Akumulasi</th><th class="text-right">Nilai Buku</th><th>No. Jurnal</th></tr></thead>
          <tbody>${histHtml}</tbody>
        </table>
      </div>
      ${disp.length ? `<h4 class="font-medium text-sm">Penghapusan</h4>${dispHtml}` : ''}
    `, null);
    document.getElementById('modal-save').classList.add('hidden');
  },

  // ========== PENYUSUTAN ==========
  renderPenyusutan(container) {
    this.ensureAccounts();
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const savedBulan = sessionStorage.getItem('susut_bulan') || curMonth;
    const savedTahun = sessionStorage.getItem('susut_tahun') || String(curYear);
    const periodeKey = `${savedTahun}-${savedBulan}`;

    const years = [];
    for (let y = curYear; y >= curYear - 10; y--) years.push(y);
    const months = [
      { v: '01', l: 'Januari' }, { v: '02', l: 'Februari' }, { v: '03', l: 'Maret' },
      { v: '04', l: 'April' }, { v: '05', l: 'Mei' }, { v: '06', l: 'Juni' },
      { v: '07', l: 'Juli' }, { v: '08', l: 'Agustus' }, { v: '09', l: 'September' },
      { v: '10', l: 'Oktober' }, { v: '11', l: 'November' }, { v: '12', l: 'Desember' }
    ];

    const aktif = DB.get('aset').filter(a => a.status === 'Aktif' || a.status === 'FullyDepreciated');
    const preview = aktif.map(a => {
      const nominal = this.calcDepForPeriod(a, periodeKey);
      return { ...a, nominalSusut: nominal };
    }).filter(a => a.nominalSusut > 0);

    const total = preview.reduce((s, a) => s + a.nominalSusut, 0);
    const already = DB.get('asetPenyusutan').filter(p => p.periodeKey === periodeKey);

    const rows = preview.map(a => `<tr>
      <td>${Utils.escapeHtml(a.kodeAset)}</td>
      <td>${Utils.escapeHtml(a.namaAset)}</td>
      <td class="text-right">${Utils.formatRupiah(a.nilaiPerolehan)}</td>
      <td class="text-right">${Utils.formatRupiah(a.akumulasiSusut)}</td>
      <td class="text-right">${Utils.formatRupiah((Number(a.nilaiPerolehan)||0)-(Number(a.akumulasiSusut)||0))}</td>
      <td class="text-right font-semibold text-primary-700">${Utils.formatRupiah(a.nominalSusut)}</td>
    </tr>`).join('') || `<tr><td colspan="6" class="text-center text-gray-400 py-8">Tidak ada aset yang perlu disusutkan untuk periode ini</td></tr>`;

    const histRows = already.slice().reverse().slice(0, 50).map(p => {
      const a = DB.find('aset', p.asetId);
      return `<tr>
        <td>${Utils.escapeHtml(p.periodeKey)}</td>
        <td>${Utils.escapeHtml(a?.kodeAset || '-')}</td>
        <td>${Utils.escapeHtml(a?.namaAset || '-')}</td>
        <td class="text-right">${Utils.formatRupiah(p.nominal)}</td>
        <td>${Utils.escapeHtml(p.noJurnal || '-')}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="5" class="text-center text-gray-400 py-4">Belum ada</td></tr>`;

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden mb-6">
        <div class="px-5 py-4 border-b flex flex-wrap justify-between gap-3 items-end">
          <div>
            <h3 class="font-semibold">Hitung Penyusutan (Garis Lurus)</h3>
            <p class="text-xs text-gray-500 mt-1">Periode: <strong>${periodeKey}</strong> — jurnal gabungan Dr Beban Penyusutan / Cr Akumulasi Penyusutan</p>
          </div>
          <div class="flex flex-wrap items-end gap-2">
            <div>
              <label class="text-xs text-gray-500 block mb-1">Bulan</label>
              <select id="susut-bulan" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Aset.applySusutPeriode()">
                ${months.map(m => `<option value="${m.v}" ${savedBulan === m.v ? 'selected' : ''}>${m.l}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="text-xs text-gray-500 block mb-1">Tahun</label>
              <select id="susut-tahun" class="border rounded-lg px-2 py-1.5 text-sm" onchange="Aset.applySusutPeriode()">
                ${years.map(y => `<option value="${y}" ${String(savedTahun) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
              </select>
            </div>
            <button onclick="Aset.postPenyusutan()" class="px-4 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm"
              ${preview.length ? '' : 'disabled style="opacity:0.5"'}>
              <i class="fas fa-calculator"></i> Proses Penyusutan
            </button>
          </div>
        </div>
        <div class="px-5 py-3 bg-gray-50 border-b flex justify-between text-sm">
          <span>${preview.length} aset</span>
          <span>Total beban: <strong>${Utils.formatRupiah(total)}</strong></span>
        </div>
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>
              <th>Kode</th><th>Nama</th><th class="text-right">Perolehan</th><th class="text-right">Akum. Susut</th>
              <th class="text-right">Nilai Buku</th><th class="text-right">Susut Periode Ini</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>

      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-3 border-b"><h4 class="font-medium text-sm">Histori Penyusutan Periode ${periodeKey}</h4></div>
        <div class="overflow-x-auto">
          <table class="data-table text-sm">
            <thead><tr><th>Periode</th><th>Kode</th><th>Nama</th><th class="text-right">Nominal</th><th>No. Jurnal</th></tr></thead>
            <tbody>${histRows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  applySusutPeriode() {
    sessionStorage.setItem('susut_bulan', document.getElementById('susut-bulan')?.value || '');
    sessionStorage.setItem('susut_tahun', document.getElementById('susut-tahun')?.value || '');
    App.navigate('penyusutan');
  },

  postPenyusutan() {
    this.ensureAccounts();
    const bulan = sessionStorage.getItem('susut_bulan') || String(new Date().getMonth() + 1).padStart(2, '0');
    const tahun = sessionStorage.getItem('susut_tahun') || String(new Date().getFullYear());
    const periodeKey = `${tahun}-${bulan}`;
    const lastDay = new Date(Number(tahun), Number(bulan), 0);
    const tanggal = lastDay.toISOString().slice(0, 10);

    const aktif = DB.get('aset').filter(a => a.status === 'Aktif' || a.status === 'FullyDepreciated');
    const lines = [];
    aktif.forEach(a => {
      const nominal = this.calcDepForPeriod(a, periodeKey);
      if (nominal > 0) lines.push({ aset: a, nominal });
    });
    if (!lines.length) {
      Utils.showToast('Tidak ada penyusutan untuk periode ini', 'error');
      return;
    }
    const total = lines.reduce((s, l) => s + l.nominal, 0);
    if (!Utils.confirm(`Proses penyusutan ${periodeKey}?\n${lines.length} aset, total ${Utils.formatRupiah(total)}`)) return;

    const akunBeban = this.findAkun('5-3000');
    const akunAkum = this.findAkun('1-1510');
    if (!akunBeban || !akunAkum) {
      Utils.showToast('Akun Beban/Akumulasi Penyusutan tidak ditemukan', 'error');
      return;
    }

    // Update each asset + histori
    lines.forEach(({ aset, nominal }) => {
      const akum = (Number(aset.akumulasiSusut) || 0) + nominal;
      const cost = Number(aset.nilaiPerolehan) || 0;
      const residu = Number(aset.nilaiResidu) || 0;
      const nilaiBuku = cost - akum;
      const status = nilaiBuku <= residu + 0.5 ? 'FullyDepreciated' : 'Aktif';
      DB.update('aset', aset.id, { akumulasiSusut: akum, nilaiBuku, status });
      DB.add('asetPenyusutan', {
        asetId: aset.id,
        periodeKey,
        tanggal,
        nominal,
        akumulasiSetelah: akum,
        nilaiBukuSetelah: nilaiBuku,
        noJurnal: '',
        status: 'Draft'
      });
    });

    const noRef = `DEP/${periodeKey}`;
    const jurnal = App.syncJurnal(
      'Penyusutan',
      noRef,
      tanggal,
      [
        { akunId: akunBeban.id, debit: total, kredit: 0 },
        { akunId: akunAkum.id, debit: 0, kredit: total }
      ],
      `Penyusutan aset periode ${periodeKey}`
    );

    if (jurnal) {
      DB.get('asetPenyusutan').filter(p => p.periodeKey === periodeKey && !p.noJurnal).forEach(p => {
        DB.update('asetPenyusutan', p.id, { noJurnal: jurnal.noJurnal, jurnalId: jurnal.id });
      });
    }

    Utils.showToast(`Penyusutan ${periodeKey} diproses — jurnal draft ${jurnal?.noJurnal || ''}`);
    App.navigate('penyusutan');
  },

  // ========== PENGHAPUSAN ==========
  openDisposal(asetId) {
    this.ensureAccounts();
    const a = DB.find('aset', asetId);
    if (!a) return;
    if (a.status === 'Disposed') {
      Utils.showToast('Aset sudah dihapus', 'error');
      return;
    }
    const nb = (Number(a.nilaiPerolehan) || 0) - (Number(a.akumulasiSusut) || 0);
    const akunKas = DB.get('akun').filter(x => x.tingkat == 4 && (String(x.noAkun).startsWith('1-1') || (x.namaAkun || '').toLowerCase().includes('kas') || (x.namaAkun || '').toLowerCase().includes('bank')));

    App.openModal(`Penghapusan Aset — ${Utils.escapeHtml(a.kodeAset)}`, `
      <div class="text-sm mb-3 p-3 bg-gray-50 rounded-lg">
        <div><strong>${Utils.escapeHtml(a.namaAset)}</strong></div>
        <div>Perolehan: ${Utils.formatRupiah(a.nilaiPerolehan)} | Akum. susut: ${Utils.formatRupiah(a.akumulasiSusut)}</div>
        <div>Nilai buku saat ini: <strong>${Utils.formatRupiah(nb)}</strong></div>
      </div>
      <div class="form-grid text-sm">
        <div class="form-group"><label>Tanggal *</label>
          <input type="date" name="tanggal" value="${Utils.today()}" required>
        </div>
        <div class="form-group"><label>Jenis *</label>
          <select name="jenis" id="disp-jenis" onchange="Aset.toggleDisposalJual()">
            <option value="Jual">Jual</option>
            <option value="Hibah">Hibah</option>
            <option value="Rusak">Rusak / Write-off</option>
            <option value="Hilang">Hilang</option>
          </select>
        </div>
        <div class="form-group" id="disp-jual-wrap">
          <label>Nilai Jual / Terima</label>
          <input type="number" name="nilaiJual" value="0" min="0" step="any" oninput="Aset.previewDisposalLR(${nb})">
        </div>
        <div class="form-group" id="disp-kas-wrap">
          <label>Akun Kas/Bank penerimaan</label>
          <select name="akunKasId">
            ${akunKas.map(x => `<option value="${x.id}">${x.noAkun} - ${Utils.escapeHtml(x.namaAkun)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group col-span-full">
          <label>Perkiraan Laba / Rugi</label>
          <p id="disp-lr" class="font-semibold">${Utils.formatRupiah(0 - nb)}</p>
        </div>
        <div class="form-group col-span-full"><label>Keterangan</label>
          <input name="keterangan" placeholder="Alasan penghapusan">
        </div>
      </div>
      <p class="text-xs text-gray-400 mt-2">Jurnal: keluar Aset & Akumulasi, catat kas (jika jual), dan laba/rugi pelepasan.</p>
    `, () => {
      const form = document.getElementById('modal-body');
      const tanggal = form.querySelector('[name="tanggal"]').value;
      const jenis = form.querySelector('[name="jenis"]').value;
      let nilaiJual = Utils.parseNumber(form.querySelector('[name="nilaiJual"]')?.value);
      if (jenis !== 'Jual') nilaiJual = 0;
      if (!tanggal) { Utils.showToast('Tanggal wajib', 'error'); return; }

      const cost = Number(a.nilaiPerolehan) || 0;
      const akum = Number(a.akumulasiSusut) || 0;
      const nilaiBuku = cost - akum;
      const labaRugi = nilaiJual - nilaiBuku;

      const akunAset = this.findAkun('1-1500');
      const akunAkum = this.findAkun('1-1510');
      const akunLaba = this.findAkun('4-2000');
      const akunRugi = this.findAkun('5-4000');
      if (!akunAset || !akunAkum) {
        Utils.showToast('Akun aset/akumulasi tidak ditemukan', 'error');
        return;
      }

      const entries = [];
      // Dr Akumulasi
      if (akum > 0) entries.push({ akunId: akunAkum.id, debit: akum, kredit: 0 });
      // Dr Kas jika jual
      if (nilaiJual > 0) {
        const kasId = form.querySelector('[name="akunKasId"]')?.value;
        const kas = kasId ? DB.find('akun', kasId) : this.findAkun('1-1000');
        if (kas) entries.push({ akunId: kas.id, debit: nilaiJual, kredit: 0 });
      }
      // Dr Rugi atau Cr Laba
      if (labaRugi < 0 && akunRugi) {
        entries.push({ akunId: akunRugi.id, debit: Math.abs(labaRugi), kredit: 0 });
      } else if (labaRugi > 0 && akunLaba) {
        entries.push({ akunId: akunLaba.id, debit: 0, kredit: labaRugi });
      }
      // Cr Aset
      entries.push({ akunId: akunAset.id, debit: 0, kredit: cost });

      const totalD = entries.reduce((s, e) => s + e.debit, 0);
      const totalK = entries.reduce((s, e) => s + e.kredit, 0);
      if (Math.round(totalD) !== Math.round(totalK)) {
        Utils.showToast(`Jurnal tidak balance D ${totalD} K ${totalK}`, 'error');
        return;
      }

      if (!Utils.confirm(`Hapus aset ${a.kodeAset}?\nLaba/Rugi: ${Utils.formatRupiah(labaRugi)}`)) return;

      const disp = {
        asetId: a.id,
        tanggal,
        jenis,
        nilaiJual,
        nilaiBukuSaatLepas: nilaiBuku,
        labaRugi,
        keterangan: form.querySelector('[name="keterangan"]').value
      };
      DB.add('asetDisposal', disp);

      DB.update('aset', a.id, {
        status: 'Disposed',
        nilaiBuku: 0,
        disposedAt: tanggal,
        disposedNilaiJual: nilaiJual
      });

      const jurnal = App.syncJurnal(
        'Penghapusan Aset',
        `DISP/${a.kodeAset}`,
        tanggal,
        entries,
        form.querySelector('[name="keterangan"]').value || `Penghapusan ${a.namaAset} (${jenis})`
      );

      Utils.showToast(jurnal ? 'Aset dihapus & jurnal draft dibuat' : 'Aset dihapus');
      App.closeModal();
      App.navigate('aset');
    });

    setTimeout(() => {
      this.toggleDisposalJual();
      this.previewDisposalLR(nb);
    }, 50);
  },

  toggleDisposalJual() {
    const jenis = document.getElementById('disp-jenis')?.value;
    const show = jenis === 'Jual';
    const jw = document.getElementById('disp-jual-wrap');
    const kw = document.getElementById('disp-kas-wrap');
    if (jw) jw.style.display = show ? '' : 'none';
    if (kw) kw.style.display = show ? '' : 'none';
  },

  previewDisposalLR(nilaiBuku) {
    const jenis = document.getElementById('disp-jenis')?.value;
    let jual = Utils.parseNumber(document.querySelector('[name="nilaiJual"]')?.value);
    if (jenis !== 'Jual') jual = 0;
    const lr = jual - nilaiBuku;
    const el = document.getElementById('disp-lr');
    if (el) {
      el.textContent = Utils.formatRupiah(lr);
      el.className = 'font-semibold ' + (lr >= 0 ? 'text-green-600' : 'text-danger-500');
    }
  }
};
window.Aset = Aset;

