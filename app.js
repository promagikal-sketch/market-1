// СтройМаркет — основная логика приложения (3 роли, синхронизация с Google Таблицами, Поставщики, Заявки)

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
  "Металлопрокат": { icon: "⚙️", bg: "rgba(148,163,184,0.12)", border: "rgba(148,163,184,0.35)", accent: "#cbd5e1" },
  "Бетон и ЖБИ": { icon: "🧱", bg: "rgba(168,162,158,0.12)", border: "rgba(168,162,158,0.35)", accent: "#d6d3d1" },
  "Пиломатериалы": { icon: "🪵", bg: "rgba(217,119,6,0.12)", border: "rgba(217,119,6,0.35)", accent: "#fbbf24" },
  "Общестроительные материалы": { icon: "🏗️", bg: "rgba(249,115,22,0.10)", border: "rgba(249,115,22,0.32)", accent: "#fdba74" },
  "Сухие смеси и штукатурки": { icon: "🥡", bg: "rgba(56,189,248,0.11)", border: "rgba(56,189,248,0.35)", accent: "#7dd3fc" },
  "Гипсокартон и комплектующие": { icon: "📐", bg: "rgba(52,211,153,0.11)", border: "rgba(52,211,153,0.35)", accent: "#6ee7b7" },
  "Утеплитель и изоляция": { icon: "🧶", bg: "rgba(251,146,60,0.11)", border: "rgba(251,146,60,0.35)", accent: "#fdba74" },
  "Лакокрасочные материалы": { icon: "🎨", bg: "rgba(192,132,252,0.12)", border: "rgba(192,132,252,0.35)", accent: "#d8b4fe" },
  "Сантехника и отопление": { icon: "🚰", bg: "rgba(59,130,246,0.12)", border: "rgba(59,130,246,0.35)", accent: "#93c5fd" },
  "Электрика и освещение": { icon: "⚡", bg: "rgba(250,204,21,0.12)", border: "rgba(250,204,21,0.35)", accent: "#fde047" },
  "Напольные покрытия и плитка": { icon: "🔲", bg: "rgba(45,212,191,0.11)", border: "rgba(45,212,191,0.35)", accent: "#5eead4" },
  "Инструмент и расходники": { icon: "🛠️", bg: "rgba(244,63,94,0.11)", border: "rgba(244,63,94,0.35)", accent: "#fda4af" },
  "Расходники и инструмент": { icon: "🛠️", bg: "rgba(244,63,94,0.11)", border: "rgba(244,63,94,0.35)", accent: "#fda4af" },
  "Крепеж и метизы": { icon: "🔩", bg: "rgba(129,140,248,0.12)", border: "rgba(129,140,248,0.35)", accent: "#a5b4fc" },
  "Хозтовары и СИЗ": { icon: "🧤", bg: "rgba(34,197,94,0.11)", border: "rgba(34,197,94,0.35)", accent: "#86efac" }
};

let state = {
  role: localStorage.getItem("sm_role_v1") || "foreman", // foreman | supply | director
  pendingRole: null,
  config: JSON.parse(localStorage.getItem("sm_config_v6") || "null") || { ...DEFAULT_CONFIG },
  objects: JSON.parse(localStorage.getItem("sm_objects_v6") || "[]"),
  selectedObjectId: null, // Без авто-фокуса при старте
  inspectObjectId: null,
  catalog: JSON.parse(localStorage.getItem("sm_catalog_v6") || "[]"),
  cart: JSON.parse(localStorage.getItem("sm_cart_v6") || "[]"),
  orders: JSON.parse(localStorage.getItem("sm_orders_v6") || "[]"),
  suppliers: JSON.parse(localStorage.getItem("sm_suppliers_v6") || "[]"),
  activeSection: "objects",
  activeCategory: null,
  activeSubcategory: "Все",
  searchQuery: "",
  orderFilter: "all",
  supplierCategoryFilter: "Все",
  supplierSearch: "",
  cartDeliveryMode: "tomorrow",
  cartCustomDate: getTomorrowISO(),
  qtyDrafts: {}
};

function getTodayISO() {
  return new Date().toISOString().split("T")[0];
}

function getTomorrowISO() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split("T")[0];
}

function formatDateRu(iso) {
  if (!iso) return "";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function saveState() {
  localStorage.setItem("sm_role_v1", state.role);
  localStorage.setItem("sm_config_v6", JSON.stringify(state.config));
  localStorage.setItem("sm_objects_v6", JSON.stringify(state.objects));
  localStorage.setItem("sm_catalog_v6", JSON.stringify(state.catalog));
  localStorage.setItem("sm_cart_v6", JSON.stringify(state.cart));
  localStorage.setItem("sm_orders_v6", JSON.stringify(state.orders));
  localStorage.setItem("sm_suppliers_v6", JSON.stringify(state.suppliers));
}

function showToast(msg) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

// --- ПАРСЕР CSV ---
function parseCSV(text) {
  if (!text || text.trim().startsWith("<!DOCTYPE") || text.trim().startsWith("<html")) return [];
  const rows = [];
  let row = [];
  let cur = "";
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
      } else if (ch === ",") {
        row.push(cur.trim());
        cur = "";
      } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
        row.push(cur.trim());
        rows.push(row);
        row = [];
        cur = "";
        if (ch === "\r") i++;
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

function cleanCategoryName(raw) {
  if (!raw) return "Разное";
  let cleaned = raw.replace(/^\s*\d+[\.\)\-\s]+/, "").trim();
  if (/двери/i.test(cleaned)) return "Двери";
  if (/спецтехника/i.test(cleaned)) return "Спецтехника";
  return cleaned || "Разное";
}

// --- СИНХРОНИЗАЦИЯ С GOOGLE ТАБЛИЦАМИ ---
async function syncData(force = false) {
  const pill = document.getElementById("syncPill");
  if (pill) {
    pill.textContent = "⏳ Обновление...";
    pill.classList.remove("warn");
  }

  let catalogOk = false;
  const ts = force ? `&_t=${Date.now()}` : "";

  // 1. Каталог
  if (state.config.catalogUrl) {
    try {
      const res = await fetch(state.config.catalogUrl + ts);
      const txt = await res.text();
      const rows = parseCSV(txt);
      if (rows.length > 1) {
        const items = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r[3] || r[0] === "ID товара") continue;
          const cat = cleanCategoryName(r[1]);
          if (cat === "Двери" && /пена|герметик|очиститель/i.test(r[3])) continue;
          items.push({
            id: r[0] || `PRD-${i}`,
            category: cat,
            subcategory: r[2] || "Общее",
            name: r[3],
            unit: r[4] || "шт."
          });
        }
        if (items.length > 0) {
          state.catalog = items;
          catalogOk = true;
        }
      }
    } catch (e) {
      console.warn("Catalog sync error:", e);
    }
  }

  // 2. Объекты (Google Таблица — главный источник; свежесозданные локально удерживаются 5 минут)
  if (state.config.objectsUrl) {
    try {
      const res = await fetch(state.config.objectsUrl + ts);
      const txt = await res.text();
      const rows = parseCSV(txt);
      if (rows.length > 0) {
        const remoteObjs = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r[1] || r[0] === "ID объекта") continue;
          const statusStr = (r[3] || "").toLowerCase();
          remoteObjs.push({
            id: r[0] || `OBJ-${i}`,
            name: r[1],
            foreman: r[2] || "",
            archived: statusStr.includes("архив") || statusStr.includes("закрыт"),
            createdAt: 0
          });
        }
        const now = Date.now();
        const recentLocal = state.objects.filter(
          o => o.createdAt && (now - o.createdAt < 5 * 60 * 1000) && !remoteObjs.some(ro => ro.id === o.id || ro.name === o.name)
        );
        state.objects = [...recentLocal, ...remoteObjs];
        if (state.selectedObjectId && !state.objects.some(o => o.id === state.selectedObjectId && !o.archived)) {
          state.selectedObjectId = null;
        }
      }
    } catch (e) {
      console.warn("Objects sync error:", e);
    }
  }

  // 3. Общие заказы объектов (если ссылка задана)
  if (state.config.ordersUrl) {
    try {
      const res = await fetch(state.config.ordersUrl + ts);
      const txt = await res.text();
      const rows = parseCSV(txt);
      if (rows.length > 1) {
        const remoteOrders = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r[0] || r[0] === "ID заявки") continue;
          remoteOrders.push({
            id: r[0],
            date: r[1] || "",
            objectId: r[2] || "",
            objectName: r[3] || "Объект",
            foreman: r[4] || "",
            deliveryDate: r[5] || "",
            itemsText: r[6] || "",
            note: r[7] || "",
            status: r[8] || "Новая"
          });
        }
        const localOnly = state.orders.filter(lo => !remoteOrders.some(ro => ro.id === lo.id));
        state.orders = [...localOnly, ...remoteOrders];
      }
    } catch (e) {
      console.warn("Orders sync error:", e);
    }
  }

  // 4. Поставщики (если ссылка задана)
  if (state.config.suppliersUrl) {
    try {
      const res = await fetch(state.config.suppliersUrl + ts);
      const txt = await res.text();
      const rows = parseCSV(txt);
      if (rows.length > 1) {
        const list = [];
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r[0] || r[0] === "Компания") continue;
          list.push({
            id: `SUP-${i}`,
            company: r[0],
            categories: r[1] || "Общие материалы",
            manager: r[2] || "",
            phone: r[3] || "",
            messenger: r[4] || "",
            note: r[5] || ""
          });
        }
        state.suppliers = list;
      }
    } catch (e) {
      console.warn("Suppliers sync error:", e);
    }
  }

  saveState();
  if (pill) {
    if (catalogOk || state.catalog.length > 0) {
      pill.textContent = `✅ ${state.catalog.length} поз.`;
      pill.classList.remove("warn");
    } else {
      pill.textContent = "⚠️ Нет CSV";
      pill.classList.add("warn");
    }
  }
  renderAll();
}

// --- РОЛИ И PIN-КОД ---
function openRoleModal() {
  document.getElementById("pinStep").style.display = "none";
  document.getElementById("roleListStep").style.display = "block";
  document.querySelectorAll(".role-card").forEach(el => {
    el.classList.toggle("active", el.dataset.role === state.role);
  });
  document.getElementById("roleModal").classList.add("open");
}

function closeRoleModal() {
  document.getElementById("roleModal").classList.remove("open");
  state.pendingRole = null;
}

function selectRole(role) {
  if (role === "foreman" || role === state.role) {
    applyRole(role);
    closeRoleModal();
    return;
  }
  state.pendingRole = role;
  const label = role === "supply" ? "🚚 Снабженец" : "👔 Директор";
  document.getElementById("pinRoleTitle").textContent = `Вход в режим: ${label}`;
  const pinInput = document.getElementById("rolePinInput");
  pinInput.value = "";
  document.getElementById("roleListStep").style.display = "none";
  document.getElementById("pinStep").style.display = "block";
}

function confirmRolePin() {
  const entered = document.getElementById("rolePinInput").value.trim();
  const expected = state.pendingRole === "supply" ? state.config.pinSupply : state.config.pinDirector;
  if (entered === expected) {
    applyRole(state.pendingRole);
    closeRoleModal();
    showToast("Режим переключён");
  } else {
    showToast("❌ Неверный PIN-код");
  }
}

function applyRole(role) {
  state.role = role;
  saveState();

  const rolePill = document.getElementById("roleSwitcherBtn");
  const settingsBtn = document.getElementById("settingsBtn");
  const navSuppliers = document.getElementById("navSuppliersBtn");
  const navArchive = document.getElementById("navArchiveBtn");

  if (role === "foreman") {
    if (rolePill) rolePill.textContent = "👷 Ответственный ▾";
    if (settingsBtn) settingsBtn.style.display = "none";
    if (navSuppliers) navSuppliers.style.display = "none";
    if (navArchive) navArchive.style.display = "flex";
    switchSection("objects");
  } else if (role === "supply") {
    if (rolePill) rolePill.textContent = "🚚 Снабженец ▾";
    if (settingsBtn) settingsBtn.style.display = "none";
    if (navSuppliers) navSuppliers.style.display = "flex";
    if (navArchive) navArchive.style.display = "none";
    switchSection("orders");
  } else if (role === "director") {
    if (rolePill) rolePill.textContent = "👔 Директор ▾";
    if (settingsBtn) settingsBtn.style.display = "flex";
    if (navSuppliers) navSuppliers.style.display = "flex";
    if (navArchive) navArchive.style.display = "flex";
    switchSection("objects");
  }
  renderAll();
}

// --- НАВИГАЦИЯ ---
function switchSection(sec) {
  if (sec === "catalog" && state.activeSection === "catalog" && (state.activeCategory || state.searchQuery)) {
    backToCategories();
    return;
  }
  state.activeSection = sec;
  document.querySelectorAll(".section").forEach(el => el.classList.remove("active"));
  const target = document.getElementById(`sec-${sec}`);
  if (target) target.classList.add("active");

  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.sec === sec);
  });

  if (sec === "catalog") renderCatalog();
  if (sec === "cart") renderCart();
  if (sec === "orders") renderOrders();
  if (sec === "suppliers") renderSuppliers();
  if (sec === "archive") renderArchive();
  if (sec === "objects") renderObjects();
}

function updateTopBar() {
  const statusEl = document.getElementById("activeObjectText");
  const actionBtn = document.getElementById("statusActionBtn");
  const obj = state.objects.find(o => o.id === state.selectedObjectId && !o.archived);

  if (obj) {
    statusEl.textContent = `✅ Объект: ${obj.name}`;
    statusEl.className = "status-text active-obj";
    actionBtn.textContent = "Сменить";
  } else {
    statusEl.textContent = "👀 Режим просмотра (объект не выбран)";
    statusEl.className = "status-text browse";
    actionBtn.textContent = "Выбрать";
  }

  const badge = document.getElementById("cartBadge");
  if (badge) {
    const totalCount = state.cart.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    badge.textContent = totalCount;
    badge.style.display = totalCount > 0 ? "flex" : "none";
  }
}

// --- ОБЪЕКТЫ И КАРТОЧКА ОБЪЕКТА ---
function renderObjects() {
  const container = document.getElementById("objectsList");
  if (!container) return;
  const activeObjs = state.objects.filter(o => !o.archived);

  if (activeObjs.length === 0) {
    container.innerHTML = `<div class="empty-state">Нет активных объектов. Нажмите «＋ Создать новый объект» выше.</div>`;
    return;
  }

  container.innerHTML = activeObjs.map(o => {
    const isSelected = o.id === state.selectedObjectId;
    const objOrdersCount = state.orders.filter(ord => ord.objectId === o.id || ord.objectName === o.name).length;
    return `
      <div class="obj-card ${isSelected ? "selected" : ""}" onclick="openObjectDetail('${o.id}')">
        <div class="obj-card-top">
          <div>
            <div class="obj-name">${escapeHtml(o.name)}</div>
            <div class="obj-foreman">Ответственный: ${escapeHtml(o.foreman || "Не указан")} • Заявок: ${objOrdersCount}</div>
          </div>
          ${isSelected ? `<span class="obj-badge-active">✓ Активен</span>` : ""}
        </div>
      </div>
    `;
  }).join("");
}

function openObjectDetail(id) {
  const obj = state.objects.find(o => o.id === id);
  if (!obj) return;
  state.inspectObjectId = id;

  document.getElementById("detailObjName").textContent = obj.name;
  document.getElementById("detailObjForeman").textContent = `Ответственный: ${obj.foreman || "Не указан"}`;

  const archiveBtn = document.getElementById("detailArchiveBtn");
  if (archiveBtn) {
    archiveBtn.style.display = state.role === "director" ? "block" : "none";
  }

  const objOrders = state.orders.filter(ord => ord.objectId === obj.id || ord.objectName === obj.name);
  const histEl = document.getElementById("detailObjOrders");
  if (objOrders.length === 0) {
    histEl.innerHTML = `<div class="empty-state" style="padding:18px;">По этому объекту ещё ничего не заказывали.</div>`;
  } else {
    histEl.innerHTML = objOrders.map(ord => `
      <div class="hist-card">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-bottom:4px;">
          <span>${escapeHtml(ord.date || "")}</span>
          <span style="color:#fdba74;font-weight:700;">Поставка: ${escapeHtml(ord.deliveryDate || "Не указана")}</span>
        </div>
        <div style="font-size:13px;font-weight:600;white-space:pre-line;">${escapeHtml(ord.itemsText || "")}</div>
      </div>
    `).join("");
  }

  document.getElementById("objDetailModal").classList.add("open");
}

function closeObjectDetail() {
  document.getElementById("objDetailModal").classList.remove("open");
  state.inspectObjectId = null;
}

function activateInspectedObject() {
  if (!state.inspectObjectId) return;
  state.selectedObjectId = state.inspectObjectId;
  saveState();
  closeObjectDetail();
  updateTopBar();
  backToCategories();
  switchSection("catalog");
  showToast("✅ Объект выбран для закупки");
}

function archiveInspectedObject() {
  if (!state.inspectObjectId) return;
  const obj = state.objects.find(o => o.id === state.inspectObjectId);
  if (obj) {
    obj.archived = true;
    if (state.selectedObjectId === obj.id) state.selectedObjectId = null;
    saveState();
    closeObjectDetail();
    renderAll();
    showToast("📦 Объект закрыт и перенесён в архив");
  }
}

function openNewObjectModal() {
  const nameInput = document.getElementById("newObjName");
  const foremanInput = document.getElementById("newObjForeman");
  if (nameInput) {
    nameInput.value = "";
    nameInput.removeAttribute("placeholder");
  }
  if (foremanInput) {
    foremanInput.value = "";
    foremanInput.removeAttribute("placeholder");
  }
  document.getElementById("newObjModal").classList.add("open");
}

function closeNewObjectModal() {
  document.getElementById("newObjModal").classList.remove("open");
}

async function createNewObject() {
  const name = document.getElementById("newObjName").value.trim();
  const foreman = document.getElementById("newObjForeman").value.trim();
  if (!name) {
    showToast("Введите адрес или название объекта");
    return;
  }

  const newObj = {
    id: "OBJ-" + Math.floor(100000 + Math.random() * 900000),
    name,
    foreman: foreman || "Не указан",
    archived: false,
    createdAt: Date.now()
  };

  state.objects.unshift(newObj);
  state.selectedObjectId = newObj.id;
  saveState();
  closeNewObjectModal();
  updateTopBar();
  backToCategories();
  switchSection("catalog");
  showToast("✅ Объект создан");

  if (state.config.webhookUrl) {
    try {
      await fetch(state.config.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "new_object",
          objectId: newObj.id,
          objectName: newObj.name,
          foreman: newObj.foreman,
          date: new Date().toLocaleDateString("ru-RU")
        })
      });
    } catch (e) {
      console.warn("Webhook new_object error:", e);
    }
  }
}

// --- КАТАЛОГ, ДВЕРИ И СПЕЦТЕХНИКА ---
function backToCategories() {
  state.activeCategory = null;
  state.activeSubcategory = "Все";
  state.searchQuery = "";
  const searchEl = document.getElementById("catalogSearch");
  if (searchEl) searchEl.value = "";
  renderCatalog();
}

function onCatalogSearch(val) {
  state.searchQuery = val.trim().toLowerCase();
  renderCatalog();
}

function renderCatalog() {
  const catGrid = document.getElementById("catGrid");
  const subRow = document.getElementById("subcatRow");
  const itemsEl = document.getElementById("catalogItems");
  const headerEl = document.getElementById("catalogHeaderRow");
  const titleEl = document.getElementById("activeCatTitle");

  if (!catGrid || !itemsEl) return;

  // Поиск по всему каталогу
  if (state.searchQuery.length > 0) {
    catGrid.style.display = "none";
    subRow.style.display = "none";
    headerEl.style.display = "flex";
    titleEl.textContent = `Поиск: «${state.searchQuery}»`;

    const found = state.catalog.filter(item =>
      item.name.toLowerCase().includes(state.searchQuery) ||
      item.category.toLowerCase().includes(state.searchQuery) ||
      item.subcategory.toLowerCase().includes(state.searchQuery)
    );
    itemsEl.innerHTML = found.length > 0
      ? found.map(renderProductCard).join("")
      : `<div class="empty-state">По запросу ничего не найдено</div>`;
    return;
  }

  // Сетка категорий
  if (!state.activeCategory) {
    catGrid.style.display = "grid";
    subRow.style.display = "none";
    headerEl.style.display = "none";
    itemsEl.innerHTML = "";

    const counts = {};
    state.catalog.forEach(item => {
      counts[item.category] = (counts[item.category] || 0) + 1;
    });

    const catList = ["Двери", "Спецтехника", ...Object.keys(counts).filter(c => c !== "Двери" && c !== "Спецтехника")];

    catGrid.innerHTML = catList.map(cat => {
      const st = CAT_STYLES[cat] || { icon: "📦", bg: "var(--card)", border: "var(--border)", accent: "var(--muted)" };
      const countText = cat === "Двери"
        ? "Входные и межкомнатные"
        : cat === "Спецтехника"
          ? "Автовышки и техника"
          : `${counts[cat] || 0} поз.`;
      return `
        <div class="cat-card" style="--cat-bg:${st.bg};--cat-border:${st.border};--cat-accent:${st.accent};" onclick="openCategory('${escapeAttr(cat)}')">
          <div>
            <div class="cat-card-icon">${st.icon}</div>
            <div class="cat-card-title">${escapeHtml(cat)}</div>
          </div>
          <div class="cat-card-count">${countText}</div>
        </div>
      `;
    }).join("");
    return;
  }

  // Внутри выбранной категории
  catGrid.style.display = "none";
  headerEl.style.display = "flex";
  titleEl.textContent = state.activeCategory;

  if (state.activeCategory === "Двери") {
    subRow.style.display = "none";
    itemsEl.innerHTML = typeof renderDoorsCategory === "function" ? renderDoorsCategory() : "";
    return;
  }

  if (state.activeCategory === "Спецтехника") {
    subRow.style.display = "none";
    const extraTech = state.catalog.filter(i => i.category === "Спецтехника").map(renderProductCard).join("");
    itemsEl.innerHTML = (typeof renderMachineryCategory === "function" ? renderMachineryCategory() : "") + extraTech;
    return;
  }

  const catItems = state.catalog.filter(i => i.category === state.activeCategory);
  const subcats = ["Все", ...new Set(catItems.map(i => i.subcategory))];

  subRow.style.display = subcats.length > 2 ? "flex" : "none";
  subRow.innerHTML = subcats.map(sc => `
    <button class="pill ${state.activeSubcategory === sc ? "active" : ""}" onclick="selectSubcategory('${escapeAttr(sc)}')">
      ${escapeHtml(sc)}
    </button>
  `).join("");

  const filtered = state.activeSubcategory === "Все"
    ? catItems
    : catItems.filter(i => i.subcategory === state.activeSubcategory);

  itemsEl.innerHTML = filtered.map(renderProductCard).join("");
}

function openCategory(cat) {
  state.activeCategory = cat;
  state.activeSubcategory = "Все";
  renderCatalog();
}

function selectSubcategory(sc) {
  state.activeSubcategory = sc;
  renderCatalog();
}

function renderProductCard(item) {
  const draftQty = state.qtyDrafts[item.id] || 1;
  const inCartItem = state.cart.find(c => c.id === item.id);
  const btnClass = inCartItem ? "add-btn in-cart" : "add-btn";
  const btnText = inCartItem ? `✓ В корзине (${inCartItem.qty})` : "＋ В корзину";

  return `
    <div class="item-card">
      <div>
        <div class="item-name">${escapeHtml(item.name)}</div>
        <div class="item-meta">${escapeHtml(item.subcategory)} • Ед.: ${escapeHtml(item.unit)}</div>
      </div>
      <div class="item-controls">
        <div class="qty-box">
          <button class="qty-btn" onclick="changeDraftQty('${escapeAttr(item.id)}', -1)">−</button>
          <input class="qty-input" id="qty-${escapeAttr(item.id)}" type="number" min="1" value="${draftQty}" onchange="setDraftQty('${escapeAttr(item.id)}', this.value)">
          <button class="qty-btn" onclick="changeDraftQty('${escapeAttr(item.id)}', 1)">+</button>
        </div>
        <button class="${btnClass}" onclick="addCatalogItemToCart('${escapeAttr(item.id)}')">${btnText}</button>
      </div>
    </div>
  `;
}

function changeDraftQty(id, delta) {
  const cur = state.qtyDrafts[id] || 1;
  const next = Math.max(1, cur + delta);
  state.qtyDrafts[id] = next;
  const input = document.getElementById(`qty-${id}`);
  if (input) input.value = next;
}

function setDraftQty(id, val) {
  const next = Math.max(1, parseInt(val, 10) || 1);
  state.qtyDrafts[id] = next;
}

function addCatalogItemToCart(id) {
  const item = state.catalog.find(i => i.id === id);
  if (!item) return;
  const qtyToAdd = state.qtyDrafts[id] || 1;
  const existing = state.cart.find(c => c.id === id);
  if (existing) {
    existing.qty += qtyToAdd;
  } else {
    state.cart.push({
      id: item.id,
      category: item.category,
      name: item.name,
      unit: item.unit,
      qty: qtyToAdd,
      itemDate: ""
    });
  }
  saveState();
  updateTopBar();
  renderCatalog();
  showToast(`Добавлено: ${qtyToAdd} ${item.unit}`);
}

function addSpecialToCart(entry) {
  state.cart.push({
    id: "SPEC-" + Date.now(),
    category: entry.category,
    name: entry.name,
    unit: entry.unit,
    qty: entry.qty || 1,
    itemDate: entry.itemDate || ""
  });
  saveState();
  updateTopBar();
  showToast("✅ Позиция добавлена в корзину");
}

// --- КОРЗИНА И ОТПРАВКА ЗАЯВКИ ---
function setCartDeliveryMode(mode) {
  state.cartDeliveryMode = mode;
  renderCart();
}

function setCartCustomDate(val) {
  state.cartDeliveryMode = "custom";
  state.cartCustomDate = val;
  renderCart();
}

function setCartItemDate(idx, val) {
  if (state.cart[idx]) {
    state.cart[idx].itemDate = val;
    saveState();
    renderCart();
  }
}

function getEffectiveCartDate() {
  if (state.cartDeliveryMode === "today") return formatDateRu(getTodayISO());
  if (state.cartDeliveryMode === "tomorrow") return formatDateRu(getTomorrowISO());
  return formatDateRu(state.cartCustomDate || getTomorrowISO());
}

function renderCart() {
  const listEl = document.getElementById("cartList");
  const footerEl = document.getElementById("cartFooter");
  if (!listEl || !footerEl) return;

  if (state.cart.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Корзина пуста. Выберите материалы, двери или автовышку в каталоге.</div>`;
    footerEl.style.display = "none";
    return;
  }

  footerEl.style.display = "block";
  listEl.innerHTML = state.cart.map((item, idx) => `
    <div class="cart-row">
      <div class="cart-row-top">
        <div>
          <div class="cart-row-title">${escapeHtml(item.name)}</div>
          <div class="cart-row-sub">${escapeHtml(item.category)} • ${item.qty} ${escapeHtml(item.unit)}</div>
        </div>
        <button class="del-btn" onclick="removeCartItem(${idx})">✕</button>
      </div>
      <div class="cart-date-row">
        <span style="font-size:11px;color:var(--muted);font-weight:700;">📅 Дата позиции:</span>
        <input type="date" value="${item.itemDate || ""}" onchange="setCartItemDate(${idx}, this.value)"
          style="background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:4px 8px;font-size:13px;color-scheme:dark;">
        ${item.itemDate ? `<button class="pill" style="padding:3px 8px;font-size:11px;" onclick="setCartItemDate(${idx}, '')">Сброс</button>` : ""}
      </div>
    </div>
  `).join("");

  // Обновляем чипсы общей даты
  document.querySelectorAll(".cart-deliv-chip").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.mode === state.cartDeliveryMode);
  });
  const customDateWrap = document.getElementById("cartCustomDateWrap");
  const customDateInput = document.getElementById("cartCustomDateInput");
  if (customDateWrap && customDateInput) {
    customDateWrap.style.display = state.cartDeliveryMode === "custom" ? "block" : "none";
    customDateInput.value = state.cartCustomDate || getTomorrowISO();
  }
}

function removeCartItem(idx) {
  state.cart.splice(idx, 1);
  saveState();
  updateTopBar();
  renderCart();
}

async function submitCartOrder() {
  const obj = state.objects.find(o => o.id === state.selectedObjectId && !o.archived);
  if (!obj) {
    showToast("⚠️ Сначала выберите объект во вкладке «Объекты»");
    switchSection("objects");
    return;
  }
  if (state.cart.length === 0) return;

  const generalDate = getEffectiveCartDate();
  const note = (document.getElementById("cartNote")?.value || "").trim();

  const itemsFormatted = state.cart.map((it, i) => {
    const dPart = it.itemDate ? ` [на ${formatDateRu(it.itemDate)}]` : "";
    return `${i + 1}. ${it.name} — ${it.qty} ${it.unit}${dPart}`;
  });

  const payload = {
    event: "new_order",
    orderId: "ORD-" + Math.floor(100000 + Math.random() * 900000),
    date: new Date().toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }),
    objectId: obj.id,
    objectName: obj.name,
    foreman: obj.foreman || "Не указан",
    deliveryDate: generalDate,
    note,
    items: state.cart.map(it => ({
      name: it.name,
      category: it.category,
      qty: it.qty,
      unit: it.unit,
      deliveryDate: it.itemDate ? formatDateRu(it.itemDate) : generalDate
    })),
    itemsText: itemsFormatted.join("\n"),
    status: "Новая"
  };

  await sendOrderPayload(payload, true);
}

async function submitDirectSpecialOrder(entry) {
  const obj = state.objects.find(o => o.id === state.selectedObjectId && !o.archived);
  if (!obj) {
    showToast("⚠️ Сначала выберите объект во вкладке «Объекты»");
    switchSection("objects");
    return;
  }

  const dStr = entry.deliveryDateFormatted || formatDateRu(getTomorrowISO());
  const payload = {
    event: "new_order",
    orderId: "ORD-" + Math.floor(100000 + Math.random() * 900000),
    date: new Date().toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }),
    objectId: obj.id,
    objectName: obj.name,
    foreman: obj.foreman || "Не указан",
    deliveryDate: dStr,
    note: "",
    items: [{
      name: entry.name,
      category: entry.category,
      qty: entry.qty || 1,
      unit: entry.unit || "смена",
      deliveryDate: dStr
    }],
    itemsText: `1. ${entry.name} — ${entry.qty || 1} ${entry.unit || "смена"}`,
    status: "Новая"
  };

  await sendOrderPayload(payload, false);
}

async function sendOrderPayload(payload, clearCartAfter) {
  const btn = document.getElementById("submitOrderBtn");
  if (btn) btn.disabled = true;

  state.orders.unshift({
    id: payload.orderId,
    date: payload.date,
    objectId: payload.objectId,
    objectName: payload.objectName,
    foreman: payload.foreman,
    deliveryDate: payload.deliveryDate,
    itemsText: payload.itemsText,
    note: payload.note,
    status: "Новая"
  });

  if (clearCartAfter) {
    state.cart = [];
    const noteEl = document.getElementById("cartNote");
    if (noteEl) noteEl.value = "";
  }
  saveState();
  updateTopBar();

  if (state.config.webhookUrl) {
    try {
      await fetch(state.config.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    } catch (e) {
      console.warn("Webhook send error:", e);
    }
  }

  if (btn) btn.disabled = false;
  showToast("✅ Заявка отправлена в снабжение!");
  switchSection("orders");
}

// --- ЗАЯВКИ И УМНЫЙ ПОДБОР ПОСТАВЩИКОВ ---
function setOrderFilter(st) {
  state.orderFilter = st;
  renderOrders();
}

function changeOrderStatus(orderId, newStatus) {
  const ord = state.orders.find(o => o.id === orderId);
  if (ord) {
    ord.status = newStatus;
    saveState();
    renderOrders();
    showToast(`Статус: ${newStatus}`);
  }
}

function copyOrderForSupplier(orderId) {
  const ord = state.orders.find(o => o.id === orderId);
  if (!ord) return;
  const text = `Заявка ${ord.id}\nОбъект: ${ord.objectName}\nДата поставки: ${ord.deliveryDate}\n\n${ord.itemsText}`;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => showToast("📋 Текст заявки скопирован"));
  }
}

function findMatchingSuppliers(itemsText) {
  if (!state.suppliers.length || !itemsText) return [];
  const low = itemsText.toLowerCase();
  return state.suppliers.filter(sup => {
    const words = (sup.categories || "").toLowerCase().split(/[,;\s]+/).filter(w => w.length > 3);
    return words.some(w => low.includes(w.slice(0, 5)));
  });
}

function renderOrders() {
  const listEl = document.getElementById("ordersList");
  const filterRow = document.getElementById("orderFiltersRow");
  if (!listEl) return;

  const isSupplyOrDir = state.role === "supply" || state.role === "director";
  if (filterRow) {
    filterRow.style.display = isSupplyOrDir ? "flex" : "none";
    filterRow.querySelectorAll(".pill").forEach(p => {
      p.classList.toggle("active", p.dataset.filter === state.orderFilter);
    });
  }

  let list = state.orders;
  if (isSupplyOrDir && state.orderFilter !== "all") {
    list = list.filter(o => (o.status || "Новая") === state.orderFilter);
  }

  if (list.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Заявок пока нет.</div>`;
    return;
  }

  listEl.innerHTML = list.map(ord => {
    const st = ord.status || "Новая";
    const matchedSups = isSupplyOrDir ? findMatchingSuppliers(ord.itemsText) : [];
    return `
      <div class="card-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
          <span style="font-weight:800;font-size:14px;">${escapeHtml(ord.objectName)}</span>
          <span class="status-badge">${escapeHtml(st)}</span>
        </div>
        <div style="font-size:11px;color:var(--muted);margin-bottom:8px;">
          ${escapeHtml(ord.date)} • Ответственный: ${escapeHtml(ord.foreman || "—")} • <strong style="color:#fdba74;">Поставка: ${escapeHtml(ord.deliveryDate || "—")}</strong>
        </div>
        <div style="font-size:13px;line-height:1.45;white-space:pre-line;background:var(--bg);padding:9px 10px;border-radius:10px;border:1px solid var(--border);">
          ${escapeHtml(ord.itemsText)}
        </div>
        ${ord.note ? `<div style="font-size:12px;color:#fbbf24;margin-top:6px;">💬 ${escapeHtml(ord.note)}</div>` : ""}

        ${isSupplyOrDir ? `
          ${matchedSups.length > 0 ? `
            <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border);">
              <div style="font-size:11px;color:var(--muted);font-weight:700;margin-bottom:6px;">🏢 Подходящие поставщики:</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${matchedSups.map(s => `
                  <button class="pill" style="border-color:rgba(249,115,22,0.5);color:#fdba74;" onclick="openSupplierModal('${escapeAttr(s.id)}', '${escapeAttr(ord.id)}')">
                    ${escapeHtml(s.company)}
                  </button>
                `).join("")}
              </div>
            </div>
          ` : ""}
          <div class="supply-actions" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
            <button class="pill" onclick="copyOrderForSupplier('${escapeAttr(ord.id)}')">📋 Копировать</button>
            ${st !== "В работе" ? `<button class="pill" onclick="changeOrderStatus('${escapeAttr(ord.id)}', 'В работе')">🚚 В работу</button>` : ""}
            ${st !== "Доставлено" ? `<button class="pill" style="border-color:var(--green-bright);color:var(--green-bright);" onclick="changeOrderStatus('${escapeAttr(ord.id)}', 'Доставлено')">✅ Доставлено</button>` : ""}
          </div>
        ` : ""}
      </div>
    `;
  }).join("");
}

// --- ПОСТАВЩИКИ ---
function onSupplierSearch(val) {
  state.supplierSearch = val.trim().toLowerCase();
  renderSuppliers();
}

function renderSuppliers() {
  const listEl = document.getElementById("suppliersList");
  if (!listEl) return;

  if (state.suppliers.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Список поставщиков пуст. Добавьте CSV-ссылку листа «Поставщики» в настройках ⚙️ (в режиме Директора).</div>`;
    return;
  }

  const filtered = state.suppliers.filter(s => {
    if (!state.supplierSearch) return true;
    return (
      s.company.toLowerCase().includes(state.supplierSearch) ||
      s.categories.toLowerCase().includes(state.supplierSearch) ||
      s.manager.toLowerCase().includes(state.supplierSearch)
    );
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Поставщики по запросу не найдены</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(s => `
    <div class="obj-card" onclick="openSupplierModal('${escapeAttr(s.id)}')">
      <div class="obj-card-top">
        <div>
          <div class="obj-name">🏢 ${escapeHtml(s.company)}</div>
          <div class="obj-foreman">${escapeHtml(s.categories)}</div>
          ${s.manager ? `<div style="font-size:12px;color:#fdba74;margin-top:4px;">👤 Менеджер: ${escapeHtml(s.manager)}</div>` : ""}
        </div>
        <span style="color:var(--muted);font-size:16px;">›</span>
      </div>
    </div>
  `).join("");
}

function openSupplierModal(supId, orderId = null) {
  const sup = state.suppliers.find(s => s.id === supId);
  if (!sup) return;

  if (orderId) copyOrderForSupplier(orderId);

  document.getElementById("supModalCompany").textContent = sup.company;
  document.getElementById("supModalCategories").textContent = sup.categories || "Строительные материалы";
  document.getElementById("supModalManager").textContent = sup.manager || "Не указан";

  const phoneClean = (sup.phone || "").replace(/[^+\d]/g, "");
  const phoneEl = document.getElementById("supModalPhone");
  const callBtn = document.getElementById("supCallBtn");
  if (sup.phone) {
    phoneEl.textContent = sup.phone;
    callBtn.href = `tel:${phoneClean}`;
    callBtn.style.display = "block";
  } else {
    phoneEl.textContent = "Телефон не указан";
    callBtn.style.display = "none";
  }

  const msgEl = document.getElementById("supModalMessenger");
  const tgBtn = document.getElementById("supTgBtn");
  const viberBtn = document.getElementById("supViberBtn");
  msgEl.textContent = sup.messenger || "Не указан";

  if (phoneClean) {
    const digitsOnly = phoneClean.replace(/^\+/, "");
    tgBtn.href = sup.messenger && sup.messenger.startsWith("@")
      ? `https://t.me/${sup.messenger.replace("@", "")}`
      : `https://t.me/+${digitsOnly}`;
    viberBtn.href = `viber://chat?number=%2B${digitsOnly}`;
    tgBtn.style.display = "block";
    viberBtn.style.display = "block";
  } else if (sup.messenger && sup.messenger.startsWith("@")) {
    tgBtn.href = `https://t.me/${sup.messenger.replace("@", "")}`;
    tgBtn.style.display = "block";
    viberBtn.style.display = "none";
  } else {
    tgBtn.style.display = "none";
    viberBtn.style.display = "none";
  }

  document.getElementById("supModalNote").textContent = sup.note || "Без примечаний";
  document.getElementById("supplierModal").classList.add("open");
}

function closeSupplierModal() {
  document.getElementById("supplierModal").classList.remove("open");
}

// --- АРХИВ ---
function renderArchive() {
  const listEl = document.getElementById("archiveList");
  if (!listEl) return;
  const archived = state.objects.filter(o => o.archived);
  if (archived.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Архив закрытых объектов пуст.</div>`;
    return;
  }
  listEl.innerHTML = archived.map(o => `
    <div class="obj-card">
      <div class="obj-card-top">
        <div>
          <div class="obj-name">${escapeHtml(o.name)}</div>
          <div class="obj-foreman">Ответственный: ${escapeHtml(o.foreman || "Не указан")}</div>
        </div>
        ${state.role === "director" ? `<button class="pill" onclick="restoreObject('${escapeAttr(o.id)}')">♻️ Вернуть</button>` : ""}
      </div>
    </div>
  `).join("");
}

function restoreObject(id) {
  const obj = state.objects.find(o => o.id === id);
  if (obj) {
    obj.archived = false;
    saveState();
    renderAll();
    showToast("Объект возвращён в работу");
  }
}

// --- НАСТРОЙКИ ---
function openSettingsModal() {
  if (state.role !== "director") {
    showToast("Настройки доступны только в режиме Директора");
    return;
  }
  document.getElementById("cfgCatalogUrl").value = state.config.catalogUrl || "";
  document.getElementById("cfgObjectsUrl").value = state.config.objectsUrl || "";
  document.getElementById("cfgOrdersUrl").value = state.config.ordersUrl || "";
  document.getElementById("cfgSuppliersUrl").value = state.config.suppliersUrl || "";
  document.getElementById("cfgWebhookUrl").value = state.config.webhookUrl || "";
  document.getElementById("cfgPinSupply").value = state.config.pinSupply || "1111";
  document.getElementById("cfgPinDirector").value = state.config.pinDirector || "2222";
  document.getElementById("settingsModal").classList.add("open");
}

function closeSettingsModal() {
  document.getElementById("settingsModal").classList.remove("open");
}

function saveSettings() {
  state.config.catalogUrl = document.getElementById("cfgCatalogUrl").value.trim();
  state.config.objectsUrl = document.getElementById("cfgObjectsUrl").value.trim();
  state.config.ordersUrl = document.getElementById("cfgOrdersUrl").value.trim();
  state.config.suppliersUrl = document.getElementById("cfgSuppliersUrl").value.trim();
  state.config.webhookUrl = document.getElementById("cfgWebhookUrl").value.trim();
  state.config.pinSupply = document.getElementById("cfgPinSupply").value.trim() || "1111";
  state.config.pinDirector = document.getElementById("cfgPinDirector").value.trim() || "2222";
  saveState();
  closeSettingsModal();
  syncData(true);
  showToast("✅ Настройки сохранены");
}

function resetCacheAndSync() {
  localStorage.removeItem("sm_catalog_v6");
  localStorage.removeItem("sm_objects_v6");
  localStorage.removeItem("sm_orders_v6");
  localStorage.removeItem("sm_suppliers_v6");
  state.catalog = [];
  state.objects = [];
  state.orders = [];
  state.suppliers = [];
  closeSettingsModal();
  syncData(true);
  showToast("🔄 Кэш очищен, база обновляется");
}

// --- УТИЛИТЫ ---
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return String(str || "").replace(/'/g, "\\'").replace(/"/g, "&quot;");
}

function renderAll() {
  updateTopBar();
  renderObjects();
  renderCatalog();
  renderCart();
  renderOrders();
  renderSuppliers();
  renderArchive();
}

document.addEventListener("DOMContentLoaded", () => {
  applyRole(state.role);
  syncData(false);
});
