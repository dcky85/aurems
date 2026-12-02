/**
 * POS — checkout, create member, journal posting
 * Extends global PosModule (classic script, no bundler required)
 */
Object.assign(PosModule, {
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
  }
});
