const DEFAULT_CONFIG = {
  catalogUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=2096435079&single=true&output=csv",
  objectsUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vScsmFZCDQ3IH5FxWXow8FyqDseuvj9YJuPxRNECK4lScS_YerlX4wHYCPm_1TqLhrRgXeKpdY4l4XW/pub?gid=101116422&single=true&output=csv",
  ordersUrl: "",
  suppliersUrl: "",
  webhookUrl: "https://hook.eu1.make.com/hf77qz3xvpmbvwb43u3xzy8bcf47nyrn",
  pinSupply: "1111",
  pinDirector: "2222"
};

const CAT_STYLES = [
  { icon: "🏠", bg: "rgba(239, 68, 68, 0.12)", border: "rgba(239, 68, 68, 0.35)", accent: "#f87171" },
  { icon: "🧱", bg: "rgba(249, 115, 22, 0.12)", border: "rgba(249, 115, 22, 0.35)", accent: "#fb923c" },
  { icon: "🪵", bg: "rgba(234, 179, 8, 0.12)", border: "rgba(234, 179, 8, 0.35)", accent: "#facc15" },
  { icon: "🎨", bg: "rgba(168, 85, 247, 0.12)", border: "rgba(168, 85, 247, 0.35)", accent: "#c084fc" },
  { icon: "🔩", bg: "rgba(59, 130, 246, 0.12)", border: "rgba(59, 130, 246, 0.35)", accent: "#60a5fa" },
  { icon: "⚡", bg: "rgba(245, 158, 11, 0.12)", border: "rgba(245, 158, 11, 0.35)", accent: "#fbbf24" },
  { icon: "🚰", bg: "rgba(6, 182, 212, 0.12)", border: "rgba(6, 182, 212, 0.35)", accent: "#22d3ee" },
  { icon: "🧤", bg: "rgba(34, 197, 94, 0.12)", border: "rgba(34, 197, 94, 0.35)", accent: "#4ade80" }
];

let state = {
  role: localStorage.getItem("sm_role") || "foreman",
  pendingRole: null,
  config: JSON.parse(localStorage.getItem("sm_config") || "null") || { ...DEFAULT_CONFIG },
  objects: JSON.parse(localStorage.getItem("sm_objects") || "[]"),
  catalog: JSON.parse(localStorage.getItem("sm_catalog") || "[]"),
  orders: JSON.parse(localStorage.getItem("sm_orders") || "[]"),
  suppliers: JSON.parse(localStorage.getItem("sm_suppliers") || "[]"),
  activeObjectId: localStorage.getItem("sm_active_obj") || "",
  cart: JSON.parse(localStorage.getItem("sm_cart") || "[]"),
  cartDateMode: "tomorrow",
  cartCustomDate: "",
  activeTab: "objects",
  activeCategory: "",
  activeSubcategory: "",
  searchQuery: "",
  orderFilter: "all",
  supplierSearch: "",
  supplierFilterCat: "all",
  qtyDrafts: {},
  activeOrderContextId: null
};

function saveState() {
  localStorage.setItem("sm_role", state.role);
  localStorage.setItem("sm_config", JSON.stringify(state.config));
  localStorage.setItem("sm_objects", JSON.stringify(state.objects));
  localStorage.setItem("sm_catalog", JSON.stringify(state.catalog));
  localStorage.setItem("sm_orders", JSON.stringify(state.orders));
  localStorage.setItem("sm_suppliers", JSON.stringify(state.suppliers));
  localStorage.setItem("sm_active_obj", state.activeObjectId);
  localStorage.setItem("sm_cart", JSON.stringify(state.cart));
}

function $(id) {
  return document.getElementById(id);
}

function esc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(msg) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

function getTodayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDateRu(isoStr) {
  if (!isoStr) return "Не указана";
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) {
    const [y, m, d] = isoStr.split("-");
    return `${d}.${m}.${y}`;
  }
  return isoStr;
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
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
      } else if (ch === ",") {
        row.push(cell.trim());
        cell = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(cell.trim());
        rows.push(row);
        row = [];
        cell = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(cell.trim());
        rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows;
}

async function syncAllData(silent = false) {
  const syncEl = $("syncStatus");
  if (syncEl) syncEl.textContent = "⏳ Синхронизация...";
  try {
    const bust = `&_t=${Date.now()}`;
    const promises = [];

    if (state.config.catalogUrl) {
      promises.push(
        fetch(state.config.catalogUrl + bust)
          .then(r => r.text())
          .then(txt => {
            const rows = parseCSV(txt);
            if (rows.length > 1) {
              state.catalog = rows.slice(1)
                .filter(r => r[3])
                .map((r, idx) => ({
                  id: r[0] || `PRD-${idx + 1}`,
                  category: r[1] || "Прочее",
                  subcategory: r[2] || "Общее",
                  name: r[3],
                  unit: r[4] || "шт."
                }));
            }
          })
      );
    }

    if (state.config.objectsUrl) {
      promises.push(
        fetch(state.config.objectsUrl + bust)
          .then(r => r.text())
          .then(txt => {
            const rows = parseCSV(txt);
            if (rows.length > 1) {
              const remoteObjs = rows.slice(1)
                .filter(r => r[1])
                .map((r, idx) => ({
                  id: r[0] || `OBJ-${idx + 1}`,
                  name: r[1],
                  foreman: r[2] || "Не указан",
                  status: (r[3] || "Активный").trim(),
                  fromSheet: true
                }));
              const now = Date.now();
              const freshLocal = state.objects.filter(
                o => !o.fromSheet && o.createdAt && (now - o.createdAt < 300000) &&
                     !remoteObjs.some(ro => ro.name.toLowerCase() === o.name.toLowerCase())
              );
              state.objects = [...remoteObjs, ...freshLocal];
              if (state.activeObjectId && !state.objects.some(o => o.id === state.activeObjectId && !isArchivedStatus(o.status))) {
                state.activeObjectId = "";
              }
            }
          })
      );
    }

    if (state.config.ordersUrl) {
      promises.push(
        fetch(state.config.ordersUrl + bust)
          .then(r => r.text())
          .then(txt => {
            const rows = parseCSV(txt);
            if (rows.length > 1) {
              const remoteOrders = rows.slice(1)
                .filter(r => r[0] || r[3])
                .map((r, idx) => ({
                  orderId: r[0] || `ORD-R-${idx + 1}`,
                  createdAt: r[1] || "",
                  objectId: r[2] || "",
                  objectName: r[3] || "Объект",
                  foreman: r[4] || "",
                  deliveryDate: r[5] || "",
                  itemsText: r[6] || "",
                  note: r[7] || "",
                  status: normalizeOrderStatus(r[8] || "new"),
                  fromSheet: true
                }));
              const merged = [...remoteOrders];
              state.orders.forEach(lo => {
                const idx = merged.findIndex(ro => ro.orderId === lo.orderId);
                if (idx === -1) {
                  merged.unshift(lo);
                } else if (lo.localStatusOverride) {
                  merged[idx].status = lo.status;
                }
              });
              state.orders = merged;
            }
          })
      );
    }

    if (state.config.suppliersUrl) {
      promises.push(
        fetch(state.config.suppliersUrl + bust)
          .then(r => r.text())
          .then(txt => {
            const rows = parseCSV(txt);
            if (rows.length > 1) {
              state.suppliers = rows.slice(1)
                .filter(r => r[0])
                .map((r, idx) => ({
                  id: `SUP-${idx + 1}`,
                  company: r[0],
                  categories: r[1] || "Все категории",
                  manager: r[2] || "Менеджер",
                  phone: r[3] || "",
                  messenger: r[4] || "",
                  note: r[5] || ""
                }));
            }
          })
      );
    }

    await Promise.all(promises);
    saveState();
    updateAllUI();
    if (syncEl) {
      syncEl.textContent = `✓ ${state.catalog.length} поз.`;
      syncEl.classList.remove("warn");
    }
    if (!silent) showToast("База обновлена");
  } catch (e) {
    console.error("Sync error:", e);
    if (syncEl) {
      syncEl.textContent = "⚠ Офлайн / кэш";
      syncEl.classList.add("warn");
    }
    if (!silent) showToast("Ошибка загрузки CSV, показан кэш");
  }
}

function normalizeOrderStatus(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.includes("работ") || s === "in_progress" || s === "work") return "in_progress";
  if (s.includes("достав") || s.includes("закры") || s === "done" || s === "delivered") return "done";
  return "new";
}

function isArchivedStatus(st) {
  const s = String(st || "").toLowerCase();
  return s.includes("архив") || s.includes("закры");
}

function openRoleModal() {
  const modal = $("roleModal");
  const listView = $("roleSelectStep");
  const pinView = $("rolePinStep");
  if (listView) listView.style.display = "block";
  if (pinView) pinView.style.display = "none";
  state.pendingRole = null;
  if (modal) modal.classList.add("open");
}

function backToRoleList() {
  const listView = $("roleSelectStep");
  const pinView = $("rolePinStep");
  if (pinView) pinView.style.display = "none";
  if (listView) listView.style.display = "block";
  state.pendingRole = null;
}

function selectRoleAttempt(role) {
  if (role === "foreman") {
    state.role = "foreman";
    state.pendingRole = null;
    saveState();
    closeModal("roleModal");
    updateAllUI();
    showToast("Режим: 👷 Ответственный");
    return;
  }
  state.pendingRole = role;
  const listView = $("roleSelectStep");
  const pinView = $("rolePinStep");
  const titleEl = $("pinRoleTitle");
  const pinInput = $("rolePinInput");
  if (titleEl) {
    titleEl.textContent = role === "supply" ? "🚚 Вход: Снабженец" : "👔 Вход: Директор";
  }
  if (pinInput) pinInput.value = "";
  if (listView) listView.style.display = "none";
  if (pinView) pinView.style.display = "block";
}

function confirmRolePin() {
  const pinInput = $("rolePinInput");
  const val = pinInput ? pinInput.value.trim() : "";
  const expected = state.pendingRole === "supply"
    ? (state.config.pinSupply || "1111")
    : (state.config.pinDirector || "2222");

  if (val !== expected) {
    showToast("❌ Неверный PIN-код");
    return;
  }
  state.role = state.pendingRole;
  state.pendingRole = null;
  saveState();
  closeModal("roleModal");
  if (state.role === "supply") {
    switchTab("orders");
  }
  updateAllUI();
  showToast(state.role === "supply" ? "Режим: 🚚 Снабженец" : "Режим: 👔 Директор");
}

function updateRoleUI() {
  const btn = $("roleSwitcherBtn");
  if (btn) {
    if (state.role === "supply") btn.textContent = "🚚 Снабженец ▾";
    else if (state.role === "director") btn.textContent = "👔 Директор ▾";
    else btn.textContent = "👷 Ответственный ▾";
  }

  const navSuppliers = $("navSuppliersBtn");
  const navArchive = $("navArchiveBtn");
  const orderFilterBar = $("orderStatusFilters");

  if (navSuppliers) {
    navSuppliers.style.display = (state.role === "supply" || state.role === "director") ? "flex" : "none";
  }
  if (navArchive) {
    navArchive.style.display = (state.role === "director") ? "flex" : "none";
  }
  if (orderFilterBar) {
    orderFilterBar.style.display = (state.role === "supply" || state.role === "director") ? "flex" : "none";
  }
}

function updateStatusBar() {
  const textEl = $("statusBarText");
  const actBtn = $("statusBarBtn");
  const obj = state.objects.find(o => o.id === state.activeObjectId);
  if (obj && !isArchivedStatus(obj.status)) {
    if (textEl) {
      textEl.textContent = `🏗 ${obj.name} (${obj.foreman})`;
      textEl.className = "status-text active-obj";
    }
    if (actBtn) actBtn.textContent = "Сменить";
  } else {
    if (textEl) {
      textEl.textContent = "⚠ Объект не выбран";
      textEl.className = "status-text browse";
    }
    if (actBtn) actBtn.textContent = "Выбрать";
  }
}

function updateCartBadge() {
  const badge = $("cartBadge");
  if (!badge) return;
  const totalCount = state.cart.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
  badge.textContent = totalCount;
  badge.style.display = totalCount > 0 ? "flex" : "none";
}

function goHome() {
  switchTab("objects");
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));

  const sec = $(`sec-${tab}`);
  if (sec) sec.classList.add("active");
  const nav = $(`nav-${tab}`);
  if (nav) nav.classList.add("active");

  if (tab === "objects") renderObjects();
  if (tab === "catalog") renderCatalog();
  if (tab === "cart") renderCart();
  if (tab === "orders") renderOrders();
  if (tab === "suppliers") renderSuppliers();
  if (tab === "archive") renderArchive();
}

function handleCatalogNavClick() {
  if (state.activeTab === "catalog" && state.activeCategory) {
    backToCategories();
  } else {
    switchTab("catalog");
  }
}

function renderObjects() {
  const listEl = $("objectsList");
  if (!listEl) return;
  const activeObjs = state.objects.filter(o => !isArchivedStatus(o.status));
  if (!activeObjs.length) {
    listEl.innerHTML = `<div class="empty-state">Активных объектов пока нет. Нажмите «+ Создать новый объект».</div>`;
    return;
  }
  listEl.innerHTML = activeObjs.map(o => {
    const isSel = o.id === state.activeObjectId;
    return `
      <div class="obj-card ${isSel ? "selected" : ""}" onclick="openObjectCard('${esc(o.id)}')">
        <div class="obj-card-top">
          <div class="obj-name">🏗 ${esc(o.name)}</div>
          ${isSel ? `<span class="obj-badge-active">✓ Выбран</span>` : ""}
        </div>
        <div class="obj-foreman">👷 Ответственный: ${esc(o.foreman)}</div>
      </div>
    `;
  }).join("");
}

function openObjectCard(objId) {
  const obj = state.objects.find(o => o.id === objId);
  if (!obj) return;
  const titleEl = $("objCardTitle");
  const metaEl = $("objCardMeta");
  const histEl = $("objCardHistory");
  const actionsEl = $("objCardActions");

  if (titleEl) titleEl.textContent = obj.name;
  if (metaEl) metaEl.textContent = `Ответственный: ${obj.foreman} • Статус: ${obj.status}`;

  const objOrders = state.orders.filter(
    ord => ord.objectId === obj.id || ord.objectName.toLowerCase() === obj.name.toLowerCase()
  );

  if (histEl) {
    if (!objOrders.length) {
      histEl.innerHTML = `<div class="empty-state" style="padding:18px;">По этому объекту заявок ещё не было.</div>`;
    } else {
      histEl.innerHTML = objOrders.map(ord => `
        <div class="hist-card">
          <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-bottom:4px;">
            <span>${esc(ord.createdAt || "Заявка")}</span>
            <span>Поставка: ${esc(formatDateRu(ord.deliveryDate))}</span>
          </div>
          <div style="font-size:12px;white-space:pre-line;">${esc(ord.itemsText)}</div>
        </div>
      `).join("");
    }
  }

  if (actionsEl) {
    const canArchive = state.role === "director" && !isArchivedStatus(obj.status);
    actionsEl.innerHTML = `
      <button class="btn-primary" style="margin-bottom:8px;" onclick="selectObjectForPurchase('${esc(obj.id)}')">🧱 Выбрать для закупки</button>
      ${canArchive ? `<button class="btn-danger-outline" onclick="archiveObject('${esc(obj.id)}')">📦 Закрыть объект и отправить в архив</button>` : ""}
    `;
  }

  const modal = $("objectCardModal");
  if (modal) modal.classList.add("open");
}

function selectObjectForPurchase(objId) {
  state.activeObjectId = objId;
  state.activeCategory = "";
  state.activeSubcategory = "";
  state.searchQuery = "";
  saveState();
  closeModal("objectCardModal");
  updateStatusBar();
  switchTab("catalog");
  showToast("Объект выбран — откройте нужную категорию");
}

async function archiveObject(objId) {
  const obj = state.objects.find(o => o.id === objId);
  if (!obj) return;
  obj.status = "Архив";
  if (state.activeObjectId === objId) state.activeObjectId = "";
  saveState();
  closeModal("objectCardModal");
  updateAllUI();
  showToast("Объект отправлен в архив");

  if (state.config.webhookUrl) {
    try {
      await fetch(state.config.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "archive_object",
          objectId: obj.id,
          objectName: obj.name,
          foreman: obj.foreman,
          status: "Архив"
        })
      });
    } catch (e) {
      console.error(e);
    }
  }
}

function renderArchive() {
  const listEl = $("archiveList");
  if (!listEl) return;
  const archived = state.objects.filter(o => isArchivedStatus(o.status));
  if (!archived.length) {
    listEl.innerHTML = `<div class="empty-state">В архиве пока нет закрытых объектов.</div>`;
    return;
  }
  listEl.innerHTML = archived.map(o => `
    <div class="obj-card" onclick="openObjectCard('${esc(o.id)}')">
      <div class="obj-card-top">
        <div class="obj-name">📦 ${esc(o.name)}</div>
        <span class="sync-pill">Архив</span>
      </div>
      <div class="obj-foreman">👷 Ответственный: ${esc(o.foreman)}</div>
    </div>
  `).join("");
}

function openNewObjModal() {
  const n = $("newObjName");
  const f = $("newObjForeman");
  if (n) n.value = "";
  if (f) f.value = "";
  const modal = $("newObjModal");
  if (modal) modal.classList.add("open");
}

async function createNewObject() {
  const name = ($("newObjName")?.value || "").trim();
  const foreman = ($("newObjForeman")?.value || "").trim();
  if (!name || !foreman) {
    showToast("Заполните название объекта и ответственного");
    return;
  }
  const newObj = {
    id: `OBJ-${Date.now().toString().slice(-6)}`,
    name,
    foreman,
    status: "Активный",
    createdAt: Date.now(),
    fromSheet: false
  };
  state.objects.unshift(newObj);
  state.activeObjectId = newObj.id;
  state.activeCategory = "";
  state.activeSubcategory = "";
  state.searchQuery = "";
  saveState();

  closeModal("newObjModal");
  updateStatusBar();
  switchTab("catalog");
  showToast("Объект создан!");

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
          status: "Активный"
        })
      });
    } catch (e) {
      console.error(e);
    }
  }
}

function backToCategories() {
  state.activeCategory = "";
  state.activeSubcategory = "";
  renderCatalog();
}

function onCatalogSearch(val) {
  state.searchQuery = val.trim();
  renderCatalog();
}

function renderCatalog() {
  const gridEl = $("categoryGrid");
  const itemsWrap = $("catalogItemsWrap");
  const backBtn = $("backToCatsBtn");
  const catTitle = $("activeCatTitle");
  const subPills = $("subcategoryPills");
  const itemsList = $("catalogItemsList");

  if (!gridEl || !itemsWrap) return;

  if (state.searchQuery) {
    gridEl.style.display = "none";
    itemsWrap.style.display = "block";
    if (backBtn) backBtn.style.display = "inline-block";
    if (catTitle) catTitle.textContent = `Поиск: «${state.searchQuery}»`;
    if (subPills) subPills.innerHTML = "";
    const q = state.searchQuery.toLowerCase();
    const found = state.catalog.filter(i => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q));
    if (itemsList) {
      itemsList.innerHTML = found.length
        ? found.map(renderCatalogItemCard).join("")
        : `<div class="empty-state">Ничего не найдено по запросу «${esc(state.searchQuery)}»</div>`;
    }
    return;
  }

  if (!state.activeCategory) {
    gridEl.style.display = "grid";
    itemsWrap.style.display = "none";
    if (backBtn) backBtn.style.display = "none";
    if (catTitle) catTitle.textContent = "Категории материалов";

    const catMap = new Map();
    state.catalog.forEach(item => {
      catMap.set(item.category, (catMap.get(item.category) || 0) + 1);
    });

    const specialCats = [
      { key: "__DOORS__", title: "🚪 Двери (входные / межкомнатные)", count: "Конструктор" },
      { key: "__MACHINERY__", title: "🏗️ Спецтехника (Автовышка)", count: "Заказ техники" },
      { key: "__FLOORING__", title: "🪵 Линолеум и Плитка (расчёт)", count: "Калькулятор" }
    ];

    let html = specialCats.map((sc, idx) => {
      const st = CAT_STYLES[(idx + 1) % CAT_STYLES.length];
      return `
        <div class="cat-card" style="--cat-bg:${st.bg};--cat-border:${st.border};--cat-accent:${st.accent};" onclick="openCategory('${sc.key}')">
          <div class="cat-card-icon">${sc.title.split(" ")[0]}</div>
          <div class="cat-card-title">${esc(sc.title.replace(/^[^\s]+\s/, ""))}</div>
          <div class="cat-card-count">${sc.count}</div>
        </div>
      `;
    }).join("");

    let colorIdx = 0;
    catMap.forEach((cnt, catName) => {
      const st = CAT_STYLES[colorIdx % CAT_STYLES.length];
      colorIdx++;
      const cleanName = catName.replace(/^\d+\.\s*/, "");
      html += `
        <div class="cat-card" style="--cat-bg:${st.bg};--cat-border:${st.border};--cat-accent:${st.accent};" onclick="openCategory('${esc(catName)}')">
          <div class="cat-card-icon">${st.icon}</div>
          <div class="cat-card-title">${esc(cleanName)}</div>
          <div class="cat-card-count">${cnt} поз.</div>
        </div>
      `;
    });

    gridEl.innerHTML = html;
    return;
  }

  gridEl.style.display = "none";
  itemsWrap.style.display = "block";
  if (backBtn) backBtn.style.display = "inline-block";

  if (state.activeCategory === "__DOORS__") {
    if (catTitle) catTitle.textContent = "🚪 Двери";
    if (subPills) subPills.innerHTML = "";
    if (itemsList) {
      itemsList.innerHTML = typeof window.renderSpecialDoorsCards === "function"
        ? window.renderSpecialDoorsCards()
        : `<div class="empty-state">Модуль дверей подключается через specials.js</div>`;
    }
    return;
  }

  if (state.activeCategory === "__MACHINERY__") {
    if (catTitle) catTitle.textContent = "🏗️ Спецтехника";
    if (subPills) subPills.innerHTML = "";
    if (itemsList) {
      itemsList.innerHTML = typeof window.renderSpecialMachineryCards === "function"
        ? window.renderSpecialMachineryCards()
        : `<div class="empty-state">Модуль спецтехники подключается через specials.js</div>`;
    }
    return;
  }

  if (state.activeCategory === "__FLOORING__") {
    if (catTitle) catTitle.textContent = "🪵 Линолеум и Плитка";
    if (subPills) subPills.innerHTML = "";
    if (itemsList) {
      itemsList.innerHTML = typeof window.renderSpecialFlooringCards === "function"
        ? window.renderSpecialFlooringCards()
        : `<div class="empty-state">Калькуляторы подключаются через specials.js</div>`;
    }
    return;
  }

  if (catTitle) catTitle.textContent = state.activeCategory;
  const catItems = state.catalog.filter(i => i.category === state.activeCategory);
  const subs = [...new Set(catItems.map(i => i.subcategory).filter(Boolean))];

  if (subPills) {
    if (subs.length > 1) {
      subPills.innerHTML = [
        `<button class="pill ${!state.activeSubcategory ? "active" : ""}" onclick="selectSubcategory('')">Все (${catItems.length})</button>`,
        ...subs.map(s => `<button class="pill ${state.activeSubcategory === s ? "active" : ""}" onclick="selectSubcategory('${esc(s)}')">${esc(s)}</button>`)
      ].join("");
    } else {
      subPills.innerHTML = "";
    }
  }

  const filtered = state.activeSubcategory
    ? catItems.filter(i => i.subcategory === state.activeSubcategory)
    : catItems;

  if (itemsList) {
    itemsList.innerHTML = filtered.map(renderCatalogItemCard).join("");
  }
}

function openCategory(catKey) {
  state.activeCategory = catKey;
  state.activeSubcategory = "";
  renderCatalog();
}

function selectSubcategory(sub) {
  state.activeSubcategory = sub;
  renderCatalog();
}

function renderCatalogItemCard(item) {
  const draftQty = state.qtyDrafts[item.id] || 1;
  const inCartItem = state.cart.find(c => c.id === item.id);
  const inCartQty = inCartItem ? inCartItem.qty : 0;

  return `
    <div class="item-card">
      <div>
        <div class="item-name">${esc(item.name)}</div>
        <div class="item-meta">${esc(item.subcategory)} • Ед. изм.: ${esc(item.unit)}</div>
      </div>
      <div class="item-controls">
        <div class="qty-box">
          <button class="qty-btn" onclick="changeDraftQty('${esc(item.id)}', -1)">−</button>
          <input class="qty-input" id="qty_${esc(item.id)}" type="number" min="1" value="${draftQty}" onchange="setDraftQty('${esc(item.id)}', this.value)">
          <button class="qty-btn" onclick="changeDraftQty('${esc(item.id)}', 1)">+</button>
        </div>
        <button class="add-btn ${inCartQty > 0 ? "in-cart" : ""}" onclick="addToCartFromCatalog('${esc(item.id)}')">
          ${inCartQty > 0 ? `✓ В корзине (${inCartQty})` : "+ В корзину"}
        </button>
      </div>
    </div>
  `;
}

function changeDraftQty(itemId, delta) {
  const cur = Number(state.qtyDrafts[itemId] || 1);
  const next = Math.max(1, cur + delta);
  state.qtyDrafts[itemId] = next;
  const inp = $(`qty_${itemId}`);
  if (inp) inp.value = next;
}

function setDraftQty(itemId, val) {
  const next = Math.max(1, Number(val) || 1);
  state.qtyDrafts[itemId] = next;
}

function addToCartFromCatalog(itemId) {
  const item = state.catalog.find(i => i.id === itemId);
  if (!item) return;
  const qty = Math.max(1, Number(state.qtyDrafts[itemId] || 1));
  addCustomItemToCart({
    id: item.id,
    name: item.name,
    category: item.category,
    unit: item.unit,
    qty
  });
  renderCatalog();
}

function addCustomItemToCart(entry) {
  const existing = state.cart.find(c => c.id === entry.id && c.name === entry.name);
  if (existing) {
    existing.qty = Number(existing.qty) + Number(entry.qty || 1);
    if (entry.deliveryDate) existing.deliveryDate = entry.deliveryDate;
  } else {
    state.cart.push({
      id: entry.id || `CUST-${Date.now()}`,
      name: entry.name,
      category: entry.category || "Спецзаказ",
      unit: entry.unit || "шт.",
      qty: Number(entry.qty || 1),
      deliveryDate: entry.deliveryDate || ""
    });
  }
  saveState();
  updateCartBadge();
  showToast(`Добавлено: ${entry.name} (${entry.qty} ${entry.unit || "шт."})`);
}

function getEffectiveCartDate() {
  if (state.cartDateMode === "today") return getTodayStr(0);
  if (state.cartDateMode === "tomorrow") return getTodayStr(1);
  return state.cartCustomDate || getTodayStr(1);
}

function setCartDateMode(mode) {
  state.cartDateMode = mode;
  const customInp = $("cartCustomDateInput");
  if (mode === "custom") {
    if (!state.cartCustomDate) state.cartCustomDate = getTodayStr(1);
    if (customInp) {
      customInp.style.display = "block";
      customInp.value = state.cartCustomDate;
    }
  } else if (customInp) {
    customInp.style.display = "none";
  }
  renderCart();
}

function onCartCustomDateChange(val) {
  state.cartCustomDate = val;
  renderCart();
}

function setItemDeliveryDate(idx, dateStr) {
  if (!state.cart[idx]) return;
  state.cart[idx].deliveryDate = dateStr;
  saveState();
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
  showToast("Корзина очищена");
}

function renderCart() {
  const objBanner = $("cartObjectBanner");
  const listEl = $("cartItemsList");
  const footerEl = $("cartFooter");

  const obj = state.objects.find(o => o.id === state.activeObjectId && !isArchivedStatus(o.status));
  if (objBanner) {
    if (obj) {
      objBanner.innerHTML = `<div style="font-weight:800;color:var(--green-bright);">🏗 Объект: ${esc(obj.name)}</div><div style="font-size:12px;color:var(--muted);margin-top:2px;">Ответственный: ${esc(obj.foreman)}</div>`;
    } else {
      objBanner.innerHTML = `<div style="font-weight:800;color:#fbbf24;">⚠ Объект не выбран</div><button class="btn-secondary" style="margin-top:8px;" onclick="switchTab('objects')">Выбрать объект</button>`;
    }
  }

  document.querySelectorAll("[data-cart-date]").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-cart-date") === state.cartDateMode);
  });

  if (!listEl) return;
  if (!state.cart.length) {
    listEl.innerHTML = `<div class="empty-state">Корзина пуста. Выберите материалы в каталоге.</div>`;
    if (footerEl) footerEl.style.display = "none";
    return;
  }

  if (footerEl) footerEl.style.display = "block";
  const defaultDate = getEffectiveCartDate();

  listEl.innerHTML = state.cart.map((item, idx) => {
    const itemDate = item.deliveryDate || defaultDate;
    return `
      <div class="cart-row">
        <div class="cart-row-top">
          <div>
            <div class="cart-row-title">${esc(item.name)}</div>
            <div class="cart-row-sub">Кол-во: <b>${item.qty} ${esc(item.unit)}</b></div>
          </div>
          <button class="del-btn" onclick="removeCartItem(${idx})">✕</button>
        </div>
        <div class="cart-date-row">
          <span style="font-size:11px;color:var(--muted);">📅 Дата:</span>
          <button class="date-chip ${itemDate === getTodayStr(0) ? "active" : ""}" onclick="setItemDeliveryDate(${idx}, '${getTodayStr(0)}')">Сегодня</button>
          <button class="date-chip ${itemDate === getTodayStr(1) ? "active" : ""}" onclick="setItemDeliveryDate(${idx}, '${getTodayStr(1)}')">Завтра</button>
          <input type="date" value="${esc(itemDate)}" onchange="setItemDeliveryDate(${idx}, this.value)" style="background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:4px 8px;font-size:14px;color-scheme:dark;">
        </div>
      </div>
    `;
  }).join("");
}

async function submitOrder(customItems = null, customNote = "") {
  const obj = state.objects.find(o => o.id === state.activeObjectId && !isArchivedStatus(o.status));
  if (!obj) {
    showToast("⚠ Сначала выберите строительный объект");
    switchTab("objects");
    return false;
  }

  const itemsToSend = customItems || state.cart;
  if (!itemsToSend.length) {
    showToast("Корзина пуста");
    return false;
  }

  const defaultDate = getEffectiveCartDate();
  const note = customNote || ($("cartNoteInput")?.value || "").trim();
  const orderId = `ORD-${Date.now().toString().slice(-6)}`;
  const nowStr = new Date().toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  const itemsLines = itemsToSend.map((it, i) => {
    const dStr = it.deliveryDate && it.deliveryDate !== defaultDate ? ` [поставка: ${formatDateRu(it.deliveryDate)}]` : "";
    return `${i + 1}. ${it.name} — ${it.qty} ${it.unit}${dStr}`;
  });
  const itemsText = itemsLines.join("\n");

  const orderObj = {
    orderId,
    createdAt: nowStr,
    objectId: obj.id,
    objectName: obj.name,
    foreman: obj.foreman,
    deliveryDate: defaultDate,
    items: itemsToSend,
    itemsText,
    note,
    status: "new",
    fromSheet: false
  };

  state.orders.unshift(orderObj);
  if (!customItems) {
    state.cart = [];
    if ($("cartNoteInput")) $("cartNoteInput").value = "";
  }
  saveState();
  updateCartBadge();
  renderCart();
  showToast("🚀 Заявка отправлена в снабжение!");

  if (state.config.webhookUrl) {
    try {
      await fetch(state.config.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "new_order",
          orderId: orderObj.orderId,
          createdAt: orderObj.createdAt,
          objectId: orderObj.objectId,
          objectName: orderObj.objectName,
          foreman: orderObj.foreman,
          deliveryDate: formatDateRu(orderObj.deliveryDate),
          note: orderObj.note,
          items: orderObj.items,
          itemsText: orderObj.itemsText
        })
      });
    } catch (e) {
      console.error("Order webhook error:", e);
    }
  }
  return true;
}

function setOrderFilter(f) {
  state.orderFilter = f;
  document.querySelectorAll("[data-order-filter]").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-order-filter") === f);
  });
  renderOrders();
}

function setOrderStatus(orderId, newStatus) {
  const ord = state.orders.find(o => o.orderId === orderId);
  if (!ord) return;
  ord.status = newStatus;
  ord.localStatusOverride = true;
  saveState();
  renderOrders();
  if (newStatus === "in_progress") showToast("Статус: 🚚 В работе");
  if (newStatus === "done") showToast("Статус: ✅ Доставлено (закрыта)");
}

function getOrderShareText(ord) {
  return `Заявка ${ord.orderId}\nОбъект: ${ord.objectName}\nПоставка: ${formatDateRu(ord.deliveryDate)}\n\nПозиции:\n${ord.itemsText}${ord.note ? `\n\nКомментарий: ${ord.note}` : ""}`;
}

function copyOrderForSupplier(orderId) {
  const ord = state.orders.find(o => o.orderId === orderId);
  if (!ord) return;
  const txt = getOrderShareText(ord);
  if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
  if (ord.status === "new") {
    setOrderStatus(orderId, "in_progress");
  } else {
    showToast("📋 Текст заявки скопирован");
  }
}

function matchSuppliersForOrder(ord) {
  if (!state.suppliers.length) return [];
  const textLower = (ord.itemsText || "").toLowerCase();
  const matched = state.suppliers.filter(sup => {
    const cats = sup.categories.toLowerCase().split(/[,;]+/).map(s => s.trim()).filter(Boolean);
    return cats.some(c => textLower.includes(c.replace(/^\d+\.\s*/, "").slice(0, 6)));
  });
  return matched.length ? matched : state.suppliers.slice(0, 4);
}

function renderOrders() {
  const listEl = $("ordersList");
  const filterBar = $("orderStatusFilters");
  if (!listEl) return;

  const isSupplyOrDir = (state.role === "supply" || state.role === "director");
  if (filterBar) {
    filterBar.style.display = isSupplyOrDir ? "flex" : "none";
  }

  let list = [...state.orders];
  if (isSupplyOrDir && state.orderFilter !== "all") {
    list = list.filter(o => o.status === state.orderFilter);
  }

  if (!list.length) {
    listEl.innerHTML = `<div class="empty-state">Заявок пока нет.</div>`;
    return;
  }

  listEl.innerHTML = list.map(ord => {
    const stLabel = ord.status === "done" ? "✅ Доставлено" : (ord.status === "in_progress" ? "🚚 В работе" : "🆕 Новая");
    const stColor = ord.status === "done" ? "var(--green-bright)" : (ord.status === "in_progress" ? "#38bdf8" : "#fbbf24");

    let supplyBlock = "";
    if (isSupplyOrDir) {
      const matchedSups = matchSuppliersForOrder(ord);
      const supsHtml = matchedSups.length
        ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.06);">
             <div style="font-size:11px;color:var(--muted);margin-bottom:5px;">🏢 Поставщики (нажмите для отправки запроса):</div>
             <div style="display:flex;flex-wrap:wrap;gap:6px;">
               ${matchedSups.map(s => `<button class="date-chip" onclick="openSupplierForOrder('${esc(s.id)}', '${esc(ord.orderId)}')">🏢 ${esc(s.company)}</button>`).join("")}
             </div>
           </div>`
        : "";

      supplyBlock = `
        ${supsHtml}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
          <button class="btn-secondary" style="flex:1;padding:8px 10px;font-size:12px;" onclick="copyOrderForSupplier('${esc(ord.orderId)}')">📋 Копировать запрос</button>
          ${ord.status !== "done" ? `<button class="btn-primary" style="flex:1;padding:8px 10px;font-size:12px;" onclick="setOrderStatus('${esc(ord.orderId)}', 'done')">✅ Закрыть (Доставлено)</button>` : ""}
        </div>
      `;
    }

    return `
      <div class="card-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
          <span style="font-weight:800;font-size:13px;">🏗 ${esc(ord.objectName)}</span>
          ${isSupplyOrDir ? `<span style="font-size:11px;font-weight:800;color:${stColor};">${stLabel}</span>` : `<span style="font-size:11px;color:var(--muted);">${esc(ord.createdAt)}</span>`}
        </div>
        <div style="font-size:11px;color:var(--muted);margin-bottom:6px;">
          👷 ${esc(ord.foreman)} • 📅 Поставка: <b>${esc(formatDateRu(ord.deliveryDate))}</b>
        </div>
        <div style="font-size:13px;white-space:pre-line;line-height:1.45;">${esc(ord.itemsText)}</div>
        ${ord.note ? `<div style="font-size:12px;color:#fdba74;margin-top:6px;">💬 ${esc(ord.note)}</div>` : ""}
        ${supplyBlock}
      </div>
    `;
  }).join("");
}

function onSupplierSearch(val) {
  state.supplierSearch = val.trim().toLowerCase();
  renderSuppliers();
}

function renderSuppliers() {
  const listEl = $("suppliersList");
  if (!listEl) return;
  if (!state.suppliers.length) {
    listEl.innerHTML = `<div class="empty-state">База поставщиков пуста. Добавьте CSV-ссылку листа «Поставщики» в настройках ⚙️.</div>`;
    return;
  }
  const filtered = state.suppliers.filter(s =>
    !state.supplierSearch ||
    s.company.toLowerCase().includes(state.supplierSearch) ||
    s.categories.toLowerCase().includes(state.supplierSearch) ||
    s.manager.toLowerCase().includes(state.supplierSearch)
  );
  listEl.innerHTML = filtered.map(s => `
    <div class="obj-card" onclick="openSupplierCard('${esc(s.id)}')">
      <div class="obj-card-top">
        <div class="obj-name">🏢 ${esc(s.company)}</div>
        <span class="sync-pill">Открыть</span>
      </div>
      <div class="obj-foreman">📦 ${esc(s.categories)}</div>
      <div class="obj-foreman">👤 ${esc(s.manager)} ${s.phone ? `• ${esc(s.phone)}` : ""}</div>
    </div>
  `).join("");
}

function openSupplierForOrder(supplierId, orderId) {
  state.activeOrderContextId = orderId;
  openSupplierCard(supplierId);
}

function openSupplierCard(supplierId) {
  const sup = state.suppliers.find(s => s.id === supplierId);
  if (!sup) return;
  const ord = state.activeOrderContextId
    ? state.orders.find(o => o.orderId === state.activeOrderContextId)
    : null;

  const titleEl = $("supModalTitle");
  const bodyEl = $("supModalBody");
  if (titleEl) titleEl.textContent = `🏢 ${sup.company}`;

  const cleanPhone = (sup.phone || "").replace(/[^+\d]/g, "");
  const shareText = ord ? getOrderShareText(ord) : `Здравствуйте, ${sup.manager}! Запрос по материалам от СтройМаркет.`;
  const encodedText = encodeURIComponent(shareText);

  const tgLink = sup.messenger && sup.messenger.startsWith("http")
    ? sup.messenger
    : (sup.messenger && sup.messenger.startsWith("@")
      ? `https://t.me/${sup.messenger.slice(1)}`
      : `https://t.me/share/url?url=&text=${encodedText}`);

  const viberLink = cleanPhone ? `viber://chat?number=${encodeURIComponent(cleanPhone)}` : `viber://forward?text=${encodedText}`;
  const waLink = cleanPhone ? `https://wa.me/${cleanPhone.replace("+", "")}?text=${encodedText}` : `https://wa.me/?text=${encodedText}`;

  if (bodyEl) {
    bodyEl.innerHTML = `
      <div class="card-box">
        <div style="font-size:12px;color:var(--muted);">Категории:</div>
        <div style="font-weight:700;margin-bottom:8px;">${esc(sup.categories)}</div>
        <div style="font-size:12px;color:var(--muted);">Менеджер:</div>
        <div style="font-weight:700;margin-bottom:8px;">👤 ${esc(sup.manager)}</div>
        <div style="font-size:12px;color:var(--muted);">Телефон:</div>
        <div style="font-weight:800;font-size:15px;">${esc(sup.phone || "Не указан")}</div>
        ${sup.note ? `<div style="font-size:12px;color:#fdba74;margin-top:8px;">ℹ ${esc(sup.note)}</div>` : ""}
      </div>
      ${cleanPhone ? `<a href="tel:${cleanPhone}" class="btn-secondary" style="display:block;text-align:center;text-decoration:none;margin-bottom:8px;">📞 Позвонить менеджеру</a>` : ""}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        <a href="${tgLink}" target="_blank" onclick="markContextOrderInProgress()" class="btn-primary" style="text-align:center;text-decoration:none;font-size:13px;">✈️ Telegram</a>
        <a href="${viberLink}" target="_blank" onclick="markContextOrderInProgress()" class="btn-secondary" style="text-align:center;text-decoration:none;font-size:13px;">💬 Viber</a>
      </div>
      <a href="${waLink}" target="_blank" onclick="markContextOrderInProgress()" class="btn-secondary" style="display:block;text-align:center;text-decoration:none;font-size:13px;">🟢 WhatsApp</a>
    `;
  }

  const modal = $("supplierModal");
  if (modal) modal.classList.add("open");
}

function markContextOrderInProgress() {
  if (!state.activeOrderContextId) return;
  const ord = state.orders.find(o => o.orderId === state.activeOrderContextId);
  if (ord) {
    const txt = getOrderShareText(ord);
    if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
    if (ord.status === "new") {
      setOrderStatus(ord.orderId, "in_progress");
    }
  }
  state.activeOrderContextId = null;
}

function openSettingsModal() {
  if ($("cfgCatalogUrl")) $("cfgCatalogUrl").value = state.config.catalogUrl || "";
  if ($("cfgObjectsUrl")) $("cfgObjectsUrl").value = state.config.objectsUrl || "";
  if ($("cfgOrdersUrl")) $("cfgOrdersUrl").value = state.config.ordersUrl || "";
  if ($("cfgSuppliersUrl")) $("cfgSuppliersUrl").value = state.config.suppliersUrl || "";
  if ($("cfgWebhookUrl")) $("cfgWebhookUrl").value = state.config.webhookUrl || "";
  if ($("cfgPinSupply")) $("cfgPinSupply").value = state.config.pinSupply || "1111";
  if ($("cfgPinDirector")) $("cfgPinDirector").value = state.config.pinDirector || "2222";

  const modal = $("settingsModal");
  if (modal) modal.classList.add("open");
}

function saveSettings() {
  state.config.catalogUrl = ($("cfgCatalogUrl")?.value || "").trim() || DEFAULT_CONFIG.catalogUrl;
  state.config.objectsUrl = ($("cfgObjectsUrl")?.value || "").trim() || DEFAULT_CONFIG.objectsUrl;
  state.config.ordersUrl = ($("cfgOrdersUrl")?.value || "").trim();
  state.config.suppliersUrl = ($("cfgSuppliersUrl")?.value || "").trim();
  state.config.webhookUrl = ($("cfgWebhookUrl")?.value || "").trim() || DEFAULT_CONFIG.webhookUrl;
  state.config.pinSupply = ($("cfgPinSupply")?.value || "").trim() || "1111";
  state.config.pinDirector = ($("cfgPinDirector")?.value || "").trim() || "2222";

  saveState();
  closeModal("settingsModal");
  syncAllData(false);
}

function resetLocalCache() {
  localStorage.removeItem("sm_objects");
  localStorage.removeItem("sm_catalog");
  localStorage.removeItem("sm_orders");
  localStorage.removeItem("sm_suppliers");
  state.objects = [];
  state.catalog = [];
  state.orders = [];
  state.suppliers = [];
  closeModal("settingsModal");
  syncAllData(false);
}

function closeModal(id) {
  const m = $(id);
  if (m) m.classList.remove("open");
}

function closeModalOnBg(e, id) {
  if (e.target && e.target.id === id) {
    closeModal(id);
  }
}

function updateAllUI() {
  updateRoleUI();
  updateStatusBar();
  updateCartBadge();
  if (state.activeTab === "objects") renderObjects();
  if (state.activeTab === "catalog") renderCatalog();
  if (state.activeTab === "cart") renderCart();
  if (state.activeTab === "orders") renderOrders();
  if (state.activeTab === "suppliers") renderSuppliers();
  if (state.activeTab === "archive") renderArchive();
}

Object.assign(window, {
  syncAllData,
  openRoleModal,
  backToRoleList,
  selectRoleAttempt,
  confirmRolePin,
  goHome,
  switchTab,
  handleCatalogNavClick,
  openObjectCard,
  selectObjectForPurchase,
  archiveObject,
  openNewObjModal,
  createNewObject,
  backToCategories,
  onCatalogSearch,
  openCategory,
  selectSubcategory,
  changeDraftQty,
  setDraftQty,
  addToCartFromCatalog,
  addCustomItemToCart,
  setCartDateMode,
  onCartCustomDateChange,
  setItemDeliveryDate,
  removeCartItem,
  clearCart,
  submitOrder,
  setOrderFilter,
  setOrderStatus,
  copyOrderForSupplier,
  openSupplierForOrder,
  openSupplierCard,
  markContextOrderInProgress,
  onSupplierSearch,
  openSettingsModal,
  saveSettings,
  resetLocalCache,
  closeModal,
  closeModalOnBg
});

document.addEventListener("DOMContentLoaded", () => {
  updateAllUI();
  syncAllData(true);
});
