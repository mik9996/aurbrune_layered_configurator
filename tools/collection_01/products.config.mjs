export const BODY_OPTIONS = {
  B01: { code: 'B01', label: 'Орех натуральный', mode: 'source' },
  B02: { code: 'B02', label: 'Дуб натуральный', target: [174, 133, 84], contrast: 0.58 },
  B03: { code: 'B03', label: 'Эмаль белая', target: [222, 220, 214], contrast: 0.20, smooth: true },
  B04: { code: 'B04', label: 'Эмаль оливковая', target: [91, 96, 67], contrast: 0.24, smooth: true },
  B05: { code: 'B05', label: 'Эмаль чёрная', target: [30, 30, 29], contrast: 0.34, smooth: true },
};

export const METAL_OPTIONS = {
  M01: { code: 'M01', label: 'Нержавеющая сталь · шлифовка', target: [157, 159, 160], contrast: 0.78 },
  M02: { code: 'M02', label: 'Нержавеющая сталь · полировка', target: [191, 193, 194], contrast: 1.32 },
  M03: { code: 'M03', label: 'Нержавеющая сталь · Cloud', target: [161, 164, 164], contrast: 0.64, pattern: 'cloud', disabled: true, note: 'Нужен утверждённый физический образец Cloud.' },
  M04: { code: 'M04', label: 'Латунь · шлифовка', target: [177, 133, 65], contrast: 0.74 },
  M05: { code: 'M05', label: 'Латунь · полировка', target: [204, 157, 75], contrast: 1.22 },
  M06: { code: 'M06', label: 'Латунь · патина', mode: 'source' },
  M07: { code: 'M07', label: 'Медь · шлифовка', target: [177, 88, 54], contrast: 0.78 },
  M08: { code: 'M08', label: 'Медь · полировка', target: [207, 105, 63], contrast: 1.28 },
  M09: { code: 'M09', label: 'Медь · патина', target: [109, 68, 49], contrast: 0.72, pattern: 'patina' },
};

export const STONE_OPTIONS = {
  S01: { code: 'S01', label: 'Мрамор белый · 20 мм', target: [215, 214, 208], contrast: 0.22, thicknessMm: 20 },
  S02: { code: 'S02', label: 'Мрамор чёрный · 20 мм', mode: 'source', thicknessMm: 20 },
};

export const UPHOLSTERY_OPTIONS = {
  U01: { code: 'U01', label: 'Ткань greige · визуальный образец', mode: 'source', approval: 'VISUAL_SAMPLE_NOT_APPROVED' },
  U02: { code: 'U02', label: 'Ткань ivory · визуальный образец', target: [224, 218, 205], contrast: 0.38, smooth: true, approval: 'VISUAL_SAMPLE_NOT_APPROVED' },
  U03: { code: 'U03', label: 'Ткань olive taupe · визуальный образец', target: [126, 122, 96], contrast: 0.48, smooth: true, approval: 'VISUAL_SAMPLE_NOT_APPROVED' },
};

const poly = (points) => ({ type: 'polygon', points });
const rect = (x, y, width, height) => ({ type: 'rect', x, y, width, height });
const ellipse = (cx, cy, rx, ry) => ({ type: 'ellipse', cx, cy, rx, ry });

export const INTERIOR_SCENES = {
  'SCN-INTERIOR-SID-01': {
    role: 'INTERIOR_SINGLE',
    source: '05_sideboard_interior.png',
    products: ['AUR-SID-01-R1'],
    status: 'READY',
    compositingOrder: ['background', 'base', 'BODY', 'METAL', 'STONE', 'HANDLE'],
    supportedHandleGeometry: ['H0', 'HR', 'HB'],
    note: 'Полная интерьерная visual-demo сцена sideboard R1: BODY/METAL/STONE и H0/HR/HB подключаются из внешнего pixel-locked manifest.',
  },
  'SCN-INTERIOR-COF-01': {
    role: 'INTERIOR_SINGLE',
    source: '06_coffee_table_interior.png',
    products: ['AUR-COF-01'],
    status: 'READY',
    idMap: 'interiors/06_coffee_table_interior_ID.png',
    note: 'Dedicated interior visual-demo: BODY/METAL/STONE переключаются по RGB material-ID; bowl и декор остаются исходными.',
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.42, grow: 1, close: 2, fillHoles: 900,
        seeds: [[650, 650], [980, 635]],
        include: [
          poly([[570, 645], [1147, 598], [1147, 651], [570, 687]]),
          poly([[570, 645], [843, 622], [843, 671], [570, 687]]),
        ],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.42, grow: 1, close: 2, fillHoles: 500,
        seeds: [[400, 700], [1200, 650], [850, 640]],
        include: [
          poly([[274, 610], [570, 645], [570, 869], [401, 891], [245, 756], [274, 731]]),
          poly([[1146, 596], [1245, 577], [1245, 751], [1264, 759], [1146, 778]]),
          poly([[840, 617], [858, 615], [858, 668], [840, 670]]),
        ],
      },
      STONE: {
        idChannel: 'b', idInset: 1,
        library: 'STONE', gate: 'stone', feather: 0.42, grow: 1, close: 2, fillHoles: 900,
        seeds: [[900, 520]],
        include: [poly([[251, 527], [500, 472], [1084, 470], [1272, 538], [1269, 562], [1166, 604], [438, 650], [251, 555]])],
        exclude: [poly([[489, 506], [548, 493], [668, 494], [735, 517], [731, 542], [673, 562], [548, 559], [498, 540]])],
      },
    },
  },
  'SCN-INTERIOR-SHL-01': {
    role: 'INTERIOR_SINGLE',
    source: '07_shelving_interior.png',
    products: ['AUR-SHL-01'],
    status: 'READY',
    idMap: 'interiors/07_shelving_interior_ID.png',
    note: 'Dedicated interior visual-demo: BODY/METAL/STONE переключаются по RGB material-ID; стекло, тёмные полки и декор остаются исходными.',
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.38, grow: 1, close: 2, fillHoles: 900,
        seeds: [[650, 550], [370, 980]],
        include: [
          poly([[471, 466], [829, 470], [829, 649], [471, 644]]),
          poly([[239, 850], [510, 850], [510, 1133], [239, 1133]]),
        ],
      },
      STONE: {
        idChannel: 'b', idInset: 1,
        library: 'STONE', gate: 'stone', feather: 0.38, grow: 1, close: 2, fillHoles: 800,
        seeds: [[600, 1000]],
        include: [poly([[565, 835], [636, 835], [636, 1262], [565, 1262]])],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.34, grow: 1, median: 0, close: 2, fillHoles: 300,
        seeds: [[230, 270], [230, 650], [820, 500], [600, 850], [800, 1200]],
        include: [rect(180, 238, 675, 1085)],
      },
    },
  },
  'SCN-INTERIOR-CNS-01': {
    role: 'INTERIOR_SINGLE',
    source: '08_console_interior.png',
    products: ['AUR-CNS-01'],
    status: 'READY',
    idMap: 'interiors/08_console_interior_ID.png',
    note: 'Dedicated interior visual-demo: BODY/METAL/STONE переключаются по RGB material-ID; bowl и декор остаются исходными.',
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.42, grow: 1, close: 2, fillHoles: 900,
        seeds: [[750, 450]],
        include: [poly([[479, 410], [1202, 436], [1202, 516], [479, 481]])],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.42, grow: 1, close: 2, fillHoles: 500,
        seeds: [[460, 600], [1250, 600], [750, 520]],
        include: [
          poly([[444, 389], [479, 402], [479, 793], [442, 810]]),
          poly([[479, 482], [574, 495], [574, 752], [479, 809]]),
          poly([[1203, 424], [1239, 431], [1239, 905], [1190, 928], [1203, 516]]),
          poly([[1239, 431], [1303, 415], [1303, 927], [1239, 905]]),
          poly([[479, 480], [1203, 513], [1203, 542], [479, 501]]),
        ],
      },
      STONE: {
        idChannel: 'b', idInset: 1,
        library: 'STONE', gate: 'stone', feather: 0.42, grow: 1, close: 2, fillHoles: 900,
        seeds: [[900, 400]],
        include: [poly([[469, 376], [584, 358], [1120, 381], [1291, 405], [1298, 429], [1222, 451], [469, 406]])],
        exclude: [poly([[596, 344], [625, 331], [708, 329], [741, 342], [739, 366], [710, 382], [626, 381], [600, 367]])],
      },
    },
  },
  'SCN-INTERIOR-BEDROOM-01': {
    role: 'INTERIOR_GROUP',
    source: '14_bedroom_interior.png',
    products: ['AUR-BED-01', 'AUR-BST-01'],
    status: 'READY',
    idMap: 'interiors/14_bedroom_interior_ID.png',
    compositingOrder: ['background', 'base', 'BODY', 'METAL', 'STONE', 'UPHOLSTERY', 'HANDLE'],
    supportedHandleGeometry: ['H0', 'HR', 'HB'],
    handleSources: {
      H0: 'work/imagegen/bedroom_interior_handles/14_bedroom_interior_H0_generated.png',
      HB: 'work/imagegen/bedroom_interior_handles/14_bedroom_interior_HB_generated.png',
    },
    handleRois: [
      { x0: 260, y0: 530, x1: 350, y1: 600 },
      { x0: 1295, y0: 585, x1: 1410, y1: 660 },
    ],
    handleCleanupShapes: [
      ellipse(307, 566, 25, 27),
      ellipse(1352, 622, 29, 28),
    ],
    handleCleanupFeather: 2.1,
    handleGeometryRois: {
      HR: [
        { x0: 280, y0: 540, x1: 336, y1: 594 },
        { x0: 1322, y0: 596, x1: 1381, y1: 649 },
      ],
      HB: [
        { x0: 270, y0: 546, x1: 351, y1: 591 },
        { x0: 1306, y0: 601, x1: 1409, y1: 646 },
      ],
    },
    handleNote: 'H0/HR/HB switch from pixel-registered local layers inside two approved facade ROIs.',
    note: 'Групповая интерьерная visual-demo сцена: отделка синхронно применяется к кровати и тумбам; ручки H0/HR/HB переключаются локальными зарегистрированными слоями.',
    zones: {
      BODY: { library: 'BODY', idChannel: 'r', idInset: 1, feather: 0.62 },
      METAL: { library: 'METAL', idChannel: 'g', idInset: 1, feather: 0.62 },
      STONE: { library: 'STONE', idChannel: 'b', idInset: 1, feather: 0.62 },
      UPHOLSTERY: { library: 'UPHOLSTERY', idColor: [255, 0, 255], idInset: 1, feather: 0.62 },
    },
  },
  'SCN-INTERIOR-LIVING-01': {
    role: 'INTERIOR_GROUP',
    source: '15_living_room_collection_interior.png',
    products: ['AUR-COF-01', 'AUR-SHL-01', 'AUR-SDT-01-RF'],
    status: 'READY',
    idMap: 'interiors/15_living_room_collection_interior_ID.png',
    note: 'Групповая интерьерная visual-demo сцена: BODY/METAL/STONE синхронно применяются к журнальному, приставному столам и стеллажу.',
    zones: {
      BODY: { library: 'BODY', idChannel: 'r', idInset: 1, feather: 0.62 },
      METAL: { library: 'METAL', idChannel: 'g', idInset: 1, feather: 0.62 },
      STONE: { library: 'STONE', idChannel: 'b', idInset: 1, feather: 0.62 },
    },
  },
  'SCN-INTERIOR-DINING-01': {
    role: 'INTERIOR_GROUP',
    source: '16_dining_room_collection_interior.png',
    products: ['AUR-DIN-TBL-01', 'AUR-DIN-CHR-01', 'AUR-SID-01-R1'],
    status: 'READY',
    idMap: 'interiors/16_dining_room_collection_interior_ID.png',
    note: 'Групповая интерьерная visual-demo сцена: выбранные отделки синхронно применяются к столу, стульям и буфету; ручки буфета остаются HR.',
    zones: {
      BODY: { library: 'BODY', idChannel: 'r', idInset: 1, feather: 0.62 },
      METAL: { library: 'METAL', idChannel: 'g', idInset: 1, feather: 0.62 },
      STONE: { library: 'STONE', idChannel: 'b', idInset: 1, feather: 0.62 },
      UPHOLSTERY: { library: 'UPHOLSTERY', idColor: [255, 0, 255], idInset: 1, feather: 0.62 },
    },
  },
};

export const PRODUCTS = {
  'AUR-SID-01-R1': {
    familyId: 'AUR-SID-01',
    revisionId: 'AUR-SID-01-R1',
    name: 'Буфет AURBRUNE',
    category: { code: 'STORAGE/SIDEBOARD', label: 'Буфет' },
    description: 'Пятисекционный буфет с камнем 20 мм, металлическим полем и тремя подтверждёнными геометриями ручек.',
    dimensions: { status: 'LOCKED', display: '1850 × 480 × 760 мм', widthMm: 1850, depthMm: 480, heightMm: 760 },
    status: 'EXTERNAL_LAYER_DEMO_READY',
    manifestReference: '../../layers/manifest.json',
    sources: ['01_sideboard.png', '01a_sideboard_round_split_handle.png', '01b_sideboard_bridge_handles.png'],
    interiorScenes: ['SCN-INTERIOR-SID-01', 'SCN-INTERIOR-DINING-01'],
    blockers: ['Изделие не имеет производственного допуска.'],
  },

  'AUR-COF-01': {
    familyId: 'AUR-COF-01',
    name: 'Журнальный стол AURBRUNE',
    category: { code: 'TABLE/COFFEE_TABLE', label: 'Журнальный стол' },
    description: 'Низкий стол с мраморной столешницей, ореховым лотком и складчатыми металлическими опорами.',
    dimensions: { status: 'DRAFT', display: '1200 × 750 × 370 мм', widthMm: 1200, depthMm: 750, heightMm: 370 },
    status: 'LAYER_DEMO_READY',
    source: '02_coffee_table.png',
    idMap: '02_coffee_table_ID.png',
    pendingGroups: {
      BODY: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска не прошла spill QA; нужен material-ID pass.' },
      METAL: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска не прошла edge QA; нужен material-ID pass.' },
      STONE: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска дала halo по кромке; нужен material-ID pass.' },
    },
    interiorScenes: ['SCN-INTERIOR-COF-01', 'SCN-INTERIOR-LIVING-01'],
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.48, grow: 1, close: 2, fillHoles: 900,
        seeds: [[500, 515], [850, 550]],
        include: [
          poly([[303, 476], [1043, 527], [1043, 579], [303, 531]]),
          poly([[303, 548], [1043, 605], [1043, 638], [303, 575]]),
        ],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.46, grow: 1, close: 2, fillHoles: 500,
        seeds: [[220, 550], [1120, 700], [1300, 600], [684, 540]],
        include: [
          poly([[164, 461], [301, 474], [301, 712], [283, 727], [141, 705], [163, 694]]),
          poly([[1043, 554], [1196, 558], [1196, 814], [1175, 847], [1057, 829], [1043, 806]]),
          poly([[1196, 552], [1367, 473], [1366, 695], [1398, 704], [1202, 848], [1196, 814]]),
          poly([[673, 514], [694, 516], [694, 592], [673, 589]]),
        ],
      },
      STONE: {
        idChannel: 'b', idInset: 1,
        library: 'STONE', gate: 'stone', feather: 0.48, grow: 1, close: 2, fillHoles: 1200,
        seeds: [[700, 420]],
        include: [poly([[129, 414], [367, 338], [1374, 400], [1399, 414], [1393, 451], [1203, 565], [165, 464], [129, 451]])],
      },
    },
    fixedGroups: { HANDLE: { status: 'N_A', note: 'В утверждённом предметном источнике накладная ручка отсутствует.' } },
    blockers: ['HR/HB не отрисованы и не утверждены.', 'Конфликт проектных размеров со старым brief.'],
  },

  'AUR-SHL-01': {
    familyId: 'AUR-SHL-01',
    name: 'Стеллаж AURBRUNE',
    category: { code: 'STORAGE/SHELVING', label: 'Стеллаж' },
    description: 'Асимметричный высокий стеллаж с латунной рамой, ореховыми модулями, тёмными полками и стеклом.',
    dimensions: { status: 'DRAFT', display: '1700 × 420 × 2200 мм', widthMm: 1700, depthMm: 420, heightMm: 2200 },
    status: 'LAYER_DEMO_READY',
    source: '03_shelving_unit.png',
    idMap: '03_shelving_unit_ID.png',
    interiorScenes: ['SCN-INTERIOR-SHL-01', 'SCN-INTERIOR-LIVING-01'],
    pendingGroups: {
      BODY: { status: 'PENDING_MASK_REVIEW', note: 'Ореховые модули различимы, но маска должна быть проверена вместе с теневыми нишами.' },
      METAL: { status: 'PENDING_MASK_REVIEW', note: 'Тонкая рама требует OBJECT_ID/Cryptomatte pass; RGB threshold недостаточно надёжен.' },
      STONE: { status: 'PENDING_MASK_REVIEW', note: 'Вертикальная вставка различима, но должна быть выпущена отдельным material-ID pass.' },
      GLASS: { status: 'FIXED', note: 'Только исходное стекло G01; прозрачность и отражения не перекрашиваются.', options: { G01: { code: 'G01', label: 'Стекло исходное', enabled: true, asset: null } } },
      HANDLE: { status: 'N_A', note: 'В каноническом источнике накладные ручки отсутствуют.' },
    },
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.40, grow: 1, close: 2, fillHoles: 1200,
        seeds: [[650, 500], [430, 500], [350, 950], [170, 950]],
        include: [
          poly([[402, 405], [468, 412], [468, 616], [402, 606]]),
          poly([[467, 413], [898, 429], [898, 617], [467, 608]]),
          poly([[139, 820], [207, 836], [207, 1137], [139, 1117]]),
          poly([[205, 837], [526, 843], [526, 1136], [205, 1137]]),
        ],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.34, grow: 1, median: 0, close: 2, fillHoles: 300,
        seeds: [[200, 190], [190, 500], [900, 500], [600, 220], [600, 800], [850, 1000], [300, 1280]],
        include: [rect(132, 164, 780, 1198)],
      },
      STONE: {
        idChannel: 'b', idInset: 1,
        library: 'STONE', gate: 'stone', feather: 0.38, grow: 1, close: 2, fillHoles: 900,
        seeds: [[620, 1000]],
        include: [poly([[585, 823], [660, 825], [660, 1264], [585, 1264]])],
      },
    },
    fixedGroups: {
      GLASS: { status: 'FIXED', note: 'Стекло G01, отражения и прозрачность остаются исходными.' },
      HANDLE: { status: 'N_A', note: 'Накладные ручки отсутствуют.' },
    },
    blockers: ['Стекло G01 остаётся фиксированным до отдельного reflection/refraction pass.', 'Конфликт размеров со старым brief.'],
  },

  'AUR-CNS-01': {
    familyId: 'AUR-CNS-01',
    name: 'Консоль AURBRUNE',
    category: { code: 'TABLE/CONSOLE', label: 'Консоль' },
    description: 'Тонкая консоль с мрамором 20 мм, ореховым фасадом и металлическим порталом.',
    dimensions: { status: 'DRAFT', display: '1600 × 380 × 820 мм', widthMm: 1600, depthMm: 380, heightMm: 820 },
    status: 'LAYER_DEMO_READY',
    source: '04_console.png',
    idMap: '04_console_ID.png',
    pendingGroups: {
      BODY: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска не прошла overlap QA; нужен material-ID pass.' },
      METAL: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска дала spill у опор; нужен material-ID pass.' },
      STONE: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска дала halo по кромке; нужен material-ID pass.' },
    },
    interiorScenes: ['SCN-INTERIOR-CNS-01'],
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.46, grow: 1, close: 2, fillHoles: 1200,
        seeds: [[600, 300]],
        include: [poly([[214, 247], [1202, 283], [1202, 439], [214, 359]])],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.44, grow: 1, close: 2, fillHoles: 500,
        seeds: [[190, 500], [1250, 500], [700, 400]],
        include: [
          poly([[165, 232], [214, 240], [214, 786], [197, 806], [168, 804]]),
          poly([[214, 374], [348, 389], [348, 735], [214, 786]]),
          poly([[1215, 268], [1267, 277], [1267, 918], [1195, 940], [1214, 439]]),
          poly([[1267, 277], [1348, 244], [1347, 862], [1267, 918]]),
          poly([[214, 351], [1213, 430], [1213, 468], [214, 375]]),
        ],
      },
      STONE: {
        idChannel: 'b', idInset: 1,
        library: 'STONE', gate: 'stone', feather: 0.46, grow: 1, close: 2, fillHoles: 900,
        seeds: [[700, 230]],
        include: [poly([[199, 216], [309, 190], [1324, 228], [1329, 267], [1277, 298], [212, 257], [199, 239]])],
      },
    },
    fixedGroups: { HANDLE: { status: 'FIXED', note: 'Только интегрированный захват H0; HR/HB source renders отсутствуют.', geometries: { H0: { label: 'Интегрированный захват', options: { HF00: { code: 'HF00', label: 'Без накладной ручки', enabled: true, asset: null } } } } } },
    blockers: ['HR/HB упомянуты в черновом ТЗ, но не отрисованы и недоступны.'],
  },

  'AUR-BED-01': {
    familyId: 'AUR-BED-01',
    name: 'Кровать AURBRUNE',
    category: { code: 'BEDROOM/BED', label: 'Кровать' },
    description: 'Кровать с ореховым корпусом, патинированными металлическими крыльями и мягким двухпанельным изголовьем.',
    dimensions: { status: 'DRAFT', display: '2380 × 2200 × 1260 мм', widthMm: 2380, depthMm: 2200, heightMm: 1260 },
    status: 'LAYER_DEMO_READY',
    source: '09_bed.png',
    idMap: '09_bed_ID.png',
    pendingGroups: {
      BODY: { status: 'PENDING_MASK_REVIEW', note: 'Сложные перекрытия постельным бельём требуют OBJECT_ID/material-ID pass.' },
      METAL: { status: 'PENDING_MASK_REVIEW', note: 'Крылья и цоколь частично перекрыты корпусом и требуют ID pass.' },
      UPHOLSTERY: { status: 'PENDING_SOURCE_RENDER', note: 'U01–U03 не включаются до утверждения ткани и отдельного upholstery pass.' },
      STONE: { status: 'N_A', note: 'Камень в конструкции кровати отсутствует.' },
      HANDLE: { status: 'N_A', note: 'Накладные ручки отсутствуют.' },
    },
    interiorScenes: ['SCN-INTERIOR-BEDROOM-01'],
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.46, grow: 1, close: 2, fillHoles: 1200,
        seeds: [[700, 300], [515, 400], [1310, 400], [600, 760], [1100, 750]],
        include: [
          poly([[506, 282], [1324, 290], [1324, 311], [506, 306]]),
          poly([[506, 295], [529, 306], [529, 527], [506, 529]]),
          poly([[879, 309], [894, 309], [894, 523], [879, 519]]),
          poly([[1300, 309], [1324, 300], [1324, 708], [1300, 690]]),
          poly([[40, 670], [901, 746], [901, 844], [40, 746]]),
          poly([[901, 746], [1303, 624], [1303, 686], [901, 844]]),
        ],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.44, grow: 1, close: 2, fillHoles: 500,
        seeds: [[460, 400], [1370, 400], [500, 850], [1100, 850]],
        include: [
          poly([[421, 284], [506, 284], [506, 526], [421, 527]]),
          poly([[1324, 291], [1431, 293], [1431, 746], [1324, 714]]),
          poly([[105, 750], [870, 817], [870, 923], [105, 797]]),
          poly([[870, 817], [1257, 739], [1257, 878], [870, 923]]),
        ],
      },
      UPHOLSTERY: {
        idColor: [255, 0, 255], idInset: 1,
        library: 'UPHOLSTERY', gate: 'upholstery', feather: 0.48, grow: 1, close: 2, fillHoles: 1200,
        seeds: [[700, 380], [1050, 380]],
        include: [
          poly([[528, 309], [878, 312], [878, 458], [528, 456]]),
          poly([[893, 312], [1300, 313], [1300, 469], [893, 459]]),
        ],
      },
    },
    fixedGroups: {
      STONE: { status: 'N_A', note: 'Камень в конструкции кровати отсутствует.' },
      HANDLE: { status: 'N_A', note: 'Накладные ручки отсутствуют.' },
    },
    blockers: ['U01–U03 являются визуальными образцами; коллекция ткани не утверждена.', 'Нет отдельного интерьерного кадра кровати.'],
  },

  'AUR-BST-01': {
    familyId: 'AUR-BST-01',
    sides: ['L', 'R'],
    canonicalSkus: ['AUR-BST-01-L', 'AUR-BST-01-R'],
    name: 'Парные прикроватные тумбы AURBRUNE',
    category: { code: 'STORAGE/BEDSIDE_TABLE', label: 'Прикроватные тумбы' },
    description: 'Зеркальная пара тумб с ореховыми ящиками, камнем 20 мм и тремя подтверждёнными вариантами ручек.',
    dimensions: { status: 'DRAFT', display: '650 × 460 × 600 мм каждая', widthMm: 650, depthMm: 460, heightMm: 600 },
    status: 'LAYER_DEMO_READY',
    source: '10_bedside_tables_base.png',
    idMap: '10_bedside_tables_base_ID.png',
    pendingGroups: {
      BODY: { status: 'PENDING_MASK_REVIEW', note: 'RGB-маска внутренних ниш не прошла фотометрический QA.' },
      METAL: { status: 'PENDING_MASK_REVIEW', note: 'RGB-маска рам/интегрированных линий требует ID pass.' },
      STONE: { status: 'PENDING_MASK_REVIEW', note: 'RGB-маска дала halo по кромке; нужен material-ID pass.' },
    },
    handleSources: { HR: '10a_bedside_tables_round_handles.png', HB: '10b_bedside_tables_bridge_handles.png' },
    handleRois: {
      HR: [
        { x0: 414, y0: 442, x1: 507, y1: 530 },
        { x0: 1025, y0: 442, x1: 1119, y1: 530 },
      ],
      HB: [
        { x0: 386, y0: 456, x1: 528, y1: 511 },
        { x0: 998, y0: 456, x1: 1142, y1: 511 },
      ],
    },
    interiorScenes: ['SCN-INTERIOR-BEDROOM-01'],
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.46, grow: 1, close: 2, fillHoles: 1200,
        seeds: [[400, 470], [400, 600], [1050, 470], [1050, 600]],
        include: [
          poly([[237, 429], [657, 429], [657, 519], [237, 544]]),
          poly([[238, 548], [568, 547], [568, 633], [238, 649]]),
          poly([[568, 547], [657, 545], [657, 650], [568, 633]]),
          poly([[229, 648], [658, 647], [658, 683], [229, 712]]),
          poly([[872, 429], [1294, 429], [1294, 519], [872, 544]]),
          poly([[873, 548], [1198, 547], [1198, 633], [873, 649]]),
          poly([[1198, 547], [1294, 545], [1294, 650], [1198, 633]]),
          poly([[870, 648], [1300, 649], [1300, 712], [870, 683]]),
        ],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.44, grow: 1, close: 2, fillHoles: 500,
        seeds: [[150, 500], [1380, 500], [450, 535], [1050, 535]],
        include: [
          poly([[100, 405], [231, 418], [231, 781], [198, 784], [100, 730]]),
          poly([[1297, 418], [1423, 405], [1423, 731], [1325, 784], [1297, 781]]),
          poly([[236, 518], [657, 518], [657, 548], [236, 560]]),
          poly([[872, 518], [1294, 518], [1294, 548], [872, 559]]),
        ],
      },
      STONE: {
        idChannel: 'b', idInset: 1,
        library: 'STONE', gate: 'stone', feather: 0.46, grow: 1, close: 2, fillHoles: 900,
        seeds: [[400, 410], [1050, 410]],
        include: [
          poly([[120, 391], [394, 376], [672, 405], [672, 436], [228, 438], [120, 412]]),
          poly([[856, 404], [1004, 376], [1404, 393], [1404, 421], [1297, 438], [856, 435]]),
        ],
      },
    },
    blockers: ['Для одиночных SKU нужны отдельные зарегистрированные кадры L и R.', 'В групповом интерьере есть только HR.'],
  },

  'AUR-SDT-01-RF': {
    familyId: 'AUR-SDT-01',
    revisionId: 'AUR-SDT-01-RF',
    name: 'Усиленный приставной столик AURBRUNE',
    category: { code: 'TABLE/SIDE_TABLE', label: 'Приставной столик' },
    description: 'Усиленная версия C-столика с замкнутым металлическим контуром, задней стойкой и камнем 20 мм.',
    dimensions: { status: 'DRAFT', display: '500 × 450 × 650 мм', widthMm: 500, depthMm: 450, heightMm: 650 },
    status: 'LAYER_DEMO_READY',
    source: '11a_side_table_reinforced.png',
    idMap: '11a_side_table_reinforced_ID.png',
    pendingGroups: {
      BODY: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска не выпускается без общего material-ID pass.' },
      METAL: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска дала spill у основания; нужен material-ID pass.' },
      STONE: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска дала halo по кромке; нужен material-ID pass.' },
    },
    rejectedSources: ['11_side_table.png'],
    interiorScenes: ['SCN-INTERIOR-LIVING-01'],
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.46, grow: 1, close: 2, fillHoles: 900,
        seeds: [[800, 350]],
        include: [poly([[668, 336], [1098, 303], [1098, 378], [676, 423]])],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.44, grow: 1, close: 2, fillHoles: 500,
        seeds: [[550, 500], [800, 850], [980, 500], [910, 350]],
        include: [
          poly([[437, 269], [677, 339], [677, 932], [438, 786]]),
          poly([[675, 704], [1083, 783], [1083, 878], [677, 933]]),
          poly([[946, 382], [1021, 376], [1021, 756], [946, 739]]),
          rect(898, 322, 30, 78),
        ],
      },
      STONE: {
        idChannel: 'b', idInset: 1,
        library: 'STONE', gate: 'stone', feather: 0.46, grow: 1, close: 2, fillHoles: 900,
        seeds: [[800, 240]],
        include: [poly([[437, 217], [878, 187], [1120, 240], [1120, 285], [672, 320], [437, 257]])],
      },
    },
    fixedGroups: { HANDLE: { status: 'N_A', note: 'Центральная металлическая деталь фиксирована как акцент, не отдельная геометрия ручки.' } },
    blockers: ['Инженерная проверка усиленной конструкции и испытание нагрузкой открыты.', 'Отдельный интерьерный кадр отсутствует.'],
  },

  'AUR-DIN-TBL-01': {
    familyId: 'AUR-DIN-TBL-01',
    name: 'Обеденный стол AURBRUNE',
    category: { code: 'TABLE/DINING_TABLE', label: 'Обеденный стол' },
    description: 'Обеденный стол на двух металлических порталах с ореховой продольной связью и мрамором 20 мм.',
    dimensions: { status: 'DRAFT', display: '2400 × 1050 × 760 мм', widthMm: 2400, depthMm: 1050, heightMm: 760 },
    status: 'LAYER_DEMO_READY',
    source: '12_dining_table.png',
    idMap: '12_dining_table_ID.png',
    pendingGroups: {
      BODY: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска дала spill над царгой; нужен material-ID pass.' },
      METAL: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска центрального акцента не прошла overlap QA.' },
      STONE: { status: 'PENDING_MASK_REVIEW', note: 'Пробная RGB-маска дала halo по кромке; нужен material-ID pass.' },
    },
    interiorScenes: ['SCN-INTERIOR-DINING-01'],
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.46, grow: 1, close: 2, fillHoles: 900,
        seeds: [[600, 540], [900, 550]],
        include: [poly([[420, 499], [1092, 516], [1092, 588], [420, 560]])],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.44, grow: 1, close: 2, fillHoles: 500,
        seeds: [[380, 600], [1150, 650], [760, 540]],
        include: [
          poly([[300, 466], [478, 474], [478, 742], [360, 780], [248, 764], [300, 716]]),
          poly([[1087, 501], [1244, 507], [1244, 832], [1172, 871], [1048, 853], [1087, 807]]),
          rect(745, 503, 35, 90),
        ],
      },
      STONE: {
        idChannel: 'b', idInset: 1,
        library: 'STONE', gate: 'stone', feather: 0.46, grow: 1, close: 2, fillHoles: 1200,
        seeds: [[800, 450]],
        include: [poly([[84, 432], [319, 396], [1439, 438], [1467, 452], [1456, 484], [1358, 520], [1045, 508], [84, 454]])],
      },
    },
    fixedGroups: { HANDLE: { status: 'N_A', note: 'Ручки отсутствуют.' } },
    blockers: ['Отдельный интерьерный кадр отсутствует.', 'Изделие не имеет производственного допуска.'],
  },

  'AUR-DIN-CHR-01': {
    familyId: 'AUR-DIN-CHR-01',
    name: 'Обеденный стул AURBRUNE',
    category: { code: 'SEATING/DINING_CHAIR', label: 'Обеденный стул' },
    description: 'Стул с ореховой спинкой, металлической рамой и мягким сиденьем.',
    dimensions: { status: 'DRAFT', display: '540 × 600 × 830 мм', widthMm: 540, depthMm: 600, heightMm: 830 },
    status: 'LAYER_DEMO_READY',
    source: '13_dining_chair.png',
    idMap: '13_dining_chair_ID.png',
    pendingGroups: {
      BODY: { status: 'PENDING_MASK_REVIEW', note: 'Спинка и царги пересекаются с металлической рамой; требуется ID pass.' },
      METAL: { status: 'PENDING_MASK_REVIEW', note: 'Тонкие стойки и перекрытия требуют OBJECT_ID/material-ID pass.' },
      UPHOLSTERY: { status: 'PENDING_SOURCE_RENDER', note: 'U01–U03 не включаются до утверждения ткани и отдельного upholstery pass.' },
      STONE: { status: 'N_A', note: 'Камень отсутствует.' },
      HANDLE: { status: 'N_A', note: 'Ручки отсутствуют.' },
    },
    interiorScenes: ['SCN-INTERIOR-DINING-01'],
    zones: {
      BODY: {
        idChannel: 'r', idInset: 1,
        library: 'BODY', gate: 'walnut', feather: 0.46, grow: 1, close: 2, fillHoles: 1200,
        seeds: [[650, 250], [550, 550], [900, 570]],
        include: [
          poly([[469, 139], [849, 129], [878, 345], [493, 405]]),
          poly([[461, 500], [681, 579], [681, 637], [461, 559]]),
          poly([[681, 579], [1139, 531], [1139, 591], [681, 637]]),
        ],
      },
      METAL: {
        idChannel: 'g', idInset: 1,
        library: 'METAL', gate: 'brass', feather: 0.42, grow: 1, close: 2, fillHoles: 400,
        seeds: [[440, 400], [850, 300], [650, 800], [1100, 700], [770, 200]],
        include: [
          poly([[416, 221], [481, 218], [481, 807], [416, 797]]),
          poly([[818, 205], [884, 204], [884, 484], [818, 482]]),
          poly([[624, 570], [681, 574], [681, 937], [624, 930]]),
          poly([[1070, 567], [1140, 557], [1140, 883], [1070, 870]]),
          poly([[761, 135], [785, 134], [812, 354], [790, 357]]),
          poly([[416, 791], [624, 918], [624, 946], [416, 818]]),
          poly([[818, 768], [1070, 849], [1070, 877], [818, 797]]),
        ],
      },
      UPHOLSTERY: {
        idChannel: 'b', idInset: 1,
        library: 'UPHOLSTERY', gate: 'upholstery', feather: 0.48, grow: 1, close: 2, fillHoles: 1200,
        seeds: [[800, 520]],
        include: [poly([[483, 481], [1034, 448], [1147, 516], [1138, 590], [684, 636], [483, 568]])],
      },
    },
    fixedGroups: {
      STONE: { status: 'N_A', note: 'Камень отсутствует.' },
      HANDLE: { status: 'N_A', note: 'Ручки отсутствуют.' },
    },
    blockers: ['U01–U03 являются визуальными образцами; коллекция ткани не утверждена.', 'Необходим физический эргономический прототип.'],
  },
};

export const CATALOG_ORDER = [
  'AUR-SID-01-R1',
  'AUR-COF-01',
  'AUR-SHL-01',
  'AUR-CNS-01',
  'AUR-BED-01',
  'AUR-BST-01',
  'AUR-SDT-01-RF',
  'AUR-DIN-TBL-01',
  'AUR-DIN-CHR-01',
];

export const LIBRARIES = {
  BODY: BODY_OPTIONS,
  METAL: METAL_OPTIONS,
  STONE: STONE_OPTIONS,
  UPHOLSTERY: UPHOLSTERY_OPTIONS,
};
