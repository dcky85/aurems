/**
 * POS — shim
 * Implementasi modular: js/modules/pos/*.js
 * Backup monolitik: pos.legacy.js
 */
(function () {
  if (typeof PosModule !== 'undefined' && PosModule.checkout) return;
  console.warn('[POS] Modular scripts belum di-load. Update index.html.');
})();
