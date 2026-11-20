# -*- coding: utf-8 -*-
import os

css_path = os.path.join('public', 'style.css')
shelf_css_content = """
/* ========================================================
   Leon Vasari Curved Shelf & Detail Sheet Styles
   ======================================================== */
.paper-grain-overlay {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 1000;
  background-image: radial-gradient(rgba(20, 20, 20, 0.04) 1px, transparent 0);
  background-size: 4px 4px;
  mix-blend-mode: multiply;
}

[data-theme="dark"] .paper-grain-overlay {
  background-image: radial-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 0);
  mix-blend-mode: screen;
}

/* Shelf Workspace */
.shelf-workspace {
  position: absolute;
  top: 56px;
  left: 0;
  right: 0;
  bottom: 0;
  overflow: hidden;
  background-color: var(--paper);
  z-index: 10;
  user-select: none;
  -webkit-user-select: none;
}

@media (max-width: 820px) {
  .shelf-workspace {
    top: 52px;
    bottom: 56px;
  }
}

/* Background Giant Halftone Kanji Columns */
.bg-kanji-wrap {
  position: absolute;
  inset: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 4.5vw;
  pointer-events: none;
  z-index: 1;
}

.kanji-col {
  writing-mode: vertical-rl;
  text-orientation: upright;
  font-family: "Noto Sans JP", sans-serif;
  font-weight: 800;
  font-size: clamp(90px, 15vw, 210px);
  line-height: 0.95;
  letter-spacing: 0.05em;
  color: rgba(20, 20, 20, 0.06);
  display: flex;
  align-items: center;
  transform: translateY(-4%);
  background-image: radial-gradient(circle, rgba(20, 20, 20, 0.16) 1.5px, transparent 1.6px);
  background-size: 5px 5px;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}

[data-theme="dark"] .kanji-col {
  background-image: radial-gradient(circle, rgba(255, 255, 255, 0.14) 1.5px, transparent 1.6px);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}

.kanji-col.left {
  margin-left: -1vw;
}

.kanji-col.right {
  margin-right: -1vw;
}

/* 3D Curved Shelf Viewport */
.shelf-viewport {
  position: absolute;
  inset: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  perspective: 1200px;
  perspective-origin: 50% var(--cy);
  overflow: hidden;
  z-index: 20;
  cursor: grab;
}

.shelf-viewport:active {
  cursor: grabbing;
}

.shelf-stage {
  position: absolute;
  top: var(--cy);
  left: 50%;
  transform-style: preserve-3d;
  width: 0;
  height: 0;
}

/* Individual VHS Tape 3D Box */
.vhs-tape {
  position: absolute;
  top: calc(var(--H) * -0.5);
  left: calc(var(--tape-w) * -0.5);
  width: var(--tape-w);
  height: var(--H);
  transform-style: preserve-3d;
  will-change: transform;
  cursor: pointer;
}

/* Floor Shadow */
.vhs-floor-shadow {
  position: absolute;
  bottom: -32px;
  left: 5%;
  width: 90%;
  height: 38px;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(16, 16, 16, 0.45) 0%, rgba(20, 20, 20, 0.18) 45%, transparent 75%);
  transform: rotateX(90deg) translateZ(10px);
  pointer-events: none;
  filter: blur(8px);
}

/* Front Cover */
.vhs-front {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  background: #181818;
  backface-visibility: hidden;
  border-radius: 2px;
  overflow: hidden;
  box-shadow: 0 16px 36px -8px rgba(18, 16, 12, 0.42), 0 2px 6px rgba(0, 0, 0, 0.15);
  transform: translateZ(calc(var(--spine-w) * 0.5));
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
}

/* Spine (Left side) */
.vhs-spine {
  position: absolute;
  top: 0;
  left: 0;
  width: var(--spine-w);
  height: 100%;
  background: #242424;
  transform-origin: left center;
  transform: rotateY(-90deg) translateZ(0);
  overflow: hidden;
  box-shadow: inset 0 0 10px rgba(0, 0, 0, 0.6);
  border-left: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 10px 4px;
}

/* Top Face */
.vhs-top-cap {
  position: absolute;
  top: 0;
  left: 0;
  width: var(--tape-w);
  height: var(--spine-w);
  background: #111111;
  transform-origin: top center;
  transform: rotateX(90deg);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.paper-crease-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.12) 0%, transparent 20%, rgba(0, 0, 0, 0.25) 85%, rgba(0, 0, 0, 0.4) 100%);
  mix-blend-mode: overlay;
}

.vhs-vintage-sticker {
  position: absolute;
  background: #FDFBF7;
  color: #121212;
  font-family: var(--font-sans);
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.06em;
  padding: 2px 6px;
  border-radius: 1px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  border-left: 2px solid var(--cobalt);
  text-transform: uppercase;
  z-index: 10;
}

.vhs-spine-text {
  writing-mode: vertical-rl;
  text-orientation: mixed;
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.14em;
  color: #FFFFFF;
  text-transform: uppercase;
  margin: auto 0;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  max-height: 70%;
  text-align: center;
}

.vhs-spine-kanji {
  writing-mode: vertical-rl;
  text-orientation: upright;
  font-family: "Noto Sans JP", sans-serif;
  font-size: 11px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.7);
  letter-spacing: 0.1em;
  margin-top: 4px;
}

.vhs-spine-logo {
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-align: center;
  color: rgba(255, 255, 255, 0.5);
  border-top: 1px solid rgba(255, 255, 255, 0.15);
  padding-top: 4px;
  text-transform: uppercase;
}

.active-cover-badge {
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(20, 20, 20, 0.88);
  color: #F7F5F0;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.12em;
  padding: 4px 10px;
  border-radius: 2px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  text-transform: uppercase;
  pointer-events: none;
  white-space: nowrap;
  backdrop-filter: blur(4px);
}

/* Caption & Metadata Area */
.caption-container {
  position: absolute;
  top: calc(var(--cy) + (var(--H) * 0.5) + 16px);
  left: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  z-index: 30;
  pointer-events: none;
}

.caption-inner-wrap {
  max-width: 680px;
  padding: 0 20px;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.nav-arrows-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 32px;
  margin-bottom: 4px;
}

.arrow-btn {
  background: transparent;
  border: 1px solid rgba(20, 20, 20, 0.22);
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--ink);
  font-size: 15px;
  transition: background-color 0.15s, border-color 0.15s, transform 0.15s;
}

[data-theme="dark"] .arrow-btn {
  border-color: rgba(255, 255, 255, 0.25);
  color: #F3F1EC;
}

.arrow-btn:hover {
  border-color: var(--cobalt);
  background: rgba(31, 63, 176, 0.08);
  color: var(--cobalt);
  transform: scale(1.05);
}

.arrow-btn:active {
  transform: scale(0.96);
}

/* Zero-opacity-fade overflow masks */
.caption-mask {
  overflow: hidden;
  display: block;
}

.caption-title {
  font-size: clamp(20px, 2.6vw, 32px);
  font-weight: 600;
  color: var(--cobalt);
  letter-spacing: -0.01em;
  line-height: 1.15;
  text-transform: uppercase;
  will-change: transform;
}

.caption-subtitle {
  font-size: 13px;
  color: var(--muted);
  font-weight: 500;
  margin-top: 4px;
  letter-spacing: 0.02em;
  will-change: transform;
}

.caption-rule {
  width: 48px;
  height: 1.5px;
  background-color: var(--rule);
  margin: 8px auto;
  will-change: transform;
}

.caption-meta {
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  font-weight: 600;
  color: var(--ink);
  will-change: transform;
}

[data-theme="dark"] .caption-meta {
  color: #E2DFD8;
}

/* Timeline Ruler */
.timeline-wrapper {
  position: absolute;
  bottom: 20px;
  left: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  z-index: 30;
  padding: 0 40px;
}

.timeline-ruler {
  position: relative;
  width: min(92vw, 1050px);
  height: 44px;
  cursor: pointer;
}

.timeline-track-line {
  position: absolute;
  top: 14px;
  left: 0;
  right: 0;
  height: 1px;
  background: rgba(20, 20, 20, 0.25);
}

[data-theme="dark"] .timeline-track-line {
  background: rgba(255, 255, 255, 0.2);
}

.timeline-ticks-row {
  position: absolute;
  top: 14px;
  left: 0;
  right: 0;
  height: 30px;
  display: flex;
  justify-content: space-between;
}

.timeline-tick-unit {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.tick-mark {
  width: 1px;
  background: rgba(20, 20, 20, 0.35);
  height: 6px;
}

.tick-mark.major {
  height: 12px;
  background: var(--ink);
  width: 1.5px;
}

.tick-label {
  position: absolute;
  top: 16px;
  font-size: 10px;
  font-weight: 600;
  color: var(--muted);
  letter-spacing: 0.04em;
  transform: translateX(-50%);
  white-space: nowrap;
}

.tick-label.active {
  color: var(--cobalt);
  font-weight: 600;
}

.timeline-gliding-dot {
  position: absolute;
  top: 9px;
  left: 0;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--cobalt);
  transform: translate(-50%, 0);
  box-shadow: 0 0 0 3px rgba(31, 63, 176, 0.2);
  pointer-events: none;
  will-change: transform;
}

.timeline-floating-tag {
  position: absolute;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--cobalt);
  color: #FFF;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.08em;
  padding: 2px 6px;
  border-radius: 2px;
  white-space: nowrap;
  pointer-events: none;
}

.timeline-tape-pip {
  position: absolute;
  top: 12px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: rgba(20, 20, 20, 0.45);
  transform: translateX(-50%);
  pointer-events: none;
}

.timeline-tape-pip.active {
  background: var(--cobalt);
  transform: translateX(-50%) scale(1.4);
}

/* Detail Sheet Overlay */
.detail-sheet-overlay {
  position: fixed;
  inset: 0;
  background-color: var(--sheet);
  z-index: 2000;
  display: none;
  overflow-y: auto;
  overflow-x: hidden;
  clip-path: inset(100% 0 0 0);
}

.detail-sheet-inner {
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(340px, 40vw) 1fr;
  padding: 40px 60px;
  gap: 50px;
  max-width: 1450px;
  margin: 0 auto;
  position: relative;
}

.detail-close-btn {
  position: absolute;
  top: 28px;
  right: 40px;
  background: transparent;
  border: 1px solid rgba(20, 20, 20, 0.3);
  padding: 6px 14px;
  border-radius: 2px;
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--ink);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  z-index: 2200;
  transition: all 0.15s ease;
}

.detail-close-btn:hover {
  background: var(--ink);
  color: var(--sheet);
}

.detail-poster-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.poster-bleed-wrapper {
  position: relative;
  width: 100%;
  max-width: 420px;
  aspect-ratio: 1 / 1.48;
  border-radius: 3px;
  overflow: hidden;
  box-shadow: 0 24px 50px -10px rgba(20, 20, 20, 0.35);
  background: #111;
  border: 1px solid rgba(20, 20, 20, 0.15);
}

.poster-bleed-img {
  width: 100%;
  height: 100%;
  display: block;
  filter: url(#ink-bleed);
  will-change: clip-path, filter;
}

.poster-worn-crease {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: 
    linear-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.08) 1px, transparent 1px);
  background-size: 50% 50%;
  mix-blend-mode: overlay;
}

.detail-info-col {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-right: 20px;
}

.detail-meta-tag-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 14px;
}

.archive-status-chip {
  background: rgba(31, 63, 176, 0.1);
  color: var(--cobalt);
  padding: 3px 8px;
  border-radius: 2px;
  border: 1px solid rgba(31, 63, 176, 0.25);
}

.detail-film-title {
  font-size: clamp(30px, 3.8vw, 50px);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.05;
  color: var(--cobalt);
  text-transform: uppercase;
  margin-bottom: 6px;
}

.detail-film-kanji-sub {
  font-size: 16px;
  font-family: "Noto Sans JP", var(--font-sans);
  color: var(--muted);
  font-weight: 500;
  margin-bottom: 22px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.detail-grid-specs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  padding: 16px 0;
  border-top: 1px solid rgba(20, 20, 20, 0.15);
  border-bottom: 1px solid rgba(20, 20, 20, 0.15);
  margin-bottom: 24px;
  font-size: 12px;
}

.spec-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.spec-label {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  color: var(--muted);
  text-transform: uppercase;
}

.spec-val {
  font-weight: 600;
  color: var(--ink);
}

.detail-synopsis {
  font-family: var(--font-serif);
  font-size: clamp(15px, 1.25vw, 18px);
  line-height: 1.65;
  color: #222222;
  margin-bottom: 22px;
}

[data-theme="dark"] .detail-synopsis {
  color: #DDD9D0;
}

.detail-synopsis::first-letter {
  font-size: 2.6em;
  line-height: 0.85;
  float: left;
  margin-right: 8px;
  font-family: var(--font-sans);
  font-weight: 600;
  color: var(--cobalt);
}

.detail-curator-note {
  background: rgba(20, 20, 20, 0.04);
  border-left: 3px solid var(--cobalt);
  padding: 14px 18px;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.6;
  border-radius: 0 4px 4px 0;
  margin-bottom: 24px;
}

.curator-sign {
  margin-top: 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--ink);
  text-transform: uppercase;
}

[data-theme="dark"] .curator-sign {
  color: #EEECE6;
}

.detail-actions-row {
  display: flex;
  align-items: center;
  gap: 16px;
}

.btn-action-primary {
  background: var(--cobalt);
  color: #FFFFFF;
  border: none;
  padding: 10px 22px;
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: background-color 0.15s, transform 0.15s;
}

.btn-action-primary:hover {
  background: #172F88;
  transform: translateY(-1px);
}

.btn-action-secondary {
  background: transparent;
  color: var(--ink);
  border: 1px solid rgba(20, 20, 20, 0.25);
  padding: 10px 18px;
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s;
}

.btn-action-secondary:hover {
  border-color: var(--ink);
  background: rgba(20, 20, 20, 0.05);
}

@media (max-width: 900px) {
  .detail-sheet-inner {
    grid-template-columns: 1fr;
    padding: 24px 20px;
    gap: 24px;
  }
  .poster-bleed-wrapper {
    max-width: 260px;
  }
  .timeline-wrapper {
    padding: 0 16px;
  }
}
"""

with open(css_path, 'r', encoding='utf-8') as f:
    existing = f.read()

if '.shelf-workspace' not in existing:
    with open(css_path, 'a', encoding='utf-8') as f:
        f.write('\n' + shelf_css_content)
    print('Shelf CSS appended successfully!')
else:
    print('Shelf CSS already exists in style.css')
