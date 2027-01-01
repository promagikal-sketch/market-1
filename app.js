// Stroymarket Mini App — app.js (v8)
(function () {
  'use strict';

  const DEFAULTS = {
    catalogUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=2096435079&single=true&output=csv',
    objectsUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=101116422&single=true&output=csv',
    ordersUrl: '',
    suppliersUrl: '',
    webhookUrl: 'https://hook.eu1.make.com/hf77qz3xvpmbvwb43u3xzy8bcf47nyrn',
    pinSupply: '1111',
    pinDirector: '2222'
  };

  const ROLE_META = {
    responsible: { label: '👷 Ответственный', short: '👷 Ответственный' },
    supply: { label: '🚚 Снабженец', short: '🚚 Снабженец' },
    director: { label: '👔 Директор', short: '👔 Директор' }
  };

  const CAT_STYLES = [
    { icon: '🏠', bg: 'rgba(249,115,22,0.12)', border: 'rgba(249,115,22,0.35)', accent: '#fb923c' },
    { icon: '🧱', bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.35)', accent: '#f87171' },
    { icon: '🪵', bg: 'rgba(217,119,6,0.12)', border: 'rgba(217,119,6,0.35)', accent: '#fbbf24' },
    { icon: '🎨', bg: 'rgba(168,85,247,0.12)', border: 'rgba(168,85,247,0.35)', accent: '#c084fc' },
    { icon: '⚡', bg: 'rgba(234,179,8,0.12)', border: 'rgba(234,179,8,0.35)', accent: '#facc15' },
    { icon: '🚰', bg: 'rgba(59,130,246,0.12)', border: 'rgba(59,130,246,0.35)', accent: '#60a5fa' },
    { icon: '🔩', bg: 'rgba(148,163,184,0.14)', border: 'rgba(148,163,184,0.35)', accent: '#cbd5e1' },
    { icon: '🧤', bg: 'rgba(34,197,94,0.12)', border: 'rgba(34,197,94,0.35)', accent: '#4ade80' },
    { icon: '🚪', bg: 'rgba(244,63,94,0.13)', border: 'rgba(244,63,94,0.38)', accent: '#fb7185' },
    { icon: '🏗️', bg: 'rgba(245,158,11,0.14)', border: 'rgba(245,158,11,0.4)', accent: '#fbbf24' }
  ];

  let state = {
    role: 'responsible',
    pendingRole: null,
    selectedObjectId: null,
    activeTab: 'objects',
    activeCategory: null,
    activeSubcategory: 'ALL',
    searchQuery: '',
    orderFilter: 'ALL',
    supplierSearch: '',
    supplierCatFilter: 'ALL',
    activeOrderForSupplier: null,
    objects: [],
    catalog: [],
    orders: [],
    suppliers: [],
    cart: [],
    cartDeliveryDate: 'Сегодня',
    cartCustomDate: '',
    qtyDrafts: {},
    settings: { ...DEFAULTS }
  };

  function loadStorage() {
    try {
      const savedSettings = JSON.parse(localStorage.getItem('sm_settings_v8') || 'null');
      if (savedSettings && typeof savedSettings === 'object') {
        state.settings = { ...DEFAULTS, ...savedSettings };
      }
      const savedRole = localStorage.getItem('sm_role_v8');
      if (savedRole && ROLE_META[savedRole]) state.role = savedRole;

      const savedObjId = localStorage.getItem('sm_selected_obj_v8');
      if (savedObjId) state.selectedObjectId = savedObjId;

      state.objects = JSON.parse(localStorage.getItem('sm_objects_v8') || '[]');
      state.catalog = JSON.parse(localStorage.getItem('sm_catalog_v8') || '[]');
      state.orders = JSON.parse(localStorage.getItem('sm_orders_v8') || '[]');
      state.suppliers = JSON.parse(localStorage.getItem('sm_suppliers_v8') || '[]');
      state.cart = JSON.parse(localStorage.getItem('sm_cart_v8') || '[]');
      state.cartDeliveryDate = localStorage.getItem('sm_cart_date_v8') || 'Сегодня';
      state.cartCustomDate = localStorage.getItem('sm_cart_custom_date_v8') || '';
    } catch (e) {
      console.warn('Storage read error', e);
    }
  }

  function saveStorage() {
    try {
      localStorage.setItem('sm_settings_v8', JSON.stringify(state.settings));
      localStorage.setItem('sm_role_v8', state.role);
      if (state.selectedObjectId) localStorage.setItem('sm_selected_obj_v8', state.selectedObjectId);
      else localStorage.removeItem('sm_selected_obj_v8');
      localStorage.setItem('sm_objects_v8', JSON.stringify(state.objects));
      localStorage.setItem('sm_catalog_v8', JSON.stringify(state.catalog));
      localStorage.setItem('sm_orders_v8', JSON.stringify(state.orders));
      localStorage.setItem('sm_suppliers_v8', JSON.stringify(state.suppliers));
      localStorage.setItem('sm_cart_v8', JSON.stringify(state.cart));
      localStorage.setItem('sm_cart_date_v8', state.cartDeliveryDate);
      localStorage.setItem('sm_cart_custom_date_v8', state.cartCustomDate);
    } catch (e) {
      console.warn('Storage save error', e);
    }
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

  function showToast(msg) {
    let el = $('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function todayISO(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  function formatDateLabel(val) {
    if (!val) return 'Сегодня';
    if (val === 'Сегодня' || val === 'Завтра') return val;
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      const [y, m, d] = val.split('-');
      return `${d}.${m}.${y}`;
    }
    return val;
  }

  // CSV Parser
  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(cur.trim());
          cur = '';
        } else if (ch === '\r' && next === '\n') {
          row.push(cur.trim());
          rows.push(row);
          row = [];
          cur = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(cur.trim());
          rows.push(row);
          row = [];
          cur = '';
        } else {
          cur += ch;
        }
      }
    }
    if (cur.length > 0 || row.length > 0) {
      row.push(cur.trim());
      rows.push(row);
    }
    return rows.filter(r => r.some(cell => cell !== ''));
  }

  async function syncAllData(manual = false) {
    const pill = $('syncPill');
    if (pill) {
      pill.textContent = '⏳ Синхронизация...';
      pill.classList.remove('warn');
    }
    try {
      const cacheBust = `&_t=${Date.now()}`;
      const tasks = [];

      if (state.settings.catalogUrl) {
        tasks.push(
          fetch(state.settings.catalogUrl + cacheBust)
            .then(r => r.text())
            .then(txt => {
              const rows = parseCSV(txt);
              if (rows.length > 1) {
                const items = [];
                for (let i = 1; i < rows.length; i++) {
                  const r = rows[i];
                  const name = r[3] || '';
                  if (!name) continue;
                  items.push({
                    id: r[0] || `PRD-${i}`,
                    category: r[1] || 'Прочее',
                    subcategory: r[2] || 'Общее',
                    name: name,
                    unit: r[4] || 'шт.'
                  });
                }
                if (items.length > 0) state.catalog = items;
              }
            })
        );
      }

      if (state.settings.objectsUrl) {
        tasks.push(
          fetch(state.settings.objectsUrl + cacheBust)
            .then(r => r.text())
            .then(txt => {
              const rows = parseCSV(txt);
              if (rows.length >= 1) {
                const remoteObjs = [];
                const startIdx = rows[0] && /id|объект|адрес/i.test(rows[0].join(' ')) ? 1 : 0;
                for (let i = startIdx; i < rows.length; i++) {
                  const r = rows[i];
                  const name = r[1] || r[0] || '';
                  if (!name) continue;
                  const statusRaw = (r[3] || 'Активный').toLowerCase();
                  const archived = statusRaw.includes('архив') || statusRaw.includes('закрыт');
                  remoteObjs.push({
                    id: r[0] || `OBJ-${i}`,
                    name: name,
                    responsible: r[2] || 'Не указан',
                    archived: archived
                  });
                }
                // Preserve locally created objects less than 5 mins old
                const now = Date.now();
                const recentLocal = state.objects.filter(
                  o => o.createdAt && (now - o.createdAt < 5 * 60 * 1000) &&
                    !remoteObjs.some(ro => ro.id === o.id || ro.name.toLowerCase() === o.name.toLowerCase())
                );
                state.objects = [...recentLocal, ...remoteObjs];
                if (state.selectedObjectId && !state.objects.some(o => o.id === state.selectedObjectId && !o.archived)) {
                  state.selectedObjectId = null;
                }
              }
            })
        );
      }

      if (state.settings.ordersUrl) {
        tasks.push(
          fetch(state.settings.ordersUrl + cacheBust)
            .then(r => r.text())
            .then(txt => {
              const rows = parseCSV(txt);
              if (rows.length > 1) {
                const remoteOrders = [];
                for (let i = 1; i < rows.length; i++) {
                  const r = rows[i];
                  if (!r[0] && !r[3]) continue;
                  remoteOrders.push({
                    id: r[0] || `ORD-R-${i}`,
                    createdAt: r[1] || '',
                    objectId: r[2] || '',
                    objectName: r[3] || 'Объект',
                    responsible: r[4] || '',
                    deliveryDate: r[5] || '',
                    itemsText: r[6] || '',
                    note: r[7] || '',
                    status: normalizeOrderStatus(r[8] || 'Новая'),
                    items: []
                  });
                }
                const merged = [...state.orders];
                remoteOrders.forEach(ro => {
                  const idx = merged.findIndex(m => m.id === ro.id);
                  if (idx === -1) merged.push(ro);
                  else if (!merged[idx].localStatusOverride) merged[idx].status = ro.status;
                });
                state.orders = merged;
              }
            })
        );
      }

      if (state.settings.suppliersUrl) {
        tasks.push(
          fetch(state.settings.suppliersUrl + cacheBust)
            .then(r => r.text())
            .then(txt => {
              const rows = parseCSV(txt);
              if (rows.length > 1) {
                const list = [];
                for (let i = 1; i < rows.length; i++) {
                  const r = rows[i];
                  if (!r[0]) continue;
                  list.push({
                    id: `SUP-${i}`,
                    company: r[0] || '',
                    categories: r[1] || 'Все категории',
                    manager: r[2] || '',
                    phone: r[3] || '',
                    messenger: r[4] || '',
                    note: r[5] || ''
                  });
                }
                state.suppliers = list;
              }
            })
        );
      }

      await Promise.all(tasks);
      saveStorage();
      renderAll();
      if (pill) pill.textContent = `✅ ${state.catalog.length} поз.`;
      if (manual) showToast('Данные синхронизированы');
    } catch (err) {
      console.error('Sync error:', err);
      if (pill) {
        pill.textContent = `⚠️ ${state.catalog.length} поз.`;
        pill.classList.add('warn');
      }
      if (manual) showToast('Ошибка загрузки CSV, проверьте ссылки в ⚙️');
    }
  }

  function normalizeOrderStatus(s) {
    const low = String(s || '').toLowerCase();
    if (low.includes('работ') || low.includes('запрос')) return 'В работе';
    if (low.includes('достав') || low.includes('закрыт') || low.includes('выполн')) return 'Доставлено';
    return 'Новая';
  }

  // Role switching (Responsible never requires PIN!)
  function openRoleModal() {
    state.pendingRole = null;
    const pinBlock = $('rolePinBlock');
    const pinInput = $('rolePinInput');
    if (pinBlock) pinBlock.style.display = 'none';
    if (pinInput) pinInput.value = '';
    highlightRoleCards();
    const modal = $('roleModal');
    if (modal) modal.classList.add('open');
  }

  function highlightRoleCards() {
    ['responsible', 'supply', 'director'].forEach(r => {
      const card = $(`roleCard_${r}`) || document.querySelector(`[data-role="${r}"]`);
      if (card) {
        card.classList.toggle('selected', state.role === r);
      }
    });
  }

  function selectRoleAttempt(role) {
    if (!ROLE_META[role]) return;
    // Instant switch to Responsible without PIN from any role
    if (role === 'responsible') {
      state.pendingRole = null;
      const pinBlock = $('rolePinBlock');
      const pinInput = $('rolePinInput');
      if (pinBlock) pinBlock.style.display = 'none';
      if (pinInput) pinInput.value = '';
      applyRole('responsible');
      closeModal('roleModal');
      showToast('Режим: 👷 Ответственный');
      return;
    }

    if (state.role === role) {
      closeModal('roleModal');
      return;
    }

    state.pendingRole = role;
    const pinBlock = $('rolePinBlock');
    const pinLabel = $('rolePinLabel');
    const pinInput = $('rolePinInput');
    if (pinLabel) {
      pinLabel.textContent = `Введите PIN-код для роли «${ROLE_META[role].label}»:`;
    }
    if (pinBlock) pinBlock.style.display = 'block';
    if (pinInput) {
      pinInput.value = '';
      setTimeout(() => pinInput.focus(), 120);
    }
  }

  function confirmRolePin() {
    const role = state.pendingRole;
    if (!role) return;
    const pinInput = $('rolePinInput');
    const entered = (pinInput ? pinInput.value : '').trim();
    const expected = role === 'supply' ? state.settings.pinSupply : state.settings.pinDirector;
    if (entered !== String(expected)) {
      showToast('❌ Неверный PIN-код');
      if (pinInput) {
        pinInput.value = '';
        pinInput.focus();
      }
      return;
    }
    state.pendingRole = null;
    if (pinInput) pinInput.value = '';
    const pinBlock = $('rolePinBlock');
    if (pinBlock) pinBlock.style.display = 'none';
    applyRole(role);
    closeModal('roleModal');
    showToast(`Включён режим: ${ROLE_META[role].label}`);
  }

  function applyRole(role) {
    state.role = role;
    saveStorage();
    if (role === 'supply') {
      switchTab('orders');
    } else {
      switchTab('objects');
    }
    renderAll();
  }

  function updateTopBar() {
    const roleBtn = $('roleSwitcherBtn') || $('roleBtn');
    if (roleBtn) {
      roleBtn.textContent = `${ROLE_META[state.role].short} ▾`;
    }

    // Settings button always visible so user can configure links anytime
    const settingsBtn = $('settingsBtn');
    if (settingsBtn) {
      settingsBtn.style.display = 'flex';
    }

    // Suppliers tab visible for Supply & Director
    const supNav = $('navSuppliers') || document.querySelector('[data-tab="suppliers"]');
    if (supNav) {
      supNav.style.display = (state.role === 'supply' || state.role === 'director') ? 'flex' : 'none';
    }

    const statusText = $('statusText');
    const statusAction = $('statusAction');
    const activeObj = state.objects.find(o => o.id === state.selectedObjectId && !o.archived);

    if (statusText) {
      if (activeObj) {
        statusText.textContent = `🏗️ Объект: ${activeObj.name} (${activeObj.responsible})`;
        statusText.className = 'status-text active-obj';
      } else {
        statusText.textContent = '⚠️ Объект не выбран (режим просмотра)';
        statusText.className = 'status-text browse';
      }
    }
    if (statusAction) {
      statusAction.textContent = activeObj ? 'Сменить' : 'Выбрать';
    }
  }

  function updateCartBadge() {
    const badge = $('cartBadge');
    if (!badge) return;
    const total = state.cart.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    badge.textContent = total;
    badge.style.display = total > 0 ? 'flex' : 'none';
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.section').forEach(sec => sec.classList.remove('active'));
    const target = $(`sec_${tab}`) || $(`section-${tab}`) || $(tab);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-btn').forEach(btn => {
      const btnTab = btn.getAttribute('data-tab');
      btn.classList.toggle('active', btnTab === tab);
    });

    if (tab === 'objects') renderObjects();
    if (tab === 'catalog') renderCatalog();
    if (tab === 'cart') renderCart();
    if (tab === 'orders') renderOrders();
    if (tab === 'suppliers') renderSuppliers();
    if (tab === 'archive') renderArchive();
  }

  function handleCatalogNavClick() {
    if (state.activeTab === 'catalog' && state.activeCategory) {
      state.activeCategory = null;
      state.activeSubcategory = 'ALL';
      renderCatalog();
    } else {
      switchTab('catalog');
    }
  }

  function goHome() {
    state.activeCategory = null;
    state.activeSubcategory = 'ALL';
    if (state.role === 'supply') switchTab('orders');
    else switchTab('objects');
  }

  // Objects & Object Details Card
  function renderObjects() {
    const listEl = $('objectsList');
    if (!listEl) return;
    const activeObjs = state.objects.filter(o => !o.archived);
    if (activeObjs.length === 0) {
      listEl.innerHTML = `<div class="empty-state">Активных объектов пока нет.<br>Нажмите <b>«＋ Новый объект»</b> или обновите данные из таблицы.</div>`;
      return;
    }

    listEl.innerHTML = activeObjs.map(obj => {
      const isSelected = obj.id === state.selectedObjectId;
      const objOrdersCount = state.orders.filter(ord => ord.objectId === obj.id || ord.objectName === obj.name).length;
      return `
        <div class="obj-card ${isSelected ? 'selected' : ''}" onclick="openObjectDetails('${esc(obj.id)}')">
          <div class="obj-card-top">
            <div>
              <div class="obj-name">${esc(obj.name)}</div>
              <div class="obj-foreman">👷 Ответственный: <b>${esc(obj.responsible)}</b></div>
              <div class="obj-foreman" style="margin-top:3px;">📋 Заявок по объекту: <b>${objOrdersCount}</b></div>
            </div>
            ${isSelected ? '<span class="obj-badge-active">✓ Выбран</span>' : '<span style="color:var(--muted);font-size:18px;">›</span>'}
          </div>
        </div>
      `;
    }).join('');
  }

  function openObjectDetails(objId) {
    const obj = state.objects.find(o => o.id === objId);
    if (!obj) return;
    const body = $('objDetailBody');
    const title = $('objDetailTitle');
    if (title) title.textContent = obj.name;

    const objOrders = state.orders.filter(ord => ord.objectId === obj.id || ord.objectName === obj.name);
    const historyHtml = objOrders.length === 0
      ? `<div class="empty-state" style="padding:18px 12px;">На этот объект ещё не было заявок.</div>`
      : objOrders.map(ord => `
          <div class="hist-card">
            <div style="display:flex;justify-content:space-between;gap:8px;font-size:11px;color:var(--muted);margin-bottom:4px;">
              <span>${esc(ord.createdAt || '')} • Поставка: <b>${esc(formatDateLabel(ord.deliveryDate))}</b></span>
              <span>${esc(ord.status || 'Новая')}</span>
            </div>
            <div style="font-size:12px;line-height:1.4;white-space:pre-line;">${esc(ord.itemsText)}</div>
          </div>
        `).join('');

    const canArchive = state.role === 'director' || state.role === 'responsible';

    if (body) {
      body.innerHTML = `
        <div class="card-box" style="margin-bottom:12px;">
          <div style="font-size:13px;color:var(--muted);">Ответственный на объекте:</div>
          <div style="font-size:15px;font-weight:800;margin-top:2px;">👷 ${esc(obj.responsible)}</div>
        </div>
        <button class="btn-primary" style="margin-bottom:10px;" onclick="selectObjectForPurchase('${esc(obj.id)}')">🧱 Выбрать объект и перейти в каталог</button>
        ${canArchive ? `<button class="btn-danger-outline" style="margin-bottom:14px;" onclick="archiveObject('${esc(obj.id)}')">📦 Закрыть объект и отправить в архив</button>` : ''}
        <div style="font-size:13px;font-weight:800;margin-bottom:8px;color:var(--muted);">История уже заказанного (${objOrders.length}):</div>
        ${historyHtml}
      `;
    }

    const modal = $('objDetailModal');
    if (modal) modal.classList.add('open');
  }

  function selectObjectForPurchase(objId) {
    state.selectedObjectId = objId;
    state.activeCategory = null;
    state.activeSubcategory = 'ALL';
    saveStorage();
    closeModal('objDetailModal');
    updateTopBar();
    switchTab('catalog');
    showToast('Объект выбран для закупки');
  }

  function archiveObject(objId) {
    const obj = state.objects.find(o => o.id === objId);
    if (!obj) return;
    obj.archived = true;
    if (state.selectedObjectId === objId) state.selectedObjectId = null;
    saveStorage();
    closeModal('objDetailModal');
    updateTopBar();
    renderObjects();
    renderArchive();
    showToast('Объект перенесён в архив');
  }

  function restoreObject(objId) {
    const obj = state.objects.find(o => o.id === objId);
    if (!obj) return;
    obj.archived = false;
    saveStorage();
    renderArchive();
    renderObjects();
    showToast('Объект возвращён в работу');
  }

  function renderArchive() {
    const el = $('archiveList');
    if (!el) return;
    const archived = state.objects.filter(o => o.archived);
    if (archived.length === 0) {
      el.innerHTML = `<div class="empty-state">Архив закрытых объектов пуст.</div>`;
      return;
    }
    el.innerHTML = archived.map(obj => `
      <div class="obj-card">
        <div class="obj-card-top">
          <div>
            <div class="obj-name">${esc(obj.name)}</div>
            <div class="obj-foreman">👷 Ответственный: ${esc(obj.responsible)}</div>
          </div>
          <button class="status-action" onclick="restoreObject('${esc(obj.id)}')">Вернуть</button>
        </div>
      </div>
    `).join('');
  }

  function openNewObjModal() {
    const nameIn = $('newObjName');
    const respIn = $('newObjResponsible') || $('newObjForeman');
    if (nameIn) nameIn.value = '';
    if (respIn) respIn.value = '';
    const modal = $('newObjModal');
    if (modal) modal.classList.add('open');
  }

  async function createNewObject() {
    const nameIn = $('newObjName');
    const respIn = $('newObjResponsible') || $('newObjForeman');
    const name = (nameIn ? nameIn.value : '').trim();
    const responsible = (respIn ? respIn.value : '').trim() || 'Не указан';
    if (!name) {
      showToast('Введите адрес или название объекта');
      return;
    }

    const newObj = {
      id: `OBJ-${Date.now().toString().slice(-6)}`,
      name,
      responsible,
      archived: false,
      createdAt: Date.now()
    };

    state.objects.unshift(newObj);
    state.selectedObjectId = newObj.id;
    state.activeCategory = null;
    state.activeSubcategory = 'ALL';
    saveStorage();
    closeModal('newObjModal');
    updateTopBar();
    switchTab('catalog');
    showToast('Объект создан и выбран');

    if (state.settings.webhookUrl) {
      try {
        await fetch(state.settings.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'new_object',
            objectId: newObj.id,
            objectName: newObj.name,
            foreman: newObj.responsible,
            responsible: newObj.responsible
          })
        });
      } catch (e) {
        console.warn('Webhook new_object error', e);
      }
    }
  }

  // Catalog (identical for Responsible & Supply)
  function getAllCategories() {
    const map = new Map();
    state.catalog.forEach(item => {
      const c = item.category || 'Прочее';
      map.set(c, (map.get(c) || 0) + 1);
    });
    if (!map.has('🚪 Двери')) map.set('🚪 Двери', 2);
    if (!map.has('🏗️ Спецтехника')) map.set('🏗️ Спецтехника', 1);
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }

  function renderCatalog() {
    const container = $('catalogContent');
    const backBtn = $('catBackBtn');
    const titleEl = $('catalogTitle');
    if (!container) return;

    const q = (state.searchQuery || '').trim().toLowerCase();

    if (q.length > 0) {
      if (backBtn) backBtn.style.display = 'none';
      if (titleEl) titleEl.textContent = `Поиск: «${state.searchQuery}»`;
      const found = state.catalog.filter(it =>
        it.name.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        it.subcategory.toLowerCase().includes(q)
      );
      if (found.length === 0) {
        container.innerHTML = `<div class="empty-state">Ничего не найдено по запросу «${esc(state.searchQuery)}»</div>`;
        return;
      }
      container.innerHTML = found.slice(0, 80).map(renderProductCard).join('');
      return;
    }

    if (!state.activeCategory) {
      if (backBtn) backBtn.style.display = 'none';
      if (titleEl) titleEl.textContent = 'Категории материалов';
      const cats = getAllCategories();
      container.innerHTML = `
        <div class="cat-grid">
          ${cats.map((c, idx) => {
            const st = CAT_STYLES[idx % CAT_STYLES.length];
            const cleanTitle = c.name.replace(/^\d+\.\s*/, '');
            const iconMatch = c.name.match(/^([\u{1F300}-\u{1FAFF}])/u);
            const icon = iconMatch ? iconMatch[1] : st.icon;
            const textOnly = cleanTitle.replace(/^([\u{1F300}-\u{1FAFF}])\s*/u, '');
            return `
              <div class="cat-card" style="--cat-bg:${st.bg};--cat-border:${st.border};--cat-accent:${st.accent}" onclick="openCategory('${esc(c.name)}')">
                <div class="cat-card-icon">${icon}</div>
                <div class="cat-card-title">${esc(textOnly)}</div>
                <div class="cat-card-count">${c.count} поз.</div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      return;
    }

    if (backBtn) backBtn.style.display = 'inline-block';
    if (titleEl) titleEl.textContent = state.activeCategory;

    // Special categories from specials.js if available
    if (state.activeCategory.includes('Двери') && window.SpecialCatalog && typeof window.SpecialCatalog.renderDoors === 'function') {
      container.innerHTML = window.SpecialCatalog.renderDoors();
      return;
    }
    if (state.activeCategory.includes('Спецтехника') && window.SpecialCatalog && typeof window.SpecialCatalog.renderMachinery === 'function') {
      container.innerHTML = window.SpecialCatalog.renderMachinery();
      return;
    }

    const catItems = state.catalog.filter(it => it.category === state.activeCategory);
    const subs = ['ALL', ...Array.from(new Set(catItems.map(i => i.subcategory).filter(Boolean)))];
    const filtered = state.activeSubcategory === 'ALL'
      ? catItems
      : catItems.filter(i => i.subcategory === state.activeSubcategory);

    let extraCalcHtml = '';
    if (window.SpecialCatalog && typeof window.SpecialCatalog.getCategoryAddon === 'function') {
      extraCalcHtml = window.SpecialCatalog.getCategoryAddon(state.activeCategory) || '';
    }

    const pillsHtml = subs.length > 2 ? `
      <div class="pill-row">
        ${subs.map(s => `
          <button class="pill ${state.activeSubcategory === s ? 'active' : ''}" onclick="selectSubcategory('${esc(s)}')">
            ${s === 'ALL' ? 'Все' : esc(s)}
          </button>
        `).join('')}
      </div>
    ` : '';

    container.innerHTML = pillsHtml + extraCalcHtml + (
      filtered.length === 0
        ? `<div class="empty-state">В этой подкатегории пока нет позиций.</div>`
        : filtered.map(renderProductCard).join('')
    );
  }

  function renderProductCard(item) {
    const draftQty = state.qtyDrafts[item.id] || 1;
    const inCart = state.cart.find(c => c.id === item.id);
    const inCartQty = inCart ? inCart.qty : 0;
    return `
      <div class="item-card">
        <div>
          <div class="item-name">${esc(item.name)}</div>
          <div class="item-meta">${esc(item.subcategory)} • Ед. изм.: <b>${esc(item.unit)}</b></div>
        </div>
        <div class="item-controls">
          <div class="qty-box">
            <button class="qty-btn" onclick="changeDraftQty('${esc(item.id)}', -1)">−</button>
            <input class="qty-input" type="number" min="1" value="${draftQty}" onchange="setDraftQty('${esc(item.id)}', this.value)">
            <button class="qty-btn" onclick="changeDraftQty('${esc(item.id)}', 1)">+</button>
          </div>
          <button class="add-btn ${inCartQty > 0 ? 'in-cart' : ''}" onclick="addToCart('${esc(item.id)}')">
            ${inCartQty > 0 ? `✓ В корзине (${inCartQty})` : '+ В корзину'}
          </button>
        </div>
      </div>
    `;
  }

  function openCategory(catName) {
    state.activeCategory = catName;
    state.activeSubcategory = 'ALL';
    renderCatalog();
  }

  function backToCategories() {
    state.activeCategory = null;
    state.activeSubcategory = 'ALL';
    renderCatalog();
  }

  function selectSubcategory(sub) {
    state.activeSubcategory = sub;
    renderCatalog();
  }

  function onCatalogSearch(val) {
    state.searchQuery = val;
    renderCatalog();
  }

  function changeDraftQty(id, delta) {
    const cur = state.qtyDrafts[id] || 1;
    state.qtyDrafts[id] = Math.max(1, cur + delta);
    renderCatalog();
  }

  function setDraftQty(id, val) {
    const n = parseFloat(val);
    state.qtyDrafts[id] = (!isNaN(n) && n > 0) ? n : 1;
  }

  function addToCart(id) {
    const prod = state.catalog.find(p => p.id === id);
    if (!prod) return;
    const qtyToAdd = state.qtyDrafts[id] || 1;
    const existing = state.cart.find(c => c.id === id);
    if (existing) {
      existing.qty = Number(existing.qty) + Number(qtyToAdd);
    } else {
      state.cart.push({
        id: prod.id,
        category: prod.category,
        name: prod.name,
        unit: prod.unit,
        qty: qtyToAdd,
        deliveryDate: state.cartDeliveryDate || 'Сегодня'
      });
    }
    saveStorage();
    updateCartBadge();
    renderCatalog();
    showToast(`Добавлено: ${prod.name} (${qtyToAdd} ${prod.unit})`);
  }

  function addCustomItemToCart(customItem) {
    state.cart.push({
      id: customItem.id || `SPEC-${Date.now()}`,
      category: customItem.category || 'Спецзаказ',
      name: customItem.name,
      unit: customItem.unit || 'шт.',
      qty: Number(customItem.qty) || 1,
      deliveryDate: customItem.deliveryDate || state.cartDeliveryDate || 'Сегодня'
    });
    saveStorage();
    updateCartBadge();
    showToast(`Добавлено в корзину: ${customItem.name}`);
  }

  // Cart with per-item and global date picker
  function renderCart() {
    const listEl = $('cartList');
    const summaryEl = $('cartSummary');
    if (!listEl) return;

    if (state.cart.length === 0) {
      listEl.innerHTML = `<div class="empty-state">Корзина пуста.<br>Выберите материалы, двери или автовышку в каталоге.</div>`;
      if (summaryEl) summaryEl.style.display = 'none';
      return;
    }

    if (summaryEl) summaryEl.style.display = 'block';

    listEl.innerHTML = state.cart.map((item, idx) => {
      const d = item.deliveryDate || 'Сегодня';
      const isCustom = d !== 'Сегодня' && d !== 'Завтра';
      return `
        <div class="cart-row">
          <div class="cart-row-top">
            <div>
              <div class="cart-row-title">${esc(item.name)}</div>
              <div class="cart-row-sub">${esc(item.category)} • <b>${item.qty} ${esc(item.unit)}</b></div>
            </div>
            <button class="del-btn" onclick="removeCartItem(${idx})">✕</button>
          </div>
          <div class="cart-date-row">
            <span style="font-size:11px;color:var(--muted);font-weight:700;">📅 Поставка:</span>
            <button class="date-chip ${d === 'Сегодня' ? 'active' : ''}" onclick="setCartItemDate(${idx}, 'Сегодня')">Сегодня</button>
            <button class="date-chip ${d === 'Завтра' ? 'active' : ''}" onclick="setCartItemDate(${idx}, 'Завтра')">Завтра</button>
            <input type="date" style="height:32px;padding:4px 8px;font-size:14px;background:var(--bg);border:1px solid ${isCustom ? 'var(--accent)' : 'var(--border)'};border-radius:8px;color:var(--text);color-scheme:dark;"
              value="${isCustom ? esc(d) : ''}"
              onchange="setCartItemDate(${idx}, this.value)">
          </div>
        </div>
      `;
    }).join('');
  }

  function setCartItemDate(idx, val) {
    if (!state.cart[idx] || !val) return;
    state.cart[idx].deliveryDate = val;
    saveStorage();
    renderCart();
  }

  function setGlobalCartDate(val) {
    if (!val) return;
    state.cartDeliveryDate = val;
    state.cart.forEach(item => {
      item.deliveryDate = val;
    });
    saveStorage();
    renderCart();
    showToast(`Дата поставки для всех: ${formatDateLabel(val)}`);
  }

  function removeCartItem(idx) {
    state.cart.splice(idx, 1);
    saveStorage();
    updateCartBadge();
    renderCart();
  }

  function clearCart() {
    state.cart = [];
    saveStorage();
    updateCartBadge();
    renderCart();
  }

  async function submitCartOrder() {
    if (state.cart.length === 0) return;
    const activeObj = state.objects.find(o => o.id === state.selectedObjectId && !o.archived);
    if (!activeObj) {
      showToast('⚠️ Сначала выберите объект для закупки!');
      switchTab('objects');
      return;
    }

    const noteEl = $('cartNote');
    const note = noteEl ? noteEl.value.trim() : '';
    const itemsText = state.cart.map((it, i) =>
      `${i + 1}. ${it.name} — ${it.qty} ${it.unit} (поставка: ${formatDateLabel(it.deliveryDate)})`
    ).join('\n');

    const orderPayload = {
      event: 'new_order',
      orderId: `ORD-${Date.now().toString().slice(-6)}`,
      createdAt: new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
      objectId: activeObj.id,
      objectName: activeObj.name,
      foreman: activeObj.responsible,
      responsible: activeObj.responsible,
      deliveryDate: formatDateLabel(state.cartDeliveryDate),
      note: note,
      status: 'Новая',
      items: state.cart.map(it => ({ ...it })),
      itemsText: itemsText
    };

    await dispatchOrder(orderPayload);
    if (noteEl) noteEl.value = '';
    clearCart();
    switchTab('orders');
  }

  async function dispatchOrder(orderObj) {
    state.orders.unshift(orderObj);
    saveStorage();
    showToast('🚀 Заявка отправлена в снабжение!');

    if (state.settings.webhookUrl) {
      try {
        await fetch(state.settings.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(orderObj)
        });
      } catch (e) {
        console.warn('Webhook order error:', e);
      }
    }
  }

  // Orders: ALL roles see ALL orders; Responsible has NO status filter tabs; Supply & Director have status workflow
  function renderOrders() {
    const listEl = $('ordersList');
    const filtersEl = $('orderStatusFilters');
    if (!listEl) return;

    const isSupplyOrDir = state.role === 'supply' || state.role === 'director';
    if (filtersEl) {
      filtersEl.style.display = isSupplyOrDir ? 'flex' : 'none';
    }

    let orders = [...state.orders];
    if (isSupplyOrDir && state.orderFilter !== 'ALL') {
      orders = orders.filter(o => normalizeOrderStatus(o.status) === state.orderFilter);
    }

    if (orders.length === 0) {
      listEl.innerHTML = `<div class="empty-state">Заявок в этом списке пока нет.</div>`;
      return;
    }

    listEl.innerHTML = orders.map(ord => {
      const st = normalizeOrderStatus(ord.status);
      const stColor = st === 'Доставлено' ? '#4ade80' : (st === 'В работе' ? '#fbbf24' : '#60a5fa');

      let supplyControls = '';
      if (isSupplyOrDir) {
        const matchedSuppliers = findMatchingSuppliers(ord);
        const supButtons = matchedSuppliers.slice(0, 4).map(sup => `
          <button class="date-chip" style="border-color:rgba(249,115,22,0.45);" onclick="openOrderSupplierAction('${esc(ord.id)}', '${esc(sup.id)}')">
            🏢 ${esc(sup.company)}
          </button>
        `).join('');

        supplyControls = `
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:8px;">
            ${supButtons ? `<div style="font-size:11px;color:var(--muted);">Поставщики (отправка запроса переведёт в «В работе»):</div><div style="display:flex;flex-wrap:wrap;gap:6px;">${supButtons}</div>` : ''}
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn-secondary" style="flex:1;padding:8px 10px;font-size:12px;" onclick="sendOrderInquiryGeneric('${esc(ord.id)}')">📤 Отправить запрос поставщику</button>
              ${st !== 'Доставлено'
                ? `<button class="btn-primary" style="flex:1;padding:8px 10px;font-size:12px;background:var(--green);" onclick="closeOrderManually('${esc(ord.id)}')">✅ Закрыть (Доставлено)</button>`
                : `<button class="btn-secondary" style="flex:1;padding:8px 10px;font-size:12px;" onclick="reopenOrder('${esc(ord.id)}')">↩️ Вернуть в работу</button>`
              }
            </div>
          </div>
        `;
      }

      return `
        <div class="card-box">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:6px;">
            <div>
              <div style="font-size:14px;font-weight:800;">🏗️ ${esc(ord.objectName)}</div>
              <div style="font-size:11px;color:var(--muted);margin-top:2px;">
                ${esc(ord.id)} • ${esc(ord.createdAt || '')} • 👷 ${esc(ord.responsible || '')}
              </div>
            </div>
            <span style="font-size:11px;font-weight:800;padding:3px 9px;border-radius:999px;background:rgba(255,255,255,0.06);color:${stColor};white-space:nowrap;">
              ${esc(st)}
            </span>
          </div>
          <div style="font-size:12px;color:#fdba74;font-weight:700;margin-bottom:6px;">
            📅 Поставка: ${esc(formatDateLabel(ord.deliveryDate))}
          </div>
          <div style="font-size:13px;line-height:1.45;white-space:pre-line;">${esc(ord.itemsText)}</div>
          ${ord.note ? `<div style="font-size:12px;color:var(--muted);margin-top:6px;">💬 ${esc(ord.note)}</div>` : ''}
          ${supplyControls}
        </div>
      `;
    }).join('');
  }

  function setOrderFilter(status) {
    state.orderFilter = status;
    document.querySelectorAll('#orderStatusFilters .pill').forEach(p => {
      p.classList.toggle('active', p.getAttribute('data-status') === status);
    });
    renderOrders();
  }

  function formatOrderMessage(ord) {
    return [
      `Заявка ${ord.id}`,
      `Объект: ${ord.objectName}`,
      `Дата поставки: ${formatDateLabel(ord.deliveryDate)}`,
      `Материалы:`,
      ord.itemsText,
      ord.note ? `Примечание: ${ord.note}` : ''
    ].filter(Boolean).join('\n');
  }

  function moveOrderToInProgress(orderId) {
    const ord = state.orders.find(o => o.id === orderId);
    if (!ord) return;
    if (normalizeOrderStatus(ord.status) === 'Новая') {
      ord.status = 'В работе';
      ord.localStatusOverride = true;
      saveStorage();
      renderOrders();
    }
  }

  function sendOrderInquiryGeneric(orderId) {
    const ord = state.orders.find(o => o.id === orderId);
    if (!ord) return;
    moveOrderToInProgress(orderId);
    state.activeOrderForSupplier = ord;
    const text = formatOrderMessage(ord);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    showToast('📋 Текст заявки скопирован • Статус: В работе');
    if (state.suppliers.length > 0) {
      switchTab('suppliers');
    }
  }

  function openOrderSupplierAction(orderId, supplierId) {
    const ord = state.orders.find(o => o.id === orderId);
    if (ord) {
      moveOrderToInProgress(orderId);
      state.activeOrderForSupplier = ord;
      const text = formatOrderMessage(ord);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
    }
    openSupplierCard(supplierId);
  }

  function closeOrderManually(orderId) {
    const ord = state.orders.find(o => o.id === orderId);
    if (!ord) return;
    ord.status = 'Доставлено';
    ord.localStatusOverride = true;
    saveStorage();
    renderOrders();
    showToast('✅ Заявка закрыта (Доставлено)');
  }

  function reopenOrder(orderId) {
    const ord = state.orders.find(o => o.id === orderId);
    if (!ord) return;
    ord.status = 'В работе';
    ord.localStatusOverride = true;
    saveStorage();
    renderOrders();
    showToast('Заявка возвращена в работу');
  }

  // Suppliers directory & contact modal
  function findMatchingSuppliers(ord) {
    if (!state.suppliers || state.suppliers.length === 0) return [];
    const text = `${ord.itemsText || ''} ${(ord.items || []).map(i => i.category).join(' ')}`.toLowerCase();
    const matched = state.suppliers.filter(sup => {
      const cats = (sup.categories || '').toLowerCase().split(/[,;/]+/).map(s => s.trim()).filter(Boolean);
      return cats.some(c => text.includes(c.replace(/^\d+\.\s*/, '')));
    });
    return matched.length > 0 ? matched : state.suppliers;
  }

  function renderSuppliers() {
    const listEl = $('suppliersList');
    if (!listEl) return;

    const q = (state.supplierSearch || '').trim().toLowerCase();
    let list = [...state.suppliers];
    if (q) {
      list = list.filter(s =>
        s.company.toLowerCase().includes(q) ||
        s.categories.toLowerCase().includes(q) ||
        s.manager.toLowerCase().includes(q)
      );
    }

    if (list.length === 0) {
      listEl.innerHTML = `<div class="empty-state">База поставщиков пока пуста.<br>Добавьте CSV-ссылку листа «Поставщики» в настройках ⚙️ или прогоните счета через бота.</div>`;
      return;
    }

    listEl.innerHTML = list.map(sup => `
      <div class="obj-card" onclick="openSupplierCard('${esc(sup.id)}')">
        <div class="obj-card-top">
          <div>
            <div class="obj-name">🏢 ${esc(sup.company)}</div>
            <div class="obj-foreman">${esc(sup.categories)}</div>
            ${sup.manager ? `<div class="obj-foreman" style="margin-top:3px;">👤 Менеджер: <b>${esc(sup.manager)}</b></div>` : ''}
          </div>
          <span style="color:var(--accent);font-weight:800;font-size:13px;">Контакты ›</span>
        </div>
      </div>
    `).join('');
  }

  function openSupplierCard(supplierId) {
    const sup = state.suppliers.find(s => s.id === supplierId);
    if (!sup) return;
    const modal = $('supplierModal');
    const title = $('supplierModalTitle');
    const body = $('supplierModalBody');
    if (title) title.textContent = sup.company;

    const cleanPhone = (sup.phone || '').replace(/[^\d+]/g, '');
    const waPhone = cleanPhone.replace(/^\+/, '');
    const ord = state.activeOrderForSupplier;
    const msgText = ord ? formatOrderMessage(ord) : `Здравствуйте, ${sup.manager || sup.company}! Подскажите по наличию и ценам:`;
    const encodedMsg = encodeURIComponent(msgText);

    const tgUrl = sup.messenger && sup.messenger.startsWith('@')
      ? `https://t.me/${sup.messenger.slice(1)}`
      : (waPhone ? `https://t.me/+${waPhone}` : 'https://t.me/');
    const viberUrl = waPhone ? `viber://chat?number=%2B${waPhone}` : 'viber://';
    const waUrl = waPhone ? `https://wa.me/${waPhone}?text=${encodedMsg}` : `https://wa.me/?text=${encodedMsg}`;

    if (body) {
      body.innerHTML = `
        <div class="card-box">
          <div style="font-size:12px;color:var(--muted);">Категории:</div>
          <div style="font-size:13px;font-weight:700;margin-bottom:8px;">${esc(sup.categories)}</div>
          <div style="font-size:12px;color:var(--muted);">Менеджер:</div>
          <div style="font-size:14px;font-weight:800;margin-bottom:8px;">👤 ${esc(sup.manager || 'Не указан')}</div>
          <div style="font-size:12px;color:var(--muted);">Телефон / Мессенджер:</div>
          <div style="font-size:15px;font-weight:800;color:var(--green-bright);">${esc(sup.phone || 'Не указан')} ${sup.messenger ? `(${esc(sup.messenger)})` : ''}</div>
          ${sup.note ? `<div style="font-size:12px;color:var(--muted);margin-top:6px;">📝 ${esc(sup.note)}</div>` : ''}
        </div>
        ${cleanPhone ? `<a href="tel:${esc(cleanPhone)}" class="btn-primary" style="display:block;text-align:center;text-decoration:none;margin-bottom:8px;">📞 Позвонить менеджеру</a>` : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          <a href="${esc(tgUrl)}" target="_blank" class="btn-secondary" style="text-align:center;text-decoration:none;" onclick="markActiveOrderSent()">✈️ Telegram</a>
          <a href="${esc(viberUrl)}" class="btn-secondary" style="text-align:center;text-decoration:none;" onclick="markActiveOrderSent()">💜 Viber</a>
        </div>
        <a href="${esc(waUrl)}" target="_blank" class="btn-secondary" style="display:block;text-align:center;text-decoration:none;margin-bottom:8px;" onclick="markActiveOrderSent()">💬 WhatsApp (с текстом заявки)</a>
        <button class="btn-secondary" onclick="copyTextForSupplier()">📋 Скопировать текст заявки в буфер</button>
      `;
    }

    if (modal) modal.classList.add('open');
  }

  function markActiveOrderSent() {
    if (state.activeOrderForSupplier) {
      moveOrderToInProgress(state.activeOrderForSupplier.id);
      showToast('Запрос отправлен • Заявка переведена в «В работе»');
    }
  }

  function copyTextForSupplier() {
    const ord = state.activeOrderForSupplier;
    const text = ord ? formatOrderMessage(ord) : 'Заявка на материалы СтройМаркет';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    markActiveOrderSent();
    showToast('📋 Текст заявки скопирован');
  }

  function onSupplierSearch(val) {
    state.supplierSearch = val;
    renderSuppliers();
  }

  // Settings Modal (accessible from top right button in any role)
  function openSettingsModal() {
    const setVal = (id, val) => {
      const el = $(id);
      if (el) el.value = val || '';
    };
    setVal('cfgCatalogUrl', state.settings.catalogUrl);
    setVal('cfgObjectsUrl', state.settings.objectsUrl);
    setVal('cfgOrdersUrl', state.settings.ordersUrl);
    setVal('cfgSuppliersUrl', state.settings.suppliersUrl);
    setVal('cfgWebhookUrl', state.settings.webhookUrl);
    setVal('cfgPinSupply', state.settings.pinSupply);
    setVal('cfgPinDirector', state.settings.pinDirector);

    const modal = $('settingsModal');
    if (modal) modal.classList.add('open');
  }

  function saveSettings() {
    const getVal = (id, fallback) => {
      const el = $(id);
      return el ? el.value.trim() : fallback;
    };
    state.settings.catalogUrl = getVal('cfgCatalogUrl', DEFAULTS.catalogUrl);
    state.settings.objectsUrl = getVal('cfgObjectsUrl', DEFAULTS.objectsUrl);
    state.settings.ordersUrl = getVal('cfgOrdersUrl', '');
    state.settings.suppliersUrl = getVal('cfgSuppliersUrl', '');
    state.settings.webhookUrl = getVal('cfgWebhookUrl', DEFAULTS.webhookUrl);
    state.settings.pinSupply = getVal('cfgPinSupply', '1111') || '1111';
    state.settings.pinDirector = getVal('cfgPinDirector', '2222') || '2222';

    saveStorage();
    closeModal('settingsModal');
    syncAllData(true);
  }

  function resetLocalCache() {
    localStorage.removeItem('sm_objects_v8');
    localStorage.removeItem('sm_catalog_v8');
    localStorage.removeItem('sm_orders_v8');
    localStorage.removeItem('sm_suppliers_v8');
    state.objects = [];
    state.catalog = [];
    state.orders = [];
    state.suppliers = [];
    closeModal('settingsModal');
    syncAllData(true);
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.classList.remove('open');
  }

  function closeModalOnBg(e, id) {
    if (e && e.target && e.target.id === id) {
      closeModal(id);
    }
  }

  function renderAll() {
    updateTopBar();
    updateCartBadge();
    renderObjects();
    renderCatalog();
    renderCart();
    renderOrders();
    renderSuppliers();
    renderArchive();
  }

  // Expose all global handlers for inline onclick attributes
  Object.assign(window, {
    openRoleModal,
    selectRoleAttempt,
    confirmRolePin,
    goHome,
    switchTab,
    handleCatalogNavClick,
    openNewObjModal,
    createNewObject,
    openObjectDetails,
    selectObjectForPurchase,
    archiveObject,
    restoreObject,
    openCategory,
    backToCategories,
    selectSubcategory,
    onCatalogSearch,
    changeDraftQty,
    setDraftQty,
    addToCart,
    addCustomItemToCart,
    setCartItemDate,
    setGlobalCartDate,
    removeCartItem,
    clearCart,
    submitCartOrder,
    dispatchOrder,
    setOrderFilter,
    sendOrderInquiryGeneric,
    openOrderSupplierAction,
    closeOrderManually,
    reopenOrder,
    openSupplierCard,
    markActiveOrderSent,
    copyTextForSupplier,
    onSupplierSearch,
    openSettingsModal,
    saveSettings,
    resetLocalCache,
    closeModal,
    closeModalOnBg,
    syncAllData,
    todayISO,
    showToast
  });

  document.addEventListener('DOMContentLoaded', () => {
    loadStorage();
    if (state.role === 'supply') state.activeTab = 'orders';
    switchTab(state.activeTab);
    renderAll();
    syncAllData(false);
  });
})();
