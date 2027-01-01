/* specials.js - Модуль сложных позиций (Двери, Автовышка, Линолеум, Плитка) */
window.SM_SPECIALS = (function() {
  const ENTRANCE_MODELS = [
    "Двері метал/метал ТехноНова сірий темний (Бюджет)",
    "Двері метал/мдф БЦ-132 Чорний муар / Венге (Стандарт)",
    "Двері мдф/мдф ПО-361 Q Оксид темний / Оксид світлий (Премиум)"
  ];

  const INTERIOR_MODELS = [
    "Полотно гладке Білий мат",
    "Полотно гладке Графіт / Антрацит",
    "Полотно збірне з горизонтальними вставками (Дуб Сонома)",
    "Полотно збірне з чорним склом (Білий мат)",
    "Полотно з матовим склом (Сірий / Кашемір)",
    "Полотно двостулкове півторачне (Білий мат)",
    "Ввод модели и цвета вручную"
  ];

  const LINOL_WIDTHS = ["2.0 м", "2.5 м", "3.0 м", "3.5 м", "4.0 м"];
  const TILE_MARGINS = [
    { label: "Без запаса (0%)", pct: 0 },
    { label: "+10% (прямая укладка)", pct: 10 },
    { label: "+15% (диагональ / подрезка)", pct: 15 }
  ];

  function getSpecialCardsForCategory(catName) {
    const low = (catName || "").toLowerCase();
    const cards = [];

    if (low.includes("двер")) {
      cards.push({
        id: "spec-entrance-door",
        title: "🚪 Входная дверь (3 модели поставщика)",
        desc: "Выбор модели, размера блока и стороны открывания",
        btnText: "Выбрать параметры",
        type: "entrance_door"
      });
      cards.push({
        id: "spec-interior-door",
        title: "🚪 Межкомнатная дверь (комплектация)",
        desc: "Полотно, размер, открывание, наличники, добор и фурнитура",
        btnText: "Выбрать параметры",
        type: "interior_door"
      });
    }

    if (low.includes("спецтехник") || low.includes("техник") || low.includes("вышк")) {
      cards.push({
        id: "spec-aerial-lift",
        title: "🏗️ Автовышка (подача на объект)",
        desc: "Тип стрелы (локтевая / телескоп), высота, дата и время подачи",
        btnText: "Заказать автовышку",
        type: "aerial_lift"
      });
    }

    if (low.includes("покрыт") || low.includes("линолеум") || low.includes("ламинат") || low.includes("пол")) {
      cards.push({
        id: "spec-linoleum",
        title: "🪵 Линолеум (расчёт отреза по ширине рулона)",
        desc: "Ширина рулона 2.0–4.0 м, длина отреза и точный метраж м²",
        btnText: "Рассчитать отрез",
        type: "linoleum"
      });
    }

    if (low.includes("плитк") || low.includes("керамогран") || low.includes("отделоч")) {
      cards.push({
        id: "spec-tile",
        title: "🧱 Плитка / Керамогранит (расчёт с запасом)",
        desc: "Чистая площадь м², запас +10%/+15% и перевод в упаковки",
        btnText: "Рассчитать плитку",
        type: "tile"
      });
    }

    return cards;
  }

  function todayPlus(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split("T")[0];
  }

  function formatDateRu(iso) {
    if (!iso) return "";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  }

  function renderModalContent(type, bodyEl, titleEl, callbacks) {
    if (!bodyEl) return;

    if (type === "entrance_door") {
      if (titleEl) titleEl.textContent = "🚪 Входная дверь (3 модели поставщика)";
      bodyEl.innerHTML = `
        <div class="field">
          <label>1. Модель двери (3 модели поставщика)</label>
          <select id="edModel">
            ${ENTRANCE_MODELS.map(m => `<option value="${m}">${m}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>2. Размер блока / полотна</label>
          <select id="edSizeSelect">
            <option value="860x2050 мм">860 × 2050 мм</option>
            <option value="960x2050 мм">960 × 2050 мм</option>
            <option value="custom">Свой нестандартный размер</option>
          </select>
        </div>
        <div class="field" id="edCustomSizeWrap" style="display:none;">
          <label>Укажите свой размер (например: 1200x2050 мм)</label>
          <input type="text" id="edCustomSize" value="1200x2050 мм">
        </div>
        <div class="field">
          <label>3. Сторона открывания (вид снаружи)</label>
          <select id="edSide">
            <option value="Левая (петли слева)">Левая (петли слева)</option>
            <option value="Правая (петли справа)">Правая (петли справа)</option>
          </select>
        </div>
        <div class="field">
          <label>4. Количество (компл.)</label>
          <input type="number" id="edQty" value="1" min="1" step="1">
        </div>
        <div class="preview-box">
          <div class="preview-label">В заявке будет записано так:</div>
          <div class="preview-text" id="edPreview"></div>
        </div>
        <button type="button" class="btn-primary" id="edAddBtn">＋ Добавить в корзину</button>
      `;

      const updateEd = () => {
        const model = document.getElementById("edModel").value;
        const sizeSel = document.getElementById("edSizeSelect").value;
        const customWrap = document.getElementById("edCustomSizeWrap");
        customWrap.style.display = sizeSel === "custom" ? "block" : "none";
        const size = sizeSel === "custom" ? (document.getElementById("edCustomSize").value.trim() || "нестандарт") : sizeSel;
        const side = document.getElementById("edSide").value;
        const qty = Math.max(1, parseInt(document.getElementById("edQty").value, 10) || 1);
        const text = `Дверь входная ${model}, ${size}, открывание: ${side}`;
        document.getElementById("edPreview").textContent = `${text} — ${qty} компл.`;
        return { text, qty };
      };

      ["edModel", "edSizeSelect", "edCustomSize", "edSide", "edQty"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("input", updateEd);
        if (el) el.addEventListener("change", updateEd);
      });
      updateEd();

      document.getElementById("edAddBtn").onclick = () => {
        const { text, qty } = updateEd();
        callbacks.addToCart({
          id: "ed_" + Date.now(),
          name: text,
          category: "Двери",
          unit: "компл.",
          qty: qty
        });
        callbacks.closeModal();
      };
      return;
    }

    if (type === "interior_door") {
      if (titleEl) titleEl.textContent = "🚪 Межкомнатная дверь (комплектация)";
      bodyEl.innerHTML = `
        <div class="field">
          <label>1. Модель / Цвет полотна</label>
          <select id="idModel">
            ${INTERIOR_MODELS.map(m => `<option value="${m}">${m}</option>`).join("")}
          </select>
        </div>
        <div class="field" id="idCustomModelWrap" style="display:none;">
          <label>Укажите модель и цвет полотна вручную</label>
          <input type="text" id="idCustomModel">
        </div>
        <div class="field">
          <label>2. Ширина × Высота полотна</label>
          <select id="idSize">
            <option value="600×2000 мм">600 × 2000 мм</option>
            <option value="700×2000 мм">700 × 2000 мм</option>
            <option value="800×2000 мм" selected>800 × 2000 мм</option>
            <option value="900×2000 мм">900 × 2000 мм</option>
            <option value="custom">Нестандарт (например 1200×2040)</option>
          </select>
        </div>
        <div class="field" id="idCustomSizeWrap" style="display:none;">
          <label>Нестандартный размер полотна (мм)</label>
          <input type="text" id="idCustomSize" value="1200×2040 мм">
        </div>
        <div class="field">
          <label>3. Сторона открывания</label>
          <select id="idSide">
            <option value="Левая">Левая</option>
            <option value="Правая">Правая</option>
          </select>
        </div>
        <div class="field">
          <label>4. Наличники</label>
          <select id="idTrim">
            <option value="С одной стороны (2.5 шт.)">С одной стороны (2.5 шт.)</option>
            <option value="С двух сторон (5 шт.)" selected>С двух сторон (5 шт.)</option>
            <option value="Без наличников">Без наличников</option>
          </select>
        </div>
        <div class="field">
          <label>5. Доборная доска</label>
          <select id="idExt">
            <option value="Без добора">Без добора</option>
            <option value="100 мм">100 мм</option>
            <option value="150 мм">150 мм</option>
            <option value="200 мм">200 мм</option>
            <option value="300 мм">300 мм</option>
            <option value="400 мм">400 мм</option>
          </select>
        </div>
        <div class="field">
          <label>6. Петли и цвет фурнитуры</label>
          <select id="idHinge">
            <option value="Накладные (бабочки)">Накладные (бабочки)</option>
            <option value="Врезные карточные">Врезные карточные</option>
            <option value="Скрытые">Скрытые</option>
          </select>
        </div>
        <div class="field">
          <label>7. Цвет фурнитуры</label>
          <select id="idColor">
            <option value="Черный мат">Черный мат</option>
            <option value="Хром">Хром</option>
            <option value="Графит">Графит</option>
          </select>
        </div>
        <div class="field">
          <label>8. Механизм замка</label>
          <select id="idLock">
            <option value="Замок с язычком (межкомнатный)">Замок с язычком (межкомнатный)</option>
            <option value="Замок под фиксатор WC">Замок под фиксатор WC</option>
            <option value="Замок с ключом (под цилиндр)">Замок с ключом (под цилиндр)</option>
            <option value="Магнитный замок">Магнитный замок</option>
          </select>
        </div>
        <div class="field">
          <label>9. Ручка на розетке</label>
          <select id="idHandle">
            <option value="В комплекте">В комплекте</option>
            <option value="Без ручки">Без ручки</option>
          </select>
        </div>
        <div class="field">
          <label>10. Количество (компл.)</label>
          <input type="number" id="idQty" value="1" min="1" step="1">
        </div>
        <div class="preview-box">
          <div class="preview-label">В заявке будет записано так:</div>
          <div class="preview-text" id="idPreview"></div>
        </div>
        <button type="button" class="btn-primary" id="idAddBtn">＋ Добавить в корзину</button>
      `;

      const updateId = () => {
        const mSel = document.getElementById("idModel").value;
        const mCustomWrap = document.getElementById("idCustomModelWrap");
        const isManual = mSel === "Ввод модели и цвета вручную";
        mCustomWrap.style.display = isManual ? "block" : "none";
        const model = isManual ? (document.getElementById("idCustomModel").value.trim() || "Полотно (индивидуально)") : mSel;

        const sSel = document.getElementById("idSize").value;
        const sCustomWrap = document.getElementById("idCustomSizeWrap");
        sCustomWrap.style.display = sSel === "custom" ? "block" : "none";
        const size = sSel === "custom" ? (document.getElementById("idCustomSize").value.trim() || "нестандарт") : sSel;

        const side = document.getElementById("idSide").value;
        const trim = document.getElementById("idTrim").value;
        const ext = document.getElementById("idExt").value;
        const hinge = document.getElementById("idHinge").value;
        const color = document.getElementById("idColor").value;
        const lock = document.getElementById("idLock").value;
        const handle = document.getElementById("idHandle").value;
        const qty = Math.max(1, parseInt(document.getElementById("idQty").value, 10) || 1);

        const text = `Дверь межкомнатная: ${model}, ${size}, откр: ${side}, наличники: ${trim}, добор: ${ext}, петли: ${hinge} (${color}), замок: ${lock}, ручка: ${handle}`;
        document.getElementById("idPreview").textContent = `${text} — ${qty} компл.`;
        return { text, qty };
      };

      ["idModel", "idCustomModel", "idSize", "idCustomSize", "idSide", "idTrim", "idExt", "idHinge", "idColor", "idLock", "idHandle", "idQty"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("input", updateId);
        if (el) el.addEventListener("change", updateId);
      });
      updateId();

      document.getElementById("idAddBtn").onclick = () => {
        const { text, qty } = updateId();
        callbacks.addToCart({
          id: "id_" + Date.now(),
          name: text,
          category: "Двери",
          unit: "компл.",
          qty: qty
        });
        callbacks.closeModal();
      };
      return;
    }

    if (type === "aerial_lift") {
      if (titleEl) titleEl.textContent = "🏗️ Автовышка — заказ на объект";
      bodyEl.innerHTML = `
        <div class="field">
          <label>1. Тип стрелы</label>
          <select id="alBoom">
            <option value="Локтевая (коленчатая)">Локтевая (коленчатая)</option>
            <option value="Телескопическая">Телескопическая</option>
          </select>
        </div>
        <div class="field">
          <label>2. Высота подъёма (длина стрелы)</label>
          <select id="alHeight">
            <option value="14 м">14 м</option>
            <option value="18 м">18 м</option>
            <option value="22 м" selected>22 м</option>
            <option value="26 м">26 м</option>
            <option value="28 м">28 м</option>
            <option value="32 м">32 м</option>
            <option value="38 м">38 м</option>
            <option value="45 м">45 м</option>
          </select>
        </div>
        <div class="field">
          <label>3. Дата подачи на объект</label>
          <input type="date" id="alDate" value="${todayPlus(1)}">
        </div>
        <div class="field">
          <label>4. Время подачи</label>
          <input type="time" id="alTime" value="08:30">
        </div>
        <div class="field">
          <label>5. Срок работы</label>
          <select id="alUnit">
            <option value="смен.">Смена (8 часов)</option>
            <option value="час.">Почасово (мин. 4 часа)</option>
          </select>
        </div>
        <div class="field">
          <label>6. Количество (смен или часов)</label>
          <input type="number" id="alQty" value="1" min="1" step="1">
        </div>
        <div class="preview-box">
          <div class="preview-label">В заявке будет записано так:</div>
          <div class="preview-text" id="alPreview"></div>
        </div>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <button type="button" class="btn-primary" id="alInstantBtn">🚀 Сразу отправить заявку</button>
          <button type="button" class="btn-secondary" id="alAddBtn">＋ Добавить в корзину</button>
        </div>
      `;

      const updateAl = () => {
        const boom = document.getElementById("alBoom").value;
        const height = document.getElementById("alHeight").value;
        const rawDate = document.getElementById("alDate").value;
        const dateRu = formatDateRu(rawDate);
        const time = document.getElementById("alTime").value || "08:30";
        const unit = document.getElementById("alUnit").value;
        const qty = Math.max(1, parseInt(document.getElementById("alQty").value, 10) || 1);
        const text = `Автовышка (${boom}), стрела ${height}, подача: ${dateRu} к ${time}`;
        document.getElementById("alPreview").textContent = `${text} — ${qty} ${unit}`;
        return { text, qty, unit, dateRu, time };
      };

      ["alBoom", "alHeight", "alDate", "alTime", "alUnit", "alQty"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("input", updateAl);
        if (el) el.addEventListener("change", updateAl);
      });
      updateAl();

      document.getElementById("alAddBtn").onclick = () => {
        const { text, qty, unit, dateRu, time } = updateAl();
        callbacks.addToCart({
          id: "al_" + Date.now(),
          name: text,
          category: "Спецтехника",
          unit: unit,
          qty: qty,
          deliveryDate: `${dateRu} ${time}`
        });
        callbacks.closeModal();
      };

      document.getElementById("alInstantBtn").onclick = () => {
        const { text, qty, unit, dateRu, time } = updateAl();
        callbacks.instantSend({
          id: "al_" + Date.now(),
          name: text,
          category: "Спецтехника",
          unit: unit,
          qty: qty,
          deliveryDate: `${dateRu} ${time}`
        });
        callbacks.closeModal();
      };
      return;
    }

    if (type === "linoleum") {
      if (titleEl) titleEl.textContent = "🪵 Линолеум — расчёт отреза";
      bodyEl.innerHTML = `
        <div class="field">
          <label>1. Название / Декор / Класс линолеума</label>
          <input type="text" id="linName" value="Линолеум коммерческий / полукоммерческий">
        </div>
        <div class="field">
          <label>2. Ширина рулона</label>
          <select id="linWidth">
            ${LINOL_WIDTHS.map(w => `<option value="${w}" ${w === "4.0 м" ? "selected" : ""}>${w}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>3. Длина отреза (м.п., с учётом запаса 10–15 см)</label>
          <input type="number" id="linLength" value="10" min="0.5" step="0.1">
        </div>
        <div class="preview-box">
          <div class="preview-label">Итоговый отрез в заявке:</div>
          <div class="preview-text" id="linPreview"></div>
        </div>
        <button type="button" class="btn-primary" id="linAddBtn">＋ Добавить в корзину</button>
      `;

      const updateLin = () => {
        const name = document.getElementById("linName").value.trim() || "Линолеум";
        const widthStr = document.getElementById("linWidth").value;
        const widthNum = parseFloat(widthStr) || 4;
        const lengthNum = Math.max(0.5, parseFloat(document.getElementById("linLength").value) || 1);
        const area = Math.round(widthNum * lengthNum * 100) / 100;
        const text = `${name} (рулон ширина ${widthStr} × длина ${lengthNum} м.п.)`;
        document.getElementById("linPreview").textContent = `${text} — ${area} м²`;
        return { text, area };
      };

      ["linName", "linWidth", "linLength"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("input", updateLin);
        if (el) el.addEventListener("change", updateLin);
      });
      updateLin();

      document.getElementById("linAddBtn").onclick = () => {
        const { text, area } = updateLin();
        callbacks.addToCart({
          id: "lin_" + Date.now(),
          name: text,
          category: "Напольные покрытия",
          unit: "м²",
          qty: area
        });
        callbacks.closeModal();
      };
      return;
    }

    if (type === "tile") {
      if (titleEl) titleEl.textContent = "🧱 Плитка / Керамогранит — расчёт";
      bodyEl.innerHTML = `
        <div class="field">
          <label>1. Название / Размер плитки</label>
          <input type="text" id="tileName" value="Плитка керамическая / керамогранит">
        </div>
        <div class="field">
          <label>2. Чистая площадь по замерам (м²)</label>
          <input type="number" id="tileArea" value="20" min="0.5" step="0.1">
        </div>
        <div class="field">
          <label>3. Запас на подрезку</label>
          <select id="tileMargin">
            ${TILE_MARGINS.map(m => `<option value="${m.pct}" ${m.pct === 10 ? "selected" : ""}>${m.label}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>4. Площадь в 1 упаковке м² (необязательно — для расчёта пачек)</label>
          <input type="number" id="tilePack" value="" min="0" step="0.01">
        </div>
        <div class="preview-box">
          <div class="preview-label">Итог в заявке:</div>
          <div class="preview-text" id="tilePreview"></div>
        </div>
        <button type="button" class="btn-primary" id="tileAddBtn">＋ Добавить в корзину</button>
      `;

      const updateTile = () => {
        const name = document.getElementById("tileName").value.trim() || "Плитка";
        const rawArea = Math.max(0.5, parseFloat(document.getElementById("tileArea").value) || 1);
        const pct = parseFloat(document.getElementById("tileMargin").value) || 0;
        const pack = parseFloat(document.getElementById("tilePack").value) || 0;
        const totalArea = Math.round(rawArea * (1 + pct / 100) * 100) / 100;

        if (pack > 0) {
          const packs = Math.ceil(totalArea / pack);
          const factArea = Math.round(packs * pack * 100) / 100;
          const text = `${name} (${rawArea} м² + ${pct}% запас = ${factArea} м²)`;
          document.getElementById("tilePreview").textContent = `${text} — ${packs} уп.`;
          return { text, qty: packs, unit: "уп." };
        } else {
          const text = `${name} (${rawArea} м² + ${pct}% запас)`;
          document.getElementById("tilePreview").textContent = `${text} — ${totalArea} м²`;
          return { text, qty: totalArea, unit: "м²" };
        }
      };

      ["tileName", "tileArea", "tileMargin", "tilePack"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("input", updateTile);
        if (el) el.addEventListener("change", updateTile);
      });
      updateTile();

      document.getElementById("tileAddBtn").onclick = () => {
        const { text, qty, unit } = updateTile();
        callbacks.addToCart({
          id: "tile_" + Date.now(),
          name: text,
          category: "Плитка",
          unit: unit,
          qty: qty
        });
        callbacks.closeModal();
      };
    }
  }

  return {
    getSpecialCardsForCategory,
    renderModalContent
  };
})();
