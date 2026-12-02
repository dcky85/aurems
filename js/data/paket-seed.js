/** Seed 36 paket kelas dari daftar paket.xlsx — Studio = cabang */
const PAKET_SEED = [
  { cabang: 'KBP', nama: 'SEPilates 9.9 Tower Special Deals', jenis: 'Tower', sesi: 2, harga: 190000, normal: 318000, hari: 14, promo: true },
  { cabang: 'KBP', nama: 'Mat 4x Session', jenis: 'Mat', sesi: 4, harga: 329000, hari: 30 },
  { cabang: 'KBP', nama: 'HOT MAT 4x Session', jenis: 'Hot Mat', sesi: 4, harga: 449000, hari: 30 },
  { cabang: 'KBP', nama: 'CHAIR 4x Session', jenis: 'Chair', sesi: 4, harga: 549000, hari: 30 },
  { cabang: 'KBP', nama: 'Reformer 4x Session', jenis: 'Reformer', sesi: 4, harga: 549000, hari: 30 },
  { cabang: 'KBP', nama: 'SPINE 4 CLASS PASS', jenis: 'Spine Corrector', sesi: 4, harga: 549000, hari: 30 },
  { cabang: 'KBP', nama: 'Reformer & Chair - 4 Class Pass', jenis: 'Reformer, Chair', sesi: 4, harga: 549000, hari: 30 },
  { cabang: 'KBP', nama: 'Tower 4x Session', jenis: 'Tower', sesi: 4, harga: 549000, hari: 30 },
  { cabang: 'KBP', nama: 'Mat 8x Session', jenis: 'Mat', sesi: 8, harga: 569000, hari: 90 },
  { cabang: 'KBP', nama: 'HOT MAT 8x Session', jenis: 'Hot Mat', sesi: 8, harga: 799000, hari: 90 },
  { cabang: 'KBP', nama: 'SEPilates 9.9 COMBO 10x MAT & HOT MAT', jenis: 'Mat, Hot Mat', sesi: 10, harga: 900000, normal: 1200000, hari: 45, promo: true },
  { cabang: 'KBP', nama: 'CHAIR 8x Session', jenis: 'Chair', sesi: 8, harga: 999000, hari: 90 },
  { cabang: 'KBP', nama: 'Tower 8x Session', jenis: 'Tower', sesi: 8, harga: 999000, hari: 90 },
  { cabang: 'KBP', nama: 'Mat 16x Session', jenis: 'Mat', sesi: 16, harga: 999000, hari: 150 },
  { cabang: 'KBP', nama: 'Reformer & Chair - 8 Class Pass', jenis: 'Reformer, Chair', sesi: 8, harga: 999000, hari: 90 },
  { cabang: 'KBP', nama: 'SPINE Corrector 8x Session', jenis: 'Spine Corrector', sesi: 8, harga: 999000, hari: 90 },
  { cabang: 'KBP', nama: 'Reformer 8x Session', jenis: 'Reformer', sesi: 8, harga: 999000, hari: 90 },
  { cabang: 'KBP', nama: 'HOT MAT 16x Session', jenis: 'Hot Mat', sesi: 16, harga: 1499000, hari: 150 },
  { cabang: 'KBP', nama: 'CHAIR 16x Session', jenis: 'Chair', sesi: 16, harga: 1799000, hari: 150 },
  { cabang: 'KBP', nama: 'Reformer 16x Session', jenis: 'Reformer', sesi: 16, harga: 1799000, hari: 150 },
  { cabang: 'KBP', nama: 'SPINE Corrector 16x Session', jenis: 'Spine Corrector', sesi: 16, harga: 1799000, hari: 150 },
  { cabang: 'KBP', nama: 'Reformer & Chair - 16 Class Pass', jenis: 'Reformer, Chair', sesi: 16, harga: 1799000, hari: 150 },
  { cabang: 'KBP', nama: 'Tower 16x Session', jenis: 'Tower', sesi: 16, harga: 1799000, hari: 150 },
  { cabang: 'KBP', nama: 'SEPTEMBER DEALS 20x SESH', jenis: 'Chair, Reformer, Spine Corrector, Teen Reformer, Tower', sesi: 20, harga: 1990000, normal: 3180000, hari: 99, promo: true },
  { cabang: 'Tasikmalaya', nama: 'Mat - 4 Class Pass', jenis: 'Mat', sesi: 4, harga: 249000, hari: 30 },
  { cabang: 'Tasikmalaya', nama: '9.9 PROMO TOWER - 3 Class Pass', jenis: 'Tower', sesi: 3, harga: 249000, normal: 360000, hari: 20, promo: true },
  { cabang: 'Tasikmalaya', nama: 'Spine Corrector & Hot mat – 4 Class Pass', jenis: 'Spine Corrector, Hot Mat', sesi: 4, harga: 329000, hari: 30 },
  { cabang: 'Tasikmalaya', nama: 'Reformer & Chair - 4 Class Pass', jenis: 'Reformer, Chair', sesi: 4, harga: 379000, hari: 30 },
  { cabang: 'Tasikmalaya', nama: 'Mat – 8 Class Pass', jenis: 'Mat', sesi: 8, harga: 479000, hari: 90 },
  { cabang: 'Tasikmalaya', nama: 'Spine Corrector & Hot mat – 8 Class Pass', jenis: 'Spine Corrector, Hot Mat', sesi: 8, harga: 629000, hari: 90 },
  { cabang: 'Tasikmalaya', nama: '9.9 Mat Bundling Pilates - 10 Class Pass', jenis: 'Hot Mat, Mat', sesi: 10, harga: 699000, hari: 60, promo: true },
  { cabang: 'Tasikmalaya', nama: 'Reformer & Chair - 8 Class Pass', jenis: 'Reformer, Chair', sesi: 8, harga: 699000, hari: 90 },
  { cabang: 'Cianjur', nama: 'Mat Starter 4x', jenis: 'Mat', sesi: 4, harga: 249000, hari: 30, ket: 'One-time payment' },
  { cabang: 'Cianjur', nama: 'Reformer Starter 4x', jenis: 'Reformer', sesi: 4, harga: 379000, hari: 30, ket: 'One-time payment' },
  { cabang: 'Cianjur', nama: 'Mat Starter 8x', jenis: 'Mat', sesi: 8, harga: 479000, hari: 90, ket: 'One-time payment' },
  { cabang: 'Cianjur', nama: 'Reformer Starter 8x', jenis: 'Reformer', sesi: 8, harga: 699000, hari: 90, ket: 'One-time payment' }
];

async function importPaketKelas() {
  if (!confirm('Impor 36 paket kelas dari daftar? Paket dengan kode yang sama akan dilewati.')) return;
  const branches = (typeof CabangModule !== 'undefined' && CabangModule.branches) ? CabangModule.branches : [];
  const existing = DB.get('membershipPlan') || [];
  const byKode = new Set(existing.map(p => String(p.kode || '').toUpperCase()));
  let added = 0, skipped = 0;
  const prefix = { KBP: 'KBP', Tasikmalaya: 'TSK', Cianjur: 'CJR' };
  for (const p of PAKET_SEED) {
    const kode = `${prefix[p.cabang] || 'PKG'}-${p.nama.replace(/[^A-Za-z0-9]+/g, '').slice(0, 12).toUpperCase()}`;
    if (byKode.has(kode)) { skipped++; continue; }
    const branch = branches.find(b =>
      String(b.nama || '').toLowerCase().includes(p.cabang.toLowerCase()) ||
      String(b.kode || '').toLowerCase() === p.cabang.toLowerCase()
    );
    const item = {
      kode,
      nama: p.nama,
      tipe: 'class_package',
      branchNama: p.cabang,
      branch_id: branch ? branch.id : null,
      jenisKelas: p.jenis,
      durasiHari: p.hari,
      harga: p.harga,
      hargaNormal: p.normal || null,
      jumlahKunjungan: p.sesi,
      isPromo: !!p.promo,
      deskripsi: p.ket || (p.promo ? 'Promo' : ''),
      aktifDalamHari: 60,
      mulaiDariKelasPertama: true,
      is_active: true,
      berlakuSemuaCabang: false,
      created_at: new Date().toISOString()
    };
    try {
      if (typeof DB.addAsync === 'function') await DB.addAsync('membershipPlan', item);
      else DB.add('membershipPlan', item);
      byKode.add(kode);
      added++;
    } catch (e) {
      skipped++;
    }
  }
  Utils.showToast(`Impor selesai: ${added} ditambah, ${skipped} dilewati`);
  if (typeof App !== 'undefined') App.navigate('membership-plan');
}
window.importPaketKelas = importPaketKelas;
