/**
 * Transaksi — hapus & edit entry points
 * Extends global Transaksi
 */
Object.assign(Transaksi, {
  async removeTransaksi(collection, id) {
    let rec = DB.find(collection, id);
    if (!rec && typeof DB.fetchRecord === 'function') {
      try { rec = await DB.fetchRecord(collection, id); } catch (_) {}
    }
    if (rec && typeof Penutupan !== 'undefined' && Penutupan.isDateLocked(rec.tanggal)) {
      Utils.showToast('Periode tahun ini sudah ditutup (terkunci). Tidak bisa dihapus.', 'error');
      return;
    }
    if (rec && typeof Laporan !== 'undefined' && typeof Laporan.isRecordLocked === 'function' && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal di Jurnal Umum dulu.', 'error');
      return;
    }
    if (!Utils.confirm('Yakin ingin menghapus transaksi ini?\n\nJurnal draft terkait (jika ada) juga akan dihapus.')) return;
    try {
      if (typeof DB.removeAsync === 'function') {
        await DB.removeAsync(collection, id);
      } else {
        // fallback: hapus jurnal draft lokal + record
        if (rec) {
          const keys = [rec.noTransaksi, rec.noBukti, rec.posNo].filter(Boolean).map(String);
          (DB.get('jurnal') || []).filter(j =>
            keys.includes(String(j.noTransaksi || '')) &&
            (j.status === 'Draft' || !j.status)
          ).forEach(j => DB.remove('jurnal', j.id));
        }
        DB.remove(collection, id);
      }
      Utils.showToast('Transaksi dihapus (jurnal draft terkait ikut dihapus jika ada)');
      App.navigate(collection === 'kasbank' ? 'kasbank' : collection);
    } catch (e) {
      Utils.showToast(e.message || 'Gagal menghapus transaksi', 'error');
    }
  },

  async editPembelian(id) {
    let rec = DB.find('pembelian', id);
    if (!rec) rec = await DB.fetchRecord('pembelian', id);
    if (rec && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal dulu.', 'error');
      return;
    }
    this.openPembelianForm(id);
  },

  async editPenjualan(id) {
    let rec = DB.find('penjualan', id);
    if (!rec) rec = await DB.fetchRecord('penjualan', id);
    if (rec && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal dulu.', 'error');
      return;
    }
    this.openPenjualanForm(id);
  },

  editPenerimaan(id) {
    const rec = DB.find('penerimaan', id);
    if (rec && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal dulu.', 'error');
      return;
    }
    this.openPenerimaanForm(id);
  },

  editPengiriman(id) {
    const rec = DB.find('pengiriman', id);
    if (rec && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal dulu.', 'error');
      return;
    }
    this.openPengirimanForm(id);
  },

  editKasBank(id) {
    const rec = DB.find('kasbank', id);
    if (rec && Laporan.isRecordLocked(rec)) {
      Utils.showToast('Data terkunci: jurnal terkait sudah Posted. Unpost jurnal dulu.', 'error');
      return;
    }
    this.openKasBankForm(id);
  }
});
