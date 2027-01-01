const CONFIG_KEY = "sm_config_v6";
const STATE_KEY = "sm_state_v6";

const DEFAULT_CONFIG = {
  catalogUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=2096435079&single=true&output=csv",
  objectsUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=101116422&single=true&output=csv",
  ordersUrl: "",
  suppliersUrl: "",
  webhookUrl: "https://hook.eu1.make.com/hf77qz3xvpmbvwb43u3xzy8bcf47nyrn",
  pinSupply: "1111",
  pinDirector: "2222"
};

const CAT_STYLES = {
  "Двери": { icon: "🚪", bg: "rgba(249,115,22,0.12)", border: "rgba(249,115,22,0.4)", accent: "#fb923c" },
  "Спецтехника": { icon: "🏗️", bg: "rgba(234,179,8,0.12)", border: "rgba(234,179,8,0.4)", accent: "#facc15" },
  "Кровля и фасад": { icon: "🏠", bg: "rgba(239,68,68,0.11)", border: "rgba(239,68,68,0.35)", accent: "#f87171" },
  "Металлопрокат": { icon: "🔩", bg: "rgba(148,163,184,0.12)", border: "rgba(148,163,184,0.35)", accent: "#cbd5e1" },
  "Бетон и ЖБИ": { icon: "🧱", bg: "rgba(168,162,158,0.12)", border: "rgba(168,162,158,0.35)", accent: "#d6d3d1" },
  "Пиломатериалы": { icon: "🪵", bg: "rgba(217,119,6,0.12)", border: "rgba(217,119,6,0.35)", accent: "#fbbf24" },
  "Общестроительные материалы": { icon: "🏗️", bg: "rgba(245,158,11,0.11)", border: "rgba(245,158,11,0.35)", accent: "#fcd34d" },
  "Сухие смеси и штукатурки": { icon: "🛍️", bg: "rgba(56,189,248,0.11)", border: "rgba(56,189,248,0.35)", accent: "#7dd3fc" },
  "Гипсокартон и комплектующие": { icon: "📐", bg: "rgba(129,140,248,0.12)", border: "rgba(129,140,248,0.35)", accent: "#a5b4fc" },
  "Утеплитель и изоляция": { icon: "🧶", bg: "rgba(244,114,182,0.11)", border: "rgba(244,114,182,0.35)", accent: "#f472b6" },
  "Лакокрасочные материалы": { icon: "🎨", bg: "rgba(192,132,252,0.12)", border: "rgba(192,132,252,0.35)", accent: "#d8b4fe" },
  "Напольные покрытия и плитка": { icon: "🔲", bg: "rgba(45,212,191,0.11)", border: "rgba(45,212,191,0.35)", accent: "#5eead4" },
  "Сантехника и отопление": { icon: "🚰", bg: "rgba(59,130,246,0.12)", border: "rgba(59,130,246,0.35)", accent: "#60a5fa" },
  "Электрика и освещение": { icon: "⚡", bg: "rgba(250,204,21,0.12)", border: "rgba(250,204,21,0.4)", accent: "#fde047" },
  "Крепеж и метизы": { icon: "🪛", bg: "rgba(156,163,175,0.12)", border: "rgba(156,163,175,0.35)", accent: "#e5e7eb" },
  "Расходники и инструмент": { icon: "🧰", bg: "rgba(251,146,60,0.11)", border: "rgba(251,146,60,0.35)", accent: "#fdba74" },
  "Хозтовары и СИЗ": { icon: "🧤", bg: "rgba(34,197,94,0.11)", border: "rgba(34,197,94,0.35)", accent: "#4ade80" }
};

let config = loadConfig();
let state = loadState();
let catalog = [];
let suppliers = [];
let activeCategory = null;
let activeSubcategory = "Все";
let searchQuery = "";
let supplierSearch = "";
let orderStatusFilter = "Все";
let pendingRole = null;
let activeDetailObjId = null;
let itemQtyMap = {};

function loadConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    return raw ? Object.assign({}, DEFAULT_CONFIG, JSON.parse(raw)) : Object.assign({}, DEFAULT_CONFIG);
  } catch (e) {
    return Object.assign({}, DEFAULT_CONFIG);
  }
}

function saveConfigToStorage() {
  try { localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); } catch (e) {}
}

function loadState() {
  const tomorrow = getOffsetDateISO(1);
  const def = {
    role: "foreman",
    selectedObjectId: null,
    objects: [],
    cart: [],
    cartDateMode: "tomorrow",
    cartDeliveryDate: tomorrow,
    orders: []
  };
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return Object.assign({}, def, parsed);
  } catch (e) {
    return def;
  }
}

function saveState() {
  try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (e) {}
}

function getOffsetDateISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDateRu(iso) {
  if (!iso) return "";
  const parts = String(iso).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function escapeHtml(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function parseCSV(text) {
  const rows = [];
  let cur = "";
  let row = [];
  let inQuotes = false;
  const clean = String(text || "").replace(/^\uFEFF/, "");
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
      } else if (ch === ",") {
        row.push(cur.trim());
        cur = "";
      } else if (ch === "\n") {
        row.push(cur.trim());
        rows.push(row);
        row = [];
        cur = "";
      } else if (ch !== "\r") {
        cur += ch;
      }
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur.trim());
    rows.push(row);
  }
  return rows;
}

async function syncAllData(forceToast) {
  const pill = document.getElementById("syncPill");
  if (pill) {
    pill.textContent = "⏳ Синхр...";
    pill.classList.remove("warn");
  }
  let okCount = 0;

  if (config.catalogUrl) {
    try {
      const res = await fetch(config.catalogUrl + "&_t=" + Date.now());
      if (res.ok) {
        const rows = parseCSV(await res.text());
        const items = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r || r.length < 4 || !r[3]) continue;
          const catRaw = (r[1] || "Прочее").replace(/^\d+\.\s*/, "").trim();
          items.push({
            id: r[0] || "PRD-" + i,
            category: catRaw || "Прочее",
            subcategory: (r[2] || "Общее").trim(),
            name: r[3].trim(),
            unit: (r[4] || "шт.").trim()
          });
        }
        if (items.length > 0) {
          catalog = items;
          okCount++;
        }
      }
    } catch (e) {}
  }

  if (config.objectsUrl) {
    try {
      const res = await fetch(config.objectsUrl + "&_t=" + Date.now());
      if (res.ok) {
        const rows = parseCSV(await res.text());
        const remoteObjs = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r || !r[1]) continue;
          const st = (r[3] || "").toLowerCase();
          remoteObjs.push({
            id: r[0] || "OBJ-" + i,
            name: r[1].trim(),
            foreman: (r[2] || "").trim(),
            archived: st.includes("архив") || st.includes("закрыт"),
            remote: true
          });
        }
        const now = Date.now();
        const localFresh = (state.objects || []).filter(o => !o.remote && o.createdAt && (now - o.createdAt < 300000));
        const localArchivedIds = new Set((state.objects || []).filter(o => o.archived).map(o => o.id));
        const merged = remoteObjs.map(o => ({
          ...o,
          archived: o.archived || localArchivedIds.has(o.id)
        }));
        localFresh.forEach(lf => {
          if (!merged.some(m => m.id === lf.id || m.name.toLowerCase() === lf.name.toLowerCase())) {
            merged.unshift(lf);
          }
        });
        state.objects = merged;
        if (state.selectedObjectId && !state.objects.some(o => o.id === state.selectedObjectId && !o.archived)) {
          state.selectedObjectId = null;
        }
        saveState();
        okCount++;
      }
    } catch (e) {}
  }

  if (config.ordersUrl) {
    try {
      const res = await fetch(config.ordersUrl + "&_t=" + Date.now());
      if (res.ok) {
        const rows = parseCSV(await res.text());
        const remoteOrders = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r || r.length < 6) continue;
          remoteOrders.push({
            orderId: r[0] || "ORD-" + i,
            createdAt: r[1] || "",
            objectId: r[2] || "",
            objectName: r[3] || "",
            foreman: r[4] || "",
            deliveryDate: r[5] || "",
            itemsText: r[6] || "",
            note: r[7] || "",
            status: r[8] || "Новая"
          });
        }
        const localMap = new Map((state.orders || []).map(o => [o.orderId, o]));
        remoteOrders.forEach(ro => {
          const existing = localMap.get(ro.orderId);
          localMap.set(ro.orderId, existing ? { ...ro, status: existing.status || ro.status } : ro);
        });
        state.orders = Array.from(localMap.values());
        saveState();
        okCount++;
      }
    } catch (e) {}
  }

  if (config.suppliersUrl) {
    try {
      const res = await fetch(config.suppliersUrl + "&_t=" + Date.now());
      if (res.ok) {
        const rows = parseCSV(await res.text());
        const list = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r || !r[0]) continue;
          list.push({
            company: r[0].trim(),
            categories: (r[1] || "").trim(),
            manager: (r[2] || "").trim(),
            phone: (r[3] || "").trim(),
            messenger: (r[4] || "").trim(),
            note: (r[5] || "").trim()
          });
        }
        suppliers = list;
        okCount++;
      }
    } catch (e) {}
  }

  if (pill) {
    if (catalog.length > 0) {
      pill.textContent = `${catalog.length} поз.`;
      pill.classList.remove("warn");
    } else {
      pill.textContent = "Нет CSV";
      pill.classList.add("warn");
    }
  }

  renderAll();
  if (forceToast) {
    showToast(okCount > 0 ? "✅ Данные обновлены из Google Таблиц" : "⚠️ Проверьте ссылки CSV в настройках");
  }
}

function renderAll() {
  applyRoleUI();
  updateTopBar();
  renderObjects();
  renderCatalog();
  renderCart();
  renderOrders();
  renderSuppliers();
  renderArchive();
}

function applyRoleUI() {
  const role = state.role || "foreman";
  const roleNames = {
    foreman: "👷 Ответственный",
    supply: "🚚 Снабженец",
    director: "👔 Директор"
  };
  const pill = document.getElementById("rolePillText");
  if (pill) pill.textContent = roleNames[role] || roleNames.foreman;

  const settingsBtn = document.getElementById("settingsBtn");
  if (settingsBtn) {
    settingsBtn.style.display = role === "director" ? "flex" : "none";
  }

  const navSuppliers = document.getElementById("nav-suppliers");
  if (navSuppliers) {
    navSuppliers.style.display = (role === "supply" || role === "director") ? "flex" : "none";
  }

  const navArchive = document.getElementById("nav-archive");
  if (navArchive) {
    navArchive.style.display = (role === "director" || role === "foreman") ? "flex" : "none";
  }
}

function updateTopBar() {
  const statusEl = document.getElementById("statusText");
  const actionBtn = document.getElementById("statusActionBtn");
  const obj = (state.objects || []).find(o => o.id === state.selectedObjectId && !o.archived);

  if (statusEl) {
    if (obj) {
      statusEl.textContent = `✅ ${obj.name}`;
      statusEl.className = "status-text active-obj";
    } else {
      statusEl.textContent = "⚠️ Объект не выбран";
      statusEl.className = "status-text browse";
    }
  }
  if (actionBtn) {
    actionBtn.textContent = obj ? "Сменить" : "Выбрать";
  }

  const badge = document.getElementById("cartBadge");
  if (badge) {
    const count = (state.cart || []).reduce((sum, it) => sum + (Number(it.qty) || 1), 0);
    if (count > 0) {
      badge.style.display = "flex";
      badge.textContent = String(count);
    } else {
      badge.style.display = "none";
    }
  }
}

function switchTab(tabId) {
  document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));

  const sec = document.getElementById("sec-" + tabId);
  const nav = document.getElementById("nav-" + tabId);
  if (sec) sec.classList.add("active");
  if (nav) nav.classList.add("active");

  if (tabId === "objects") renderObjects();
  if (tabId === "catalog") renderCatalog();
  if (tabId === "cart") renderCart();
  if (tabId === "orders") renderOrders();
  if (tabId === "suppliers") renderSuppliers();
  if (tabId === "archive") renderArchive();
}

function handleCatalogNavClick() {
  const catSec = document.getElementById("sec-catalog");
  const isAlreadyOnCatalog = catSec && catSec.classList.contains("active");
  if (isAlreadyOnCatalog && (activeCategory !== null || searchQuery !== "")) {
    backToCategories();
  } else {
    switchTab("catalog");
  }
}

function backToCategories() {
  activeCategory = null;
  activeSubcategory = "Все";
  searchQuery = "";
  const searchInput = document.getElementById("catalogSearchInput");
  if (searchInput) searchInput.value = "";
  renderCatalog();
}

function openRoleModal() {
  pendingRole = null;
  const listView = document.getElementById("roleSelectStep");
  const pinView = document.getElementById("rolePinStep");
  const pinInput = document.getElementById("rolePinInput");
  if (listView) listView.style.display = "block";
  if (pinView) pinView.style.display = "none";
  if (pinInput) pinInput.value = "";

  document.querySelectorAll(".role-card").forEach(c => {
    c.classList.toggle("active", c.dataset.role === state.role);
  });
  openModal("roleModal");
}

function selectRole(role) {
  if (role === "foreman") {
    state.role = "foreman";
    saveState();
    closeModal("roleModal");
    renderAll();
    switchTab("objects");
    showToast("👷 Режим: Ответственный");
    return;
  }
  pendingRole = role;
  const listView = document.getElementById("roleSelectStep");
  const pinView = document.getElementById("rolePinStep");
  const titleEl = document.getElementById("rolePinTitle");
  const pinInput = document.getElementById("rolePinInput");
  if (listView) listView.style.display = "none";
  if (pinView) pinView.style.display = "block";
  if (titleEl) {
    titleEl.textContent = role === "supply" ? "Введите PIN для роли «Снабженец»" : "Введите PIN для роли «Директор»";
  }
  if (pinInput) pinInput.value = "";
}

function confirmRolePin() {
  const pinInput = document.getElementById("rolePinInput");
  const entered = (pinInput ? pinInput.value : "").trim();
  const expected = pendingRole === "supply" ? (config.pinSupply || "1111") : (config.pinDirector || "2222");
  if (entered !== expected) {
    showToast("❌ Неверный PIN-код");
    return;
  }
  state.role = pendingRole;
  saveState();
  closeModal("roleModal");
  renderAll();
  if (state.role === "supply") {
    switchTab("orders");
    showToast("🚚 Режим: Снабженец");
  } else {
    switchTab("objects");
    showToast("👔 Режим: Директор");
  }
}

function renderObjects() {
  const container = document.getElementById("objectsList");
  if (!container) return;
  const activeObjs = (state.objects || []).filter(o => !o.archived);
  if (activeObjs.length === 0) {
    container.innerHTML = `<div class="empty-state">Активных объектов пока нет.<br>Нажмите кнопку выше, чтобы создать новый объект.</div>`;
    return;
  }
  container.innerHTML = activeObjs.map(o => {
    const isSel = o.id === state.selectedObjectId;
    return `
      <div class="obj-card ${isSel ? "selected" : ""}" onclick="openObjectDetail('${escapeHtml(o.id)}')">
        <div class="obj-card-top">
          <div>
            <div class="obj-name">🏗️ ${escapeHtml(o.name)}</div>
            <div class="obj-foreman">👷 Ответственный: ${escapeHtml(o.foreman || "Не указан")}</div>
          </div>
          ${isSel ? `<span class="obj-badge-active">✓ Выбран</span>` : ""}
        </div>
      </div>
    `;
  }).join("");
}

function openCreateObjectModal() {
  const nameInp = document.getElementById("newObjName");
  const foremanInp = document.getElementById("newObjForeman");
  if (nameInp) {
    nameInp.value = "";
    nameInp.removeAttribute("placeholder");
  }
  if (foremanInp) {
    foremanInp.value = "";
    foremanInp.removeAttribute("placeholder");
  }
  openModal("createObjModal");
}

function createNewObject() {
  const nameInp = document.getElementById("newObjName");
  const foremanInp = document.getElementById("newObjForeman");
  const name = (nameInp ? nameInp.value : "").trim();
  const foreman = (foremanInp ? foremanInp.value : "").trim();

  if (!name) {
    showToast("⚠️ Укажите название / адрес объекта");
    return;
  }
  if (!foreman) {
    showToast("⚠️ Укажите ответственного");
    return;
  }

  const newObj = {
    id: "OBJ-" + Math.floor(100000 + Math.random() * 900000),
    name,
    foreman,
    archived: false,
    remote: false,
    createdAt: Date.now()
  };

  state.objects.unshift(newObj);
  state.selectedObjectId = newObj.id;
  saveState();

  if (config.webhookUrl) {
    fetch(config.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "new_object",
        objectId: newObj.id,
        objectName: newObj.name,
        foreman: newObj.foreman,
        createdAt: new Date().toLocaleString("ru-RU")
      })
    }).catch(() => {});
  }

  closeModal("createObjModal");
  updateTopBar();
  renderObjects();
  backToCategories();
  switchTab("catalog");
  showToast(`✅ Объект «${newObj.name}» создан`);
}

function openObjectDetail(objId) {
  const obj = (state.objects || []).find(o => o.id === objId);
  if (!obj) return;
  activeDetailObjId = obj.id;

  const titleEl = document.getElementById("objDetailTitle");
  const metaEl = document.getElementById("objDetailMeta");
  const ordersEl = document.getElementById("objDetailOrders");
  const archiveBtn = document.getElementById("objDetailArchiveBtn");

  if (titleEl) titleEl.textContent = obj.name;
  if (metaEl) metaEl.textContent = `Ответственный: ${obj.foreman || "Не указан"} • ID: ${obj.id}`;

  const objOrders = (state.orders || []).filter(ord =>
    ord.objectId === obj.id || (ord.objectName && ord.objectName.toLowerCase() === obj.name.toLowerCase())
  );

  if (ordersEl) {
    if (objOrders.length === 0) {
      ordersEl.innerHTML = `<div class="empty-state" style="padding:18px;">По этому объекту заявок пока нет.</div>`;
    } else {
      ordersEl.innerHTML = objOrders.map(ord => `
        <div class="hist-card">
          <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
            <strong style="font-size:12px;">${escapeHtml(ord.orderId)}</strong>
            <span style="font-size:11px;color:#fdba74;">Поставка: ${escapeHtml(formatDateRu(ord.deliveryDate) || "Не указана")}</span>
          </div>
          <div style="font-size:12px;color:var(--text);white-space:pre-line;">${escapeHtml(ord.itemsText)}</div>
        </div>
      `).join("");
    }
  }

  if (archiveBtn) {
    archiveBtn.style.display = (state.role === "director" && !obj.archived) ? "block" : "none";
  }

  openModal("objDetailModal");
}

function selectObjectForPurchase() {
  if (!activeDetailObjId) return;
  state.selectedObjectId = activeDetailObjId;
  saveState();
  closeModal("objDetailModal");
  updateTopBar();
  renderObjects();
  backToCategories();
  switchTab("catalog");
  const obj = (state.objects || []).find(o => o.id === activeDetailObjId);
  if (obj) showToast(`✅ Выбран объект: ${obj.name}`);
}

function archiveCurrentDetailObject() {
  if (!activeDetailObjId) return;
  const obj = (state.objects || []).find(o => o.id === activeDetailObjId);
  if (!obj) return;
  obj.archived = true;
  if (state.selectedObjectId === obj.id) {
    state.selectedObjectId = null;
  }
  saveState();
  closeModal("objDetailModal");
  renderAll();
  showToast(`📦 Объект «${obj.name}» отправлен в архив`);
}

function onCatalogSearch(val) {
  searchQuery = (val || "").trim().toLowerCase();
  renderCatalog();
}

function getAllCategories() {
  const map = new Map();
  map.set("Двери", 2);
  map.set("Спецтехника", 1);
  catalog.forEach(item => {
    map.set(item.category, (map.get(item.category) || 0) + 1);
  });
  return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
}

function selectCategory(catName) {
  activeCategory = catName;
  activeSubcategory = "Все";
  renderCatalog();
}

function selectSubcategory(subName) {
  activeSubcategory = subName;
  renderCatalog();
}

function renderCatalog() {
  const gridEl = document.getElementById("catGrid");
  const itemsWrap = document.getElementById("catItemsWrap");
  const backBar = document.getElementById("catBackBar");
  const titleEl = document.getElementById("activeCatTitle");
  const subRow = document.getElementById("subcatRow");
  const listEl = document.getElementById("itemsList");

  if (!gridEl || !itemsWrap) return;

  if (!activeCategory && !searchQuery) {
    gridEl.style.display = "grid";
    itemsWrap.style.display = "none";
    if (backBar) backBar.style.display = "none";

    const cats = getAllCategories();
    gridEl.innerHTML = cats.map(c => {
      const st = CAT_STYLES[c.name] || { icon: "📦", bg: "var(--card)", border: "var(--border)", accent: "var(--muted)" };
      return `
        <div class="cat-card" style="--cat-bg:${st.bg};--cat-border:${st.border};--cat-accent:${st.accent};" onclick="selectCategory('${escapeHtml(c.name)}')">
          <div class="cat-card-icon">${st.icon}</div>
          <div class="cat-card-title">${escapeHtml(c.name)}</div>
          <div class="cat-card-count">${c.count} поз.</div>
        </div>
      `;
    }).join("");
    return;
  }

  gridEl.style.display = "none";
  itemsWrap.style.display = "block";
  if (backBar) backBar.style.display = "flex";

  if (searchQuery) {
    if (titleEl) titleEl.textContent = `Поиск: «${searchQuery}»`;
    if (subRow) subRow.innerHTML = "";
    const filtered = catalog.filter(it =>
      it.name.toLowerCase().includes(searchQuery) ||
      it.category.toLowerCase().includes(searchQuery) ||
      it.subcategory.toLowerCase().includes(searchQuery)
    );
    if (listEl) {
      listEl.innerHTML = filtered.length > 0
        ? filtered.map(renderCatalogItemCard).join("")
        : `<div class="empty-state">По запросу «${escapeHtml(searchQuery)}» ничего не найдено.</div>`;
    }
    return;
  }

  if (titleEl) titleEl.textContent = activeCategory;

  let specialHtml = "";
  if (typeof window.getSpecialCardsForCategory === "function") {
    specialHtml = window.getSpecialCardsForCategory(activeCategory);
  }

  const catItems = catalog.filter(it => it.category === activeCategory);
  const subs = ["Все", ...Array.from(new Set(catItems.map(it => it.subcategory).filter(Boolean)))];

  if (subRow) {
    if (subs.length > 2) {
      subRow.innerHTML = subs.map(s => `
        <button type="button" class="pill ${activeSubcategory === s ? "active" : ""}" onclick="selectSubcategory('${escapeHtml(s)}')">${escapeHtml(s)}</button>
      `).join("");
    } else {
      subRow.innerHTML = "";
    }
  }

  const visibleItems = activeSubcategory === "Все"
    ? catItems
    : catItems.filter(it => it.subcategory === activeSubcategory);

  if (listEl) {
    const itemsHtml = visibleItems.map(renderCatalogItemCard).join("");
    listEl.innerHTML = (specialHtml + itemsHtml) || `<div class="empty-state">В этой категории пока нет позиций.</div>`;
  }
}

function renderCatalogItemCard(item) {
  const currentQty = itemQtyMap[item.id] || 1;
  const inCartItem = (state.cart || []).find(c => c.id === item.id);
  const inCartQty = inCartItem ? inCartItem.qty : 0;

  return `
    <div class="item-card">
      <div>
        <div class="item-name">${escapeHtml(item.name)}</div>
        <div class="item-meta">${escapeHtml(item.subcategory)} • ${escapeHtml(item.unit)}</div>
      </div>
      <div class="item-controls">
        <div class="qty-box">
          <button type="button" class="qty-btn" onclick="changeCardQty('${escapeHtml(item.id)}', -1)">−</button>
          <input type="number" class="qty-input" id="qty-${escapeHtml(item.id)}" value="${currentQty}" min="1" onchange="setCardQty('${escapeHtml(item.id)}', this.value)">
          <button type="button" class="qty-btn" onclick="changeCardQty('${escapeHtml(item.id)}', 1)">+</button>
        </div>
        <button type="button" class="add-btn ${inCartQty > 0 ? "in-cart" : ""}" onclick="addCatalogItemToCart('${escapeHtml(item.id)}')">
          ${inCartQty > 0 ? `✓ В корзине (${inCartQty})` : "+ В корзину"}
        </button>
      </div>
    </div>
  `;
}

function changeCardQty(itemId, delta) {
  const cur = itemQtyMap[itemId] || 1;
  const next = Math.max(1, cur + delta);
  itemQtyMap[itemId] = next;
  const inp = document.getElementById("qty-" + itemId);
  if (inp) inp.value = next;
}

function setCardQty(itemId, val) {
  const num = Math.max(1, parseInt(val, 10) || 1);
  itemQtyMap[itemId] = num;
}

function addCatalogItemToCart(itemId) {
  const item = catalog.find(it => it.id === itemId);
  if (!item) return;
  const addQty = itemQtyMap[itemId] || 1;
  addToCart({
    id: item.id,
    name: item.name,
    category: item.category,
    unit: item.unit,
    qty: addQty,
    deliveryDate: state.cartDeliveryDate || getOffsetDateISO(1)
  });
  renderCatalog();
}

function addToCart(entry) {
  if (!state.cart) state.cart = [];
  const existing = state.cart.find(c => c.id === entry.id && c.name === entry.name);
  if (existing) {
    existing.qty = Number(existing.qty || 0) + Number(entry.qty || 1);
    if (entry.deliveryDate) existing.deliveryDate = entry.deliveryDate;
  } else {
    state.cart.push({
      id: entry.id || "CUSTOM-" + Date.now(),
      name: entry.name,
      category: entry.category || "Материалы",
      unit: entry.unit || "шт.",
      qty: Number(entry.qty) || 1,
      deliveryDate: entry.deliveryDate || state.cartDeliveryDate || getOffsetDateISO(1)
    });
  }
  saveState();
  updateTopBar();
  showToast(`✅ Добавлено: ${entry.name}`);
}

function setCartDateMode(mode) {
  state.cartDateMode = mode;
  if (mode === "today") {
    state.cartDeliveryDate = getOffsetDateISO(0);
  } else if (mode === "tomorrow") {
    state.cartDeliveryDate = getOffsetDateISO(1);
  }
  (state.cart || []).forEach(it => {
    it.deliveryDate = state.cartDeliveryDate;
  });
  saveState();
  renderCart();
}

function onCartCustomDateChange(val) {
  if (!val) return;
  state.cartDateMode = "custom";
  state.cartDeliveryDate = val;
  (state.cart || []).forEach(it => {
    it.deliveryDate = val;
  });
  saveState();
  renderCart();
}

function updateCartItemDate(idx, val) {
  if (!state.cart || !state.cart[idx] || !val) return;
  state.cart[idx].deliveryDate = val;
  saveState();
  renderCart();
}

function updateCartItemQty(idx, delta) {
  if (!state.cart || !state.cart[idx]) return;
  const next = (Number(state.cart[idx].qty) || 1) + delta;
  if (next <= 0) {
    state.cart.splice(idx, 1);
  } else {
    state.cart[idx].qty = next;
  }
  saveState();
  updateTopBar();
  renderCart();
}

function removeCartItem(idx) {
  if (!state.cart) return;
  state.cart.splice(idx, 1);
  saveState();
  updateTopBar();
  renderCart();
}

function renderCart() {
  const listEl = document.getElementById("cartList");
  const footerEl = document.getElementById("cartFooter");
  const dateInp = document.getElementById("cartDeliveryDateInput");
  if (!listEl) return;

  document.querySelectorAll(".cart-date-chip").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.mode === (state.cartDateMode || "tomorrow"));
  });
  if (dateInp) {
    dateInp.value = state.cartDeliveryDate || getOffsetDateISO(1);
  }

  if (!state.cart || state.cart.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Корзина пуста.<br>Добавьте материалы, двери или спецтехнику из каталога.</div>`;
    if (footerEl) footerEl.style.display = "none";
    return;
  }

  if (footerEl) footerEl.style.display = "block";

  listEl.innerHTML = state.cart.map((it, idx) => `
    <div class="cart-row">
      <div class="cart-row-top">
        <div>
          <div class="cart-row-title">${escapeHtml(it.name)}</div>
          <div class="cart-row-sub">${escapeHtml(it.category || "")} • ${escapeHtml(it.unit)}</div>
        </div>
        <button type="button" class="del-btn" onclick="removeCartItem(${idx})">✕</button>
      </div>
      <div class="item-controls" style="margin-top:8px;">
        <div class="qty-box">
          <button type="button" class="qty-btn" onclick="updateCartItemQty(${idx}, -1)">−</button>
          <input type="text" class="qty-input" value="${it.qty}" readonly>
          <button type="button" class="qty-btn" onclick="updateCartItemQty(${idx}, 1)">+</button>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="font-size:11px;color:var(--muted);">📅 Дата:</span>
          <input type="date" value="${escapeHtml(it.deliveryDate || state.cartDeliveryDate || "")}" onchange="updateCartItemDate(${idx}, this.value)" style="background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:5px 8px;font-size:14px;color-scheme:dark;">
        </div>
      </div>
    </div>
  `).join("");
}

async function submitCartOrder() {
  if (!state.cart || state.cart.length === 0) {
    showToast("⚠️ Корзина пуста");
    return;
  }
  const obj = (state.objects || []).find(o => o.id === state.selectedObjectId && !o.archived);
  if (!obj) {
    showToast("⚠️ Сначала выберите объект в Меню");
    switchTab("objects");
    return;
  }

  const noteInp = document.getElementById("cartNoteInput");
  const note = (noteInp ? noteInp.value : "").trim();
  const mainDate = state.cartDeliveryDate || getOffsetDateISO(1);

  const itemsFormatted = state.cart.map((it, i) => {
    const dStr = it.deliveryDate ? ` [на ${formatDateRu(it.deliveryDate)}]` : "";
    return `${i + 1}. ${it.name} — ${it.qty} ${it.unit}${dStr}`;
  }).join("\n");

  const orderPayload = {
    event: "new_order",
    orderId: "ORD-" + Math.floor(100000 + Math.random() * 900000),
    createdAt: new Date().toLocaleString("ru-RU"),
    objectId: obj.id,
    objectName: obj.name,
    foreman: obj.foreman || "",
    deliveryDate: formatDateRu(mainDate),
    note: note,
    itemsCount: state.cart.length,
    items: state.cart.map(it => ({
      id: it.id,
      name: it.name,
      category: it.category,
      qty: it.qty,
      unit: it.unit,
      deliveryDate: formatDateRu(it.deliveryDate || mainDate)
    })),
    itemsText: itemsFormatted,
    status: "Новая"
  };

  const btn = document.getElementById("submitOrderBtn");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳ Отправка заявки...";
  }

  try {
    if (config.webhookUrl) {
      await fetch(config.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload)
      });
    }
    state.orders.unshift(orderPayload);
    state.cart = [];
    if (noteInp) noteInp.value = "";
    saveState();
    updateTopBar();
    renderCart();
    renderOrders();
    showToast("✅ Заявка отправлена в снабжение!");
    switchTab("orders");
  } catch (e) {
    showToast("❌ Ошибка отправки, проверьте интернет");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🚀 Отправить заявку в снабжение";
    }
  }
}

function setOrderStatusFilter(st) {
  orderStatusFilter = st;
  renderOrders();
}

function changeOrderStatus(orderId, newStatus) {
  const ord = (state.orders || []).find(o => o.orderId === orderId);
  if (!ord) return;
  ord.status = newStatus;
  saveState();
  renderOrders();
  showToast(`Статус: ${newStatus}`);
}

function copyOrderForSupplier(orderId, companyName) {
  const ord = (state.orders || []).find(o => o.orderId === orderId);
  if (!ord) return;
  const text = `Заявка ${ord.orderId}\nОбъект: ${ord.objectName}\nДата поставки: ${ord.deliveryDate || "Не указана"}\n\n${ord.itemsText}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  if (companyName) {
    const sup = suppliers.find(s => s.company === companyName);
    if (sup) {
      showToast(`📋 Текст скопирован! Открываю контакты ${sup.company}`);
      openSupplierModal(sup.company);
      return;
    }
  }
  showToast("📋 Текст заявки скопирован для поставщика");
}

function findMatchingSuppliersForOrder(ord) {
  if (!suppliers || suppliers.length === 0) return [];
  const cats = new Set((ord.items || []).map(i => (i.category || "").toLowerCase()).filter(Boolean));
  const textLower = (ord.itemsText || "").toLowerCase();
  return suppliers.filter(s => {
    const sc = (s.categories || "").toLowerCase();
    if (!sc) return false;
    for (const c of cats) {
      if (sc.includes(c) || c.includes(sc)) return true;
    }
    return sc.split(",").some(part => {
      const p = part.trim();
      return p.length > 3 && textLower.includes(p);
    });
  });
}

function renderOrders() {
  const listEl = document.getElementById("ordersList");
  const filterRow = document.getElementById("ordersFilterRow");
  if (!listEl) return;

  const isSupplyOrDir = state.role === "supply" || state.role === "director";

  if (filterRow) {
    filterRow.style.display = isSupplyOrDir ? "flex" : "none";
    filterRow.querySelectorAll(".pill").forEach(p => {
      p.classList.toggle("active", p.dataset.status === orderStatusFilter);
    });
  }

  let list = state.orders || [];
  if (isSupplyOrDir && orderStatusFilter !== "Все") {
    list = list.filter(o => (o.status || "Новая") === orderStatusFilter);
  }

  if (list.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Заявок пока нет.</div>`;
    return;
  }

  listEl.innerHTML = list.map(ord => {
    const st = ord.status || "Новая";
    const matchedSups = isSupplyOrDir ? findMatchingSuppliersForOrder(ord) : [];
    const supButtons = matchedSups.length > 0
      ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);">
           <div style="font-size:11px;color:var(--muted);margin-bottom:5px;">🏢 Подходящие поставщики:</div>
           <div style="display:flex;gap:6px;flex-wrap:wrap;">
             ${matchedSups.map(s => `<button type="button" class="pill" onclick="copyOrderForSupplier('${escapeHtml(ord.orderId)}','${escapeHtml(s.company)}')">${escapeHtml(s.company)}</button>`).join("")}
           </div>
         </div>`
      : "";

    const supplyControls = isSupplyOrDir
      ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px;">
           <button type="button" class="pill" onclick="copyOrderForSupplier('${escapeHtml(ord.orderId)}','')">📋 Копировать</button>
           ${st !== "В работе" ? `<button type="button" class="pill" onclick="changeOrderStatus('${escapeHtml(ord.orderId)}','В работе')">🚚 В работу</button>` : ""}
           ${st !== "Доставлено" ? `<button type="button" class="pill" onclick="changeOrderStatus('${escapeHtml(ord.orderId)}','Доставлено')">✅ Доставлено</button>` : ""}
         </div>`
      : "";

    return `
      <div class="card-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
          <strong style="font-size:13px;">${escapeHtml(ord.orderId)} • ${escapeHtml(ord.objectName)}</strong>
          <span class="obj-badge-active">${escapeHtml(st)}</span>
        </div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:6px;">
          👷 ${escapeHtml(ord.foreman || "—")} • 📅 Поставка: <strong style="color:#fdba74;">${escapeHtml(ord.deliveryDate || "Не указана")}</strong>
        </div>
        <div style="font-size:13px;white-space:pre-line;line-height:1.45;">${escapeHtml(ord.itemsText)}</div>
        ${ord.note ? `<div style="font-size:12px;color:#fbbf24;margin-top:6px;">💬 ${escapeHtml(ord.note)}</div>` : ""}
        ${supButtons}
        ${supplyControls}
      </div>
    `;
  }).join("");
}

function onSupplierSearch(val) {
  supplierSearch = (val || "").trim().toLowerCase();
  renderSuppliers();
}

function renderSuppliers() {
  const listEl = document.getElementById("suppliersList");
  if (!listEl) return;

  if (!suppliers || suppliers.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Список поставщиков пуст.<br>Директор может подключить CSV-ссылку листа «Поставщики» в настройках ⚙️.</div>`;
    return;
  }

  const filtered = supplierSearch
    ? suppliers.filter(s =>
        s.company.toLowerCase().includes(supplierSearch) ||
        s.categories.toLowerCase().includes(supplierSearch) ||
        s.manager.toLowerCase().includes(supplierSearch)
      )
    : suppliers;

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Поставщики не найдены.</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(s => `
    <div class="obj-card" onclick="openSupplierModal('${escapeHtml(s.company)}')">
      <div class="obj-card-top">
        <div>
          <div class="obj-name">🏢 ${escapeHtml(s.company)}</div>
          <div class="obj-foreman">${escapeHtml(s.categories || "Общие поставки")}</div>
        </div>
        <span style="font-size:12px;color:#fdba74;font-weight:700;">Контакты →</span>
      </div>
    </div>
  `).join("");
}

function openSupplierModal(companyName) {
  const sup = suppliers.find(s => s.company === companyName);
  if (!sup) return;
  const titleEl = document.getElementById("supModalTitle");
  const bodyEl = document.getElementById("supModalBody");
  if (titleEl) titleEl.textContent = sup.company;

  const cleanPhone = (sup.phone || "").replace(/[^\d+]/g, "");
  const msgRaw = (sup.messenger || "").trim();
  let msgLink = "";
  if (msgRaw.startsWith("http")) {
    msgLink = msgRaw;
  } else if (msgRaw.startsWith("@")) {
    msgLink = `https://t.me/${msgRaw.slice(1)}`;
  } else if (msgRaw.toLowerCase().includes("viber") && cleanPhone) {
    msgLink = `viber://chat?number=${encodeURIComponent(cleanPhone)}`;
  } else if (cleanPhone) {
    msgLink = `https://t.me/${cleanPhone}`;
  }

  if (bodyEl) {
    bodyEl.innerHTML = `
      <div class="card-box">
        <div style="font-size:12px;color:var(--muted);">Категории:</div>
        <div style="font-size:14px;font-weight:700;margin-bottom:10px;">${escapeHtml(sup.categories || "Не указаны")}</div>
        <div style="font-size:12px;color:var(--muted);">Менеджер:</div>
        <div style="font-size:14px;font-weight:700;margin-bottom:10px;">${escapeHtml(sup.manager || "Не указан")}</div>
        <div style="font-size:12px;color:var(--muted);">Телефон:</div>
        <div style="font-size:15px;font-weight:800;margin-bottom:10px;">${escapeHtml(sup.phone || "Не указан")}</div>
        <div style="font-size:12px;color:var(--muted);">Мессенджер:</div>
        <div style="font-size:14px;font-weight:700;">${escapeHtml(sup.messenger || "Не указан")}</div>
        ${sup.note ? `<div style="font-size:12px;color:#fbbf24;margin-top:8px;">💬 ${escapeHtml(sup.note)}</div>` : ""}
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${cleanPhone ? `<a href="tel:${escapeHtml(cleanPhone)}" class="btn-primary" style="text-align:center;text-decoration:none;">📞 Позвонить менеджеру</a>` : ""}
        ${msgLink ? `<a href="${escapeHtml(msgLink)}" target="_blank" class="btn-secondary" style="text-align:center;text-decoration:none;">💬 Открыть мессенджер</a>` : ""}
      </div>
    `;
  }
  openModal("supplierModal");
}

function renderArchive() {
  const listEl = document.getElementById("archiveList");
  if (!listEl) return;
  const archived = (state.objects || []).filter(o => o.archived);
  if (archived.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Архив объектов пуст.</div>`;
    return;
  }
  listEl.innerHTML = archived.map(o => `
    <div class="obj-card" onclick="openObjectDetail('${escapeHtml(o.id)}')">
      <div class="obj-card-top">
        <div>
          <div class="obj-name">📦 ${escapeHtml(o.name)}</div>
          <div class="obj-foreman">👷 Ответственный: ${escapeHtml(o.foreman || "Не указан")}</div>
        </div>
        ${state.role === "director" ? `<button type="button" class="pill" onclick="event.stopPropagation();restoreObject('${escapeHtml(o.id)}')">Вернуть</button>` : ""}
      </div>
    </div>
  `).join("");
}

function restoreObject(objId) {
  const obj = (state.objects || []).find(o => o.id === objId);
  if (!obj) return;
  obj.archived = false;
  saveState();
  renderAll();
  showToast(`✅ Объект «${obj.name}» возвращён в работу`);
}

function openSettingsModal() {
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v || "";
  };
  setVal("cfgCatalogUrl", config.catalogUrl);
  setVal("cfgObjectsUrl", config.objectsUrl);
  setVal("cfgOrdersUrl", config.ordersUrl);
  setVal("cfgSuppliersUrl", config.suppliersUrl);
  setVal("cfgWebhookUrl", config.webhookUrl);
  setVal("cfgPinSupply", config.pinSupply);
  setVal("cfgPinDirector", config.pinDirector);
  openModal("settingsModal");
}

function saveSettings() {
  const getVal = id => {
    const el = document.getElementById(id);
    return el ? el.value.trim() : "";
  };
  config.catalogUrl = getVal("cfgCatalogUrl") || DEFAULT_CONFIG.catalogUrl;
  config.objectsUrl = getVal("cfgObjectsUrl") || DEFAULT_CONFIG.objectsUrl;
  config.ordersUrl = getVal("cfgOrdersUrl");
  config.suppliersUrl = getVal("cfgSuppliersUrl");
  config.webhookUrl = getVal("cfgWebhookUrl") || DEFAULT_CONFIG.webhookUrl;
  config.pinSupply = getVal("cfgPinSupply") || "1111";
  config.pinDirector = getVal("cfgPinDirector") || "2222";
  saveConfigToStorage();
  closeModal("settingsModal");
  syncAllData(true);
}

function forceClearCache() {
  localStorage.removeItem(CONFIG_KEY);
  localStorage.removeItem(STATE_KEY);
  config = Object.assign({}, DEFAULT_CONFIG);
  state = loadState();
  closeModal("settingsModal");
  syncAllData(true);
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("open");
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove("open");
}

document.addEventListener("DOMContentLoaded", () => {
  if (window.Telegram && window.Telegram.WebApp) {
    try {
      window.Telegram.WebApp.ready();
      window.Telegram.WebApp.expand();
    } catch (e) {}
  }
  renderAll();
  syncAllData(false);
});
