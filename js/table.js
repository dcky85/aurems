/**
 * Reusable Table helper: Search, Sort, Filter for SimpleFIN
 */
const TableUI = {
  // State per page key
  state: {},

  getState(key) {
    if (!this.state[key]) {
      this.state[key] = { search: '', sortKey: null, sortDir: 'asc', filters: {}, page: 1, limit: 50 };
    }
    if (this.state[key].page == null) this.state[key].page = 1;
    if (this.state[key].limit == null) this.state[key].limit = 50;
    return this.state[key];
  },

  /**
   * Build toolbar HTML: search + optional filter selects + result count
   * @param {string} pageKey
   * @param {object} opts - { searchPlaceholder, filters: [{key, label, options:[{v,l}]}], total, shown }
   */
  toolbar(pageKey, opts = {}) {
    const st = this.getState(pageKey);
    const filtersHtml = (opts.filters || []).map(f => {
      const cur = st.filters[f.key] || '';
      return `
        <select data-filter-key="${f.key}" onchange="TableUI.setFilter('${pageKey}','${f.key}',this.value)"
          class="text-sm border border-gray-300 rounded-lg px-2 py-1.5 bg-white min-w-[120px]">
          <option value="">${f.label}: Semua</option>
          ${(f.options || []).map(o => `<option value="${Utils.escapeHtml(String(o.v))}" ${String(cur) === String(o.v) ? 'selected' : ''}>${Utils.escapeHtml(o.l)}</option>`).join('')}
        </select>`;
    }).join('');

    return `
      <div class="px-5 py-3 border-b bg-gray-50 flex flex-wrap items-center gap-3">
        <div class="relative flex-1 min-w-[180px] max-w-xs">
          <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm"></i>
          <input type="text" id="search-${pageKey}" value="${Utils.escapeHtml(st.search)}"
            placeholder="${opts.searchPlaceholder || 'Cari data...'}"
            oninput="TableUI.setSearch('${pageKey}', this.value)"
            class="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500">
        </div>
        ${filtersHtml}
        <span class="text-xs text-gray-500 ml-auto" id="count-${pageKey}">
          ${opts.shown != null ? `Menampilkan ${opts.shown} dari ${opts.total}` : ''}
        </span>
      </div>`;
  },

  setSearch(pageKey, val) {
    const st = this.getState(pageKey);
    st.search = val;
    st.page = 1;
    // Debounce refresh
    clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(() => this.refresh(pageKey), 300);
  },

  setFilter(pageKey, key, val) {
    const st = this.getState(pageKey);
    st.filters[key] = val;
    st.page = 1;
    this.refresh(pageKey);
  },

  setPage(pageKey, page) {
    const st = this.getState(pageKey);
    st.page = Math.max(1, parseInt(page, 10) || 1);
    this.refresh(pageKey);
  },

  setSort(pageKey, sortKey) {
    const st = this.getState(pageKey);
    if (st.sortKey === sortKey) {
      st.sortDir = st.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      st.sortKey = sortKey;
      st.sortDir = 'asc';
    }
    this.refresh(pageKey);
  },

  refresh(pageKey) {
    // Re-navigate to current page to re-render with new state
    if (typeof App !== 'undefined' && App.currentPage) {
      App.navigate(App.currentPage);
    }
  },

  /**
   * Apply search + filters + sort to array of items
   * @param {string} pageKey
   * @param {Array} items
   * @param {Array} searchKeys - field names to search in
   * @param {Array} filterKeys - [{key, getValue?: fn}] or just string keys
   */
  process(pageKey, items, searchKeys = [], filterDefs = []) {
    const st = this.getState(pageKey);
    let result = [...items];

    // Filters
    Object.entries(st.filters).forEach(([fkey, fval]) => {
      if (!fval) return;
      const def = filterDefs.find(d => d.key === fkey);
      result = result.filter(item => {
        const val = def && def.getValue ? def.getValue(item) : item[fkey];
        return String(val ?? '') === String(fval);
      });
    });

    // Search
    const q = (st.search || '').trim().toLowerCase();
    if (q && searchKeys.length) {
      result = result.filter(item =>
        searchKeys.some(k => {
          const v = item[k];
          return v != null && String(v).toLowerCase().includes(q);
        })
      );
    }

    // Sort
    if (st.sortKey) {
      const key = st.sortKey;
      const dir = st.sortDir === 'asc' ? 1 : -1;
      result.sort((a, b) => {
        let va = a[key], vb = b[key];
        // numeric
        if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
        // date-like
        if (key.toLowerCase().includes('tgl') || key.toLowerCase().includes('tanggal') || key === 'tanggal') {
          va = va ? new Date(va).getTime() : 0;
          vb = vb ? new Date(vb).getTime() : 0;
          return (va - vb) * dir;
        }
        va = String(va ?? '').toLowerCase();
        vb = String(vb ?? '').toLowerCase();
        return va < vb ? -dir : va > vb ? dir : 0;
      });
    }

    return result;
  },


  /**
   * Pagination controls HTML
   */
  pager(pageKey, page, totalPages, total) {
    if (totalPages <= 1 && total <= 50) {
      return `<div class="px-5 py-2 border-t bg-gray-50 text-xs text-gray-500">Total ${total} data</div>`;
    }
    const pages = [];
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, page + 2);
    for (let i = start; i <= end; i++) pages.push(i);
    return `
      <div class="px-5 py-3 border-t bg-gray-50 flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs text-gray-500">Halaman ${page} dari ${totalPages} · Total ${total.toLocaleString('id-ID')} data</span>
        <div class="flex items-center gap-1">
          <button type="button" class="px-2.5 py-1 text-xs border rounded-lg bg-white hover:bg-gray-100 disabled:opacity-40"
            ${page <= 1 ? 'disabled' : ''} onclick="TableUI.setPage('${pageKey}', ${page - 1})">
            <i class="fas fa-chevron-left"></i>
          </button>
          ${pages.map(p => `
            <button type="button" class="px-2.5 py-1 text-xs border rounded-lg ${p === page ? 'bg-primary-600 text-white border-primary-600' : 'bg-white hover:bg-gray-100'}"
              onclick="TableUI.setPage('${pageKey}', ${p})">${p}</button>
          `).join('')}
          <button type="button" class="px-2.5 py-1 text-xs border rounded-lg bg-white hover:bg-gray-100 disabled:opacity-40"
            ${page >= totalPages ? 'disabled' : ''} onclick="TableUI.setPage('${pageKey}', ${page + 1})">
            <i class="fas fa-chevron-right"></i>
          </button>
        </div>
      </div>`;
  },

  /**
   * Sortable column header
   */
  th(pageKey, key, label, extraClass = '') {
    const st = this.getState(pageKey);
    const active = st.sortKey === key;
    const icon = active
      ? (st.sortDir === 'asc' ? 'fa-sort-up' : 'fa-sort-down')
      : 'fa-sort';
    const color = active ? 'text-primary-600' : 'text-gray-400';
    return `<th class="cursor-pointer select-none hover:bg-gray-100 ${extraClass}"
      onclick="TableUI.setSort('${pageKey}','${key}')">
      <span class="inline-flex items-center gap-1">${label}
        <i class="fas ${icon} ${color} text-xs"></i>
      </span>
    </th>`;
  }
};
