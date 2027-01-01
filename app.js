/* СтройМаркет — Единый компактный app.js (Роли, Поставщики, Каталог, Корзина с датой, Make.com) */
(function () {
  'use strict';

  const DEFAULT_CFG = {
    catalogCsv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ0M_V0F8k1_zZ8R8r1W4H2sZ_x3V5N6m7L8p9Q0w1E2r3T4y5U6i7O8p9/pub?gid=2096435079&single=true&output=csv',
    objectsCsv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ0M_V0F8k1_zZ8R8r1W4H2sZ_x3V5N6m7L8p9Q0w1E2r3T4y5U6i7O8p9/pub?gid=101116422&single=true&output=csv',
    ordersCsv: '',
    suppliersCsv: '',
    webhookUrl: '',
    pinSupply: '1111',
    pinDirector: '2222'
  };

  const CAT_STYLES = [
    { icon: '🏠', bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.35)', accent: '#fca5a5' },
    { icon: '🧱', bg: 'rgba(249,115,22,0.12)', border: 'rgba(249,115,22,0.35)', accent: '#fdba74' },
    { icon: '🪣', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.35)', accent: '#fcd34d' },
    { icon: '🧶', bg: 'rgba(234,179,8,0.12)', border: 'rgba(234,179,8,0.35)', accent: '#fde047' },
    { icon: '🪵', bg: 'rgba(132,204,22,0.12)', border: 'rgba(132,204,22,0.35)', accent: '#bef264' },
    { icon: '⚙️', bg: 'rgba(148,163,184,0.12)', border: 'rgba(148,163,184,0.35)', accent: '#cbd5e1' },
    { icon: '⚡', bg: 'rgba(59,130,246,0.12)', border: 'rgba(59,130,246,0.35)', accent: '#93c5fd' },
    { icon: '🚰', bg: 'rgba(6,182,212,0.12)', border: 'rgba(6,182,212,0.35)', accent: '#67e8f9' },
    { icon: '🌀', bg: 'rgba(20,184,166,0.12)', border: 'rgba(20,184,166,0.35)', accent: '#5eead4' },
    { icon: '🎨', bg: 'rgba(168,85,247,0.12)', border: 'rgba(168,85,247,0.35)', accent: '#d8b4fe' },
    { icon: '🔲', bg: 'rgba(236,72,153,0.12)', border: 'rgba(236,72,153,0.35)', accent: '#f9a8d4' },
    { icon: '🚪', bg: 'rgba(244,63,94,0.12)', border: 'rgba(244,63,94,0.35)', accent: '#fda4af' },
    { icon: '🪟', bg: 'rgba(14,165,233,0.12)', border: 'rgba(14,165,233,0.35)', accent: '#7dd3fc' },
    { icon: '🛠️', bg: 'rgba(99,102,241,0.12)', border: 'rgba(99,102,241,0.35)', accent: '#a5b4fc' },
    { icon: '🔩', bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.35)', accent: '#6ee7b7' },
    { icon: '🧤', bg: 'rgba(217,70,239,0.12)', border: 'rgba(217,70,239,0.35)', accent: '#f0abfc' }
  ];

  const state = {
    cfg: loadJson('sm_cfg', DEFAULT_CFG),
    role: localStorage.getItem('sm_role') || 'worker',
    pendingRole: null,
    objects: loadJson('sm_objects', []),
    activeObjId: localStorage.getItem('sm_active_obj') || '',
    catalog: loadJson('sm_catalog', []),
    suppliers: loadJson('sm_suppliers', []),
    orders: loadJson('sm_orders', []),
    cart: loadJson('sm_cart', []),
    cartDate: '',
    activeTab: 'menu',
    selectedCat: '',
    selectedSub: '',
    searchQuery: '',
    orderFilter: 'all',
    supplierSearch: '',
    qtyDrafts: {}
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(fallback));
    } catch (e) {
      return JSON.parse(JSON.stringify(fallback));
    }
  }

  function saveState() {
    try {
      localStorage.setItem('sm_cfg', JSON.stringify(state.cfg));
      localStorage.setItem('sm_role', state.role);
      localStorage.setItem('sm_objects', JSON.stringify(state.objects));
      localStorage.setItem('sm_active_obj', state.activeObjId || '');
      localStorage.setItem('sm_catalog', JSON.stringify(state.catalog));
      localStorage.setItem('sm_suppliers', JSON.stringify(state.suppliers));
      localStorage.setItem('sm_orders', JSON.stringify(state.orders));
      localStorage.setItem('sm_cart', JSON.stringify(state.cart));
    } catch (e) {}
  }

  function $(id) {
    return document.getElementById(id);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg) {
    let el = $('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function todayStr(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function fmtDate(iso) {
    if (!iso) return '';
    const p = iso.split('-');
    return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : iso;
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    const s = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const next = s[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(cell.trim());
          cell = '';
        } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
          if (ch === '\r') i++;
          row.push(cell.trim());
          if (row.some(x => x !== '')) rows.push(row);
          row = [];
          cell = '';
        } else {
          cell += ch;
        }
      }
    }
    if (cell.length || row.length) {
      row.push(cell.trim());
      if (row.some(x => x !== '')) rows.push(row);
    }
    return rows;
  }

  async function syncAll(silent) {
    const pill = $('syncPill');
    if (pill) pill.textContent = '⏳ Синхр...';
    let okCount = 0;

    if (state.cfg.catalogCsv) {
      try {
        const res = await fetch(state.cfg.catalogCsv + (state.cfg.catalogCsv.includes('?') ? '&' : '?') + '_t=' + Date.now());
        if (res.ok) {
          const rows = parseCsv(await res.text());
          if (rows.length > 1) {
            const list = [];
            for (let i = 1; i < rows.length; i++) {
              const r = rows[i];
              if (!r[1] && !r[3]) continue;
              list.push({
                id: r[0] || ('PRD-' + i),
                category: r[1] || 'Прочее',
                subcategory: r[2] || '',
                name: r[3] || r[1] || 'Позиция',
                unit: r[4] || 'шт.',
                supplier: r[5] || '',
                price: r[6] || ''
              });
            }
            if (list.length) {
              state.catalog = list;
              okCount++;
            }
          }
        }
      } catch (e) {}
    }

    if (state.cfg.objectsCsv) {
      try {
        const res = await fetch(state.cfg.objectsCsv + (state.cfg.objectsCsv.includes('?') ? '&' : '?') + '_t=' + Date.now());
        if (res.ok) {
          const rows = parseCsv(await res.text());
          if (rows.length > 0) {
            const startIdx = (rows[0][0] || '').toLowerCase().includes('id') || (rows[0][1] || '').toLowerCase().includes('объект') ? 1 : 0;
            const remoteIds = new Set();
            const merged = [];
            for (let i = startIdx; i < rows.length; i++) {
              const r = rows[i];
              const name = r[1] || r[0];
              if (!name) continue;
              const id = r[0] && r[1] ? r[0] : ('OBJ-' + i);
              const statusRaw = (r[3] || '').toLowerCase();
              if (statusRaw.includes('архив') || statusRaw.includes('закрыт')) continue;
              remoteIds.add(id);
              merged.push({
                id,
                name,
                foreman: r[2] || '',
                archived: false
              });
            }
            const now = Date.now();
            state.objects.forEach(localObj => {
              if (!remoteIds.has(localObj.id) && localObj.createdAt && (now - localObj.createdAt < 5 * 60 * 1000)) {
                merged.push(localObj);
              }
            });
            state.objects = merged;
            if (state.activeObjId && !state.objects.some(o => o.id === state.activeObjId)) {
              state.activeObjId = '';
            }
            okCount++;
          }
        }
      } catch (e) {}
    }

    if (state.cfg.ordersCsv) {
      try {
        const res = await fetch(state.cfg.ordersCsv + (state.cfg.ordersCsv.includes('?') ? '&' : '?') + '_t=' + Date.now());
        if (res.ok) {
          const rows = parseCsv(await res.text());
          if (rows.length > 1) {
            const remoteOrders = [];
            for (let i = 1; i < rows.length; i++) {
              const r = rows[i];
              if (!r[0] && !r[3]) continue;
              const localMatch = state.orders.find(o => o.id === r[0]);
              remoteOrders.push({
                id: r[0] || ('ORD-' + i),
                createdAt: r[1] || '',
                objectId: r[2] || '',
                objectName: r[3] || '',
                foreman: r[4] || '',
                deliveryDate: r[5] || '',
                itemsText: r[6] || '',
                note: r[7] || '',
                status: localMatch ? localMatch.status : (r[8] || 'new')
              });
            }
            if (remoteOrders.length) {
              state.orders = remoteOrders;
              okCount++;
            }
          }
        }
      } catch (e) {}
    }

    if (state.cfg.suppliersCsv) {
      try {
        const res = await fetch(state.cfg.suppliersCsv + (state.cfg.suppliersCsv.includes('?') ? '&' : '?') + '_t=' + Date.now());
        if (res.ok) {
          const rows = parseCsv(await res.text());
          if (rows.length > 1) {
            const supList = [];
            for (let i = 1; i < rows.length; i++) {
              const r = rows[i];
              if (!r[0] && !r[1]) continue;
              supList.push({
                id: 'SUP-' + i,
                category: r[0] || '',
                name: r[1] || r[0] || 'Поставщик',
                manager: r[2] || '',
                phone: r[3] || '',
                telegram: r[4] || '',
                viber: r[5] || '',
                note: r[6] || ''
              });
            }
            if (supList.length) {
              state.suppliers = supList;
              okCount++;
            }
          }
        }
      } catch (e) {}
    }

    saveState();
    renderAll();
    if (pill) {
      pill.textContent = okCount > 0 ? `✅ ${state.catalog.length} поз.` : `⚠️ ${state.catalog.length} поз.`;
      pill.classList.toggle('warn', okCount === 0 && state.catalog.length === 0);
    }
    if (!silent) toast('База обновлена');
  }

  function applyRoleLayout() {
    const isWorker = state.role === 'worker';
    const isSupply = state.role === 'supply';
    const isDirector = state.role === 'director';

    const roleBtn = $('roleSwitcherBtn');
    if (roleBtn) {
      roleBtn.textContent = isDirector ? '👔 Директор ▾' : (isSupply ? '🚚 Снабженец ▾' : '👷 Ответственный ▾');
    }

    document.querySelectorAll('.nav-btn').forEach(btn => {
      const tab = btn.getAttribute('data-tab') || '';
      if (isWorker && (tab === 'orders' || tab === 'suppliers' || tab === 'archive')) {
        btn.style.display = 'none';
      } else if (isSupply && tab === 'archive') {
        btn.style.display = 'none';
      } else {
        btn.style.display = 'flex';
      }
    });

    const ordersNav = $('nav-orders');
    if (ordersNav) ordersNav.style.display = isWorker ? 'none' : 'flex';
    const supNav = $('nav-suppliers');
    if (supNav) supNav.style.display = isWorker ? 'none' : 'flex';

    const filterRow = $('orderStatusFilters');
    if (filterRow) filterRow.style.display = isWorker ? 'none' : 'flex';

    if (isWorker && (state.activeTab === 'orders' || state.activeTab === 'suppliers' || state.activeTab === 'archive')) {
      state.activeTab = 'menu';
    }
  }

  function updateStatusBar() {
    const st = $('statusText');
    const act = $('statusActionBtn');
    const obj = state.objects.find(o => o.id === state.activeObjId);
    if (st) {
      if (obj) {
        st.textContent = `🏗️ ${obj.name}`;
        st.className = 'status-text active-obj';
      } else {
        st.textContent = '⚠️ Объект не выбран';
        st.className = 'status-text browse';
      }
    }
    if (act) {
      act.textContent = obj ? 'Сменить' : 'Выбрать';
    }
  }

  function updateCartBadge() {
    const badge = $('cartBadge');
    if (!badge) return;
    const count = state.cart.length;
    badge.textContent = String(count);
    badge.style.display = count > 0 ? 'flex' : 'none';
  }

  function switchTab(tab) {
    if (state.role === 'worker' && (tab === 'orders' || tab === 'suppliers' || tab === 'archive')) {
      tab = 'menu';
    }
    state.activeTab = tab;
    document.querySelectorAll('.section').forEach(sec => sec.classList.remove('active'));
    const target = $('sec-' + tab);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });
    renderAll();
  }

  function openModal(id) {
    const m = $(id);
    if (m) m.classList.add('open');
  }

  function closeModal(id) {
    const m = $(id);
    if (m) m.classList.remove('open');
  }

  function closeModalOnBg(e, id) {
    if (e && e.target && e.target.id === id) closeModal(id);
  }

  function openRoleModal() {
    state.pendingRole = null;
    const pinBlock = $('rolePinBlock');
    const pinInput = $('rolePinInput');
    if (pinBlock) pinBlock.style.display = 'none';
    if (pinInput) pinInput.value = '';
    openModal('roleModal');
  }

  function selectRoleAttempt(roleKey) {
    const r = String(roleKey || '').toLowerCase();
    const isWorkerTarget = !r || r === 'worker' || r === 'foreman' || r === 'prorab' || r === 'responsible' || r === 'user';
    if (isWorkerTarget) {
      state.role = 'worker';
      state.pendingRole = null;
      const pinBlock = $('rolePinBlock');
      const pinInput = $('rolePinInput');
      if (pinBlock) pinBlock.style.display = 'none';
      if (pinInput) pinInput.value = '';
      saveState();
      closeModal('roleModal');
      applyRoleLayout();
      switchTab('menu');
      toast('Режим: 👷 Ответственный');
      return;
    }

    state.pendingRole = r === 'director' ? 'director' : 'supply';
    const pinBlock = $('rolePinBlock');
    const pinTitle = $('rolePinTitle');
    const pinInput = $('rolePinInput');
    if (pinTitle) {
      pinTitle.textContent = state.pendingRole === 'director' ? 'Введите PIN-код Директора' : 'Введите PIN-код Снабженца';
    }
    if (pinInput) pinInput.value = '';
    if (pinBlock) pinBlock.style.display = 'block';
  }

  function confirmRolePin() {
    const pinInput = $('rolePinInput');
    const val = (pinInput ? pinInput.value : '').trim();
    const expected = state.pendingRole === 'director' ? (state.cfg.pinDirector || '2222') : (state.cfg.pinSupply || '1111');
    if (val !== expected) {
      toast('❌ Неверный PIN-код');
      return;
    }
    state.role = state.pendingRole;
    state.pendingRole = null;
    saveState();
    closeModal('roleModal');
    applyRoleLayout();
    switchTab(state.role === 'supply' ? 'orders' : 'menu');
    toast(state.role === 'director' ? 'Режим: 👔 Директор' : 'Режим: 🚚 Снабженец');
  }

  function renderObjects() {
    const box = $('objectsList');
    if (!box) return;
    const activeObjs = state.objects.filter(o => !o.archived);
    if (!activeObjs.length) {
      box.innerHTML = '<div class="empty-state">Нет активных объектов. Нажмите «＋ Новый объект» выше.</div>';
      return;
    }
    box.innerHTML = activeObjs.map(o => {
      const sel = o.id === state.activeObjId;
      return `
        <div class="obj-card ${sel ? 'selected' : ''}" onclick="openObjectCard('${esc(o.id)}')">
          <div class="obj-card-top">
            <div class="obj-name">🏗️ ${esc(o.name)}</div>
            ${sel ? '<span class="obj-badge-active">Активен</span>' : ''}
          </div>
          <div class="obj-foreman">Ответственный: ${esc(o.foreman || 'Не указан')}</div>
        </div>
      `;
    }).join('');
  }

  function openObjectCard(objId) {
    const obj = state.objects.find(o => o.id === objId);
    if (!obj) return;
    const title = $('objCardTitle');
    const body = $('objCardBody');
    if (title) title.textContent = obj.name;
    const objOrders = state.orders.filter(ord => ord.objectId === obj.id || ord.objectName === obj.name);
    const histHtml = objOrders.length
      ? objOrders.map(ord => `
          <div class="hist-card">
            <div style="font-size:12px;font-weight:800;color:#fdba74;">${esc(ord.createdAt || '')} ${ord.deliveryDate ? '• Поставка: ' + esc(fmtDate(ord.deliveryDate)) : ''}</div>
            <div style="font-size:13px;margin-top:4px;white-space:pre-line;">${esc(ord.itemsText)}</div>
          </div>
        `).join('')
      : '<div class="empty-state" style="padding:18px;">По этому объекту заявок пока нет</div>';

    if (body) {
      body.innerHTML = `
        <div style="font-size:13px;color:var(--muted);margin-bottom:12px;">Ответственный: <strong style="color:var(--text);">${esc(obj.foreman || 'Не указан')}</strong></div>
        <button class="btn-primary" style="margin-bottom:10px;" onclick="selectObjectForBuy('${esc(obj.id)}')">🧱 Выбрать для закупки материалов</button>
        ${state.role === 'director' ? `<button class="btn-danger-outline" style="margin-bottom:14px;" onclick="archiveObject('${esc(obj.id)}')">🗄️ Закрыть объект и в архив</button>` : ''}
        <div style="font-size:13px;font-weight:800;margin-bottom:8px;">История заказов по объекту (${objOrders.length}):</div>
        ${histHtml}
      `;
    }
    openModal('objCardModal');
  }

  function selectObjectForBuy(objId) {
    state.activeObjId = objId;
    state.selectedCat = '';
    state.selectedSub = '';
    state.searchQuery = '';
    saveState();
    closeModal('objCardModal');
    switchTab('catalog');
    toast('Объект выбран для закупки');
  }

  function archiveObject(objId) {
    const obj = state.objects.find(o => o.id === objId);
    if (!obj) return;
    obj.archived = true;
    if (state.activeObjId === objId) state.activeObjId = '';
    saveState();
    closeModal('objCardModal');
    renderAll();
    toast('Объект перенесён в архив');
  }

  function openNewObjModal() {
    const n = $('newObjName');
    const f = $('newObjForeman');
    if (n) { n.value = ''; n.removeAttribute('placeholder'); }
    if (f) { f.value = ''; f.removeAttribute('placeholder'); }
    openModal('newObjModal');
  }

  function createNewObject(goCatalog) {
    const name = ($('newObjName')?.value || '').trim();
    const foreman = ($('newObjForeman')?.value || '').trim();
    if (!name) {
      toast('Введите название или адрес объекта');
      return;
    }
    const newObj = {
      id: 'OBJ-' + Date.now(),
      name,
      foreman,
      archived: false,
      createdAt: Date.now()
    };
    state.objects.unshift(newObj);
    state.activeObjId = newObj.id;
    state.selectedCat = '';
    state.selectedSub = '';
    saveState();
    closeModal('newObjModal');
    sendWebhook({
      event: 'new_object',
      objectId: newObj.id,
      objectName: newObj.name,
      foreman: newObj.foreman
    });
    if (goCatalog) {
      switchTab('catalog');
    } else {
      renderAll();
    }
    toast('Объект создан');
  }

  function getMatchingSuppliers(category, itemName) {
    if (!state.suppliers.length) return [];
    const catLow = String(category || '').toLowerCase();
    const nameLow = String(itemName || '').toLowerCase();
    return state.suppliers.filter(s => {
      const sc = String(s.category || '').toLowerCase();
      if (!sc) return false;
      return catLow.includes(sc) || sc.includes(catLow) || (nameLow && sc.includes(nameLow));
    });
  }

  function renderSuppliersBadgesHtml(suppliers, contextText) {
    if (state.role === 'worker' || !suppliers.length) return '';
    return `
      <div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--border);display:flex;flex-direction:column;gap:6px;">
        ${suppliers.map(s => {
          const telClean = String(s.phone || '').replace(/[^+\d]/g, '');
          const tgClean = String(s.telegram || '').replace(/^@/, '').trim();
          const tgUrl = tgClean ? (tgClean.startsWith('http') ? tgClean : `https://t.me/${tgClean}`) : '';
          const viberUrl = telClean ? `viber://chat?number=${encodeURIComponent(telClean)}` : '';
          return `
            <div style="background:rgba(15,23,42,0.75);border:1px solid var(--border);border-radius:9px;padding:7px 9px;font-size:12px;">
              <div style="font-weight:800;color:#fdba74;">🏢 ${esc(s.name)} ${s.manager ? '• 👤 ' + esc(s.manager) : ''}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;">
                ${telClean ? `<a href="tel:${esc(telClean)}" style="background:var(--card);border:1px solid var(--border);color:var(--text);padding:4px 8px;border-radius:7px;text-decoration:none;font-weight:700;">📞 ${esc(s.phone)}</a>` : ''}
                ${tgUrl ? `<a href="${esc(tgUrl)}" target="_blank" onclick="copyShareText('${esc(contextText)}')" style="background:rgba(14,165,233,0.18);border:1px solid rgba(14,165,233,0.45);color:#7dd3fc;padding:4px 8px;border-radius:7px;text-decoration:none;font-weight:700;">✈️ Telegram</a>` : ''}
                ${viberUrl ? `<a href="${esc(viberUrl)}" onclick="copyShareText('${esc(contextText)}')" style="background:rgba(168,85,247,0.18);border:1px solid rgba(168,85,247,0.45);color:#d8b4fe;padding:4px 8px;border-radius:7px;text-decoration:none;font-weight:700;">💬 Viber</a>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function copyShareText(text) {
    if (!text) return;
    try { navigator.clipboard.writeText(text); } catch (e) {}
    toast('Текст скопирован для мессенджера');
  }

  function renderCatalog() {
    const box = $('catalogContent');
    if (!box) return;
    const q = (state.searchQuery || '').trim().toLowerCase();

    if (q) {
      const found = state.catalog.filter(it =>
        it.name.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        it.subcategory.toLowerCase().includes(q)
      );
      if (!found.length) {
        box.innerHTML = '<div class="empty-state">Ничего не найдено по запросу</div>';
        return;
      }
      box.innerHTML = found.map(it => renderItemCard(it)).join('');
      return;
    }

    if (!state.selectedCat) {
      const catMap = new Map();
      state.catalog.forEach(it => {
        const c = it.category || 'Прочее';
        catMap.set(c, (catMap.get(c) || 0) + 1);
      });
      if (!catMap.has('Спецтехника и услуги')) catMap.set('Спецтехника и услуги', 1);

      const entries = Array.from(catMap.entries());
      if (!entries.length) {
        box.innerHTML = '<div class="empty-state">Каталог пуст. Нажмите «🔄 Синхр.» в шапке или проверьте ссылку CSV в ⚙️.</div>';
        return;
      }
      box.innerHTML = `<div class="cat-grid">${entries.map(([cat, cnt], idx) => {
        const st = CAT_STYLES[idx % CAT_STYLES.length];
        return `
          <div class="cat-card" style="--cat-bg:${st.bg};--cat-border:${st.border};--cat-accent:${st.accent};" onclick="openCategory('${esc(cat)}')">
            <div class="cat-card-icon">${st.icon}</div>
            <div class="cat-card-title">${esc(cat)}</div>
            <div class="cat-card-count">${cnt} поз.</div>
          </div>
        `;
      }).join('')}</div>`;
      return;
    }

    let html = `<button class="btn-secondary" style="margin-bottom:10px;" onclick="backToCategories()">← Все категории</button>`;
    const catLow = state.selectedCat.toLowerCase();

    if (window.StroySpecials) {
      if (catLow.includes('спецтех') || catLow.includes('вышк') || catLow.includes('услуг')) {
        html += window.StroySpecials.renderAerialLiftCard();
      }
      if (catLow.includes('двер')) {
        html += window.StroySpecials.renderDoorsCards();
      }
      if (catLow.includes('напол') || catLow.includes('плитк') || catLow.includes('линол')) {
        if (typeof window.StroySpecials.renderFlooringCards === 'function') {
          html += window.StroySpecials.renderFlooringCards();
        }
      }
    }

    const items = state.catalog.filter(it => it.category === state.selectedCat);
    const subs = Array.from(new Set(items.map(i => i.subcategory).filter(Boolean)));
    if (subs.length > 1) {
      html += `<div class="pill-row">
        <button class="pill ${!state.selectedSub ? 'active' : ''}" onclick="selectSubcat('')">Все (${items.length})</button>
        ${subs.map(s => `<button class="pill ${state.selectedSub === s ? 'active' : ''}" onclick="selectSubcat('${esc(s)}')">${esc(s)}</button>`).join('')}
      </div>`;
    }

    const filtered = state.selectedSub ? items.filter(i => i.subcategory === state.selectedSub) : items;
    html += filtered.map(it => renderItemCard(it)).join('');
    box.innerHTML = html;
  }

  function renderItemCard(it) {
    const draft = state.qtyDrafts[it.id] || 1;
    const inCartItem = state.cart.find(c => c.id === it.id);
    const sups = getMatchingSuppliers(it.category, it.name);
    const shareMsg = `Запрос цены/наличия: ${it.name} (${it.unit})`;
    return `
      <div class="item-card">
        <div>
          <div class="item-name">${esc(it.name)}</div>
          <div class="item-meta">${esc(it.category)}${it.subcategory ? ' • ' + esc(it.subcategory) : ''} • Ед.: ${esc(it.unit)}</div>
          ${renderSuppliersBadgesHtml(sups, shareMsg)}
        </div>
        <div class="item-controls">
          <div class="qty-box">
            <button class="qty-btn" onclick="stepDraftQty('${esc(it.id)}', -1)">−</button>
            <input class="qty-input" type="number" min="1" value="${draft}" onchange="setDraftQty('${esc(it.id)}', this.value)" />
            <button class="qty-btn" onclick="stepDraftQty('${esc(it.id)}', 1)">+</button>
          </div>
          <button class="add-btn ${inCartItem ? 'in-cart' : ''}" onclick="addToCart('${esc(it.id)}')">
            ${inCartItem ? `✓ В корзине (${inCartItem.qty})` : '+ В корзину'}
          </button>
        </div>
      </div>
    `;
  }

  function openCategory(cat) {
    state.selectedCat = cat;
    state.selectedSub = '';
    renderCatalog();
  }

  function backToCategories() {
    state.selectedCat = '';
    state.selectedSub = '';
    state.searchQuery = '';
    const inp = $('catalogSearch');
    if (inp) inp.value = '';
    renderCatalog();
  }

  function selectSubcat(sub) {
    state.selectedSub = sub;
    renderCatalog();
  }

  function onCatalogSearch(val) {
    state.searchQuery = val || '';
    renderCatalog();
  }

  function stepDraftQty(id, delta) {
    const cur = state.qtyDrafts[id] || 1;
    state.qtyDrafts[id] = Math.max(1, cur + delta);
    renderCatalog();
  }

  function setDraftQty(id, val) {
    const n = parseInt(val, 10);
    state.qtyDrafts[id] = isNaN(n) || n < 1 ? 1 : n;
  }

  function addToCart(id) {
    const it = state.catalog.find(x => x.id === id);
    if (!it) return;
    const qty = state.qtyDrafts[id] || 1;
    const existing = state.cart.find(c => c.id === id);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({
        id: it.id,
        name: it.name,
        category: it.category,
        unit: it.unit,
        qty,
        deliveryDate: state.cartDate || ''
      });
    }
    saveState();
    updateCartBadge();
    renderCatalog();
    toast(`Добавлено: ${it.name} (${qty} ${it.unit})`);
  }

  function addCustomItemToCart(itemObj) {
    state.cart.push({
      id: 'CUSTOM-' + Date.now() + '-' + Math.floor(Math.random() * 100),
      name: itemObj.name,
      category: itemObj.category || 'Спецзаказ',
      unit: itemObj.unit || 'шт.',
      qty: itemObj.qty || 1,
      deliveryDate: itemObj.deliveryDate || state.cartDate || ''
    });
    saveState();
    updateCartBadge();
    toast('Позиция добавлена в корзину');
  }

  function renderCart() {
    const box = $('cartContent');
    if (!box) return;
    if (!state.cart.length) {
      box.innerHTML = '<div class="empty-state">Корзина пуста. Добавьте материалы из каталога.</div>';
      return;
    }
    const t0 = todayStr(0);
    const t1 = todayStr(1);

    const itemsHtml = state.cart.map((c, idx) => `
      <div class="cart-row">
        <div class="cart-row-top">
          <div>
            <div class="cart-row-title">${esc(c.name)}</div>
            <div class="cart-row-sub">${esc(c.category)} • ${c.qty} ${esc(c.unit)}</div>
          </div>
          <button class="del-btn" onclick="removeCartItem(${idx})">✕</button>
        </div>
        <div class="cart-date-row">
          <span style="font-size:11px;color:var(--muted);">Дата:</span>
          <button class="date-chip ${c.deliveryDate === t0 ? 'active' : ''}" onclick="setCartItemDate(${idx}, '${t0}')">Сегодня</button>
          <button class="date-chip ${c.deliveryDate === t1 ? 'active' : ''}" onclick="setCartItemDate(${idx}, '${t1}')">Завтра</button>
          <input type="date" value="${esc(c.deliveryDate || '')}" onchange="setCartItemDate(${idx}, this.value)" style="background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:4px 8px;font-size:13px;color-scheme:dark;" />
        </div>
      </div>
    `).join('');

    box.innerHTML = `
      <div class="card-box">
        <div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:6px;">Общая дата поставки для всех позиций:</div>
        <div class="date-chip-row">
          <button class="date-chip ${state.cartDate === t0 ? 'active' : ''}" onclick="setGlobalCartDate('${t0}')">Сегодня (${fmtDate(t0)})</button>
          <button class="date-chip ${state.cartDate === t1 ? 'active' : ''}" onclick="setGlobalCartDate('${t1}')">Завтра (${fmtDate(t1)})</button>
          <input type="date" value="${esc(state.cartDate || '')}" onchange="setGlobalCartDate(this.value)" style="background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:9px;padding:6px 10px;font-size:14px;color-scheme:dark;" />
        </div>
      </div>
      ${itemsHtml}
      <div class="field">
        <label>Комментарий к заявке (необязательно)</label>
        <input id="cartNote" type="text" />
      </div>
      <button class="btn-primary" onclick="submitCartOrder()">🚀 Отправить заявку на объект</button>
    `;
  }

  function setGlobalCartDate(d) {
    state.cartDate = d;
    state.cart.forEach(c => { c.deliveryDate = d; });
    saveState();
    renderCart();
  }

  function setCartItemDate(idx, d) {
    if (state.cart[idx]) {
      state.cart[idx].deliveryDate = d;
      saveState();
      renderCart();
    }
  }

  function removeCartItem(idx) {
    state.cart.splice(idx, 1);
    saveState();
    updateCartBadge();
    renderCart();
  }

  async function submitCartOrder() {
    const obj = state.objects.find(o => o.id === state.activeObjId);
    if (!obj) {
      toast('⚠️ Сначала выберите объект в Меню!');
      switchTab('menu');
      return;
    }
    if (!state.cart.length) return;
    const note = ($('cartNote')?.value || '').trim();
    const lines = state.cart.map((c, i) => {
      const dPart = c.deliveryDate ? ` [на ${fmtDate(c.deliveryDate)}]` : '';
      return `${i + 1}. ${c.name} — ${c.qty} ${c.unit}${dPart}`;
    });
    const payload = {
      event: 'new_order',
      orderId: 'ORD-' + Date.now(),
      createdAt: new Date().toLocaleString('ru-RU'),
      objectId: obj.id,
      objectName: obj.name,
      foreman: obj.foreman || '',
      deliveryDate: state.cartDate || (state.cart[0] && state.cart[0].deliveryDate) || '',
      note,
      items: state.cart.slice(),
      itemsText: lines.join('\n'),
      status: 'new'
    };

    state.orders.unshift(payload);
    state.cart = [];
    saveState();
    updateCartBadge();
    await sendWebhook(payload);
    toast('✅ Заявка отправлена!');
    switchTab('menu');
  }

  async function sendDirectOrder(payload) {
    state.orders.unshift(payload);
    saveState();
    await sendWebhook(payload);
    toast('✅ Заявка отправлена!');
  }

  async function sendWebhook(data) {
    if (!state.cfg.webhookUrl) return;
    try {
      await fetch(state.cfg.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch (e) {}
  }

  function setOrderFilter(f) {
    state.orderFilter = f;
    document.querySelectorAll('#orderStatusFilters .pill').forEach(p => {
      p.classList.toggle('active', p.getAttribute('data-filter') === f);
    });
    renderOrders();
  }

  function renderOrders() {
    const box = $('ordersList');
    if (!box) return;
    let list = state.orders.slice();
    if (state.role !== 'worker' && state.orderFilter !== 'all') {
      list = list.filter(o => (o.status || 'new') === state.orderFilter);
    }
    if (!list.length) {
      box.innerHTML = '<div class="empty-state">Заявок пока нет</div>';
      return;
    }

    box.innerHTML = list.map(o => {
      const st = o.status || 'new';
      const stLabel = st === 'done' ? '✅ Доставлено' : (st === 'work' ? '🚚 В работе' : '🆕 Новая');
      const shareText = `Заявка на объект: ${o.objectName}${o.deliveryDate ? ' (поставка ' + fmtDate(o.deliveryDate) + ')' : ''}\n${o.itemsText}`;
      const matchedSups = state.suppliers.filter(s =>
        s.category && String(o.itemsText || '').toLowerCase().includes(String(s.category).toLowerCase())
      );
      const supsToShow = matchedSups.length ? matchedSups : state.suppliers.slice(0, 3);

      return `
        <div class="card-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <strong style="font-size:14px;">🏗️ ${esc(o.objectName || 'Объект')}</strong>
            ${state.role !== 'worker' ? `<span style="font-size:11px;font-weight:800;padding:3px 8px;border-radius:999px;background:var(--surface);border:1px solid var(--border);">${stLabel}</span>` : ''}
          </div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:6px;">
            ${esc(o.createdAt || '')} ${o.foreman ? '• Отв.: ' + esc(o.foreman) : ''} ${o.deliveryDate ? '• Поставка: ' + esc(fmtDate(o.deliveryDate)) : ''}
          </div>
          <div style="font-size:13px;white-space:pre-line;line-height:1.45;">${esc(o.itemsText)}</div>
          ${o.note ? `<div style="font-size:12px;color:#fdba74;margin-top:6px;">💬 ${esc(o.note)}</div>` : ''}
          ${state.role !== 'worker' ? `
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
              <button class="pill" onclick="sendOrderToSupplier('${esc(o.id)}', '${esc(shareText)}')">📋 Запрос поставщику (→ В работе)</button>
              ${st !== 'done' ? `<button class="pill" style="border-color:var(--green-bright);color:var(--green-bright);" onclick="markOrderDone('${esc(o.id)}')">✅ Закрыть (Доставлено)</button>` : ''}
            </div>
            ${renderSuppliersBadgesHtml(supsToShow, shareText)}
          ` : ''}
        </div>
      `;
    }).join('');
  }

  function sendOrderToSupplier(orderId, text) {
    const ord = state.orders.find(o => o.id === orderId);
    if (ord && (ord.status || 'new') === 'new') {
      ord.status = 'work';
      saveState();
      renderOrders();
    }
    copyShareText(text);
    toast('Запрос скопирован • Статус: В работе');
  }

  function markOrderDone(orderId) {
    const ord = state.orders.find(o => o.id === orderId);
    if (ord) {
      ord.status = 'done';
      saveState();
      renderOrders();
      toast('Заявка закрыта (Доставлено)');
    }
  }

  function renderSuppliers() {
    const box = $('suppliersList');
    if (!box) return;
    const q = (state.supplierSearch || '').toLowerCase();
    const list = state.suppliers.filter(s =>
      !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || s.manager.toLowerCase().includes(q)
    );
    if (!list.length) {
      box.innerHTML = '<div class="empty-state">Список поставщиков пуст. Добавьте CSV-ссылку листа «Поставщики» в настройках ⚙️.</div>';
      return;
    }
    box.innerHTML = list.map(s => `
      <div class="card-box">
        <div style="font-size:15px;font-weight:800;">🏢 ${esc(s.name)}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:3px;">Категория: ${esc(s.category || 'Общая')} ${s.manager ? '• Менеджер: ' + esc(s.manager) : ''}</div>
        ${renderSuppliersBadgesHtml([s], '')}
      </div>
    `).join('');
  }

  function onSupplierSearch(val) {
    state.supplierSearch = val || '';
    renderSuppliers();
  }

  function openSettingsModal() {
    if ($('cfgCatalogCsv')) $('cfgCatalogCsv').value = state.cfg.catalogCsv || '';
    if ($('cfgObjectsCsv')) $('cfgObjectsCsv').value = state.cfg.objectsCsv || '';
    if ($('cfgOrdersCsv')) $('cfgOrdersCsv').value = state.cfg.ordersCsv || '';
    if ($('cfgSuppliersCsv')) $('cfgSuppliersCsv').value = state.cfg.suppliersCsv || '';
    if ($('cfgWebhookUrl')) $('cfgWebhookUrl').value = state.cfg.webhookUrl || '';
    openModal('settingsModal');
  }

  function saveSettings() {
    if ($('cfgCatalogCsv')) state.cfg.catalogCsv = $('cfgCatalogCsv').value.trim();
    if ($('cfgObjectsCsv')) state.cfg.objectsCsv = $('cfgObjectsCsv').value.trim();
    if ($('cfgOrdersCsv')) state.cfg.ordersCsv = $('cfgOrdersCsv').value.trim();
    if ($('cfgSuppliersCsv')) state.cfg.suppliersCsv = $('cfgSuppliersCsv').value.trim();
    if ($('cfgWebhookUrl')) state.cfg.webhookUrl = $('cfgWebhookUrl').value.trim();
    saveState();
    closeModal('settingsModal');
    syncAll(false);
  }

  function renderAll() {
    applyRoleLayout();
    updateStatusBar();
    updateCartBadge();
    renderObjects();
    renderCatalog();
    renderCart();
    renderOrders();
    renderSuppliers();
  }

  window.StroyApp = {
    state,
    addCustomItemToCart,
    sendDirectOrder,
    toast
  };

  window.syncAll = syncAll;
  window.switchTab = switchTab;
  window.goHome = () => switchTab('menu');
  window.handleCatalogNavClick = () => {
    if (state.activeTab === 'catalog') backToCategories();
    else switchTab('catalog');
  };
  window.openRoleModal = openRoleModal;
  window.selectRoleAttempt = selectRoleAttempt;
  window.confirmRolePin = confirmRolePin;
  window.openModal = openModal;
  window.closeModal = closeModal;
  window.closeModalOnBg = closeModalOnBg;
  window.openNewObjModal = openNewObjModal;
  window.createNewObject = createNewObject;
  window.openObjectCard = openObjectCard;
  window.selectObjectForBuy = selectObjectForBuy;
  window.archiveObject = archiveObject;
  window.openCategory = openCategory;
  window.backToCategories = backToCategories;
  window.selectSubcat = selectSubcat;
  window.onCatalogSearch = onCatalogSearch;
  window.stepDraftQty = stepDraftQty;
  window.setDraftQty = setDraftQty;
  window.addToCart = addToCart;
  window.setGlobalCartDate = setGlobalCartDate;
  window.setCartItemDate = setCartItemDate;
  window.removeCartItem = removeCartItem;
  window.submitCartOrder = submitCartOrder;
  window.setOrderFilter = setOrderFilter;
  window.sendOrderToSupplier = sendOrderToSupplier;
  window.markOrderDone = markOrderDone;
  window.onSupplierSearch = onSupplierSearch;
  window.openSettingsModal = openSettingsModal;
  window.saveSettings = saveSettings;
  window.copyShareText = copyShareText;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      renderAll();
      syncAll(true);
    });
  } else {
    renderAll();
    syncAll(true);
  }
})();
