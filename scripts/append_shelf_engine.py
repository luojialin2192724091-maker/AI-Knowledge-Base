# -*- coding: utf-8 -*-
import os

app_js_path = os.path.join('public', 'app.js')

shelf_engine_code = '''

// =========================================================================
// LEON VASARI CURVED VHS ARCHIVE & 3D SHELF ENGINE FOR KNOWLEDGE BASE
// =========================================================================

const SAMPLE_ARCHIVE_FILMS = [
  {
    id: 0,
    path: "INDEX.md",
    year: 2026,
    title: "Global Knowledge Index",
    jpTitle: "知識蓄積",
    romaji: "Chishiki Chikuseki",
    category: "INDEX ROOT / ARCHIVE",
    ext: ".md",
    size: "2.4 KB",
    palette: ["#1F3FB0", "#E67E22", "#FDFEFE"],
    accent: "#F1C40F",
    synopsis: "AI Universal Knowledge Base global root catalog. Connects all notes, system rules, prompts, code snippets, and PDF reference architectures in one unified offline-first archive.",
    note: "Master index node. Preserved with dual-column real-time editor and AI Bridge integration.",
  },
  {
    id: 1,
    path: "01_Notes_and_Docs/Markdown_Syntax_Guide.md",
    year: 1957,
    title: "Throne of Blood",
    jpTitle: "蜘蛛巣城",
    romaji: "Kumonosu-jō",
    category: "01_NOTES_AND_DOCS",
    ext: ".md",
    size: "3.8 KB",
    palette: ["#2C2926", "#8A1C14", "#D5CEBF"],
    accent: "#C0392B",
    synopsis: "In a foggy samurai wasteland, warrior Washizu is tempted by a forest spirit prophesying his ascendancy to spider-web castle. A monumental transposition of Macbeth through the austere ritualism of Noh theater.",
    note: "Transferred from master 1-inch tape stock. The climax of live arrows whistling toward Mifune is cinema at its most perilous and visceral."
  },
  {
    id: 2,
    path: "01_Notes_and_Docs/Team_Collaboration_Rules.md",
    year: 1960,
    title: "Cruel Story of Youth",
    jpTitle: "青春残酷物語",
    romaji: "Seishun Zankoku Monogatari",
    category: "01_NOTES_AND_DOCS",
    ext: ".md",
    size: "4.2 KB",
    palette: ["#4A0E0E", "#D35400", "#F5EEF8"],
    accent: "#F39C12",
    synopsis: "Two alienated young rebels extort wealthy drivers across neon-lit Tokyo in a nihilistic spiral of raw sexual desire and existential rebellion that announced the birth of Japan's cinematic New Wave.",
    note: "First commercial widescreen color release from Shochiku's Nouvelle Vague era. Vibrant reds cut through gritty asphalt tones."
  },
  {
    id: 3,
    path: "02_Prompts_and_Rules/AI_System_Prompt_Standard.md",
    year: 1962,
    title: "Harakiri",
    jpTitle: "切腹",
    romaji: "Seppuku",
    category: "02_PROMPTS_AND_RULES",
    ext: ".md",
    size: "5.1 KB",
    palette: ["#141414", "#7B241C", "#E5E7E9"],
    accent: "#922B21",
    synopsis: "An aging rōnin arrives at the gate of the Iyi clan requesting permission to commit ritual suicide on their courtyard, setting in motion an unsparing deconstruction of feudal hypocrisy and bushido.",
    note: "Tatsuya Nakadai's commanding performance is matched by Toru Takemitsu's piercing biwa score. Masterful geometric composition."
  },
  {
    id: 4,
    path: "02_Prompts_and_Rules/Code_Review_Instruction.md",
    year: 1964,
    title: "Woman in the Dunes",
    jpTitle: "砂の女",
    romaji: "Suna no Onna",
    category: "02_PROMPTS_AND_RULES",
    ext: ".md",
    size: "3.5 KB",
    palette: ["#5D4037", "#C59B27", "#F7F9F9"],
    accent: "#2C3E50",
    synopsis: "An entomologist on an expedition is trapped by villagers in an inescapable sand pit with a solitary widow, forced to shovel the relentless cascading grains to survive each night.",
    note: "Adapted from Kobo Abe's masterpiece. The macro photography of sand cascading over skin remains an extraordinary sensory feat."
  },
  {
    id: 5,
    path: "03_Code_and_Snippets/python_rag_pipeline.py",
    year: 1964,
    title: "Pale Flower",
    jpTitle: "乾いた花",
    romaji: "Kawaita hana",
    category: "03_CODE_AND_SNIPPETS",
    ext: ".py",
    size: "6.8 KB",
    palette: ["#0E1620", "#117A65", "#EAECEE"],
    accent: "#16A085",
    synopsis: "Freshly released from prison, hardened gangster Muraki falls into the orbit of a mysterious young woman with a reckless appetite for high-stakes illegal gambling and fatal thrills.",
    note: "One of the most stylish yakuza films ever filmed. The rhythmic snapping of the hanafuda cards serves as the film's beating heart."
  },
  {
    id: 6,
    path: "03_Code_and_Snippets/docker-compose.yml",
    year: 1966,
    title: "Tokyo Drifter",
    jpTitle: "東京流れ者",
    romaji: "Tōkyō nagaremono",
    category: "03_CODE_AND_SNIPPETS",
    ext: ".yml",
    size: "2.1 KB",
    palette: ["#132B82", "#E67E22", "#FDFEFE"],
    accent: "#F1C40F",
    synopsis: "Tetsuya Hondo wanders through a hyper-saturated, surreal Tokyo in a powder-blue suit. When his gang disbands, rival factions hunt him across snowy trainyards and pop-art nightclubs.",
    note: "The signature jewel of the Vasari archive. Suzuki was fired by Nikkatsu for making films that 'made no sense and made no money'—which made it immortal."
  },
  {
    id: 7,
    path: "04_PDF_and_References/System_Architecture_2026.pdf",
    year: 1966,
    title: "The Face of Another",
    jpTitle: "他人の顔",
    romaji: "Tanin no kao",
    category: "04_PDF_AND_REFERENCES",
    ext: ".pdf",
    size: "18.4 KB",
    palette: ["#1C2833", "#566573", "#D5D8DC"],
    accent: "#16A085",
    synopsis: "After an industrial accident disfigures his face, a businessman is fitted with a lifelike prosthetic mask that gradually begins to warp his morality and psychological identity.",
    note: "A chilling probe into identity and modern alienation. The clinical glass laboratory set created by Arata Isozaki is historic."
  },
  {
    id: 8,
    path: "05_Daily_Logs_and_Inbox/2026-11-20_Update_Log.md",
    year: 1967,
    title: "Branded to Kill",
    jpTitle: "殺しの烙印",
    romaji: "Koroshi no rakuin",
    category: "05_DAILY_LOGS",
    ext: ".md",
    size: "3.2 KB",
    palette: ["#23122B", "#9B59B6", "#FADBD8"],
    accent: "#E74C3C",
    synopsis: "The underworld's No. 3 hitman—obsessed with the scent of boiling rice—botches an assassination when a butterfly lands on his rifle scope, making him the hunted prey of the phantom No. 1.",
    note: "A hallucination of jazz, butterfly corpses, and erotic decay. Preserved in its original Nikkatsu Video cassette jacket."
  },
  {
    id: 9,
    path: "01_Notes_and_Docs/Design_Philosophy.md",
    year: 1969,
    title: "Funeral Parade of Roses",
    jpTitle: "薔薇の葬列",
    romaji: "Bara no Sōretsu",
    category: "01_NOTES_AND_DOCS",
    ext: ".md",
    size: "4.0 KB",
    palette: ["#49140E", "#C0392B", "#F5EEF8"],
    accent: "#FADBD8",
    synopsis: "A fearless, kaleidoscopic plunge into the trans counterculture of late-1960s Shinjuku, re-imagining the Oedipus myth through jump cuts, interviews, and pop-art shockwaves.",
    note: "A direct inspiration for Stanley Kubrick's A Clockwork Orange. Matsumoto's formal daring remains incendiary."
  },
  {
    id: 10,
    path: "02_Prompts_and_Rules/Markdown_Export_Standards.md",
    year: 1971,
    title: "Silence",
    jpTitle: "沈黙",
    romaji: "Chinmoku",
    category: "02_PROMPTS_AND_RULES",
    ext: ".md",
    size: "3.7 KB",
    palette: ["#0E3E21", "#52BE80", "#EAEDED"],
    accent: "#F39C12",
    synopsis: "Portuguese Jesuit missionaries secretly land in 17th-century feudal Japan to investigate rumors of apostasy among their flock during fierce Tokugawa persecution of Christians.",
    note: "Scripted in collaboration with novelist Shūsaku Endō. Cinematography by Kazuo Miyagawa captures the desolate coastal cliffs."
  },
  {
    id: 11,
    path: "03_Code_and_Snippets/offline_sync_engine.js",
    year: 1972,
    title: "Lone Wolf and Cub: Sword of Vengeance",
    jpTitle: "子連れ狼",
    romaji: "Kozure Ōkami",
    category: "03_CODE_AND_SNIPPETS",
    ext: ".js",
    size: "5.4 KB",
    palette: ["#4C110B", "#B03A2E", "#F9EBEA"],
    accent: "#F39C12",
    synopsis: "Disgraced Shogunate executioner Ogami Ittō traverses Japan pushing his infant son Daigoro in a weaponized pram, cutting down assassins for hire on the demon road to Meifumadō.",
    note: "The benchmark of cinematic kineticism. The rhythmic clack of the bamboo wheels and crimson spraying geysers defined 1970s exploitation."
  },
  {
    id: 12,
    path: "01_Notes_and_Docs/Knowledge_Base_Handbook.md",
    year: 1973,
    title: "Battles Without Honor and Humanity",
    jpTitle: "仁義なき戦い",
    romaji: "Jingi Naki Tatakai",
    category: "01_NOTES_AND_DOCS",
    ext: ".md",
    size: "4.8 KB",
    palette: ["#17202A", "#7F8C8D", "#EAECEE"],
    accent: "#E74C3C",
    synopsis: "In the post-WWII rubble of Hiroshima, an ex-soldier is drawn into the brutal, factional street warfare of yakuza syndicates as old codes of bushido collapse into ruthless greed.",
    note: "Kinji Fukasaku's handheld camera and documentary realism shattered romantic yakuza myths forever."
  },
  {
    id: 13,
    path: "02_Prompts_and_Rules/AI_Bridge_Standard_Protocol.md",
    year: 1974,
    title: "Pastoral: To Die in the Country",
    jpTitle: "田園に死す",
    romaji: "Denen ni shisu",
    category: "02_PROMPTS_AND_RULES",
    ext: ".md",
    size: "3.9 KB",
    palette: ["#3E1E47", "#8E44AD", "#F4ECF7"],
    accent: "#E67E22",
    synopsis: "An avant-garde filmmaker confronts the romanticized memories of his rural childhood beneath the ominous Mount Osore, meeting his younger self in a hall of mirrors.",
    note: "Shūji Terayama's hallucinatory autobiographical carnival of circus freaks, clocks, and spectral mothers."
  },
  {
    id: 14,
    path: "03_Code_and_Snippets/fast_markdown_compiler.rs",
    year: 1975,
    title: "The Bullet Train",
    jpTitle: "新幹線大爆破",
    romaji: "Shinkansen Daibakuha",
    category: "03_CODE_AND_SNIPPETS",
    ext: ".rs",
    size: "8.2 KB",
    palette: ["#154360", "#2980B9", "#EBF5FB"],
    accent: "#E67E22",
    synopsis: "A bomb is planted on Shinkansen Hikari 109, engineered to detonate if the train slows below 80 km/h. Ken Takakura plays the tragic mastermind holding Tokyo hostage.",
    note: "The ultimate 1970s disaster suspense thriller. Later adapted into Hollywood's Speed."
  },
  {
    id: 15,
    path: "04_PDF_and_References/Cloud_Deploy_Manual.pdf",
    year: 1977,
    title: "House",
    jpTitle: "ハウス",
    romaji: "Hausu",
    category: "04_PDF_AND_REFERENCES",
    ext: ".pdf",
    size: "24.0 KB",
    palette: ["#5B1446", "#C0392B", "#FADBD8"],
    accent: "#F1C40F",
    synopsis: "Seven high school girls spend summer vacation at a secluded country mansion that devours them one by one through pianos, grandfather clocks, and mattress springs.",
    note: "Nobuhiko Obayashi's pop-art haunted house masterpiece. Pure sensory delirium and comic book collage."
  },
  {
    id: 16,
    path: "05_Daily_Logs_and_Inbox/Weekly_Digest.md",
    year: 1979,
    title: "Vengeance Is Mine",
    jpTitle: "復讐するは我にあり",
    romaji: "Fukushū Suru wa Ware ni Ari",
    category: "05_DAILY_LOGS",
    ext: ".md",
    size: "4.5 KB",
    palette: ["#1B2631", "#34495E", "#D5D8DC"],
    accent: "#C0392B",
    synopsis: "Based on the true spree of con artist and serial killer Iwao Enokizu, who outwitted thousands of police across Japan during a 78-day manhunt.",
    note: "Ken Ogata delivers a tour-de-force portrait of amoral cunning. Directed with chilling detachment by Shōhei Imamura."
  },
  {
    id: 17,
    path: "01_Notes_and_Docs/Architecture_RFC.md",
    year: 1980,
    title: "Kagemusha",
    jpTitle: "影武者",
    romaji: "Kagemusha",
    category: "01_NOTES_AND_DOCS",
    ext: ".md",
    size: "7.1 KB",
    palette: ["#4A235A", "#922B21", "#FDEDEC"],
    accent: "#F4D03F",
    synopsis: "A petty thief is spared from execution to act as the political double for dying warlord Shingen Takeda, swept up in the grandeur and tragedy of Sengoku era battles.",
    note: "Co-produced with George Lucas and Francis Ford Coppola. Won the Palme d'Or at Cannes."
  },
  {
    id: 18,
    path: "02_Prompts_and_Rules/Security_Policy.md",
    year: 1983,
    title: "The Ballad of Narayama",
    jpTitle: "楢山節考",
    romaji: "Narayama bushikō",
    category: "02_PROMPTS_AND_RULES",
    ext: ".md",
    size: "3.6 KB",
    palette: ["#2E4053", "#117864", "#D1F2EB"],
    accent: "#E67E22",
    synopsis: "In a starving remote mountain village governed by unyielding ritual, elders who reach age 70 are carried to the snowy summit of Mount Narayama to die.",
    note: "Shōhei Imamura's raw, visceral depiction of life stripped of civilizational veneer. Palme d'Or winner."
  },
  {
    id: 19,
    path: "03_Code_and_Snippets/system_health_checker.sh",
    year: 1985,
    title: "Ran",
    jpTitle: "乱",
    romaji: "Ran",
    category: "03_CODE_AND_SNIPPETS",
    ext: ".sh",
    size: "4.1 KB",
    palette: ["#4C110B", "#B7950B", "#FEF9E7"],
    accent: "#922B21",
    synopsis: "Aging warlord Hidetora divides his domain among three sons, sparking a cataclysmic fratricidal war that destroys his dynasty in a grand transposition of King Lear.",
    note: "Kurosawa's crowning color epic. The silent assault on the Third Castle is an unrivaled pinnacle of cinematic battle staging."
  },
  {
    id: 20,
    path: "01_Notes_and_Docs/Team_Retrospective.md",
    year: 1985,
    title: "Tampopo",
    jpTitle: "タンポポ",
    romaji: "Tampopo",
    category: "01_NOTES_AND_DOCS",
    ext: ".md",
    size: "3.3 KB",
    palette: ["#7D6608", "#D4AC0D", "#FEF9E7"],
    accent: "#27AE60",
    synopsis: "Two milk-truck drivers help a resolute widow craft the perfect bowl of ramen in an exuberant, sensual 'ramen western' celebrating the erotic and comic pleasures of food.",
    note: "Juzo Itami's joyous classic. Ken Watanabe and Tsutomu Yamazaki shine with effortless charisma."
  },
  {
    id: 21,
    path: "03_Code_and_Snippets/database_schema_v2.sql",
    year: 1989,
    title: "Tetsuo: The Iron Man",
    jpTitle: "鉄男",
    romaji: "Tetsuo",
    category: "03_CODE_AND_SNIPPETS",
    ext: ".sql",
    size: "5.8 KB",
    palette: ["#17202A", "#2C3E50", "#EAECEE"],
    accent: "#E74C3C",
    synopsis: "An ordinary salaryman transforms into a horrific hybrid of flesh and scrap iron after striking a metal fetishist with his car, exploding into industrial cyberpunk mania.",
    note: "Shinya Tsukamoto shot this ferocious 16mm stop-motion nightmare on zero budget, inventing Japanese cyberpunk cinema."
  },
  {
    id: 22,
    path: "01_Notes_and_Docs/Knowledge_Base_Roadmap_2027.md",
    year: 1990,
    title: "Dreams",
    jpTitle: "夢",
    romaji: "Yume",
    category: "01_NOTES_AND_DOCS",
    ext: ".md",
    size: "4.7 KB",
    palette: ["#0B5345", "#1ABC9C", "#E8F8F5"],
    accent: "#C0392B",
    synopsis: "Eight luminous, painterly vignettes exploring Akira Kurosawa's personal reveries: fox weddings, peach orchards, nuclear meltdown, and watermills.",
    note: "A late-career visual testament to ecological harmony and human folly. Martin Scorsese appears as Van Gogh."
  }
];

let shelfDocs = [...SAMPLE_ARCHIVE_FILMS];
let shelfTargetPos = 0;
let shelfCurrentPos = 0;
let shelfCurrentIndex = 0;
let shelfLastSnapIndex = -1;
let shelfTapeElements = [];
let isShelfDragging = false;
let shelfDragStartX = 0;
let shelfDragStartPos = 0;
let isDetailSheetOpen = false;
let isShelfSoundEnabled = true;
let shelfRafId = null;
let shelfAudioCtx = null;

// Helper to flatten tree
function flattenTreeData(nodes, result = []) {
  if (!nodes || !Array.isArray(nodes)) return result;
  for (const node of nodes) {
    if (node.type === 'file') {
      result.push(node);
    }
    if (node.children) {
      flattenTreeData(node.children, result);
    }
  }
  return result;
}

function refreshShelfWithTree() {
  const files = flattenTreeData(treeData);
  if (!files || files.length === 0) return;

  const palettes = [
    ["#1F3FB0", "#E67E22", "#FDFEFE"],
    ["#781D1D", "#F39C12", "#F5EEF8"],
    ["#14432A", "#2ECC71", "#E8F8F5"],
    ["#1B2631", "#16A085", "#EAECEE"],
    ["#3B2144", "#E74C3C", "#FADBD8"],
    ["#4C110B", "#B03A2E", "#F9EBEA"],
    ["#5D4037", "#C59B27", "#F7F9F9"]
  ];

  const kanjiList = ["知識", "総覧", "筆記", "規範", "指示", "電算", "文献", "日誌", "基盤", "論理"];

  const converted = files.map((f, idx) => {
    const p = palettes[idx % palettes.length];
    const kanji = kanjiList[idx % kanjiList.length];
    const nameClean = f.name.replace(/\.[^/.]+$/, '');
    const folder = f.path.includes('/') ? f.path.split('/')[0] : 'ROOT';

    return {
      id: idx,
      path: f.path,
      year: 2026 - (idx % 35),
      title: nameClean.replace(/_/g, ' '),
      jpTitle: kanji,
      romaji: folder.toLowerCase().replace(/_/g, ' '),
      category: folder.toUpperCase(),
      ext: f.ext || ('.' + f.name.split('.').pop()),
      size: `${Math.max(1, Math.round(f.size / 1024) || 2)} KB`,
      palette: p,
      accent: p[1],
      synopsis: `AI 通用知识库归档文档：位于 ${f.path}。支持离线极速读取、双栏实时编辑、全文搜索及一键打包发给 AI。`,
      note: `档案编号 KB-2026-${String(idx + 1).padStart(3, '0')}。已通过安全哈希校验与本地离线缓存支持。`
    };
  });

  // If fewer than 20 files, pad with sample classics to preserve full 3D curved bowl depth
  if (converted.length < 20) {
    const padCount = 23 - converted.length;
    for (let i = 0; i < padCount; i++) {
      const sample = SAMPLE_ARCHIVE_FILMS[i % SAMPLE_ARCHIVE_FILMS.length];
      converted.push({
        ...sample,
        id: converted.length
      });
    }
  }

  shelfDocs = converted;
  buildShelfTapes();
  buildTimelineRuler();
}

// SVG Cover Artwork Generator
function generateCoverSVG(doc) {
  const p = doc.palette || ["#1F3FB0", "#E67E22", "#FDFEFE"];
  const displayTitle = (doc.title || 'ARCHIVE').toUpperCase().slice(0, 22);
  const displayJp = doc.jpTitle || '知識';
  const displaySub = (doc.romaji || doc.category || 'AI UNIVERSAL ARCHIVE').toUpperCase();
  const year = doc.year || 2026;

  return `
    <svg viewBox="0 0 240 380" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <rect width="240" height="380" fill="${p[0]}" />
      <circle cx="120" cy="160" r="76" fill="${p[1]}" opacity="0.88" />
      <path d="M0,240 Q120,180 240,240 L240,380 L0,380 Z" fill="${p[2]}" opacity="0.18" />
      <line x1="20" y1="40" x2="220" y2="40" stroke="rgba(255,255,255,0.25)" stroke-width="1.5" />
      <text x="120" y="185" font-family="'Noto Sans JP', sans-serif" font-weight="800" font-size="58" fill="#FFFFFF" text-anchor="middle" letter-spacing="3">${displayJp}</text>
      <rect x="0" y="0" width="240" height="28" fill="rgba(0,0,0,0.5)" />
      <text x="12" y="18" font-family="'Inter Tight', sans-serif" font-size="9" font-weight="600" fill="#EAEAEA" letter-spacing="1">AI UNIVERSAL ARCHIVE</text>
      <text x="228" y="18" font-family="'Inter Tight', sans-serif" font-size="9" font-weight="600" fill="#EAEAEA" text-anchor="end" letter-spacing="1">${year}</text>
      
      <rect x="14" y="275" width="212" height="85" fill="#141414" rx="2" />
      <rect x="14" y="275" width="212" height="4" fill="${p[1]}" />
      <text x="24" y="300" font-family="'Inter Tight', sans-serif" font-size="13" font-weight="600" fill="#FFFFFF" letter-spacing="0.5">${displayTitle}</text>
      <text x="24" y="316" font-family="'Noto Sans JP', sans-serif" font-size="9.5" font-weight="500" fill="rgba(255,255,255,0.6)">${displaySub}</text>
      <text x="24" y="342" font-family="'Inter Tight', sans-serif" font-size="8.5" font-weight="600" fill="${p[1]}" letter-spacing="1">${doc.ext ? doc.ext.toUpperCase() : 'DOC'} // ${doc.size || 'READY'}</text>
      
      <rect x="154" y="325" width="62" height="22" fill="#EAE6DF" rx="1" />
      <text x="185" y="336" font-family="'Inter Tight', sans-serif" font-size="6.5" font-weight="600" fill="#141414" text-anchor="middle" letter-spacing="0.5">VHS Hi-Fi</text>
      <text x="185" y="343" font-family="'Inter Tight', sans-serif" font-size="5.5" font-weight="600" fill="#666" text-anchor="middle">OFFLINE // SP</text>
    </svg>
  `;
}

// Web Audio Mechanical Sound Synthesizer
function getShelfAudioCtx() {
  if (!shelfAudioCtx) {
    shelfAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (shelfAudioCtx.state === 'suspended') {
    shelfAudioCtx.resume();
  }
  return shelfAudioCtx;
}

function playTapeClick() {
  if (!isShelfSoundEnabled) return;
  try {
    const ctx = getShelfAudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.045);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(840, now + 0.008);
    osc2.frequency.exponentialRampToValueAtTime(120, now + 0.038);
    gain2.gain.setValueAtTime(0.10, now + 0.008);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.008);
    osc2.stop(now + 0.04);
  } catch (e) {}
}

function playInspectLatchSound() {
  if (!isShelfSoundEnabled) return;
  try {
    const ctx = getShelfAudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.09);
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch (e) {}
}

// Build 3D Tapes in Shelf Stage
function buildShelfTapes() {
  const stage = document.getElementById('shelfStage');
  if (!stage) return;
  stage.innerHTML = '';
  shelfTapeElements = [];

  shelfDocs.forEach((doc, i) => {
    const tape = document.createElement('div');
    tape.className = 'vhs-tape';
    tape.dataset.index = i;

    tape.innerHTML = `
      <div class="vhs-floor-shadow"></div>
      <div class="vhs-front">
        <div class="paper-crease-overlay"></div>
        <div class="vhs-vintage-sticker">${doc.ext ? doc.ext.toUpperCase() : 'MD'}</div>
        ${generateCoverSVG(doc)}
        <div class="active-cover-badge">点击展开档案阅读 ▾</div>
      </div>
      <div class="vhs-spine">
        <div class="paper-crease-overlay"></div>
        <div class="vhs-spine-text">${(doc.title || 'ARCHIVE').toUpperCase()}</div>
        <div class="vhs-spine-kanji">${doc.jpTitle || '知識'}</div>
        <div class="vhs-spine-logo">KB // ${doc.year || 2026}</div>
      </div>
      <div class="vhs-top-cap"></div>
    `;

    tape.addEventListener('click', () => {
      const curNearest = Math.round(shelfTargetPos);
      if (curNearest === i) {
        openDetailSheet(i);
      } else {
        goToShelfIndex(i);
      }
    });

    stage.appendChild(tape);
    shelfTapeElements.push(tape);
  });
}

// Build Bottom Timeline Ruler
function buildTimelineRuler() {
  const ticksContainer = document.getElementById('shelfTimelineTicks');
  const ruler = document.getElementById('shelfTimelineRuler');
  if (!ticksContainer || !ruler) return;

  ticksContainer.innerHTML = '';
  // Remove existing pips
  ruler.querySelectorAll('.timeline-tape-pip').forEach(p => p.remove());

  const count = shelfDocs.length;
  const tickStep = Math.max(1, Math.round(count / 6));

  for (let i = 0; i < count; i += tickStep) {
    const unit = document.createElement('div');
    unit.className = 'timeline-tick-unit';
    unit.innerHTML = `
      <div class="tick-mark major"></div>
      <div class="tick-label" data-idx="${i}">#${String(i + 1).padStart(2, '0')}</div>
    `;
    ticksContainer.appendChild(unit);
  }

  // Add tape pips
  shelfDocs.forEach((doc, i) => {
    const pip = document.createElement('div');
    pip.className = 'timeline-tape-pip';
    pip.id = `shelf-pip-${i}`;
    const ratio = count > 1 ? i / (count - 1) : 0;
    pip.style.left = `${ratio * 100}%`;
    ruler.appendChild(pip);
  });

  ruler.onclick = (e) => {
    const rect = ruler.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetIdx = Math.round(ratio * (shelfDocs.length - 1));
    goToShelfIndex(targetIdx);
  };
}

// 3D Shelf Math & Transformation
function updateShelfTapeTransform(tape, index, pos) {
  const u = index - pos;
  const absU = Math.abs(u);

  const H = Math.min(window.innerHeight * 0.47, window.innerWidth * 0.33);
  const coverW = H * 0.58;
  const spineW = H * 0.125;

  let tx = 0, ty = 0, tz = 0, ry = 0, scale = 1, brightness = 1;
  let zIndex = 100 - Math.round(absU * 4);
  const badge = tape.querySelector('.active-cover-badge');

  if (absU < 0.55) {
    // Active Center Tape
    const t = absU / 0.55;
    const sign = u < 0 ? -1 : 1;
    tx = u * (coverW * 0.55 + 24);
    tz = 100 - (absU * 160);
    ry = sign * (t * 78);
    ty = absU * 8;
    scale = 1.0 - (absU * 0.06);
    brightness = 1.0;
    zIndex = 120;
    if (badge) badge.style.display = absU < 0.18 ? 'block' : 'none';
  } else {
    // Curved Shelf Spines (Receding shallow bowl)
    const sign = u < 0 ? -1 : 1;
    const k = absU - 0.55;
    const baseX = sign * (coverW * 0.48 + 18);
    const stepX = sign * (k * (spineW * 0.94) - (k * k * 0.35));
    tx = baseX + stepX;
    tz = -40 - (k * 36) - (Math.pow(k, 1.35) * 16);
    ty = Math.pow(k * 0.28, 2) * 18;
    ry = sign > 0 ? (-76 + Math.min(18, k * 1.6)) : (76 - Math.min(18, k * 1.6));
    scale = Math.max(0.66, 1.0 - (absU * 0.026));
    brightness = Math.max(0.42, 1.0 - (absU * 0.046));
    if (badge) badge.style.display = 'none';
  }

  tape.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, ${tz.toFixed(2)}px) rotateY(${ry.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
  tape.style.filter = `brightness(${brightness.toFixed(2)})`;
  tape.style.zIndex = zIndex;
}

function updateShelfTimeline(pos) {
  const dot = document.getElementById('shelfTimelineDot');
  const tag = document.getElementById('shelfTimelineYearTag');
  const ruler = document.getElementById('shelfTimelineRuler');
  if (!dot || !ruler || shelfDocs.length <= 1) return;

  const count = shelfDocs.length;
  const ratio = Math.max(0, Math.min(1, pos / (count - 1)));
  const rulerW = ruler.clientWidth;
  dot.style.transform = `translate(${ratio * rulerW}px, 0)`;

  const curIdx = Math.max(0, Math.min(count - 1, Math.round(pos)));
  if (tag) tag.textContent = `DOC ${String(curIdx + 1).padStart(2, '0')}`;

  shelfDocs.forEach((_, i) => {
    const pip = document.getElementById(`shelf-pip-${i}`);
    if (pip) {
      pip.classList.toggle('active', Math.abs(pos - i) < 0.4);
    }
  });
}

function updateShelfCaption(doc) {
  const titleEl = document.getElementById('shelfCapTitle');
  const subEl = document.getElementById('shelfCapSubtitle');
  const metaEl = document.getElementById('shelfCapMeta');
  if (!titleEl || !subEl || !metaEl) return;

  const wipeOut = [
    { clipPath: 'inset(0 0 0% 0)' },
    { clipPath: 'inset(0 0 100% 0)' }
  ];
  const wipeIn = [
    { clipPath: 'inset(100% 0 0% 0)' },
    { clipPath: 'inset(0 0 0% 0)' }
  ];
  const tOut = { duration: 150, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' };
  const tIn = { duration: 250, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' };

  const a = titleEl.animate(wipeOut, tOut);
  subEl.animate(wipeOut, tOut);
  metaEl.animate(wipeOut, tOut);

  a.onfinish = () => {
    titleEl.textContent = (doc.title || 'ARCHIVE').toUpperCase();
    subEl.textContent = `${doc.jpTitle || '知識'} • ${doc.romaji || doc.category || 'UNIVERSAL ARCHIVE'}`;
    metaEl.textContent = `${doc.year || 2026} — ${doc.category || 'DOCUMENT'} / ${doc.size || 'READY'}`;

    titleEl.animate(wipeIn, tIn);
    subEl.animate(wipeIn, tIn);
    metaEl.animate(wipeIn, tIn);
  };
}

function goToShelfIndex(idx) {
  shelfTargetPos = Math.max(0, Math.min(shelfDocs.length - 1, idx));
}

// Single requestAnimationFrame Loop
function shelfRenderLoop() {
  const diff = shelfTargetPos - shelfCurrentPos;
  if (Math.abs(diff) > 0.0005) {
    shelfCurrentPos += diff * 0.125;
  } else {
    shelfCurrentPos = shelfTargetPos;
  }

  shelfTapeElements.forEach((tape, i) => {
    updateShelfTapeTransform(tape, i, shelfCurrentPos);
  });

  updateShelfTimeline(shelfCurrentPos);

  const nearestIdx = Math.round(shelfCurrentPos);
  if (nearestIdx !== shelfLastSnapIndex && Math.abs(shelfCurrentPos - nearestIdx) < 0.08) {
    shelfLastSnapIndex = nearestIdx;
    shelfCurrentIndex = nearestIdx;
    playTapeClick();
    if (shelfDocs[shelfCurrentIndex]) {
      updateShelfCaption(shelfDocs[shelfCurrentIndex]);
    }
  }

  shelfRafId = requestAnimationFrame(shelfRenderLoop);
}

function activateShelfLoop() {
  if (!shelfRafId) {
    shelfRafId = requestAnimationFrame(shelfRenderLoop);
  }
}

// Full-Screen Detail Sheet WAAPI Expansion
function openDetailSheet(docIndex) {
  if (isDetailSheetOpen) return;
  isDetailSheetOpen = true;
  playInspectLatchSound();

  const doc = shelfDocs[docIndex];
  const tape = shelfTapeElements[docIndex];
  const sheet = document.getElementById('detailSheet');
  const posterEl = document.getElementById('detailPosterArt');
  if (!sheet || !tape) return;

  const frontEl = tape.querySelector('.vhs-front');
  const rect = frontEl.getBoundingClientRect();

  // Populate data
  const catEl = document.getElementById('detailCatNum');
  if (catEl) catEl.textContent = `KB-${String(docIndex + 1).padStart(3, '0')}`;
  const titleEl = document.getElementById('detailTitle');
  if (titleEl) titleEl.textContent = (doc.title || 'DOCUMENT').toUpperCase();
  const kanjiEl = document.getElementById('detailKanji');
  if (kanjiEl) kanjiEl.textContent = `${doc.jpTitle || '知識'} (${doc.romaji || 'archive'}) • ${doc.category || 'Knowledge Base'}`;
  const folderEl = document.getElementById('detailFolder');
  if (folderEl) folderEl.textContent = doc.category || 'ROOT';
  const sizeEl = document.getElementById('detailSize');
  if (sizeEl) sizeEl.textContent = `${doc.size || '1.5 KB'} / ${doc.ext || '.md'}`;
  const dateEl = document.getElementById('detailDate');
  if (dateEl) dateEl.textContent = `${doc.year || 2026}-11-20`;
  const synEl = document.getElementById('detailSynopsis');
  if (synEl) synEl.textContent = doc.synopsis;
  const noteEl = document.getElementById('detailCuratorNote');
  if (noteEl) {
    noteEl.innerHTML = `
      "${doc.note}"
      <div class="curator-sign">— Leon Vasari × AI 知识库守护引擎</div>
    `;
  }

  if (posterEl) {
    posterEl.innerHTML = generateCoverSVG(doc);
  }

  sheet.style.display = 'block';

  // WAAPI clip-path expansion out of active tape rect
  const initClip = `polygon(${rect.left}px ${rect.top}px, ${rect.right}px ${rect.top}px, ${rect.right}px ${rect.bottom}px, ${rect.left}px ${rect.bottom}px)`;
  const finalClip = `polygon(0px 0px, 100vw 0px, 100vw 100vh, 0px 100vh)`;

  sheet.animate([
    { clipPath: initClip },
    { clipPath: finalClip }
  ], {
    duration: 620,
    easing: 'cubic-bezier(.2, .8, .2, 1)',
    fill: 'forwards'
  });

  // SVG turbulence displacement & radial bleed
  if (posterEl) {
    posterEl.animate([
      { clipPath: 'circle(0% at 50% 50%)', filter: 'url(#ink-bleed) contrast(200%)' },
      { clipPath: 'circle(125% at 50% 50%)', filter: 'url(#ink-bleed) contrast(100%)' }
    ], {
      duration: 850,
      delay: 150,
      easing: 'cubic-bezier(.16, 1, .3, 1)',
      fill: 'forwards'
    });
  }

  // Wire action buttons
  const btnOpen = document.getElementById('btnOpenInEditor');
  if (btnOpen) {
    btnOpen.onclick = () => {
      closeDetailSheet();
      if (doc.path) {
        loadFile(doc.path);
        setViewMode(window.innerWidth <= 820 ? 'preview' : 'split');
      }
    };
  }

  const btnAi = document.getElementById('btnTriggerAiFromSheet');
  if (btnAi) {
    btnAi.onclick = () => {
      closeDetailSheet();
      if (doc.path) {
        loadFile(doc.path).then(() => {
          openAiBridgeModal();
        });
      }
    };
  }
}

function closeDetailSheet() {
  if (!isDetailSheetOpen) return;
  playTapeClick();
  const sheet = document.getElementById('detailSheet');
  const tape = shelfTapeElements[shelfCurrentIndex];
  if (!sheet || !tape) {
    if (sheet) sheet.style.display = 'none';
    isDetailSheetOpen = false;
    return;
  }

  const frontEl = tape.querySelector('.vhs-front');
  const rect = frontEl.getBoundingClientRect();
  const startClip = `polygon(0px 0px, 100vw 0px, 100vw 100vh, 0px 100vh)`;
  const endClip = `polygon(${rect.left}px ${rect.top}px, ${rect.right}px ${rect.top}px, ${rect.right}px ${rect.bottom}px, ${rect.left}px ${rect.bottom}px)`;

  const anim = sheet.animate([
    { clipPath: startClip },
    { clipPath: endClip }
  ], {
    duration: 500,
    easing: 'cubic-bezier(.2, .8, .2, 1)',
    fill: 'forwards'
  });

  anim.onfinish = () => {
    sheet.style.display = 'none';
    isDetailSheetOpen = false;
  };
}

// Initialize Shelf Engine & Controls
function initShelfEngine() {
  const btnShelf = document.getElementById('btnViewShelf');
  if (btnShelf) {
    btnShelf.onclick = () => setViewMode('shelf');
  }

  const mNavShelf = document.getElementById('mNavShelf');
  if (mNavShelf) {
    mNavShelf.onclick = () => setMobileView('shelf');
  }

  const btnSound = document.getElementById('btnToggleSound');
  if (btnSound) {
    btnSound.onclick = () => {
      isShelfSoundEnabled = !isShelfSoundEnabled;
      const icon = document.getElementById('soundIcon');
      if (icon) icon.textContent = isShelfSoundEnabled ? '🔊' : '🔇';
      showToast(isShelfSoundEnabled ? '机械磁带音效已开启' : '音效已静音', 'info');
      if (isShelfSoundEnabled) playTapeClick();
    };
  }

  const prevBtn = document.getElementById('shelfPrevBtn');
  if (prevBtn) {
    prevBtn.onclick = () => goToShelfIndex(Math.round(shelfTargetPos) - 1);
  }

  const nextBtn = document.getElementById('shelfNextBtn');
  if (nextBtn) {
    nextBtn.onclick = () => goToShelfIndex(Math.round(shelfTargetPos) + 1);
  }

  const closeBtn = document.getElementById('closeDetailBtn');
  if (closeBtn) {
    closeBtn.onclick = closeDetailSheet;
  }

  // Mouse & Touch Drag Controls
  const viewport = document.getElementById('shelfViewport');
  if (viewport) {
    viewport.addEventListener('mousedown', (e) => {
      if (isDetailSheetOpen) return;
      isShelfDragging = true;
      shelfDragStartX = e.clientX;
      shelfDragStartPos = shelfTargetPos;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isShelfDragging || isDetailSheetOpen) return;
      const dx = e.clientX - shelfDragStartX;
      const H = Math.min(window.innerHeight * 0.47, window.innerWidth * 0.33);
      const sens = 1.0 / (H * 0.55);
      shelfTargetPos = Math.max(0, Math.min(shelfDocs.length - 1, shelfDragStartPos - dx * sens));
    });

    window.addEventListener('mouseup', () => {
      if (isShelfDragging) {
        isShelfDragging = false;
        shelfTargetPos = Math.round(shelfTargetPos);
      }
    });

    // Touch
    viewport.addEventListener('touchstart', (e) => {
      if (isDetailSheetOpen || e.touches.length === 0) return;
      isShelfDragging = true;
      shelfDragStartX = e.touches[0].clientX;
      shelfDragStartPos = shelfTargetPos;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (!isShelfDragging || isDetailSheetOpen || e.touches.length === 0) return;
      const dx = e.touches[0].clientX - shelfDragStartX;
      const H = Math.min(window.innerHeight * 0.47, window.innerWidth * 0.33);
      const sens = 1.0 / (H * 0.55);
      shelfTargetPos = Math.max(0, Math.min(shelfDocs.length - 1, shelfDragStartPos - dx * sens));
    }, { passive: true });

    window.addEventListener('touchend', () => {
      if (isShelfDragging) {
        isShelfDragging = false;
        shelfTargetPos = Math.round(shelfTargetPos);
      }
    });

    viewport.addEventListener('wheel', (e) => {
      if (isDetailSheetOpen) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      shelfTargetPos = Math.max(0, Math.min(shelfDocs.length - 1, shelfTargetPos + (delta > 0 ? 1 : -1)));
      e.preventDefault();
    }, { passive: false });
  }

  // Keyboard navigation
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isDetailSheetOpen) {
      closeDetailSheet();
    } else if (currentViewMode === 'shelf' && !isDetailSheetOpen) {
      if (e.key === 'ArrowLeft') {
        goToShelfIndex(Math.round(shelfTargetPos) - 1);
      } else if (e.key === 'ArrowRight') {
        goToShelfIndex(Math.round(shelfTargetPos) + 1);
      } else if (e.key === 'Enter') {
        openDetailSheet(shelfCurrentIndex);
      }
    }
  });

  // Initial build
  buildShelfTapes();
  buildTimelineRuler();
  if (shelfDocs[0]) {
    updateShelfCaption(shelfDocs[0]);
  }
  activateShelfLoop();
}

'''

with open(app_js_path, 'r', encoding='utf-8') as f:
    orig = f.read()

# Add initShelfEngine call inside DOMContentLoaded
if 'initShelfEngine();' not in orig:
    orig = orig.replace('renderRecentTabs();', 'renderRecentTabs();\n  initShelfEngine();')

with open(app_js_path, 'w', encoding='utf-8') as f:
    f.write(orig + '\n' + shelf_engine_code)

print("Shelf engine appended to public/app.js successfully!")
