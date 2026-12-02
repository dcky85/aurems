/**
 * POS — main form UI, member search, mode switch
 * Extends global PosModule (classic script, no bundler required)
 */
Object.assign(PosModule, {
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
  }
});
