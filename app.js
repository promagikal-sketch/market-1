/* СтройМаркет — app.js (v9, автозагрузка supply.js без изменения index.html) */
(function () {
  var DEFAULT_CATALOG_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ249v2J8-1C1pM3V9lK2wN1J_s_X39A5_m1q9R1w0t3Y4u6I8o0P2a4S6d8F0g2H4j6K8l0Z2x4C6v8B0n2M/pub?gid=2096435079&single=true&output=csv";
  var DEFAULT_OBJECTS_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ249v2J8-1C1pM3V9lK2wN1J_s_X39A5_m1q9R1w0t3Y4u6I8o0P2a4S6d8F0g2H4j6K8l0Z2x4C6v8B0n2M/pub?gid=101116422&single=true&output=csv";
  var DEFAULT_WEBHOOK_URL = "";

  var STORAGE_KEYS = {
    catalogUrl: "sm_catalog_url",
    objectsUrl: "sm_objects_url",
    ordersUrl: "sm_orders_url",
    suppliersUrl: "sm_suppliers_url",
    webhookUrl: "sm_webhook_url",
    objects: "sm_objects_cache",
    orders: "sm_orders_cache",
    cart: "sm_cart_items",
    activeObjId: "sm_active_object_id",
    role: "sm_user_role",
    pinSupply: "sm_pin_supply",
    pinDirector: "sm_pin_director"
  };

  var CAT_STYLES = {
    "01": { icon: "🏠", bg: "rgba(239, 68, 68, 0.12)", border: "rgba(239, 68, 68, 0.35)", accent: "#f87171" },
    "02": { icon: "🧱", bg: "rgba(249, 115, 22, 0.12)", border: "rgba(249, 115, 22, 0.35)", accent: "#fb923c" },
    "03": { icon: "🪣", bg: "rgba(245, 158, 11, 0.12)", border: "rgba(245, 158, 11, 0.35)", accent: "#fbbf24" },
    "04": { icon: "🧶", bg: "rgba(234, 179, 8, 0.12)", border: "rgba(234, 179, 8, 0.35)", accent: "#facc15" },
    "05": { icon: "🪵", bg: "rgba(180, 83, 9, 0.16)", border: "rgba(217, 119, 6, 0.4)", accent: "#f59e0b" },
    "06": { icon: "🔩", bg: "rgba(100, 116, 139, 0.18)", border: "rgba(148, 163, 184, 0.4)", accent: "#cbd5e1" },
    "07": { icon: "⚡", bg: "rgba(59, 130, 246, 0.14)", border: "rgba(59, 130, 246, 0.38)", accent: "#60a5fa" },
    "08": { icon: "🚰", bg: "rgba(6, 182, 212, 0.14)", border: "rgba(6, 182, 212, 0.38)", accent: "#22d3ee" },
    "09": { icon: "🌀", bg: "rgba(20, 184, 166, 0.14)", border: "rgba(20, 184, 166, 0.38)", accent: "#2dd4bf" },
    "10": { icon: "🎨", bg: "rgba(168, 85, 247, 0.14)", border: "rgba(168, 85, 247, 0.38)", accent: "#c084fc" },
    "11": { icon: "📐", bg: "rgba(236, 72, 153, 0.14)", border: "rgba(236, 72, 153, 0.38)", accent: "#f472b6" },
    "12": { icon: "🚪", bg: "rgba(139, 92, 246, 0.15)", border: "rgba(139, 92, 246, 0.4)", accent: "#a78bfa" },
    "13": { icon: "🪟", bg: "rgba(14, 165, 233, 0.14)", border: "rgba(14, 165, 233, 0.38)", accent: "#38bdf8" },
    "14": { icon: "🛠️", bg: "rgba(34, 197, 94, 0.14)", border: "rgba(34, 197, 94, 0.38)", accent: "#4ade80" },
    "15": { icon: "⚙️", bg: "rgba(16, 185, 129, 0.14)", border: "rgba(16, 185, 129, 0.38)", accent: "#34d399" },
    "16": { icon: "🦺", bg: "rgba(132, 204, 22, 0.14)", border: "rgba(132, 204, 22, 0.38)", accent: "#a3e635" },
    "99": { icon: "🏗️", bg: "rgba(249, 115, 22, 0.16)", border: "rgba(249, 115, 22, 0.45)", accent: "#fb923c" }
  };

  window.SM_STATE = {
    catalog: [],
    objects: [],
    orders: [],
    suppliers: [],
    cart: [],
    activeObjectId: "",
    role: "worker",
    pendingRole: "",
    selectedCategory: "",
    selectedSubcategory: "",
    searchQuery: "",
    orderStatusFilter: "all",
    supplierSearch: "",
    qtyDrafts: {},
    globalDeliveryDate: "",
    selectedObjectCardId: ""
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function escHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function todayIso(offsetDays) {
    var d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function formatDateRu(iso) {
    if (!iso) return "Не указана";
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      var p = iso.split("-");
      return p[2] + "." + p[1] + "." + p[0];
    }
    return iso;
  }

  function showToast(msg) {
    var el = byId("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(function () {
      el.classList.remove("show");
    }, 2600);
  }

  function parseCsv(text) {
    var rows = [];
    var row = [];
    var cell = "";
    var inQuotes = false;
    var s = String(text || "").replace(/^\uFEFF/, "");
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      var next = s[i + 1];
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
    return rows.filter(function (r) {
      return r.some(function (c) { return c !== ""; });
    });
  }

  function loadLocalState() {
    try {
      SM_STATE.objects = JSON.parse(localStorage.getItem(STORAGE_KEYS.objects) || "[]");
      SM_STATE.orders = JSON.parse(localStorage.getItem(STORAGE_KEYS.orders) || "[]");
      SM_STATE.cart = JSON.parse(localStorage.getItem(STORAGE_KEYS.cart) || "[]");
      SM_STATE.activeObjectId = localStorage.getItem(STORAGE_KEYS.activeObjId) || "";
      SM_STATE.role = localStorage.getItem(STORAGE_KEYS.role) || "worker";
      if (SM_STATE.role !== "worker" && SM_STATE.role !== "supply" && SM_STATE.role !== "director") {
        SM_STATE.role = "worker";
      }
    } catch (e) {
      SM_STATE.objects = [];
      SM_STATE.orders = [];
      SM_STATE.cart = [];
    }
    SM_STATE.globalDeliveryDate = todayIso(1);
  }

  function saveObjectsLocal() {
    localStorage.setItem(STORAGE_KEYS.objects, JSON.stringify(SM_STATE.objects));
  }

  function saveOrdersLocal() {
    localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(SM_STATE.orders));
  }

  function saveCartLocal() {
    localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(SM_STATE.cart));
    updateCartBadge();
  }

  function getActiveObject() {
    if (!SM_STATE.activeObjectId) return null;
    return SM_STATE.objects.find(function (o) {
      return o.id === SM_STATE.activeObjectId && o.status !== "archive";
    }) || null;
  }

  function getUrls() {
    return {
      catalog: localStorage.getItem(STORAGE_KEYS.catalogUrl) || DEFAULT_CATALOG_URL,
      objects: localStorage.getItem(STORAGE_KEYS.objectsUrl) || DEFAULT_OBJECTS_URL,
      orders: localStorage.getItem(STORAGE_KEYS.ordersUrl) || "",
      suppliers: localStorage.getItem(STORAGE_KEYS.suppliersUrl) || "",
      webhook: localStorage.getItem(STORAGE_KEYS.webhookUrl) || DEFAULT_WEBHOOK_URL
    };
  }

  function syncAllData(forceToast) {
    var urls = getUrls();
    var pill = byId("syncStatusPill");
    if (pill) pill.textContent = "⏳ Синхронизация...";

    var tasks = [];

    if (urls.catalog) {
      tasks.push(
        fetch(urls.catalog + "&_t=" + Date.now())
          .then(function (r) { return r.text(); })
          .then(function (txt) {
            var rows = parseCsv(txt);
            if (rows.length > 1) {
              var items = [];
              for (var i = 1; i < rows.length; i++) {
                var r = rows[i];
                if (!r[3] && !r[1]) continue;
                var id = r[0] || ("PRD-" + i);
                var cat = r[1] || "16. Хозтовары и СИЗ";
                var sub = r[2] || "Общее";
                var name = r[3] || r[2] || r[1];
                var unit = r[4] || "шт.";
                var supplier = r[5] || "";
                var price = r[6] || "";
                items.push({ id: id, category: cat, subcategory: sub, name: name, unit: unit, supplier: supplier, price: price });
              }
              if (items.length > 0) SM_STATE.catalog = items;
            }
          })
          .catch(function () {})
      );
    }

    if (urls.objects) {
      tasks.push(
        fetch(urls.objects + "&_t=" + Date.now())
          .then(function (r) { return r.text(); })
          .then(function (txt) {
            var rows = parseCsv(txt);
            if (rows.length >= 1) {
              var remoteList = [];
              var startIdx = (rows[0][0] || "").toLowerCase().indexOf("id") !== -1 ? 1 : 0;
              for (var i = startIdx; i < rows.length; i++) {
                var r = rows[i];
                var name = r[1] || r[0];
                if (!name) continue;
                var id = r[0] && r[1] ? r[0] : ("OBJ-" + i);
                var foreman = r[2] || "";
                var statusRaw = (r[3] || "").toLowerCase();
                var status = statusRaw.indexOf("архив") !== -1 || statusRaw === "archive" ? "archive" : "active";
                remoteList.push({ id: id, name: name, foreman: foreman, status: status });
              }
              var now = Date.now();
              var recentLocal = SM_STATE.objects.filter(function (o) {
                return o.createdAt && (now - o.createdAt < 300000) && !remoteList.some(function (rem) {
                  return rem.id === o.id || rem.name.toLowerCase() === o.name.toLowerCase();
                });
              });
              SM_STATE.objects = remoteList.concat(recentLocal);
              if (SM_STATE.activeObjectId && !SM_STATE.objects.some(function (o) { return o.id === SM_STATE.activeObjectId && o.status !== "archive"; })) {
                SM_STATE.activeObjectId = "";
                localStorage.removeItem(STORAGE_KEYS.activeObjId);
              }
              saveObjectsLocal();
            }
          })
          .catch(function () {})
      );
    }

    if (urls.orders) {
      tasks.push(
        fetch(urls.orders + "&_t=" + Date.now())
          .then(function (r) { return r.text(); })
          .then(function (txt) {
            var rows = parseCsv(txt);
            if (rows.length > 1) {
              var remoteOrders = [];
              for (var i = 1; i < rows.length; i++) {
                var r = rows[i];
                if (!r[0] && !r[3]) continue;
                remoteOrders.push({
                  orderId: r[0] || ("ORD-R-" + i),
                  createdAt: r[1] || "",
                  objectId: r[2] || "",
                  objectName: r[3] || "Объект",
                  foreman: r[4] || "",
                  deliveryDate: r[5] || "",
                  itemsText: r[6] || "",
                  note: r[7] || "",
                  status: normalizeOrderStatus(r[8] || "new")
                });
              }
              var merged = remoteOrders.slice();
              SM_STATE.orders.forEach(function (loc) {
                if (!merged.some(function (m) { return m.orderId === loc.orderId; })) {
                  merged.unshift(loc);
                }
              });
              SM_STATE.orders = merged;
              saveOrdersLocal();
            }
          })
          .catch(function () {})
      );
    }

    if (urls.suppliers) {
      tasks.push(
        fetch(urls.suppliers + "&_t=" + Date.now())
          .then(function (r) { return r.text(); })
          .then(function (txt) {
            var rows = parseCsv(txt);
            if (rows.length > 1) {
              var list = [];
              for (var i = 1; i < rows.length; i++) {
                var r = rows[i];
                if (!r[0] && !r[1]) continue;
                list.push({
                  category: r[0] || "",
                  company: r[1] || r[0] || "Поставщик",
                  manager: r[2] || "",
                  phone: r[3] || "",
                  telegram: r[4] || "",
                  viber: r[5] || "",
                  note: r[6] || ""
                });
              }
              SM_STATE.suppliers = list;
            }
          })
          .catch(function () {})
      );
    }

    Promise.all(tasks).then(function () {
      if (pill) {
        pill.textContent = "✅ " + SM_STATE.catalog.length + " поз.";
        pill.classList.remove("warn");
      }
      renderAll();
      if (forceToast) showToast("База обновлена (" + SM_STATE.catalog.length + " поз.)");
    });
  }

  function normalizeOrderStatus(raw) {
    var s = String(raw || "").toLowerCase();
    if (s.indexOf("достав") !== -1 || s === "done" || s === "closed") return "done";
    if (s.indexOf("работ") !== -1 || s === "work" || s === "in_progress") return "work";
    return "new";
  }

  function updateTopBar() {
    var activeObj = getActiveObject();
    var statusEl = byId("activeObjectStatus") || byId("statusText");
    var actionBtn = byId("statusActionBtn");

    if (statusEl) {
      if (activeObj) {
        statusEl.textContent = "🏗️ " + activeObj.name + (activeObj.foreman ? " (" + activeObj.foreman + ")" : "");
        statusEl.className = "status-text active-obj";
      } else {
        statusEl.textContent = "⚠️ Объект не выбран (режим просмотра)";
        statusEl.className = "status-text browse";
      }
    }
    if (actionBtn) {
      actionBtn.textContent = activeObj ? "Сменить" : "Выбрать";
    }

    var roleBtn = byId("roleSwitcherBtn");
    if (roleBtn) {
      if (SM_STATE.role === "supply") roleBtn.textContent = "🚚 Снабженец ▾";
      else if (SM_STATE.role === "director") roleBtn.textContent = "👔 Директор ▾";
      else roleBtn.textContent = "👷 Ответственный ▾";
    }

    var createObjWrap = byId("createObjBtnWrap");
    if (createObjWrap) {
      createObjWrap.style.display = SM_STATE.role === "supply" ? "none" : "block";
    }

    if (typeof window.applySupplyRoleUI === "function") {
      window.applySupplyRoleUI();
    }
  }

  function updateCartBadge() {
    var badge = byId("cartBadge");
    if (!badge) return;
    var count = SM_STATE.cart.length;
    badge.textContent = String(count);
    badge.style.display = count > 0 ? "flex" : "none";
  }

  function switchTab(tabName) {
    var sections = document.querySelectorAll(".section");
    sections.forEach(function (sec) {
      sec.classList.remove("active");
    });
    var navBtns = document.querySelectorAll(".nav-btn");
    navBtns.forEach(function (btn) {
      btn.classList.remove("active");
      if (btn.getAttribute("data-tab") === tabName) {
        btn.classList.add("active");
      }
    });

    var target = byId("sec-" + tabName) || byId(tabName);
    if (target) target.classList.add("active");

    if (tabName === "objects") renderObjects();
    else if (tabName === "catalog") renderCatalog();
    else if (tabName === "cart") renderCart();
    else if (tabName === "orders") renderOrders();
    else if (tabName === "suppliers") renderSuppliers();
    else if (tabName === "archive") renderArchive();
  }

  function goHome() {
    if (SM_STATE.role === "supply") {
      switchTab("orders");
    } else {
      switchTab("objects");
    }
  }

  function handleCatalogNavClick() {
    SM_STATE.selectedCategory = "";
    SM_STATE.selectedSubcategory = "";
    SM_STATE.searchQuery = "";
    var sInput = byId("catalogSearchInput");
    if (sInput) sInput.value = "";
    switchTab("catalog");
  }

  function renderObjects() {
    var listEl = byId("objectsList");
    if (!listEl) return;
    var active = SM_STATE.objects.filter(function (o) { return o.status !== "archive"; });
    if (active.length === 0) {
      listEl.innerHTML = '<div class="empty-state">Активных объектов пока нет. Нажмите «＋ Создать новый объект» выше.</div>';
      return;
    }
    listEl.innerHTML = active.map(function (obj) {
      var isSel = obj.id === SM_STATE.activeObjectId;
      var orderCount = SM_STATE.orders.filter(function (ord) {
        return ord.objectId === obj.id || ord.objectName === obj.name;
      }).length;
      return (
        '<div class="obj-card ' + (isSel ? "selected" : "") + '" onclick="openObjectDetails(\'' + escHtml(obj.id) + '\')">' +
          '<div class="obj-card-top">' +
            '<div>' +
              '<div class="obj-name">' + escHtml(obj.name) + '</div>' +
              '<div class="obj-foreman">👷 Ответственный: ' + escHtml(obj.foreman || "Не указан") + ' · 📋 Заявок: ' + orderCount + '</div>' +
            '</div>' +
            (isSel ? '<span class="obj-badge-active">✓ Активен</span>' : '') +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  function openObjectDetails(objId) {
    var obj = SM_STATE.objects.find(function (o) { return o.id === objId; });
    if (!obj) return;
    SM_STATE.selectedObjectCardId = obj.id;

    var titleEl = byId("objDetailTitle");
    var bodyEl = byId("objDetailBody");
    if (titleEl) titleEl.textContent = obj.name;

    var objOrders = SM_STATE.orders.filter(function (ord) {
      return ord.objectId === obj.id || ord.objectName === obj.name;
    });

    var histHtml = "";
    if (objOrders.length === 0) {
      histHtml = '<div class="empty-state" style="padding:18px;">На этот объект ещё не отправляли заявки.</div>';
    } else {
      histHtml = objOrders.map(function (ord) {
        return (
          '<div class="hist-card">' +
            '<div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-bottom:4px;">' +
              '<span>' + escHtml(ord.orderId) + '</span>' +
              '<span>Поставка: ' + escHtml(formatDateRu(ord.deliveryDate)) + '</span>' +
            '</div>' +
            '<div style="font-size:13px;font-weight:700;white-space:pre-line;">' + escHtml(ord.itemsText) + '</div>' +
          '</div>'
        );
      }).join("");
    }

    var archiveBtnHtml = SM_STATE.role === "director"
      ? '<button class="btn-danger-outline" style="margin-top:10px;" onclick="archiveSelectedObject()">📦 Закрыть объект и отправить в архив</button>'
      : "";

    if (bodyEl) {
      bodyEl.innerHTML =
        '<div class="card-box" style="margin-bottom:12px;">' +
          '<div style="font-size:13px;color:var(--muted);">Ответственный на объекте</div>' +
          '<div style="font-size:15px;font-weight:800;margin-top:2px;">👷 ' + escHtml(obj.foreman || "Не указан") + '</div>' +
        '</div>' +
        '<button class="btn-primary" onclick="selectObjectForPurchase(\'' + escHtml(obj.id) + '\')">🧱 Выбрать объект для закупки</button>' +
        archiveBtnHtml +
        '<div style="font-size:14px;font-weight:800;margin:16px 0 8px;">📋 Уже заказано на объект (' + objOrders.length + ')</div>' +
        histHtml;
    }

    var modal = byId("objDetailModal");
    if (modal) modal.classList.add("open");
  }

  function selectObjectForPurchase(objId) {
    SM_STATE.activeObjectId = objId;
    localStorage.setItem(STORAGE_KEYS.activeObjId, objId);
    closeModal("objDetailModal");
    updateTopBar();
    SM_STATE.selectedCategory = "";
    SM_STATE.selectedSubcategory = "";
    SM_STATE.searchQuery = "";
    switchTab("catalog");
    showToast("Объект выбран — открыт каталог");
  }

  function archiveSelectedObject() {
    var obj = SM_STATE.objects.find(function (o) { return o.id === SM_STATE.selectedObjectCardId; });
    if (!obj) return;
    obj.status = "archive";
    if (SM_STATE.activeObjectId === obj.id) {
      SM_STATE.activeObjectId = "";
      localStorage.removeItem(STORAGE_KEYS.activeObjId);
    }
    saveObjectsLocal();
    sendWebhook({ event: "archive_object", objectId: obj.id, objectName: obj.name, status: "Архив" });
    closeModal("objDetailModal");
    updateTopBar();
    renderObjects();
    showToast("Объект отправлен в архив");
  }

  function openNewObjModal() {
    var n = byId("newObjName");
    var f = byId("newObjForeman");
    if (n) n.value = "";
    if (f) f.value = "";
    var modal = byId("newObjModal");
    if (modal) modal.classList.add("open");
  }

  function saveNewObject(goToCatalog) {
    var nameEl = byId("newObjName");
    var foremanEl = byId("newObjForeman");
    var name = nameEl ? nameEl.value.trim() : "";
    var foreman = foremanEl ? foremanEl.value.trim() : "";
    if (!name) {
      showToast("Введите название или адрес объекта");
      return;
    }
    var newObj = {
      id: "OBJ-" + Date.now().toString().slice(-6),
      name: name,
      foreman: foreman,
      status: "active",
      createdAt: Date.now()
    };
    SM_STATE.objects.unshift(newObj);
    SM_STATE.activeObjectId = newObj.id;
    saveObjectsLocal();
    localStorage.setItem(STORAGE_KEYS.activeObjId, newObj.id);
    sendWebhook({
      event: "new_object",
      objectId: newObj.id,
      objectName: newObj.name,
      foreman: newObj.foreman,
      status: "Активный"
    });
    closeModal("newObjModal");
    updateTopBar();
    if (goToCatalog) {
      SM_STATE.selectedCategory = "";
      SM_STATE.selectedSubcategory = "";
      SM_STATE.searchQuery = "";
      switchTab("catalog");
      showToast("Объект создан — выберите категорию");
    } else {
      renderObjects();
      showToast("Объект добавлен");
    }
  }

  function renderCatalog() {
    var container = byId("catalogContent");
    if (!container) return;

    var q = (SM_STATE.searchQuery || "").toLowerCase().trim();
    if (q) {
      var found = SM_STATE.catalog.filter(function (it) {
        return it.name.toLowerCase().indexOf(q) !== -1 || it.category.toLowerCase().indexOf(q) !== -1;
      });
      container.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
          '<span style="font-size:13px;color:var(--muted);">Найдено позиций: ' + found.length + '</span>' +
          '<button class="pill" onclick="clearCatalogSearch()">✕ Сбросить поиск</button>' +
        '</div>' +
        renderItemsListHtml(found);
      return;
    }

    if (!SM_STATE.selectedCategory) {
      var catMap = {};
      SM_STATE.catalog.forEach(function (it) {
        var c = it.category || "16. Хозтовары и СИЗ";
        catMap[c] = (catMap[c] || 0) + 1;
      });
      var cats = Object.keys(catMap).sort();
      if (cats.indexOf("99. Спецтехника и услуги") === -1) {
        cats.push("99. Спецтехника и услуги");
        catMap["99. Спецтехника и услуги"] = 1;
      }

      container.innerHTML =
        '<div class="cat-grid">' +
          cats.map(function (c) {
            var code = c.slice(0, 2);
            var st = CAT_STYLES[code] || CAT_STYLES["16"];
            var cleanTitle = c.replace(/^\d+\.\s*/, "");
            return (
              '<div class="cat-card" style="--cat-bg:' + st.bg + ';--cat-border:' + st.border + ';--cat-accent:' + st.accent + ';" onclick="openCategory(\'' + escHtml(c) + '\')">' +
                '<div>' +
                  '<div class="cat-card-icon">' + st.icon + '</div>' +
                  '<div class="cat-card-title">' + escHtml(cleanTitle) + '</div>' +
                '</div>' +
                '<div class="cat-card-count">' + catMap[c] + ' поз. →</div>' +
              '</div>'
            );
          }).join("") +
        '</div>';
      return;
    }

    var cat = SM_STATE.selectedCategory;
    var catItems = SM_STATE.catalog.filter(function (it) { return it.category === cat; });
    var subs = [];
    catItems.forEach(function (it) {
      if (it.subcategory && subs.indexOf(it.subcategory) === -1) subs.push(it.subcategory);
    });

    var filteredItems = SM_STATE.selectedSubcategory
      ? catItems.filter(function (it) { return it.subcategory === SM_STATE.selectedSubcategory; })
      : catItems;

    var specialHtml = "";
    if (typeof window.renderSpecialCardsForCategory === "function") {
      specialHtml = window.renderSpecialCardsForCategory(cat);
    }

    var subPillsHtml = subs.length > 1
      ? '<div class="pill-row">' +
          '<button class="pill ' + (!SM_STATE.selectedSubcategory ? "active" : "") + '" onclick="selectSubcategory(\'\')">Все (' + catItems.length + ')</button>' +
          subs.map(function (s) {
            return '<button class="pill ' + (SM_STATE.selectedSubcategory === s ? "active" : "") + '" onclick="selectSubcategory(\'' + escHtml(s) + '\')">' + escHtml(s) + '</button>';
          }).join("") +
        '</div>'
      : "";

    container.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">' +
        '<button class="pill" onclick="backToCategories()">← Все категории</button>' +
        '<div style="font-size:15px;font-weight:800;">' + escHtml(cat.replace(/^\d+\.\s*/, "")) + '</div>' +
      '</div>' +
      subPillsHtml +
      specialHtml +
      renderItemsListHtml(filteredItems);
  }

  function renderItemsListHtml(items) {
    if (!items || items.length === 0) {
      return '<div class="empty-state">В этой категории пока нет позиций.</div>';
    }
    return items.map(function (it) {
      var draftQty = SM_STATE.qtyDrafts[it.id] || 1;
      var inCartItem = SM_STATE.cart.find(function (c) { return c.id === it.id; });
      var btnClass = inCartItem ? "add-btn in-cart" : "add-btn";
      var btnText = inCartItem ? ("✓ В корзине (" + inCartItem.qty + ")") : "＋ В корзину";
      var supplierExtraHtml = typeof window.renderCatalogSupplierExtra === "function"
        ? window.renderCatalogSupplierExtra(it)
        : "";

      return (
        '<div class="item-card">' +
          '<div>' +
            '<div class="item-name">' + escHtml(it.name) + '</div>' +
            '<div class="item-meta">Ед. изм.: ' + escHtml(it.unit) + '</div>' +
            supplierExtraHtml +
          '</div>' +
          '<div class="item-controls">' +
            '<div class="qty-box">' +
              '<button class="qty-btn" onclick="changeDraftQty(\'' + escHtml(it.id) + '\', -1)">−</button>' +
              '<input class="qty-input" type="number" min="1" value="' + draftQty + '" onchange="setDraftQty(\'' + escHtml(it.id) + '\', this.value)" />' +
              '<button class="qty-btn" onclick="changeDraftQty(\'' + escHtml(it.id) + '\', 1)">+</button>' +
            '</div>' +
            '<button class="' + btnClass + '" onclick="addCatalogItemToCart(\'' + escHtml(it.id) + '\')">' + btnText + '</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  function onCatalogSearch(val) {
    SM_STATE.searchQuery = val;
    renderCatalog();
  }

  function clearCatalogSearch() {
    SM_STATE.searchQuery = "";
    var inp = byId("catalogSearchInput");
    if (inp) inp.value = "";
    renderCatalog();
  }

  function openCategory(cat) {
    SM_STATE.selectedCategory = cat;
    SM_STATE.selectedSubcategory = "";
    renderCatalog();
  }

  function backToCategories() {
    SM_STATE.selectedCategory = "";
    SM_STATE.selectedSubcategory = "";
    renderCatalog();
  }

  function selectSubcategory(sub) {
    SM_STATE.selectedSubcategory = sub;
    renderCatalog();
  }

  function changeDraftQty(id, delta) {
    var cur = SM_STATE.qtyDrafts[id] || 1;
    var next = Math.max(1, cur + delta);
    SM_STATE.qtyDrafts[id] = next;
    renderCatalog();
  }

  function setDraftQty(id, val) {
    var n = parseFloat(val);
    SM_STATE.qtyDrafts[id] = isNaN(n) || n <= 0 ? 1 : n;
    renderCatalog();
  }

  function addCatalogItemToCart(id) {
    var it = SM_STATE.catalog.find(function (x) { return x.id === id; });
    if (!it) return;
    var qty = SM_STATE.qtyDrafts[id] || 1;
    var existing = SM_STATE.cart.find(function (c) { return c.id === id; });
    if (existing) {
      existing.qty = qty;
    } else {
      SM_STATE.cart.push({
        id: it.id,
        name: it.name,
        unit: it.unit,
        category: it.category,
        qty: qty,
        deliveryDate: SM_STATE.globalDeliveryDate || todayIso(1)
      });
    }
    saveCartLocal();
    renderCatalog();
    showToast("Добавлено: " + qty + " " + it.unit);
  }

  function addCustomItemToCart(itemObj) {
    SM_STATE.cart.push({
      id: itemObj.id || ("SPEC-" + Date.now()),
      name: itemObj.name,
      unit: itemObj.unit || "шт.",
      category: itemObj.category || "Спецзаказ",
      qty: itemObj.qty || 1,
      deliveryDate: itemObj.deliveryDate || SM_STATE.globalDeliveryDate || todayIso(1)
    });
    saveCartLocal();
    showToast("Добавлено в корзину");
  }

  function renderCart() {
    var container = byId("cartContent");
    if (!container) return;

    var activeObj = getActiveObject();
    if (SM_STATE.cart.length === 0) {
      container.innerHTML =
        '<div class="empty-state">' +
          '<div style="font-size:28px;margin-bottom:8px;">🛒</div>' +
          '<div>Корзина пока пуста</div>' +
          '<button class="btn-primary" style="margin-top:14px;" onclick="handleCatalogNavClick()">Перейти в каталог</button>' +
        '</div>';
      return;
    }

    var todayStr = todayIso(0);
    var tomorrowStr = todayIso(1);
    var gDate = SM_STATE.globalDeliveryDate || tomorrowStr;

    var itemsHtml = SM_STATE.cart.map(function (c, idx) {
      var itemDate = c.deliveryDate || gDate;
      return (
        '<div class="cart-row">' +
          '<div class="cart-row-top">' +
            '<div>' +
              '<div class="cart-row-title">' + escHtml(c.name) + '</div>' +
              '<div class="cart-row-sub">Кол-во: <b>' + escHtml(c.qty) + ' ' + escHtml(c.unit) + '</b></div>' +
            '</div>' +
            '<button class="del-btn" onclick="removeCartItem(' + idx + ')">✕</button>' +
          '</div>' +
          '<div class="cart-date-row">' +
            '<span style="font-size:11px;color:var(--muted);">Дата поставки:</span>' +
            '<button class="date-chip ' + (itemDate === todayStr ? "active" : "") + '" onclick="setCartItemDate(' + idx + ', \'' + todayStr + '\')">Сегодня</button>' +
            '<button class="date-chip ' + (itemDate === tomorrowStr ? "active" : "") + '" onclick="setCartItemDate(' + idx + ', \'' + tomorrowStr + '\')">Завтра</button>' +
            '<input type="date" value="' + escHtml(itemDate) + '" onchange="setCartItemDate(' + idx + ', this.value)" style="background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:4px 8px;font-size:13px;color-scheme:dark;" />' +
          '</div>' +
        '</div>'
      );
    }).join("");

    var objBanner = activeObj
      ? '<div class="card-box" style="border-color:var(--green);">' +
          '<div style="font-size:11px;color:var(--muted);">Объект получения:</div>' +
          '<div style="font-size:14px;font-weight:800;color:var(--green-bright);margin-top:2px;">🏗️ ' + escHtml(activeObj.name) + '</div>' +
        '</div>'
      : '<div class="card-box" style="border-color:#fbbf24;">' +
          '<div style="font-size:13px;font-weight:700;color:#fbbf24;">⚠️ Выберите объект перед отправкой заявки</div>' +
          '<button class="btn-secondary" style="margin-top:8px;" onclick="switchTab(\'objects\')">Выбрать объект</button>' +
        '</div>';

    container.innerHTML =
      objBanner +
      '<div class="card-box">' +
        '<div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:7px;">Общая дата поставки для всей корзины:</div>' +
        '<div class="date-chip-row">' +
          '<button class="date-chip ' + (gDate === todayStr ? "active" : "") + '" onclick="setGlobalDeliveryDate(\'' + todayStr + '\')">Сегодня (' + formatDateRu(todayStr) + ')</button>' +
          '<button class="date-chip ' + (gDate === tomorrowStr ? "active" : "") + '" onclick="setGlobalDeliveryDate(\'' + tomorrowStr + '\')">Завтра (' + formatDateRu(tomorrowStr) + ')</button>' +
          '<input type="date" value="' + escHtml(gDate) + '" onchange="setGlobalDeliveryDate(this.value)" style="background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:9px;padding:6px 10px;font-size:14px;color-scheme:dark;" />' +
        '</div>' +
      '</div>' +
      itemsHtml +
      '<div class="field" style="margin-top:10px;">' +
        '<label>Комментарий к заявке (необязательно)</label>' +
        '<input type="text" id="cartNoteInput" />' +
      '</div>' +
      '<button class="btn-primary" onclick="submitCartOrder()">🚀 Отправить заявку (' + SM_STATE.cart.length + ' поз.)</button>';
  }

  function setGlobalDeliveryDate(iso) {
    if (!iso) return;
    SM_STATE.globalDeliveryDate = iso;
    SM_STATE.cart.forEach(function (c) { c.deliveryDate = iso; });
    saveCartLocal();
    renderCart();
  }

  function setCartItemDate(idx, iso) {
    if (!iso || !SM_STATE.cart[idx]) return;
    SM_STATE.cart[idx].deliveryDate = iso;
    saveCartLocal();
    renderCart();
  }

  function removeCartItem(idx) {
    SM_STATE.cart.splice(idx, 1);
    saveCartLocal();
    renderCart();
    renderCatalog();
  }

  function submitCartOrder() {
    var activeObj = getActiveObject();
    if (!activeObj) {
      showToast("Сначала выберите объект!");
      switchTab("objects");
      return;
    }
    if (SM_STATE.cart.length === 0) return;

    var noteEl = byId("cartNoteInput");
    var note = noteEl ? noteEl.value.trim() : "";
    var orderId = "ORD-" + Date.now().toString().slice(-6);
    var createdAt = formatDateRu(todayIso(0));
    var mainDate = SM_STATE.globalDeliveryDate || todayIso(1);

    var itemsLines = SM_STATE.cart.map(function (c, i) {
      var dStr = c.deliveryDate && c.deliveryDate !== mainDate ? (" [на " + formatDateRu(c.deliveryDate) + "]") : "";
      return (i + 1) + ". " + c.name + " — " + c.qty + " " + c.unit + dStr;
    });
    var itemsText = itemsLines.join("\n");

    var orderObj = {
      orderId: orderId,
      createdAt: createdAt,
      objectId: activeObj.id,
      objectName: activeObj.name,
      foreman: activeObj.foreman || "",
      deliveryDate: mainDate,
      itemsText: itemsText,
      items: SM_STATE.cart.slice(),
      note: note,
      status: "new"
    };

    SM_STATE.orders.unshift(orderObj);
    saveOrdersLocal();

    sendWebhook({
      event: "new_order",
      orderId: orderObj.orderId,
      createdAt: orderObj.createdAt,
      objectId: orderObj.objectId,
      objectName: orderObj.objectName,
      foreman: orderObj.foreman,
      deliveryDate: formatDateRu(mainDate),
      note: orderObj.note,
      items: orderObj.items,
      itemsText: orderObj.itemsText
    });

    SM_STATE.cart = [];
    saveCartLocal();
    showToast("✅ Заявка отправлена!");
    goHome();
  }

  function renderOrders() {
    var container = byId("ordersContent");
    if (!container) return;

    var isSupplyOrDir = SM_STATE.role === "supply" || SM_STATE.role === "director";
    var filterBar = byId("ordersFilterBar");
    if (filterBar) {
      filterBar.style.display = isSupplyOrDir ? "flex" : "none";
    }

    var list = SM_STATE.orders.slice();
    if (isSupplyOrDir && SM_STATE.orderStatusFilter !== "all") {
      list = list.filter(function (o) { return (o.status || "new") === SM_STATE.orderStatusFilter; });
    }

    if (list.length === 0) {
      container.innerHTML = '<div class="empty-state">Заявок в этом списке пока нет.</div>';
      return;
    }

    container.innerHTML = list.map(function (ord) {
      var st = ord.status || "new";
      var stLabel = st === "done" ? "✅ Доставлено" : (st === "work" ? "🚚 В работе" : "🆕 Новая");
      var stColor = st === "done" ? "var(--green-bright)" : (st === "work" ? "#38bdf8" : "#fbbf24");

      var supplyExtra = isSupplyOrDir && typeof window.renderSupplyOrderControls === "function"
        ? window.renderSupplyOrderControls(ord)
        : "";

      return (
        '<div class="card-box">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">' +
            '<span style="font-size:12px;font-weight:800;color:var(--accent);">' + escHtml(ord.orderId) + ' · 🏗️ ' + escHtml(ord.objectName) + '</span>' +
            '<span style="font-size:11px;font-weight:800;color:' + stColor + ';">' + stLabel + '</span>' +
          '</div>' +
          '<div style="font-size:12px;color:var(--muted);margin-bottom:6px;">Поставка: <b>' + escHtml(formatDateRu(ord.deliveryDate)) + '</b>' + (ord.foreman ? " · 👷 " + escHtml(ord.foreman) : "") + '</div>' +
          '<div style="font-size:13px;font-weight:600;white-space:pre-line;line-height:1.45;">' + escHtml(ord.itemsText) + '</div>' +
          (ord.note ? '<div style="font-size:12px;color:#fdba74;margin-top:6px;">💬 ' + escHtml(ord.note) + '</div>' : '') +
          supplyExtra +
        '</div>'
      );
    }).join("");
  }

  function setOrderFilter(status) {
    SM_STATE.orderStatusFilter = status;
    var pills = document.querySelectorAll("#ordersFilterBar .pill");
    pills.forEach(function (p) {
      p.classList.toggle("active", p.getAttribute("data-status") === status);
    });
    renderOrders();
  }

  function renderSuppliers() {
    var container = byId("suppliersContent");
    if (!container) return;
    if (typeof window.renderSuppliersSection === "function") {
      window.renderSuppliersSection(container);
    } else {
      container.innerHTML = '<div class="empty-state">Загрузка справочника поставщиков...</div>';
    }
  }

  function renderArchive() {
    var container = byId("archiveContent");
    if (!container) return;
    var arch = SM_STATE.objects.filter(function (o) { return o.status === "archive"; });
    if (arch.length === 0) {
      container.innerHTML = '<div class="empty-state">В архиве пока нет закрытых объектов.</div>';
      return;
    }
    container.innerHTML = arch.map(function (obj) {
      return (
        '<div class="card-box">' +
          '<div style="font-size:15px;font-weight:800;">' + escHtml(obj.name) + '</div>' +
          '<div style="font-size:12px;color:var(--muted);margin-top:4px;">👷 ' + escHtml(obj.foreman || "Не указан") + '</div>' +
          '<button class="btn-secondary" style="margin-top:10px;" onclick="restoreObject(\'' + escHtml(obj.id) + '\')">↩️ Вернуть в работу</button>' +
        '</div>'
      );
    }).join("");
  }

  function restoreObject(objId) {
    var obj = SM_STATE.objects.find(function (o) { return o.id === objId; });
    if (!obj) return;
    obj.status = "active";
    saveObjectsLocal();
    renderArchive();
    showToast("Объект возвращён в работу");
  }

  function openSettingsModal() {
    var urls = getUrls();
    if (byId("cfgCatalogUrl")) byId("cfgCatalogUrl").value = urls.catalog;
    if (byId("cfgObjectsUrl")) byId("cfgObjectsUrl").value = urls.objects;
    if (byId("cfgOrdersUrl")) byId("cfgOrdersUrl").value = urls.orders;
    if (byId("cfgSuppliersUrl")) byId("cfgSuppliersUrl").value = urls.suppliers;
    if (byId("cfgWebhookUrl")) byId("cfgWebhookUrl").value = urls.webhook;
    if (byId("cfgPinSupply")) byId("cfgPinSupply").value = localStorage.getItem(STORAGE_KEYS.pinSupply) || "1111";
    if (byId("cfgPinDirector")) byId("cfgPinDirector").value = localStorage.getItem(STORAGE_KEYS.pinDirector) || "2222";
    var m = byId("settingsModal");
    if (m) m.classList.add("open");
  }

  function saveSettings() {
    if (byId("cfgCatalogUrl")) localStorage.setItem(STORAGE_KEYS.catalogUrl, byId("cfgCatalogUrl").value.trim());
    if (byId("cfgObjectsUrl")) localStorage.setItem(STORAGE_KEYS.objectsUrl, byId("cfgObjectsUrl").value.trim());
    if (byId("cfgOrdersUrl")) localStorage.setItem(STORAGE_KEYS.ordersUrl, byId("cfgOrdersUrl").value.trim());
    if (byId("cfgSuppliersUrl")) localStorage.setItem(STORAGE_KEYS.suppliersUrl, byId("cfgSuppliersUrl").value.trim());
    if (byId("cfgWebhookUrl")) localStorage.setItem(STORAGE_KEYS.webhookUrl, byId("cfgWebhookUrl").value.trim());
    if (byId("cfgPinSupply") && byId("cfgPinSupply").value.trim()) {
      localStorage.setItem(STORAGE_KEYS.pinSupply, byId("cfgPinSupply").value.trim());
    }
    if (byId("cfgPinDirector") && byId("cfgPinDirector").value.trim()) {
      localStorage.setItem(STORAGE_KEYS.pinDirector, byId("cfgPinDirector").value.trim());
    }
    closeModal("settingsModal");
    syncAllData(true);
  }

  function resetAllCache() {
    localStorage.removeItem(STORAGE_KEYS.objects);
    localStorage.removeItem(STORAGE_KEYS.orders);
    SM_STATE.objects = [];
    SM_STATE.orders = [];
    closeModal("settingsModal");
    syncAllData(true);
  }

  function sendWebhook(payload) {
    var urls = getUrls();
    if (!urls.webhook) return;
    try {
      fetch(urls.webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).catch(function () {});
    } catch (e) {}
  }

  function closeModal(id) {
    var m = byId(id);
    if (m) m.classList.remove("open");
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

  window.SM_HELPERS = {
    byId: byId,
    escHtml: escHtml,
    todayIso: todayIso,
    formatDateRu: formatDateRu,
    showToast: showToast,
    saveOrdersLocal: saveOrdersLocal,
    updateTopBar: updateTopBar,
    renderAll: renderAll,
    STORAGE_KEYS: STORAGE_KEYS
  };

  window.switchTab = switchTab;
  window.goHome = goHome;
  window.handleCatalogNavClick = handleCatalogNavClick;
  window.openObjectDetails = openObjectDetails;
  window.selectObjectForPurchase = selectObjectForPurchase;
  window.archiveSelectedObject = archiveSelectedObject;
  window.openNewObjModal = openNewObjModal;
  window.saveNewObject = saveNewObject;
  window.onCatalogSearch = onCatalogSearch;
  window.clearCatalogSearch = clearCatalogSearch;
  window.openCategory = openCategory;
  window.backToCategories = backToCategories;
  window.selectSubcategory = selectSubcategory;
  window.changeDraftQty = changeDraftQty;
  window.setDraftQty = setDraftQty;
  window.addCatalogItemToCart = addCatalogItemToCart;
  window.addCustomItemToCart = addCustomItemToCart;
  window.setGlobalDeliveryDate = setGlobalDeliveryDate;
  window.setCartItemDate = setCartItemDate;
  window.removeCartItem = removeCartItem;
  window.submitCartOrder = submitCartOrder;
  window.setOrderFilter = setOrderFilter;
  window.restoreObject = restoreObject;
  window.openSettingsModal = openSettingsModal;
  window.saveSettings = saveSettings;
  window.resetAllCache = resetAllCache;
  window.syncAllData = syncAllData;
  window.closeModal = closeModal;
  window.closeModalOnBg = closeModalOnBg;

  function bootApp() {
    loadLocalState();
    renderAll();
    syncAllData(false);
  }

  function initWithAutoSupply() {
    var hasSupplyScript = !!document.querySelector('script[src*="supply.js"]');
    if (!hasSupplyScript && typeof window.applySupplyRoleUI !== "function") {
      var s = document.createElement("script");
      s.src = "supply.js?v=9";
      s.onload = bootApp;
      s.onerror = bootApp;
      document.body.appendChild(s);
    } else {
      bootApp();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initWithAutoSupply);
  } else {
    initWithAutoSupply();
  }
})();
