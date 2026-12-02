# Arsitektur Frontend SimpleFinaure

## Prinsip

1. **Feature folder** — modul besar dipecah per tanggung jawab, bukan satu file 2000+ baris.
2. **Global facade** — `PosModule`, `Transaksi`, `Laporan` tetap ada (kompatibel `App.navigate`).
3. **Classic scripts** — `Object.assign(Module, { ... })` tanpa bundler wajib.
4. **Legacy backup** — `*.legacy.js` menyimpan versi monolitik untuk rollback.

## Load order (index.html)

```
db.js → utils.js → table.js → print.js → app.js
→ modules kecil (dashboard, master, …)
→ pos/pos-core → pos-cart → pos-ui → pos-checkout → pos-list
→ transaksi/tx-core → tx-pembelian → … → tx-actions
→ laporan/lp-core → lp-keuangan → … → lp-histori-kas
→ modules lain (checkin, user, …)
```

## Menambah fitur

- File baru di folder feature yang sesuai.
- Jangan menambah logic besar ke `app.js` / `db.js`.
- UI tidak memanggil `fetch` langsung — lewat helper API di feature atau `DB.*`.

## Migrasi berikutnya (opsional)

1. ES modules + esbuild
2. Shared `format.js` / `branch.js` tanpa duplikasi
3. Pure builders laporan dipakai server & client
