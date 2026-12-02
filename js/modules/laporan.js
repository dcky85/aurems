/**
 * Laporan — shim (modular: js/modules/laporan/*.js)
 * Backup: laporan.legacy.js
 */
(function () {
  if (typeof Laporan !== 'undefined' && Laporan.renderKeuangan) return;
  console.warn('[Laporan] Modular scripts belum di-load. Update index.html.');
})();
