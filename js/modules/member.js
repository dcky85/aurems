/** Modul Member Studio — SimpleFinaure */
const MemberModule = {
  filterStatus: '', filterBranch: '', searchQ: '',
  getPlans() { return (DB.get('membershipPlan') || []).filter(p => p.is_active !== false); },
  getBranches() { return (CabangModule.branches && CabangModule.branches.length) ? CabangModule.branches : []; },
  async ensureBranches() { if (typeof CabangModule !== 'undefined' && CabangModule.load) await CabangModule.load(); },
  computeStatus(m) {
    if (m.status === 'cancelled' || m.status === 'freeze') return m.status;
    const paket = this.paketList(m);
    const today = new Date(); today.setHours(0,0,0,0);
    const todayStr = today.toISOString().slice(0, 10);
    if (paket.length) {
      const any = paket.some(p => !p.tglBerakhir || p.tglBerakhir >= todayStr);
      return any ? 'aktif' : 'expired';
    }
    if (!m.tglBerakhir) return m.status || 'aktif';
    const end = new Date(m.tglBerakhir);
    return end < today ? 'expired' : 'aktif';
  },
  statusBadge(s) {
    const map = { aktif:'bg-green-100 text-green-800', expired:'bg-red-100 text-red-800', freeze:'bg-amber-100 text-amber-800', cancelled:'bg-gray-100 text-gray-600' };
    const label = { aktif:'Aktif', expired:'Expired', freeze:'Freeze', cancelled:'Batal' };
    return `<span class="inline-flex px-2 py-0.5 rounded text-xs font-medium ${map[s]||'bg-gray-100 text-gray-600'}">${label[s]||s}</span>`;
  },
  formatRp(n) { return n==null||n===''?'—':'Rp '+Number(n).toLocaleString('id-ID'); },
  formatDate(d) {
    if (!d) return '—';
    try { const dt=new Date(d); return isNaN(dt)?d:dt.toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}); } catch(_){ return d; }
  },
  esc(s) { if(s==null)return''; return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); },
  filteredMembers() {
    let list = DB.get('member') || [];
    const q = (this.searchQ||'').trim().toLowerCase();
    if (q) list = list.filter(m => [m.noMember,m.nama,m.telepon,m.email,m.planNama].filter(Boolean).some(v=>String(v).toLowerCase().includes(q)));
    if (this.filterStatus) list = list.filter(m => this.computeStatus(m)===this.filterStatus);
    if (this.filterBranch) list = list.filter(m => m.branch_id===this.filterBranch);
    const user = DB.currentUser;
    if (user && user.branch_id && !user.isHq && user.role!=='admin') list = list.filter(m => !m.branch_id || m.branch_id===user.branch_id);
    return list.slice().sort((a,b)=>String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||'')));
  },
  paketList(m) {
    if (!m) return [];
    if (Array.isArray(m.paket) && m.paket.length) return m.paket.map(p => ({ ...p }));
    if (!m.plan_id && !m.planNama) return [];
    const unlimited = m.sisaKunjungan == null || m.sisaKunjungan === '';
    return [{
      id: 'legacy-' + m.id,
      pos_id: null,
      plan_id: m.plan_id || '',
      planNama: m.planNama || '',
      planKode: m.planKode || '',
      jenisKelas: m.jenisKelas || '',
      sesi: unlimited ? null : Number(m.sisaKunjungan),
      terpakai: 0,
      sisa: unlimited ? null : Number(m.sisaKunjungan),
      unlimited,
      tglMulai: m.tglMulai || '',
      tglBerakhir: m.tglBerakhir || ''
    }];
  },
  applyPaket(m, paket) {
    const list = paket || [];
    const first = list[0] || {};
    const today = new Date().toISOString().slice(0, 10);
    const latestEnd = list.reduce((max, p) => (!max || (p.tglBerakhir && p.tglBerakhir > max) ? (p.tglBerakhir || max) : max), '');
    const anyUnlimited = list.some(p => p.unlimited || p.sisa == null);
    m.paket = list;
    m.plan_id = first.plan_id || '';
    m.planNama = list.map(p => p.planNama).filter(Boolean).join(', ');
    m.planKode = first.planKode || '';
    m.tglMulai = first.tglMulai || m.tglMulai || today;
    m.tglBerakhir = latestEnd || '';
    m.sisaKunjungan = anyUnlimited ? null : list.reduce((s, p) => s + (Number(p.sisa) || 0), 0);
    return m;
  },
  findPaketForJenis(m, jenis) {
    const today = new Date().toISOString().slice(0, 10);
    const open = this.paketList(m).filter(p => {
      if (p.tglBerakhir && p.tglBerakhir < today) return false;
      if (!p.unlimited && Number(p.sisa) <= 0) return false;
      return true;
    });
    const j = String(jenis || '').trim().toLowerCase();
    const exact = open.filter(p => String(p.jenisKelas || '').trim().toLowerCase() === j);
    const pool = exact.length ? exact : open.filter(p => !p.jenisKelas);
    pool.sort((a, b) => String(a.tglBerakhir || '9999').localeCompare(String(b.tglBerakhir || '9999')));
    return pool[0] || null;
  },
  nextMemberNo() {
    const list = DB.get('member')||[]; const year=new Date().getFullYear(); const prefix='MB'+String(year).slice(-2);
    let max=0; list.forEach(m=>{ const no=String(m.noMember||''); if(no.startsWith(prefix)){ const n=parseInt(no.slice(prefix.length),10); if(!isNaN(n)&&n>max)max=n; }});
    return prefix+String(max+1).padStart(4,'0');
  },
  async render(container) {
    await this.ensureBranches();
    if (typeof DB.ensureCollections==='function') await DB.ensureCollections(['membershipPlan','member','checkin'],{limit:500,maxAgeMs:30000});
    const members=this.filteredMembers(), branches=this.getBranches(), plans=this.getPlans();
    const rows = members.map(m=>{
      const st=this.computeStatus(m);
      const branchName=branches.find(b=>b.id===m.branch_id)?.nama||m.branchNama||'—';
      const lines = this.paketList(m);
      const cell = (fn) => lines.length
        ? lines.map(p => `<div class="leading-5">${fn(p)}</div>`).join('')
        : '—';
      return `<tr class="border-b border-gray-100 hover:bg-gray-50 align-top">
        <td class="px-3 py-2.5 font-mono text-sm text-primary-700">${this.esc(m.noMember||'—')}</td>
        <td class="px-3 py-2.5"><div class="font-medium text-gray-800">${this.esc(m.nama)}</div><div class="text-xs text-gray-500">${this.esc(m.telepon||'')}</div></td>
        <td class="px-3 py-2.5 text-sm">${cell(p => `${this.esc(p.planNama || '—')}${p.jenisKelas ? ` <span class="text-[10px] text-gray-400">${this.esc(p.jenisKelas)}</span>` : ''}`)}</td>
        <td class="px-3 py-2.5 text-center text-sm">${cell(p => p.unlimited || p.sesi == null ? '∞' : p.sesi)}</td>
        <td class="px-3 py-2.5 text-center text-sm">${cell(p => Number(p.terpakai) || 0)}</td>
        <td class="px-3 py-2.5 text-center text-sm font-medium">${cell(p => (p.unlimited || p.sisa == null) ? '∞' : `<span class="${Number(p.sisa) === 0 ? 'text-red-600' : ''}">${p.sisa}</span>`)}</td>
        <td class="px-3 py-2.5 text-sm text-gray-600">${cell(p => `${this.formatDate(p.tglMulai)} – ${this.formatDate(p.tglBerakhir)}`)}</td>
        <td class="px-3 py-2.5 text-sm">${this.esc(branchName)}</td>
        <td class="px-3 py-2.5 text-center">${this.statusBadge(st)}</td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <button onclick="MemberModule.showHistory('${m.id}')" class="text-sky-600 px-1.5" title="Riwayat Transaksi"><i class="fas fa-history"></i></button>
          <button onclick="MemberModule.openForm('${m.id}')" class="text-primary-600 px-1.5" title="Edit"><i class="fas fa-edit"></i></button>
          ${st==='aktif'?`<button onclick="MemberModule.setStatus('${m.id}','freeze')" class="text-amber-600 px-1.5" title="Freeze"><i class="fas fa-pause"></i></button>`:''}
          ${st==='freeze'?`<button onclick="MemberModule.setStatus('${m.id}','aktif')" class="text-green-600 px-1.5" title="Aktifkan"><i class="fas fa-play"></i></button>`:''}
          <button onclick="MemberModule.openRenew('${m.id}')" class="text-emerald-600 px-1.5" title="Perpanjang"><i class="fas fa-sync-alt"></i></button>
          <button onclick="MemberModule.remove('${m.id}')" class="text-danger-500 px-1.5" title="Hapus"><i class="fas fa-trash"></i></button>
        </td></tr>`;
    }).join('') || `<tr><td colspan="10" class="text-center text-gray-400 py-10">Belum ada member</td></tr>`;
    const branchOpts=branches.map(b=>`<option value="${this.esc(b.id)}" ${this.filterBranch===b.id?'selected':''}>${this.esc(b.kode)} — ${this.esc(b.nama)}</option>`).join('');
    container.innerHTML=`
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div><h2 class="text-xl font-bold text-gray-800">Daftar Member</h2>
            <p class="text-sm text-gray-500 mt-0.5">${members.length} member · ${plans.length} paket aktif</p></div>
          <button onclick="MemberModule.openForm()" class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm flex items-center gap-2 shadow-sm">
            <i class="fas fa-user-plus"></i> Registrasi Member</button>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-3 flex flex-wrap gap-2 items-center">
          <div class="relative flex-1 min-w-[180px]">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm"></i>
            <input type="text" id="member-search" value="${this.esc(this.searchQ)}" placeholder="Cari nama, no member, telepon..."
              class="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
              onkeydown="if(event.key==='Enter'){MemberModule.searchQ=this.value;App.navigate('member');}">
          </div>
          <select id="member-filter-status" class="border border-gray-300 rounded-lg text-sm px-3 py-2" onchange="MemberModule.filterStatus=this.value;App.navigate('member');">
            <option value="">Semua Status</option>
            <option value="aktif" ${this.filterStatus==='aktif'?'selected':''}>Aktif</option>
            <option value="expired" ${this.filterStatus==='expired'?'selected':''}>Expired</option>
            <option value="freeze" ${this.filterStatus==='freeze'?'selected':''}>Freeze</option>
            <option value="cancelled" ${this.filterStatus==='cancelled'?'selected':''}>Batal</option>
          </select>
          <select id="member-filter-branch" class="border border-gray-300 rounded-lg text-sm px-3 py-2" onchange="MemberModule.filterBranch=this.value;App.navigate('member');">
            <option value="">Semua Cabang</option>${branchOpts}
          </select>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div class="overflow-x-auto"><table class="w-full text-left">
            <thead class="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 border-b">
              <tr><th class="px-3 py-3">No. Member</th><th class="px-3 py-3">Nama</th><th class="px-3 py-3">Paket</th>
                <th class="px-3 py-3 text-center">Sesi</th><th class="px-3 py-3 text-center">Dipakai</th><th class="px-3 py-3 text-center">Sisa</th>
                <th class="px-3 py-3">Periode</th><th class="px-3 py-3">Cabang</th>
                <th class="px-3 py-3 text-center">Status</th><th class="px-3 py-3 text-right">Aksi</th></tr>
            </thead><tbody>${rows}</tbody>
          </table></div>
        </div>
      </div>`;
  },
  openForm(id) {
    const isEdit=!!id; const m=isEdit?(DB.get('member')||[]).find(x=>String(x.id)===String(id)):null;
    if(isEdit&&!m) return Utils.showToast('Member tidak ditemukan','error');
    const plans=this.getPlans(), branches=this.getBranches(), user=DB.currentUser||{};
    const planOpts=plans.map(p=>`<option value="${this.esc(p.id)}" ${m&&m.plan_id===p.id?'selected':''}>${this.esc(p.kode)} — ${this.esc(p.nama)} (${this.formatRp(p.harga)})</option>`).join('');
    const branchOpts=branches.map(b=>`<option value="${this.esc(b.id)}" ${(m?m.branch_id:user.branch_id)===b.id?'selected':''}>${this.esc(b.kode)} — ${this.esc(b.nama)}</option>`).join('');
    const today=new Date().toISOString().slice(0,10);
    const html=`
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" id="member-modal">
        <div class="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
          <div class="px-5 py-4 border-b flex items-center justify-between sticky top-0 bg-white z-10">
            <h3 class="font-semibold text-gray-800">${isEdit?'Edit Member':'Registrasi Member Baru'}</h3>
            <button type="button" onclick="document.getElementById('member-modal').remove()" class="text-gray-400"><i class="fas fa-times"></i></button>
          </div>
          <form id="member-form" class="p-5 space-y-4">
            <div class="grid grid-cols-2 gap-3">
              <div><label class="block text-sm font-medium mb-1">No. Member</label>
                <input name="noMember" value="${this.esc(m?.noMember||this.nextMemberNo())}" class="w-full border rounded-lg px-3 py-2 text-sm font-mono" ${isEdit?'readonly':''}></div>
              <div><label class="block text-sm font-medium mb-1">Nama *</label>
                <input name="nama" required value="${this.esc(m?.nama||'')}" class="w-full border rounded-lg px-3 py-2 text-sm"></div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div><label class="block text-sm font-medium mb-1">Telepon / WA</label>
                <input name="telepon" value="${this.esc(m?.telepon||'')}" class="w-full border rounded-lg px-3 py-2 text-sm"></div>
              <div><label class="block text-sm font-medium mb-1">Email</label>
                <input name="email" type="email" value="${this.esc(m?.email||'')}" class="w-full border rounded-lg px-3 py-2 text-sm"></div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div><label class="block text-sm font-medium mb-1">Tgl Lahir</label>
                <input name="tglLahir" type="date" value="${this.esc(m?.tglLahir||'')}" class="w-full border rounded-lg px-3 py-2 text-sm"></div>
              <div><label class="block text-sm font-medium mb-1">Gender</label>
                <select name="gender" class="w-full border rounded-lg px-3 py-2 text-sm">
                  <option value="">—</option>
                  <option value="P" ${m?.gender==='P'?'selected':''}>Perempuan</option>
                  <option value="L" ${m?.gender==='L'?'selected':''}>Laki-laki</option>
                </select></div>
            </div>
            <div><label class="block text-sm font-medium mb-1">Alamat</label>
              <textarea name="alamat" rows="2" class="w-full border rounded-lg px-3 py-2 text-sm">${this.esc(m?.alamat||'')}</textarea></div>
            <div class="grid grid-cols-2 gap-3">
              <div><label class="block text-sm font-medium mb-1">Emergency Contact</label>
                <input name="emergencyContact" value="${this.esc(m?.emergencyContact||'')}" class="w-full border rounded-lg px-3 py-2 text-sm"></div>
              <div><label class="block text-sm font-medium mb-1">Cabang Home</label>
                <select name="branch_id" class="w-full border rounded-lg px-3 py-2 text-sm"><option value="">—</option>${branchOpts}</select></div>
            </div>
            <div class="border-t pt-4">
              <p class="text-xs font-semibold text-gray-500 uppercase mb-3">Paket Membership</p>
              <div><label class="block text-sm font-medium mb-1">Paket *</label>
                <select name="plan_id" id="member-plan-select" required class="w-full border rounded-lg px-3 py-2 text-sm" onchange="MemberModule.onPlanChange()">
                  <option value="">— Pilih —</option>${planOpts}</select></div>
              <div class="grid grid-cols-2 gap-3 mt-3">
                <div><label class="block text-sm font-medium mb-1">Mulai</label>
                  <input name="tglMulai" type="date" id="member-tgl-mulai" value="${this.esc(m?.tglMulai||today)}" class="w-full border rounded-lg px-3 py-2 text-sm" onchange="MemberModule.onPlanChange()"></div>
                <div><label class="block text-sm font-medium mb-1">Berakhir</label>
                  <input name="tglBerakhir" type="date" id="member-tgl-berakhir" value="${this.esc(m?.tglBerakhir||'')}" class="w-full border rounded-lg px-3 py-2 text-sm"></div>
              </div>
              <div class="grid grid-cols-2 gap-3 mt-3">
                <div><label class="block text-sm font-medium mb-1">Sisa Kunjungan</label>
                  <input name="sisaKunjungan" type="number" value="${m?.sisaKunjungan!=null?m.sisaKunjungan:''}" class="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Kosong=unlimited"></div>
                <div><label class="block text-sm font-medium mb-1">Status</label>
                  <select name="status" class="w-full border rounded-lg px-3 py-2 text-sm">
                    <option value="aktif" ${(!m||m.status==='aktif')?'selected':''}>Aktif</option>
                    <option value="freeze" ${m?.status==='freeze'?'selected':''}>Freeze</option>
                    <option value="expired" ${m?.status==='expired'?'selected':''}>Expired</option>
                    <option value="cancelled" ${m?.status==='cancelled'?'selected':''}>Batal</option>
                  </select></div>
              </div>
            </div>
            <div><label class="block text-sm font-medium mb-1">Catatan</label>
              <textarea name="catatan" rows="2" class="w-full border rounded-lg px-3 py-2 text-sm">${this.esc(m?.catatan||'')}</textarea></div>
            <div class="flex justify-end gap-2 pt-2 border-t">
              <button type="button" onclick="document.getElementById('member-modal').remove()" class="px-4 py-2 text-sm border rounded-lg">Batal</button>
              <button type="submit" class="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      </div>`;
    document.getElementById('member-modal')?.remove();
    document.body.insertAdjacentHTML('beforeend', html);
    if (!isEdit) this.onPlanChange();
    document.getElementById('member-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd=new FormData(e.target);
      const planId=fd.get('plan_id'); const plan=plans.find(p=>p.id===planId);
      const branchId=fd.get('branch_id')||null; const branch=branches.find(b=>b.id===branchId);
      const payload={
        noMember:String(fd.get('noMember')||'').trim(), nama:String(fd.get('nama')||'').trim(),
        telepon:String(fd.get('telepon')||'').trim(), email:String(fd.get('email')||'').trim(),
        tglLahir:fd.get('tglLahir')||null, gender:fd.get('gender')||'', alamat:String(fd.get('alamat')||'').trim(),
        emergencyContact:String(fd.get('emergencyContact')||'').trim(), branch_id:branchId, branchNama:branch?branch.nama:'',
        plan_id:planId, planNama:plan?plan.nama:'', planKode:plan?plan.kode:'',
        tglMulai:fd.get('tglMulai')||null, tglBerakhir:fd.get('tglBerakhir')||null,
        sisaKunjungan:fd.get('sisaKunjungan')!==''&&fd.get('sisaKunjungan')!=null?Number(fd.get('sisaKunjungan')):null,
        status:fd.get('status')||'aktif', catatan:String(fd.get('catatan')||'').trim(),
        updated_at:new Date().toISOString()
      };
      if(!payload.nama) return Utils.showToast('Nama wajib','error');
      if(!payload.plan_id) return Utils.showToast('Pilih paket','error');
      try {
        if(isEdit){ await DB.update('member',id,payload); Utils.showToast('Member diperbarui'); }
        else {
          payload.created_at=payload.updated_at;
          payload.sisaKunjungan=payload.sisaKunjungan!=null?payload.sisaKunjungan:(plan&&plan.jumlahKunjungan!=null?Number(plan.jumlahKunjungan):null);
          await DB.add('member',payload); Utils.showToast('Member terdaftar');
        }
        document.getElementById('member-modal')?.remove(); App.navigate('member');
      } catch(err){ Utils.showToast(err.message||'Gagal simpan','error'); }
    };
  },
  onPlanChange() {
    const planId=document.getElementById('member-plan-select')?.value;
    const plan=this.getPlans().find(p=>p.id===planId);
    const mulaiEl=document.getElementById('member-tgl-mulai'), akhirEl=document.getElementById('member-tgl-berakhir');
    if(!plan||!mulaiEl||!akhirEl) return;
    const mulai=mulaiEl.value||new Date().toISOString().slice(0,10);
    const d=new Date(mulai); d.setDate(d.getDate()+(Number(plan.durasiHari)||1)-1);
    akhirEl.value=d.toISOString().slice(0,10);
    const sisa=document.querySelector('#member-form input[name="sisaKunjungan"]');
    if(sisa) sisa.value=plan.jumlahKunjungan!=null?plan.jumlahKunjungan:'';
  },
  async setStatus(id,status) {
    const m=(DB.get('member')||[]).find(x=>String(x.id)===String(id)); if(!m) return;
    if(!confirm(`${status==='freeze'?'Freeze':'Aktifkan'} member "${m.nama}"?`)) return;
    await DB.update('member',id,{status,updated_at:new Date().toISOString()});
    Utils.showToast('Status: '+status); App.navigate('member');
  },
  openRenew(id) {
    const m=(DB.get('member')||[]).find(x=>String(x.id)===String(id)); if(!m) return;
    const plans=this.getPlans();
    const planOpts=plans.map(p=>`<option value="${this.esc(p.id)}" ${m.plan_id===p.id?'selected':''}>${this.esc(p.kode)} — ${this.esc(p.nama)}</option>`).join('');
    const today=new Date().toISOString().slice(0,10);
    const html=`
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" id="renew-modal">
        <div class="bg-white rounded-xl shadow-xl w-full max-w-md">
          <div class="px-5 py-4 border-b flex justify-between"><h3 class="font-semibold">Perpanjang Membership</h3>
            <button onclick="document.getElementById('renew-modal').remove()" class="text-gray-400"><i class="fas fa-times"></i></button></div>
          <form id="renew-form" class="p-5 space-y-3">
            <p class="text-sm text-gray-600">Member: <strong>${this.esc(m.nama)}</strong> (${this.esc(m.noMember)})</p>
            <div><label class="block text-sm font-medium mb-1">Paket</label>
              <select name="plan_id" id="renew-plan" class="w-full border rounded-lg px-3 py-2 text-sm" onchange="MemberModule.onRenewPlanChange()">${planOpts}</select></div>
            <div><label class="block text-sm font-medium mb-1">Mulai</label>
              <input type="date" name="tglMulai" id="renew-mulai" value="${today}" class="w-full border rounded-lg px-3 py-2 text-sm" onchange="MemberModule.onRenewPlanChange()"></div>
            <div><label class="block text-sm font-medium mb-1">Berakhir</label>
              <input type="date" name="tglBerakhir" id="renew-akhir" class="w-full border rounded-lg px-3 py-2 text-sm"></div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" onclick="document.getElementById('renew-modal').remove()" class="px-3 py-2 border rounded-lg text-sm">Batal</button>
              <button type="submit" class="px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm">Perpanjang</button>
            </div>
          </form>
        </div>
      </div>`;
    document.getElementById('renew-modal')?.remove();
    document.body.insertAdjacentHTML('beforeend', html);
    this.onRenewPlanChange();
    document.getElementById('renew-form').onsubmit=async(e)=>{
      e.preventDefault(); const fd=new FormData(e.target); const plan=plans.find(p=>p.id===fd.get('plan_id'));
      await DB.update('member',id,{
        plan_id:plan?.id, planNama:plan?.nama, planKode:plan?.kode,
        tglMulai:fd.get('tglMulai'), tglBerakhir:fd.get('tglBerakhir'),
        sisaKunjungan:plan?.jumlahKunjungan!=null?Number(plan.jumlahKunjungan):null,
        status:'aktif', updated_at:new Date().toISOString()
      });
      document.getElementById('renew-modal')?.remove();
      Utils.showToast('Membership diperpanjang'); App.navigate('member');
    };
  },
  onRenewPlanChange() {
    const plan=this.getPlans().find(p=>p.id===document.getElementById('renew-plan')?.value);
    const mulai=document.getElementById('renew-mulai')?.value; const akhir=document.getElementById('renew-akhir');
    if(!plan||!mulai||!akhir) return;
    const d=new Date(mulai); d.setDate(d.getDate()+(Number(plan.durasiHari)||1)-1);
    akhir.value=d.toISOString().slice(0,10);
  },
  async remove(id) {
    const m=(DB.get('member')||[]).find(x=>String(x.id)===String(id)); if(!m) return;
    if(!confirm(`Hapus member "${m.nama}"?`)) return;
    await DB.remove('member',id); Utils.showToast('Member dihapus'); App.navigate('member');
  },

  async showHistory(id) {
    const m = (DB.get('member')||[]).find(x=>String(x.id)===String(id));
    if (!m) return Utils.showToast('Member tidak ditemukan', 'error');
    if (typeof DB.ensureCollections === 'function') {
      try { await DB.ensureCollections(['posTransaksi','checkin'], { limit: 500, maxAgeMs: 0 }); } catch (_) {}
    }
    const txs = (DB.get('posTransaksi')||[])
      .filter(t => String(t.member_id) === String(id) || String(t.noMember) === String(m.noMember))
      .sort((a,b) => String(b.tanggal||'').localeCompare(String(a.tanggal||'')));
    const cis = (DB.get('checkin')||[])
      .filter(c => String(c.member_id) === String(id) || String(c.noMember) === String(m.noMember))
      .filter(c => !c.dibatalkan)
      .sort((a,b) => String(b.tanggal||'').localeCompare(String(a.tanggal||'')));

    const txRows = txs.map(t => `
      <tr class="border-b border-gray-50 text-sm">
        <td class="px-2 py-1.5 font-mono text-xs">${this.esc(t.noTransaksi)}</td>
        <td class="px-2 py-1.5">${this.formatDate(t.tanggal)}</td>
        <td class="px-2 py-1.5">${this.esc(t.planNama || (t.items||[]).map(i=>i.namaProduk||i.planNama).filter(Boolean).join(', ') || '—')}</td>
        <td class="px-2 py-1.5 text-xs">${t.tipe === 'membership_renew' ? 'Perpanjang' : t.tipe === 'merchandise' ? 'Barang' : t.tipe === 'mixed' ? 'Campur' : 'Baru'}</td>
        <td class="px-2 py-1.5 text-right font-medium">${this.formatRp(t.harga)}</td>
      </tr>`).join('') || '<tr><td colspan="5" class="text-center text-gray-400 py-6">Belum ada transaksi</td></tr>';

    const ciRows = cis.map(c => `
      <tr class="border-b border-gray-50 text-sm">
        <td class="px-2 py-1.5">${this.formatDate(c.tanggal)}</td>
        <td class="px-2 py-1.5">${this.esc(c.jenisKelas || '—')}</td>
        <td class="px-2 py-1.5">${this.esc(c.planNama || '—')}</td>
        <td class="px-2 py-1.5">${this.esc(c.coachNama || '—')}</td>
        <td class="px-2 py-1.5 text-xs">${c.isUnlimited ? '∞' : `${c.sisaSebelum ?? '—'} → ${c.sisaSesudah ?? '—'}`}</td>
      </tr>`).join('') || '<tr><td colspan="5" class="text-center text-gray-400 py-6">Belum ada check-in</td></tr>';

    const body = `
      <div class="space-y-4">
        <div class="text-sm text-gray-600">${this.esc(m.noMember)} · ${this.esc(m.nama)} · ${this.esc(m.planNama || '')}</div>
        <div>
          <h4 class="font-semibold text-gray-800 mb-2">Transaksi POS (${txs.length})</h4>
          <div class="overflow-x-auto border rounded-lg">
            <table class="w-full text-left">
              <thead class="text-[10px] uppercase text-gray-500 bg-gray-50"><tr>
                <th class="px-2 py-2">No</th><th class="px-2 py-2">Tanggal</th><th class="px-2 py-2">Item</th><th class="px-2 py-2">Tipe</th><th class="px-2 py-2 text-right">Nilai</th>
              </tr></thead>
              <tbody>${txRows}</tbody>
            </table>
          </div>
        </div>
        <div>
          <h4 class="font-semibold text-gray-800 mb-2">Kehadiran (${cis.length})</h4>
          <div class="overflow-x-auto border rounded-lg">
            <table class="w-full text-left">
              <thead class="text-[10px] uppercase text-gray-500 bg-gray-50"><tr>
                <th class="px-2 py-2">Tanggal</th><th class="px-2 py-2">Jenis</th><th class="px-2 py-2">Paket</th><th class="px-2 py-2">Coach</th><th class="px-2 py-2">Sisa</th>
              </tr></thead>
              <tbody>${ciRows}</tbody>
            </table>
          </div>
        </div>
      </div>`;
    App.openModal('Riwayat Member', body, null);
  }
};
