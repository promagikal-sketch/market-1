/* supply.js — Роли, PIN-коды, Поставщики, Статусы заявок и Каталог для Снабженца/Директора */
(function () {
  const ROLE_STORAGE_KEY = 'sm_user_role_v9';
  const PIN_SUPPLY_KEY = 'sm_pin_supply_v9';
  const PIN_DIRECTOR_KEY = 'sm_pin_director_v9';
  const SUPPLIERS_CSV_KEY = 'sm_suppliers_csv_v9';
  const ORDERS_CSV_KEY = 'sm_orders_csv_v9';
  const ORDER_STATUS_MAP_KEY = 'sm_order_status_map_v9';

  const DEFAULT_SUPPLIERS = [
    {
      id: 'SUP-1',
      category: '03. Сухие смеси и гипсокартон',
      itemMatch: '',
      company: 'ТОВ «БудМастер Дніпро»',
      manager: 'Александр',
      phone: '+380675551122',
      telegram: 'budmaster_dp',
      viber: '380675551122',
      note: 'Опт от 5 мешков, доставка манипулятором'
    },
    {
      id: 'SUP-2',
      category: '12. Двери и фурнитура',
      itemMatch: 'двер',
      company: 'Фабрика Дверей «ТехноНова»',
      manager: 'Елена',
      phone: '+380504443322',
      telegram: 'tehnonova_doors',
      viber: '380504443322',
      note: 'Входные и межкомнатные под заказ 3-5 дней'
    },
    {
      id: 'SUP-3',
      category: '15. Крепеж и метизы',
      itemMatch: 'саморез, дюбел, анкер',
      company: 'ФОП Коваленко (Метиз-Опт)',
      manager: 'Дмитрий',
      phone: '+380971112233',
      telegram: 'metiz_dnepr',
      viber: '380971112233',
      note: 'Отгрузка в день заказа'
    },
    {
      id: 'SUP-4',
      category: 'Спецтехника',
      itemMatch: 'автовышк',
      company: 'СпецТехника Дніпро',
      manager: 'Виктор (Диспетчер)',
      phone: '+380639998877',
      telegram: 'specteh_dp',
      viber: '380639998877',
      note: 'Подача от 1 часа по городу'
    }
  ];

  window.SM_Supply = {
    role: localStorage.getItem(ROLE_STORAGE_KEY) || 'worker',
    pendingRole: null,
    suppliers: [],
    orderStatuses: {},
    currentStatusFilter: 'all',

    init() {
      try {
        const savedMap = localStorage.getItem(ORDER_STATUS_MAP_KEY);
        if (savedMap) this.orderStatuses = JSON.parse(savedMap);
      } catch (e) {
        this.orderStatuses = {};
      }
      this.suppliers = [...DEFAULT_SUPPLIERS];
      this.applyRoleUI();
    },

    getRole() {
      return this.role || 'worker';
    },

    isManagerOrDirector() {
      return this.role === 'supply' || this.role === 'director';
    },

    getPins() {
      return {
        supply: localStorage.getItem(PIN_SUPPLY_KEY) || '1111',
        director: localStorage.getItem(PIN_DIRECTOR_KEY) || '2222'
      };
    },

    setRole(newRole) {
      const normalized = this.normalizeRole(newRole);
      this.role = normalized;
      localStorage.setItem(ROLE_STORAGE_KEY, normalized);
      this.pendingRole = null;
      this.hidePinBlock();
      this.closeAllRoleModals();
      this.applyRoleUI();
      if (typeof window.onRoleChanged === 'function') {
        window.onRoleChanged(normalized);
      }
    },

    normalizeRole(r) {
      const val = String(r || '').trim().toLowerCase();
      if (val === 'supply' || val === 'snab' || val === 'снабженец') return 'supply';
      if (val === 'director' || val === 'admin' || val === 'директор') return 'director';
      return 'worker';
    },

    selectRoleAttempt(targetRole) {
      const norm = this.normalizeRole(targetRole);
      if (norm === 'worker') {
        this.setRole('worker');
        if (typeof window.showToast === 'function') {
          window.showToast('Режим: 👷 Ответственный');
        }
        return;
      }
      this.pendingRole = norm;
      this.showPinBlock(norm);
    },

    showPinBlock(targetRole) {
      const box = document.getElementById('rolePinBox') || document.getElementById('pinBox') || document.getElementById('pinSection');
      const label = document.getElementById('rolePinLabel') || document.getElementById('pinTargetLabel');
      const input = document.getElementById('rolePinInput') || document.getElementById('pinInput');
      const err = document.getElementById('rolePinError') || document.getElementById('pinError');
      if (label) {
        label.textContent = targetRole === 'director'
          ? 'Введите PIN-код для роли «👔 Директор»:'
          : 'Введите PIN-код для роли «🚚 Снабженец»:';
      }
      if (err) err.style.display = 'none';
      if (input) {
        input.value = '';
        setTimeout(() => input.focus(), 120);
      }
      if (box) {
        box.style.display = 'block';
      } else {
        const entered = window.prompt(targetRole === 'director' ? 'PIN Директора:' : 'PIN Снабженца:');
        if (entered !== null) this.confirmRolePin(entered);
      }
    },

    hidePinBlock() {
      const box = document.getElementById('rolePinBox') || document.getElementById('pinBox') || document.getElementById('pinSection');
      const input = document.getElementById('rolePinInput') || document.getElementById('pinInput');
      if (input) input.value = '';
      if (box) box.style.display = 'none';
    },

    confirmRolePin(manualVal) {
      const input = document.getElementById('rolePinInput') || document.getElementById('pinInput');
      const err = document.getElementById('rolePinError') || document.getElementById('pinError');
      const code = String(manualVal !== undefined ? manualVal : (input ? input.value : '')).trim();
      const target = this.pendingRole || 'supply';
      const pins = this.getPins();
      const expected = target === 'director' ? pins.director : pins.supply;

      if (code === expected) {
        this.setRole(target);
        if (typeof window.showToast === 'function') {
          window.showToast(target === 'director' ? 'Режим: 👔 Директор' : 'Режим: 🚚 Снабженец');
        }
      } else {
        if (err) {
          err.textContent = 'Неверный PIN-код';
          err.style.display = 'block';
        } else if (typeof window.showToast === 'function') {
          window.showToast('❌ Неверный PIN-код');
        }
      }
    },

    closeAllRoleModals() {
      ['roleModalBg', 'roleModal', 'pinModalBg'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove('open');
      });
    },

    applyRoleUI() {
      const role = this.getRole();
      const roleBtn = document.getElementById('roleSwitcherBtn') || document.getElementById('roleBtn');
      if (roleBtn) {
        if (role === 'director') roleBtn.innerHTML = '👔 Директор ▾';
        else if (role === 'supply') roleBtn.innerHTML = '🚚 Снабженец ▾';
        else roleBtn.innerHTML = '👷 Ответственный ▾';
      }

      // Навигация внизу: у Ответственного убираем вкладку Заявки и Поставщики
      const navOrders = document.getElementById('navOrders') || document.querySelector('[data-tab="orders"]');
      const navSuppliers = document.getElementById('navSuppliers') || document.querySelector('[data-tab="suppliers"]');
      const navArchive = document.getElementById('navArchive') || document.querySelector('[data-tab="archive"]');

      if (navOrders) navOrders.style.display = (role === 'worker') ? 'none' : 'flex';
      if (navSuppliers) navSuppliers.style.display = (role === 'worker') ? 'none' : 'flex';
      if (navArchive) navArchive.style.display = (role === 'director') ? 'flex' : 'none';

      // Кнопка архивации внутри карточки объекта только для Директора
      document.querySelectorAll('.director-only').forEach(el => {
        el.style.display = (role === 'director') ? '' : 'none';
      });
      document.querySelectorAll('.supply-only').forEach(el => {
        el.style.display = (role === 'supply' || role === 'director') ? '' : 'none';
      });
    },

    getOrderStatus(orderId, fallbackStatus) {
      if (this.orderStatuses[orderId]) return this.orderStatuses[orderId];
      const st = String(fallbackStatus || '').trim().toLowerCase();
      if (st.includes('достав') || st.includes('закрыт') || st === 'done') return 'done';
      if (st.includes('работ') || st === 'work') return 'work';
      return 'new';
    },

    setOrderStatus(orderId, status) {
      if (!orderId) return;
      this.orderStatuses[orderId] = status;
      try {
        localStorage.setItem(ORDER_STATUS_MAP_KEY, JSON.stringify(this.orderStatuses));
      } catch (e) {}
    },

    parseSuppliersCSV(csvText) {
      if (!csvText || typeof window.parseCSVRows !== 'function') return;
      const rows = window.parseCSVRows(csvText);
      if (rows.length < 2) return;
      const parsed = [];
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const col0 = (r[0] || '').trim();
        const col1 = (r[1] || '').trim();
        if (!col0 && !col1) continue;
        // Поддержка 2 форматов таблицы:
        // Формат A: [Категория, Компания, Менеджер, Телефон, Telegram, Viber, Примечание]
        // Формат B (из счетов): [ID товара, Наименование, Категория, Компания, Цена, Валюта, Дата, Менеджер, Телефон, Мессенджер]
        if (col0.startsWith('PRD-')) {
          parsed.push({
            id: 'SUP-CSV-' + i,
            itemId: col0,
            itemMatch: (r[1] || '').trim(),
            category: (r[2] || '').trim(),
            company: (r[3] || '').trim(),
            price: (r[4] || '').trim(),
            currency: (r[5] || 'грн').trim(),
            manager: (r[7] || '').trim(),
            phone: (r[8] || '').trim(),
            telegram: (r[9] || '').trim(),
            viber: (r[8] || '').trim(),
            note: (r[6] ? 'Счёт от ' + r[6] : '')
          });
        } else {
          parsed.push({
            id: 'SUP-CSV-' + i,
            category: col0,
            company: col1,
            manager: (r[2] || '').trim(),
            phone: (r[3] || '').trim(),
            telegram: (r[4] || '').trim(),
            viber: (r[5] || r[3] || '').trim(),
            note: (r[6] || '').trim()
          });
        }
      }
      if (parsed.length > 0) {
        this.suppliers = parsed;
      }
    },

    findSuppliersForItem(item) {
      const cat = String(item.category || '').toLowerCase();
      const name = String(item.name || '').toLowerCase();
      const id = String(item.id || '').toLowerCase();
      return this.suppliers.filter(s => {
        if (s.itemId && id && s.itemId.toLowerCase() === id) return true;
        const sCat = String(s.category || '').toLowerCase();
        if (sCat && cat && (cat.includes(sCat) || sCat.includes(cat))) return true;
        if (s.itemMatch) {
          const keys = s.itemMatch.toLowerCase().split(',').map(k => k.trim()).filter(Boolean);
          if (keys.some(k => name.includes(k) || cat.includes(k))) return true;
        }
        return false;
      });
    },

    findSuppliersForOrder(order) {
      const items = Array.isArray(order.items) ? order.items : [];
      const text = String(order.itemsText || '').toLowerCase();
      const matched = [];
      const seen = new Set();

      items.forEach(it => {
        this.findSuppliersForItem(it).forEach(s => {
          const key = s.company + '|' + s.manager;
          if (!seen.has(key)) {
            seen.add(key);
            matched.push(s);
          }
        });
      });

      if (matched.length === 0 && text) {
        this.suppliers.forEach(s => {
          const sCat = String(s.category || '').toLowerCase().replace(/^\d+\.\s*/, '');
          const keys = String(s.itemMatch || '').toLowerCase().split(',').map(k => k.trim()).filter(Boolean);
          if ((sCat && text.includes(sCat)) || keys.some(k => text.includes(k))) {
            const key = s.company + '|' + s.manager;
            if (!seen.has(key)) {
              seen.add(key);
              matched.push(s);
            }
          }
        });
      }

      return matched.length > 0 ? matched : this.suppliers;
    },

    buildOrderMessage(order) {
      const lines = [
        `Запрос по заявке ${order.orderId || ''}`.trim(),
        `Объект: ${order.objectName || 'Не указан'}`,
        order.deliveryDate ? `Поставка: ${order.deliveryDate}` : '',
        'Позиции:',
        order.itemsText || (Array.isArray(order.items) ? order.items.map(i => `- ${i.name}: ${i.qty} ${i.unit || 'шт.'}`).join('\n') : '')
      ].filter(Boolean);
      return lines.join('\n');
    },

    sendOrderToMessenger(order, supplier, messengerType) {
      const msg = this.buildOrderMessage(order);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(msg).catch(() => {});
      }
      // Автоматический перевод заявки из "Новые" в "В работе"
      if (order && order.orderId) {
        const cur = this.getOrderStatus(order.orderId, order.status);
        if (cur === 'new') {
          this.setOrderStatus(order.orderId, 'work');
          if (typeof window.renderOrders === 'function') window.renderOrders();
        }
      }

      if (typeof window.showToast === 'function') {
        window.showToast('Текст заявки скопирован! Статус: 🚚 В работе');
      }

      const encoded = encodeURIComponent(msg);
      const cleanPhone = String(supplier.phone || '').replace(/[^0-9]/g, '');

      if (messengerType === 'telegram') {
        const tg = String(supplier.telegram || '').trim();
        if (tg.startsWith('http')) {
          window.open(tg, '_blank');
        } else if (tg) {
          const user = tg.replace(/^@/, '');
          window.open(`https://t.me/${user}?text=${encoded}`, '_blank');
        } else if (cleanPhone) {
          window.open(`https://t.me/+${cleanPhone}`, '_blank');
        }
      } else if (messengerType === 'viber') {
        if (cleanPhone) {
          window.open(`viber://chat?number=%2B${cleanPhone}`, '_blank');
        }
      } else if (messengerType === 'whatsapp') {
        if (cleanPhone) {
          window.open(`https://wa.me/${cleanPhone}?text=${encoded}`, '_blank');
        }
      }
    },

    renderItemSuppliersHTML(item) {
      if (!this.isManagerOrDirector()) return '';
      const list = this.findSuppliersForItem(item);
      if (!list.length) {
        return `<div style="margin-top:8px;padding:7px 9px;background:rgba(255,255,255,0.03);border:1px dashed var(--border);border-radius:9px;font-size:11px;color:var(--muted);">Поставщик не привязан (добавьте в лист «Поставщики»)</div>`;
      }
      return `<div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
        ${list.map(s => {
          const cleanPhone = String(s.phone || '').replace(/[^0-9+]/g, '');
          const tgUser = String(s.telegram || '').replace(/^@/, '');
          const quickText = encodeURIComponent(`Добрый день! Подскажите наличие и цену: ${item.name}`);
          const tgUrl = tgUser ? (tgUser.startsWith('http') ? tgUser : `https://t.me/${tgUser}?text=${quickText}`) : '';
          const viberPhone = String(s.viber || s.phone || '').replace(/[^0-9]/g, '');
          const viberUrl = viberPhone ? `viber://chat?number=%2B${viberPhone}` : '';
          return `<div style="background:rgba(15,23,42,0.85);border:1px solid var(--border);border-radius:10px;padding:8px 10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <div style="font-size:12px;font-weight:800;color:#fdba74;">🏢 ${this.esc(s.company)}</div>
              ${s.price ? `<div style="font-size:12px;font-weight:800;color:#4ade80;">${this.esc(s.price)} ${this.esc(s.currency || 'грн')}</div>` : ''}
            </div>
            <div style="font-size:11px;color:var(--muted);margin-top:3px;">
              👤 ${this.esc(s.manager || 'Менеджер')} ${s.phone ? `• <a href="tel:${cleanPhone}" style="color:#93c5fd;text-decoration:none;font-weight:700;">${this.esc(s.phone)}</a>` : ''}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
              ${cleanPhone ? `<a href="tel:${cleanPhone}" style="background:rgba(34,197,94,0.16);border:1px solid rgba(34,197,94,0.45);color:#86efac;font-size:11px;font-weight:700;padding:4px 8px;border-radius:7px;text-decoration:none;">📞 Позвонить</a>` : ''}
              ${tgUrl ? `<a href="${tgUrl}" target="_blank" style="background:rgba(56,189,248,0.16);border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;font-size:11px;font-weight:700;padding:4px 8px;border-radius:7px;text-decoration:none;">✈️ Telegram</a>` : ''}
              ${viberUrl ? `<a href="${viberUrl}" style="background:rgba(168,85,247,0.16);border:1px solid rgba(168,85,247,0.45);color:#d8b4fe;font-size:11px;font-weight:700;padding:4px 8px;border-radius:7px;text-decoration:none;">💬 Viber</a>` : ''}
            </div>
          </div>`;
        }).join('')}
      </div>`;
    },

    esc(str) {
      return String(str || '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[m]));
    }
  };

  window.selectRoleAttempt = (r) => window.SM_Supply.selectRoleAttempt(r);
  window.confirmRolePin = () => window.SM_Supply.confirmRolePin();
  window.cancelRolePin = () => window.SM_Supply.hidePinBlock();
})();
