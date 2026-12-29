(function() {
  window.SM_SPECIALS = {
    doorEntryModels: [
      "Двері метал/метал ТехноНова сірий темний (Бюджет)",
      "Двері метал/мдф БЦ-132 Чорний муар / Венге (Стандарт)",
      "Двері мдф/мдф ПО-361 Q Оксид темний / Оксид світлий (Преміум)"
    ],
    doorEntrySizes: [
      "860 × 2050 мм",
      "960 × 2050 мм",
      "Свой нестандартный размер"
    ],
    doorOpenings: [
      "Левая (петли слева)",
      "Правая (петли справа)"
    ],
    doorRoomModels: [
      "Гладкое полотно (Белый мат)",
      "Гладкое полотно (Серый графит / Антрацит)",
      "Гладкое полотно (Кашемир / Слоновая кость)",
      "Сборное с горизонтальными вставками (Дуб сонома / Венге)",
      "Сборное со стеклом сатин (Белый / Серый)",
      "Сборное с черным стеклом (Графит / Лофт)",
      "Ввод модели и цвета вручную"
    ],
    doorRoomSizes: [
      "600 × 2000 мм",
      "700 × 2000 мм",
      "800 × 2000 мм",
      "900 × 2000 мм",
      "1200 × 2040 мм (полуторная)",
      "Свой нестандартный размер"
    ],
    doorCasings: [
      "С одной стороны (2.5 шт.)",
      "С двух сторон (5 шт.)",
      "Без наличников"
    ],
    doorExtensions: [
      "Без добора",
      "100 мм",
      "150 мм",
      "200 мм",
      "300 мм",
      "400 мм"
    ],
    doorHinges: [
      "Накладные (бабочки)",
      "Врезные карточные",
      "Скрытые"
    ],
    doorHardwareColors: [
      "Черный мат",
      "Хром",
      "Графит"
    ],
    doorLocks: [
      "Замок с язычком (межкомнатный)",
      "Замок под фиксатор WC",
      "Замок с ключом (под цилиндр)",
      "Магнитный замок"
    ],
    doorHandles: [
      "В комплекте (на розетке)",
      "Без ручки"
    ],
    liftBoomTypes: [
      "Локтевая (коленчатая)",
      "Телескопическая"
    ],
    liftHeights: [
      "14 м",
      "18 м",
      "22 м",
      "26 м",
      "28 м",
      "32 м",
      "38 м",
      "45 м",
      "Своя высота стрелы"
    ],
    liftTimes: [
      "08:00",
      "08:30",
      "09:00",
      "10:00",
      "11:00",
      "12:00",
      "13:00",
      "14:00",
      "15:00",
      "16:00"
    ],
    liftDurations: [
      "1 смена (8 ч)",
      "0.5 смены (4 ч)",
      "2 смены",
      "3 смены",
      "Указать вручную"
    ]
  };

  function optHtml(arr) {
    return arr.map(function(v) {
      return '<option value="' + v.replace(/"/g, '&quot;') + '">' + v + '</option>';
    }).join('');
  }

  window.renderSpecialModals = function() {
    var S = window.SM_SPECIALS;
    var host = document.getElementById('specialModalsHost');
    if (!host) return;
    host.innerHTML =
      '<div class="modal-bg" id="entryDoorModal">' +
        '<div class="modal">' +
          '<div class="modal-hdr"><div class="modal-title">🚪 Входная дверь (3 модели поставщика)</div><button class="close-btn" onclick="closeModal(\'entryDoorModal\')">✕</button></div>' +
          '<div class="field"><label>1. Модель двери</label><select id="edModel" onchange="updateEntryDoorPreview()">' + optHtml(S.doorEntryModels) + '</select></div>' +
          '<div class="field"><label>2. Размер блока / полотна</label><select id="edSize" onchange="toggleCustomField(\'edSize\',\'edSizeCustomWrap\',\'Свой\');updateEntryDoorPreview()">' + optHtml(S.doorEntrySizes) + '</select></div>' +
          '<div class="field" id="edSizeCustomWrap" style="display:none;"><label>Укажите размер (мм)</label><input type="text" id="edSizeCustom" oninput="updateEntryDoorPreview()"></div>' +
          '<div class="field"><label>3. Сторона открывания (вид снаружи)</label><select id="edOpening" onchange="updateEntryDoorPreview()">' + optHtml(S.doorOpenings) + '</select></div>' +
          '<div class="field"><label>Количество (компл.)</label><input type="number" id="edQty" value="1" min="1" oninput="updateEntryDoorPreview()"></div>' +
          '<div class="preview-box"><div class="preview-label">В заявке будет записано так:</div><div class="preview-text" id="edPreview"></div></div>' +
          '<button class="btn-primary" onclick="addEntryDoorToCart()">Добавить в корзину</button>' +
        '</div>' +
      '</div>' +

      '<div class="modal-bg" id="roomDoorModal">' +
        '<div class="modal">' +
          '<div class="modal-hdr"><div class="modal-title">🚪 Межкомнатная дверь (комплектация)</div><button class="close-btn" onclick="closeModal(\'roomDoorModal\')">✕</button></div>' +
          '<div class="field"><label>1. Модель / Цвет полотна</label><select id="rdModel" onchange="toggleCustomField(\'rdModel\',\'rdModelCustomWrap\',\'вручную\');updateRoomDoorPreview()">' + optHtml(S.doorRoomModels) + '</select></div>' +
          '<div class="field" id="rdModelCustomWrap" style="display:none;"><label>Модель и цвет полотна</label><input type="text" id="rdModelCustom" oninput="updateRoomDoorPreview()"></div>' +
          '<div class="field"><label>2. Ширина × Высота полотна</label><select id="rdSize" onchange="toggleCustomField(\'rdSize\',\'rdSizeCustomWrap\',\'Свой\');updateRoomDoorPreview()">' + optHtml(S.doorRoomSizes) + '</select></div>' +
          '<div class="field" id="rdSizeCustomWrap" style="display:none;"><label>Укажите размер (мм)</label><input type="text" id="rdSizeCustom" oninput="updateRoomDoorPreview()"></div>' +
          '<div class="field"><label>3. Сторона открывания</label><select id="rdOpening" onchange="updateRoomDoorPreview()">' + optHtml(S.doorOpenings) + '</select></div>' +
          '<div class="field"><label>4. Наличники</label><select id="rdCasing" onchange="updateRoomDoorPreview()">' + optHtml(S.doorCasings) + '</select></div>' +
          '<div class="field"><label>5. Доборная доска</label><select id="rdExt" onchange="updateRoomDoorPreview()">' + optHtml(S.doorExtensions) + '</select></div>' +
          '<div class="field"><label>6. Петли</label><select id="rdHinge" onchange="updateRoomDoorPreview()">' + optHtml(S.doorHinges) + '</select></div>' +
          '<div class="field"><label>7. Цвет фурнитуры</label><select id="rdColor" onchange="updateRoomDoorPreview()">' + optHtml(S.doorHardwareColors) + '</select></div>' +
          '<div class="field"><label>8. Механизм замка</label><select id="rdLock" onchange="updateRoomDoorPreview()">' + optHtml(S.doorLocks) + '</select></div>' +
          '<div class="field"><label>9. Ручка на розетке</label><select id="rdHandle" onchange="updateRoomDoorPreview()">' + optHtml(S.doorHandles) + '</select></div>' +
          '<div class="field"><label>Количество (компл.)</label><input type="number" id="rdQty" value="1" min="1" oninput="updateRoomDoorPreview()"></div>' +
          '<div class="preview-box"><div class="preview-label">В заявке будет записано так:</div><div class="preview-text" id="rdPreview"></div></div>' +
          '<button class="btn-primary" onclick="addRoomDoorToCart()">Добавить в корзину</button>' +
        '</div>' +
      '</div>' +

      '<div class="modal-bg" id="liftModal">' +
        '<div class="modal">' +
          '<div class="modal-hdr"><div class="modal-title">🏗️ Автовышка — заказ техники</div><button class="close-btn" onclick="closeModal(\'liftModal\')">✕</button></div>' +
          '<div class="field"><label>1. Тип стрелы</label><select id="liftBoom" onchange="updateLiftPreview()">' + optHtml(S.liftBoomTypes) + '</select></div>' +
          '<div class="field"><label>2. Высота подъёма (метров)</label><select id="liftHeight" onchange="toggleCustomField(\'liftHeight\',\'liftHeightCustomWrap\',\'Своя\');updateLiftPreview()">' + optHtml(S.liftHeights) + '</select></div>' +
          '<div class="field" id="liftHeightCustomWrap" style="display:none;"><label>Укажите высоту стрелы (м)</label><input type="text" id="liftHeightCustom" oninput="updateLiftPreview()"></div>' +
          '<div class="field"><label>3. Дата подачи на объект</label><input type="date" id="liftDate" onchange="updateLiftPreview()"></div>' +
          '<div class="field"><label>4. Время подачи</label><select id="liftTime" onchange="updateLiftPreview()">' + optHtml(S.liftTimes) + '</select></div>' +
          '<div class="field"><label>5. Срок работы</label><select id="liftDuration" onchange="toggleCustomField(\'liftDuration\',\'liftDurationCustomWrap\',\'вручную\');updateLiftPreview()">' + optHtml(S.liftDurations) + '</select></div>' +
          '<div class="field" id="liftDurationCustomWrap" style="display:none;"><label>Укажите срок (смены / часы)</label><input type="text" id="liftDurationCustom" oninput="updateLiftPreview()"></div>' +
          '<div class="preview-box"><div class="preview-label">В заявке будет записано так:</div><div class="preview-text" id="liftPreview"></div></div>' +
          '<div style="display:flex;flex-direction:column;gap:8px;">' +
            '<button class="btn-primary" id="liftSendNowBtn" onclick="sendLiftImmediately()">🚀 Сразу отправить заявку</button>' +
            '<button class="btn-secondary" onclick="addLiftToCart()">＋ Добавить в корзину</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  };
})();
