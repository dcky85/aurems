/**
 * Master Data Modules — with Search, Sort, Filter, Edit
 */
const Master = {
  configs: {
    proyek: {
      title: 'Proyek',
      searchKeys: ['noProyek', 'namaProyek', 'catatan'],
      fields: [
        { key: 'noProyek', label: 'No. Proyek', type: 'text', required: true },
        { key: 'namaProyek', label: 'Nama Proyek', type: 'text', required: true },
        { key: 'catatan', label: 'Catatan Proyek', type: 'textarea' },
        { key: 'nilaiProyek', label: 'Nilai Proyek', type: 'number' },
        { key: 'tglMulai', label: 'Tanggal Mulai', type: 'date' },
        { key: 'tglBerakhir', label: 'Tanggal Berakhir', type: 'date' }
      ],
      columns: [
        { key: 'noProyek', label: 'No. Proyek' },
        { key: 'namaProyek', label: 'Nama Proyek' },
        { key: 'nilaiProyek', label: 'Nilai', format: 'rupiah' },
        { key: 'tglMulai', label: 'Mulai', format: 'date' },
        { key: 'tglBerakhir', label: 'Berakhir', format: 'date' }
      ]
    },
    akun: {
      title: 'Akun',
      searchKeys: ['noAkun', 'namaAkun'],
      filters: [
        { key: 'tingkat', label: 'Tingkat', options: [
          { v: '1', l: '1 - Akun Utama' }, { v: '2', l: '2 - Sub Akun' },
          { v: '3', l: '3 - Akun Induk' }, { v: '4', l: '4 - Akun Transaksi' }
        ]},
        { key: 'saldoNormal', label: 'Saldo', options: [
          { v: 'Debit', l: 'Debit' }, { v: 'Kredit', l: 'Kredit' }
        ]}
      ],
      fields: [
        { key: 'noAkun', label: 'No. Akun', type: 'text', required: true },
        { key: 'namaAkun', label: 'Nama Akun', type: 'text', required: true },
        { key: 'tingkat', label: 'Tingkat', type: 'select', options: [
          { v: 1, l: '1 - Akun Utama' }, { v: 2, l: '2 - Sub Akun' },
          { v: 3, l: '3 - Akun Induk' }, { v: 4, l: '4 - Akun Transaksi' }
        ], required: true },
        { key: 'saldoNormal', label: 'Saldo Normal', type: 'select', options: [
          { v: 'Debit', l: 'Debit' }, { v: 'Kredit', l: 'Kredit' }
        ], required: true }
      ],
      columns: [
        { key: 'noAkun', label: 'No. Akun' },
        { key: 'namaAkun', label: 'Nama Akun' },
        { key: 'tingkat', label: 'Tingkat', format: 'tingkat' },
        { key: 'saldoNormal', label: 'Saldo Normal', format: 'badge' }
      ]
    },
    produk: {
      title: 'Produk',
      searchKeys: ['namaProduk', 'sku', 'kategori', 'merek'],
      filters: [
        { key: 'kategori', label: 'Kategori', dynamic: true },
        { key: 'merek', label: 'Merek', dynamic: true }
      ],
      fields: [
        { key: 'namaProduk', label: 'Nama Produk', type: 'text', required: true },
        { key: 'tipeProduk', label: 'Tipe', type: 'select', options: [
          { v: 'Barang', l: 'Barang (stok + HPP)' },
          { v: 'Jasa', l: 'Jasa (tanpa stok/HPP)' }
        ], required: true },
        { key: 'kategori', label: 'Kategori Produk', type: 'select', optionsFrom: 'kategoriProduk', optionKey: 'nama' },
        { key: 'satuan', label: 'Satuan', type: 'select', optionsFrom: 'satuan', optionKey: 'nama' },
        { key: 'sku', label: 'No. SKU', type: 'text' },
        { key: 'merek', label: 'Merek', type: 'select', optionsFrom: 'merek', optionKey: 'nama' },
        { key: 'hargaJual', label: 'Harga Jual', type: 'number', required: true },
        { key: 'hargaBeli', label: 'Harga Beli (referensi)', type: 'number' },
        { key: 'stokMinimum', label: 'Stok Minimum (Barang)', type: 'number' }
      ],
      columns: [
        { key: 'sku', label: 'SKU' },
        { key: 'namaProduk', label: 'Nama Produk' },
        { key: 'tipeProduk', label: 'Tipe' },
        { key: 'kategori', label: 'Kategori' },
        { key: 'satuan', label: 'Satuan' },
        { key: 'hargaJual', label: 'Harga Jual', format: 'rupiah' },
        { key: 'merek', label: 'Merek' }
      ]
    },
    'kategori-produk': {
      title: 'Kategori Produk',
      collection: 'kategoriProduk',
      searchKeys: ['nama', 'keterangan'],
      fields: [
        { key: 'nama', label: 'Nama Kategori', type: 'text', required: true },
        { key: 'keterangan', label: 'Keterangan', type: 'text' }
      ],
      columns: [
        { key: 'nama', label: 'Nama Kategori' },
        { key: 'keterangan', label: 'Keterangan' }
      ]
    },
    satuan: {
      title: 'Satuan',
      searchKeys: ['nama', 'keterangan'],
      fields: [
        { key: 'nama', label: 'Nama Satuan', type: 'text', required: true },
        { key: 'keterangan', label: 'Keterangan', type: 'text' }
      ],
      columns: [
        { key: 'nama', label: 'Nama Satuan' },
        { key: 'keterangan', label: 'Keterangan' }
      ]
    },
    merek: {
      title: 'Merek',
      searchKeys: ['nama', 'keterangan'],
      fields: [
        { key: 'nama', label: 'Nama Merek', type: 'text', required: true },
        { key: 'keterangan', label: 'Keterangan', type: 'text' }
      ],
      columns: [
        { key: 'nama', label: 'Nama Merek' },
        { key: 'keterangan', label: 'Keterangan' }
      ]
    },
    pemasok: {
      title: 'Pemasok',
      searchKeys: ['namaPemasok', 'idPemasok', 'telepon', 'handphone', 'email', 'npwp', 'noRekening', 'namaPenanggungJawab', 'alamatGudang'],
      fields: [
        { key: 'namaPemasok', label: 'Nama Pemasok', type: 'text', required: true },
        { key: 'idPemasok', label: 'Id Pemasok', type: 'text' },
        { key: 'namaPenanggungJawab', label: 'Nama Penanggung Jawab', type: 'text' },
        { key: 'alamat', label: 'Alamat', type: 'textarea' },
        { key: 'alamatGudang', label: 'Alamat Gudang', type: 'textarea' },
        { key: 'telepon', label: 'No Telepon', type: 'text' },
        { key: 'handphone', label: 'Handphone', type: 'text' },
        { key: 'email', label: 'Email', type: 'email' },
        { key: 'noRekening', label: 'No. Rekening', type: 'text', placeholder: 'Bank · No. rekening · Atas nama' },
        { key: 'npwp', label: 'NPWP', type: 'text' }
      ],
      columns: [
        { key: 'idPemasok', label: 'ID' },
        { key: 'namaPemasok', label: 'Nama' },
        { key: 'namaPenanggungJawab', label: 'Penanggung Jawab' },
        { key: 'telepon', label: 'Telepon' },
        { key: 'noRekening', label: 'No. Rekening' },
        { key: 'email', label: 'Email' }
      ]
    },
    'rekening-kas': {
      collection: 'rekeningKas',
      title: 'Rekening Kas/Bank',
      searchKeys: ['kode', 'nama', 'noRekening', 'atasNama', 'branchNama'],
      fields: [
        { key: 'kode', label: 'Kode', type: 'text', required: true },
        { key: 'nama', label: 'Nama rekening', type: 'text', required: true },
        { key: 'jenis', label: 'Jenis', type: 'select', options: ['kas', 'bank', 'e-wallet'], required: true },
        { key: 'branch_id', label: 'Cabang pemilik', type: 'text', required: true },
        { key: 'akunId', label: 'ID Akun COA', type: 'text', required: true },
        { key: 'noAkun', label: 'No. Akun COA', type: 'text' },
        { key: 'noRekening', label: 'No. Rekening bank', type: 'text' },
        { key: 'atasNama', label: 'Atas nama', type: 'text' },
        { key: 'isDefaultPos', label: 'Default POS', type: 'select', options: ['Ya', 'Tidak'] },
        { key: 'isDefaultPiutang', label: 'Default Piutang', type: 'select', options: ['Ya', 'Tidak'] },
        { key: 'isDefaultHutang', label: 'Default Hutang', type: 'select', options: ['Ya', 'Tidak'] },
        { key: 'isActive', label: 'Aktif', type: 'select', options: ['Ya', 'Tidak'] }
      ],
      columns: [
        { key: 'kode', label: 'Kode' },
        { key: 'nama', label: 'Nama' },
        { key: 'jenis', label: 'Jenis' },
        { key: 'branch_id', label: 'Cabang' },
        { key: 'noAkun', label: 'COA' },
        { key: 'isDefaultPos', label: 'Def. POS' }
      ]
    },
    pelanggan: {
      title: 'Pelanggan',
      searchKeys: ['namaPelanggan', 'idPelanggan', 'telepon', 'handphone', 'email', 'npwp', 'pic', 'termOfPayment'],
      fields: [
        { key: 'namaPelanggan', label: 'Nama Pelanggan', type: 'text', required: true },
        { key: 'idPelanggan', label: 'Id Pelanggan', type: 'text' },
        { key: 'pic', label: 'PIC', type: 'text' },
        { key: 'termOfPayment', label: 'Term of Payment', type: 'text' },
        { key: 'alamat', label: 'Alamat', type: 'textarea' },
        { key: 'telepon', label: 'No Telepon', type: 'text' },
        { key: 'handphone', label: 'Handphone', type: 'text' },
        { key: 'email', label: 'Email', type: 'email' },
        { key: 'npwp', label: 'NPWP', type: 'text' }
      ],
      columns: [
        { key: 'idPelanggan', label: 'ID' },
        { key: 'namaPelanggan', label: 'Nama' },
        { key: 'pic', label: 'PIC' },
        { key: 'termOfPayment', label: 'TOP' },
        { key: 'telepon', label: 'Telepon' },
        { key: 'email', label: 'Email' }
      ]
    },

    'jenis-kelas': {
      title: 'Jenis Kelas',
      collection: 'jenisKelas',
      searchKeys: ['kode', 'nama'],
      fields: [
        { key: 'kode', label: 'Kode', type: 'text', required: true },
        { key: 'nama', label: 'Nama Jenis Kelas', type: 'text', required: true },
        { key: 'is_active', label: 'Aktif', type: 'select', options: [
          { v: '1', l: 'Aktif' }, { v: '0', l: 'Nonaktif' }
        ], required: true }
      ],
      columns: [
        { key: 'kode', label: 'Kode' },
        { key: 'nama', label: 'Nama' },
        { key: 'is_active', label: 'Status', format: 'badge' }
      ]
    },
    coach: {
      title: 'Coach',
      collection: 'coach',
      searchKeys: ['kode', 'nama', 'spesialisasi', 'telepon', 'email'],
      fields: [
        { key: 'kode', label: 'Kode Coach', type: 'text', required: true },
        { key: 'nama', label: 'Nama Coach', type: 'text', required: true },
        { key: 'branch_id', label: 'Cabang', type: 'select', optionsFrom: 'cabang', required: true },
        { key: 'spesialisasi', label: 'Spesialisasi', type: 'text' },
        { key: 'telepon', label: 'Telepon / WA', type: 'text' },
        { key: 'email', label: 'Email', type: 'email' },
        { key: 'status', label: 'Status', type: 'select', options: [
          { v: 'Aktif', l: 'Aktif' }, { v: 'Nonaktif', l: 'Nonaktif' }
        ], required: true },
        { key: 'gajiPokok', label: 'Gaji Pokok / bulan (0 = freelance)', type: 'number' },
        { key: 'tunjangan', label: 'Tunjangan tetap / bulan', type: 'number' },
        { key: 'tarifSesiPrivat', label: 'Tarif fallback (jika paket tidak ketemu)', type: 'number' },
        { key: 'persenBagiHasil', label: '% komisi kehadiran (mis. 30) — (harga paket÷sesi)×%', type: 'number' },
        { key: 'honorPerSesi', label: 'Honor tetap/sesi (opsional, override rumus paket)', type: 'number' },
        { key: 'tarifKelasGroup', label: 'Honor / kelas kelompok (Rp)', type: 'number' },
        { key: 'persenKomisiClosing', label: '% komisi closing paket (mis. 10)', type: 'number' },
        { key: 'catatan', label: 'Catatan', type: 'textarea' }
      ],
      columns: [
        { key: 'kode', label: 'Kode' },
        { key: 'nama', label: 'Nama' },
        { key: 'branchNama', label: 'Cabang' },
        { key: 'spesialisasi', label: 'Spesialisasi' },
        { key: 'gajiPokok', label: 'Gaji', format: 'rupiah' },
        { key: 'tarifSesiPrivat', label: 'Tarif PT', format: 'rupiah' },
        { key: 'status', label: 'Status' }
      ]
    },
    karyawan: {
      title: 'Karyawan',
      searchKeys: ['namaKaryawan', 'idKaryawan', 'telepon', 'handphone', 'email', 'npwp'],
      fields: [
        { key: 'namaKaryawan', label: 'Nama Karyawan', type: 'text', required: true },
        { key: 'idKaryawan', label: 'Id Karyawan', type: 'text' },
        { key: 'branch_id', label: 'Cabang', type: 'select', optionsFrom: 'cabang', required: true },
        { key: 'alamat', label: 'Alamat', type: 'textarea' },
        { key: 'telepon', label: 'No Telepon', type: 'text' },
        { key: 'handphone', label: 'Handphone', type: 'text' },
        { key: 'email', label: 'Email', type: 'email' },
        { key: 'npwp', label: 'NPWP', type: 'text' },
        { key: 'gajiPokok', label: 'Gaji Pokok (default)', type: 'number' },
        { key: 'tunjangan', label: 'Tunjangan (default)', type: 'number' },
        { key: 'status', label: 'Status', type: 'select', options: [
          { v: 'Aktif', l: 'Aktif' }, { v: 'Nonaktif', l: 'Nonaktif' }
        ] }
      ],
      columns: [
        { key: 'idKaryawan', label: 'ID' },
        { key: 'namaKaryawan', label: 'Nama' },
        { key: 'branchNama', label: 'Cabang' },
        { key: 'telepon', label: 'Telepon' },
        { key: 'gajiPokok', label: 'Gaji', format: 'rupiah' },
        { key: 'email', label: 'Email' }
      ]
    },
    'membership-plan': {
      title: 'Paket Membership',
      collection: 'membershipPlan',
      searchKeys: ['kode', 'nama', 'tipe', 'deskripsi'],
      filters: [
        { key: 'tipe', label: 'Tipe', options: [
          { v: 'membership', l: 'Membership' },
          { v: 'class_package', l: 'Paket Kelas' },
          { v: 'drop_in', l: 'Drop-in' },
          { v: 'private', l: 'Private' }
        ]}
      ],
      fields: [
        { key: 'kode', label: 'Kode Paket', type: 'text', required: true },
        { key: 'nama', label: 'Nama Paket', type: 'text', required: true },
        { key: 'tipe', label: 'Tipe', type: 'select', required: true, options: [
          { v: 'membership', l: 'Membership (unlimited / periode)' },
          { v: 'class_package', l: 'Paket Kelas (jumlah sesi)' },
          { v: 'drop_in', l: 'Drop-in (sekali datang)' },
          { v: 'private', l: 'Private Session' }
        ]},
        { key: 'branch_id', label: 'Cabang', type: 'select', optionsFrom: 'cabang' },
        { key: 'jenisKelas', label: 'Jenis Kelas', type: 'select', optionsFrom: 'jenisKelas', optionKey: 'nama' },
        { key: 'durasiHari', label: 'Durasi (hari)', type: 'number', required: true },
        { key: 'harga', label: 'Harga (Rp)', type: 'number', required: true },
        { key: 'hargaNormal', label: 'Harga Normal (coret)', type: 'number' },
        { key: 'jumlahKunjungan', label: 'Jumlah Kunjungan (kosong = unlimited)', type: 'number' },
        { key: 'isPromo', label: 'Promo', type: 'select', options: [
          { v: true, l: 'Ya' }, { v: false, l: 'Tidak' }
        ]},
        { key: 'deskripsi', label: 'Deskripsi / Benefit', type: 'textarea' },
        { key: 'is_active', label: 'Aktif', type: 'select', options: [
          { v: true, l: 'Aktif' }, { v: false, l: 'Nonaktif' }
        ], required: true },
        { key: 'berlakuSemuaCabang', label: 'Berlaku Semua Cabang', type: 'select', options: [
          { v: true, l: 'Ya' }, { v: false, l: 'Tidak' }
        ]}
      ],
      columns: [
        { key: 'kode', label: 'Kode' },
        { key: 'nama', label: 'Nama Paket' },
        { key: 'branchNama', label: 'Cabang' },
        { key: 'jenisKelas', label: 'Jenis Kelas' },
        { key: 'jumlahKunjungan', label: 'Sesi' },
        { key: 'harga', label: 'Harga', format: 'rupiah' },
        { key: 'is_active', label: 'Status', format: 'badge' }
      ]
    },
    voucher: {
      title: 'Voucher',
      collection: 'voucher',
      searchKeys: ['kode', 'nama', 'berlakuUntuk', 'catatan'],
      filters: [
        { key: 'berlakuUntuk', label: 'Berlaku Untuk', options: [
          { v: 'transaksi', l: 'Seluruh Transaksi' },
          { v: 'produk', l: '1 Produk' },
          { v: 'kategori', l: 'Kategori' }
        ]},
        { key: 'is_active', label: 'Status', options: [
          { v: '1', l: 'Aktif' }, { v: '0', l: 'Nonaktif' }
        ]}
      ],
      fields: [
        { key: 'kode', label: 'Kode Voucher', type: 'text', required: true },
        { key: 'nama', label: 'Nama', type: 'text', required: true },
        { key: 'tipeNilai', label: 'Tipe Nilai', type: 'select', required: true, options: [
          { v: 'nominal', l: 'Nominal (Rp)' },
          { v: 'persen', l: 'Persen (%)' }
        ]},
        { key: 'nilai', label: 'Nilai', type: 'number', required: true },
        { key: 'berlakuUntuk', label: 'Berlaku Untuk', type: 'select', required: true, options: [
          { v: 'transaksi', l: 'Seluruh Transaksi' },
          { v: 'produk', l: '1 Produk' },
          { v: 'kategori', l: 'Kategori Produk' }
        ]},
        { key: 'produkId', label: 'Produk (jika 1 produk)', type: 'select', optionsFrom: 'produk', optionKey: 'id', optionLabelKey: 'namaProduk' },
        { key: 'kategori', label: 'Kategori (jika kategori)', type: 'select', optionsFrom: 'kategoriProduk', optionKey: 'nama' },
        { key: 'minBelanja', label: 'Minimal Belanja (Rp)', type: 'number' },
        { key: 'berlakuDari', label: 'Berlaku Dari', type: 'date' },
        { key: 'berlakuSampai', label: 'Berlaku Sampai', type: 'date' },
        { key: 'kuota', label: 'Kuota (0 = unlimited)', type: 'number' },
        { key: 'is_active', label: 'Status', type: 'select', required: true, options: [
          { v: '1', l: 'Aktif' }, { v: '0', l: 'Nonaktif' }
        ]},
        { key: 'catatan', label: 'Catatan', type: 'textarea' }
      ],
      columns: [
        { key: 'kode', label: 'Kode' },
        { key: 'nama', label: 'Nama' },
        { key: 'nilai', label: 'Nilai', format: 'voucherNilai' },
        { key: 'berlakuUntuk', label: 'Berlaku' },
        { key: 'berlakuSampai', label: 'Sampai', format: 'date' },
        { key: 'kuota', label: 'Kuota' },
        { key: 'terpakai', label: 'Terpakai' },
        { key: 'is_active', label: 'Status', format: 'badge' }
      ]
    },
    diskon: {
      title: 'Diskon',
      collection: 'diskon',
      searchKeys: ['nama', 'berlakuUntuk', 'catatan'],
      filters: [
        { key: 'berlakuUntuk', label: 'Berlaku Untuk', options: [
          { v: 'transaksi', l: 'Seluruh Transaksi' },
          { v: 'produk', l: '1 Produk' },
          { v: 'kategori', l: 'Kategori' }
        ]},
        { key: 'is_active', label: 'Status', options: [
          { v: '1', l: 'Aktif' }, { v: '0', l: 'Nonaktif' }
        ]}
      ],
      fields: [
        { key: 'nama', label: 'Nama Diskon', type: 'text', required: true },
        { key: 'tipeNilai', label: 'Tipe Nilai', type: 'select', required: true, options: [
          { v: 'nominal', l: 'Nominal (Rp)' },
          { v: 'persen', l: 'Persen (%)' }
        ]},
        { key: 'nilai', label: 'Nilai', type: 'number', required: true },
        { key: 'berlakuUntuk', label: 'Berlaku Untuk', type: 'select', required: true, options: [
          { v: 'transaksi', l: 'Seluruh Transaksi' },
          { v: 'produk', l: '1 Produk' },
          { v: 'kategori', l: 'Kategori Produk' }
        ]},
        { key: 'produkId', label: 'Produk (jika 1 produk)', type: 'select', optionsFrom: 'produk', optionKey: 'id', optionLabelKey: 'namaProduk' },
        { key: 'kategori', label: 'Kategori (jika kategori)', type: 'select', optionsFrom: 'kategoriProduk', optionKey: 'nama' },
        { key: 'minBelanja', label: 'Minimal Belanja (Rp)', type: 'number' },
        { key: 'berlakuDari', label: 'Berlaku Dari', type: 'date' },
        { key: 'berlakuSampai', label: 'Berlaku Sampai', type: 'date' },
        { key: 'otomatis', label: 'Otomatis di POS', type: 'select', options: [
          { v: '0', l: 'Tidak (pilih manual)' },
          { v: '1', l: 'Ya (otomatis)' }
        ]},
        { key: 'is_active', label: 'Status', type: 'select', required: true, options: [
          { v: '1', l: 'Aktif' }, { v: '0', l: 'Nonaktif' }
        ]},
        { key: 'catatan', label: 'Catatan', type: 'textarea' }
      ],
      columns: [
        { key: 'nama', label: 'Nama' },
        { key: 'nilai', label: 'Nilai', format: 'voucherNilai' },
        { key: 'berlakuUntuk', label: 'Berlaku' },
        { key: 'otomatis', label: 'Otomatis', format: 'badge' },
        { key: 'berlakuSampai', label: 'Sampai', format: 'date' },
        { key: 'is_active', label: 'Status', format: 'badge' }
      ]
    }
  },

  buildFilterOptions(page, cfg, allItems) {
    return (cfg.filters || []).map(f => {
      if (f.dynamic) {
        const vals = [...new Set(allItems.map(i => i[f.key]).filter(Boolean))].sort();
        return { key: f.key, label: f.label, options: vals.map(v => ({ v, l: v })) };
      }
      return f;
    });
  },

  collectionOf(page) {
    const cfg = this.configs[page];
    return (cfg && cfg.collection) || page;
  },

  /** Ambil nilai unik dari produk lama ke master (sekali, jika master kosong/belum ada) */
  seedJenisKelas() {
    const existing = DB.get('jenisKelas') || [];
    if (existing.length) return;
    ['Mat', 'Hot Mat', 'Reformer', 'Chair', 'Tower', 'Spine Corrector', 'Teen Reformer'].forEach((nama, i) => {
      DB.add('jenisKelas', { kode: nama.replace(/\s+/g, '').toUpperCase().slice(0, 6), nama, is_active: '1' });
    });
  },

  seedProdukMasters() {
    const products = DB.get('produk');
    const ensure = (col, values) => {
      const existing = new Set(DB.get(col).map(x => String(x.nama || '').toLowerCase()).filter(Boolean));
      let added = false;
      values.forEach(v => {
        const name = String(v || '').trim();
        if (!name) return;
        if (existing.has(name.toLowerCase())) return;
        DB.add(col, { nama: name });
        existing.add(name.toLowerCase());
        added = true;
      });
      return added;
    };
    ensure('kategoriProduk', products.map(p => p.kategori));
    ensure('satuan', products.map(p => p.satuan));
    ensure('merek', products.map(p => p.merek));
  },

  async render(page, container) {
    const cfg = this.configs[page];
    if (!cfg) return;
    if (page === 'jenis-kelas') this.seedJenisKelas();
    if (['coach', 'karyawan', 'membership-plan'].includes(page) && typeof CabangModule !== 'undefined' && CabangModule.load) {
      await CabangModule.load();
    }
    if (['produk', 'kategori-produk', 'satuan', 'merek'].includes(page)) this.seedProdukMasters();
    const col = this.collectionOf(page);
    let allItems = DB.get(col);
    const user = DB.currentUser || {};
    if (['coach', 'karyawan'].includes(page) && user.branch_id && !user.isHq && user.role !== 'admin') {
      allItems = allItems.filter(it => !it.branch_id || String(it.branch_id) === String(user.branch_id));
    }
    const filterOpts = this.buildFilterOptions(page, cfg, allItems);
    const items = TableUI.process(page, allItems, cfg.searchKeys || [], filterOpts);

    let tableRows = items.map(item => {
      const cells = cfg.columns.map(col => {
        let val = item[col.key] ?? '-';
        if (col.format === 'rupiah') val = Utils.formatRupiah(val);
        else if (col.format === 'date') val = Utils.formatDate(val);
        else if (col.format === 'voucherNilai') {
          const tipe = item.tipeNilai || 'nominal';
          val = tipe === 'persen' ? (Number(item.nilai) || 0) + '%' : Utils.formatRupiah(item.nilai);
        }
        else if (col.format === 'tingkat') {
          const map = { 1: 'Akun Utama', 2: 'Sub Akun', 3: 'Akun Induk', 4: 'Akun Transaksi' };
          val = map[val] || val;
        } else if (col.format === 'badge') {
          const active = val === true || val === '1' || val === 'true' || val === 'Aktif' || val === 'Ya';
          const label = (val === '1' || val === true || val === 'true') ? 'Aktif'
            : (val === '0' || val === false || val === 'false') ? 'Nonaktif'
            : val;
          val = `<span class="badge ${active ? 'badge-debit' : 'badge-kredit'}">${Utils.escapeHtml(label)}</span>`;
        } else {
          val = Utils.escapeHtml(val);
        }
        return `<td>${val}</td>`;
      }).join('');
      return `<tr>
        ${cells}
        <td class="actions">
          <button onclick="Master.edit('${page}','${item.id}')" class="text-primary-600 hover:text-primary-800 px-2" title="Edit"><i class="fas fa-edit"></i></button>
          <button onclick="Master.remove('${page}','${item.id}')" class="text-danger-500 hover:text-danger-700 px-2" title="Hapus"><i class="fas fa-trash"></i></button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="${cfg.columns.length + 1}" class="text-center text-gray-400 py-8">Tidak ada data${TableUI.getState(page).search || Object.values(TableUI.getState(page).filters).some(Boolean) ? ' yang cocok dengan pencarian/filter' : ''}</td></tr>`;

    const headers = cfg.columns.map(c => TableUI.th(page, c.key, c.label)).join('') +
      '<th width="100">Aksi</th>';

    container.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b flex items-center justify-between">
          <h3 class="font-semibold">Daftar ${cfg.title} <span class="text-gray-400 font-normal">(${allItems.length})</span></h3>
          <div class="flex gap-2">
            ${page === 'membership-plan' ? `<button type="button" onclick="importPaketKelas()" class="px-4 py-2 border border-primary-600 text-primary-700 hover:bg-primary-50 rounded-lg text-sm">Impor Paket Kelas</button>` : ''}
            ${page === 'akun' ? `
              <button type="button" onclick="Master.downloadCoaTemplate()" class="px-3 py-2 border border-gray-300 hover:bg-gray-50 rounded-lg text-sm text-gray-700" title="Unduh template CSV">
                <i class="fas fa-download"></i> Template COA
              </button>
              <button type="button" onclick="Master.triggerCoaUpload()" class="px-4 py-2 border border-primary-600 text-primary-700 hover:bg-primary-50 rounded-lg text-sm">
                <i class="fas fa-file-upload"></i> Upload COA
              </button>
              <input type="file" id="coa-import-file" accept=".csv,.txt,text/csv,text/plain" class="hidden" onchange="Master.handleCoaUpload(event)" />
            ` : ''}
            <button onclick="Master.add('${page}')" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-plus"></i> Tambah ${cfg.title}
            </button>
          </div>
        </div>
        ${TableUI.toolbar(page, {
          searchPlaceholder: `Cari ${cfg.title.toLowerCase()}...`,
          filters: filterOpts,
          total: allItems.length,
          shown: items.length
        })}
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead><tr>${headers}</tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  buildForm(cfg, data = {}) {
    return `<div class="form-grid">
      ${cfg.fields.map(f => {
        let input = '';
        const val = data[f.key] ?? '';
        if (f.type === 'select') {
          let opts = f.options || [];
          if (f.optionsFrom) {
            if (f.optionsFrom === 'cabang') {
              const branches = (typeof CabangModule !== 'undefined' && CabangModule.branches) ? CabangModule.branches : [];
              opts = branches.map(b => ({ v: b.id, l: (b.kode ? b.kode + ' — ' : '') + (b.nama || '') }));
            } else {
              const key = f.optionKey || 'nama';
              const labelKey = f.optionLabelKey || key;
              opts = DB.get(f.optionsFrom).map(x => ({
                v: x[key],
                l: x[labelKey] || x[key]
              })).filter(o => o.v != null && o.v !== '');
            }
            if (val && !opts.some(o => String(o.v) === String(val))) {
              opts = [{ v: val, l: val + ' (lama)' }, ...opts];
            }
          }
          input = `<select name="${f.key}" ${f.required ? 'required' : ''}>
            <option value="">-- Pilih --</option>
            ${opts.map(o => `<option value="${Utils.escapeHtml(o.v)}" ${String(val) === String(o.v) ? 'selected' : ''}>${Utils.escapeHtml(o.l)}</option>`).join('')}
          </select>`;
        } else if (f.type === 'textarea') {
          input = `<textarea name="${f.key}" rows="2">${Utils.escapeHtml(val)}</textarea>`;
        } else {
          input = `<input type="${f.type}" name="${f.key}" value="${Utils.escapeHtml(val)}" ${f.placeholder ? `placeholder="${Utils.escapeHtml(f.placeholder)}"` : ''} ${f.required ? 'required' : ''}>`;
        }
        return `<div class="form-group ${f.type === 'textarea' ? 'col-span-full' : ''}">
          <label>${f.label}${f.required ? ' *' : ''}</label>
          ${input}
        </div>`;
      }).join('')}
    </div>`;
  },

  add(page) {
    const cfg = this.configs[page];
    App.openModal(`Tambah ${cfg.title}`, this.buildForm(cfg), () => {
      const form = document.getElementById('modal-body');
      const data = {};
      cfg.fields.forEach(f => {
        const el = form.querySelector(`[name="${f.key}"]`);
        if (el) data[f.key] = f.type === 'number' ? Utils.parseNumber(el.value) : el.value.trim();
      });
      for (const f of cfg.fields) {
        if (f.required && !data[f.key] && data[f.key] !== 0) {
          Utils.showToast(`${f.label} wajib diisi`, 'error');
          return;
        }
      }
      if (['membership-plan', 'coach', 'karyawan'].includes(page)) {
        const b = ((typeof CabangModule !== 'undefined' && CabangModule.branches) || []).find(x => String(x.id) === String(data.branch_id));
        data.branchNama = b ? b.nama : '';
        if (page === 'membership-plan' && data.branch_id) data.berlakuSemuaCabang = false;
      }
      if (page === 'voucher') {
        const kode = String(data.kode || '').trim().toUpperCase();
        data.kode = kode;
        const dup = DB.get('voucher').some(v => String(v.kode || '').toUpperCase() === kode);
        if (dup) {
          Utils.showToast('Kode voucher sudah digunakan', 'error');
          return;
        }
        if (data.berlakuUntuk === 'produk' && !data.produkId) {
          Utils.showToast('Pilih produk untuk voucher per produk', 'error');
          return;
        }
        if (data.berlakuUntuk === 'kategori' && !data.kategori) {
          Utils.showToast('Pilih kategori untuk voucher per kategori', 'error');
          return;
        }
        data.terpakai = 0;
      }
      if (page === 'diskon') {
        if (data.berlakuUntuk === 'produk' && !data.produkId) {
          Utils.showToast('Pilih produk untuk diskon per produk', 'error');
          return;
        }
        if (data.berlakuUntuk === 'kategori' && !data.kategori) {
          Utils.showToast('Pilih kategori untuk diskon per kategori', 'error');
          return;
        }
      }
      DB.add(this.collectionOf(page), data);
      Utils.showToast(`${cfg.title} berhasil ditambahkan`);
      App.closeModal();
      App.navigate(page);
    });
  },

  edit(page, id) {
    const cfg = this.configs[page];
    const item = DB.find(this.collectionOf(page), id);
    if (!item) return;
    App.openModal(`Edit ${cfg.title}`, this.buildForm(cfg, item), () => {
      const form = document.getElementById('modal-body');
      const data = {};
      cfg.fields.forEach(f => {
        const el = form.querySelector(`[name="${f.key}"]`);
        if (el) data[f.key] = f.type === 'number' ? Utils.parseNumber(el.value) : el.value.trim();
      });
      for (const f of cfg.fields) {
        if (f.required && !data[f.key] && data[f.key] !== 0) {
          Utils.showToast(`${f.label} wajib diisi`, 'error');
          return;
        }
      }
      if (['membership-plan', 'coach', 'karyawan'].includes(page)) {
        const b = ((typeof CabangModule !== 'undefined' && CabangModule.branches) || []).find(x => String(x.id) === String(data.branch_id));
        data.branchNama = b ? b.nama : '';
        if (page === 'membership-plan' && data.branch_id) data.berlakuSemuaCabang = false;
      }
      if (page === 'voucher') {
        const kode = String(data.kode || '').trim().toUpperCase();
        data.kode = kode;
        const dup = DB.get('voucher').some(v => String(v.id) !== String(id) && String(v.kode || '').toUpperCase() === kode);
        if (dup) {
          Utils.showToast('Kode voucher sudah digunakan', 'error');
          return;
        }
        if (data.berlakuUntuk === 'produk' && !data.produkId) {
          Utils.showToast('Pilih produk untuk voucher per produk', 'error');
          return;
        }
        if (data.berlakuUntuk === 'kategori' && !data.kategori) {
          Utils.showToast('Pilih kategori untuk voucher per kategori', 'error');
          return;
        }
        if (data.terpakai == null) data.terpakai = item.terpakai || 0;
      }
      if (page === 'diskon') {
        if (data.berlakuUntuk === 'produk' && !data.produkId) {
          Utils.showToast('Pilih produk untuk diskon per produk', 'error');
          return;
        }
        if (data.berlakuUntuk === 'kategori' && !data.kategori) {
          Utils.showToast('Pilih kategori untuk diskon per kategori', 'error');
          return;
        }
      }
      DB.update(this.collectionOf(page), id, data);
      Utils.showToast(`${cfg.title} berhasil diupdate`);
      App.closeModal();
      App.navigate(page);
    });
  },

  remove(page, id) {
    if (!Utils.confirm('Yakin ingin menghapus data ini?')) return;
    DB.remove(this.collectionOf(page), id);
    Utils.showToast('Data berhasil dihapus');
    App.navigate(page);
  },

  /* ========== Upload Custom COA (Chart of Accounts) ========== */

  downloadCoaTemplate() {
    const sample = [
      'noAkun,namaAkun,tingkat,saldoNormal',
      '1-0000,Aset,1,Debit',
      '1-1000,Kas,4,Debit',
      '1-1100,Bank,4,Debit',
      '1-1200,Piutang Usaha,4,Debit',
      '2-0000,Kewajiban,1,Kredit',
      '2-1000,Hutang Usaha,4,Kredit',
      '3-0000,Ekuitas,1,Kredit',
      '3-1000,Modal Disetor,4,Kredit',
      '4-0000,Pendapatan,1,Kredit',
      '4-1000,Pendapatan Usaha,4,Kredit',
      '5-0000,Beban,1,Debit',
      '5-1000,Beban Gaji,4,Debit',
      '5-2000,Beban Operasional,4,Debit'
    ].join('\r\n');
    const blob = new Blob(['\uFEFF' + sample], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'template-coa-simplefinaure.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
    Utils.showToast('Template COA diunduh');
  },

  triggerCoaUpload() {
    const input = document.getElementById('coa-import-file');
    if (input) {
      input.value = '';
      input.click();
    } else {
      Utils.showToast('Input upload tidak ditemukan. Refresh halaman.', 'error');
    }
  },

  handleCoaUpload(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const result = this.importCoaCsv(text);
        if (result.error) {
          Utils.showToast(result.error, 'error');
          return;
        }
        const msg = `COA: ${result.added} baru, ${result.updated} diupdate` +
          (result.skipped ? `, ${result.skipped} dilewati` : '');
        Utils.showToast(msg);
        if (result.warnings && result.warnings.length) {
          console.warn('[COA import]', result.warnings);
        }
        App.navigate('akun');
      } catch (e) {
        console.error(e);
        Utils.showToast(e.message || 'Gagal membaca file COA', 'error');
      }
    };
    reader.onerror = () => Utils.showToast('Gagal membaca file', 'error');
    reader.readAsText(file, 'UTF-8');
  },

  /**
   * Parse CSV COA.
   * Kolom wajib: noAkun, namaAkun
   * Opsional: tingkat (1-4, default 4), saldoNormal (Debit|Kredit)
   * Duplikat noAkun → update nama/tingkat/saldo.
   */
  importCoaCsv(text) {
    const rows = this.parseCsv(text);
    if (!rows.length) return { error: 'File kosong atau format tidak dikenali' };

    const header = rows[0].map(h => String(h || '').trim().toLowerCase().replace(/\s+/g, ''));
    const idx = {
      noAkun: header.findIndex(h => ['noakun', 'no_akun', 'kode', 'kodeakun', 'accountcode', 'code'].includes(h)),
      namaAkun: header.findIndex(h => ['namaakun', 'nama_akun', 'nama', 'name', 'accountname', 'keterangan'].includes(h)),
      tingkat: header.findIndex(h => ['tingkat', 'level', 'tipe', 'type'].includes(h)),
      saldoNormal: header.findIndex(h => ['saldonormal', 'saldo_normal', 'saldo', 'normal', 'dc', 'nature'].includes(h))
    };

    // Tanpa header: asumsikan noAkun, namaAkun, tingkat, saldoNormal
    let dataRows = rows.slice(1);
    let useHeader = idx.noAkun >= 0 && idx.namaAkun >= 0;
    if (!useHeader) {
      // Coba deteksi baris pertama adalah data (no akun mirip 1-1000)
      const first = rows[0];
      if (first && /^\d/.test(String(first[0] || ''))) {
        useHeader = false;
        dataRows = rows;
        idx.noAkun = 0;
        idx.namaAkun = 1;
        idx.tingkat = 2;
        idx.saldoNormal = 3;
      } else {
        return { error: 'Header CSV wajib memuat kolom noAkun dan namaAkun' };
      }
    }

    const existing = DB.get('akun') || [];
    const byNo = {};
    existing.forEach(a => {
      const k = String(a.noAkun || '').trim().toUpperCase();
      if (k) byNo[k] = a;
    });

    let added = 0, updated = 0, skipped = 0;
    const warnings = [];

    dataRows.forEach((cols, i) => {
      const lineNo = i + 2;
      const noAkun = String(cols[idx.noAkun] ?? '').trim();
      const namaAkun = String(cols[idx.namaAkun] ?? '').trim();
      if (!noAkun && !namaAkun) {
        skipped++;
        return;
      }
      if (!noAkun || !namaAkun) {
        skipped++;
        warnings.push(`Baris ${lineNo}: noAkun/namaAkun kosong`);
        return;
      }

      let tingkat = 4;
      if (idx.tingkat >= 0 && cols[idx.tingkat] != null && String(cols[idx.tingkat]).trim() !== '') {
        const t = parseInt(String(cols[idx.tingkat]).trim(), 10);
        if ([1, 2, 3, 4].includes(t)) tingkat = t;
        else warnings.push(`Baris ${lineNo}: tingkat tidak valid, pakai 4`);
      } else {
        // Infer tingkat dari pola no akun (x-0000 → 1, x-x000 → sering 4)
        const parts = noAkun.split('-');
        if (parts.length >= 2 && /^0+$/.test(parts[1])) tingkat = 1;
      }

      let saldoNormal = 'Debit';
      if (idx.saldoNormal >= 0 && cols[idx.saldoNormal] != null && String(cols[idx.saldoNormal]).trim() !== '') {
        const s = String(cols[idx.saldoNormal]).trim().toLowerCase();
        if (s.startsWith('k') || s === 'credit' || s === 'cr') saldoNormal = 'Kredit';
        else if (s.startsWith('d') || s === 'debit' || s === 'dr') saldoNormal = 'Debit';
      } else {
        // Infer dari digit pertama: 1,5 Debit; 2,3,4 Kredit (konvensi umum)
        const first = noAkun.replace(/[^0-9]/g, '')[0];
        if (first === '2' || first === '3' || first === '4') saldoNormal = 'Kredit';
      }

      const key = noAkun.toUpperCase();
      const prev = byNo[key];
      if (prev) {
        DB.update('akun', prev.id, {
          noAkun,
          namaAkun,
          tingkat,
          saldoNormal,
          updated_at: new Date().toISOString()
        });
        updated++;
        byNo[key] = { ...prev, noAkun, namaAkun, tingkat, saldoNormal };
      } else {
        const item = {
          noAkun,
          namaAkun,
          tingkat,
          saldoNormal
        };
        const created = DB.add('akun', item);
        const id = (created && created.id) || item.id;
        byNo[key] = { ...item, id };
        added++;
      }
    });

    // Sync ke server bila mode server
    if (typeof DB.syncToServer === 'function' && DB.isServerMode && DB.token) {
      try {
        const all = DB.get('akun') || [];
        DB.syncToServer('bulk', { akun: all }, 'akun');
      } catch (e) {
        console.warn('COA sync server', e);
      }
    }

    return { added, updated, skipped, warnings };
  },

  /** Parser CSV sederhana: koma atau titik koma, support kutip. */
  parseCsv(text) {
    const raw = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!raw) return [];
    const lines = raw.split(/\r?\n/).filter(l => l.trim() !== '');
    if (!lines.length) return [];
    const delim = (lines[0].split(';').length > lines[0].split(',').length) ? ';' : ',';
    return lines.map(line => {
      const out = [];
      let cur = '';
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else inQ = !inQ;
        } else if (ch === delim && !inQ) {
          out.push(cur.trim());
          cur = '';
        } else cur += ch;
      }
      out.push(cur.trim());
      return out;
    });
  }
};
window.Master = Master;

