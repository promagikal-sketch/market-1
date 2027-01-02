const DEFAULT_CONFIG = {
  catalogCsv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQhA-V42J3tN1s8S3c_k7lO4n_nN6pL4B2s9m-w7z0D2a3z9N0_R1fE9G8d-B3jY0L2p_v7F3c0S1X4/pub?gid=2096435079&single=true&output=csv',
  objectsCsv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQhA-V42J3tN1s8S3c_k7lO4n_nN6pL4B2s9m-w7z0D2a3z9N0_R1fE9G8d-B3jY0L2p_v7F3c0S1X4/pub?gid=101116422&single=true&output=csv',
  ordersCsv: '',
  suppliersCsv: '',
  webhookUrl: '',
  pinSupply: '1111',
  pinDirector: '2222'
};

const ROLE_META = {
  worker: { label: '🏗️ Объекты', short: 'Объекты', desc: 'Заказ материалов, дверей и автовышки на объект, без PIN-кода' },
  supply: { label: '🚚 Снабжение', short: 'Снабжение', desc: 'Работа со всеми заявками, статусы, база поставщиков и контакты' },
  director: { label: '📊 Контроль', short: 'Контроль', desc: 'Контроль открытых объектов, заявок, выполнения, архив и настройки' }
};

let state = {
  role: 'worker',
  pendingRole: null,
  tab: 'objects',
  catalog: [],
  objects: [],
  orders: [],
  suppliers: [],
  cart: [],
  activeObjId: null,
  selectedCategory: null,
  orderFilter: 'all',
  searchQuery: '',
  supplierSearch: '',
  cartDate: new Date().toISOString().split('T')[0],
  config: Object.assign({}, DEFAULT_CONFIG)
};

function loadState() {
  try {
    const savedCfg = JSON.parse(localStorage.getItem('sm_config') || 'null');
    if (savedCfg) state.config = Object.assign({}, DEFAULT_CONFIG, savedCfg);
    state.objects = JSON.parse(localStorage.getItem('sm_objects') || '[]');
    state.orders = JSON.parse(localStorage.getItem('sm_orders') || '[]');
    state.cart = JSON.parse(localStorage.getItem('sm_cart') || '[]');
    state.activeObjId = localStorage.getItem('sm_active_obj') || null;
  } catch (e) {}
  state.role = 'worker';
}

function saveState() {
  try {
    localStorage.setItem('sm_config', JSON.stringify(state.config));
    localStorage.setItem('sm_objects', JSON.stringify(state.objects));
    localStorage.setItem('sm_orders', JSON.stringify(state.orders));
    localStorage.setItem('sm_cart', JSON.stringify(state.cart));
    if (state.activeObjId) localStorage.setItem('sm_active_obj', state.activeObjId);
    else localStorage.removeItem('sm_active_obj');
  } catch (e) {}
}

function parseCSV(text) {
  const rows = [];
  let row = [], cur = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (ch === '"') {
      if (inQ && next === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if ((ch === ',' || ch === ';') && !inQ) {
      row.push(cur.trim()); cur = '';
    } else if ((ch === '\n' || (ch === '\r' && next === '\n')) && !inQ) {
      if (ch === '\r') i++;
      row.push(cur.trim());
      if (row.some(c => c !== '')) rows.push(row);
      row = []; cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur || row.length) {
    row.push(cur.trim());
    if (row.some(c => c !== '')) rows.push(row);
  }
  return rows;
}

async function syncAllData() {
  try {
    if (state.config.catalogCsv) {
      const r = await fetch(state.config.catalogCsv);
      if (r.ok) {
        const rows = parseCSV(await r.text());
        if (rows.length > 1) {
          state.catalog = rows.slice(1).map((c, idx) => ({
            id: c[0] || ('PRD-' + (idx + 1)),
            category: c[1] || '02. Общестрой и кладка',
            sub: c[2] || '',
            name: c[3] || c[1] || 'Позиция ' + (idx + 1),
            unit: c[4] || 'шт.',
            supplier: c[5] || '',
            price: c[6] || ''
          })).filter(x => x.name);
        }
      }
    }
  } catch (e) {}

  try {
    if (state.config.objectsCsv) {
      const r = await fetch(state.config.objectsCsv);
      if (r.ok) {
        const rows = parseCSV(await r.text());
        if (rows.length > 1) {
          const remoteObjs = rows.slice(1).map((c, idx) => ({
            id: c[0] || ('OBJ-' + (idx + 1)),
            name: c[1] || 'Объект ' + (idx + 1),
            address: c[2] || '',
            foreman: c[3] || '',
            status: (c[4] || 'active').toLowerCase().includes('арх') ? 'archived' : 'active'
          })).filter(x => x.name);
          if (remoteObjs.length > 0) {
            state.objects = remoteObjs;
            if (state.activeObjId && !state.objects.some(o => o.id === state.activeObjId && o.status === 'active')) {
              state.activeObjId = null;
            }
          }
        }
      }
    }
  } catch (e) {}

  try {
    if (state.config.ordersCsv) {
      const r = await fetch(state.config.ordersCsv);
      if (r.ok) {
        const rows = parseCSV(await r.text());
        if (rows.length > 1) {
          const remoteOrders = rows.slice(1).map((c, idx) => ({
            id: c[0] || ('ORD-' + (idx + 1)),
            createdAt: c[1] || '',
            objId: c[2] || '',
            objName: c[3] || 'Объект',
            foreman: c[4] || '',
            deliveryDate: c[5] || '',
            itemsText: c[6] || '',
            comment: c[7] || '',
            status: normalizeStatus(c[8] || 'new')
          })).filter(x => x.itemsText || x.objName);
          if (remoteOrders.length > 0) {
            const localOnly = state.orders.filter(lo => !remoteOrders.some(ro => ro.id === lo.id));
            state.orders = remoteOrders.concat(localOnly);
          }
        }
      }
    }
  } catch (e) {}

  try {
    if (state.config.suppliersCsv) {
      const r = await fetch(state.config.suppliersCsv);
      if (r.ok) {
        const rows = parseCSV(await r.text());
        if (rows.length > 1) {
          state.suppliers = rows.slice(1).map((c, idx) => ({
            id: 'SUP-' + (idx + 1),
            category: c[0] || '',
            company: c[1] || c[0] || 'Поставщик ' + (idx + 1),
            manager: c[2] || '',
            phone: c[3] || '',
            telegram: c[4] || '',
            viber: c[5] || '',
            note: c[6] || ''
          })).filter(x => x.company);
        }
      }
    }
  } catch (e) {}

  saveState();
  renderAll();
}

function normalizeStatus(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('дост') || s.includes('вып') || s.includes('done') || s.includes('закр')) return 'done';
  if (s.includes('раб') || s.includes('work') || s.includes('проц')) return 'work';
  return 'new';
}

function styleTopRoleButton() {
  const btn = document.getElementById('roleSwitcherBtn') || document.querySelector('[onclick*="openRoleModal"]');
  if (!btn) return;
  const meta = ROLE_META[state.role] || ROLE_META.worker;
  btn.textContent = meta.label + ' ▾';
  btn.style.cssText = 'appearance:none;-webkit-appearance:none;background:#1e293b;color:#f8fafc;border:1px solid rgba(249,115,22,0.55);border-radius:999px;padding:6px 12px;font-size:13px;font-weight:600;display:inline-flex;align-items:center;gap:6px;box-shadow:0 2px 8px rgba(0,0,0,0.25);cursor:pointer;';
}

function updateRoleModalUI() {
  const modal = document.getElementById('roleModal');
  if (!modal) return;
  const cards = modal.querySelectorAll('[onclick*="selectRoleAttempt"]');
  cards.forEach((card, i) => {
    const attr = card.getAttribute('onclick') || '';
    let rKey = 'worker';
    if (attr.includes('supply') || i === 1) rKey = 'supply';
    else if (attr.includes('director') || i === 2) rKey = 'director';
    const meta = ROLE_META[rKey];
    const isCurrent = state.role === rKey;
    card.style.cssText = 'background:' + (isCurrent ? 'rgba(249,115,22,0.14)' : '#1e293b') + ';border:1px solid ' + (isCurrent ? '#f97316' : 'rgba(148,163,184,0.2)') + ';border-radius:12px;padding:12px 14px;margin-bottom:10px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;color:#f8fafc;';
    card.innerHTML = '<div><div style="font-weight:700;font-size:15px;margin-bottom:2px;">' + meta.label + (rKey !== 'worker' ? ' 🔒' : '') + '</div><div style="font-size:12px;color:#94a3b8;">' + meta.desc + '</div></div>' + (isCurrent ? '<span style="color:#f97316;font-weight:700;font-size:12px;">Активно</span>' : '');
  });
}

function updateBottomNav() {
  const nav = document.querySelector('.bottom-nav') || document.querySelector('nav');
  if (!nav) return;
  const btns = Array.from(nav.querySelectorAll('button, .nav-item, [onclick*="switchTab"]'));
  const allowedByRole = {
    worker: ['objects', 'catalog', 'cart'],
    supply: ['orders', 'catalog', 'suppliers'],
    director: ['objects', 'orders', 'archive']
  };
  const allowed = allowedByRole[state.role] || allowedByRole.worker;

  btns.forEach(b => {
    const oc = (b.getAttribute('onclick') || '').toLowerCase();
    const txt = (b.textContent || '').toLowerCase();
    let t = '';
    if (oc.includes("'objects'") || oc.includes('"objects"') || txt.includes('меню') || txt.includes('объект')) t = 'objects';
    else if (oc.includes("'catalog'") || oc.includes('"catalog"') || txt.includes('каталог')) t = 'catalog';
    else if (oc.includes("'cart'") || oc.includes('"cart"') || txt.includes('корзин')) t = 'cart';
    else if (oc.includes("'orders'") || oc.includes('"orders"') || txt.includes('заявк')) t = 'orders';
    else if (oc.includes("'suppliers'") || oc.includes('"suppliers"') || txt.includes('поставщ')) t = 'suppliers';
    else if (oc.includes("'archive'") || oc.includes('"archive"') || txt.includes('архив')) t = 'archive';

    if (t && !allowed.includes(t)) {
      b.style.display = 'none';
    } else if (t) {
      b.style.display = 'flex';
      b.classList.toggle('active', state.tab === t);
    }
  });
}

function applyRole(roleKey) {
  state.role = roleKey;
  state.pendingRole = null;
  const pinBox = document.getElementById('rolePinSection') || document.getElementById('dynamicPinBox');
  if (pinBox) pinBox.style.display = 'none';
  const pinInp = document.getElementById('rolePinInput') || document.getElementById('dynamicPinInput');
  if (pinInp) pinInp.value = '';

  const modal = document.getElementById('roleModal');
  if (modal) modal.style.display = 'none';

  if (roleKey === 'supply') state.tab = 'orders';
  else state.tab = 'objects';

  renderAll();
}

function openRoleModal() {
  const modal = document.getElementById('roleModal');
  if (!modal) return;
  state.pendingRole = null;
  const pinBox = document.getElementById('rolePinSection') || document.getElementById('dynamicPinBox');
  if (pinBox) pinBox.style.display = 'none';
  updateRoleModalUI();
  modal.style.display = 'flex';
}

function selectRoleAttempt(roleKey) {
  const rk = String(roleKey || '').toLowerCase();
  if (!rk || rk === 'worker' || rk === 'foreman' || rk === 'prorab' || rk === 'responsible' || rk === 'objects') {
    applyRole('worker');
    return;
  }
  const target = (rk.includes('dir') || rk.includes('control')) ? 'director' : 'supply';
  state.pendingRole = target;

  const modal = document.getElementById('roleModal');
  if (!modal) return;
  let pinBox = document.getElementById('rolePinSection') || document.getElementById('dynamicPinBox');
  if (!pinBox) {
    const content = modal.querySelector('.modal-content') || modal.firstElementChild;
    pinBox = document.createElement('div');
    pinBox.id = 'dynamicPinBox';
    pinBox.style.cssText = 'margin-top:12px;padding:12px;background:#0f172a;border:1px solid #f97316;border-radius:12px;';
    pinBox.innerHTML = '<div id="dynamicPinLabel" style="font-size:13px;color:#f8fafc;margin-bottom:8px;font-weight:600;"></div>' +
      '<div style="display:flex;gap:8px;">' +
      '<input id="dynamicPinInput" type="password" inputmode="numeric" maxlength="4" placeholder="PIN" style="flex:1;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:8px;padding:10px;font-size:16px;text-align:center;letter-spacing:4px;">' +
      '<button type="button" onclick="confirmRolePin()" style="background:#f97316;color:#fff;border:none;border-radius:8px;padding:10px 16px;font-weight:700;cursor:pointer;">Войти</button>' +
      '</div>';
    if (content) content.appendChild(pinBox);
  }
  const lbl = document.getElementById('dynamicPinLabel') || pinBox.querySelector('label, div');
  if (lbl) lbl.textContent = 'Введите PIN-код для режима «' + ROLE_META[target].short + '»:';
  pinBox.style.display = 'block';
  const inp = document.getElementById('rolePinInput') || document.getElementById('dynamicPinInput');
  if (inp) {
    inp.value = '';
    setTimeout(() => inp.focus(), 50);
  }
}

function confirmRolePin() {
  if (!state.pendingRole) return;
  const inp = document.getElementById('rolePinInput') || document.getElementById('dynamicPinInput');
  const val = inp ? inp.value.trim() : '';
  const expected = state.pendingRole === 'director' ? (state.config.pinDirector || '2222') : (state.config.pinSupply || '1111');
  if (val === expected) {
    applyRole(state.pendingRole);
  } else {
    alert('Неверный PIN-код');
    if (inp) { inp.value = ''; inp.focus(); }
  }
}

function switchTab(tabName) {
  state.tab = tabName;
  if (tabName === 'catalog') state.selectedCategory = null;
  renderAll();
}

function goHome() {
  state.tab = state.role === 'supply' ? 'orders' : 'objects';
  state.selectedCategory = null;
  renderAll();
}

function openNewObjModal() {
  const m = document.getElementById('newObjModal');
  if (m) m.style.display = 'flex';
}

function openSettingsModal() {
  const m = document.getElementById('settingsModal');
  if (!m) return;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
  setVal('cfgCatalogCsv', state.config.catalogCsv);
  setVal('cfgObjectsCsv', state.config.objectsCsv);
  setVal('cfgOrdersCsv', state.config.ordersCsv);
  setVal('cfgSuppliersCsv', state.config.suppliersCsv);
  setVal('cfgWebhookUrl', state.config.webhookUrl);
  setVal('cfgPinSupply', state.config.pinSupply);
  setVal('cfgPinDirector', state.config.pinDirector);
  m.style.display = 'flex';
}

function saveSettings() {
  const getVal = (id, def) => { const el = document.getElementById(id); return el ? el.value.trim() : def; };
  state.config.catalogCsv = getVal('cfgCatalogCsv', state.config.catalogCsv);
  state.config.objectsCsv = getVal('cfgObjectsCsv', state.config.objectsCsv);
  state.config.ordersCsv = getVal('cfgOrdersCsv', state.config.ordersCsv);
  state.config.suppliersCsv = getVal('cfgSuppliersCsv', state.config.suppliersCsv);
  state.config.webhookUrl = getVal('cfgWebhookUrl', state.config.webhookUrl);
  state.config.pinSupply = getVal('cfgPinSupply', '1111') || '1111';
  state.config.pinDirector = getVal('cfgPinDirector', '2222') || '2222';
  saveState();
  const m = document.getElementById('settingsModal');
  if (m) m.style.display = 'none';
  syncAllData();
}

function closeModalOnBg(e) {
  if (e && e.target && e.target.classList && (e.target.classList.contains('modal') || e.target.classList.contains('modal-overlay'))) {
    e.target.style.display = 'none';
  }
}

function createNewObject() {
  const nameEl = document.getElementById('newObjName');
  const addrEl = document.getElementById('newObjAddress');
  const foreEl = document.getElementById('newObjForeman');
  const name = nameEl ? nameEl.value.trim() : '';
  if (!name) { alert('Введите название объекта'); return; }
  const obj = {
    id: 'OBJ-' + Date.now().toString().slice(-6),
    name: name,
    address: addrEl ? addrEl.value.trim() : '',
    foreman: foreEl ? foreEl.value.trim() : '',
    status: 'active'
  };
  state.objects.unshift(obj);
  state.activeObjId = obj.id;
  if (nameEl) nameEl.value = '';
  if (addrEl) addrEl.value = '';
  if (foreEl) foreEl.value = '';
  saveState();
  const m = document.getElementById('newObjModal');
  if (m) m.style.display = 'none';
  renderAll();
}

function selectObject(objId) {
  state.activeObjId = objId;
  saveState();
  renderAll();
}

function archiveObject(objId) {
  const obj = state.objects.find(o => o.id === objId);
  if (!obj) return;
  if (!confirm('Закрыть объект «' + obj.name + '» и перенести в архив?')) return;
  obj.status = 'archived';
  if (state.activeObjId === objId) state.activeObjId = null;
  saveState();
  renderAll();
}

function addToCart(itemObj) {
  const existing = state.cart.find(c => c.name === itemObj.name && c.unit === itemObj.unit);
  if (existing) existing.qty += (itemObj.qty || 1);
  else {
    state.cart.push({
      id: itemObj.id || ('ITM-' + Date.now()),
      category: itemObj.category || '02. Общестрой и кладка',
      name: itemObj.name,
      unit: itemObj.unit || 'шт.',
      qty: itemObj.qty || 1,
      date: itemObj.date || state.cartDate
    });
  }
  saveState();
  renderAll();
}

function updateCartQty(idx, delta) {
  if (!state.cart[idx]) return;
  state.cart[idx].qty += delta;
  if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
  saveState();
  renderAll();
}

function updateCartItemDate(idx, newDate) {
  if (!state.cart[idx]) return;
  state.cart[idx].date = newDate;
  saveState();
}

function setAllCartDates(newDate) {
  state.cartDate = newDate;
  state.cart.forEach(c => { c.date = newDate; });
  saveState();
  renderAll();
}

async function submitCartOrder(customItems) {
  const activeObj = state.objects.find(o => o.id === state.activeObjId);
  if (!activeObj) {
    alert('Сначала выберите объект в разделе «Объекты»!');
    state.tab = 'objects';
    renderAll();
    return;
  }
  const items = customItems || state.cart;
  if (!items.length) { alert('Список заказа пуст'); return; }

  const commentEl = document.getElementById('cartComment');
  const comment = commentEl ? commentEl.value.trim() : '';
  const itemsText = items.map(i => '• ' + i.name + ' — ' + i.qty + ' ' + i.unit + (i.date ? ' (на ' + i.date + ')' : '')).join('\n');
  const order = {
    id: 'ORD-' + Date.now().toString().slice(-6),
    createdAt: new Date().toLocaleString('ru-RU'),
    objId: activeObj.id,
    objName: activeObj.name,
    foreman: activeObj.foreman || 'Ответственный',
    deliveryDate: items[0].date || state.cartDate,
    itemsText: itemsText,
    categories: Array.from(new Set(items.map(i => i.category))),
    comment: comment,
    status: 'new'
  };

  state.orders.unshift(order);
  if (!customItems) {
    state.cart = [];
    if (commentEl) commentEl.value = '';
  }
  saveState();

  if (state.config.webhookUrl) {
    try {
      await fetch(state.config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ event: 'new_order' }, order))
      });
    } catch (e) {}
  }

  alert('✅ Заявка ' + order.id + ' отправлена в снабжение!');
  state.tab = 'objects';
  renderAll();
}

function setOrderStatus(orderId, newStatus) {
  const ord = state.orders.find(o => o.id === orderId);
  if (!ord) return;
  ord.status = newStatus;
  saveState();
  renderAll();
}

function sendOrderToSupplier(orderId, supplierId, channel) {
  const ord = state.orders.find(o => o.id === orderId);
  const sup = state.suppliers.find(s => s.id === supplierId);
  if (ord && ord.status === 'new') {
    ord.status = 'work';
    saveState();
  }
  const text = 'Заявка ' + (ord ? ord.id : '') + '\nОбъект: ' + (ord ? ord.objName : '') + '\nДата поставки: ' + (ord ? ord.deliveryDate : '') + '\n\nПозиции:\n' + (ord ? ord.itemsText : '');
  if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});

  if (sup) {
    const cleanPhone = (sup.phone || '').replace(/[^0-9+]/g, '');
    if (channel === 'tg' && sup.telegram) {
      const tgUser = sup.telegram.replace('@', '').replace('https://t.me/', '');
      window.open('https://t.me/' + tgUser + '?text=' + encodeURIComponent(text), '_blank');
    } else if (channel === 'viber' && cleanPhone) {
      window.open('viber://chat?number=' + encodeURIComponent(cleanPhone), '_blank');
    } else if (channel === 'call' && cleanPhone) {
      window.location.href = 'tel:' + cleanPhone;
    } else {
      alert('Текст заявки скопирован в буфер обмена для ' + sup.company);
    }
  }
  renderAll();
}

function getMatchingSuppliers(categoryOrText) {
  if (!state.suppliers.length) return [];
  const q = String(categoryOrText || '').toLowerCase();
  const matches = state.suppliers.filter(s => {
    const sc = (s.category || '').toLowerCase();
    return sc && (q.includes(sc) || sc.includes(q.slice(0, 10)));
  });
  return matches.length ? matches : state.suppliers.slice(0, 3);
}

function renderSupplierBadges(suppliers, orderId, itemTitle) {
  if (!suppliers.length) return '';
  return '<div style="margin-top:8px;padding-top:8px;border-top:1px dashed rgba(148,163,184,0.25);">' +
    suppliers.map(s => {
      const btns = [];
      if (s.phone) btns.push('<button type="button" onclick="' + (orderId ? "sendOrderToSupplier('" + orderId + "','" + s.id + "','call')" : "window.location.href='tel:" + s.phone + "'") + '" style="background:#1e293b;color:#38bdf8;border:1px solid #38bdf8;border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer;">📞 ' + s.phone + '</button>');
      if (s.telegram) btns.push('<button type="button" onclick="' + (orderId ? "sendOrderToSupplier('" + orderId + "','" + s.id + "','tg')" : "window.open('https://t.me/" + s.telegram.replace('@','') + "','_blank')") + '" style="background:#0284c7;color:#fff;border:none;border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer;">Telegram</button>');
      if (s.viber) btns.push('<button type="button" onclick="' + (orderId ? "sendOrderToSupplier('" + orderId + "','" + s.id + "','viber')" : "window.open('viber://chat?number=" + encodeURIComponent(s.viber) + "','_blank')") + '" style="background:#7c3aed;color:#fff;border:none;border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer;">Viber</button>');
      return '<div style="background:rgba(15,23,42,0.7);border-radius:8px;padding:8px;margin-bottom:6px;">' +
        '<div style="font-size:12px;font-weight:700;color:#f8fafc;">🏢 ' + s.company + (s.manager ? ' <span style="color:#94a3b8;font-weight:400;">(' + s.manager + ')</span>' : '') + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">' + btns.join('') + '</div></div>';
    }).join('') + '</div>';
}

function renderObjectsView(container) {
  const isDirector = state.role === 'director';
  const activeObjs = state.objects.filter(o => o.status !== 'archived');
  const selectedObj = activeObjs.find(o => o.id === state.activeObjId);

  let html = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
    '<h2 style="margin:0;font-size:18px;">' + (isDirector ? '📊 Контроль объектов' : '🏗️ Выберите объект') + '</h2>' +
    '<button type="button" onclick="openNewObjModal()" style="background:#f97316;color:#fff;border:none;border-radius:10px;padding:8px 12px;font-weight:700;font-size:13px;cursor:pointer;">＋ Новый объект</button></div>';

  if (selectedObj) {
    const objOrders = state.orders.filter(o => o.objId === selectedObj.id || o.objName === selectedObj.name);
    html += '<div style="background:#1e293b;border:1px solid #f97316;border-radius:14px;padding:14px;margin-bottom:14px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:start;">' +
      '<div><div style="font-size:11px;color:#f97316;font-weight:700;">АКТИВНЫЙ ОБЪЕКТ</div>' +
      '<div style="font-size:17px;font-weight:700;margin:2px 0;">' + selectedObj.name + '</div>' +
      (selectedObj.address ? '<div style="font-size:12px;color:#94a3b8;">📍 ' + selectedObj.address + '</div>' : '') + '</div>' +
      '<button type="button" onclick="selectObject(null)" style="background:transparent;color:#94a3b8;border:1px solid #475569;border-radius:8px;padding:4px 8px;font-size:12px;cursor:pointer;">Сменить</button></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px;">' +
      (!isDirector ? '<button type="button" onclick="switchTab(\'catalog\')" style="flex:1;background:#f97316;color:#fff;border:none;border-radius:10px;padding:10px;font-weight:700;font-size:13px;cursor:pointer;">🧱 Выбрать для закупки</button>' : '') +
      (isDirector ? '<button type="button" onclick="archiveObject(\'' + selectedObj.id + '\')" style="flex:1;background:#334155;color:#f8fafc;border:1px solid #64748b;border-radius:10px;padding:10px;font-weight:600;font-size:13px;cursor:pointer;">📦 Закрыть объект в архив</button>' : '') +
      '</div>' +
      '<div style="margin-top:14px;padding-top:10px;border-top:1px solid rgba(148,163,184,0.2);">' +
      '<div style="font-size:13px;font-weight:700;margin-bottom:8px;">📋 История заявок по объекту (' + objOrders.length + ')</div>' +
      (objOrders.length ? objOrders.map(o => {
        const stLabel = o.status === 'done' ? '✅ Доставлено' : (o.status === 'work' ? '🚚 В работе' : '🆕 Новая');
        return '<div style="background:#0f172a;border-radius:10px;padding:10px;margin-bottom:8px;font-size:12px;">' +
          '<div style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:4px;"><span>' + o.id + ' • на ' + (o.deliveryDate || '—') + '</span><span>' + stLabel + '</span></div>' +
          '<div style="white-space:pre-line;color:#cbd5e1;">' + o.itemsText + '</div></div>';
      }).join('') : '<div style="font-size:12px;color:#94a3b8;">По этому объекту заявок ещё не было.</div>') +
      '</div></div>';
  }

  activeObjs.forEach(o => {
    const objOrders = state.orders.filter(x => x.objId === o.id || x.objName === o.name);
    const inWork = objOrders.filter(x => x.status === 'work').length;
    const done = objOrders.filter(x => x.status === 'done').length;
    const isSel = o.id === state.activeObjId;
    html += '<div onclick="selectObject(\'' + o.id + '\')" style="background:#1e293b;border:1px solid ' + (isSel ? '#f97316' : 'rgba(148,163,184,0.2)') + ';border-radius:12px;padding:12px;margin-bottom:8px;cursor:pointer;">' +
      '<div style="font-weight:700;font-size:15px;">' + o.name + '</div>' +
      (o.address ? '<div style="font-size:12px;color:#94a3b8;margin-top:2px;">📍 ' + o.address + '</div>' : '') +
      '<div style="font-size:11px;color:#38bdf8;margin-top:6px;">Заявок: ' + objOrders.length + ' • В работе: ' + inWork + ' • Выполнено: ' + done + '</div></div>';
  });

  if (!activeObjs.length) {
    html += '<div style="text-align:center;color:#94a3b8;padding:30px 10px;">Нет открытых объектов. Нажмите «＋ Новый объект».</div>';
  }
  container.innerHTML = html;
}

function renderCatalogView(container) {
  const isSupplyOrDir = state.role === 'supply' || state.role === 'director';
  const categories = Array.from(new Set(state.catalog.map(c => c.category)));
  if (!categories.includes('12. Двери и фурнитура')) categories.push('12. Двери и фурнитура');
  if (!categories.includes('Спецтехника и автовышка')) categories.push('Спецтехника и автовышка');

  let html = '<div style="margin-bottom:12px;">' +
    '<input type="text" value="' + state.searchQuery.replace(/"/g, '&quot;') + '" oninput="state.searchQuery=this.value;renderAll()" placeholder="🔍 Поиск материала..." style="width:100%;box-sizing:border-box;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:10px;padding:10px 12px;font-size:16px;"></div>';

  if (state.selectedCategory || state.searchQuery.trim()) {
    html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
      '<button type="button" onclick="state.selectedCategory=null;state.searchQuery=\'\';renderAll()" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:12px;cursor:pointer;">← Все категории</button>' +
      '<span style="font-size:13px;font-weight:700;color:#f97316;">' + (state.selectedCategory || 'Результаты поиска') + '</span></div>';

    if (typeof window.renderSpecialCategoryForm === 'function' && state.selectedCategory) {
      const specialHtml = window.renderSpecialCategoryForm(state.selectedCategory);
      if (specialHtml) html += '<div style="margin-bottom:12px;">' + specialHtml + '</div>';
    }

    const q = state.searchQuery.trim().toLowerCase();
    const items = state.catalog.filter(i => {
      if (q) return i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q);
      return i.category === state.selectedCategory;
    });

    items.forEach((item, idx) => {
      const sups = isSupplyOrDir ? getMatchingSuppliers(item.category + ' ' + item.name) : [];
      html += '<div style="background:#1e293b;border:1px solid rgba(148,163,184,0.2);border-radius:12px;padding:12px;margin-bottom:8px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
        '<div style="flex:1;"><div style="font-weight:600;font-size:14px;">' + item.name + '</div>' +
        '<div style="font-size:11px;color:#94a3b8;">Ед. изм.: ' + item.unit + (isSupplyOrDir && item.price ? ' • ' + item.price + ' грн' : '') + '</div></div>' +
        (state.role === 'worker' ? '<button type="button" onclick="addToCart({id:\'' + item.id + '\',category:\'' + item.category.replace(/'/g, '') + '\',name:\'' + item.name.replace(/'/g, '') + '\',unit:\'' + item.unit + '\',qty:1})" style="background:#f97316;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-weight:700;font-size:13px;cursor:pointer;">＋ В корзину</button>' : '') +
        '</div>' +
        (isSupplyOrDir ? renderSupplierBadges(sups, null, item.name) : '') +
        '</div>';
    });
  } else {
    html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
      categories.map(cat => '<div onclick="state.selectedCategory=\'' + cat.replace(/'/g, '') + '\';renderAll()" style="background:#1e293b;border:1px solid rgba(249,115,22,0.3);border-radius:12px;padding:14px 10px;font-weight:600;font-size:13px;cursor:pointer;display:flex;align-items:center;min-height:46px;">' + cat + '</div>').join('') +
      '</div>';
  }
  container.innerHTML = html;
}

function renderCartView(container) {
  let html = '<h2 style="margin:0 0 12px;font-size:18px;">🛒 Корзина заказа</h2>' +
    '<div style="background:#1e293b;border-radius:12px;padding:10px 12px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">' +
    '<span style="font-size:13px;font-weight:600;">📅 Дата поставки:</span>' +
    '<input type="date" value="' + state.cartDate + '" onchange="setAllCartDates(this.value)" style="background:#0f172a;color:#fff;border:1px solid #475569;border-radius:8px;padding:6px 8px;font-size:14px;"></div>';

  if (!state.cart.length) {
    html += '<div style="text-align:center;color:#94a3b8;padding:30px 10px;">Корзина пуста. Перейдите в «Каталог» для добавления позиций.</div>';
  } else {
    state.cart.forEach((item, idx) => {
      html += '<div style="background:#1e293b;border:1px solid rgba(148,163,184,0.2);border-radius:12px;padding:10px 12px;margin-bottom:8px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
        '<div style="display:flex;align-items:center;gap:6px;">' +
        '<button type="button" onclick="updateCartQty(' + idx + ',-1)" style="background:#334155;color:#fff;border:none;border-radius:6px;width:28px;height:28px;font-weight:700;">-</button>' +
        '<span style="font-weight:700;min-width:24px;text-align:center;">' + item.qty + '</span>' +
        '<button type="button" onclick="updateCartQty(' + idx + ',1)" style="background:#f97316;color:#fff;border:none;border-radius:6px;width:28px;height:28px;font-weight:700;">+</button></div>' +
        '<div style="flex:1;font-size:13px;font-weight:600;">' + item.name + ' <span style="color:#94a3b8;">(' + item.unit + ')</span></div>' +
        '<input type="date" value="' + (item.date || state.cartDate) + '" onchange="updateCartItemDate(' + idx + ',this.value)" style="background:#0f172a;color:#cbd5e1;border:1px solid #334155;border-radius:6px;padding:4px;font-size:11px;"></div></div>';
    });
    html += '<textarea id="cartComment" placeholder="Комментарий к заказу..." style="width:100%;box-sizing:border-box;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:10px;padding:10px;font-size:15px;margin:8px 0;min-height:60px;"></textarea>' +
      '<button type="button" onclick="submitCartOrder()" style="width:100%;background:#f97316;color:#fff;border:none;border-radius:12px;padding:14px;font-weight:700;font-size:15px;cursor:pointer;">🚀 Отправить заявку в снабжение</button>';
  }
  container.innerHTML = html;
}

function renderOrdersView(container) {
  const canManage = state.role === 'supply' || state.role === 'director';
  const filters = [
    { k: 'all', l: 'Все' },
    { k: 'new', l: '🆕 Новые' },
    { k: 'work', l: '🚚 В работе' },
    { k: 'done', l: '✅ Доставлено' }
  ];

  let html = '<h2 style="margin:0 0 10px;font-size:18px;">📋 Заявки объектов</h2>';
  if (canManage) {
    html += '<div style="display:flex;gap:6px;margin-bottom:12px;overflow-x:auto;">' +
      filters.map(f => '<button type="button" onclick="state.orderFilter=\'' + f.k + '\';renderAll()" style="background:' + (state.orderFilter === f.k ? '#f97316' : '#1e293b') + ';color:#fff;border:1px solid ' + (state.orderFilter === f.k ? '#f97316' : '#334155') + ';border-radius:999px;padding:6px 12px;font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;">' + f.l + '</button>').join('') +
      '</div>';
  }

  const list = state.orders.filter(o => !canManage || state.orderFilter === 'all' || o.status === state.orderFilter);
  if (!list.length) {
    html += '<div style="text-align:center;color:#94a3b8;padding:30px 10px;">Заявок в этом разделе пока нет.</div>';
  } else {
    list.forEach(o => {
      const stLabel = o.status === 'done' ? '✅ Доставлено' : (o.status === 'work' ? '🚚 В работе' : '🆕 Новая');
      const sups = state.role === 'supply' ? getMatchingSuppliers((o.categories || []).join(' ') + ' ' + o.itemsText) : [];
      html += '<div style="background:#1e293b;border:1px solid rgba(148,163,184,0.25);border-radius:12px;padding:12px;margin-bottom:10px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
        '<span style="font-weight:700;color:#f97316;font-size:13px;">' + o.objName + '</span>' +
        '<span style="font-size:12px;font-weight:700;">' + stLabel + '</span></div>' +
        '<div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">' + o.id + ' • Поставка: ' + (o.deliveryDate || '—') + '</div>' +
        '<div style="white-space:pre-line;font-size:13px;color:#f8fafc;background:#0f172a;padding:8px;border-radius:8px;">' + o.itemsText + '</div>' +
        (o.comment ? '<div style="font-size:12px;color:#fbbf24;margin-top:6px;">💬 ' + o.comment + '</div>' : '') +
        (state.role === 'supply' ? renderSupplierBadges(sups, o.id, o.itemsText) : '') +
        (canManage && o.status !== 'done' ? '<div style="margin-top:8px;display:flex;gap:8px;">' +
          (o.status === 'new' ? '<button type="button" onclick="setOrderStatus(\'' + o.id + '\',\'work\')" style="flex:1;background:#0284c7;color:#fff;border:none;border-radius:8px;padding:8px;font-size:12px;font-weight:700;cursor:pointer;">🚚 В работу</button>' : '') +
          '<button type="button" onclick="setOrderStatus(\'' + o.id + '\',\'done\')" style="flex:1;background:#16a34a;color:#fff;border:none;border-radius:8px;padding:8px;font-size:12px;font-weight:700;cursor:pointer;">✅ Закрыть (Доставлено)</button></div>' : '') +
        '</div>';
    });
  }
  container.innerHTML = html;
}

function renderSuppliersView(container) {
  const q = state.supplierSearch.trim().toLowerCase();
  const list = state.suppliers.filter(s => !q || s.company.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || s.manager.toLowerCase().includes(q));
  let html = '<h2 style="margin:0 0 10px;font-size:18px;">🏢 База поставщиков</h2>' +
    '<input type="text" value="' + state.supplierSearch.replace(/"/g, '&quot;') + '" oninput="state.supplierSearch=this.value;renderAll()" placeholder="🔍 Поиск компании, категории или менеджера..." style="width:100%;box-sizing:border-box;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:10px;padding:10px 12px;font-size:16px;margin-bottom:12px;">';
  if (!list.length) {
    html += '<div style="text-align:center;color:#94a3b8;padding:30px 10px;">Список поставщиков пуст. Добавьте CSV-ссылку на лист «Поставщики» в настройках ⚙️.</div>';
  } else {
    html += renderSupplierBadges(list, null, '');
  }
  container.innerHTML = html;
}

function renderArchiveView(container) {
  const archived = state.objects.filter(o => o.status === 'archived');
  let html = '<h2 style="margin:0 0 12px;font-size:18px;">📦 Архив объектов</h2>';
  if (!archived.length) {
    html += '<div style="text-align:center;color:#94a3b8;padding:30px 10px;">Архив пуст.</div>';
  } else {
    archived.forEach(o => {
      html += '<div style="background:#1e293b;border:1px solid #334155;border-radius:12px;padding:12px;margin-bottom:8px;">' +
        '<div style="font-weight:700;font-size:15px;">' + o.name + '</div>' +
        (o.address ? '<div style="font-size:12px;color:#94a3b8;">📍 ' + o.address + '</div>' : '') + '</div>';
    });
  }
  container.innerHTML = html;
}

function renderAll() {
  styleTopRoleButton();
  updateBottomNav();

  const statusBanner = document.getElementById('activeObjectBanner') || document.querySelector('.status-bar');
  const activeObj = state.objects.find(o => o.id === state.activeObjId);
  if (statusBanner) {
    if (state.role === 'supply') {
      const newCnt = state.orders.filter(o => o.status === 'new').length;
      statusBanner.textContent = '🚚 Отдел снабжения • Новых заявок: ' + newCnt;
    } else if (activeObj) {
      statusBanner.textContent = '📍 Объект: ' + activeObj.name;
    } else {
      statusBanner.textContent = '⚠️ Объект не выбран';
    }
  }

  const cartBadge = document.getElementById('cartBadge');
  if (cartBadge) {
    const total = state.cart.reduce((s, i) => s + (i.qty || 1), 0);
    cartBadge.textContent = total;
    cartBadge.style.display = total > 0 ? 'inline-flex' : 'none';
  }

  const main = document.getElementById('mainContent') || document.querySelector('main') || document.getElementById('app');
  if (!main) return;
  if (state.tab === 'objects') renderObjectsView(main);
  else if (state.tab === 'catalog') renderCatalogView(main);
  else if (state.tab === 'cart') renderCartView(main);
  else if (state.tab === 'orders') renderOrdersView(main);
  else if (state.tab === 'suppliers') renderSuppliersView(main);
  else if (state.tab === 'archive') renderArchiveView(main);
}

window.openRoleModal = openRoleModal;
window.selectRoleAttempt = selectRoleAttempt;
window.confirmRolePin = confirmRolePin;
window.applyRole = applyRole;
window.switchTab = switchTab;
window.goHome = goHome;
window.openNewObjModal = openNewObjModal;
window.openSettingsModal = openSettingsModal;
window.saveSettings = saveSettings;
window.closeModalOnBg = closeModalOnBg;
window.createNewObject = createNewObject;
window.selectObject = selectObject;
window.archiveObject = archiveObject;
window.addToCart = addToCart;
window.updateCartQty = updateCartQty;
window.updateCartItemDate = updateCartItemDate;
window.setAllCartDates = setAllCartDates;
window.submitCartOrder = submitCartOrder;
window.setOrderStatus = setOrderStatus;
window.sendOrderToSupplier = sendOrderToSupplier;
window.renderAll = renderAll;

document.addEventListener('DOMContentLoaded', () => {
  loadState();
  renderAll();
  syncAllData();
});
