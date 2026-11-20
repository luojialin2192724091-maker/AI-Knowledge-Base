# -*- coding: utf-8 -*-
with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

ids = [
    'shelfWorkspace', 'shelfStage', 'shelfViewport',
    'shelfCapTitle', 'shelfCapSubtitle', 'shelfCapMeta',
    'shelfPrevBtn', 'shelfNextBtn', 'shelfTimelineTicks',
    'shelfTimelineRuler', 'shelfTimelineDot', 'shelfTimelineYearTag',
    'detailSheet', 'detailPosterArt', 'detailCatNum',
    'detailTitle', 'detailKanji', 'detailFolder', 'detailSize',
    'detailDate', 'detailSynopsis', 'detailCuratorNote',
    'btnOpenInEditor', 'btnTriggerAiFromSheet', 'closeDetailBtn',
    'btnViewShelf', 'mNavShelf', 'btnToggleSound', 'soundIcon'
]

all_ok = True
for i in ids:
    if f'id="{i}"' in html or f"id='{i}'" in html:
        print(f'OK: {i}')
    else:
        print(f'MISSING: {i}')
        all_ok = False

if all_ok:
    print('ALL IDs MATCH PERFECTLY!')
