# Modul POS (modular)

| File | Tanggung jawab |
|------|----------------|
| `pos-core.js` | State, load data, numbering, helper cabang/akun |
| `pos-cart.js` | Keranjang, total, diskon, voucher, picker plan/produk |
| `pos-ui.js` | Render form POS, mode new/renew, cari member |
| `pos-checkout.js` | Checkout, buat/update member, jurnal |
| `pos-list.js` | Daftar transaksi, edit/hapus, cetak, email |

API publik tetap `PosModule` (kompatibel dengan `App.navigate('pos')`).
