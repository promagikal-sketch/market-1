(function() {
  "use strict";

  const DEFAULT_CATALOG_CSV = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ24G-iZ1g2k0W0X_m1A5pQ9X4m0A/pub?gid=2096435079&single=true&output=csv";
  const DEFAULT_OBJECTS_CSV = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ24G-iZ1g2k0W0X_m1A5pQ9X4m0A/pub?gid=101116422&single=true&output=csv";

  const ROLE_META = {
    worker: { key: "worker", title: "👷 Ответственный", pin: "" },
    supply: { key: "supply", title: "🚚 Снабженец", pin: "1111" },
    director: { key: "director", title: "👔 Директор", pin: "2222" }
  };

  function normalizeRole(r) {
    const v = String(r || "").toLowerCase().trim();
    if (v.includes("supply") || v.includes("снаб")) return "supply";
    if (v.includes("dir") || v.includes("дир")) return "director";
    return "worker";
  }

  let state = {
    role: "worker",
    pendingRole: null,
    objects: [],
    archivedObjects: [],
    activeObjId: null,
    catalog: [],
    suppliers: [],
    orders: [],
    cart: [],
    deliveryDate: "",
    currentTab: "objects",
    currentCat: null,
    searchQuery: "",
    orderStatusFilter: "all",
    supplierSearch: "",
    pins: { supply: "1111", director: "2222" },
    urls: {
      catalog: localStorage.getItem("sm_url_catalog") || DEFAULT_CATALOG_CSV,
      objects: localStorage.getItem("sm_url_objects") || DEFAULT_OBJECTS_CSV,
      orders: localStorage.getItem("sm_url_orders") || "",
      suppliers: localStorage.getItem("sm_url_suppliers") || "",
      webhook: localStorage.getItem("sm_url_webhook") || ""
    }
  };

  function loadStorage() {
    try {
      const savedPins = JSON.parse(localStorage.getItem("sm_pins") || "{}");
      if (savedPins.supply) state.pins.supply = String(savedPins.supply);
      if (savedPins.director) state.pins.director = String(savedPins.director);
      state.objects = JSON.parse(localStorage.getItem("sm_objects") || "[]");
      state.archivedObjects = JSON.parse(localStorage.getItem("sm_archived") || "[]");
      state.activeObjId = localStorage.getItem("sm_active_obj") || null;
      state.cart = JSON.parse(localStorage.getItem("sm_cart") || "[]");
      state.orders = JSON.parse(localStorage.getItem("sm_orders") || "[]");
      state.suppliers = JSON.parse(localStorage.getItem("sm_suppliers") || "[]");
      state.deliveryDate = localStorage.getItem("sm_deliv_date") || getTodayStr();
    } catch (e) {
      state.deliveryDate = getTodayStr();
    }
    state.role = "worker";
  }

  function saveStorage() {
    try {
      localStorage.setItem("sm_pins", JSON.stringify(state.pins));
      localStorage.setItem("sm_objects", JSON.stringify(state.objects));
      localStorage.setItem("sm_archived", JSON.stringify(state.archivedObjects));
      if (state.activeObjId) localStorage.setItem("sm_active_obj", state.activeObjId);
      else localStorage.removeItem("sm_active_obj");
      localStorage.setItem("sm_cart", JSON.stringify(state.cart));
      localStorage.setItem("sm_orders", JSON.stringify(state.orders));
      localStorage.setItem("sm_suppliers", JSON.stringify(state.suppliers));
      localStorage.setItem("sm_deliv_date", state.deliveryDate);
      localStorage.setItem("sm_url_catalog", state.urls.catalog);
      localStorage.setItem("sm_url_objects", state.urls.objects);
      localStorage.setItem("sm_url_orders", state.urls.orders);
      localStorage.setItem("sm_url_suppliers", state.urls.suppliers);
      localStorage.setItem("sm_url_webhook", state.urls.webhook);
    } catch (e) {}
  }

  function getTodayStr() {
    return new Date().toISOString().split("T")[0];
  }

  function getTomorrowStr() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split("T")[0];
  }

  function fmtDate(iso) {
    if (!iso) return "Не указана";
    const p = String(iso).split("-");
    return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : iso;
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    let t = document.getElementById("toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "toast";
      t.className = "toast";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  function parseCSV(text) {
    const rows = [];
    let row = [], cur = "", inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i], next = text[i + 1];
      if (ch === '"' && inQuotes && next === '"') { cur += '"'; i++; }
      else if (ch === '"') { inQuotes = !inQuotes; }
      else if ((ch === "," || ch === ";") && !inQuotes) { row.push(cur.trim()); cur = ""; }
      else if ((ch === "\n" || ch === "\r") && !inQuotes) {
        if (ch === "\r" && next === "\n") i++;
        row.push(cur.trim());
        if (row.some(c => c !== "")) rows.push(row);
        row = []; cur = "";
      } else { cur += ch; }
    }
    if (cur !== "" || row.length > 0) {
      row.push(cur.trim());
      if (row.some(c => c !== "")) rows.push(row);
    }
    return rows;
  }

  async function syncAllData(silent) {
    const pill = document.getElementById("syncStatusBtn") || document.querySelector(".sync-pill");
    if (pill) pill.textContent = "⏳ Синхронизация...";
    try {
      if (state.urls.catalog && state.urls.catalog.startsWith("http")) {
        const res = await fetch(state.urls.catalog + (state.urls.catalog.includes("?") ? "&" : "?") + "t=" + Date.now());
        if (res.ok) {
          const rows = parseCSV(await res.text());
          if (rows.length > 1) {
            state.catalog = rows.slice(1).map((r, idx) => ({
              id: r[0] || "PRD-" + (idx + 1),
              category: r[1] || "Прочее",
              subcategory: r[2] || "",
              name: r[3] || r[1] || "Товар",
              unit: r[4] || "шт.",
              supplier: r[5] || "",
              price: r[6] || ""
            })).filter(x => x.name);
          }
        }
      }

      if (state.urls.objects && state.urls.objects.startsWith("http")) {
        const res = await fetch(state.urls.objects + (state.urls.objects.includes("?") ? "&" : "?") + "t=" + Date.now());
        if (res.ok) {
          const rows = parseCSV(await res.text());
          if (rows.length > 1) {
            const remoteObjs = rows.slice(1).map((r, idx) => ({
              id: r[0] || "OBJ-" + (idx + 1),
              name: r[1] || r[0] || "Объект",
              foreman: r[2] || "",
              status: (r[3] || "active").toLowerCase()
            })).filter(x => x.name && !x.status.includes("арх"));
            state.objects = remoteObjs;
            if (state.activeObjId && !state.objects.some(o => o.id === state.activeObjId)) {
              state.activeObjId = null;
            }
          }
        }
      }

      if (state.urls.suppliers && state.urls.suppliers.startsWith("http")) {
        const res = await fetch(state.urls.suppliers + (state.urls.suppliers.includes("?") ? "&" : "?") + "t=" + Date.now());
        if (res.ok) {
          const rows = parseCSV(await res.text());
          if (rows.length > 1) {
            state.suppliers = rows.slice(1).map((r, idx) => ({
              id: "SUP-" + (idx + 1),
              category: r[0] || "",
              company: r[1] || r[0] || "Поставщик",
              manager: r[2] || "",
              phone: r[3] || "",
              telegram: r[4] || "",
              viber: r[5] || "",
              note: r[6] || ""
            })).filter(x => x.company);
          }
        }
      }

      if (state.urls.orders && state.urls.orders.startsWith("http")) {
        const res = await fetch(state.urls.orders + (state.urls.orders.includes("?") ? "&" : "?") + "t=" + Date.now());
        if (res.ok) {
          const rows = parseCSV(await res.text());
          if (rows.length > 1) {
            const remoteOrders = rows.slice(1).map((r, idx) => ({
              id: r[0] || "ORD-" + (idx + 1),
              createdAt: r[1] || "",
              objectId: r[2] || "",
              objectName: r[3] || "Объект",
              foreman: r[4] || "",
              deliveryDate: r[5] || "",
              itemsText: r[6] || "",
              note: r[7] || "",
              status: r[8] || "Новая"
            })).filter(x => x.itemsText || x.objectName);
            const map = new Map();
            state.orders.forEach(o => map.set(o.id, o));
            remoteOrders.forEach(o => map.set(o.id, o));
            state.orders = Array.from(map.values());
          }
        }
      }

      saveStorage();
      if (pill) {
        pill.textContent = `✅ ${state.catalog.length} поз.`;
        pill.classList.remove("warn");
      }
      if (!silent) showToast("База обновлена");
      renderAll();
    } catch (e) {
      if (pill) {
        pill.textContent = `⚠️ ${state.catalog.length} поз.`;
        pill.classList.add("warn");
      }
      if (!silent) showToast("Ошибка сети при синхронизации");
    }
  }

  function applyRoleUI() {
    const r = normalizeRole(state.role);
    state.role = r;
    const roleBtn = document.getElementById("roleSwitcherBtn") || document.getElementById("roleBadgeBtn");
    if (roleBtn) roleBtn.textContent = ROLE_META[r].title + " ▾";

    const navOrders = document.getElementById("navOrdersBtn") || document.querySelector('[data-tab="orders"]');
    const navSuppliers = document.getElementById("navSuppliersBtn") || document.querySelector('[data-tab="suppliers"]');
    const navArchive = document.getElementById("navArchiveBtn") || document.querySelector('[data-tab="archive"]');

    if (navOrders) navOrders.style.display = r === "worker" ? "none" : "flex";
    if (navSuppliers) navSuppliers.style.display = r === "worker" ? "none" : "flex";
    if (navArchive) navArchive.style.display = r === "director" ? "flex" : "none";

    const statusFilters = document.getElementById("orderStatusFilters") || document.getElementById("ordersFilterRow");
    if (statusFilters) statusFilters.style.display = r === "worker" ? "none" : "flex";
  }

  function openRoleModal() {
    state.pendingRole = null;
    const modal = document.getElementById("roleModal");
    if (!modal) return;
    hideDynamicPinBox(modal);
    modal.classList.add("open");
  }

  function hideDynamicPinBox(modal) {
    const stdBox = modal.querySelector("#rolePinBox, #pinEntryBox, .pin-box");
    if (stdBox) stdBox.style.display = "none";
    const dyn = modal.querySelector("#dynamicPinWrapper");
    if (dyn) dyn.remove();
  }

  function selectRoleAttempt(roleKey) {
    const target = normalizeRole(roleKey);
    const modal = document.getElementById("roleModal");

    if (target === "worker") {
      state.role = "worker";
      state.pendingRole = null;
      if (modal) {
        hideDynamicPinBox(modal);
        modal.classList.remove("open");
      }
      applyRoleUI();
      if (state.currentTab === "orders" || state.currentTab === "suppliers" || state.currentTab === "archive") {
        switchTab("objects");
      } else {
        renderAll();
      }
      showToast("Режим: 👷 Ответственный");
      return;
    }

    state.pendingRole = target;
    if (!modal) return;

    const modalBody = modal.querySelector(".modal") || modal;
    let dyn = modal.querySelector("#dynamicPinWrapper");
    if (!dyn) {
      dyn = document.createElement("div");
      dyn.id = "dynamicPinWrapper";
      dyn.style.cssText = "margin-top:14px;padding-top:14px;border-top:1px solid #26334d;";
      modalBody.appendChild(dyn);
    }

    const label = target === "supply" ? "🚚 Снабженец" : "👔 Директор";
    dyn.innerHTML = `
      <div class="field" style="margin-bottom:10px;">
        <label style="color:#fdba74;">Введите PIN-код для входа в режим «${label}»:</label>
        <input type="password" id="dynamicPinInput" inputmode="numeric" maxlength="8" autocomplete="off" style="text-align:center;letter-spacing:6px;font-weight:800;font-size:18px;">
      </div>
      <button type="button" class="btn-primary" id="dynamicPinSubmit">Войти в режим ${label}</button>
    `;

    const inp = dyn.querySelector("#dynamicPinInput");
    const btn = dyn.querySelector("#dynamicPinSubmit");
    const submitFn = () => {
      const val = (inp.value || "").trim();
      const expected = state.pins[target] || (target === "supply" ? "1111" : "2222");
      if (val === expected) {
        state.role = target;
        state.pendingRole = null;
        hideDynamicPinBox(modal);
        modal.classList.remove("open");
        applyRoleUI();
        if (target === "supply") switchTab("orders");
        else renderAll();
        showToast("Вход выполнен: " + label);
      } else {
        inp.value = "";
        inp.style.borderColor = "#dc2626";
        showToast("❌ Неверный PIN-код");
      }
    };
    btn.onclick = submitFn;
    inp.onkeydown = (e) => { if (e.key === "Enter") submitFn(); };
  }

  function confirmRolePin() {
    const dynSubmit = document.getElementById("dynamicPinSubmit");
    if (dynSubmit) dynSubmit.click();
  }

  function switchTab(tabName) {
    state.currentTab = tabName;
    document.querySelectorAll(".section").forEach(sec => sec.classList.remove("active"));
    const targetSec = document.getElementById("sec-" + tabName) || document.getElementById("tab-" + tabName);
    if (targetSec) targetSec.classList.add("active");

    document.querySelectorAll(".nav-btn").forEach(btn => {
      const t = btn.getAttribute("data-tab") || "";
      btn.classList.toggle("active", t === tabName);
    });
    renderAll();
  }

  function handleCatalogNavClick() {
    state.currentCat = null;
    state.searchQuery = "";
    switchTab("catalog");
  }

  function goHome() {
    state.currentCat = null;
    switchTab("objects");
  }

  function closeModalOnBg(e, modalId) {
    if (!e || e.target.id === modalId || e.target.classList.contains("modal-bg")) {
      const m = document.getElementById(modalId);
      if (m) m.classList.remove("open");
    }
  }

  function openModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.add("open");
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove("open");
  }

  function updateTopBar() {
    const activeObj = state.objects.find(o => o.id === state.activeObjId);
    const statusText = document.getElementById("activeObjStatusText") || document.querySelector(".status-text");
    const statusBtn = document.getElementById("activeObjActionBtn") || document.querySelector(".status-action");

    if (statusText) {
      if (activeObj) {
        statusText.textContent = "✅ Объект: " + activeObj.name;
        statusText.className = "status-text active-obj";
      } else {
        statusText.textContent = "⚠️ Объект не выбран (режим просмотра)";
        statusText.className = "status-text browse";
      }
    }
    if (statusBtn) {
      statusBtn.textContent = activeObj ? "Сменить" : "Выбрать";
      statusBtn.onclick = () => switchTab("objects");
    }

    const totalQty = state.cart.reduce((s, item) => s + (Number(item.qty) || 1), 0);
    const badge = document.getElementById("cartBadge") || document.querySelector(".cart-badge");
    if (badge) {
      badge.textContent = totalQty;
      badge.style.display = totalQty > 0 ? "flex" : "none";
    }
  }

  function openNewObjModal() {
    const n = document.getElementById("newObjName");
    const f = document.getElementById("newObjForeman");
    if (n) n.value = "";
    if (f) f.value = "";
    openModal("newObjModal");
  }

  function createNewObject(goToCatalog) {
    const nEl = document.getElementById("newObjName");
    const fEl = document.getElementById("newObjForeman");
    const name = (nEl ? nEl.value : "").trim();
    const foreman = (fEl ? fEl.value : "").trim();
    if (!name) {
      showToast("Введите название или адрес объекта");
      return;
    }
    const newObj = {
      id: "OBJ-" + Date.now(),
      name,
      foreman: foreman || "Не указан",
      status: "active"
    };
    state.objects.unshift(newObj);
    state.activeObjId = newObj.id;
    state.currentCat = null;
    saveStorage();
    closeModal("newObjModal");
    showToast("Объект создан и выбран");

    if (state.urls.webhook) {
      fetch(state.urls.webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "new_object", ...newObj })
      }).catch(() => {});
    }

    if (goToCatalog) handleCatalogNavClick();
    else renderAll();
  }

  function openObjectDetail(objId) {
    const obj = state.objects.find(o => o.id === objId);
    if (!obj) return;
    const modal = document.getElementById("objDetailModal");
    if (!modal) {
      state.activeObjId = obj.id;
      state.currentCat = null;
      saveStorage();
      handleCatalogNavClick();
      return;
    }

    const titleEl = document.getElementById("objDetailTitle");
    const bodyEl = document.getElementById("objDetailBody");
    if (titleEl) titleEl.textContent = obj.name;

    const objOrders = state.orders.filter(o => o.objectId === obj.id || o.objectName === obj.name);
    const histHtml = objOrders.length === 0
      ? `<div class="empty-state" style="padding:18px;">По этому объекту ещё нет отправленных заявок</div>`
      : objOrders.map(ord => `
          <div class="hist-card">
            <div style="display:flex;justify-content:space-between;font-size:12px;color:#94a3b8;margin-bottom:4px;">
              <span>📅 Поставка: ${esc(fmtDate(ord.deliveryDate))}</span>
              <span>${esc(ord.status || "Новая")}</span>
            </div>
            <div style="font-size:13px;font-weight:700;white-space:pre-line;">${esc(ord.itemsText)}</div>
          </div>
        `).join("");

    if (bodyEl) {
      bodyEl.innerHTML = `
        <div class="card-box">
          <div style="font-size:13px;color:#94a3b8;">Ответственный: <strong style="color:#f1f5f9;">${esc(obj.foreman || "Не указан")}</strong></div>
        </div>
        <button type="button" class="btn-primary" style="margin-bottom:10px;" onclick="window.selectObjectForWork('${esc(obj.id)}')">🧱 Выбрать объект и перейти в каталог</button>
        ${state.role === "director" ? `<button type="button" class="btn-danger-outline" style="margin-bottom:14px;" onclick="window.archiveObject('${esc(obj.id)}')">📦 Закрыть объект и отправить в архив</button>` : ""}
        <div style="font-size:14px;font-weight:800;margin:8px 0;">📋 Уже заказано на этот объект (${objOrders.length}):</div>
        ${histHtml}
      `;
    }
    openModal("objDetailModal");
  }

  function selectObjectForWork(objId) {
    state.activeObjId = objId;
    state.currentCat = null;
    saveStorage();
    closeModal("objDetailModal");
    showToast("Объект выбран для закупки");
    handleCatalogNavClick();
  }

  function archiveObject(objId) {
    const idx = state.objects.findIndex(o => o.id === objId);
    if (idx === -1) return;
    const [removed] = state.objects.splice(idx, 1);
    removed.status = "archived";
    state.archivedObjects.unshift(removed);
    if (state.activeObjId === objId) state.activeObjId = null;
    saveStorage();
    closeModal("objDetailModal");
    showToast("Объект перенесён в архив");
    renderAll();
  }

  function renderObjects() {
    const list = document.getElementById("objectsList");
    if (!list) return;
    if (state.objects.length === 0) {
      list.innerHTML = `<div class="empty-state">Нет активных объектов. Нажмите «+ Новый объект» или обновите базу.</div>`;
      return;
    }
    list.innerHTML = state.objects.map(obj => {
      const isSel = obj.id === state.activeObjId;
      return `
        <div class="obj-card ${isSel ? "selected" : ""}" onclick="window.openObjectDetail('${esc(obj.id)}')">
          <div class="obj-card-top">
            <div class="obj-name">${esc(obj.name)}</div>
            ${isSel ? `<span class="obj-badge-active">Активный</span>` : ""}
          </div>
          <div class="obj-foreman">👷 Ответственный: ${esc(obj.foreman || "Не указан")}</div>
        </div>
      `;
    }).join("");
  }

  function getMatchingSuppliers(category, itemName) {
    if (!state.suppliers || state.suppliers.length === 0) return [];
    const catLow = String(category || "").toLowerCase();
    const nameLow = String(itemName || "").toLowerCase();
    return state.suppliers.filter(s => {
      const sCat = String(s.category || "").toLowerCase();
      if (!sCat) return false;
      return (catLow && (sCat.includes(catLow) || catLow.includes(sCat))) ||
             (nameLow && sCat.split(",").some(kw => kw.trim().length > 2 && nameLow.includes(kw.trim())));
    });
  }

  function renderSuppliersHtmlForItem(item) {
    if (state.role === "worker") return "";
    const matched = getMatchingSuppliers(item.category, item.name);
    if (matched.length === 0 && !item.supplier) return "";

    let html = `<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #26334d;display:flex;flex-direction:column;gap:6px;">`;
    if (item.supplier) {
      html += `<div style="font-size:12px;color:#fdba74;">🏢 Из счёта: <strong>${esc(item.supplier)}</strong> ${item.price ? `(${esc(item.price)} грн)` : ""}</div>`;
    }
    matched.forEach(sup => {
      const cleanPhone = String(sup.phone || "").replace(/[^+\d]/g, "");
      const tgLink = sup.telegram
        ? (sup.telegram.startsWith("http") ? sup.telegram : `https://t.me/${sup.telegram.replace(/^@/, "")}`)
        : "";
      const viberLink = sup.viber || cleanPhone ? `viber://chat?number=%2B${(sup.viber || cleanPhone).replace(/^\+/, "")}` : "";
      const msgText = encodeURIComponent(`Добрый день! Подскажите наличие и цену: ${item.name} (${item.unit})`);

      html += `
        <div style="background:#0b1120;border:1px solid #26334d;border-radius:9px;padding:7px 9px;font-size:12px;">
          <div style="font-weight:800;color:#f1f5f9;">🏢 ${esc(sup.company)} ${sup.manager ? `— 👤 ${esc(sup.manager)}` : ""}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;">
            ${cleanPhone ? `<a href="tel:${cleanPhone}" style="background:#162033;color:#f1f5f9;padding:4px 8px;border-radius:6px;text-decoration:none;border:1px solid #26334d;">📞 ${esc(sup.phone)}</a>` : ""}
            ${tgLink ? `<a href="${tgLink}?text=${msgText}" target="_blank" style="background:rgba(56,189,248,0.16);color:#7dd3fc;padding:4px 8px;border-radius:6px;text-decoration:none;border:1px solid rgba(56,189,248,0.4);">✈️ Telegram</a>` : ""}
            ${viberLink ? `<a href="${viberLink}" style="background:rgba(168,85,247,0.16);color:#d8b4fe;padding:4px 8px;border-radius:6px;text-decoration:none;border:1px solid rgba(168,85,247,0.4);">💬 Viber</a>` : ""}
          </div>
        </div>
      `;
    });
    html += `</div>`;
    return html;
  }

  function renderCatalog() {
    const container = document.getElementById("catalogContent");
    if (!container) return;

    const cats = [...new Set(state.catalog.map(i => i.category))];
    if (!state.currentCat && !state.searchQuery) {
      let html = `
        <input type="search" class="search-box" placeholder="🔍 Поиск по всему каталогу..." value="${esc(state.searchQuery)}" oninput="window.onCatalogSearch(this.value)">
        <div class="cat-grid">
      `;
      cats.forEach(cat => {
        const count = state.catalog.filter(i => i.category === cat).length;
        html += `
          <div class="cat-card" onclick="window.openCategory('${esc(cat)}')">
            <div class="cat-card-icon">📦</div>
            <div class="cat-card-title">${esc(cat)}</div>
            <div class="cat-card-count">${count} поз.</div>
          </div>
        `;
      });
      html += `</div>`;
      if (typeof window.renderSpecialButtons === "function") {
        html = window.renderSpecialButtons() + html;
      }
      container.innerHTML = html;
      return;
    }

    const q = state.searchQuery.toLowerCase();
    const filtered = state.catalog.filter(item => {
      if (q) return item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
      return item.category === state.currentCat;
    });

    let html = `
      <div style="display:flex;gap:8px;margin-bottom:10px;">
        <button type="button" class="btn-secondary" style="width:auto;padding:8px 12px;" onclick="window.handleCatalogNavClick()">← Категории</button>
        <input type="search" class="search-box" style="margin-bottom:0;" placeholder="🔍 Поиск..." value="${esc(state.searchQuery)}" oninput="window.onCatalogSearch(this.value)">
      </div>
    `;

    if (typeof window.renderSpecialForCategory === "function" && state.currentCat) {
      html += window.renderSpecialForCategory(state.currentCat);
    }

    if (filtered.length === 0) {
      html += `<div class="empty-state">По вашему запросу ничего не найдено</div>`;
    } else {
      html += filtered.map(item => {
        const inCart = state.cart.find(c => c.id === item.id);
        const savedQty = inCart ? inCart.qty : 1;
        return `
          <div class="item-card">
            <div>
              <div class="item-name">${esc(item.name)}</div>
              <div class="item-meta">${esc(item.category)} • Ед.: ${esc(item.unit)}</div>
              ${renderSuppliersHtmlForItem(item)}
            </div>
            <div class="item-controls">
              <div class="qty-box">
                <button type="button" class="qty-btn" onclick="window.stepItemQty('${esc(item.id)}', -1)">−</button>
                <input type="number" class="qty-input" id="qty_${esc(item.id)}" value="${savedQty}" min="1">
                <button type="button" class="qty-btn" onclick="window.stepItemQty('${esc(item.id)}', 1)">+</button>
              </div>
              <button type="button" class="add-btn ${inCart ? "in-cart" : ""}" onclick="window.addItemToCart('${esc(item.id)}')">
                ${inCart ? `✓ В корзине (${inCart.qty})` : "＋ В корзину"}
              </button>
            </div>
          </div>
        `;
      }).join("");
    }
    container.innerHTML = html;
  }

  function onCatalogSearch(val) {
    state.searchQuery = val;
    renderCatalog();
  }

  function openCategory(cat) {
    state.currentCat = cat;
    state.searchQuery = "";
    renderCatalog();
  }

  function stepItemQty(id, delta) {
    const inp = document.getElementById("qty_" + id);
    if (!inp) return;
    const next = Math.max(1, (parseInt(inp.value, 10) || 1) + delta);
    inp.value = next;
  }

  function addItemToCart(id) {
    const item = state.catalog.find(i => i.id === id);
    if (!item) return;
    const inp = document.getElementById("qty_" + id);
    const qty = Math.max(1, parseInt(inp ? inp.value : "1", 10) || 1);
    const existing = state.cart.find(c => c.id === id);
    if (existing) {
      existing.qty = qty;
    } else {
      state.cart.push({
        id: item.id,
        name: item.name,
        category: item.category,
        unit: item.unit,
        qty,
        deliveryDate: state.deliveryDate || getTodayStr()
      });
    }
    saveStorage();
    updateTopBar();
    renderCatalog();
    showToast(`Добавлено: ${item.name} (${qty} ${item.unit})`);
  }

  function addCustomItemToCart(customItem) {
    state.cart.push({
      id: "CUSTOM-" + Date.now(),
      name: customItem.name,
      category: customItem.category || "Спецзаказ",
      unit: customItem.unit || "шт.",
      qty: customItem.qty || 1,
      deliveryDate: customItem.deliveryDate || state.deliveryDate || getTodayStr()
    });
    saveStorage();
    updateTopBar();
    showToast("Добавлено в корзину");
  }

  function setGlobalDeliveryDate(dateStr) {
    state.deliveryDate = dateStr;
    state.cart.forEach(c => { c.deliveryDate = dateStr; });
    saveStorage();
    renderCart();
  }

  function setCartItemDate(idx, dateStr) {
    if (state.cart[idx]) {
      state.cart[idx].deliveryDate = dateStr;
      saveStorage();
      renderCart();
    }
  }

  function removeCartItem(idx) {
    state.cart.splice(idx, 1);
    saveStorage();
    updateTopBar();
    renderCart();
  }

  function renderCart() {
    const box = document.getElementById("cartContent");
    if (!box) return;
    if (state.cart.length === 0) {
      box.innerHTML = `<div class="empty-state">🛒 Корзина пуста. Добавьте материалы из каталога.</div>`;
      return;
    }
    const today = getTodayStr();
    const tomorrow = getTomorrowStr();
    const activeObj = state.objects.find(o => o.id === state.activeObjId);

    let html = `
      <div class="card-box">
        <div style="font-size:13px;font-weight:800;margin-bottom:6px;">🏗️ Объект: ${activeObj ? esc(activeObj.name) : '<span style="color:#fbbf24;">Не выбран!</span>'}</div>
        <div style="font-size:12px;color:#94a3b8;margin-bottom:6px;">📅 Общая дата поставки:</div>
        <div class="date-chip-row">
          <button type="button" class="date-chip ${state.deliveryDate === today ? "active" : ""}" onclick="window.setGlobalDeliveryDate('${today}')">Сегодня</button>
          <button type="button" class="date-chip ${state.deliveryDate === tomorrow ? "active" : ""}" onclick="window.setGlobalDeliveryDate('${tomorrow}')">Завтра</button>
          <input type="date" value="${esc(state.deliveryDate)}" onchange="window.setGlobalDeliveryDate(this.value)" style="background:#0b1120;border:1px solid #26334d;color:#f1f5f9;border-radius:8px;padding:4px 8px;font-size:14px;">
        </div>
      </div>
    `;

    state.cart.forEach((c, idx) => {
      html += `
        <div class="cart-row">
          <div class="cart-row-top">
            <div>
              <div class="cart-row-title">${esc(c.name)}</div>
              <div class="cart-row-sub">Количество: <strong>${c.qty} ${esc(c.unit)}</strong></div>
            </div>
            <button type="button" class="del-btn" onclick="window.removeCartItem(${idx})">✕</button>
          </div>
          <div class="cart-date-row">
            <span style="font-size:11px;color:#94a3b8;">Поставка:</span>
            <button type="button" class="date-chip ${c.deliveryDate === today ? "active" : ""}" style="padding:4px 8px;font-size:11px;" onclick="window.setCartItemDate(${idx}, '${today}')">Сегодня</button>
            <button type="button" class="date-chip ${c.deliveryDate === tomorrow ? "active" : ""}" style="padding:4px 8px;font-size:11px;" onclick="window.setCartItemDate(${idx}, '${tomorrow}')">Завтра</button>
            <input type="date" value="${esc(c.deliveryDate)}" onchange="window.setCartItemDate(${idx}, this.value)" style="background:#0b1120;border:1px solid #26334d;color:#f1f5f9;border-radius:7px;padding:3px 6px;font-size:13px;">
          </div>
        </div>
      `;
    });

    html += `
      <div class="field">
        <label>Комментарий к заявке (необязательно):</label>
        <input type="text" id="cartOrderNote" placeholder="Например: звонить за час до приезда">
      </div>
      <button type="button" class="btn-primary" onclick="window.submitCartOrder()">🚀 Отправить заявку</button>
    `;
    box.innerHTML = html;
  }

  async function sendOrderPayload(orderObj) {
    state.orders.unshift(orderObj);
    saveStorage();
    if (state.urls.webhook && state.urls.webhook.startsWith("http")) {
      try {
        await fetch(state.urls.webhook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ event: "new_order", ...orderObj })
        });
      } catch (e) {}
    }
  }

  async function submitCartOrder() {
    const activeObj = state.objects.find(o => o.id === state.activeObjId);
    if (!activeObj) {
      showToast("⚠️ Сначала выберите объект!");
      switchTab("objects");
      return;
    }
    if (state.cart.length === 0) return;

    const noteEl = document.getElementById("cartOrderNote");
    const note = noteEl ? noteEl.value.trim() : "";
    const itemsText = state.cart.map((c, i) => `${i + 1}. ${c.name} — ${c.qty} ${c.unit} (на ${fmtDate(c.deliveryDate)})`).join("\n");

    const orderObj = {
      id: "ORD-" + Date.now().toString().slice(-6),
      createdAt: new Date().toLocaleString("ru-RU"),
      objectId: activeObj.id,
      objectName: activeObj.name,
      foreman: activeObj.foreman || "Ответственный",
      deliveryDate: state.deliveryDate || getTodayStr(),
      items: [...state.cart],
      itemsText,
      note,
      status: "Новая"
    };

    await sendOrderPayload(orderObj);
    state.cart = [];
    saveStorage();
    updateTopBar();
    showToast("✅ Заявка отправлена!");
    renderCart();
  }

  function setOrderFilter(st) {
    state.orderStatusFilter = st;
    renderOrders();
  }

  function updateOrderStatus(orderId, newStatus) {
    const ord = state.orders.find(o => o.id === orderId);
    if (!ord) return;
    ord.status = newStatus;
    saveStorage();
    renderOrders();
    showToast(`Статус заявки: ${newStatus}`);
  }

  function copyOrderForSupplier(orderId) {
    const ord = state.orders.find(o => o.id === orderId);
    if (!ord) return;
    const text = `Заявка ${ord.id}\nОбъект: ${ord.objectName}\nПоставка: ${fmtDate(ord.deliveryDate)}\n\n${ord.itemsText}`;
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
    if (ord.status === "Новая") {
      ord.status = "В работе";
      saveStorage();
      renderOrders();
    }
    showToast("📋 Скопировано! Заявка переведена в «В работе»");
  }

  function renderOrders() {
    const box = document.getElementById("ordersContent");
    if (!box) return;

    const isSupplyOrDir = state.role === "supply" || state.role === "director";
    let html = "";
    if (isSupplyOrDir) {
      const f = state.orderStatusFilter;
      html += `
        <div class="pill-row" id="orderStatusFilters">
          <button type="button" class="pill ${f === "all" ? "active" : ""}" onclick="window.setOrderFilter('all')">Все (${state.orders.length})</button>
          <button type="button" class="pill ${f === "Новая" ? "active" : ""}" onclick="window.setOrderFilter('Новая')">🆕 Новые</button>
          <button type="button" class="pill ${f === "В работе" ? "active" : ""}" onclick="window.setOrderFilter('В работе')">🚚 В работе</button>
          <button type="button" class="pill ${f === "Доставлено" ? "active" : ""}" onclick="window.setOrderFilter('Доставлено')">✅ Доставлено</button>
        </div>
      `;
    }

    const filtered = state.orders.filter(o => {
      if (!isSupplyOrDir || state.orderStatusFilter === "all") return true;
      return (o.status || "Новая") === state.orderStatusFilter;
    });

    if (filtered.length === 0) {
      html += `<div class="empty-state">Заявок пока нет</div>`;
      box.innerHTML = html;
      return;
    }

    html += filtered.map(ord => {
      const st = ord.status || "Новая";
      return `
        <div class="card-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:14px;">🏗️ ${esc(ord.objectName)}</strong>
            <span style="font-size:11px;padding:3px 8px;border-radius:999px;background:#1e293b;color:#fdba74;font-weight:700;">${esc(st)}</span>
          </div>
          <div style="font-size:12px;color:#94a3b8;margin-bottom:6px;">📅 Поставка: ${esc(fmtDate(ord.deliveryDate))} • 👷 ${esc(ord.foreman)}</div>
          <div style="font-size:13px;white-space:pre-line;background:#0b1120;padding:8px 10px;border-radius:9px;margin-bottom:8px;">${esc(ord.itemsText)}</div>
          ${isSupplyOrDir ? `
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn-secondary" style="flex:1;padding:8px;font-size:12px;" onclick="window.copyOrderForSupplier('${esc(ord.id)}')">📋 Запрос поставщику</button>
              ${st !== "Доставлено" ? `<button type="button" class="btn-primary" style="flex:1;padding:8px;font-size:12px;" onclick="window.updateOrderStatus('${esc(ord.id)}', 'Доставлено')">✅ Закрыть (Доставлено)</button>` : ""}
            </div>
          ` : ""}
        </div>
      `;
    }).join("");

    box.innerHTML = html;
  }

  function renderSuppliers() {
    const box = document.getElementById("suppliersContent");
    if (!box) return;
    const q = state.supplierSearch.toLowerCase();
    const list = state.suppliers.filter(s =>
      !q || s.company.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || s.manager.toLowerCase().includes(q)
    );

    let html = `<input type="search" class="search-box" placeholder="🔍 Поиск компании, категории или менеджера..." value="${esc(state.supplierSearch)}" oninput="window.onSupplierSearch(this.value)">`;
    if (list.length === 0) {
      html += `<div class="empty-state">Список поставщиков пуст. Добавьте CSV-ссылку в настройках ⚙️.</div>`;
      box.innerHTML = html;
      return;
    }

    html += list.map(sup => {
      const cleanPhone = String(sup.phone || "").replace(/[^+\d]/g, "");
      const tgLink = sup.telegram ? (sup.telegram.startsWith("http") ? sup.telegram : `https://t.me/${sup.telegram.replace(/^@/, "")}`) : "";
      const viberLink = sup.viber || cleanPhone ? `viber://chat?number=%2B${(sup.viber || cleanPhone).replace(/^\+/, "")}` : "";
      return `
        <div class="card-box">
          <div style="font-size:15px;font-weight:800;">🏢 ${esc(sup.company)}</div>
          ${sup.category ? `<div style="font-size:12px;color:#fdba74;margin-top:3px;">📦 ${esc(sup.category)}</div>` : ""}
          ${sup.manager ? `<div style="font-size:13px;color:#cbd5e1;margin-top:4px;">👤 Менеджер: <strong>${esc(sup.manager)}</strong></div>` : ""}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            ${cleanPhone ? `<a href="tel:${cleanPhone}" class="btn-secondary" style="width:auto;padding:7px 12px;font-size:12px;text-decoration:none;">📞 ${esc(sup.phone)}</a>` : ""}
            ${tgLink ? `<a href="${tgLink}" target="_blank" class="btn-secondary" style="width:auto;padding:7px 12px;font-size:12px;text-decoration:none;border-color:#38bdf8;color:#7dd3fc;">✈️ Telegram</a>` : ""}
            ${viberLink ? `<a href="${viberLink}" class="btn-secondary" style="width:auto;padding:7px 12px;font-size:12px;text-decoration:none;border-color:#a855f7;color:#d8b4fe;">💬 Viber</a>` : ""}
          </div>
        </div>
      `;
    }).join("");
    box.innerHTML = html;
  }

  function onSupplierSearch(val) {
    state.supplierSearch = val;
    renderSuppliers();
  }

  function renderArchive() {
    const box = document.getElementById("archiveContent");
    if (!box) return;
    if (state.archivedObjects.length === 0) {
      box.innerHTML = `<div class="empty-state">Архив объектов пуст</div>`;
      return;
    }
    box.innerHTML = state.archivedObjects.map(o => `
      <div class="card-box">
        <div style="font-weight:800;">📦 ${esc(o.name)}</div>
        <div style="font-size:12px;color:#94a3b8;margin-top:4px;">Ответственный: ${esc(o.foreman)}</div>
      </div>
    `).join("");
  }

  function openSettingsModal() {
    const map = {
      cfgCatalogUrl: state.urls.catalog,
      cfgObjectsUrl: state.urls.objects,
      cfgOrdersUrl: state.urls.orders,
      cfgSuppliersUrl: state.urls.suppliers,
      cfgWebhookUrl: state.urls.webhook,
      cfgPinSupply: state.pins.supply,
      cfgPinDirector: state.pins.director
    };
    Object.entries(map).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.value = val || "";
    });
    openModal("settingsModal");
  }

  function saveSettings() {
    const getV = id => (document.getElementById(id)?.value || "").trim();
    if (document.getElementById("cfgCatalogUrl")) state.urls.catalog = getV("cfgCatalogUrl");
    if (document.getElementById("cfgObjectsUrl")) state.urls.objects = getV("cfgObjectsUrl");
    if (document.getElementById("cfgOrdersUrl")) state.urls.orders = getV("cfgOrdersUrl");
    if (document.getElementById("cfgSuppliersUrl")) state.urls.suppliers = getV("cfgSuppliersUrl");
    if (document.getElementById("cfgWebhookUrl")) state.urls.webhook = getV("cfgWebhookUrl");
    if (getV("cfgPinSupply")) state.pins.supply = getV("cfgPinSupply");
    if (getV("cfgPinDirector")) state.pins.director = getV("cfgPinDirector");
    saveStorage();
    closeModal("settingsModal");
    showToast("Настройки сохранены");
    syncAllData(false);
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

  Object.assign(window, {
    state,
    syncAllData,
    openRoleModal,
    selectRoleAttempt,
    confirmRolePin,
    switchTab,
    handleCatalogNavClick,
    goHome,
    closeModalOnBg,
    openModal,
    closeModal,
    openNewObjModal,
    createNewObject,
    openObjectDetail,
    selectObjectForWork,
    archiveObject,
    onCatalogSearch,
    openCategory,
    stepItemQty,
    addItemToCart,
    addCustomItemToCart,
    setGlobalDeliveryDate,
    setCartItemDate,
    removeCartItem,
    submitCartOrder,
    sendOrderPayload,
    setOrderFilter,
    updateOrderStatus,
    copyOrderForSupplier,
    onSupplierSearch,
    openSettingsModal,
    saveSettings
  });

  function init() {
    loadStorage();
    renderAll();
    syncAllData(true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
