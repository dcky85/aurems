/**
 * Transaksi — shim (modular: js/modules/transaksi/*.js)
 * Backup: transaksi.legacy.js
 */
(function () {
  if (typeof Transaksi !== 'undefined' && Transaksi.renderPembelian) return;
  console.warn('[Transaksi] Modular scripts belum di-load. Update index.html.');
})();
