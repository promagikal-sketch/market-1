(() => {
  'use strict';

  const DEFAULT_CONFIG = {
    catalogUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=2096435079&single=true&output=csv',
    objectsUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=101116422&single=true&output=csv',
    ordersUrl: '',
    suppliersUrl: '',
    webhookUrl: 'https://hook.eu1.make.com/hf77qz3xvpmbvwb43u3xzy8bcf47nyrn',
    pinSupply: '1111',
    pinDirector: '2222'
  };

  const STORAGE_KEYS = {
    config: 'sm_config_v6',
    role: 'sm_role_v6',
    objects: 'sm_objects_v6',
    selectedObj: 'sm_selected_obj_v6',
    cart: 'sm_cart_v6',
    orders: 'sm_orders_v6',
    suppliers: 'sm_suppliers_v6'
  };

  const CAT_THEMES = [
    { icon: '🚪', bg: 'rgba(249, 115, 22, 0.12)', border: 'rgba(249, 115, 22, 0.35)', accent: '#fdba74' },
    { icon: '🏗️', bg: 'rgba(234, 179, 8, 0.12)', border: 'rgba(234, 179, 8, 0.35)', accent: '#fde047' },
    { icon: '🧱', bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(239, 68, 68, 0.35)', accent: '#fca5a5' },
    { icon: '🔩', bg: 'rgba(59, 130, 246, 0.12)', border: 'rgba(59, 130, 246, 0.35)', accent: '#93c5fd' },
    { icon: '🎨', bg: 'rgba(168, 85, 247, 0.12)', border: 'rgba(168, 85, 247, 0.35)', accent: '#d8b4fe' },
    { icon: '⚡', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.35)', accent: '#fcd34d' },
    { icon: '🚰', bg: 'rgba(6, 182, 212, 0.12)', border: 'rgba(6, 182, 212, 0.35)', accent: '#67e8f9' },
    { icon: '🪵', bg: 'rgba(180, 83, 9, 0.14)', border: 'rgba(217, 119, 6, 0.35)', accent: '#fdba74' },
    { icon: '🧰', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.35)', accent: '#6ee7b7' },
    { icon: '🧤', bg: 'rgba(99, 102, 241, 0.12)', border: 'rgba(99, 102, 241, 0.35)', accent: '#a5b4fc' }
  ];

  const state = {
    config: loadJSON(STORAGE_KEYS.config, DEFAULT_CONFIG),
    role: localStorage.getItem(STORAGE_KEYS.role) || 'foreman',
    pendingRole: null,
    activeTab: 'menu',
    catalog: [],
    objects: loadJSON(STORAGE_KEYS.objects, []),
    selectedObjectId: localStorage.getItem(STORAGE_KEYS.selectedObj) || '',
    viewingObjectId: '',
    cart: loadJSON(STORAGE_KEYS.cart, []),
    orders: loadJSON(STORAGE_KEYS.orders, []),
    suppliers: loadJSON(STORAGE_KEYS.suppliers, []),
    selectedCategory: '',
    selectedSubcategory: '',
    searchQuery: '',
    qtyDrafts: {},
    deliveryMode: 'tomorrow',
    deliveryCustomDate: getTomorrowISO(),
    orderStatusFilter: 'all',
    supplierSearch: '',
    viewingSupplier: null
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return Array.isArray(fallback) ? [...fallback] : { ...fallback };
      const parsed = JSON.parse(raw);
      if (Array.isArray(fallback)) return Array.isArray(parsed) ? parsed : [...fallback];
      return { ...fallback, ...(parsed || {}) };
    } catch (e) {
      return Array.isArray(fallback) ? [...fallback] : { ...fallback };
    }
  }

  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function $(id) {
    return document.getElementById(id);
  }

  function setText(id, text) {
    const el = $(id);
    if (el) el.textContent = text;
  }

  function setHTML(id, html) {
    const el = $(id);
    if (el) el.innerHTML = html;
  }

  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    let t = $('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.className = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function getTodayISO() {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  }

  function getTomorrowISO() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  }

  function formatDateRU(iso) {
    if (!iso) return '';
    const parts = String(iso).split('-');
    if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
    return iso;
  }

  function getEffectiveDeliveryDate() {
    if (state.deliveryMode === 'today') return formatDateRU(getTodayISO());
    if (state.deliveryMode === 'tomorrow') return formatDateRU(getTomorrowISO());
    return formatDateRU(state.deliveryCustomDate || getTomorrowISO());
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cur = '';
    let inQuotes = false;
    const clean = String(text || '').replace(/^\uFEFF/, '');
    if (clean.trim().startsWith('<!DOCTYPE') || clean.trim().startsWith('<html')) {
      return [];
    }
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];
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

  function cleanCategoryName(raw) {
    return String(raw || '')
      .replace(/^\s*\d+[.)\-:\s]+/, '')
      .trim() || 'Разное';
  }

  function getCategoryTheme(catName, index) {
    const low = catName.toLowerCase();
    if (low.includes('двер')) return { icon: '🚪', bg: 'rgba(249, 115, 22, 0.14)', border: 'rgba(249, 115, 22, 0.4)', accent: '#fdba74' };
    if (low.includes('спецтех') || low.includes('вышк')) return { icon: '🏗️', bg: 'rgba(234, 179, 8, 0.14)', border: 'rgba(234, 179, 8, 0.4)', accent: '#fde047' };
    if (low.includes('смес') || low.includes('штукатур') || low.includes('бетон')) return { icon: '🧱', bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(239, 68, 68, 0.35)', accent: '#fca5a5' };
    if (low.includes('крепеж') || low.includes('метиз') || low.includes('метал')) return { icon: '🔩', bg: 'rgba(59, 130, 246, 0.12)', border: 'rgba(59, 130, 246, 0.35)', accent: '#93c5fd' };
    if (low.includes('крас') || low.includes('лакокрас')) return { icon: '🎨', bg: 'rgba(168, 85, 247, 0.12)', border: 'rgba(168, 85, 247, 0.35)', accent: '#d8b4fe' };
    if (low.includes('электр')) return { icon: '⚡', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.35)', accent: '#fcd34d' };
    if (low.includes('сантех') || low.includes('труб')) return { icon: '🚰', bg: 'rgba(6, 182, 212, 0.12)', border: 'rgba(6, 182, 212, 0.35)', accent: '#67e8f9' };
    if (low.includes('пило') || low.includes('дерев')) return { icon: '🪵', bg: 'rgba(180, 83, 9, 0.14)', border: 'rgba(217, 119, 6, 0.35)', accent: '#fdba74' };
    if (low.includes('инструм') || low.includes('расход')) return { icon: '🧰', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.35)', accent: '#6ee7b7' };
    return CAT_THEMES[index % CAT_THEMES.length];
  }

  async function syncAllData(manual = false) {
    const syncBtn = $('syncStatusBtn') || $('syncPill');
    if (syncBtn) syncBtn.textContent = '⏳ Загрузка...';

    let loadedCatalog = false;

    if (state.config.catalogUrl) {
      try {
        const res = await fetch(state.config.catalogUrl, { cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          const rows = parseCSV(text);
          if (rows.length > 1) {
            const items = [];
            for (let i = 1; i < rows.length; i++) {
              const r = rows[i];
              const name = r[3] || r[2] || r[1] || '';
              if (!name) continue;
              items.push({
                id: r[0] || `PRD-${i}`,
                category: cleanCategoryName(r[1]),
                subcategory: (r[2] || '').trim(),
                name: name.trim(),
                unit: (r[4] || 'шт.').trim()
              });
            }
            if (items.length > 0) {
              state.catalog = items;
              loadedCatalog = true;
            }
          }
        }
      } catch (e) {}
    }

    if (state.config.objectsUrl) {
      try {
        const res = await fetch(state.config.objectsUrl, { cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          const rows = parseCSV(text);
          if (rows.length >= 1) {
            const remoteObjs = [];
            for (let i = 1; i < rows.length; i++) {
              const r = rows[i];
              const name = (r[1] || '').trim();
              if (!name) continue;
              const statusStr = (r[3] || '').toLowerCase();
              const isArchived = statusStr.includes('архив') || statusStr.includes('закрыт');
              remoteObjs.push({
                id: (r[0] || `OBJ-${i}`).trim(),
                name,
                foreman: (r[2] || 'Не указан').trim(),
                archived: isArchived,
                costs: (r[6] || '0').trim()
              });
            }
            const now = Date.now();
            const recentLocal = state.objects.filter(
              o => o.createdAt && (now - o.createdAt < 300000) && !remoteObjs.some(ro => ro.id === o.id || ro.name === o.name)
            );
            const merged = [...remoteObjs, ...recentLocal];
            state.objects = merged;
            saveJSON(STORAGE_KEYS.objects, state.objects);

            if (state.selectedObjectId && !state.objects.some(o => o.id === state.selectedObjectId && !o.archived)) {
              state.selectedObjectId = '';
              localStorage.removeItem(STORAGE_KEYS.selectedObj);
            }
          }
        }
      } catch (e) {}
    }

    if (state.config.ordersUrl) {
      try {
        const res = await fetch(state.config.ordersUrl, { cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          const rows = parseCSV(text);
          if (rows.length > 1) {
            const remoteOrders = [];
            for (let i = 1; i < rows.length; i++) {
              const r = rows[i];
              if (!r[0] && !r[3]) continue;
              remoteOrders.push({
                id: r[0] || `ORD-${i}`,
                createdAt: r[1] || '',
                objectId: r[2] || '',
                objectName: r[3] || 'Объект',
                foreman: r[4] || '',
                deliveryDate: r[5] || '',
                itemsText: r[6] || '',
                note: r[7] || '',
                status: mapOrderStatus(r[8] || 'Новая')
              });
            }
            const localOnly = state.orders.filter(lo => !remoteOrders.some(ro => ro.id === lo.id));
            state.orders = [...localOnly, ...remoteOrders];
            saveJSON(STORAGE_KEYS.orders, state.orders);
          }
        }
      } catch (e) {}
    }

    if (state.config.suppliersUrl) {
      try {
        const res = await fetch(state.config.suppliersUrl, { cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          const rows = parseCSV(text);
          if (rows.length > 1) {
            const sups = [];
            for (let i = 1; i < rows.length; i++) {
              const r = rows[i];
              if (!r[0]) continue;
              sups.push({
                id: `SUP-${i}`,
                company: (r[0] || '').trim(),
                categories: (r[1] || '').trim(),
                manager: (r[2] || '').trim(),
                phone: (r[3] || '').trim(),
                messenger: (r[4] || '').trim(),
                note: (r[5] || '').trim()
              });
            }
            state.suppliers = sups;
            saveJSON(STORAGE_KEYS.suppliers, sups);
          }
        }
      } catch (e) {}
    }

    if (syncBtn) {
      if (loadedCatalog || state.catalog.length > 0) {
        syncBtn.textContent = `${state.catalog.length} поз.`;
        syncBtn.classList.remove('warn');
      } else {
        syncBtn.textContent = '⚠️ Нет CSV';
        syncBtn.classList.add('warn');
      }
    }

    renderAll();
    if (manual) showToast('База обновлена');
  }

  function mapOrderStatus(raw) {
    const s = String(raw || '').toLowerCase();
    if (s.includes('достав') || s.includes('выполн')) return 'delivered';
    if (s.includes('работ') || s.includes('пути')) return 'in_progress';
    return 'new';
  }

  function getRoleMeta(role) {
    if (role === 'supply') return { key: 'supply', icon: '🚚', label: 'Снабженец' };
    if (role === 'director') return { key: 'director', icon: '👔', label: 'Директор' };
    return { key: 'foreman', icon: '👷', label: 'Ответственный' };
  }

  function applyRole(role, switchDefaultTab = false) {
    state.role = role;
    localStorage.setItem(STORAGE_KEYS.role, role);

    const meta = getRoleMeta(role);
    const roleBtn = $('roleSwitcherBtn') || $('roleBtn');
    if (roleBtn) {
      roleBtn.textContent = `${meta.icon} ${meta.label} ▾`;
    }

    const settingsBtn = $('openSettingsBtn') || $('settingsBtn');
    if (settingsBtn) {
      settingsBtn.style.display = role === 'director' ? 'flex' : 'none';
    }

    const supNav = $('navSuppliersBtn');
    if (supNav) {
      supNav.style.display = (role === 'supply' || role === 'director') ? 'flex' : 'none';
    }

    if (switchDefaultTab) {
      if (role === 'supply') {
        switchTab('orders');
      } else {
        switchTab('menu');
      }
    }
    renderAll();
  }

  window.openRoleModal = function () {
    const modal = $('roleModal');
    if (!modal) return;
    const pinBlock = $('rolePinBlock');
    if (pinBlock) pinBlock.style.display = 'none';
    const pinInput = $('rolePinInput');
    if (pinInput) pinInput.value = '';
    state.pendingRole = null;
    modal.classList.add('open');
  };

  window.closeRoleModal = function () {
    const modal = $('roleModal');
    if (modal) modal.classList.remove('open');
  };

  window.selectRoleOption = function (targetRole) {
    if (targetRole === 'foreman') {
      closeRoleModal();
      applyRole('foreman', true);
      showToast('Режим: Ответственный');
      return;
    }
    state.pendingRole = targetRole;
    const pinBlock = $('rolePinBlock');
    const pinLabel = $('rolePinLabel');
    const pinInput = $('rolePinInput');
    if (pinLabel) {
      pinLabel.textContent = targetRole === 'director'
        ? 'Введите PIN-код Директора:'
        : 'Введите PIN-код Снабженца:';
    }
    if (pinBlock) pinBlock.style.display = 'block';
    if (pinInput) {
      pinInput.value = '';
      setTimeout(() => pinInput.focus(), 80);
    }
  };

  window.confirmRolePin = function () {
    const pinInput = $('rolePinInput');
    const entered = (pinInput ? pinInput.value : '').trim();
    if (!state.pendingRole) return;
    const expected = state.pendingRole === 'director'
      ? (state.config.pinDirector || '2222')
      : (state.config.pinSupply || '1111');

    if (entered === expected) {
      const r = state.pendingRole;
      closeRoleModal();
      applyRole(r, true);
      showToast(`Вход выполнен: ${getRoleMeta(r).label}`);
    } else {
      showToast('❌ Неверный PIN-код');
    }
  };

  window.switchTab = function (tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.section').forEach(sec => sec.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));

    const map = {
      menu: { sec: 'secMenu', nav: 'navMenuBtn' },
      catalog: { sec: 'secCatalog', nav: 'navCatalogBtn' },
      cart: { sec: 'secCart', nav: 'navCartBtn' },
      orders: { sec: 'secOrders', nav: 'navOrdersBtn' },
      suppliers: { sec: 'secSuppliers', nav: 'navSuppliersBtn' },
      archive: { sec: 'secArchive', nav: 'navArchiveBtn' }
    };

    const target = map[tabName] || map.menu;
    const secEl = $(target.sec);
    const navEl = $(target.nav);
    if (secEl) secEl.classList.add('active');
    if (navEl) navEl.classList.add('active');

    renderAll();
  };

  window.handleCatalogNavClick = function () {
    if (state.activeTab === 'catalog' && (state.selectedCategory || state.searchQuery)) {
      backToCategories();
      return;
    }
    switchTab('catalog');
  };

  window.backToCategories = function () {
    state.selectedCategory = '';
    state.selectedSubcategory = '';
    state.searchQuery = '';
    const searchEl = $('catalogSearch');
    if (searchEl) searchEl.value = '';
    renderCatalog();
  };

  function updateTopBar() {
    const activeObj = state.objects.find(o => o.id === state.selectedObjectId && !o.archived);
    const statusText = $('statusBarText') || $('activeObjLabel');
    const statusBtn = $('statusBarAction') || $('statusActionBtn');

    if (statusText) {
      if (activeObj) {
        statusText.textContent = `✅ ${activeObj.name}`;
        statusText.className = 'status-text active-obj';
      } else {
        statusText.textContent = '⚠️ Объект не выбран';
        statusText.className = 'status-text browse';
      }
    }

    if (statusBtn) {
      statusBtn.textContent = activeObj ? 'Сменить' : 'Выбрать';
    }

    updateCartBadge();
  }

  function updateCartBadge() {
    const badge = $('cartBadge');
    if (!badge) return;
    const totalCount = state.cart.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    if (totalCount > 0) {
      badge.textContent = String(totalCount);
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none';
    }
  }

  function renderObjects() {
    const listEl = $('objectsList');
    if (!listEl) return;
    const activeObjs = state.objects.filter(o => !o.archived);

    if (activeObjs.length === 0) {
      listEl.innerHTML = '<div class="empty-state">Активных объектов пока нет. Нажмите «+ Создать новый объект».</div>';
      return;
    }

    listEl.innerHTML = activeObjs.map(obj => {
      const isSelected = obj.id === state.selectedObjectId;
      return `
        <div class="obj-card ${isSelected ? 'selected' : ''}" onclick="openObjectDetail('${escapeHTML(obj.id)}')">
          <div class="obj-card-top">
            <div>
              <div class="obj-name">🏗️ ${escapeHTML(obj.name)}</div>
              <div class="obj-foreman">👷 Ответственный: ${escapeHTML(obj.foreman || 'Не указан')}</div>
            </div>
            ${isSelected ? '<span class="obj-badge-active">✓ Активен</span>' : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  window.openObjectDetail = function (objId) {
    const obj = state.objects.find(o => o.id === objId);
    if (!obj) return;
    state.viewingObjectId = objId;

    setText('objDetailTitle', obj.name);
    setText('objDetailForeman', `Ответственный: ${obj.foreman || 'Не указан'}`);

    const objOrders = state.orders.filter(
      ord => ord.objectId === obj.id || ord.objectName === obj.name
    );

    const histEl = $('objDetailOrders');
    if (histEl) {
      if (objOrders.length === 0) {
        histEl.innerHTML = '<div class="empty-state" style="padding:16px;">По этому объекту ещё не было заявок.</div>';
      } else {
        histEl.innerHTML = objOrders.map(ord => `
          <div class="hist-card">
            <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-bottom:4px;">
              <span>${escapeHTML(ord.createdAt || '')}</span>
              <span>📅 Поставка: ${escapeHTML(ord.deliveryDate || 'Не указана')}</span>
            </div>
            <div style="font-size:13px;font-weight:600;white-space:pre-line;">${escapeHTML(ord.itemsText || '')}</div>
          </div>
        `).join('');
      }
    }

    const archiveBtn = $('objDetailArchiveBtn');
    if (archiveBtn) {
      archiveBtn.style.display = (state.role === 'director' && !obj.archived) ? 'block' : 'none';
    }

    const modal = $('objDetailModal');
    if (modal) modal.classList.add('open');
  };

  window.closeObjectDetail = function () {
    const modal = $('objDetailModal');
    if (modal) modal.classList.remove('open');
  };

  window.activateViewingObject = function () {
    if (!state.viewingObjectId) return;
    state.selectedObjectId = state.viewingObjectId;
    localStorage.setItem(STORAGE_KEYS.selectedObj, state.selectedObjectId);
    closeObjectDetail();
    backToCategories();
    switchTab('catalog');
    showToast('Объект выбран для закупки');
  };

  window.archiveViewingObject = function () {
    if (!state.viewingObjectId) return;
    const obj = state.objects.find(o => o.id === state.viewingObjectId);
    if (!obj) return;
    obj.archived = true;
    saveJSON(STORAGE_KEYS.objects, state.objects);
    if (state.selectedObjectId === obj.id) {
      state.selectedObjectId = '';
      localStorage.removeItem(STORAGE_KEYS.selectedObj);
    }
    closeObjectDetail();
    renderAll();
    showToast('Объект перенесён в архив');
  };

  window.openNewObjectModal = function () {
    const modal = $('newObjectModal');
    const nameIn = $('newObjName');
    const foremanIn = $('newObjForeman');
    if (nameIn) {
      nameIn.value = '';
      nameIn.placeholder = '';
    }
    if (foremanIn) {
      foremanIn.value = '';
      foremanIn.placeholder = '';
    }
    if (modal) modal.classList.add('open');
  };

  window.closeNewObjectModal = function () {
    const modal = $('newObjectModal');
    if (modal) modal.classList.remove('open');
  };

  window.createNewObject = async function () {
    const nameIn = $('newObjName');
    const foremanIn = $('newObjForeman');
    const name = (nameIn ? nameIn.value : '').trim();
    const foreman = (foremanIn ? foremanIn.value : '').trim();

    if (!name) {
      showToast('Введите название или адрес объекта');
      return;
    }

    const newObj = {
      id: 'OBJ-' + Math.floor(100000 + Math.random() * 900000),
      name,
      foreman: foreman || 'Ответственный',
      archived: false,
      createdAt: Date.now()
    };

    state.objects.unshift(newObj);
    saveJSON(STORAGE_KEYS.objects, state.objects);
    state.selectedObjectId = newObj.id;
    localStorage.setItem(STORAGE_KEYS.selectedObj, newObj.id);

    closeNewObjectModal();
    backToCategories();
    switchTab('catalog');
    showToast(`Объект «${name}» создан`);

    if (state.config.webhookUrl) {
      try {
        await fetch(state.config.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'new_object',
            objectId: newObj.id,
            objectName: newObj.name,
            foreman: newObj.foreman,
            createdAt: new Date().toLocaleString('ru-RU')
          })
        });
      } catch (e) {}
    }
  };

  function getAllCategories() {
    const counts = {};
    state.catalog.forEach(item => {
      const c = item.category || 'Разное';
      counts[c] = (counts[c] || 0) + 1;
    });
    if (!counts['Двери']) counts['Двери'] = 2;
    if (!counts['Спецтехника']) counts['Спецтехника'] = 1;
    return Object.keys(counts).map(name => ({ name, count: counts[name] }));
  }

  function renderCatalog() {
    const gridEl = $('catGrid');
    const itemsView = $('catalogItemsView');
    const subRow = $('subcatRow');
    const itemsList = $('catalogItemsList');
    const titleEl = $('currentCatTitle');

    if (!gridEl || !itemsView) return;

    const q = state.searchQuery.trim().toLowerCase();

    if (!state.selectedCategory && !q) {
      gridEl.style.display = 'grid';
      itemsView.style.display = 'none';

      const cats = getAllCategories();
      gridEl.innerHTML = cats.map((c, idx) => {
        const theme = getCategoryTheme(c.name, idx);
        return `
          <div class="cat-card" style="--cat-bg:${theme.bg};--cat-border:${theme.border};--cat-accent:${theme.accent};"
               onclick="selectCategory('${escapeHTML(c.name)}')">
            <div>
              <div class="cat-card-icon">${theme.icon}</div>
              <div class="cat-card-title">${escapeHTML(c.name)}</div>
            </div>
            <div class="cat-card-count">${c.count} поз.</div>
          </div>
        `;
      }).join('');
      return;
    }

    gridEl.style.display = 'none';
    itemsView.style.display = 'block';

    if (titleEl) {
      titleEl.textContent = q ? `Поиск: «${state.searchQuery}»` : state.selectedCategory;
    }

    let filtered = state.catalog;
    if (q) {
      filtered = filtered.filter(i =>
        i.name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.subcategory.toLowerCase().includes(q)
      );
      if (subRow) subRow.style.display = 'none';
    } else {
      filtered = filtered.filter(i => i.category === state.selectedCategory);
      const subs = [...new Set(filtered.map(i => i.subcategory).filter(Boolean))];
      if (subRow) {
        if (subs.length > 0) {
          subRow.style.display = 'flex';
          subRow.innerHTML = [`<button class="pill ${!state.selectedSubcategory ? 'active' : ''}" onclick="selectSubcategory('')">Все</button>`]
            .concat(subs.map(s => `<button class="pill ${state.selectedSubcategory === s ? 'active' : ''}" onclick="selectSubcategory('${escapeHTML(s)}')">${escapeHTML(s)}</button>`))
            .join('');
        } else {
          subRow.style.display = 'none';
        }
      }
      if (state.selectedSubcategory) {
        filtered = filtered.filter(i => i.subcategory === state.selectedSubcategory);
      }
    }

    let specialHTML = '';
    const catLow = state.selectedCategory.toLowerCase();
    if (!q && catLow.includes('двер')) {
      specialHTML = `
        <div class="item-card special-card">
          <div>
            <div class="item-name">🚪 Входная дверь (3 модели поставщика)</div>
            <div class="item-meta">Модель, размер блока и сторона открывания</div>
          </div>
          <button class="btn-primary" style="padding:10px;" onclick="openDoorModal('entrance')">Выбрать параметры</button>
        </div>
        <div class="item-card special-card">
          <div>
            <div class="item-name">🚪 Межкомнатная дверь (комплектация)</div>
            <div class="item-meta">Полотно, размер, открывание, наличники, добор и фурнитура</div>
          </div>
          <button class="btn-primary" style="padding:10px;" onclick="openDoorModal('interior')">Выбрать параметры</button>
        </div>
      `;
    } else if (!q && (catLow.includes('спецтех') || catLow.includes('вышк'))) {
      specialHTML = `
        <div class="item-card special-card">
          <div>
            <div class="item-name">🏗️ Автовышка (подача на объект)</div>
            <div class="item-meta">Локтевая / телескопическая, высота стрелы, дата и время</div>
          </div>
          <button class="btn-primary" style="padding:10px;" onclick="openCraneModal()">Заказать автовышку</button>
        </div>
      `;
    }

    if (!itemsList) return;
    if (filtered.length === 0 && !specialHTML) {
      itemsList.innerHTML = '<div class="empty-state">Ничего не найдено</div>';
      return;
    }

    itemsList.innerHTML = specialHTML + filtered.map(item => {
      const draftQty = state.qtyDrafts[item.id] || 1;
      const inCartItem = state.cart.find(c => c.id === item.id);
      const inCartQty = inCartItem ? inCartItem.qty : 0;
      return `
        <div class="item-card">
          <div>
            <div class="item-name">${escapeHTML(item.name)}</div>
            <div class="item-meta">${escapeHTML(item.subcategory || item.category)} • ${escapeHTML(item.unit)}</div>
          </div>
          <div class="item-controls">
            <div class="qty-box">
              <button class="qty-btn" onclick="changeDraftQty('${escapeHTML(item.id)}', -1)">−</button>
              <input class="qty-input" type="number" min="1" value="${draftQty}" onchange="setDraftQty('${escapeHTML(item.id)}', this.value)">
              <button class="qty-btn" onclick="changeDraftQty('${escapeHTML(item.id)}', 1)">+</button>
            </div>
            <button class="add-btn ${inCartQty > 0 ? 'in-cart' : ''}" onclick="addCatalogItemToCart('${escapeHTML(item.id)}')">
              ${inCartQty > 0 ? `✓ В корзине (${inCartQty})` : '+ В корзину'}
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  window.selectCategory = function (cat) {
    state.selectedCategory = cat;
    state.selectedSubcategory = '';
    renderCatalog();
  };

  window.selectSubcategory = function (sub) {
    state.selectedSubcategory = sub;
    renderCatalog();
  };

  window.onCatalogSearch = function (val) {
    state.searchQuery = val;
    renderCatalog();
  };

  window.changeDraftQty = function (id, delta) {
    const cur = state.qtyDrafts[id] || 1;
    state.qtyDrafts[id] = Math.max(1, cur + delta);
    renderCatalog();
  };

  window.setDraftQty = function (id, val) {
    const num = Math.max(1, parseInt(val, 10) || 1);
    state.qtyDrafts[id] = num;
    renderCatalog();
  };

  window.addCatalogItemToCart = function (id) {
    const item = state.catalog.find(i => i.id === id);
    if (!item) return;
    const qtyToAdd = state.qtyDrafts[id] || 1;
    addItemToCart({
      id: item.id,
      name: item.name,
      category: item.category,
      unit: item.unit,
      qty: qtyToAdd,
      itemDate: ''
    });
    renderCatalog();
  };

  window.addItemToCart = function (entry) {
    const existing = state.cart.find(c => c.id === entry.id && c.name === entry.name && (c.itemDate || '') === (entry.itemDate || ''));
    if (existing) {
      existing.qty = (Number(existing.qty) || 1) + (Number(entry.qty) || 1);
    } else {
      state.cart.push({
        id: entry.id || ('CUSTOM-' + Date.now()),
        name: entry.name,
        category: entry.category || 'Разное',
        unit: entry.unit || 'шт.',
        qty: Number(entry.qty) || 1,
        itemDate: entry.itemDate || ''
      });
    }
    saveJSON(STORAGE_KEYS.cart, state.cart);
    updateCartBadge();
    showToast('Добавлено в корзину');
  };

  function renderCart() {
    const listEl = $('cartItemsList');
    const summaryEl = $('cartObjectBanner');
    if (!listEl) return;

    const activeObj = state.objects.find(o => o.id === state.selectedObjectId && !o.archived);
    if (summaryEl) {
      summaryEl.innerHTML = activeObj
        ? `🏗️ Объект: <b>${escapeHTML(activeObj.name)}</b> (${escapeHTML(activeObj.foreman)})`
        : '⚠️ <b>Объект не выбран!</b> Выберите объект перед отправкой заявки.';
    }

    if (state.cart.length === 0) {
      listEl.innerHTML = '<div class="empty-state">Корзина пуста. Выберите материалы в каталоге.</div>';
      return;
    }

    listEl.innerHTML = state.cart.map((item, idx) => `
      <div class="cart-row">
        <div class="cart-row-top">
          <div>
            <div class="cart-row-title">${escapeHTML(item.name)}</div>
            <div class="cart-row-sub">${escapeHTML(item.category)} • ${item.qty} ${escapeHTML(item.unit)}</div>
          </div>
          <button class="del-btn" onclick="removeCartItem(${idx})">✕</button>
        </div>
        <div class="cart-date-row">
          <div class="qty-box" style="height:32px;">
            <button class="qty-btn" style="height:32px;width:30px;" onclick="updateCartQty(${idx}, -1)">−</button>
            <span style="padding:0 10px;font-weight:700;font-size:13px;">${item.qty}</span>
            <button class="qty-btn" style="height:32px;width:30px;" onclick="updateCartQty(${idx}, 1)">+</button>
          </div>
          <label style="font-size:11px;color:var(--muted);margin-left:auto;">📅 Дата:</label>
          <input type="date" value="${escapeHTML(item.itemDate || '')}"
                 style="background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:4px 8px;font-size:13px;color-scheme:dark;"
                 onchange="updateCartItemDate(${idx}, this.value)">
        </div>
      </div>
    `).join('');

    const customDateEl = $('cartCustomDate');
    if (customDateEl) {
      customDateEl.value = state.deliveryCustomDate;
      customDateEl.style.display = state.deliveryMode === 'custom' ? 'block' : 'none';
    }
    document.querySelectorAll('.delivery-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === state.deliveryMode);
    });
  }

  window.setDeliveryMode = function (mode) {
    state.deliveryMode = mode;
    renderCart();
  };

  window.setCustomDeliveryDate = function (val) {
    state.deliveryCustomDate = val || getTomorrowISO();
    renderCart();
  };

  window.updateCartQty = function (idx, delta) {
    if (!state.cart[idx]) return;
    const next = (Number(state.cart[idx].qty) || 1) + delta;
    if (next <= 0) {
      state.cart.splice(idx, 1);
    } else {
      state.cart[idx].qty = next;
    }
    saveJSON(STORAGE_KEYS.cart, state.cart);
    updateCartBadge();
    renderCart();
  };

  window.updateCartItemDate = function (idx, dateVal) {
    if (!state.cart[idx]) return;
    state.cart[idx].itemDate = dateVal;
    saveJSON(STORAGE_KEYS.cart, state.cart);
  };

  window.removeCartItem = function (idx) {
    state.cart.splice(idx, 1);
    saveJSON(STORAGE_KEYS.cart, state.cart);
    updateCartBadge();
    renderCart();
  };

  window.submitOrderPayload = async function ({ items, deliveryDate, note, clearCartAfter = false }) {
    const activeObj = state.objects.find(o => o.id === state.selectedObjectId && !o.archived);
    if (!activeObj) {
      showToast('⚠️ Сначала выберите объект!');
      switchTab('menu');
      return false;
    }
    if (!items || items.length === 0) {
      showToast('Добавьте хотя бы одну позицию');
      return false;
    }

    const orderId = 'ORD-' + Math.floor(100000 + Math.random() * 900000);
    const createdAt = new Date().toLocaleString('ru-RU', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    const itemsText = items.map((it, idx) => {
      const dateSuffix = it.itemDate ? ` [на ${formatDateRU(it.itemDate)}]` : '';
      return `${idx + 1}. ${it.name} — ${it.qty} ${it.unit}${dateSuffix}`;
    }).join('\n');

    const payload = {
      event: 'new_order',
      orderId,
      createdAt,
      objectId: activeObj.id,
      objectName: activeObj.name,
      foreman: activeObj.foreman || 'Ответственный',
      deliveryDate: deliveryDate || getEffectiveDeliveryDate(),
      note: note || '',
      items,
      itemsText
    };

    const orderRecord = {
      id: orderId,
      createdAt,
      objectId: activeObj.id,
      objectName: activeObj.name,
      foreman: activeObj.foreman || 'Ответственный',
      deliveryDate: payload.deliveryDate,
      note: payload.note,
      items,
      itemsText,
      status: 'new'
    };

    state.orders.unshift(orderRecord);
    saveJSON(STORAGE_KEYS.orders, state.orders);

    if (clearCartAfter) {
      state.cart = [];
      saveJSON(STORAGE_KEYS.cart, state.cart);
      const noteEl = $('cartNote');
      if (noteEl) noteEl.value = '';
      updateCartBadge();
    }

    if (state.config.webhookUrl) {
      try {
        await fetch(state.config.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } catch (e) {}
    }

    showToast(`✅ Заявка ${orderId} отправлена`);
    switchTab('orders');
    return true;
  };

  window.submitCartOrder = async function () {
    const noteEl = $('cartNote');
    const note = (noteEl ? noteEl.value : '').trim();
    const btn = $('submitOrderBtn');
    if (btn) btn.disabled = true;
    await submitOrderPayload({
      items: [...state.cart],
      deliveryDate: getEffectiveDeliveryDate(),
      note,
      clearCartAfter: true
    });
    if (btn) btn.disabled = false;
  };

  function findMatchingSuppliers(itemsText) {
    const lowText = String(itemsText || '').toLowerCase();
    return state.suppliers.filter(s => {
      const cats = String(s.categories || '').toLowerCase().split(/[,;/]+/).map(x => x.trim()).filter(Boolean);
      return cats.some(c => c.length >= 4 && lowText.includes(c.slice(0, 5)));
    });
  }

  function renderOrders() {
    const listEl = $('ordersList');
    const filterBar = $('ordersFilterBar');
    if (!listEl) return;

    const isSupplyOrDirector = state.role === 'supply' || state.role === 'director';
    if (filterBar) {
      filterBar.style.display = isSupplyOrDirector ? 'flex' : 'none';
    }

    let list = state.orders;
    if (isSupplyOrDirector && state.orderStatusFilter !== 'all') {
      list = list.filter(o => (o.status || 'new') === state.orderStatusFilter);
    }

    if (list.length === 0) {
      listEl.innerHTML = '<div class="empty-state">Заявок пока нет.</div>';
      return;
    }

    listEl.innerHTML = list.map(ord => {
      const st = ord.status || 'new';
      const stLabel = st === 'delivered' ? '✅ Доставлено' : (st === 'in_progress' ? '🚚 В работе' : '🆕 Новая');
      const matchedSups = isSupplyOrDirector ? findMatchingSuppliers(ord.itemsText) : [];

      const supChipsHTML = matchedSups.length > 0 ? `
        <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);">
          <div style="font-size:11px;color:var(--muted);margin-bottom:5px;">🏢 Подходящие поставщики (нажмите, чтобы скопировать заказ и открыть контакты):</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${matchedSups.map(s => `
              <button class="date-chip" onclick="openSupplierFromOrder('${escapeHTML(s.id)}', '${escapeHTML(ord.id)}')">
                🏢 ${escapeHTML(s.company)}
              </button>
            `).join('')}
          </div>
        </div>
      ` : '';

      const actionsHTML = isSupplyOrDirector ? `
        <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;">
          <button class="date-chip" onclick="setOrderStatus('${escapeHTML(ord.id)}', 'in_progress')">🚚 В работу</button>
          <button class="date-chip" onclick="setOrderStatus('${escapeHTML(ord.id)}', 'delivered')">✅ Доставлено</button>
          <button class="date-chip" onclick="copyOrderText('${escapeHTML(ord.id)}')">📋 Копировать</button>
        </div>
      ` : '';

      return `
        <div class="card-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <span style="font-weight:800;font-size:14px;">🏗️ ${escapeHTML(ord.objectName)}</span>
            <span class="obj-badge-active" style="font-size:11px;">${stLabel}</span>
          </div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:6px;">
            👷 ${escapeHTML(ord.foreman)} • 📅 Поставка: <b style="color:var(--text);">${escapeHTML(ord.deliveryDate || 'Не указана')}</b>
          </div>
          <div style="font-size:13px;white-space:pre-line;line-height:1.45;">${escapeHTML(ord.itemsText)}</div>
          ${ord.note ? `<div style="font-size:12px;color:#fdba74;margin-top:6px;">💬 ${escapeHTML(ord.note)}</div>` : ''}
          ${supChipsHTML}
          ${actionsHTML}
        </div>
      `;
    }).join('');
  }

  window.setOrderStatusFilter = function (f) {
    state.orderStatusFilter = f;
    document.querySelectorAll('.order-filter-pill').forEach(p => {
      p.classList.toggle('active', p.dataset.filter === f);
    });
    renderOrders();
  };

  window.setOrderStatus = function (orderId, status) {
    const ord = state.orders.find(o => o.id === orderId);
    if (!ord) return;
    ord.status = status;
    saveJSON(STORAGE_KEYS.orders, state.orders);
    renderOrders();
    showToast('Статус заявки обновлён');
  };

  window.copyOrderText = function (orderId) {
    const ord = state.orders.find(o => o.id === orderId);
    if (!ord) return;
    const text = `Объект: ${ord.objectName}\nДата поставки: ${ord.deliveryDate}\n\n${ord.itemsText}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    showToast('📋 Текст заявки скопирован');
  };

  function renderSuppliers() {
    const listEl = $('suppliersList');
    if (!listEl) return;

    const q = state.supplierSearch.trim().toLowerCase();
    const filtered = state.suppliers.filter(s =>
      !q ||
      s.company.toLowerCase().includes(q) ||
      s.categories.toLowerCase().includes(q) ||
      s.manager.toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty-state">Список поставщиков пуст. Добавьте CSV-ссылку листа «Поставщики» в настройках ⚙️ (в режиме Директора).</div>';
      return;
    }

    listEl.innerHTML = filtered.map(s => `
      <div class="obj-card" onclick="openSupplierModal('${escapeHTML(s.id)}')">
        <div class="obj-name">🏢 ${escapeHTML(s.company)}</div>
        <div class="obj-foreman">📦 ${escapeHTML(s.categories || 'Разные материалы')}</div>
        ${s.manager ? `<div class="obj-foreman">👤 Менеджер: ${escapeHTML(s.manager)}</div>` : ''}
      </div>
    `).join('');
  }

  window.onSupplierSearch = function (val) {
    state.supplierSearch = val;
    renderSuppliers();
  };

  window.openSupplierModal = function (supId) {
    const s = state.suppliers.find(x => x.id === supId);
    if (!s) return;
    state.viewingSupplier = s;

    setText('supModalCompany', s.company);
    setText('supModalCategories', s.categories || 'Категории не указаны');
    setText('supModalManager', s.manager || 'Не указан');
    setText('supModalPhone', s.phone || 'Не указан');
    setText('supModalMessenger', s.messenger || 'Не указан');

    const callBtn = $('supCallBtn');
    if (callBtn) {
      if (s.phone) {
        callBtn.href = `tel:${s.phone.replace(/[^+\d]/g, '')}`;
        callBtn.style.display = 'block';
      } else {
        callBtn.style.display = 'none';
      }
    }

    const modal = $('supplierDetailModal');
    if (modal) modal.classList.add('open');
  };

  window.closeSupplierModal = function () {
    const modal = $('supplierDetailModal');
    if (modal) modal.classList.remove('open');
  };

  window.openSupplierFromOrder = function (supId, orderId) {
    copyOrderText(orderId);
    openSupplierModal(supId);
  };

  function renderArchive() {
    const listEl = $('archiveList');
    if (!listEl) return;
    const archived = state.objects.filter(o => o.archived);

    if (archived.length === 0) {
      listEl.innerHTML = '<div class="empty-state">В архиве пока нет закрытых объектов.</div>';
      return;
    }

    listEl.innerHTML = archived.map(obj => `
      <div class="obj-card" onclick="openObjectDetail('${escapeHTML(obj.id)}')">
        <div class="obj-card-top">
          <div>
            <div class="obj-name">📦 ${escapeHTML(obj.name)}</div>
            <div class="obj-foreman">👷 Ответственный: ${escapeHTML(obj.foreman || 'Не указан')}</div>
          </div>
          ${state.role === 'director'
            ? `<button class="date-chip" onclick="event.stopPropagation();restoreObject('${escapeHTML(obj.id)}')">↩ Вернуть</button>`
            : ''}
        </div>
      </div>
    `).join('');
  }

  window.restoreObject = function (objId) {
    const obj = state.objects.find(o => o.id === objId);
    if (!obj) return;
    obj.archived = false;
    saveJSON(STORAGE_KEYS.objects, state.objects);
    renderAll();
    showToast('Объект возвращён в активные');
  };

  window.openSettingsModal = function () {
    if (state.role !== 'director') {
      showToast('Настройки доступны только в режиме Директора');
      return;
    }
    const setVal = (id, v) => { const el = $(id); if (el) el.value = v || ''; };
    setVal('cfgCatalogUrl', state.config.catalogUrl);
    setVal('cfgObjectsUrl', state.config.objectsUrl);
    setVal('cfgOrdersUrl', state.config.ordersUrl);
    setVal('cfgSuppliersUrl', state.config.suppliersUrl);
    setVal('cfgWebhookUrl', state.config.webhookUrl);
    setVal('cfgPinSupply', state.config.pinSupply);
    setVal('cfgPinDirector', state.config.pinDirector);

    const modal = $('settingsModal');
    if (modal) modal.classList.add('open');
  };

  window.closeSettingsModal = function () {
    const modal = $('settingsModal');
    if (modal) modal.classList.remove('open');
  };

  window.saveSettings = function () {
    const getVal = (id, fallback) => {
      const el = $(id);
      return el ? el.value.trim() : fallback;
    };
    state.config = {
      catalogUrl: getVal('cfgCatalogUrl', DEFAULT_CONFIG.catalogUrl),
      objectsUrl: getVal('cfgObjectsUrl', DEFAULT_CONFIG.objectsUrl),
      ordersUrl: getVal('cfgOrdersUrl', ''),
      suppliersUrl: getVal('cfgSuppliersUrl', ''),
      webhookUrl: getVal('cfgWebhookUrl', DEFAULT_CONFIG.webhookUrl),
      pinSupply: getVal('cfgPinSupply', '1111') || '1111',
      pinDirector: getVal('cfgPinDirector', '2222') || '2222'
    };
    saveJSON(STORAGE_KEYS.config, state.config);
    closeSettingsModal();
    syncAllData(true);
  };

  window.resetAppCache = function () {
    localStorage.removeItem(STORAGE_KEYS.objects);
    localStorage.removeItem(STORAGE_KEYS.selectedObj);
    state.objects = [];
    state.selectedObjectId = '';
    closeSettingsModal();
    syncAllData(true);
  };

  function renderAll() {
    updateTopBar();
    renderObjects();
    renderCatalog();
    renderCart();
    renderOrders();
    renderSuppliers();
    renderArchive();
  }

  window.SMApp = {
    state,
    addItemToCart,
    submitOrderPayload,
    formatDateRU,
    getTomorrowISO,
    showToast
  };

  document.addEventListener('DOMContentLoaded', () => {
    applyRole(state.role, false);
    syncAllData(false);
  });
})();
