/**
 * SimpleFIN Print Module — Invoice Penjualan & Surat Jalan + Design Editor
 */
const Print = {
  getSettings() {
    return DB.getPrintSettings();
  },

  renderDesignPage(container) {
    const s = this.getSettings();
    container.innerHTML = `
      <div class="max-w-3xl mx-auto space-y-6">
        <div class="bg-white rounded-xl border border-gray-200 p-6">
          <div class="flex items-start justify-between gap-4 mb-4">
            <div>
              <h3 class="font-semibold text-lg">Desain Cetakan</h3>
              <p class="text-sm text-gray-500 mt-1">Atur identitas perusahaan, judul dokumen, footer, dan field yang ditampilkan pada Invoice & Surat Jalan.</p>
            </div>
            <button onclick="Print.openDesignEditor()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2">
              <i class="fas fa-paint-brush"></i> Edit Desain
            </button>
          </div>
          <div class="grid sm:grid-cols-2 gap-4 text-sm">
            <div class="bg-gray-50 rounded-lg p-4">
              <p class="text-xs text-gray-500 uppercase font-semibold mb-2">Perusahaan</p>
              <div class="flex items-center gap-3 mb-2">
                ${s.logoDataUrl
                  ? `<img src="${s.logoDataUrl}" alt="Logo" class="h-12 max-w-[120px] object-contain rounded border bg-white p-1">`
                  : `<div class="w-12 h-12 rounded-lg flex items-center justify-center text-white font-bold text-sm" style="background:${s.primaryColor || '#1e40af'}">${Utils.escapeHtml(s.logoText || 'SF')}</div>`}
                <p class="font-semibold">${Utils.escapeHtml(s.companyName)}</p>
              </div>
              <p class="text-gray-600 whitespace-pre-line text-xs mt-1">${Utils.escapeHtml(s.companyAddress)}</p>
              <p class="text-gray-500 text-xs mt-1">${Utils.escapeHtml(s.companyPhone || '')} ${s.companyEmail ? '· ' + Utils.escapeHtml(s.companyEmail) : ''}</p>
            </div>
            <div class="bg-gray-50 rounded-lg p-4">
              <p class="text-xs text-gray-500 uppercase font-semibold mb-2">Dokumen</p>
              <p><span class="text-gray-500">Invoice:</span> ${Utils.escapeHtml(s.invoiceTitle)}</p>
              <p><span class="text-gray-500">Surat Jalan:</span> ${Utils.escapeHtml(s.suratJalanTitle)}</p>
              <p class="mt-2 text-xs text-gray-500">Warna: <span class="inline-block w-4 h-4 rounded align-middle border" style="background:${s.primaryColor}"></span> ${s.primaryColor}</p>
            </div>
          </div>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-6">
          <h4 class="font-semibold mb-3">Cara mencetak</h4>
          <ol class="list-decimal list-inside text-sm text-gray-600 space-y-2">
            <li>Buka <strong>Modul Penjualan</strong> → klik ikon <i class="fas fa-print text-primary-600"></i> pada baris transaksi untuk cetak <strong>Invoice</strong>.</li>
            <li>Buka <strong>Pengiriman Barang</strong> → klik ikon <i class="fas fa-print text-primary-600"></i> untuk cetak <strong>Surat Jalan</strong>.</li>
            <li>Buka <strong>Order Pembelian</strong> → klik ikon <i class="fas fa-print text-primary-600"></i> untuk cetak <strong>Purchase Order</strong>.</li>
            <li>Di jendela cetak, pilih <strong>Cetak / PDF</strong> (atau Ctrl+P) lalu simpan sebagai PDF jika perlu.</li>
          </ol>
        </div>
      </div>
    `;
  },

  // ========== DESIGN EDITOR ==========
  openDesignEditor(type) {

    // type: 'invoice' | 'suratjalan' | 'all'
    const s = this.getSettings();
    const body = `
      <div class="space-y-4 text-sm">
        <div class="bg-blue-50 border border-blue-100 rounded-lg p-3 text-blue-800 text-xs">
          <i class="fas fa-info-circle"></i> Pengaturan ini dipakai untuk cetak <strong>Invoice Penjualan</strong>, <strong>Surat Jalan</strong>, dan <strong>Order Pembelian (PO)</strong>.
        </div>

        <h4 class="font-semibold text-gray-700 border-b pb-1">Identitas Perusahaan</h4>
        <div class="form-grid">
          <div class="form-group col-span-full">
            <label>Logo Perusahaan</label>
            <div class="flex flex-wrap items-center gap-4 mt-1">
              <div id="logo-preview-box" class="w-20 h-20 border rounded-lg bg-white flex items-center justify-center overflow-hidden">
                ${s.logoDataUrl
                  ? `<img id="logo-preview-img" src="${s.logoDataUrl}" class="max-h-full max-w-full object-contain">`
                  : `<div id="logo-preview-text" class="w-14 h-14 rounded-lg flex items-center justify-center text-white font-bold" style="background:${s.primaryColor || '#1e40af'}">${Utils.escapeHtml(s.logoText || 'SF')}</div>`}
              </div>
              <div class="flex flex-col gap-2">
                <label class="px-3 py-1.5 bg-primary-50 text-primary-700 rounded-lg text-xs font-medium cursor-pointer hover:bg-primary-100 inline-flex items-center gap-2 w-fit">
                  <i class="fas fa-upload"></i> Unggah Logo
                  <input type="file" id="logo-file-input" accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,image/gif" class="hidden" onchange="Print.onLogoSelected(event)">
                </label>
                <button type="button" onclick="Print.clearLogo()" class="px-3 py-1.5 text-xs text-danger-500 hover:underline text-left">Hapus logo gambar</button>
                <p class="text-xs text-gray-400">PNG, JPG, WEBP, SVG. Maks. direkomendasikan 500 KB.</p>
              </div>
            </div>
            <input type="hidden" name="logoDataUrl" id="logo-data-url" value="">
          </div>
          <div class="form-group"><label>Nama Perusahaan</label>
            <input name="companyName" value="${Utils.escapeHtml(s.companyName)}"></div>
          <div class="form-group"><label>Inisial (jika tanpa gambar)</label>
            <input name="logoText" value="${Utils.escapeHtml(s.logoText)}" maxlength="4" placeholder="SF"></div>
          <div class="form-group col-span-full"><label>Alamat</label>
            <textarea name="companyAddress" rows="2">${Utils.escapeHtml(s.companyAddress)}</textarea></div>
          <div class="form-group"><label>Telepon</label>
            <input name="companyPhone" value="${Utils.escapeHtml(s.companyPhone)}"></div>
          <div class="form-group"><label>Email</label>
            <input name="companyEmail" value="${Utils.escapeHtml(s.companyEmail)}"></div>
          <div class="form-group"><label>NPWP</label>
            <input name="companyNpwp" value="${Utils.escapeHtml(s.companyNpwp || '')}"></div>
          <div class="form-group"><label>Warna Utama</label>
            <input type="color" name="primaryColor" value="${s.primaryColor || '#1e40af'}" class="h-9 w-full cursor-pointer"></div>
        </div>

        <h4 class="font-semibold text-gray-700 border-b pb-1 mt-2">Judul Dokumen</h4>
        <div class="form-grid">
          <div class="form-group"><label>Judul Invoice</label>
            <input name="invoiceTitle" value="${Utils.escapeHtml(s.invoiceTitle)}"></div>
          <div class="form-group"><label>Judul Surat Jalan</label>
            <input name="suratJalanTitle" value="${Utils.escapeHtml(s.suratJalanTitle)}"></div>
        </div>

        <h4 class="font-semibold text-gray-700 border-b pb-1 mt-2">Footer / Catatan Bawah</h4>
        <div class="form-grid">
          <div class="form-group col-span-full"><label>Footer Invoice</label>
            <textarea name="invoiceFooter" rows="2">${Utils.escapeHtml(s.invoiceFooter)}</textarea></div>
          <div class="form-group col-span-full"><label>Footer Surat Jalan</label>
            <textarea name="suratJalanFooter" rows="2">${Utils.escapeHtml(s.suratJalanFooter)}</textarea></div>
        </div>

        <h4 class="font-semibold text-gray-700 border-b pb-1 mt-2">Tanda Tangan & Nama</h4>
        <div class="form-grid">
          <div class="form-group"><label>Label kiri (Pembuat)</label>
            <input name="signatureLeft" value="${Utils.escapeHtml(s.signatureLeft)}"></div>
          <div class="form-group"><label>Nama Pembuat</label>
            <input name="namaPembuat" value="${Utils.escapeHtml(s.namaPembuat || '')}" placeholder="Contoh: Budi Santoso"></div>
          <div class="form-group col-span-full">
            <p class="text-xs text-gray-400">Label kanan tetap <strong>Diterima oleh</strong>. Nama penerima diambil otomatis dari <strong>PIC Pelanggan</strong> (Master Data).</p>
          </div>
        </div>

        <h4 class="font-semibold text-gray-700 border-b pb-1 mt-2">Tampilkan di Cetakan</h4>
        <div class="flex flex-wrap gap-4">
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="showProyek" ${s.showProyek ? 'checked' : ''}> Proyek
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="showFakturPajak" ${s.showFakturPajak ? 'checked' : ''}> No. Faktur Pajak
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="showFakturPajakTanggal" ${s.showFakturPajakTanggal ? 'checked' : ''}> Tanggal Faktur Pajak
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="showKeterangan" ${s.showKeterangan ? 'checked' : ''}> Keterangan
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="showPpn" ${s.showPpn ? 'checked' : ''}> Rincian PPN (Invoice)
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="showTermOfPayment" ${s.showTermOfPayment !== false ? 'checked' : ''}> Term of Payment
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="showTerbilang" ${s.showTerbilang !== false ? 'checked' : ''}> Terbilang
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="showNamaPembuat" ${s.showNamaPembuat !== false ? 'checked' : ''}> Nama Pembuat
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="showNamaPenerima" ${s.showNamaPenerima !== false ? 'checked' : ''}> Nama Penerima (PIC)
          </label>
        </div>
        <p class="text-xs text-gray-400">PIC & Term of Payment diambil dari data pelanggan pada transaksi. Tanggal Faktur Pajak default tidak ditampilkan.</p>
      </div>
    `;

    App.openModal('Edit Desain Cetakan', body, () => {
      const form = document.getElementById('modal-body');
      const get = (n) => form.querySelector(`[name="${n}"]`);
      const logoHidden = form.querySelector('#logo-data-url');
      // keep existing logo if not changed; empty string from clearLogo means remove
      let logoDataUrl = s.logoDataUrl || '';
      if (logoHidden && logoHidden.dataset.changed === '1') {
        logoDataUrl = logoHidden.value || '';
      }
      const settings = {
        companyName: get('companyName').value.trim(),
        logoText: get('logoText').value.trim() || 'SF',
        logoDataUrl: logoDataUrl,
        companyAddress: get('companyAddress').value.trim(),
        companyPhone: get('companyPhone').value.trim(),
        companyEmail: get('companyEmail').value.trim(),
        companyNpwp: get('companyNpwp').value.trim(),
        primaryColor: get('primaryColor').value,
        invoiceTitle: get('invoiceTitle').value.trim(),
        suratJalanTitle: get('suratJalanTitle').value.trim(),
        invoiceFooter: get('invoiceFooter').value.trim(),
        suratJalanFooter: get('suratJalanFooter').value.trim(),
        signatureLeft: get('signatureLeft').value.trim(),
        signatureRight: s.signatureRight || 'Diterima oleh',
        namaPembuat: get('namaPembuat').value.trim(),
        showProyek: get('showProyek').checked,
        showFakturPajak: get('showFakturPajak').checked,
        showFakturPajakTanggal: get('showFakturPajakTanggal').checked,
        showKeterangan: get('showKeterangan').checked,
        showPpn: get('showPpn').checked,
        showTermOfPayment: get('showTermOfPayment').checked,
        showTerbilang: get('showTerbilang').checked,
        showNamaPembuat: get('showNamaPembuat').checked,
        showNamaPenerima: get('showNamaPenerima').checked
      };
      DB.setPrintSettings(settings);
      Utils.showToast('Desain cetakan berhasil disimpan');
      App.closeModal();
      if (App.currentPage === 'desain-cetak') App.navigate('desain-cetak');
    });
  },

  // ========== SHARED HEADER HTML ==========
  companyHeader(s, color) {
    const logoHtml = s.logoDataUrl
      ? `<img src="${s.logoDataUrl}" alt="Logo" style="height:52px;max-width:140px;object-fit:contain;display:block;">`
      : `<div style="width:48px;height:48px;background:${color};color:#fff;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:16px;">
            ${Utils.escapeHtml(s.logoText || 'SF')}
          </div>`;
    return `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid ${color};padding-bottom:12px;margin-bottom:16px;">
        <div style="display:flex;gap:12px;align-items:center;">
          ${logoHtml}
          <div>
            <div style="font-size:18px;font-weight:700;color:${color};">${Utils.escapeHtml(s.companyName)}</div>
            <div style="font-size:11px;color:#555;white-space:pre-line;">${Utils.escapeHtml(s.companyAddress)}</div>
            <div style="font-size:11px;color:#555;">
              ${s.companyPhone ? 'Tel: ' + Utils.escapeHtml(s.companyPhone) : ''}
              ${s.companyEmail ? ' | ' + Utils.escapeHtml(s.companyEmail) : ''}
              ${s.companyNpwp ? '<br>NPWP: ' + Utils.escapeHtml(s.companyNpwp) : ''}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  // Logo upload helpers
  onLogoSelected(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      Utils.showToast('File harus berupa gambar', 'error');
      return;
    }
    // Limit ~800KB raw file to keep localStorage safe
    if (file.size > 800 * 1024) {
      Utils.showToast('Ukuran logo terlalu besar (maks ~800 KB). Kompres dulu.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      // Resize large images via canvas for PNG/JPEG
      Print._setLogoPreview(dataUrl, file.type);
    };
    reader.onerror = () => Utils.showToast('Gagal membaca file logo', 'error');
    reader.readAsDataURL(file);
  },

  _setLogoPreview(dataUrl, mime) {
    const apply = (url) => {
      const hidden = document.getElementById('logo-data-url');
      if (hidden) {
        hidden.value = url;
        hidden.dataset.changed = '1';
      }
      const box = document.getElementById('logo-preview-box');
      if (box) {
        box.innerHTML = `<img id="logo-preview-img" src="${url}" class="max-h-full max-w-full object-contain">`;
      }
      Utils.showToast('Logo siap disimpan. Klik Simpan.');
    };
    // Resize if possible
    if (mime && (mime.includes('jpeg') || mime.includes('jpg') || mime.includes('png') || mime.includes('webp'))) {
      const img = new Image();
      img.onload = () => {
        const maxW = 400, maxH = 200;
        let w = img.width, h = img.height;
        if (w > maxW || h > maxH) {
          const r = Math.min(maxW / w, maxH / h);
          w = Math.round(w * r);
          h = Math.round(h * r);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        try {
          const out = canvas.toDataURL(mime.includes('png') ? 'image/png' : 'image/jpeg', 0.85);
          apply(out);
        } catch (e) {
          apply(dataUrl);
        }
      };
      img.onerror = () => apply(dataUrl);
      img.src = dataUrl;
    } else {
      apply(dataUrl);
    }
  },

  clearLogo() {
    const hidden = document.getElementById('logo-data-url');
    if (hidden) {
      hidden.value = '';
      hidden.dataset.changed = '1';
    }
    const box = document.getElementById('logo-preview-box');
    const s = this.getSettings();
    const color = s.primaryColor || '#1e40af';
    const text = (document.querySelector('[name="logoText"]') || {}).value || s.logoText || 'SF';
    if (box) {
      box.innerHTML = `<div id="logo-preview-text" class="w-14 h-14 rounded-lg flex items-center justify-center text-white font-bold" style="background:${color}">${Utils.escapeHtml(text)}</div>`;
    }
    const fileInput = document.getElementById('logo-file-input');
    if (fileInput) fileInput.value = '';
    Utils.showToast('Logo gambar dihapus (klik Simpan untuk menerapkan)');
  },

  signatureBlock(s, pelanggan = null) {
    // Nama penerima dari PIC pelanggan (master data)
    const namaPenerima = (pelanggan && pelanggan.pic) ? pelanggan.pic : '';
    const showPembuat = s.showNamaPembuat !== false;
    const showPenerima = s.showNamaPenerima !== false;
    const leftName = showPembuat && s.namaPembuat
      ? `<div style="font-size:12px;font-weight:600;margin-top:4px;">${Utils.escapeHtml(s.namaPembuat)}</div>`
      : '';
    const rightName = showPenerima && namaPenerima
      ? `<div style="font-size:12px;font-weight:600;margin-top:4px;">${Utils.escapeHtml(namaPenerima)}</div>`
      : '';
    return `
      <div style="display:flex;justify-content:space-between;margin-top:40px;page-break-inside:avoid;">
        <div style="text-align:center;width:40%;">
          <div style="font-size:12px;margin-bottom:8px;">${Utils.escapeHtml(s.signatureLeft)}</div>
          <div style="height:50px;"></div>
          <div style="border-top:1px solid #333;padding-top:4px;font-size:11px;">
            ${leftName || '( ........................ )'}
          </div>
        </div>
        <div style="text-align:center;width:40%;">
          <div style="font-size:12px;margin-bottom:8px;">${Utils.escapeHtml(s.signatureRight)}</div>
          <div style="height:50px;"></div>
          <div style="border-top:1px solid #333;padding-top:4px;font-size:11px;">
            ${rightName || '( ........................ )'}
          </div>
        </div>
      </div>
    `;
  },

  // ========== PRINT WINDOW ==========
  openPrintWindow(title, htmlContent, opts = {}) {
    const winW = opts.width || 900;
    const w = window.open('', '_blank', `width=${winW},height=700`);
    if (!w) {
      Utils.showToast('Pop-up diblokir. Izinkan pop-up untuk mencetak.', 'error');
      return;
    }
    const extraCss = opts.pageCss || '@media print { @page { margin: 12mm; size: A4; } }';
    w.document.write(`<!DOCTYPE html>
<html><head>
  <meta charset="UTF-8">
  <title>${Utils.escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 12px; color: #222; padding: 24px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 6px 8px; border: 1px solid #ccc; }
    th { background: #f3f4f6; font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; }
    .no-border td, .no-border th { border: none; padding: 2px 4px; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .meta-table td { border: none; padding: 2px 0; font-size: 12px; }
    .totals td { border: none; padding: 3px 8px; }
    .footer-note { margin-top: 20px; font-size: 11px; color: #555; border-top: 1px dashed #ccc; padding-top: 10px; }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
    }
    ${extraCss}
    .toolbar { margin-bottom: 16px; display: flex; gap: 8px; }
    .toolbar button {
      padding: 8px 16px; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; font-weight: 600;
    }
    .btn-print { background: #2563eb; color: #fff; }
    .btn-close { background: #e5e7eb; color: #333; }
  </style>
</head><body>
  <div class="toolbar no-print">
    <button class="btn-print" onclick="window.print()">🖨 Cetak / PDF</button>
    <button class="btn-close" onclick="window.close()">Tutup</button>
  </div>
  ${htmlContent}
</body></html>`);
    w.document.close();
    try { w.focus(); } catch (e) {}
    if (opts && opts.autoPrint) {
      setTimeout(() => {
        try { w.print(); } catch (e) {}
      }, 400);
    }
  },

  // ========== INVOICE PENJUALAN ==========
  printInvoice(penjualanId) {
    const p = DB.find('penjualan', penjualanId);
    if (!p) { Utils.showToast('Data penjualan tidak ditemukan', 'error'); return; }
    const s = this.getSettings();
    const color = s.primaryColor || '#1e40af';
    const pelanggan = p.pelangganId ? DB.find('pelanggan', p.pelangganId) : null;

    const itemsRows = (p.items || []).map((it, i) => `
      <tr>
        <td class="text-center">${i + 1}</td>
        <td>${Utils.escapeHtml(it.kode || '-')}</td>
        <td>${Utils.escapeHtml(it.namaBarang)}</td>
        <td class="text-right">${Utils.formatNumber(it.kuantitas)}</td>
        <td class="text-right">${Utils.formatRupiah(it.harga)}</td>
        <td class="text-right">${Utils.formatRupiah(it.totalHarga)}</td>
      </tr>
    `).join('') || '<tr><td colspan="6" class="text-center">Tidak ada item</td></tr>';

    const html = `
      ${this.companyHeader(s, color)}
      <div style="text-align:center;margin-bottom:16px;">
        <div style="font-size:20px;font-weight:700;color:${color};letter-spacing:1px;">${Utils.escapeHtml(s.invoiceTitle)}</div>
      </div>
      <table class="meta-table" style="margin-bottom:16px;">
        <tr>
          <td style="width:50%;vertical-align:top;">
            <strong>Kepada:</strong><br>
            ${Utils.escapeHtml(p.namaPelanggan || '-')}<br>
            ${pelanggan?.alamat ? Utils.escapeHtml(pelanggan.alamat) + '<br>' : ''}
            ${pelanggan?.telepon || pelanggan?.handphone ? 'Tel: ' + Utils.escapeHtml(pelanggan.telepon || pelanggan.handphone) + '<br>' : ''}
            ${pelanggan?.npwp ? 'NPWP: ' + Utils.escapeHtml(pelanggan.npwp) : ''}
          </td>
          <td style="width:50%;vertical-align:top;">
            <table class="meta-table" style="width:100%;">
              <tr><td style="width:140px;color:#666;">No. Invoice</td><td><strong>${Utils.escapeHtml(p.noTransaksi)}</strong></td></tr>
              <tr><td style="color:#666;">Tanggal</td><td>${Utils.formatDate(p.tanggal)}</td></tr>
              ${s.showProyek && p.namaProyek ? `<tr><td style="color:#666;">Proyek</td><td>${Utils.escapeHtml(p.namaProyek)}</td></tr>` : ''}
              ${s.showTermOfPayment !== false && pelanggan?.termOfPayment ? `<tr><td style="color:#666;">Term of Payment</td><td>${Utils.escapeHtml(pelanggan.termOfPayment)}</td></tr>` : ''}
              ${s.showFakturPajak && p.noFakturPajak ? `<tr><td style="color:#666;">No. Faktur Pajak</td><td>${Utils.escapeHtml(p.noFakturPajak)}</td></tr>` : ''}
              ${s.showFakturPajakTanggal && p.tglFakturPajak ? `<tr><td style="color:#666;">Tgl Faktur Pajak</td><td>${Utils.formatDate(p.tglFakturPajak)}</td></tr>` : ''}
              ${s.showKeterangan && p.keterangan ? `<tr><td style="color:#666;">Keterangan</td><td>${Utils.escapeHtml(p.keterangan)}</td></tr>` : ''}
            </table>
          </td>
        </tr>
      </table>

      <table>
        <thead>
          <tr>
            <th style="width:40px;">No</th>
            <th style="width:90px;">Kode</th>
            <th>Nama Barang</th>
            <th style="width:70px;" class="text-right">Qty</th>
            <th style="width:110px;" class="text-right">Harga</th>
            <th style="width:120px;" class="text-right">Total</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>

      <div style="display:flex;justify-content:flex-end;margin-top:12px;">
        <table class="totals" style="width:280px;">
          <tr>
            <td style="text-align:right;color:#666;">Subtotal</td>
            <td style="text-align:right;font-weight:600;">${Utils.formatRupiah(p.totalHarga)}</td>
          </tr>
          ${s.showPpn ? `
          <tr>
            <td style="text-align:right;color:#666;">PPN${p.ppnRate != null ? ' (' + p.ppnRate + '%)' : ''}</td>
            <td style="text-align:right;font-weight:600;">${Utils.formatRupiah(p.ppn)}</td>
          </tr>` : ''}
          <tr style="border-top:2px solid ${color};">
            <td style="text-align:right;font-weight:700;font-size:14px;padding-top:6px;">TOTAL</td>
            <td style="text-align:right;font-weight:700;font-size:14px;padding-top:6px;color:${color};">${Utils.formatRupiah(p.totalHargaPPN)}</td>
          </tr>
        </table>
      </div>

      ${s.showTerbilang !== false ? `<div style="margin-top:12px;font-size:12px;font-style:italic;"><strong>Terbilang:</strong> ${Utils.escapeHtml(Utils.terbilang(p.totalHargaPPN || 0))}</div>` : ''}
      ${s.invoiceFooter ? `<div class="footer-note">${Utils.escapeHtml(s.invoiceFooter)}</div>` : ''}
      ${this.signatureBlock(s, pelanggan)}
    `;

    this.openPrintWindow(`Invoice ${p.noTransaksi}`, html);
  },

  // ========== SURAT JALAN ==========
  printSuratJalan(pengirimanId) {
    const p = DB.find('pengiriman', pengirimanId);
    if (!p) { Utils.showToast('Data pengiriman tidak ditemukan', 'error'); return; }
    const s = this.getSettings();
    const color = s.primaryColor || '#1e40af';
    const pelanggan = p.pelangganId ? DB.find('pelanggan', p.pelangganId) : null;

    const itemsRows = (p.items || []).map((it, i) => `
      <tr>
        <td class="text-center">${i + 1}</td>
        <td>${Utils.escapeHtml(it.kode || '-')}</td>
        <td>${Utils.escapeHtml(it.namaBarang)}</td>
        <td class="text-right">${Utils.formatNumber(it.kuantitas)}</td>
        <td style="width:80px;"></td>
      </tr>
    `).join('') || '<tr><td colspan="5" class="text-center">Tidak ada item</td></tr>';

    const html = `
      ${this.companyHeader(s, color)}
      <div style="text-align:center;margin-bottom:16px;">
        <div style="font-size:20px;font-weight:700;color:${color};letter-spacing:1px;">${Utils.escapeHtml(s.suratJalanTitle)}</div>
      </div>
      <table class="meta-table" style="margin-bottom:16px;">
        <tr>
          <td style="width:50%;vertical-align:top;">
            <strong>Dikirim kepada:</strong><br>
            ${Utils.escapeHtml(p.namaPelanggan || '-')}<br>
            ${pelanggan?.alamat ? Utils.escapeHtml(pelanggan.alamat) + '<br>' : ''}
            ${pelanggan?.telepon || pelanggan?.handphone ? 'Tel: ' + Utils.escapeHtml(pelanggan.telepon || pelanggan.handphone) : ''}
          </td>
          <td style="width:50%;vertical-align:top;">
            <table class="meta-table" style="width:100%;">
              <tr><td style="width:140px;color:#666;">No. Surat Jalan</td><td><strong>${Utils.escapeHtml(p.noSuratJalan || p.noTransaksi)}</strong></td></tr>
              <tr><td style="color:#666;">No. Transaksi</td><td>${Utils.escapeHtml(p.noTransaksi)}</td></tr>
              <tr><td style="color:#666;">Tanggal</td><td>${Utils.formatDate(p.tanggal)}</td></tr>
              ${p.noSO ? `<tr><td style="color:#666;">No. SO</td><td>${Utils.escapeHtml(p.noSO)}</td></tr>` : ''}
              ${s.showKeterangan && p.keterangan ? `<tr><td style="color:#666;">Keterangan</td><td>${Utils.escapeHtml(p.keterangan)}</td></tr>` : ''}
            </table>
          </td>
        </tr>
      </table>

      <table>
        <thead>
          <tr>
            <th style="width:40px;">No</th>
            <th style="width:100px;">Kode</th>
            <th>Nama Barang</th>
            <th style="width:80px;" class="text-right">Qty</th>
            <th style="width:80px;">Ket.</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>

      ${s.showTermOfPayment !== false && pelanggan?.termOfPayment ? `<div style="margin-top:10px;font-size:12px;"><strong>Term of Payment:</strong> ${Utils.escapeHtml(pelanggan.termOfPayment)}</div>` : ''}
      ${s.suratJalanFooter ? `<div class="footer-note">${Utils.escapeHtml(s.suratJalanFooter)}</div>` : ''}
      ${this.signatureBlock(s, pelanggan)}
    `;

    this.openPrintWindow(`Surat Jalan ${p.noTransaksi}`, html);
  },

  // ========== ORDER PEMBELIAN (PO) ==========
  printPO(poId) {
    const p = DB.find('orderPembelian', poId);
    if (!p) { Utils.showToast('Data Order Pembelian tidak ditemukan', 'error'); return; }
    const s = this.getSettings();
    const color = s.primaryColor || '#1e40af';
    const pemasok = p.pemasokId ? DB.find('pemasok', p.pemasokId) : null;
    const title = s.poTitle || 'ORDER PEMBELIAN (PURCHASE ORDER)';

    const itemsRows = (p.items || []).map((it, i) => `
      <tr>
        <td class="text-center">${i + 1}</td>
        <td>${Utils.escapeHtml(it.kode || it.sku || '-')}</td>
        <td>${Utils.escapeHtml(it.namaBarang || it.namaProduk || '-')}</td>
        <td class="text-right">${Utils.formatNumber(it.kuantitas)}</td>
        <td class="text-right">${Utils.formatRupiah(it.harga)}</td>
        <td class="text-right">${Utils.formatRupiah(it.totalHarga != null ? it.totalHarga : (Number(it.kuantitas) || 0) * (Number(it.harga) || 0))}</td>
      </tr>
    `).join('') || '<tr><td colspan="6" class="text-center">Tidak ada item</td></tr>';

    const subtotal = Number(p.totalHarga) || (p.items || []).reduce((sum, it) => sum + (Number(it.totalHarga) || (Number(it.kuantitas) || 0) * (Number(it.harga) || 0)), 0);
    const ppn = Number(p.ppn) || 0;
    const grand = Number(p.totalHargaPPN) || (subtotal + ppn);
    const rate = p.ppnRate != null ? p.ppnRate : 11;

    const terbilangHtml = (s.showTerbilang !== false && typeof Utils.terbilang === 'function')
      ? `<tr><td colspan="2" style="padding-top:8px;font-size:11px;font-style:italic;">Terbilang: <strong>${Utils.escapeHtml(Utils.terbilang(grand))}</strong></td></tr>`
      : '';

    const showRightSig = s.showNamaPenerima !== false;
    const leftLabel = s.signatureLeft || 'Dibuat oleh';
    const rightLabel = s.signatureRightPO || 'Disetujui Pemasok';
    const pembuat = s.namaPembuat || '';

    const html = `
      ${this.companyHeader(s, color)}
      <div style="text-align:center;margin-bottom:16px;">
        <div style="font-size:20px;font-weight:700;color:${color};letter-spacing:1px;">${Utils.escapeHtml(title)}</div>
      </div>
      <table class="meta-table" style="margin-bottom:16px;">
        <tr>
          <td style="width:50%;vertical-align:top;">
            <strong>Kepada (Pemasok):</strong><br>
            ${Utils.escapeHtml(p.namaPemasok || '-')}<br>
            ${pemasok?.alamat ? Utils.escapeHtml(pemasok.alamat) + '<br>' : ''}
            ${pemasok?.telepon ? 'Tel: ' + Utils.escapeHtml(pemasok.telepon) + '<br>' : ''}
            ${pemasok?.email ? Utils.escapeHtml(pemasok.email) : ''}
          </td>
          <td style="width:50%;vertical-align:top;">
            <table class="meta-table" style="width:100%;">
              <tr><td style="width:140px;color:#666;">No. PO</td><td><strong>${Utils.escapeHtml(p.noPO)}</strong></td></tr>
              <tr><td style="color:#666;">Tanggal</td><td>${Utils.formatDate(p.tanggal)}</td></tr>
              <tr><td style="color:#666;">Status</td><td>${Utils.escapeHtml(p.status || 'Open')}</td></tr>
              ${s.showProyek !== false && p.namaProyek ? `<tr><td style="color:#666;">Proyek</td><td>${Utils.escapeHtml(p.namaProyek)}</td></tr>` : ''}
              ${s.showKeterangan !== false && p.keterangan ? `<tr><td style="color:#666;">Keterangan</td><td>${Utils.escapeHtml(p.keterangan)}</td></tr>` : ''}
            </table>
          </td>
        </tr>
      </table>

      <table style="margin-bottom:12px;">
        <thead>
          <tr>
            <th style="width:36px;">No</th>
            <th style="width:90px;">Kode</th>
            <th>Nama Barang</th>
            <th style="width:70px;" class="text-right">Qty</th>
            <th style="width:110px;" class="text-right">Harga</th>
            <th style="width:120px;" class="text-right">Total</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>

      <table class="totals" style="width:280px;margin-left:auto;margin-bottom:8px;">
        <tr><td>Subtotal</td><td class="text-right">${Utils.formatRupiah(subtotal)}</td></tr>
        ${s.showPpn !== false ? `<tr><td>PPN (${rate}%)</td><td class="text-right">${Utils.formatRupiah(ppn)}</td></tr>` : ''}
        <tr style="font-weight:700;font-size:14px;border-top:2px solid ${color};">
          <td style="padding-top:6px;">Total</td>
          <td class="text-right" style="padding-top:6px;color:${color};">${Utils.formatRupiah(grand)}</td>
        </tr>
        ${terbilangHtml}
      </table>

      <div class="footer-note">${Utils.escapeHtml(s.poFooter || 'Harap konfirmasi pesanan ini dan kirim barang sesuai spesifikasi serta jadwal yang disepakati.')}</div>

      <table class="no-border" style="margin-top:36px;width:100%;">
        <tr>
          <td style="width:50%;text-align:center;vertical-align:top;">
            <div style="margin-bottom:48px;">${Utils.escapeHtml(leftLabel)}</div>
            <div style="border-top:1px solid #333;width:160px;margin:0 auto;padding-top:4px;">
              ${s.showNamaPembuat !== false && pembuat ? Utils.escapeHtml(pembuat) : '&nbsp;'}
            </div>
          </td>
          ${showRightSig ? `
          <td style="width:50%;text-align:center;vertical-align:top;">
            <div style="margin-bottom:48px;">${Utils.escapeHtml(rightLabel)}</div>
            <div style="border-top:1px solid #333;width:160px;margin:0 auto;padding-top:4px;">
              ${Utils.escapeHtml(p.namaPemasok || '')}
            </div>
          </td>` : '<td style="width:50%;"></td>'}
        </tr>
      </table>
    `;

    this.openPrintWindow(`PO ${p.noPO}`, html);
  },

  // ========== BUKTI TRANSAKSI POS ==========
  printPosReceipt(tx, size) {
    if (!tx) return;
    const s = this.getSettings();
    const color = s.primaryColor || '#1e40af';
    const paper = String(size || '80').toUpperCase();
    const isThermal = paper === '57' || paper === '80';
    const width = paper === '57' ? '57mm' : paper === '80' ? '80mm' : '210mm';
    const items = tx.items || [];
    const rows = items.length ? items.map((it, i) => {
      const nama = it.jenis === 'membership' ? it.planNama : (it.namaProduk || '—');
      const total = it.total != null ? it.total : (it.harga || 0) * (it.qty || 1);
      if (isThermal) {
        return `<div style="margin:4px 0;">
          <div>${Utils.escapeHtml(nama)}</div>
          <div style="display:flex;justify-content:space-between;font-size:11px;">
            <span>${it.qty || 1} x ${Utils.formatRupiah(it.harga)}${it.diskon ? ' -' + Utils.formatRupiah(it.diskon) : ''}</span>
            <span>${Utils.formatRupiah(total)}</span>
          </div>
        </div>`;
      }
      return `<tr>
        <td class="text-center">${i + 1}</td>
        <td>${Utils.escapeHtml(nama)}</td>
        <td class="text-right">${it.qty || 1}</td>
        <td class="text-right">${Utils.formatRupiah(it.harga)}</td>
        <td class="text-right">${Utils.formatRupiah(it.diskon || 0)}</td>
        <td class="text-right">${Utils.formatRupiah(total)}</td>
      </tr>`;
    }).join('') : (isThermal
      ? `<div>${Utils.escapeHtml(tx.planNama || '—')}</div>`
      : `<tr><td colspan="6" class="text-center">${Utils.escapeHtml(tx.planNama || '—')}</td></tr>`);

    const thermalCss = `
      @page { size: ${width} auto; margin: 2mm; }
      body { width: ${width}; max-width: ${width}; margin: 0 auto; padding: 4px; font-size: ${paper === '57' ? '11px' : '12px'}; font-family: 'Courier New', monospace; }
      table, th, td { border: none !important; }
      .meta-table td { padding: 1px 0; font-size: 11px; }
    `;
    const a4Css = `@page { size: A4; margin: 12mm; } body { padding: 24px; }`;

    const html = isThermal ? `
      <div style="text-align:center;margin-bottom:6px;">
        <div style="font-weight:700;">${Utils.escapeHtml(s.companyName || 'BUKTI POS')}</div>
        <div style="font-size:10px;">${Utils.escapeHtml(tx.noTransaksi || '')}</div>
        <div style="font-size:10px;">${Utils.formatDate(tx.tanggal)} · ${Utils.escapeHtml(tx.branchNama || '')}</div>
      </div>
      <hr style="border:none;border-top:1px dashed #999;margin:6px 0;">
      <div style="font-size:11px;">
        <div>${Utils.escapeHtml(tx.namaMember || '—')}</div>
        <div>${Utils.escapeHtml(tx.noMember || '')}</div>
        <div>${Utils.escapeHtml(tx.metodeBayar || '')}</div>
      </div>
      <hr style="border:none;border-top:1px dashed #999;margin:6px 0;">
      ${rows}
      <hr style="border:none;border-top:1px dashed #999;margin:6px 0;">
      <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>${Utils.formatRupiah(tx.subtotal != null ? tx.subtotal : tx.harga)}</span></div>
      ${tx.diskonTransaksi ? `<div style="display:flex;justify-content:space-between;"><span>Diskon</span><span>- ${Utils.formatRupiah(tx.diskonTransaksi)}</span></div>` : ''}
      ${tx.voucherNilai ? `<div style="display:flex;justify-content:space-between;"><span>Voucher</span><span>- ${Utils.formatRupiah(tx.voucherNilai)}</span></div>` : ''}
      <div style="display:flex;justify-content:space-between;font-weight:700;font-size:13px;margin-top:4px;"><span>TOTAL</span><span>${Utils.formatRupiah(tx.harga)}</span></div>
      <div style="text-align:center;margin-top:10px;font-size:10px;">Terima kasih</div>
    ` : `
      ${this.companyHeader(s, color)}
      <div style="text-align:center;margin-bottom:16px;">
        <div style="font-size:18px;font-weight:700;color:${color};letter-spacing:1px;">BUKTI TRANSAKSI POS</div>
        <div style="font-size:12px;color:#666;margin-top:2px;">${Utils.escapeHtml(tx.noTransaksi || '')}</div>
      </div>
      <table class="meta-table" style="margin-bottom:12px;">
        <tr><td style="width:140px;color:#666;">Tanggal</td><td>${Utils.formatDate(tx.tanggal)}</td></tr>
        <tr><td style="color:#666;">Member</td><td><strong>${Utils.escapeHtml(tx.namaMember || '—')}</strong></td></tr>
        <tr><td style="color:#666;">No. Member</td><td>${Utils.escapeHtml(tx.noMember || '—')}</td></tr>
        <tr><td style="color:#666;">Metode Bayar</td><td>${Utils.escapeHtml(tx.metodeBayar || '—')}</td></tr>
        <tr><td style="color:#666;">Cabang</td><td>${Utils.escapeHtml(tx.branchNama || tx.branchKode || '—')}</td></tr>
      </table>
      <table>
        <thead><tr><th>#</th><th>Item</th><th class="text-right">Qty</th><th class="text-right">Harga</th><th class="text-right">Diskon</th><th class="text-right">Total</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <table style="margin-top:8px;">
        <tr><td style="border:none;text-align:right;color:#666;">Subtotal</td><td style="border:none;text-align:right;width:140px;">${Utils.formatRupiah(tx.subtotal != null ? tx.subtotal : tx.harga)}</td></tr>
        ${tx.diskonTransaksi ? `<tr><td style="border:none;text-align:right;color:#666;">Diskon</td><td style="border:none;text-align:right;">- ${Utils.formatRupiah(tx.diskonTransaksi)}</td></tr>` : ''}
        ${tx.voucherNilai ? `<tr><td style="border:none;text-align:right;color:#666;">Voucher ${Utils.escapeHtml(tx.voucherKode || '')}</td><td style="border:none;text-align:right;">- ${Utils.formatRupiah(tx.voucherNilai)}</td></tr>` : ''}
        <tr><td style="border:none;text-align:right;font-size:14px;"><strong>Total</strong></td><td style="border:none;text-align:right;font-size:16px;font-weight:700;color:${color};">${Utils.formatRupiah(tx.harga)}</td></tr>
      </table>
      <div class="footer-note" style="text-align:center;">Terima kasih atas kepercayaan Anda.</div>
    `;

    this.openPrintWindow(`Bukti POS ${tx.noTransaksi || ''}`, html, {
      autoPrint: false,
      pageCss: isThermal ? thermalCss : a4Css,
      width: isThermal ? (paper === '57' ? 320 : 420) : 900
    });
  },

  printTransfer(id) {
    const t = (DB.get('transferCabang') || []).find(x => String(x.id) === String(id));
    if (!t) { Utils.showToast('Transfer tidak ditemukan', 'error'); return; }
    const s = this.getSettings();
    const color = s.primaryColor || '#1e40af';
    const rows = (t.items || []).map((it, i) => `
      <tr>
        <td class="text-center">${i + 1}</td>
        <td>${Utils.escapeHtml(it.namaProduk || '-')}</td>
        <td class="text-right">${Utils.formatNumber(it.kuantitas || 0)}</td>
      </tr>`).join('') || '<tr><td colspan="3" class="text-center">Tidak ada barang</td></tr>';
    const html = `
      ${this.companyHeader(s, color)}
      <div style="text-align:center;margin-bottom:16px;">
        <div style="font-size:18px;font-weight:700;color:${color};letter-spacing:1px;">SURAT PENGIRIMAN ANTAR CABANG</div>
      </div>
      <table class="meta-table" style="margin-bottom:16px;width:100%;">
        <tr>
          <td style="width:50%;vertical-align:top;">
            <strong>Dari (Cabang Asal)</strong><br>${Utils.escapeHtml(t.asalNama || '-')}
          </td>
          <td style="width:50%;vertical-align:top;">
            <strong>Kepada (Cabang Tujuan)</strong><br>${Utils.escapeHtml(t.tujuanNama || '-')}
          </td>
        </tr>
        <tr>
          <td>No. Transfer<br><strong>${Utils.escapeHtml(t.noTransfer || '-')}</strong></td>
          <td>No. Surat Jalan<br><strong>${Utils.escapeHtml(t.noSuratJalan || '-')}</strong></td>
        </tr>
        <tr>
          <td>Tanggal<br>${Utils.formatDate(t.tanggal)}</td>
          <td>Status<br>${Utils.escapeHtml(t.status || 'Draft')}</td>
        </tr>
      </table>
      <table style="width:100%;margin-bottom:16px;">
        <thead><tr>
          <th style="width:40px;">No</th>
          <th>Nama Barang</th>
          <th style="width:80px;" class="text-right">Qty</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${t.catatan ? `<p style="font-size:12px;"><strong>Catatan:</strong> ${Utils.escapeHtml(t.catatan)}</p>` : ''}
      <table style="width:100%;margin-top:40px;text-align:center;font-size:12px;">
        <tr>
          <td>Pengirim<br><br><br><br>( ........................ )</td>
          <td>Penerima<br><br><br><br>( ........................ )</td>
        </tr>
      </table>
    `;
    this.openPrintWindow(`Surat Pengiriman ${t.noSuratJalan || t.noTransfer}`, html);
  }
};

