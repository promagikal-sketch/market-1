const DEFAULT_CFG = {
  catalogUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=2096435079&single=true&output=csv",
  objectsUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=101116422&single=true&output=csv",
  ordersUrl: "",
  suppliersUrl: "",
  webhookUrl: "https://hook.eu1.make.com/hf77qz3xvpmbvwb43u3xzy8bcf47nyrn",
  pinSupply: "1111",
  pinDirector: "2222"
};

const CAT_STYLES = [
  { icon: "🏠", bg: "rgba(239,68,68,0.12)", border: "rgba(239,68,68,0.35)", accent: "#f87171" },
  { icon: "🧱", bg: "rgba(249,115,22,0.12)", border: "rgba(249,115,22,0.35)", accent: "#fb923c" },
  { icon: "🪵", bg: "rgba(217,119,6,0.12)", border: "rgba(217,119,6,0.35)", accent: "#fbbf24" },
  { icon: "🏗️", bg: "rgba(234,179,8,0.12)", border: "rgba(234,179,8,0.35)", accent: "#facc15" },
  { icon: "⚡", bg: "rgba(132,204,22,0.12)", border: "rgba(132,204,22,0.35)", accent: "#a3e635" },
  { icon: "🚰", bg: "rgba(34,197,94,0.12)", border: "rgba(34,197,94,0.35)", accent: "#4ade80" },
  { icon: "🎨", bg: "rgba(20,184,166,0.12)", border: "rgba(20,184,166,0.35)", accent: "#2dd4bf" },
  { icon: "🚪", bg: "rgba(6,182,212,0.12)", border: "rgba(6,182,212,0.35)", accent: "#22d3ee" },
  { icon: "🪟", bg: "rgba(59,130,246,0.12)", border: "rgba(59,130,246,0.35)", accent: "#60a5fa" },
  { icon: "🔩", bg: "rgba(99,102,241,0.12)", border: "rgba(99,102,241,0.35)", accent: "#818cf8" },
  { icon: "🧰", bg: "rgba(168,85,247,0.12)", border: "rgba(168,85,247,0.35)", accent: "#c084fc" },
  { icon: "🧤", bg: "rgba(236,72,153,0.12)", border: "rgba(236,72,153,0.35)", accent: "#f472b6" }
];

let state = {
  cfg: Object.assign({}, DEFAULT_CFG),
  role: "foreman",
  pendingRole: null,
  objects: [],
  activeObjectId: null,
  catalog: [],
  orders: [],
  suppliers: [],
  cart: [],
  cartDateMode: "tomorrow",
  cartCustomDate: "",
  activeTab: "menu",
  selectedCategory: null,
  selectedSubcategory: "ALL",
  searchQuery: "",
  orderFilter: "ALL",
  supplierSearch: "",
  localQty: {}
};

function loadState() {
  try {
    const savedCfg = JSON.parse(localStorage.getItem("sm_cfg_v5") || "null");
    if (savedCfg) state.cfg = Object.assign({}, DEFAULT_CFG, savedCfg);
    state.role = localStorage.getItem("sm_role_v5") || "foreman";
    state.activeObjectId = localStorage.getItem("sm_active_obj_v5") || null;
    state.objects = JSON.parse(localStorage.getItem("sm_objects_v5") || "[]");
    state.catalog = JSON.parse(localStorage.getItem("sm_catalog_v5") || "[]");
    state.orders = JSON.parse(localStorage.getItem("sm_orders_v5") || "[]");
    state.suppliers = JSON.parse(localStorage.getItem("sm_suppliers_v5") || "[]");
    state.cart = JSON.parse(localStorage.getItem("sm_cart_v5") || "[]");
  } catch (e) {}
  if (!state.cartCustomDate) state.cartCustomDate = getOffsetDateISO(1);
}

function saveState() {
  try {
    localStorage.setItem("sm_cfg_v5", JSON.stringify(state.cfg));
    localStorage.setItem("sm_role_v5", state.role);
    if (state.activeObjectId) localStorage.setItem("sm_active_obj_v5", state.activeObjectId);
    else localStorage.removeItem("sm_active_obj_v5");
    localStorage.setItem("sm_objects_v5", JSON.stringify(state.objects));
    localStorage.setItem("sm_catalog_v5", JSON.stringify(state.catalog));
    localStorage.setItem("sm_orders_v5", JSON.stringify(state.orders));
    localStorage.setItem("sm_suppliers_v5", JSON.stringify(state.suppliers));
    localStorage.setItem("sm_cart_v5", JSON.stringify(state.cart));
  } catch (e) {}
}

function getOffsetDateISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

function formatDateRU(iso) {
  if (!iso) return "";
  const p = iso.split("-");
  return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : iso;
}

function getResolvedCartDate() {
  if (state.cartDateMode === "today") return formatDateRU(getOffsetDateISO(0)) + " (Сегодня)";
  if (state.cartDateMode === "tomorrow") return formatDateRU(getOffsetDateISO(1)) + " (Завтра)";
  return formatDateRU(state.cartCustomDate || getOffsetDateISO(1));
}

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function esc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseCSV(text) {
  const rows = [];
  let cur = [], val = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { val += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else val += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") { cur.push(val.trim()); val = ""; }
      else if (ch === "\n" || (ch === "\r" && next === "\n")) {
        if (ch === "\r") i++;
        cur.push(val.trim());
        if (cur.some(c => c !== "")) rows.push(cur);
        cur = []; val = "";
      } else val += ch;
    }
  }
  if (val !== "" || cur.length) {
    cur.push(val.trim());
    if (cur.some(c => c !== "")) rows.push(cur);
  }
  return rows;
}

async function syncAllData(manual) {
  const pill = document.getElementById("syncStatus");
  if (pill) { pill.textContent = "⏳ Синхронизация..."; pill.classList.remove("warn"); }
  try {
    const ts = "&_t=" + Date.now();
    if (state.cfg.catalogUrl) {
      const res = await fetch(state.cfg.catalogUrl + ts);
      if (res.ok) {
        const rows = parseCSV(await res.text());
        const items = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r[3]) continue;
          items.push({
            id: r[0] || "PRD-" + i,
            category: r[1] || "Прочее",
            subcategory: r[2] || "Общее",
            name: r[3],
            unit: r[4] || "шт."
          });
        }
        if (items.length) state.catalog = items;
      }
    }
    if (state.cfg.objectsUrl) {
      const res = await fetch(state.cfg.objectsUrl + ts);
      if (res.ok) {
        const rows = parseCSV(await res.text());
        const sheetObjs = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r[1]) continue;
          const st = (r[3] || "").toLowerCase();
          sheetObjs.push({
            id: r[0] || "OBJ-" + i,
            name: r[1],
            responsible: r[2] || "Не указан",
            archived: st.includes("архив") || st.includes("закрыт")
          });
        }
        const now = Date.now();
        const freshLocal = state.objects.filter(o => o._localCreated && (now - o._localCreated < 300000) && !sheetObjs.some(s => s.name === o.name));
        state.objects = sheetObjs.concat(freshLocal);
        if (state.activeObjectId && !state.objects.some(o => o.id === state.activeObjectId && !o.archived)) {
          state.activeObjectId = null;
        }
      }
    }
    if (state.cfg.ordersUrl) {
      const res = await fetch(state.cfg.ordersUrl + ts);
      if (res.ok) {
        const rows = parseCSV(await res.text());
        const remoteOrders = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r[0] && !r[3]) continue;
          remoteOrders.push({
            orderId: r[0] || "ORD-" + i,
            createdAt: r[1] || "",
            objectId: r[2] || "",
            objectName: r[3] || "Объект",
            responsible: r[4] || "",
            deliveryDate: r[5] || "",
            itemsText: r[6] || "",
            note: r[7] || "",
            status: r[8] || "Новая"
          });
        }
        const localOnly = state.orders.filter(lo => !remoteOrders.some(ro => ro.orderId === lo.orderId));
        state.orders = localOnly.concat(remoteOrders);
      }
    }
    if (state.cfg.suppliersUrl) {
      const res = await fetch(state.cfg.suppliersUrl + ts);
      if (res.ok) {
        const rows = parseCSV(await res.text());
        const sups = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r[0]) continue;
          sups.push({
            company: r[0],
            categories: r[1] || "",
            manager: r[2] || "",
            phone: r[3] || "",
            messenger: r[4] || "",
            note: r[5] || ""
          });
        }
        if (sups.length) state.suppliers = sups;
      }
    }
    saveState();
    renderAll();
    if (manual) showToast("✅ База обновлена");
  } catch (err) {
    if (pill) { pill.textContent = "⚠️ Офлайн"; pill.classList.add("warn"); }
    renderAll();
  }
}

function updateTopBar() {
  const roleMap = {
    foreman: "👷 Ответственный ▾",
    supply: "🚚 Снабженец ▾",
    director: "👔 Директор ▾"
  };
  const roleBtn = document.getElementById("roleSwitcherBtn");
  if (roleBtn) roleBtn.textContent = roleMap[state.role] || roleMap.foreman;

  const pill = document.getElementById("syncStatus");
  if (pill) pill.textContent = state.catalog.length + " поз.";

  const stText = document.getElementById("activeObjStatus");
  const stBtn = document.getElementById("changeObjBtn");
  const activeObj = state.objects.find(o => o.id === state.activeObjectId && !o.archived);
  if (stText) {
    if (activeObj) {
      stText.textContent = "✅ " + activeObj.name;
      stText.className = "status-text active-obj";
      if (stBtn) stBtn.textContent = "Сменить";
    } else {
      stText.textContent = "⚠ Объект не выбран";
      stText.className = "status-text browse";
      if (stBtn) stBtn.textContent = "Выбрать";
    }
  }
  updateCartBadge();
}

function updateCartBadge() {
  const badge = document.getElementById("cartBadge");
  if (!badge) return;
  const count = state.cart.length;
  badge.textContent = count;
  badge.style.display = count > 0 ? "flex" : "none";
}

function applyRoleUI() {
  const isStaff = state.role === "supply" || state.role === "director";
  const supNav = document.getElementById("navSuppliers");
  if (supNav) supNav.style.display = isStaff ? "flex" : "none";
  const archNav = document.getElementById("navArchive");
  if (archNav) archNav.style.display = state.role === "director" ? "flex" : "none";
  const newObjBtn = document.getElementById("btnOpenNewObj");
  if (newObjBtn) newObjBtn.style.display = (state.role === "foreman" || state.role === "director") ? "block" : "none";
  updateTopBar();
}

function openRoleModal() {
  const step1 = document.getElementById("roleSelectStep");
  const step2 = document.getElementById("rolePinStep");
  const pinInput = document.getElementById("rolePinInput");
  if (step1) step1.style.display = "block";
  if (step2) step2.style.display = "none";
  if (pinInput) pinInput.value = "";
  openModal("roleModal");
}

function selectRoleAttempt(targetRole) {
  if (targetRole === "foreman") {
    state.role = "foreman";
    saveState();
    closeModal("roleModal");
    applyRoleUI();
    switchTab("menu");
    showToast("Режим: 👷 Ответственный");
    return;
  }
  state.pendingRole = targetRole;
  const step1 = document.getElementById("roleSelectStep");
  const step2 = document.getElementById("rolePinStep");
  const title = document.getElementById("rolePinTitle");
  const pinInput = document.getElementById("rolePinInput");
  if (title) title.textContent = targetRole === "director" ? "PIN-код Директора" : "PIN-код Снабженца";
  if (step1) step1.style.display = "none";
  if (step2) step2.style.display = "block";
  if (pinInput) pinInput.value = "";
}

function backToRoleSelect() {
  const step1 = document.getElementById("roleSelectStep");
  const step2 = document.getElementById("rolePinStep");
  if (step1) step1.style.display = "block";
  if (step2) step2.style.display = "none";
}

function confirmRolePin() {
  const pinInput = document.getElementById("rolePinInput");
  const val = (pinInput ? pinInput.value : "").trim();
  const expected = state.pendingRole === "director" ? state.cfg.pinDirector : state.cfg.pinSupply;
  if (val !== expected) {
    showToast("❌ Неверный PIN-код");
    return;
  }
  state.role = state.pendingRole;
  state.pendingRole = null;
  saveState();
  closeModal("roleModal");
  applyRoleUI();
  switchTab(state.role === "supply" ? "orders" : "menu");
  showToast(state.role === "director" ? "Режим: 👔 Директор" : "Режим: 🚚 Снабженец");
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
  const target = document.getElementById("sec-" + tabName);
  if (target) target.classList.add("active");

  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  const navBtn = document.querySelector('.nav-btn[data-tab="' + tabName + '"]');
  if (navBtn) navBtn.classList.add("active");

  renderAll();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function goHome() {
  switchTab("menu");
}

function handleCatalogNavClick() {
  if (state.activeTab === "catalog" && state.selectedCategory) {
    backToCategories();
  } else {
    switchTab("catalog");
  }
}

function backToCategories() {
  state.selectedCategory = null;
  state.selectedSubcategory = "ALL";
  state.searchQuery = "";
  const sb = document.getElementById("catalogSearch");
  if (sb) sb.value = "";
  renderCatalog();
}

function openModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.add("open");
}

function closeModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.remove("open");
}

function closeModalOnBg(e, id) {
  if (e && e.target && e.target.id === id) closeModal(id);
}

function openNewObjModal() {
  const n = document.getElementById("newObjName");
  const r = document.getElementById("newObjResponsible");
  if (n) { n.value = ""; n.removeAttribute("placeholder"); }
  if (r) { r.value = ""; r.removeAttribute("placeholder"); }
  openModal("newObjModal");
}

function createNewObject() {
  const nameEl = document.getElementById("newObjName");
  const respEl = document.getElementById("newObjResponsible");
  const name = (nameEl ? nameEl.value : "").trim();
  const responsible = (respEl ? respEl.value : "").trim();
  if (!name || !responsible) {
    showToast("⚠️ Заполните название и ответственного");
    return;
  }
  const newObj = {
    id: "OBJ-" + Date.now(),
    name: name,
    responsible: responsible,
    archived: false,
    _localCreated: Date.now()
  };
  state.objects.unshift(newObj);
  state.activeObjectId = newObj.id;
  saveState();
  closeModal("newObjModal");

  if (state.cfg.webhookUrl) {
    fetch(state.cfg.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "new_object",
        objectId: newObj.id,
        objectName: newObj.name,
        foreman: newObj.responsible,
        responsible: newObj.responsible
      })
    }).catch(() => {});
  }

  backToCategories();
  switchTab("catalog");
  showToast("✅ Объект создан");
}

function openObjectDetail(objId) {
  const obj = state.objects.find(o => o.id === objId);
  if (!obj) return;
  const titleEl = document.getElementById("objDetailTitle");
  const bodyEl = document.getElementById("objDetailBody");
  if (titleEl) titleEl.textContent = obj.name;

  const objOrders = state.orders.filter(o => o.objectId === obj.id || o.objectName === obj.name);
  let histHtml = "";
  if (!objOrders.length) {
    histHtml = '<div class="empty-state" style="padding:18px;">По этому объекту ещё нет заявок</div>';
  } else {
    histHtml = objOrders.map(o => (
      '<div class="hist-card">' +
        '<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-bottom:4px;">' +
          '<span>' + esc(o.createdAt || o.orderId) + '</span>' +
          '<span style="color:#fdba74;font-weight:700;">' + esc(o.status || "Новая") + '</span>' +
        '</div>' +
        (o.deliveryDate ? '<div style="font-size:12px;color:#4ade80;margin-bottom:4px;">📅 Поставка: ' + esc(o.deliveryDate) + '</div>' : '') +
        '<div style="font-size:13px;white-space:pre-line;">' + esc(o.itemsText) + '</div>' +
      '</div>'
    )).join("");
  }

  let actionsHtml = "";
  if (!obj.archived) {
    actionsHtml += '<button class="btn-primary" style="margin-bottom:8px;" onclick="selectObjectForPurchase(\'' + esc(obj.id) + '\')">🧱 Выбрать для закупки</button>';
    if (state.role === "director") {
      actionsHtml += '<button class="btn-danger-outline" onclick="archiveObject(\'' + esc(obj.id) + '\')">📦 Закрыть объект и отправить в архив</button>';
    }
  } else if (state.role === "director") {
    actionsHtml += '<button class="btn-secondary" onclick="restoreObject(\'' + esc(obj.id) + '\')">♻️ Вернуть объект из архива</button>';
  }

  if (bodyEl) {
    bodyEl.innerHTML =
      '<div style="font-size:13px;color:var(--muted);margin-bottom:12px;">Ответственный: <strong style="color:var(--text);">' + esc(obj.responsible) + '</strong></div>' +
      actionsHtml +
      '<div style="font-size:13px;font-weight:800;margin:14px 0 8px;">📋 Уже заказано на объект (' + objOrders.length + ')</div>' +
      histHtml;
  }
  openModal("objDetailModal");
}

function selectObjectForPurchase(objId) {
  state.activeObjectId = objId;
  saveState();
  closeModal("objDetailModal");
  backToCategories();
  switchTab("catalog");
  showToast("✅ Объект выбран для закупки");
}

function archiveObject(objId) {
  const obj = state.objects.find(o => o.id === objId);
  if (!obj) return;
  obj.archived = true;
  if (state.activeObjectId === objId) state.activeObjectId = null;
  saveState();
  closeModal("objDetailModal");
  renderAll();
  showToast("📦 Объект отправлен в архив");
}

function restoreObject(objId) {
  const obj = state.objects.find(o => o.id === objId);
  if (!obj) return;
  obj.archived = false;
  saveState();
  closeModal("objDetailModal");
  renderAll();
  showToast("♻️ Объект восстановлен");
}

function renderObjectsList() {
  const list = document.getElementById("objectsList");
  if (!list) return;
  const activeObjs = state.objects.filter(o => !o.archived);
  if (!activeObjs.length) {
    list.innerHTML = '<div class="empty-state">Нет активных объектов. Нажмите «+ Создать новый объект» выше.</div>';
    return;
  }
  list.innerHTML = activeObjs.map(o => {
    const isSel = o.id === state.activeObjectId;
    return (
      '<div class="obj-card ' + (isSel ? 'selected' : '') + '" onclick="openObjectDetail(\'' + esc(o.id) + '\')">' +
        '<div class="obj-card-top">' +
          '<div class="obj-name">' + esc(o.name) + '</div>' +
          (isSel ? '<span class="obj-badge-active">Активен</span>' : '') +
        '</div>' +
        '<div class="obj-foreman">Ответственный: ' + esc(o.responsible) + '</div>' +
      '</div>'
    );
  }).join("");
}

function renderArchiveList() {
  const list = document.getElementById("archiveList");
  if (!list) return;
  const arch = state.objects.filter(o => o.archived);
  if (!arch.length) {
    list.innerHTML = '<div class="empty-state">Архив закрытых объектов пуст</div>';
    return;
  }
  list.innerHTML = arch.map(o => (
    '<div class="obj-card" onclick="openObjectDetail(\'' + esc(o.id) + '\')">' +
      '<div class="obj-card-top"><div class="obj-name">' + esc(o.name) + '</div><span style="font-size:11px;color:var(--muted);">В архиве</span></div>' +
      '<div class="obj-foreman">Ответственный: ' + esc(o.responsible) + '</div>' +
    '</div>'
  )).join("");
}

function onSearchInput(val) {
  state.searchQuery = (val || "").trim().toLowerCase();
  renderCatalog();
}

function openCategory(catName) {
  state.selectedCategory = catName;
  state.selectedSubcategory = "ALL";
  renderCatalog();
}

function selectSubcategory(sub) {
  state.selectedSubcategory = sub;
  renderCatalog();
}

function getAllCategories() {
  const map = {};
  state.catalog.forEach(item => {
    map[item.category] = (map[item.category] || 0) + 1;
  });
  const names = Object.keys(map).sort();
  if (!names.some(n => n.includes("Двери"))) names.push("🚪 Двери");
  if (!names.some(n => n.includes("Спецтехника"))) names.push("🏗️ Спецтехника");
  return names.map((name, idx) => {
    const st = CAT_STYLES[idx % CAT_STYLES.length];
    return { name: name, count: map[name] || 0, style: st };
  });
}

function renderCatalog() {
  const grid = document.getElementById("categoryGrid");
  const itemsWrap = document.getElementById("catalogItemsWrap");
  const backBar = document.getElementById("catBackBar");
  const catTitle = document.getElementById("currentCatTitle");
  const subRow = document.getElementById("subcategoryPills");
  const listEl = document.getElementById("catalogItemsList");
  if (!grid || !itemsWrap) return;

  if (state.searchQuery) {
    grid.style.display = "none";
    itemsWrap.style.display = "block";
    if (backBar) backBar.style.display = "flex";
    if (catTitle) catTitle.textContent = "Поиск: «" + state.searchQuery + "»";
    if (subRow) subRow.innerHTML = "";
    const found = state.catalog.filter(it =>
      it.name.toLowerCase().includes(state.searchQuery) ||
      it.category.toLowerCase().includes(state.searchQuery) ||
      it.subcategory.toLowerCase().includes(state.searchQuery)
    );
    if (listEl) listEl.innerHTML = renderItemsHTML(found, null);
    return;
  }

  if (!state.selectedCategory) {
    grid.style.display = "grid";
    itemsWrap.style.display = "none";
    if (backBar) backBar.style.display = "none";
    const cats = getAllCategories();
    grid.innerHTML = cats.map(c => {
      const cleanTitle = c.name.replace(/^\d+\.\s*/, "");
      const iconMatch = c.name.match(/^(\p{Emoji_Presentation}|\p{Extended_Pictographic})/u);
      const ico = iconMatch ? iconMatch[0] : c.style.icon;
      const textOnly = cleanTitle.replace(/^(\p{Emoji_Presentation}|\p{Extended_Pictographic})\s*/u, "");
      return (
        '<div class="cat-card" style="--cat-bg:' + c.style.bg + ';--cat-border:' + c.style.border + ';--cat-accent:' + c.style.accent + ';" onclick="openCategory(\'' + esc(c.name) + '\')">' +
          '<div class="cat-card-icon">' + ico + '</div>' +
          '<div class="cat-card-title">' + esc(textOnly) + '</div>' +
          '<div class="cat-card-count">' + (c.count ? c.count + ' поз.' : 'Конструктор') + '</div>' +
        '</div>'
      );
    }).join("");
    return;
  }

  grid.style.display = "none";
  itemsWrap.style.display = "block";
  if (backBar) backBar.style.display = "flex";
  if (catTitle) catTitle.textContent = state.selectedCategory;

  const catItems = state.catalog.filter(it => it.category === state.selectedCategory);
  const subs = Array.from(new Set(catItems.map(it => it.subcategory).filter(Boolean)));
  if (subRow) {
    if (subs.length > 1) {
      subRow.innerHTML = ['ALL'].concat(subs).map(s => (
        '<button class="pill ' + (state.selectedSubcategory === s ? 'active' : '') + '" onclick="selectSubcategory(\'' + esc(s) + '\')">' +
          (s === 'ALL' ? 'Все (' + catItems.length + ')' : esc(s)) +
        '</button>'
      )).join("");
    } else {
      subRow.innerHTML = "";
    }
  }

  const filtered = state.selectedSubcategory === "ALL"
    ? catItems
    : catItems.filter(it => it.subcategory === state.selectedSubcategory);

  if (listEl) listEl.innerHTML = renderItemsHTML(filtered, state.selectedCategory);
}

function renderItemsHTML(items, catName) {
  let specialHtml = "";
  if (window.SpecialsModule && typeof window.SpecialsModule.getSpecialCardsHTML === "function") {
    specialHtml = window.SpecialsModule.getSpecialCardsHTML(catName || "");
  }
  if (!items.length && !specialHtml) {
    return '<div class="empty-state">В этой категории пока нет позиций</div>';
  }
  const rowsHtml = items.map(it => {
    const q = state.localQty[it.id] || 1;
    const inCart = state.cart.find(c => c.id === it.id);
    return (
      '<div class="item-card">' +
        '<div>' +
          '<div class="item-name">' + esc(it.name) + '</div>' +
          '<div class="item-meta">' + esc(it.subcategory) + ' · ' + esc(it.unit) + '</div>' +
        '</div>' +
        '<div class="item-controls">' +
          '<div class="qty-box">' +
            '<button class="qty-btn" onclick="changeLocalQty(\'' + esc(it.id) + '\', -1)">−</button>' +
            '<input class="qty-input" type="number" min="1" value="' + q + '" onchange="setLocalQty(\'' + esc(it.id) + '\', this.value)">' +
            '<button class="qty-btn" onclick="changeLocalQty(\'' + esc(it.id) + '\', 1)">+</button>' +
          '</div>' +
          '<button class="add-btn ' + (inCart ? 'in-cart' : '') + '" onclick="addCatalogItemToCart(\'' + esc(it.id) + '\')">' +
            (inCart ? '✓ В корзине (' + inCart.qty + ')' : '+ В корзину') +
          '</button>' +
        '</div>' +
      '</div>'
    );
  }).join("");
  return specialHtml + rowsHtml;
}

function changeLocalQty(id, delta) {
  const next = Math.max(1, (state.localQty[id] || 1) + delta);
  state.localQty[id] = next;
  renderCatalog();
}

function setLocalQty(id, val) {
  state.localQty[id] = Math.max(1, parseInt(val, 10) || 1);
}

function addCatalogItemToCart(id) {
  const it = state.catalog.find(x => x.id === id);
  if (!it) return;
  const qty = state.localQty[id] || 1;
  addCustomItemToCart({
    id: it.id,
    name: it.name,
    category: it.category,
    unit: it.unit,
    qty: qty,
    itemDate: ""
  });
  renderCatalog();
}

function addCustomItemToCart(itemObj) {
  const existing = state.cart.find(c => c.id === itemObj.id && c.name === itemObj.name && (c.itemDate || "") === (itemObj.itemDate || ""));
  if (existing) {
    existing.qty += (itemObj.qty || 1);
  } else {
    state.cart.push({
      id: itemObj.id || "CUSTOM-" + Date.now(),
      name: itemObj.name,
      category: itemObj.category || "Спецпозиция",
      unit: itemObj.unit || "шт.",
      qty: itemObj.qty || 1,
      itemDate: itemObj.itemDate || ""
    });
  }
  saveState();
  updateCartBadge();
  showToast("✅ Добавлено в корзину");
}

function setCartDateMode(mode) {
  state.cartDateMode = mode;
  renderCart();
}

function setCartCustomDate(val) {
  state.cartCustomDate = val;
  state.cartDateMode = "custom";
  renderCart();
}

function setItemCartDate(idx, val) {
  if (!state.cart[idx]) return;
  state.cart[idx].itemDate = val;
  saveState();
  renderCart();
}

function updateCartItemQty(idx, delta) {
  if (!state.cart[idx]) return;
  const next = state.cart[idx].qty + delta;
  if (next <= 0) state.cart.splice(idx, 1);
  else state.cart[idx].qty = next;
  saveState();
  updateCartBadge();
  renderCart();
}

function removeCartItem(idx) {
  state.cart.splice(idx, 1);
  saveState();
  updateCartBadge();
  renderCart();
}

function clearCart() {
  state.cart = [];
  saveState();
  updateCartBadge();
  renderCart();
}

function renderCart() {
  const list = document.getElementById("cartItemsList");
  const objInfo = document.getElementById("cartObjectHeader");
  const dateChips = document.getElementById("cartDateChips");
  const customInput = document.getElementById("cartCustomDateInput");
  if (!list) return;

  const activeObj = state.objects.find(o => o.id === state.activeObjectId && !o.archived);
  if (objInfo) {
    objInfo.textContent = activeObj
      ? "Объект: " + activeObj.name + " (" + activeObj.responsible + ")"
      : "⚠️ Сначала выберите объект в разделе «Объекты»";
  }

  if (dateChips) {
    dateChips.innerHTML =
      '<button class="date-chip ' + (state.cartDateMode === 'today' ? 'active' : '') + '" onclick="setCartDateMode(\'today\')">Сегодня</button>' +
      '<button class="date-chip ' + (state.cartDateMode === 'tomorrow' ? 'active' : '') + '" onclick="setCartDateMode(\'tomorrow\')">Завтра</button>' +
      '<button class="date-chip ' + (state.cartDateMode === 'custom' ? 'active' : '') + '" onclick="setCartDateMode(\'custom\')">📅 Выбрать дату</button>';
  }
  if (customInput) {
    customInput.style.display = state.cartDateMode === "custom" ? "block" : "none";
    customInput.value = state.cartCustomDate || getOffsetDateISO(1);
  }

  if (!state.cart.length) {
    list.innerHTML = '<div class="empty-state">Корзина пуста. Добавьте материалы из каталога.</div>';
    return;
  }

  list.innerHTML = state.cart.map((c, idx) => (
    '<div class="cart-row">' +
      '<div class="cart-row-top">' +
        '<div>' +
          '<div class="cart-row-title">' + esc(c.name) + '</div>' +
          '<div class="cart-row-sub">' + esc(c.category) + ' · ' + c.qty + ' ' + esc(c.unit) + '</div>' +
        '</div>' +
        '<button class="del-btn" onclick="removeCartItem(' + idx + ')">✕</button>' +
      '</div>' +
      '<div class="cart-date-row">' +
        '<div class="qty-box">' +
          '<button class="qty-btn" onclick="updateCartItemQty(' + idx + ', -1)">−</button>' +
          '<span style="padding:0 10px;font-weight:800;">' + c.qty + '</span>' +
          '<button class="qty-btn" onclick="updateCartItemQty(' + idx + ', 1)">+</button>' +
        '</div>' +
        '<input type="date" value="' + esc(c.itemDate || "") + '" onchange="setItemCartDate(' + idx + ', this.value)" style="background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:6px 8px;font-size:14px;color-scheme:dark;">' +
      '</div>' +
    '</div>'
  )).join("");
}

function submitOrderPayload(itemsArr, deliveryDateStr, noteStr) {
  const activeObj = state.objects.find(o => o.id === state.activeObjectId && !o.archived);
  if (!activeObj) {
    showToast("⚠️ Сначала выберите объект!");
    switchTab("menu");
    return false;
  }
  const orderId = "ORD-" + Date.now().toString().slice(-6);
  const createdAt = new Date().toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const itemsText = itemsArr.map((it, i) => {
    const dPart = it.itemDate ? " [на " + formatDateRU(it.itemDate) + "]" : "";
    return (i + 1) + ". " + it.name + " — " + it.qty + " " + it.unit + dPart;
  }).join("\n");

  const payload = {
    event: "new_order",
    orderId: orderId,
    createdAt: createdAt,
    objectId: activeObj.id,
    objectName: activeObj.name,
    foreman: activeObj.responsible,
    responsible: activeObj.responsible,
    deliveryDate: deliveryDateStr,
    note: noteStr || "",
    items: itemsArr,
    itemsText: itemsText
  };

  state.orders.unshift({
    orderId: orderId,
    createdAt: createdAt,
    objectId: activeObj.id,
    objectName: activeObj.name,
    responsible: activeObj.responsible,
    deliveryDate: deliveryDateStr,
    items: itemsArr,
    itemsText: itemsText,
    note: noteStr || "",
    status: "Новая"
  });
  saveState();

  if (state.cfg.webhookUrl) {
    fetch(state.cfg.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).catch(() => {});
  }
  return true;
}

function sendCartOrder() {
  if (!state.cart.length) {
    showToast("⚠️ Корзина пуста");
    return;
  }
  const noteEl = document.getElementById("cartNoteInput");
  const note = noteEl ? noteEl.value.trim() : "";
  const delDate = getResolvedCartDate();
  if (submitOrderPayload(state.cart.slice(), delDate, note)) {
    state.cart = [];
    if (noteEl) noteEl.value = "";
    saveState();
    updateCartBadge();
    showToast("🚀 Заявка отправлена!");
    switchTab("orders");
  }
}

function setOrderFilter(st) {
  state.orderFilter = st;
  renderOrders();
}

function setOrderStatus(orderId, newStatus) {
  const o = state.orders.find(x => x.orderId === orderId);
  if (!o) return;
  o.status = newStatus;
  saveState();
  renderOrders();
  showToast("Статус: " + newStatus);
}

function copyOrderForSupplier(orderId, supCompany) {
  const o = state.orders.find(x => x.orderId === orderId);
  if (!o) return;
  const txt = "Заявка " + o.orderId + "\nОбъект: " + o.objectName + "\nПоставка: " + (o.deliveryDate || "по согласованию") + "\n\n" + o.itemsText;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).catch(() => {});
  }
  if (supCompany) {
    openSupplierModal(supCompany, txt);
  } else {
    showToast("📋 Текст заявки скопирован");
  }
}

function findMatchingSuppliers(order) {
  if (!state.suppliers.length) return [];
  const text = ((order.itemsText || "") + " " + (order.items || []).map(i => i.category || "").join(" ")).toLowerCase();
  return state.suppliers.filter(s => {
    const cats = (s.categories || "").toLowerCase().split(/[,;]/).map(x => x.trim()).filter(Boolean);
    return cats.some(c => text.includes(c.replace(/^\d+\.\s*/, "")));
  }).slice(0, 3);
}

function renderOrders() {
  const list = document.getElementById("ordersList");
  const filtersEl = document.getElementById("orderFilterPills");
  if (!list) return;

  const isStaff = state.role === "supply" || state.role === "director";
  if (filtersEl) {
    filtersEl.style.display = isStaff ? "flex" : "none";
    const tabs = ["ALL", "Новая", "В работе", "Доставлено"];
    filtersEl.innerHTML = tabs.map(t => (
      '<button class="pill ' + (state.orderFilter === t ? 'active' : '') + '" onclick="setOrderFilter(\'' + t + '\')">' +
        (t === "ALL" ? "Все (" + state.orders.length + ")" : t) +
      '</button>'
    )).join("");
  }

  let items = state.orders;
  if (isStaff && state.orderFilter !== "ALL") {
    items = items.filter(o => (o.status || "Новая") === state.orderFilter);
  }

  if (!items.length) {
    list.innerHTML = '<div class="empty-state">Заявок пока нет</div>';
    return;
  }

  list.innerHTML = items.map(o => {
    const matched = isStaff ? findMatchingSuppliers(o) : [];
    const supBtns = matched.length
      ? '<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">' +
          matched.map(s => '<button class="date-chip" onclick="copyOrderForSupplier(\'' + esc(o.orderId) + '\', \'' + esc(s.company) + '\')">🏢 ' + esc(s.company) + '</button>').join("") +
        '</div>'
      : "";

    const staffControls = isStaff
      ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;padding-top:8px;border-top:1px solid var(--border);">' +
          '<button class="date-chip" onclick="setOrderStatus(\'' + esc(o.orderId) + '\', \'В работе\')">🚚 В работу</button>' +
          '<button class="date-chip" onclick="setOrderStatus(\'' + esc(o.orderId) + '\', \'Доставлено\')">✅ Доставлено</button>' +
          '<button class="date-chip" onclick="copyOrderForSupplier(\'' + esc(o.orderId) + '\')">📋 Копировать</button>' +
        '</div>' + supBtns
      : "";

    return (
      '<div class="card-box">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
          '<strong style="font-size:14px;">' + esc(o.objectName) + '</strong>' +
          '<span class="obj-badge-active">' + esc(o.status || "Новая") + '</span>' +
        '</div>' +
        '<div style="font-size:12px;color:var(--muted);margin-bottom:6px;">' + esc(o.orderId) + ' · ' + esc(o.createdAt) + ' · Отв: ' + esc(o.responsible) + '</div>' +
        (o.deliveryDate ? '<div style="font-size:12px;color:#fdba74;font-weight:700;margin-bottom:6px;">📅 Поставка: ' + esc(o.deliveryDate) + '</div>' : '') +
        '<div style="font-size:13px;white-space:pre-line;line-height:1.45;">' + esc(o.itemsText) + '</div>' +
        (o.note ? '<div style="font-size:12px;color:var(--muted);margin-top:6px;">💬 ' + esc(o.note) + '</div>' : '') +
        staffControls +
      '</div>'
    );
  }).join("");
}

function onSupplierSearch(val) {
  state.supplierSearch = (val || "").trim().toLowerCase();
  renderSuppliers();
}

function renderSuppliers() {
  const list = document.getElementById("suppliersList");
  if (!list) return;
  if (!state.suppliers.length) {
    list.innerHTML = '<div class="empty-state">База поставщиков пуста. Укажите CSV-ссылку листа «Поставщики» в настройках ⚙️.</div>';
    return;
  }
  const filtered = state.supplierSearch
    ? state.suppliers.filter(s =>
        s.company.toLowerCase().includes(state.supplierSearch) ||
        s.categories.toLowerCase().includes(state.supplierSearch) ||
        s.manager.toLowerCase().includes(state.supplierSearch)
      )
    : state.suppliers;

  if (!filtered.length) {
    list.innerHTML = '<div class="empty-state">Поставщики не найдены</div>';
    return;
  }

  list.innerHTML = filtered.map(s => (
    '<div class="obj-card" onclick="openSupplierModal(\'' + esc(s.company) + '\')">' +
      '<div class="obj-card-top"><div class="obj-name">🏢 ' + esc(s.company) + '</div></div>' +
      (s.categories ? '<div class="obj-foreman">Категории: ' + esc(s.categories) + '</div>' : '') +
      (s.manager ? '<div class="obj-foreman">Менеджер: ' + esc(s.manager) + '</div>' : '') +
    '</div>'
  )).join("");
}

function openSupplierModal(companyName, copiedOrderText) {
  const sup = state.suppliers.find(s => s.company === companyName);
  if (!sup) return;
  const titleEl = document.getElementById("supDetailTitle");
  const bodyEl = document.getElementById("supDetailBody");
  if (titleEl) titleEl.textContent = sup.company;

  const cleanPhone = (sup.phone || "").replace(/[^\d+]/g, "");
  const msgRaw = (sup.messenger || "").trim();
  let msgUrl = "";
  if (msgRaw.startsWith("http")) msgUrl = msgRaw;
  else if (msgRaw.startsWith("@")) msgUrl = "https://t.me/" + msgRaw.slice(1);
  else if (msgRaw.toLowerCase().includes("viber") && cleanPhone) msgUrl = "viber://chat?number=" + encodeURIComponent(cleanPhone);
  else if (cleanPhone) msgUrl = "https://t.me/" + cleanPhone;

  if (bodyEl) {
    bodyEl.innerHTML =
      (copiedOrderText ? '<div class="preview-box"><div class="preview-label">✅ Текст заявки скопирован в буфер — вставьте в чат</div><div class="preview-text" style="white-space:pre-line;font-size:12px;">' + esc(copiedOrderText) + '</div></div>' : '') +
      '<div class="card-box">' +
        '<div style="margin-bottom:8px;"><strong>Менеджер:</strong> ' + esc(sup.manager || "Не указан") + '</div>' +
        '<div style="margin-bottom:8px;"><strong>Телефон:</strong> ' + esc(sup.phone || "Не указан") + '</div>' +
        '<div style="margin-bottom:8px;"><strong>Мессенджер:</strong> ' + esc(sup.messenger || "Не указан") + '</div>' +
        (sup.categories ? '<div style="font-size:12px;color:var(--muted);">Категории: ' + esc(sup.categories) + '</div>' : '') +
      '</div>' +
      (cleanPhone ? '<a href="tel:' + esc(cleanPhone) + '" class="btn-primary" style="display:block;text-align:center;text-decoration:none;margin-bottom:8px;">📞 Позвонить</a>' : '') +
      (msgUrl ? '<a href="' + esc(msgUrl) + '" target="_blank" class="btn-secondary" style="display:block;text-align:center;text-decoration:none;">💬 Написать в мессенджер</a>' : '');
  }
  openModal("supDetailModal");
}

function openSettingsModal() {
  const map = {
    cfgCatalogUrl: state.cfg.catalogUrl,
    cfgObjectsUrl: state.cfg.objectsUrl,
    cfgOrdersUrl: state.cfg.ordersUrl,
    cfgSuppliersUrl: state.cfg.suppliersUrl,
    cfgWebhookUrl: state.cfg.webhookUrl,
    cfgPinSupply: state.cfg.pinSupply,
    cfgPinDirector: state.cfg.pinDirector
  };
  Object.keys(map).forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = map[id] || "";
  });
  openModal("settingsModal");
}

function saveSettings() {
  const getVal = id => { const el = document.getElementById(id); return el ? el.value.trim() : ""; };
  state.cfg.catalogUrl = getVal("cfgCatalogUrl") || DEFAULT_CFG.catalogUrl;
  state.cfg.objectsUrl = getVal("cfgObjectsUrl") || DEFAULT_CFG.objectsUrl;
  state.cfg.ordersUrl = getVal("cfgOrdersUrl");
  state.cfg.suppliersUrl = getVal("cfgSuppliersUrl");
  state.cfg.webhookUrl = getVal("cfgWebhookUrl") || DEFAULT_CFG.webhookUrl;
  state.cfg.pinSupply = getVal("cfgPinSupply") || "1111";
  state.cfg.pinDirector = getVal("cfgPinDirector") || "2222";
  saveState();
  closeModal("settingsModal");
  syncAllData(true);
}

function resetLocalCache() {
  localStorage.clear();
  state.cfg = Object.assign({}, DEFAULT_CFG);
  state.objects = [];
  state.catalog = [];
  state.orders = [];
  state.suppliers = [];
  state.cart = [];
  state.activeObjectId = null;
  closeModal("settingsModal");
  syncAllData(true);
}

function renderAll() {
  updateTopBar();
  renderObjectsList();
  renderCatalog();
  renderCart();
  renderOrders();
  renderSuppliers();
  renderArchiveList();
}

window.openRoleModal = openRoleModal;
window.selectRoleAttempt = selectRoleAttempt;
window.backToRoleSelect = backToRoleSelect;
window.confirmRolePin = confirmRolePin;
window.switchTab = switchTab;
window.goHome = goHome;
window.handleCatalogNavClick = handleCatalogNavClick;
window.backToCategories = backToCategories;
window.openModal = openModal;
window.closeModal = closeModal;
window.closeModalOnBg = closeModalOnBg;
window.openNewObjModal = openNewObjModal;
window.createNewObject = createNewObject;
window.openObjectDetail = openObjectDetail;
window.selectObjectForPurchase = selectObjectForPurchase;
window.archiveObject = archiveObject;
window.restoreObject = restoreObject;
window.onSearchInput = onSearchInput;
window.openCategory = openCategory;
window.selectSubcategory = selectSubcategory;
window.changeLocalQty = changeLocalQty;
window.setLocalQty = setLocalQty;
window.addCatalogItemToCart = addCatalogItemToCart;
window.addCustomItemToCart = addCustomItemToCart;
window.setCartDateMode = setCartDateMode;
window.setCartCustomDate = setCartCustomDate;
window.setItemCartDate = setItemCartDate;
window.updateCartItemQty = updateCartItemQty;
window.removeCartItem = removeCartItem;
window.clearCart = clearCart;
window.sendCartOrder = sendCartOrder;
window.submitOrderPayload = submitOrderPayload;
window.setOrderFilter = setOrderFilter;
window.setOrderStatus = setOrderStatus;
window.copyOrderForSupplier = copyOrderForSupplier;
window.onSupplierSearch = onSupplierSearch;
window.openSupplierModal = openSupplierModal;
window.openSettingsModal = openSettingsModal;
window.saveSettings = saveSettings;
window.resetLocalCache = resetLocalCache;
window.syncAllData = syncAllData;

document.addEventListener("DOMContentLoaded", () => {
  try {
    if (window.Telegram && window.Telegram.WebApp) {
      window.Telegram.WebApp.ready();
      window.Telegram.WebApp.expand();
    }
  } catch (e) {}
  loadState();
  applyRoleUI();
  renderAll();
  syncAllData(false);
});
