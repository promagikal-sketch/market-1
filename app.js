// СтройМаркет — основной модуль логики (v5, полностью синхронизирован с index.html и specials.js)
const DEFAULT_CFG = {
  catalogUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=2096435079&single=true&output=csv",
  objectsUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=101116422&single=true&output=csv",
  ordersUrl: "",
  suppliersUrl: "",
  webhookUrl: "https://hook.eu1.make.com/hf77qz3xvpmbvwb43u3xzy8bcf47nyrn",
  pinSupply: "1111",
  pinDirector: "2222"
};

const STORE_KEY = "stroymarket_v5_state";

const CAT_STYLES = [
  { icon: "🚪", bg: "rgba(249,115,22,0.12)", border: "rgba(249,115,22,0.38)", accent: "#fb923c" },
  { icon: "🏗️", bg: "rgba(234,179,8,0.12)", border: "rgba(234,179,8,0.38)", accent: "#facc15" },
  { icon: "🧱", bg: "rgba(239,68,68,0.12)", border: "rgba(239,68,68,0.38)", accent: "#f87171" },
  { icon: "🔩", bg: "rgba(59,130,246,0.12)", border: "rgba(59,130,246,0.38)", accent: "#60a5fa" },
  { icon: "🎨", bg: "rgba(168,85,247,0.12)", border: "rgba(168,85,247,0.38)", accent: "#c084fc" },
  { icon: "⚡", bg: "rgba(245,158,11,0.12)", border: "rgba(245,158,11,0.38)", accent: "#fbbf24" },
  { icon: "🚰", bg: "rgba(6,182,212,0.12)", border: "rgba(6,182,212,0.38)", accent: "#22d3ee" },
  { icon: "🪵", bg: "rgba(180,83,9,0.15)", border: "rgba(217,119,6,0.40)", accent: "#f59e0b" },
  { icon: "🧰", bg: "rgba(16,185,129,0.12)", border: "rgba(16,185,129,0.38)", accent: "#34d399" },
  { icon: "🧤", bg: "rgba(99,102,241,0.12)", border: "rgba(99,102,241,0.38)", accent: "#818cf8" }
];

let state = {
  cfg: { ...DEFAULT_CFG },
  role: "foreman", // foreman | supply | director
  pendingRole: null,
  activeTab: "menu",
  selectedObjId: null,
  objects: [],
  catalog: [],
  orders: [],
  suppliers: [],
  cart: [],
  cartDeliveryMode: "tomorrow",
  cartCustomDate: "",
  currentCat: null,
  currentSub: "ALL",
  searchQuery: "",
  orderFilter: "ALL",
  supplierSearch: "",
  detailObjId: null,
  qtyDraft: {},
  lastSync: 0
};

function $(id) {
  return document.getElementById(id);
}

function esc(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toast(msg) {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function getIsoDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatRuDate(iso) {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-");
    return `${d}.${m}.${y}`;
  }
  return iso;
}

function resolveDeliveryLabel(mode, customIso) {
  if (mode === "today") return `Сегодня (${formatRuDate(getIsoDateOffset(0))})`;
  if (mode === "tomorrow") return `Завтра (${formatRuDate(getIsoDateOffset(1))})`;
  if (customIso) return formatRuDate(customIso);
  return `Завтра (${formatRuDate(getIsoDateOffset(1))})`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      state.cfg = { ...DEFAULT_CFG, ...(saved.cfg || {}) };
      state.role = saved.role || "foreman";
      state.objects = Array.isArray(saved.objects) ? saved.objects : [];
      state.catalog = Array.isArray(saved.catalog) ? saved.catalog : [];
      state.orders = Array.isArray(saved.orders) ? saved.orders : [];
      state.suppliers = Array.isArray(saved.suppliers) ? saved.suppliers : [];
      state.cart = Array.isArray(saved.cart) ? saved.cart : [];
      state.cartDeliveryMode = saved.cartDeliveryMode || "tomorrow";
      state.cartCustomDate = saved.cartCustomDate || getIsoDateOffset(1);
      state.lastSync = saved.lastSync || 0;
    } else {
      state.cartCustomDate = getIsoDateOffset(1);
    }
  } catch (e) {
    console.warn("loadState error", e);
  }
  // По умолчанию при входе авто-фокус на объекте снят
  state.selectedObjId = null;
}

function saveState() {
  try {
    const toSave = {
      cfg: state.cfg,
      role: state.role,
      objects: state.objects,
      catalog: state.catalog,
      orders: state.orders,
      suppliers: state.suppliers,
      cart: state.cart,
      cartDeliveryMode: state.cartDeliveryMode,
      cartCustomDate: state.cartCustomDate,
      lastSync: state.lastSync
    };
    localStorage.setItem(STORE_KEY, JSON.stringify(toSave));
  } catch (e) {
    console.warn("saveState error", e);
  }
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let val = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        val += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        val += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(val.trim());
        val = "";
      } else if (ch === "\n") {
        row.push(val.trim());
        if (row.some(c => c !== "")) rows.push(row);
        row = [];
        val = "";
      } else if (ch !== "\r") {
        val += ch;
      }
    }
  }
  if (val.length > 0 || row.length > 0) {
    row.push(val.trim());
    if (row.some(c => c !== "")) rows.push(row);
  }
  return rows;
}

async function syncAllData(force = false) {
  const pill = $("syncPill");
  if (pill) pill.textContent = "⏳ Синхр...";

  try {
    // 1. Каталог
    if (state.cfg.catalogUrl) {
      const sep = state.cfg.catalogUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${state.cfg.catalogUrl}${sep}_t=${Date.now()}`);
      if (res.ok) {
        const rows = parseCSV(await res.text());
        if (rows.length > 1) {
          state.catalog = rows.slice(1).map((r, idx) => ({
            id: r[0] || `PRD-${idx + 1}`,
            category: r[1] || "Прочее",
            subcategory: r[2] || "Общее",
            name: r[3] || "",
            unit: r[4] || "шт."
          })).filter(x => x.name);
        }
      }
    }

    // 2. Объекты (Google Таблица — главный источник; свежесозданные локально держатся 5 мин)
    if (state.cfg.objectsUrl) {
      const sep = state.cfg.objectsUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${state.cfg.objectsUrl}${sep}_t=${Date.now()}`);
      if (res.ok) {
        const rows = parseCSV(await res.text());
        if (rows.length >= 1) {
          const remoteObjs = rows.slice(1).map((r, idx) => ({
            id: r[0] || `OBJ-SHEET-${idx + 1}`,
            name: r[1] || "",
            foreman: r[2] || "Не указан",
            status: (r[3] || "active").toLowerCase().includes("арх") || (r[3] || "").toLowerCase() === "closed" ? "archived" : "active"
          })).filter(x => x.name);

          const now = Date.now();
          const recentLocal = state.objects.filter(o =>
            o._localCreated && (now - o._localCreated < 5 * 60 * 1000) &&
            !remoteObjs.some(ro => ro.id === o.id || ro.name.toLowerCase() === o.name.toLowerCase())
          );
          state.objects = [...recentLocal, ...remoteObjs];

          if (state.selectedObjId && !state.objects.some(o => o.id === state.selectedObjId && o.status === "active")) {
            state.selectedObjId = null;
          }
        }
      }
    }

    // 3. Поставщики (если задан CSV)
    if (state.cfg.suppliersUrl) {
      const sep = state.cfg.suppliersUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${state.cfg.suppliersUrl}${sep}_t=${Date.now()}`);
      if (res.ok) {
        const rows = parseCSV(await res.text());
        if (rows.length > 1) {
          state.suppliers = rows.slice(1).map((r, idx) => ({
            id: `SUP-${idx + 1}`,
            company: r[0] || "",
            categories: r[1] || "",
            manager: r[2] || "",
            phone: r[3] || "",
            messenger: r[4] || "",
            note: r[5] || ""
          })).filter(x => x.company);
        }
      }
    }

    // 4. Общие заказы (если задан CSV)
    if (state.cfg.ordersUrl) {
      const sep = state.cfg.ordersUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${state.cfg.ordersUrl}${sep}_t=${Date.now()}`);
      if (res.ok) {
        const rows = parseCSV(await res.text());
        if (rows.length > 1) {
          const remoteOrders = rows.slice(1).map((r, idx) => ({
            orderId: r[0] || `ORD-R-${idx + 1}`,
            createdAt: r[1] || "",
            objectId: r[2] || "",
            objectName: r[3] || "Объект",
            foreman: r[4] || "",
            deliveryDate: r[5] || "",
            itemsText: r[6] || "",
            note: r[7] || "",
            status: r[8] || "Новая"
          })).filter(x => x.itemsText || x.objectName);

          const localOnly = state.orders.filter(lo => !remoteOrders.some(ro => ro.orderId === lo.orderId));
          state.orders = [...localOnly, ...remoteOrders];
        }
      }
    }

    state.lastSync = Date.now();
    saveState();
    if (force) toast("✅ Данные обновлены из таблицы");
  } catch (e) {
    console.warn("syncAllData error", e);
    if (force) toast("⚠️ Ошибка сети при обновлении");
  }

  renderAll();
}

// === РОЛИ И PIN ===
function updateRoleUI() {
  const roleNames = {
    foreman: "👷 Ответственный",
    supply: "🚚 Снабженец",
    director: "👔 Директор"
  };
  const btn = $("roleSwitcherBtn");
  if (btn) btn.textContent = `${roleNames[state.role] || "👷 Ответственный"} ▾`;

  const settingsBtn = $("settingsBtn");
  if (settingsBtn) {
    settingsBtn.style.display = state.role === "director" ? "flex" : "none";
  }

  const navSup = $("navSuppliersBtn");
  if (navSup) {
    navSup.style.display = (state.role === "supply" || state.role === "director") ? "flex" : "none";
  }

  const navArch = $("navArchiveBtn");
  if (navArch) {
    navArch.style.display = state.role === "foreman" ? "none" : "flex";
  }

  const supplyFilters = $("supplyStatusFilters");
  if (supplyFilters) {
    supplyFilters.style.display = (state.role === "supply" || state.role === "director") ? "flex" : "none";
  }
}

function openRoleModal() {
  state.pendingRole = null;
  const pinBlock = $("rolePinBlock");
  if (pinBlock) pinBlock.style.display = "none";
  const pinInput = $("rolePinInput");
  if (pinInput) pinInput.value = "";
  openModal("roleModal");
}

function selectRoleAttempt(targetRole) {
  if (targetRole === "foreman" || targetRole === state.role) {
    applyRole(targetRole);
    closeModal("roleModal");
    return;
  }
  state.pendingRole = targetRole;
  const pinBlock = $("rolePinBlock");
  const pinLabel = $("rolePinLabel");
  const pinInput = $("rolePinInput");
  if (pinLabel) {
    pinLabel.textContent = targetRole === "director"
      ? "Введите PIN-код для роли 👔 Директор:"
      : "Введите PIN-код для роли 🚚 Снабженец:";
  }
  if (pinInput) pinInput.value = "";
  if (pinBlock) pinBlock.style.display = "block";
}

function confirmRolePin() {
  const val = ($("rolePinInput")?.value || "").trim();
  if (!state.pendingRole) return;
  const expected = state.pendingRole === "director" ? state.cfg.pinDirector : state.cfg.pinSupply;
  if (val === expected) {
    applyRole(state.pendingRole);
    closeModal("roleModal");
  } else {
    toast("❌ Неверный PIN-код");
  }
}

function applyRole(role) {
  state.role = role;
  saveState();
  updateRoleUI();
  if (role === "supply") {
    switchTab("orders");
  } else {
    switchTab("menu");
  }
  renderAll();
  const labels = { foreman: "👷 Ответственный", supply: "🚚 Снабженец", director: "👔 Директор" };
  toast(`Режим: ${labels[role]}`);
}

// === НАВИГАЦИЯ ===
function goHome() {
  if (state.role === "supply") {
    switchTab("orders");
  } else {
    switchTab("menu");
  }
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
  const sec = $(`sec-${tab}`);
  if (sec) sec.classList.add("active");

  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  const nav = document.querySelector(`.nav-btn[data-tab="${tab}"]`);
  if (nav) nav.classList.add("active");

  renderAll();
}

function handleCatalogNavClick() {
  if (state.activeTab === "catalog") {
    backToCategories();
  } else {
    switchTab("catalog");
  }
}

function backToCategories() {
  state.currentCat = null;
  state.currentSub = "ALL";
  state.searchQuery = "";
  const sb = $("searchInput");
  if (sb) sb.value = "";
  renderCatalog();
}

// === МОДАЛЬНЫЕ ОКНА ===
function openModal(id) {
  const el = $(id);
  if (el) el.classList.add("open");
}

function closeModal(id) {
  const el = $(id);
  if (el) el.classList.remove("open");
}

function closeModalOnBg(e, id) {
  if (e && e.target && e.target.id === id) {
    closeModal(id);
  }
}

// === ОБЪЕКТЫ ===
function getSelectedObject() {
  return state.objects.find(o => o.id === state.selectedObjId && o.status === "active") || null;
}

function updateTopBar() {
  const pill = $("syncPill");
  if (pill) {
    pill.textContent = `${state.catalog.length} поз.`;
    pill.classList.toggle("warn", state.catalog.length === 0);
  }

  const stText = $("statusText");
  const stBtn = $("statusActionBtn");
  const obj = getSelectedObject();
  if (stText) {
    if (obj) {
      stText.textContent = `✅ ${obj.name}`;
      stText.className = "status-text active-obj";
      if (stBtn) stBtn.textContent = "Сменить";
    } else {
      stText.textContent = "⚠️ Объект не выбран";
      stText.className = "status-text browse";
      if (stBtn) stBtn.textContent = "Выбрать";
    }
  }
}

function openNewObjModal() {
  const n = $("newObjName");
  const f = $("newObjForeman");
  if (n) { n.value = ""; n.placeholder = ""; }
  if (f) { f.value = ""; f.placeholder = ""; }
  openModal("newObjModal");
}

async function createNewObject() {
  const name = ($("newObjName")?.value || "").trim();
  const foreman = ($("newObjForeman")?.value || "").trim();
  if (!name) {
    toast("Введите название или адрес объекта");
    return;
  }
  if (!foreman) {
    toast("Укажите ответственного на объекте");
    return;
  }

  const newObj = {
    id: `OBJ-${Date.now()}`,
    name,
    foreman,
    status: "active",
    _localCreated: Date.now()
  };

  state.objects.unshift(newObj);
  state.selectedObjId = newObj.id;
  saveState();
  closeModal("newObjModal");

  // Сразу переходим в общую сетку категорий каталога
  state.currentCat = null;
  state.currentSub = "ALL";
  state.searchQuery = "";
  const sb = $("searchInput");
  if (sb) sb.value = "";
  switchTab("catalog");
  toast(`✅ Объект «${name}» создан`);

  if (state.cfg.webhookUrl) {
    try {
      await fetch(state.cfg.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "new_object",
          objectId: newObj.id,
          objectName: newObj.name,
          foreman: newObj.foreman,
          createdAt: new Date().toLocaleString("ru-RU")
        })
      });
    } catch (e) {
      console.warn("Webhook new_object error", e);
    }
  }
}

function openObjDetail(objId) {
  const obj = state.objects.find(o => o.id === objId);
  if (!obj) return;
  state.detailObjId = objId;

  const title = $("objDetailTitle");
  if (title) title.textContent = `🏗️ ${obj.name}`;

  const body = $("objDetailBody");
  if (!body) return;

  const objOrders = state.orders.filter(ord =>
    ord.objectId === obj.id || (ord.objectName && ord.objectName.toLowerCase() === obj.name.toLowerCase())
  );

  const canArchive = state.role === "director" && obj.status === "active";

  body.innerHTML = `
    <div class="card-box" style="margin-bottom:12px;">
      <div style="font-size:13px;color:var(--muted);">Ответственный: <strong style="color:var(--text);">${esc(obj.foreman)}</strong></div>
      <div style="font-size:13px;color:var(--muted);margin-top:4px;">Статус: <strong style="color:${obj.status === "active" ? "var(--green-bright)" : "#fbbf24"};">${obj.status === "active" ? "Активный объект" : "В архиве"}</strong></div>
    </div>

    ${obj.status === "active" ? `
      <button class="btn-primary" style="margin-bottom:10px;" onclick="selectObjForShopping('${esc(obj.id)}')">🧱 Выбрать для закупки и открыть каталог</button>
    ` : `
      <button class="btn-secondary" style="margin-bottom:10px;" onclick="restoreObjectFromArchive('${esc(obj.id)}')">♻️ Вернуть объект в активные</button>
    `}

    ${canArchive ? `
      <button class="btn-danger-outline" style="margin-bottom:14px;" onclick="archiveObject('${esc(obj.id)}')">📦 Закрыть объект и отправить в архив</button>
    ` : ""}

    <div style="font-size:14px;font-weight:800;margin-bottom:8px;">📋 Уже заказано на объект (${objOrders.length})</div>
    ${objOrders.length === 0 ? `<div class="empty-state" style="padding:18px;">По этому объекту пока нет заявок</div>` : objOrders.map(o => `
      <div class="hist-card">
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:11px;color:var(--muted);">
          <span>${esc(o.createdAt || "")}</span>
          <span style="color:#fdba74;font-weight:700;">📅 ${esc(o.deliveryDate || "Не указана")}</span>
        </div>
        <div style="font-size:13px;margin-top:5px;white-space:pre-line;line-height:1.4;">${esc(o.itemsText)}</div>
      </div>
    `).join("")}
  `;

  openModal("objDetailModal");
}

function selectObjForShopping(objId) {
  state.selectedObjId = objId;
  saveState();
  closeModal("objDetailModal");
  state.currentCat = null;
  state.currentSub = "ALL";
  state.searchQuery = "";
  const sb = $("searchInput");
  if (sb) sb.value = "";
  switchTab("catalog");
  toast("✅ Объект выбран для закупки");
}

function archiveObject(objId) {
  const obj = state.objects.find(o => o.id === objId);
  if (!obj) return;
  obj.status = "archived";
  if (state.selectedObjId === objId) state.selectedObjId = null;
  saveState();
  closeModal("objDetailModal");
  renderAll();
  toast("📦 Объект закрыт и перенесён в архив");
}

function restoreObjectFromArchive(objId) {
  const obj = state.objects.find(o => o.id === objId);
  if (!obj) return;
  obj.status = "active";
  saveState();
  closeModal("objDetailModal");
  renderAll();
  toast("✅ Объект возвращён в активные");
}

function renderObjects() {
  const list = $("objectsList");
  if (!list) return;
  const activeObjs = state.objects.filter(o => o.status === "active");

  if (activeObjs.length === 0) {
    list.innerHTML = `<div class="empty-state">Активных объектов пока нет.<br>Нажмите «+ Создать новый объект» выше.</div>`;
    return;
  }

  list.innerHTML = activeObjs.map(o => {
    const isSel = o.id === state.selectedObjId;
    const count = state.orders.filter(ord => ord.objectId === o.id || ord.objectName === o.name).length;
    return `
      <div class="obj-card ${isSel ? "selected" : ""}" onclick="openObjDetail('${esc(o.id)}')">
        <div class="obj-card-top">
          <div class="obj-name">🏗️ ${esc(o.name)}</div>
          ${isSel ? `<span class="obj-badge-active">✓ Активен</span>` : `<span style="font-size:11px;color:var(--muted);">Заявок: ${count}</span>`}
        </div>
        <div class="obj-foreman">👷 Ответственный: ${esc(o.foreman)}</div>
      </div>
    `;
  }).join("");
}

function renderArchive() {
  const list = $("archiveList");
  if (!list) return;
  const archObjs = state.objects.filter(o => o.status === "archived");

  if (archObjs.length === 0) {
    list.innerHTML = `<div class="empty-state">В архиве пока нет закрытых объектов.</div>`;
    return;
  }

  list.innerHTML = archObjs.map(o => `
    <div class="obj-card" onclick="openObjDetail('${esc(o.id)}')">
      <div class="obj-card-top">
        <div class="obj-name">📦 ${esc(o.name)}</div>
        <span style="font-size:11px;color:#fbbf24;">Архив</span>
      </div>
      <div class="obj-foreman">👷 Ответственный: ${esc(o.foreman)}</div>
    </div>
  `).join("");
}

// === КАТАЛОГ ===
function getCategoriesList() {
  const map = new Map();
  // Спецразделы всегда доступны
  map.set("🚪 Двери", { name: "🚪 Двери", count: 2, isSpecial: "doors" });
  map.set("🏗️ Спецтехника", { name: "🏗️ Спецтехника", count: 1, isSpecial: "machinery" });

  state.catalog.forEach(item => {
    const cat = item.category || "Прочее";
    if (!map.has(cat)) {
      map.set(cat, { name: cat, count: 0, isSpecial: null });
    }
    map.get(cat).count += 1;
  });

  return Array.from(map.values());
}

function onSearchCatalog(val) {
  state.searchQuery = (val || "").trim();
  renderCatalog();
}

function openCategory(catName) {
  state.currentCat = catName;
  state.currentSub = "ALL";
  renderCatalog();
}

function selectSubcategory(sub) {
  state.currentSub = sub;
  renderCatalog();
}

function changeItemQty(itemId, delta) {
  const cur = state.qtyDraft[itemId] || 1;
  const next = Math.max(1, cur + delta);
  state.qtyDraft[itemId] = next;
  const inp = $(`qty_${itemId}`);
  if (inp) inp.value = next;
}

function setItemQtyDirect(itemId, val) {
  const num = Math.max(1, parseInt(val, 10) || 1);
  state.qtyDraft[itemId] = num;
}

function addCatalogItemToCart(itemId) {
  const item = state.catalog.find(x => x.id === itemId);
  if (!item) return;
  const qty = state.qtyDraft[itemId] || 1;

  const existing = state.cart.find(c => c.id === item.id && !c.customDate);
  if (existing) {
    existing.qty += qty;
  } else {
    state.cart.push({
      uid: `C-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      id: item.id,
      name: item.name,
      category: item.category,
      unit: item.unit,
      qty: qty,
      customDate: ""
    });
  }

  // Сохраняем выбранное количество слева в счётчике и обновляем UI
  saveState();
  updateCartBadge();
  renderCatalog();
  toast(`✅ Добавлено: ${item.name} (${qty} ${item.unit})`);
}

function addCustomItemToCart(payload) {
  state.cart.push({
    uid: `C-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    id: payload.id || `SPEC-${Date.now()}`,
    name: payload.name,
    category: payload.category || "Спецзаказ",
    unit: payload.unit || "шт.",
    qty: payload.qty || 1,
    customDate: payload.customDate || ""
  });
  saveState();
  updateCartBadge();
  toast(`✅ Добавлено в корзину`);
}

function renderCatalog() {
  const catGrid = $("catGrid");
  const itemsWrap = $("catalogItemsWrap");
  const backBar = $("catBackBar");
  const catTitle = $("currentCatTitle");
  const subRow = $("subcatPills");
  const itemsList = $("catalogItemsList");
  if (!catGrid || !itemsWrap) return;

  const q = state.searchQuery.toLowerCase();

  // Режим поиска
  if (q.length > 0) {
    catGrid.style.display = "none";
    itemsWrap.style.display = "block";
    if (backBar) backBar.style.display = "flex";
    if (catTitle) catTitle.textContent = `Поиск: «${state.searchQuery}»`;
    if (subRow) subRow.innerHTML = "";

    const found = state.catalog.filter(x =>
      x.name.toLowerCase().includes(q) || x.category.toLowerCase().includes(q) || x.subcategory.toLowerCase().includes(q)
    );
    itemsList.innerHTML = renderItemsHTML(found);
    return;
  }

  // Сетка категорий
  if (!state.currentCat) {
    catGrid.style.display = "grid";
    itemsWrap.style.display = "none";
    if (backBar) backBar.style.display = "none";

    const cats = getCategoriesList();
    catGrid.innerHTML = cats.map((c, idx) => {
      const st = CAT_STYLES[idx % CAT_STYLES.length];
      const cleanName = c.name.replace(/^\d+\.\s*/, "");
      const hasEmoji = /^[\u{1F300}-\u{1FAFF}]/u.test(cleanName);
      const icon = hasEmoji ? "" : st.icon;
      return `
        <div class="cat-card" style="--cat-bg:${st.bg};--cat-border:${st.border};--cat-accent:${st.accent};" onclick="openCategory('${esc(c.name)}')">
          ${icon ? `<div class="cat-card-icon">${icon}</div>` : ""}
          <div class="cat-card-title">${esc(cleanName)}</div>
          <div class="cat-card-count">${c.count} поз.</div>
        </div>
      `;
    }).join("");
    return;
  }

  // Внутри выбранной категории
  catGrid.style.display = "none";
  itemsWrap.style.display = "block";
  if (backBar) backBar.style.display = "flex";
  if (catTitle) catTitle.textContent = state.currentCat.replace(/^\d+\.\s*/, "");

  // Спецразделы (Двери / Спецтехника)
  if (state.currentCat === "🚪 Двери") {
    if (subRow) subRow.innerHTML = "";
    itemsList.innerHTML = typeof window.renderDoorsCategoryHTML === "function"
      ? window.renderDoorsCategoryHTML()
      : `<div class="empty-state">Загрузите specials.js для отображения дверей</div>`;
    return;
  }

  if (state.currentCat === "🏗️ Спецтехника") {
    if (subRow) subRow.innerHTML = "";
    itemsList.innerHTML = typeof window.renderMachineryCategoryHTML === "function"
      ? window.renderMachineryCategoryHTML()
      : `<div class="empty-state">Загрузите specials.js для отображения спецтехники</div>`;
    return;
  }

  const catItems = state.catalog.filter(x => x.category === state.currentCat);
  const subs = ["ALL", ...new Set(catItems.map(x => x.subcategory).filter(Boolean))];

  if (subRow) {
    subRow.innerHTML = subs.length > 2 ? subs.map(s => `
      <button class="pill ${state.currentSub === s ? "active" : ""}" onclick="selectSubcategory('${esc(s)}')">
        ${s === "ALL" ? "Все" : esc(s)}
      </button>
    `).join("") : "";
  }

  const filtered = state.currentSub === "ALL"
    ? catItems
    : catItems.filter(x => x.subcategory === state.currentSub);

  let specialHtml = "";
  if (typeof window.renderCategoryCalculatorsHTML === "function") {
    specialHtml = window.renderCategoryCalculatorsHTML(state.currentCat, state.catalog);
  }

  itemsList.innerHTML = specialHtml + renderItemsHTML(filtered);
}

function renderItemsHTML(items) {
  if (!items || items.length === 0) {
    return `<div class="empty-state">Ничего не найдено</div>`;
  }
  return items.map(item => {
    const draft = state.qtyDraft[item.id] || 1;
    const inCartQty = state.cart
      .filter(c => c.id === item.id)
      .reduce((sum, c) => sum + c.qty, 0);

    return `
      <div class="item-card">
        <div>
          <div class="item-name">${esc(item.name)}</div>
          <div class="item-meta">${esc(item.subcategory)} · ${esc(item.unit)}</div>
        </div>
        <div class="item-controls">
          <div class="qty-box">
            <button class="qty-btn" onclick="changeItemQty('${esc(item.id)}', -1)">−</button>
            <input class="qty-input" id="qty_${esc(item.id)}" type="number" min="1" value="${draft}" onchange="setItemQtyDirect('${esc(item.id)}', this.value)">
            <button class="qty-btn" onclick="changeItemQty('${esc(item.id)}', 1)">+</button>
          </div>
          <button class="add-btn ${inCartQty > 0 ? "in-cart" : ""}" onclick="addCatalogItemToCart('${esc(item.id)}')">
            ${inCartQty > 0 ? `✓ В корзине (${inCartQty})` : "+ В корзину"}
          </button>
        </div>
      </div>
    `;
  }).join("");
}

// === КОРЗИНА И ОТПРАВКА ===
function updateCartBadge() {
  const badge = $("cartBadge");
  if (!badge) return;
  const totalPositions = state.cart.length;
  if (totalPositions > 0) {
    badge.style.display = "flex";
    badge.textContent = String(totalPositions);
  } else {
    badge.style.display = "none";
  }
}

function setCartDeliveryMode(mode) {
  state.cartDeliveryMode = mode;
  if (mode === "today") state.cartCustomDate = getIsoDateOffset(0);
  if (mode === "tomorrow") state.cartCustomDate = getIsoDateOffset(1);
  saveState();
  renderCart();
}

function setCartCustomDate(val) {
  state.cartDeliveryMode = "custom";
  state.cartCustomDate = val;
  saveState();
  renderCart();
}

function setCartItemDate(uid, val) {
  const row = state.cart.find(c => c.uid === uid);
  if (row) {
    row.customDate = val;
    saveState();
    renderCart();
  }
}

function updateCartRowQty(uid, delta) {
  const idx = state.cart.findIndex(c => c.uid === uid);
  if (idx === -1) return;
  state.cart[idx].qty += delta;
  if (state.cart[idx].qty <= 0) {
    state.cart.splice(idx, 1);
  }
  saveState();
  updateCartBadge();
  renderCart();
}

function removeCartRow(uid) {
  state.cart = state.cart.filter(c => c.uid !== uid);
  saveState();
  updateCartBadge();
  renderCart();
}

function renderCart() {
  const box = $("cartContent");
  if (!box) return;
  const obj = getSelectedObject();

  if (state.cart.length === 0) {
    box.innerHTML = `
      <div class="empty-state">
        Корзина пуста.<br><br>
        <button class="btn-primary" style="max-width:240px;" onclick="switchTab('catalog')">🧱 Перейти в каталог</button>
      </div>
    `;
    return;
  }

  const globalDateStr = resolveDeliveryLabel(state.cartDeliveryMode, state.cartCustomDate);

  box.innerHTML = `
    <div class="card-box">
      <div style="font-size:12px;color:var(--muted);">Объект закупки:</div>
      <div style="font-size:15px;font-weight:800;margin-top:2px;color:${obj ? "var(--green-bright)" : "#fbbf24"};">
        ${obj ? `🏗️ ${esc(obj.name)} (${esc(obj.foreman)})` : "⚠️ Выберите объект перед отправкой"}
      </div>
      ${!obj ? `<button class="btn-secondary" style="margin-top:8px;" onclick="switchTab('menu')">Выбрать объект</button>` : ""}
    </div>

    <div class="card-box">
      <div style="font-size:12px;font-weight:800;color:var(--muted);margin-bottom:8px;">📅 Общая дата поставки на объект:</div>
      <div class="date-chip-row">
        <button class="date-chip ${state.cartDeliveryMode === "today" ? "active" : ""}" onclick="setCartDeliveryMode('today')">Сегодня</button>
        <button class="date-chip ${state.cartDeliveryMode === "tomorrow" ? "active" : ""}" onclick="setCartDeliveryMode('tomorrow')">Завтра</button>
        <button class="date-chip ${state.cartDeliveryMode === "custom" ? "active" : ""}" onclick="setCartDeliveryMode('custom')">Другая дата</button>
      </div>
      <div class="field" style="margin-bottom:0;">
        <input type="date" value="${esc(state.cartCustomDate || getIsoDateOffset(1))}" onchange="setCartCustomDate(this.value)">
      </div>
      <div style="font-size:12px;color:#fdba74;margin-top:6px;">Выбрано: <strong>${esc(globalDateStr)}</strong></div>
    </div>

    ${state.cart.map(c => `
      <div class="cart-row">
        <div class="cart-row-top">
          <div>
            <div class="cart-row-title">${esc(c.name)}</div>
            <div class="cart-row-sub">${esc(c.category)} · ${c.qty} ${esc(c.unit)}</div>
          </div>
          <button class="del-btn" onclick="removeCartRow('${esc(c.uid)}')">✕</button>
        </div>
        <div class="cart-date-row">
          <div class="qty-box">
            <button class="qty-btn" onclick="updateCartRowQty('${esc(c.uid)}', -1)">−</button>
            <div style="padding:0 10px;font-weight:800;font-size:13px;">${c.qty} ${esc(c.unit)}</div>
            <button class="qty-btn" onclick="updateCartRowQty('${esc(c.uid)}', 1)">+</button>
          </div>
          <div style="flex:1;min-width:145px;">
            <input type="date" style="width:100%;height:36px;background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:4px 8px;color:var(--text);font-size:14px;color-scheme:dark;"
              value="${esc(c.customDate || "")}"
              onchange="setCartItemDate('${esc(c.uid)}', this.value)"
              title="Отдельная дата для этой позиции">
          </div>
        </div>
        ${c.customDate ? `<div style="font-size:11px;color:#fdba74;margin-top:4px;">📅 Своя дата позиции: ${esc(formatRuDate(c.customDate))}</div>` : ""}
      </div>
    `).join("")}

    <div class="field" style="margin-top:10px;">
      <label>Комментарий к заявке (необязательно)</label>
      <input id="orderNoteInput" type="text" placeholder="Например: разгрузка краном, позвонить за час">
    </div>

    <button id="sendOrderBtn" class="btn-primary" onclick="submitCartOrder()">🚀 Отправить заявку в снабжение</button>
  `;
}

async function submitOrderPayload(itemsList, deliveryDateLabel, noteText) {
  const obj = getSelectedObject();
  if (!obj) {
    toast("⚠️ Сначала выберите объект!");
    switchTab("menu");
    return false;
  }

  const orderId = `ORD-${Date.now().toString().slice(-6)}`;
  const createdAt = new Date().toLocaleString("ru-RU");
  const itemsText = itemsList.map((it, idx) => {
    const posDate = it.customDate ? ` [на ${formatRuDate(it.customDate)}]` : "";
    return `${idx + 1}. ${it.name} — ${it.qty} ${it.unit}${posDate}`;
  }).join("\n");

  const orderRecord = {
    orderId,
    createdAt,
    objectId: obj.id,
    objectName: obj.name,
    foreman: obj.foreman,
    deliveryDate: deliveryDateLabel,
    items: itemsList,
    itemsText,
    note: noteText || "",
    status: "Новая"
  };

  state.orders.unshift(orderRecord);
  saveState();

  if (state.cfg.webhookUrl) {
    try {
      await fetch(state.cfg.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "new_order",
          ...orderRecord
        })
      });
    } catch (e) {
      console.warn("Webhook new_order error", e);
    }
  }

  return true;
}

async function submitCartOrder() {
  if (state.cart.length === 0) return;
  const btn = $("sendOrderBtn");
  if (btn) btn.disabled = true;

  const deliveryLabel = resolveDeliveryLabel(state.cartDeliveryMode, state.cartCustomDate);
  const note = ($("orderNoteInput")?.value || "").trim();

  const ok = await submitOrderPayload([...state.cart], deliveryLabel, note);
  if (btn) btn.disabled = false;

  if (ok) {
    state.cart = [];
    saveState();
    updateCartBadge();
    switchTab("orders");
    toast("✅ Заявка отправлена в снабжение!");
  }
}

// === ЗАЯВКИ И ПОСТАВЩИКИ ===
function setOrderFilter(st) {
  state.orderFilter = st;
  renderOrders();
}

function changeOrderStatus(orderId, newStatus) {
  const ord = state.orders.find(o => o.orderId === orderId);
  if (ord) {
    ord.status = newStatus;
    saveState();
    renderOrders();
    toast(`Статус: ${newStatus}`);
  }
}

function copyOrderForSupplier(orderId) {
  const ord = state.orders.find(o => o.orderId === orderId);
  if (!ord) return;
  const text = `Заявка ${ord.orderId}\nОбъект: ${ord.objectName}\nДата поставки: ${ord.deliveryDate || "Не указана"}\n\n${ord.itemsText}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => toast("📋 Текст заявки скопирован"));
  } else {
    toast("📋 Заявка готова к отправке");
  }
}

function getMatchingSuppliersForOrder(ord) {
  if (!state.suppliers || state.suppliers.length === 0) return [];
  const hay = (ord.itemsText || "").toLowerCase();
  return state.suppliers.filter(s => {
    const cats = (s.categories || "").toLowerCase().split(/[,;/]+/).map(x => x.trim()).filter(Boolean);
    return cats.some(c => hay.includes(c.replace(/^\d+\.\s*/, "").slice(0, 6)));
  });
}

function renderOrders() {
  const list = $("ordersList");
  if (!list) return;

  let filtered = [...state.orders];
  if (state.orderFilter !== "ALL") {
    filtered = filtered.filter(o => (o.status || "Новая") === state.orderFilter);
  }

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-state">Заявок пока нет.</div>`;
    return;
  }

  const isSupplyOrDir = state.role === "supply" || state.role === "director";

  list.innerHTML = filtered.map(o => {
    const matched = isSupplyOrDir ? getMatchingSuppliersForOrder(o) : [];
    return `
      <div class="card-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
          <strong style="font-size:14px;">🏗️ ${esc(o.objectName)}</strong>
          <span style="font-size:11px;font-weight:800;padding:3px 8px;border-radius:999px;background:rgba(249,115,22,0.16);color:#fdba74;">${esc(o.status || "Новая")}</span>
        </div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:6px;">
          📅 Поставка: <strong style="color:var(--text);">${esc(o.deliveryDate || "Не указана")}</strong> · 👷 ${esc(o.foreman || "")}
        </div>
        <div style="font-size:13px;white-space:pre-line;line-height:1.45;background:var(--surface);padding:9px;border-radius:10px;border:1px solid var(--border);">${esc(o.itemsText)}</div>
        ${o.note ? `<div style="font-size:12px;color:#fbbf24;margin-top:6px;">💬 ${esc(o.note)}</div>` : ""}

        ${isSupplyOrDir ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
            <button class="date-chip" onclick="changeOrderStatus('${esc(o.orderId)}', 'В работе')">🚚 В работу</button>
            <button class="date-chip" onclick="changeOrderStatus('${esc(o.orderId)}', 'Доставлено')">✅ Доставлено</button>
            <button class="date-chip" onclick="copyOrderForSupplier('${esc(o.orderId)}')">📋 Копировать</button>
          </div>
          ${matched.length > 0 ? `
            <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);">
              <div style="font-size:11px;color:var(--muted);margin-bottom:5px;">🏢 Подходящие поставщики:</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${matched.map(s => `<button class="pill" onclick="openSupplierCard('${esc(s.id)}', '${esc(o.orderId)}')">${esc(s.company)}</button>`).join("")}
              </div>
            </div>
          ` : ""}
        ` : ""}
      </div>
    `;
  }).join("");
}

function onSearchSuppliers(val) {
  state.supplierSearch = (val || "").trim().toLowerCase();
  renderSuppliers();
}

function renderSuppliers() {
  const list = $("suppliersList");
  if (!list) return;

  let items = [...state.suppliers];
  if (state.supplierSearch) {
    items = items.filter(s =>
      s.company.toLowerCase().includes(state.supplierSearch) ||
      s.categories.toLowerCase().includes(state.supplierSearch) ||
      s.manager.toLowerCase().includes(state.supplierSearch)
    );
  }

  if (items.length === 0) {
    list.innerHTML = `<div class="empty-state">Список поставщиков пуст.<br>Укажите CSV-ссылку на лист «Поставщики» в настройках ⚙️ (под ролью Директор).</div>`;
    return;
  }

  list.innerHTML = items.map(s => `
    <div class="obj-card" onclick="openSupplierCard('${esc(s.id)}')">
      <div class="obj-card-top">
        <div class="obj-name">🏢 ${esc(s.company)}</div>
        <span style="font-size:11px;color:#fdba74;">Контакты →</span>
      </div>
      ${s.categories ? `<div class="obj-foreman">📦 ${esc(s.categories)}</div>` : ""}
      ${s.manager ? `<div class="obj-foreman">👤 Менеджер: ${esc(s.manager)}</div>` : ""}
    </div>
  `).join("");
}

function openSupplierCard(supId, fromOrderId = null) {
  const s = state.suppliers.find(x => x.id === supId);
  if (!s) return;
  if (fromOrderId) copyOrderForSupplier(fromOrderId);

  const title = $("supplierModalTitle");
  if (title) title.textContent = `🏢 ${s.company}`;

  const body = $("supplierModalBody");
  if (!body) return;

  const cleanPhone = (s.phone || "").replace(/[^\d+]/g, "");
  body.innerHTML = `
    <div class="card-box">
      ${s.manager ? `<div style="margin-bottom:6px;">👤 Менеджер: <strong>${esc(s.manager)}</strong></div>` : ""}
      ${s.categories ? `<div style="margin-bottom:6px;color:var(--muted);">📦 Направление: ${esc(s.categories)}</div>` : ""}
      ${s.phone ? `<div style="margin-bottom:6px;">📞 Телефон: <strong>${esc(s.phone)}</strong></div>` : ""}
      ${s.messenger ? `<div style="margin-bottom:6px;">💬 Мессенджер: <strong>${esc(s.messenger)}</strong></div>` : ""}
      ${s.note ? `<div style="font-size:12px;color:var(--muted);margin-top:6px;">${esc(s.note)}</div>` : ""}
    </div>
    ${cleanPhone ? `<a href="tel:${esc(cleanPhone)}" class="btn-primary" style="display:block;text-align:center;text-decoration:none;margin-bottom:8px;">📞 Позвонить менеджеру</a>` : ""}
  `;
  openModal("supplierModal");
}

// === НАСТРОЙКИ (ТОЛЬКО ДИРЕКТОР) ===
function openSettingsModal() {
  if (state.role !== "director") {
    toast("Настройки доступны только в роли Директор");
    return;
  }
  if ($("cfgCatalogUrl")) $("cfgCatalogUrl").value = state.cfg.catalogUrl || "";
  if ($("cfgObjectsUrl")) $("cfgObjectsUrl").value = state.cfg.objectsUrl || "";
  if ($("cfgOrdersUrl")) $("cfgOrdersUrl").value = state.cfg.ordersUrl || "";
  if ($("cfgSuppliersUrl")) $("cfgSuppliersUrl").value = state.cfg.suppliersUrl || "";
  if ($("cfgWebhookUrl")) $("cfgWebhookUrl").value = state.cfg.webhookUrl || "";
  if ($("cfgPinSupply")) $("cfgPinSupply").value = state.cfg.pinSupply || "1111";
  if ($("cfgPinDirector")) $("cfgPinDirector").value = state.cfg.pinDirector || "2222";
  openModal("settingsModal");
}

function saveSettings() {
  state.cfg.catalogUrl = ($("cfgCatalogUrl")?.value || "").trim();
  state.cfg.objectsUrl = ($("cfgObjectsUrl")?.value || "").trim();
  state.cfg.ordersUrl = ($("cfgOrdersUrl")?.value || "").trim();
  state.cfg.suppliersUrl = ($("cfgSuppliersUrl")?.value || "").trim();
  state.cfg.webhookUrl = ($("cfgWebhookUrl")?.value || "").trim();
  state.cfg.pinSupply = ($("cfgPinSupply")?.value || "1111").trim() || "1111";
  state.cfg.pinDirector = ($("cfgPinDirector")?.value || "2222").trim() || "2222";
  saveState();
  closeModal("settingsModal");
  syncAllData(true);
}

function forceResetCache() {
  localStorage.removeItem(STORE_KEY);
  toast("🔄 Кэш очищен, перезагрузка...");
  setTimeout(() => location.reload(), 400);
}

function renderAll() {
  updateRoleUI();
  updateTopBar();
  updateCartBadge();
  renderObjects();
  renderCatalog();
  renderCart();
  renderOrders();
  renderSuppliers();
  renderArchive();
}

// Экспорт функций в window для inline onclick в index.html
Object.assign(window, {
  openRoleModal,
  selectRoleAttempt,
  confirmRolePin,
  goHome,
  switchTab,
  handleCatalogNavClick,
  backToCategories,
  openModal,
  closeModal,
  closeModalOnBg,
  openNewObjModal,
  createNewObject,
  openObjDetail,
  selectObjForShopping,
  archiveObject,
  restoreObjectFromArchive,
  onSearchCatalog,
  openCategory,
  selectSubcategory,
  changeItemQty,
  setItemQtyDirect,
  addCatalogItemToCart,
  addCustomItemToCart,
  setCartDeliveryMode,
  setCartCustomDate,
  setCartItemDate,
  updateCartRowQty,
  removeCartRow,
  submitOrderPayload,
  submitCartOrder,
  setOrderFilter,
  changeOrderStatus,
  copyOrderForSupplier,
  onSearchSuppliers,
  openSupplierCard,
  openSettingsModal,
  saveSettings,
  forceResetCache,
  syncAllData
});

document.addEventListener("DOMContentLoaded", () => {
  loadState();
  renderAll();
  syncAllData(false);
});
