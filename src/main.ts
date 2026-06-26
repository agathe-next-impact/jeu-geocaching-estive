import L from 'leaflet';
import './styles.css';
import { TRIZAC_TRAIL } from './data/trizac';
import { bearingDegrees, distanceMeters, formatDistance, getBrowserPosition } from './lib/geo';
import { matchesHash, normalizeInput } from './lib/hash';
import { alphabetRanks, decodeMorse, rot13 } from './lib/riddleTools';
import { DECODER_PENALTY, allBoxesSolved, collectedFragments, collectedPhrase, computeScore, elapsedMinutes } from './lib/score';
import { computeBadges, computeRank, solvedCount } from './lib/achievements';
import { clearState, loadState, saveState } from './lib/storage';
import { initPwaInstall } from './lib/pwaInstall';
import type { GameState, TrailBox, TrailPoint } from './types';

const appRoot = document.querySelector<HTMLDivElement>('#app');
if (!appRoot) throw new Error('Racine #app introuvable.');
const app = appRoot;

let state = loadState();
let map: L.Map | undefined;
let userMarker: L.Marker | undefined;
let boxMarkers = new Map<string, L.Marker>();
let message: { type: 'ok' | 'danger' | 'info'; text: string } | undefined;

// Effet visuel à jouer au prochain rendu (survit au re-render complet du DOM).
let pendingFx: { boxId: string; kind: 'correct' | 'wrong' } | undefined;
// Minuteur de disparition du toast (filet de sécurité hors animation CSS).
let toastTimer: number | undefined;
// Dernier niveau de netteté connu par boîte, pour animer la transition de flou.
const prevRevealByBox = new Map<string, number>();

// Navigation mobile : un seul écran à la fois, piloté par le menu footer.
type AppView = 'carte' | 'boites' | 'carnet' | 'fiche' | 'progression';
let activeView: AppView = 'carte';
// Centre/zoom de la carte mémorisés pour survivre aux re-renders.
let lastMapView: { center: [number, number]; zoom: number } | undefined;

function switchView(view: AppView): void {
  if (activeView === view) return;
  activeView = view;
  render();
}

/** Sélectionne une boîte et bascule sur sa fiche (depuis la liste, un sceau ou un marqueur). */
function selectBox(boxId: string): void {
  state.activeBoxId = boxId;
  activeView = 'fiche';
  persistAndRender();
}

function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Niveau de révélation du lieu, de 0 (loin / verrouillé, flou maximal) à 1
 * (énigme résolue, image nette). En approche, la netteté suit la distance GPS :
 * le lieu se met littéralement au point quand on s'en rapproche.
 */
function revealLevel(box: TrailBox): number {
  const progress = state.boxes[box.id];
  if (progress?.solved) return 1;
  if (progress?.unlocked) return 0.85;
  const distance = getDistanceToBox(box);
  if (distance === undefined) return 0;
  const far = box.radiusMeters * 6;
  return Math.max(0, Math.min(0.8, 1 - distance / far));
}

/**
 * Compose le texte cible lettre par lettre depuis un brouillard de glyphes
 * (effet « décodage »). Sans dépendance, respecte prefers-reduced-motion.
 */
function scrambleReveal(el: HTMLElement, finalText: string, ms = 750): void {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = finalText;
    return;
  }
  const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ·-.';
  const start = performance.now();
  const step = (t: number): void => {
    const k = Math.min(1, (t - start) / ms);
    const shown = Math.floor(k * finalText.length);
    el.textContent = [...finalText]
      .map((char, index) =>
        char === ' ' || index < shown ? char : glyphs[(Math.random() * glyphs.length) | 0]
      )
      .join('');
    if (k < 1) requestAnimationFrame(step);
    else el.textContent = finalText;
  };
  requestAnimationFrame(step);
}

function setMessage(text: string, type: 'ok' | 'danger' | 'info' = 'info'): void {
  message = { type, text };
}

function persistAndRender(nextState = state): void {
  state = nextState;
  saveState(state);
  render();
}

function activeBox(): TrailBox {
  return TRIZAC_TRAIL.boxes.find((box) => box.id === state.activeBoxId) ?? TRIZAC_TRAIL.boxes[0];
}

function getDistanceToBox(box: TrailBox): number | undefined {
  if (!state.lastKnownPosition) return undefined;
  return distanceMeters(state.lastKnownPosition, box.point);
}

function canOpenBox(_box: TrailBox): boolean {
  // Contrainte de proximité GPS retirée : la saisie du code est toujours autorisée,
  // quelle que soit la distance à la boîte.
  return true;
}

function statusClass(box: TrailBox): string {
  const progress = state.boxes[box.id];
  if (progress?.solved) return 'solved';
  if (progress?.unlocked) return 'unlocked';
  return '';
}

function statusLabel(box: TrailBox): string {
  const progress = state.boxes[box.id];
  if (progress?.solved) return 'résolue';
  if (progress?.unlocked) return 'ouverte';
  return 'à découvrir';
}

function startGame(): void {
  const fresh = loadState();
  fresh.startedAt = fresh.startedAt ?? nowIso();
  persistAndRender(fresh);
  setTimeout(() => locateUser(), 300);
}

async function locateUser(): Promise<void> {
  try {
    const position = await getBrowserPosition();
    state.lastKnownPosition = position;
    saveState(state);
    updateMapPosition(position);
    setMessage('Position GPS mise à jour.', 'ok');
  } catch (error) {
    const details = error instanceof Error ? error.message : 'Permission refusée ou GPS indisponible.';
    setMessage(`Impossible de récupérer la position : ${details}`, 'danger');
  }
  render();
}

function resetGame(): void {
  const confirmed = window.confirm('Recommencer remettra à zéro la progression locale sur ce téléphone. Continuer ?');
  if (!confirmed) return;
  clearState();
  state = loadState();
  map = undefined;
  userMarker = undefined;
  boxMarkers = new Map();
  setMessage('Progression réinitialisée.', 'info');
  render();
}

async function submitUnlockCode(event: SubmitEvent, box: TrailBox): Promise<void> {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const input = form.elements.namedItem('unlock-code') as HTMLInputElement | null;
  const value = input?.value ?? '';

  const progress = state.boxes[box.id];
  progress.unlockAttempts += 1;

  if (await matchesHash(value, box.unlockCodeHash)) {
    progress.unlocked = true;
    progress.unlockedAt = progress.unlockedAt ?? nowIso();
    // Le code en clair n'est plus stocké que dans le carnet du joueur (côté local).
    progress.notes.cadenasCode = value.trim();
    activeFicheStepByBox.set(box.id, 2);
    setMessage('Boîte ouverte. À toi de résoudre l’énigme !', 'ok');
    pendingFx = { boxId: box.id, kind: 'correct' };
  } else {
    setMessage('Code incorrect. Observe bien les alentours et réessaie.', 'danger');
    pendingFx = { boxId: box.id, kind: 'wrong' };
  }

  persistAndRender();
}

async function submitRiddleAnswer(event: SubmitEvent, box: TrailBox): Promise<void> {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const input = form.elements.namedItem('riddle-answer') as HTMLInputElement | null;
  const value = input?.value ?? '';
  const progress = state.boxes[box.id];

  progress.answerAttempts += 1;

  if (await matchesHash(value, box.riddle.answerHash)) {
    progress.solved = true;
    progress.solvedAt = progress.solvedAt ?? nowIso();
    activeFicheStepByBox.set(box.id, 3);
    setMessage(`Énigme validée. Mot ajouté au carnet : ${box.riddle.collectedWord}.`, 'ok');
    pendingFx = { boxId: box.id, kind: 'correct' };
  } else {
    setMessage('Réponse incorrecte. Réessaie ou utilise le décrypteur (perte de points).', 'danger');
    pendingFx = { boxId: box.id, kind: 'wrong' };
  }

  persistAndRender();
}

/**
 * Branche un check d'auto-validation : à chaque frappe (debouncée 220 ms),
 * la valeur courante est passée au callback. Le callback hashera lui-même
 * pour décider si une action est nécessaire.
 */
function bindAutoCheck<T extends HTMLInputElement | HTMLTextAreaElement>(
  el: T,
  check: (value: string) => Promise<void> | void
): void {
  let timer: number | undefined;
  el.addEventListener('input', () => {
    if (timer) window.clearTimeout(timer);
    const snapshot = el.value;
    timer = window.setTimeout(() => {
      void check(snapshot);
    }, 220);
  });
}

async function tryAutoUnlock(box: TrailBox, value: string): Promise<void> {
  const progress = state.boxes[box.id];
  if (progress.unlocked) return;
  if (!value.trim()) return;
  if (!(await matchesHash(value, box.unlockCodeHash))) return;
  progress.unlocked = true;
  progress.unlockAttempts += 1;
  progress.unlockedAt = progress.unlockedAt ?? nowIso();
  progress.notes.cadenasCode = value.trim();
  activeFicheStepByBox.set(box.id, 2);
  setMessage('Bon code ! Boîte ouverte automatiquement.', 'ok');
  pendingFx = { boxId: box.id, kind: 'correct' };
  persistAndRender();
}

async function tryAutoSolve(box: TrailBox, value: string): Promise<void> {
  const progress = state.boxes[box.id];
  if (progress.solved || !progress.unlocked) return;
  if (!value.trim()) return;
  if (!(await matchesHash(value, box.riddle.answerHash))) return;
  progress.solved = true;
  progress.answerAttempts += 1;
  progress.solvedAt = progress.solvedAt ?? nowIso();
  activeFicheStepByBox.set(box.id, 3);
  setMessage(`Bonne réponse ! Mot ajouté au carnet : ${box.riddle.collectedWord}.`, 'ok');
  pendingFx = { boxId: box.id, kind: 'correct' };
  persistAndRender();
}

function revealDecoder(box: TrailBox): void {
  const progress = state.boxes[box.id];
  if (progress.decoderUsed) return;
  const confirmed = window.confirm(
    `Utiliser le décrypteur ROT13 te fera perdre ${DECODER_PENALTY} points sur cette boîte. Continuer ?`
  );
  if (!confirmed) return;
  progress.decoderUsed = true;
  setMessage(`Décrypteur activé : −${DECODER_PENALTY} pts sur cette boîte.`, 'info');
  persistAndRender();
}

function revealCadenas(box: TrailBox): void {
  if (!box.cadenasReveal) return;
  const progress = state.boxes[box.id];
  if (progress.unlocked) return;
  const confirmed = window.confirm(
    `Voir le code du cadenas te fera perdre ${box.cadenasReveal.penalty} points sur cette boîte. Continuer ?`
  );
  if (!confirmed) return;
  progress.cadenasRevealed = true;
  progress.unlocked = true;
  progress.unlockAttempts += 1;
  progress.unlockedAt = progress.unlockedAt ?? nowIso();
  progress.notes.cadenasCode = box.cadenasReveal.code;
  activeFicheStepByBox.set(box.id, 2);
  setMessage(
    `Code révélé : ${box.cadenasReveal.code}. Boîte ouverte (−${box.cadenasReveal.penalty} pts).`,
    'info'
  );
  pendingFx = { boxId: box.id, kind: 'correct' };
  persistAndRender();
}

function computeMysteryCodeFromForm(form: HTMLFormElement): number {
  const get = (name: string) => Number((form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? 0);
  const cascade = get('cascade');
  if (cascade === 0) return Number.NaN;

  return Math.round(
    (get('milan') * get('fromage')) / cascade +
      get('vache') +
      get('puyMary') * get('volcan') +
      get('gentiane')
  );
}

async function submitMysteryCode(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const code = computeMysteryCodeFromForm(form);

  state.final.codeAttempts += 1;
  state.final.lastComputedCode = code;

  if (Number.isNaN(code)) {
    setMessage('La valeur Cascade ne peut pas être zéro.', 'danger');
    persistAndRender();
    return;
  }

  if (await matchesHash(String(code), TRIZAC_TRAIL.final.codeMystereHash)) {
    state.final.codeSolved = true;
    state.final.solvedAt = state.final.solvedAt ?? nowIso();
    state.completedAt = state.completedAt ?? nowIso();
    setMessage('Code mystère validé. Enquête terminée !', 'ok');
  } else {
    setMessage(`Code calculé : ${code}. Ce n’est pas encore le bon code mystère.`, 'danger');
  }

  persistAndRender();
}

function renderShell(content: string, footer = ''): void {
  app.innerHTML = `
    <div class="app-shell${footer ? ' has-footer' : ''}">
      <header class="app-header">
        <div class="brand">
          <div class="brand-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6"></circle><path d="M20 20l-4.3-4.3"></path></svg>
          </div>
          <div>
            <h1>${TRIZAC_TRAIL.name}</h1>
            <p>${TRIZAC_TRAIL.commune}</p>
          </div>
        </div>
        <div class="header-actions">
          ${state.startedAt ? '<button class="btn ghost btn-icon" data-action="reset" aria-label="Recommencer l’enquête" title="Recommencer">↺</button>' : ''}
        </div>
      </header>
      <main class="main">${content}</main>
      ${footer}
    </div>
  `;

  app
    .querySelectorAll('[data-action="locate"]')
    .forEach((el) => el.addEventListener('click', () => locateUser()));
  app.querySelector('[data-action="reset"]')?.addEventListener('click', () => resetGame());
}

function renderWelcome(): void {
  renderShell(`
    <section class="hero">
      <div>
        <p class="badge">PWA légère · Leaflet · Sans base de données</p>
        <h2 class="hero-title">${TRIZAC_TRAIL.tagline ?? 'Mène l’enquête avec Triz.'}</h2>
        <p class="hero-subtitle">
          ${TRIZAC_TRAIL.intro ?? 'Une version MVP locale et offline-first du parcours de Trizac : carte, GPS, énigmes, carnet et score final directement sur le téléphone.'}
        </p>
        <div class="badge-row">
          <span class="badge">⛪ Pierre romane</span>
          <span class="badge">🐂 Estives</span>
          <span class="badge">🌋 Volcans</span>
          <span class="badge">💧 Pioulat</span>
        </div>
        <button class="btn primary" data-action="start">Commencer l’enquête</button>
      </div>
      <aside class="card">
        <h3>Règles terrain</h3>
        <p>Reste sur l’espace public, respecte les habitants et ne déplace aucun élément physique.</p>
        <p>Le GPS sert uniquement pendant la partie pour vérifier la proximité des boîtes.</p>
        <p class="small">Cette version ne crée aucun compte et n’envoie pas de données à une base distante.</p>
        <p class="small">Les boîtes ne s’ouvrent qu’une fois sur place : active la localisation à l’arrivée à Trizac.</p>
      </aside>
    </section>
  `);

  app.querySelector('[data-action="start"]')?.addEventListener('click', () => startGame());
}

function renderGame(): void {
  const active = activeBox();
  const distance = getDistanceToBox(active);
  const bearing = state.lastKnownPosition ? Math.round(bearingDegrees(state.lastKnownPosition, active.point)) : undefined;

  // Quand on quitte l'onglet Carte, on démonte proprement Leaflet (anti-fuite),
  // en mémorisant centre/zoom pour les restaurer au retour.
  if (activeView !== 'carte' && map) {
    lastMapView = { center: [map.getCenter().lat, map.getCenter().lng], zoom: map.getZoom() };
    map.remove();
    map = undefined;
    userMarker = undefined;
    boxMarkers = new Map();
  }

  let view = '';
  if (activeView === 'carte') view = renderMapView(active, distance, bearing);
  else if (activeView === 'boites') view = renderBoxesView();
  else if (activeView === 'carnet') view = renderCarnetView();
  else if (activeView === 'fiche') view = renderActiveBox(active, distance, bearing);
  else view = renderProgressionView();

  renderShell(`<div class="view view-${activeView}">${view}</div>${renderToast()}`, renderTabBar());

  bindGameEvents();
  bindTabBar();
  applyRevealAndFx(active);
  if (activeView === 'carte') queueMicrotask(() => initOrUpdateMap());
}

function renderTabBar(): string {
  const solved = solvedCount(state);
  const tabs: Array<{ id: AppView; icon: string; label: string; badge?: string }> = [
    { id: 'carte', icon: '🗺️', label: 'Carte' },
    { id: 'boites', icon: '📍', label: 'Boîtes', badge: `${solved}/${TRIZAC_TRAIL.boxes.length}` },
    { id: 'fiche', icon: '🔎', label: 'Indice' },
    { id: 'carnet', icon: '📓', label: 'Carnet' },
    { id: 'progression', icon: '🏅', label: 'Progrès' }
  ];
  return `
    <nav class="tabbar" aria-label="Navigation principale">
      ${tabs
        .map(
          (tab) => `
        <button class="tab ${tab.id === activeView ? 'active' : ''}" data-view="${tab.id}" aria-current="${tab.id === activeView ? 'page' : 'false'}">
          <span class="tab-icon" aria-hidden="true">${tab.icon}</span>
          <span class="tab-label">${tab.label}</span>
          ${tab.badge ? `<span class="tab-badge">${tab.badge}</span>` : ''}
        </button>`
        )
        .join('')}
    </nav>
  `;
}

function bindTabBar(): void {
  app.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((button) => {
    button.addEventListener('click', () => switchView(button.dataset.view as AppView));
  });
}

function renderMapView(box: TrailBox, distance?: number, bearing?: number): string {
  return `
    <div class="map-screen">
      <div id="map" aria-label="Carte du parcours"></div>
      <div class="map-hud">
        <button class="map-target" data-view="fiche" aria-label="Ouvrir la fiche de ${box.name}">
          <span class="map-target-icon">${box.icon ?? '📍'}</span>
          <span class="map-target-body">
            <strong>${box.order}. ${box.name}</strong>
            <span class="small">${formatDistance(distance)}${bearing !== undefined ? ` · cap ${bearing}°` : ''} · ${statusLabel(box)}</span>
          </span>
          <span class="chev">›</span>
        </button>
      </div>
      <button class="fab" data-action="locate" aria-label="Actualiser ma position GPS" title="Ma position">📍</button>
    </div>
  `;
}

function renderBoxesView(): string {
  return `
    <header class="view-head">
      <h2>Les ${TRIZAC_TRAIL.boxes.length} boîtes</h2>
      <p class="small">Touche une boîte pour ouvrir sa fiche.</p>
    </header>
    <section class="card">${renderCarnetGauge()}</section>
    ${renderBoxList()}
  `;
}

function renderProgressionView(): string {
  const score = computeScore(state);
  const decoderUsedCount = TRIZAC_TRAIL.boxes.filter((box) => state.boxes[box.id]?.decoderUsed).length;
  return `
    <header class="view-head"><h2>Progression</h2></header>
    <section class="card">
      ${renderCarnetGauge()}
      <div class="progress-grid">
        <div class="metric"><span>Temps</span><strong>${elapsedMinutes(state) ?? 0}′</strong></div>
        <div class="metric"><span>Score</span><strong>${score.total}</strong></div>
        <div class="metric"><span>Décrypteurs</span><strong>${decoderUsedCount}</strong></div>
      </div>
    </section>
    ${renderFinalPanel()}
    ${renderScorePanel()}
  `;
}

function renderToast(): string {
  if (!message) return '';
  const icon = message.type === 'ok' ? '✓' : message.type === 'danger' ? '⚠️' : 'ℹ️';
  return `<div class="toast ${message.type}" data-toast role="status" aria-live="polite"><span class="toast-icon">${icon}</span><span>${message.text}</span></div>`;
}

function renderCarnetGauge(): string {
  const solved = solvedCount(state);
  const seals = TRIZAC_TRAIL.boxes
    .map((box) => {
      const progress = state.boxes[box.id];
      const cls = progress?.solved ? 'solved' : progress?.unlocked ? 'unlocked' : 'locked';
      const label = `${box.order}. ${box.name} — ${statusLabel(box)}`;
      return `<button class="seal-slot ${cls} ${box.id === state.activeBoxId ? 'active' : ''}" data-box-id="${box.id}" title="${label}" aria-label="${label}">${progress?.solved ? box.icon ?? '✓' : ''}</button>`;
    })
    .join('');
  return `
    <div class="carnet">
      <div class="carnet-head">
        <span class="carnet-title">Carnet de Triz</span>
        <span class="small">${solved} / ${TRIZAC_TRAIL.boxes.length} sceaux</span>
      </div>
      <div class="seal-track">${seals}</div>
    </div>
  `;
}

/**
 * Pose le LQIP, anime la mise au point du lieu (flou dégressif) depuis le dernier
 * niveau connu vers la cible, et joue l'effet bonne/mauvaise réponse en attente.
 */
function applyRevealAndFx(box: TrailBox): void {
  const figure = app.querySelector<HTMLElement>('[data-place]');
  if (figure) {
    const media = figure.querySelector<HTMLElement>('[data-place-media]');
    if (media && box.blurDataURL) media.style.setProperty('--lqip', `url("${box.blurDataURL}")`);

    const target = revealLevel(box);
    const previous = prevRevealByBox.get(box.id) ?? 0;
    figure.style.setProperty('--reveal', String(previous));
    // Double rAF : on laisse le navigateur peindre la valeur de départ avant d'animer.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => figure.style.setProperty('--reveal', String(target)))
    );
    prevRevealByBox.set(box.id, target);
  }

  if (pendingFx) {
    const card = app.querySelector<HTMLElement>('[data-active-box-card]');
    if (card && card.dataset.activeBoxCard === pendingFx.boxId) {
      const cls = pendingFx.kind === 'correct' ? 'is-correct' : 'is-wrong';
      card.classList.add(cls);
      navigator.vibrate?.(pendingFx.kind === 'correct' ? [35, 25, 90] : 70);
      if (pendingFx.kind === 'correct') {
        const word = card.querySelector<HTMLElement>('[data-collected]');
        if (word?.textContent) scrambleReveal(word, word.textContent);
      }
      setTimeout(() => card.classList.remove(cls), 900);
    }
    pendingFx = undefined;
  }

  // Toast : se retire à la fin de l'animation de sortie, avec un filet de
  // sécurité minuté (sinon en prefers-reduced-motion il ne partirait jamais).
  const toast = app.querySelector<HTMLElement>('[data-toast]');
  if (toast) {
    window.clearTimeout(toastTimer);
    const dismiss = (): void => {
      message = undefined;
      toast.remove();
    };
    toast.addEventListener('animationend', (event) => {
      if ((event as AnimationEvent).animationName === 'toast-out') dismiss();
    });
    toastTimer = window.setTimeout(dismiss, 4600);
  }
}

function renderBoxList(): string {
  return `
    <section class="card">
      <h2>Boîtes</h2>
      <div class="box-list trail">
        ${TRIZAC_TRAIL.boxes
          .map((box) => {
            const progress = state.boxes[box.id];
            const cls = progress?.solved ? 'solved' : progress?.unlocked ? 'unlocked' : 'locked';
            const distance = getDistanceToBox(box);
            const mark = progress?.solved ? '✓' : progress?.unlocked ? box.icon ?? '◔' : '🔒';
            return `
              <button class="box-button ${cls} ${box.id === state.activeBoxId ? 'active' : ''}" data-box-id="${box.id}">
                <span class="box-seal ${cls}">${mark}</span>
                <span class="box-meta">
                  <strong>${box.order}. ${box.name}</strong>
                  <span class="box-sub small"><span class="state-chip ${cls}">${statusLabel(box)}</span><span class="dot-sep">·</span>${box.visualTag ?? 'étape'}<span class="dot-sep">·</span>${formatDistance(distance)}</span>
                </span>
                <span class="chev">›</span>
              </button>
            `;
          })
          .join('')}
      </div>
    </section>
  `;
}

function renderPlaceReveal(box: TrailBox, distance?: number): string {
  const progress = state.boxes[box.id];
  const phase = progress?.solved ? 'sceau obtenu' : progress?.unlocked ? 'boîte ouverte' : 'en approche';
  // `--reveal` est posé à la valeur précédente puis animé vers la cible dans applyRevealAndFx.
  return `
    <figure class="place-reveal ${progress?.solved ? 'is-solved' : ''}" data-place style="--reveal:0">
      <div class="place-reveal__media" data-place-media>
        ${box.image ? `<img class="place-photo" src="${box.image}" alt="${box.imageAlt ?? box.name}" loading="lazy" decoding="async" onload="this.classList.add('is-loaded')" onerror="this.remove()" />` : ''}
      </div>
      ${progress?.solved ? '<span class="seal" aria-hidden="true">✓</span>' : ''}
      <figcaption class="place-caption">
        <span>${box.icon ?? '📍'} ${box.visualTag ?? 'étape'}</span>
        <span class="small">${phase}${distance !== undefined ? ` · ${formatDistance(distance)}` : ''}</span>
      </figcaption>
    </figure>
  `;
}

/** Étape active de la fiche d'une boîte (ephemeral, par session). */
type FicheStep = 1 | 2 | 3;
const activeFicheStepByBox = new Map<string, FicheStep>();

/**
 * Cherche la prochaine boîte non terminée (selon l'ordre du parcours) à partir
 * de la boîte courante. « Terminée » = énigme résolue ET valeur de pierre notée.
 * Renvoie undefined si toutes les boîtes sont complètes (→ on bascule vers le
 * panneau final dans Progrès).
 */
function findNextUnfinishedBox(currentBox: TrailBox): TrailBox | undefined {
  const ordered = [...TRIZAC_TRAIL.boxes].sort((a, b) => a.order - b.order);
  const startIdx = ordered.findIndex((b) => b.id === currentBox.id);
  for (let offset = 1; offset <= ordered.length; offset++) {
    const candidate = ordered[(startIdx + offset) % ordered.length];
    const np = state.boxes[candidate.id];
    const fullyDone = np.solved && np.notes.stoneValue.trim() !== '';
    if (!fullyDone) return candidate;
  }
  return undefined;
}

function defaultFicheStep(box: TrailBox): FicheStep {
  const p = state.boxes[box.id];
  if (!p.unlocked) return 1;
  if (!p.solved) return 2;
  return 3;
}

function currentFicheStep(box: TrailBox): FicheStep {
  const requested = activeFicheStepByBox.get(box.id) ?? defaultFicheStep(box);
  const progress = state.boxes[box.id];
  // Filet de sécurité : si l'étape mémorisée est verrouillée (cadenas pas
  // ouvert, énigme pas résolue), on retombe sur l'étape la plus haute accessible.
  if (requested === 3 && !progress.solved) return progress.unlocked ? 2 : 1;
  if (requested === 2 && !progress.unlocked) return 1;
  return requested;
}

function ficheStepStatus(box: TrailBox, step: FicheStep): 'done' | 'current' | 'todo' {
  const p = state.boxes[box.id];
  const active = currentFicheStep(box);
  const isDone =
    (step === 1 && p.unlocked) ||
    (step === 2 && p.solved) ||
    (step === 3 && Number.isFinite(Number(p.notes.stoneValue)) && p.notes.stoneValue.trim() !== '');
  if (isDone) return 'done';
  if (step === active) return 'current';
  return 'todo';
}

function renderActiveBox(box: TrailBox, distance?: number, bearing?: number): string {
  const step = currentFicheStep(box);
  const stepContent =
    step === 1 ? renderFicheStep1(box) : step === 2 ? renderFicheStep2(box) : renderFicheStep3(box);

  return `
    <section class="card" data-active-box-card="${box.id}">
      ${renderPlaceReveal(box, distance)}
      <p class="badge">Boîte ${box.order} · ${box.plusCode ?? 'coordonnées terrain'}</p>
      <h2>${box.icon ?? '📍'} ${box.name}</h2>
      <p class="small">
        Distance : <strong>${formatDistance(distance)}</strong>
        ${bearing !== undefined ? ` · Cap : <strong>${bearing}°</strong>` : ''}
        · Rayon : ${box.radiusMeters} m
      </p>
      ${renderFicheStepTabs(box)}
      <div class="fiche-step">${stepContent}</div>
      <div class="footer-actions">
        <button class="btn ghost" data-action="locate">📍 Ma position</button>
      </div>
    </section>
  `;
}

function renderFicheStepTabs(box: TrailBox): string {
  const labels: Record<FicheStep, string> = { 1: 'Code', 2: 'Énigme', 3: 'Pierre' };
  const progress = state.boxes[box.id];
  const lockedReason: Record<FicheStep, string | null> = {
    1: null,
    2: progress.unlocked ? null : 'Ouvre d’abord le cadenas (étape 1).',
    3: progress.solved ? null : 'Résous d’abord l’énigme (étape 2).'
  };
  return `
    <div class="fiche-steps" role="tablist" aria-label="Étapes de la boîte">
      ${([1, 2, 3] as FicheStep[])
        .map((n) => {
          const status = ficheStepStatus(box, n);
          const isCurrent = currentFicheStep(box) === n;
          const locked = lockedReason[n];
          const disabled = locked ? 'disabled aria-disabled="true"' : '';
          const lockMark = locked ? '<span class="fiche-step-lock" aria-hidden="true">🔒</span>' : '';
          return `
            <button class="fiche-step-tab ${status} ${isCurrent ? 'active' : ''} ${locked ? 'locked' : ''}" role="tab" aria-selected="${isCurrent}" data-fiche-step="${n}" data-fiche-box="${box.id}" ${disabled} ${locked ? `title="${locked}"` : ''}>
              <span class="fiche-step-num">${status === 'done' ? '✓' : n}</span>
              <span class="fiche-step-label">${labels[n]}</span>
              ${lockMark}
            </button>
          `;
        })
        .join('')}
    </div>
  `;
}

/** Étape 1 : ouvrir le cadenas. Aucune mention d'énigme ROT13 ni de pierre. */
function renderFicheStep1(box: TrailBox): string {
  const progress = state.boxes[box.id];
  if (progress.unlocked) {
    const revealedHint = progress.cadenasRevealed
      ? ` <span class="small">(révélé via l’aide, −${box.cadenasReveal?.penalty ?? 0} pts)</span>`
      : '';
    return `
      <div class="notice ok">Cadenas ouvert. Code noté dans ton carnet : <span class="kbd">${escapeText(progress.notes.cadenasCode || '••••')}</span>${revealedHint}.</div>
      ${box.lore ? `<p class="box-lore">${box.lore}</p>` : ''}
    `;
  }
  return `
    <h3>Trouver le code du cadenas</h3>
    ${box.fieldMission ? `<p>${box.fieldMission}</p>` : ''}
    <form data-unlock-form="${box.id}" class="input-row">
      <input name="unlock-code" inputmode="text" autocomplete="off" placeholder="Code à 4 chiffres" aria-label="Code de la boîte ${box.name}" />
      <button class="btn primary" type="submit">Ouvrir</button>
    </form>
    <p class="small auto-validate-note">Le cadenas s’ouvre automatiquement dès que le bon code est saisi.</p>
    ${renderCadenasRevealOption(box)}
  `;
}

function renderCadenasRevealOption(box: TrailBox): string {
  if (!box.cadenasReveal) return '';
  return `
    <div class="helper-tool helper-tool--gated">
      <strong>Code trop dur ?</strong>
      <p class="small">Tu peux demander à voir le code directement, mais cela coûte <strong>−${box.cadenasReveal.penalty} points</strong> sur cette boîte.</p>
      <button class="btn ghost" data-action="reveal-cadenas" data-cadenas-box="${box.id}" type="button">🔓 Révéler le code (−${box.cadenasReveal.penalty} pts)</button>
    </div>
  `;
}

/** Étape 2 : déchiffrer le mot ROT13. Aucune mention du code cadenas ni de la pierre. */
function renderFicheStep2(box: TrailBox): string {
  const progress = state.boxes[box.id];
  if (!progress.unlocked) {
    return `
      <div class="notice">Cette étape se débloque après l’étape 1.</div>
    `;
  }
  if (progress.solved) {
    return `
      <div class="notice ok">Énigme résolue. Mot collecté : <span class="kbd" data-collected>${box.riddle.collectedWord}</span></div>
      <p class="small">Ce mot rejoint ton carnet et participera à la phrase finale.</p>
    `;
  }
  return `
    <h3>${box.riddle.title}</h3>
    <p>${box.riddle.prompt}</p>
    ${renderHelperTool(box)}
    <form data-riddle-form="${box.id}" class="input-row">
      <input name="riddle-answer" inputmode="text" autocomplete="off" placeholder="Réponse" aria-label="Réponse de l’énigme" />
      <button class="btn primary" type="submit">Valider</button>
    </form>
    <p class="small auto-validate-note">L’énigme se valide automatiquement dès que la bonne réponse est saisie.</p>
  `;
}

/** Étape 3 : noter le numéro de la pierre peinte. Aucune mention des autres. */
function renderFicheStep3(box: TrailBox): string {
  const progress = state.boxes[box.id];
  const stoneName = box.visualTag?.split('·').pop()?.trim() ?? 'pierre';
  const noted = progress.notes.stoneValue.trim() !== '';
  return `
    <h3>Pierre peinte : « ${stoneName} »</h3>
    <p>Dans la boîte, repère la pierre peinte représentant <strong>${stoneName}</strong>. Un <strong>nombre</strong> y est inscrit : c’est lui qu’il faut noter dans ton carnet pour l’énigme finale.</p>
    <form data-stone-form="${box.id}" class="input-row">
      <input name="stone-value" type="number" inputmode="numeric" autocomplete="off" placeholder="Nombre inscrit sur la pierre" value="${escapeAttr(progress.notes.stoneValue)}" />
      <button class="btn primary" type="submit">${noted ? 'Mettre à jour' : 'Enregistrer'}</button>
    </form>
    ${noted ? `<div class="notice ok">Valeur enregistrée dans le carnet : <strong>${escapeText(progress.notes.stoneValue)}</strong>.</div>` : ''}
  `;
}

function renderHelperTool(box: TrailBox): string {
  if (box.riddle.type === 'rot13') {
    const progress = state.boxes[box.id];
    if (!progress.decoderUsed) {
      return `
        <div class="helper-tool helper-tool--gated">
          <strong>Décrypteur ROT13 disponible</strong>
          <p class="small">Tu peux décoder le mot directement, mais cela coûte <strong>−${DECODER_PENALTY} points</strong> sur cette boîte. Essaie d’abord avec un papier et un stylo.</p>
          <button class="btn ghost" data-action="reveal-decoder" data-decoder-box="${box.id}" type="button">🔓 Utiliser le décrypteur (−${DECODER_PENALTY} pts)</button>
        </div>
      `;
    }
    return `
      <div class="helper-tool helper-tool--revealed">
        <label>Outil ROT13 <span class="small">— déjà utilisé : −${DECODER_PENALTY} pts comptabilisés</span></label>
        <textarea data-tool="rot13-input" placeholder="Colle le texte chiffré ici"></textarea>
        <button class="btn" data-action="rot13" type="button">Déchiffrer</button>
        <output class="notice" data-tool="rot13-output">Le résultat apparaîtra ici.</output>
      </div>
    `;
  }

  if (box.riddle.type === 'morse') {
    return `
      <div class="helper-tool">
        <label>Décodeur Morse</label>
        <textarea data-tool="morse-input" placeholder="Exemple : .- ..-"></textarea>
        <button class="btn" data-action="morse" type="button">Décoder</button>
        <output class="notice" data-tool="morse-output">Sépare les lettres par des espaces.</output>
      </div>
    `;
  }

  if (box.riddle.type === 'alphabet') {
    return `
      <div class="helper-tool">
        <label>Lettre ↔ rang</label>
        <input data-tool="alphabet-input" placeholder="Exemple : TRIZ" />
        <button class="btn" data-action="alphabet" type="button">Afficher les rangs</button>
        <output class="notice" data-tool="alphabet-output">A=1 · B=2 · C=3…</output>
      </div>
    `;
  }

  if (box.riddle.type === 'substitution') {
    return `<div class="helper-tool"><strong>Substitution</strong><p class="small">Note la clé trouvée sur place, puis remplace chaque nombre par sa lettre.</p></div>`;
  }

  if (box.riddle.type === 'image') {
    return `<div class="helper-tool"><strong>Pierres peintes</strong><p class="small">Associe chaque dessin à son nombre. Les valeurs serviront aussi au CODE MYSTÈRE final.</p></div>`;
  }

  return '';
}

/**
 * Carnet de route : un espace persistant où le joueur consigne ce qu'il
 * trouve dans chaque boîte (code du cadenas, valeur de la pierre peinte,
 * brouillon libre). Les saisies sont auto-sauvegardées (debouncées) et
 * réutilisées par le formulaire d'équation finale.
 */
function renderCarnetView(): string {
  const sheets = TRIZAC_TRAIL.boxes
    .map((box) => {
      const progress = state.boxes[box.id];
      const stoneName = box.visualTag?.split('·').pop()?.trim() ?? 'pierre';
      const status = progress.solved ? 'résolue' : progress.unlocked ? 'ouverte' : 'à trouver';
      const statusClass = progress.solved ? 'solved' : progress.unlocked ? 'unlocked' : 'locked';
      const decipheredLine = progress.solved
        ? `<div class="carnet-line carnet-line--found"><span>Mot déchiffré</span><strong>${box.riddle.collectedWord}</strong></div>`
        : `<div class="carnet-line"><span>Mot déchiffré</span><em class="small">Résous l’énigme ROT13 pour le révéler.</em></div>`;
      return `
        <details class="carnet-sheet" ${progress.unlocked || progress.solved ? 'open' : ''}>
          <summary>
            <span class="carnet-sheet-num">${box.order}</span>
            <span class="carnet-sheet-title">
              <strong>${box.name}</strong>
              <span class="state-chip ${statusClass}">${status}</span>
            </span>
            <span class="chev">›</span>
          </summary>
          <div class="carnet-body">
            <label class="carnet-field">
              <span>Code cadenas (4 chiffres)</span>
              <input data-carnet-field="cadenasCode" data-carnet-box="${box.id}" inputmode="numeric" autocomplete="off" placeholder="ex. 0000" value="${escapeAttr(progress.notes.cadenasCode)}" />
            </label>
            ${decipheredLine}
            <label class="carnet-field">
              <span>Valeur de la pierre « ${stoneName} »</span>
              <input data-carnet-field="stoneValue" data-carnet-box="${box.id}" type="number" inputmode="numeric" autocomplete="off" placeholder="valeur peinte sur la pierre" value="${escapeAttr(progress.notes.stoneValue)}" />
            </label>
            <label class="carnet-field">
              <span>Notes libres</span>
              <textarea data-carnet-field="freeText" data-carnet-box="${box.id}" rows="2" placeholder="croquis, hypothèses, observations…">${escapeText(progress.notes.freeText)}</textarea>
            </label>
          </div>
        </details>
      `;
    })
    .join('');

  const fragments = collectedFragments(state);
  const phrasePreview = fragments.length
    ? fragments.map((fragment) => `<span>${fragment}</span>`).join(' · ')
    : '<em class="small">Résous tes énigmes ROT13 pour rassembler les fragments.</em>';

  const stoneTotal = TRIZAC_TRAIL.boxes.reduce((sum, box) => {
    const raw = Number(state.boxes[box.id].notes.stoneValue);
    return sum + (Number.isFinite(raw) ? raw : 0);
  }, 0);

  return `
    <header class="view-head">
      <h2>📓 Carnet de route</h2>
      <p class="small">Note tes trouvailles boîte par boîte. Tes saisies sont sauvegardées sur ce téléphone et réutilisées pour l’équation finale.</p>
    </header>
    <section class="card">
      <div class="carnet-sheets">${sheets}</div>
    </section>
    <section class="card">
      <h3>🧩 Vers l’énigme finale</h3>
      <div class="carnet-line"><span>Fragments collectés (ordre des boîtes)</span></div>
      <p class="carnet-phrase-preview">${phrasePreview}</p>
      <div class="carnet-line carnet-line--found">
        <span>Somme des valeurs notées</span>
        <strong data-carnet-stone-total>${stoneTotal}</strong>
      </div>
      <p class="small">L’équation finale combine ces valeurs selon la formule : ${TRIZAC_TRAIL.final.equationLabel}. Va dans l’onglet <strong>Progrès</strong> pour valider.</p>
    </section>
  `;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Met à jour une note du carnet et persiste l'état sans re-render complet. */
function updateCarnetNote(boxId: string, field: keyof import('./types').BoxNotes, value: string): void {
  const progress = state.boxes[boxId];
  if (!progress) return;
  progress.notes[field] = value;
  saveState(state);
  // Mise à jour live de la prévisualisation de la somme des pierres si visible.
  if (field === 'stoneValue' && activeView === 'carnet') {
    const total = TRIZAC_TRAIL.boxes.reduce((sum, box) => {
      const raw = Number(state.boxes[box.id].notes.stoneValue);
      return sum + (Number.isFinite(raw) ? raw : 0);
    }, 0);
    const totalEl = app.querySelector<HTMLElement>('[data-carnet-stone-total]');
    if (totalEl) totalEl.textContent = String(total);
  }
}

function renderFinalPanel(): string {
  if (!allBoxesSolved(state)) return '';

  return `
    <section class="card final-card">
      <p class="badge">Final</p>
      <h2>Secret de Triz</h2>
      ${TRIZAC_TRAIL.final.story ? `<p class="box-lore">${TRIZAC_TRAIL.final.story}</p>` : ''}
      <h3>Phrase finale</h3>
      <p class="small">Les mots de liaison sont déjà en place. <strong>Choisis un fragment</strong> (chip), puis <strong>touche un emplacement</strong> pour le déposer. Touche un fragment déjà posé pour le reprendre.</p>
      ${renderPhraseBoard()}
      <h3>Code mystère de la 8e boîte</h3>
      <p class="small">${TRIZAC_TRAIL.final.equationLabel}</p>
      <p class="small">Les valeurs viennent automatiquement de ton <strong>carnet</strong> (onglet 📓). Tu peux aussi les saisir ici directement.</p>
      <div class="notice">⚠️ Le calcul est fait par l’app : <strong>cette validation ne rapporte aucun point</strong>. Pour scorer, concentre-toi sur la phrase finale. Le code reste indispensable pour ouvrir la 8e boîte et débloquer le bonus de temps.</div>
      <form data-mystery-code-form>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;">
          <input name="milan"    type="number" inputmode="numeric" placeholder="Milan (boîte 7)"     value="${escapeAttr(state.boxes['plan-eau-pioulat']?.notes.stoneValue ?? '')}" />
          <input name="fromage"  type="number" inputmode="numeric" placeholder="Fromage (boîte 6)"   value="${escapeAttr(state.boxes['chemin-du-calvaire']?.notes.stoneValue ?? '')}" />
          <input name="cascade"  type="number" inputmode="numeric" placeholder="Cascade (boîte 1)"   value="${escapeAttr(state.boxes['eglise-st-beauzire']?.notes.stoneValue ?? '')}" />
          <input name="vache"    type="number" inputmode="numeric" placeholder="Vache (boîte 4)"     value="${escapeAttr(state.boxes['foirail']?.notes.stoneValue ?? '')}" />
          <input name="puyMary"  type="number" inputmode="numeric" placeholder="Puy Mary (boîte 2)"  value="${escapeAttr(state.boxes['croix-de-bethleem']?.notes.stoneValue ?? '')}" />
          <input name="volcan"   type="number" inputmode="numeric" placeholder="Volcan (boîte 5)"    value="${escapeAttr(state.boxes['route-des-montagnes']?.notes.stoneValue ?? '')}" />
          <input name="gentiane" type="number" inputmode="numeric" placeholder="Gentiane (boîte 3)"  value="${escapeAttr(state.boxes['ancienne-ecole-garcons']?.notes.stoneValue ?? '')}" />
        </div>
        <div class="footer-actions">
          <button class="btn primary" type="submit" ${state.final.codeSolved ? 'disabled' : ''}>${state.final.codeSolved ? 'Code validé ✓' : 'Calculer et valider'}</button>
          ${state.final.lastComputedCode !== undefined ? `<span class="badge">Dernier calcul : ${state.final.lastComputedCode}</span>` : ''}
        </div>
      </form>
      ${renderSecretReveal()}
    </section>
  `;
}

/** Fragment actuellement sélectionné dans la palette (fallback clic/tap). */
let selectedFragment: string | undefined;

// === Pointer drag pour la phrase finale (mobile-first) =====================
// On utilise Pointer Events (compatible touch et souris). Un seuil de 6 px
// permet de distinguer tap (→ sélection fallback) et drag (→ ghost suivi).
const PHRASE_DRAG_THRESHOLD = 6;
interface PhraseDragContext {
  pointerId: number;
  startX: number;
  startY: number;
  sourceType: 'palette' | 'slot';
  sourceFragment: string;
  sourceSlotIndex?: number;
  sourceEl: HTMLElement;
}
let phraseDragStart: PhraseDragContext | undefined;
let phraseDragGhost: HTMLElement | undefined;
let phraseLastHoverSlot: HTMLElement | undefined;
/** Si un drag vient de se terminer, on ignore le `click` synthétique qui suit. */
let phraseDragSuppressClickUntil = 0;

// Auto-scroll : si pendant un drag le doigt s'approche des bords haut/bas de
// la zone visible, la page défile dans la direction concernée pour suivre.
const PHRASE_AUTOSCROLL_EDGE = 90; // px, taille de la zone réactive
const PHRASE_AUTOSCROLL_MAX_SPEED = 16; // px par frame
let phraseAutoScrollRaf: number | undefined;
let phraseLastPointerY = 0;
let phraseLastPointerX = 0;

function isPhraseDragSuppressedClick(): boolean {
  return performance.now() < phraseDragSuppressClickUntil;
}

function setupPhraseDrag(): void {
  app.addEventListener('pointerdown', onPhrasePointerDown);
  // Move / up sur window pour que le drag reste fluide même si le doigt sort
  // de l'élément source ou de la zone #app.
  window.addEventListener('pointermove', onPhrasePointerMove, { passive: false });
  window.addEventListener('pointerup', onPhrasePointerUp);
  window.addEventListener('pointercancel', onPhrasePointerUp);
}

function onPhrasePointerDown(event: PointerEvent): void {
  if (event.button !== undefined && event.button !== 0) return;
  if (state.final.phraseSolved) return;
  const target = event.target as HTMLElement;

  const chip = target.closest<HTMLElement>('.phrase-chip');
  if (chip && !chip.classList.contains('used')) {
    const fragment = chip.dataset.fragment;
    if (!fragment) return;
    phraseDragStart = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      sourceType: 'palette',
      sourceFragment: fragment,
      sourceEl: chip
    };
    return;
  }

  const slot = target.closest<HTMLElement>('.phrase-slot.filled');
  if (slot) {
    const idx = Number(slot.dataset.slot);
    if (!Number.isFinite(idx)) return;
    const fragment = state.final.phraseSlots[idx];
    if (!fragment) return;
    phraseDragStart = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      sourceType: 'slot',
      sourceFragment: fragment,
      sourceSlotIndex: idx,
      sourceEl: slot
    };
  }
}

function onPhrasePointerMove(event: PointerEvent): void {
  if (!phraseDragStart || event.pointerId !== phraseDragStart.pointerId) return;

  if (!phraseDragGhost) {
    const dx = Math.abs(event.clientX - phraseDragStart.startX);
    const dy = Math.abs(event.clientY - phraseDragStart.startY);
    if (dx < PHRASE_DRAG_THRESHOLD && dy < PHRASE_DRAG_THRESHOLD) return;
    phraseDragGhost = createPhraseDragGhost(phraseDragStart.sourceFragment);
    phraseDragStart.sourceEl.classList.add('phrase-chip--dragging');
    startPhraseAutoScroll();
  }

  // Empêche scroll natif / sélection texte pendant le drag (touch + souris).
  // L'auto-scroll piloté par rAF prend le relais quand on s'approche des bords.
  event.preventDefault();
  phraseLastPointerX = event.clientX;
  phraseLastPointerY = event.clientY;
  phraseDragGhost.style.left = `${event.clientX}px`;
  phraseDragGhost.style.top = `${event.clientY}px`;
  updatePhraseDragHover(event.clientX, event.clientY);
}

function onPhrasePointerUp(event: PointerEvent): void {
  if (!phraseDragStart || event.pointerId !== phraseDragStart.pointerId) return;
  const ctx = phraseDragStart;
  phraseDragStart = undefined;

  // Pas de ghost → pointerdown suivi de pointerup sans mouvement : c'est un
  // tap. On laisse le click handler standard prendre le relais.
  if (!phraseDragGhost) return;

  const under = document.elementFromPoint(event.clientX, event.clientY);
  const slot = under?.closest<HTMLElement>('.phrase-slot');

  phraseDragGhost.remove();
  phraseDragGhost = undefined;
  stopPhraseAutoScroll();
  ctx.sourceEl.classList.remove('phrase-chip--dragging');
  phraseLastHoverSlot?.classList.remove('phrase-slot--over');
  phraseLastHoverSlot = undefined;
  phraseDragSuppressClickUntil = performance.now() + 300;

  if (slot) {
    const idx = Number(slot.dataset.slot);
    if (Number.isFinite(idx)) {
      const slots = state.final.phraseSlots;
      if (ctx.sourceType === 'slot' && ctx.sourceSlotIndex !== undefined) {
        if (ctx.sourceSlotIndex === idx) {
          render();
          return;
        }
        slots[ctx.sourceSlotIndex] = '';
      }
      // Le slot cible était peut-être occupé : son contenu est remplacé
      // (= revient implicitement dans la palette).
      slots[idx] = ctx.sourceFragment;
      selectedFragment = undefined;
      saveState(state);
      void tryValidatePhraseFromSlots();
      if (!state.final.phraseSolved) render();
      return;
    }
  }

  // Largué hors de tout slot : si la source était un slot rempli, on remet
  // le fragment dans la palette en vidant le slot d'origine.
  if (ctx.sourceType === 'slot' && ctx.sourceSlotIndex !== undefined) {
    state.final.phraseSlots[ctx.sourceSlotIndex] = '';
    selectedFragment = undefined;
    saveState(state);
    render();
  } else {
    // Drag depuis la palette qui n'aboutit sur rien : on rafraîchit pour
    // retirer l'état visuel `phrase-chip--dragging`.
    render();
  }
}

function createPhraseDragGhost(fragment: string): HTMLElement {
  const ghost = document.createElement('span');
  ghost.className = 'phrase-chip phrase-chip--ghost';
  ghost.textContent = fragment;
  document.body.appendChild(ghost);
  return ghost;
}

/**
 * Boucle requestAnimationFrame qui défile la page quand le doigt s'approche
 * des bords haut/bas. Vitesse proportionnelle à la distance au bord. Tourne
 * pendant tout le drag (même si le doigt reste statique près d'un bord, on
 * continue à scroller).
 */
function startPhraseAutoScroll(): void {
  if (phraseAutoScrollRaf !== undefined) return;
  const tick = (): void => {
    if (!phraseDragGhost) {
      phraseAutoScrollRaf = undefined;
      return;
    }
    const y = phraseLastPointerY;
    const h = window.innerHeight;
    let delta = 0;
    if (y < PHRASE_AUTOSCROLL_EDGE) {
      delta = -Math.ceil(((PHRASE_AUTOSCROLL_EDGE - y) / PHRASE_AUTOSCROLL_EDGE) * PHRASE_AUTOSCROLL_MAX_SPEED);
    } else if (y > h - PHRASE_AUTOSCROLL_EDGE) {
      delta = Math.ceil(((y - (h - PHRASE_AUTOSCROLL_EDGE)) / PHRASE_AUTOSCROLL_EDGE) * PHRASE_AUTOSCROLL_MAX_SPEED);
    }
    if (delta !== 0) {
      // Scroll de la fenêtre, puis du conteneur main (la chrome PWA peut
      // utiliser un scroll interne). On essaie les deux, le navigateur
      // ignore les déplacements impossibles.
      const prevWinY = window.scrollY;
      window.scrollBy(0, delta);
      if (window.scrollY === prevWinY) {
        const mainEl = document.querySelector<HTMLElement>('.main');
        if (mainEl) mainEl.scrollBy(0, delta);
      }
      // Après scroll, le slot survolé peut changer alors que le doigt
      // n'a pas bougé : on relance la détection.
      updatePhraseDragHover(phraseLastPointerX, phraseLastPointerY);
    }
    phraseAutoScrollRaf = requestAnimationFrame(tick);
  };
  phraseAutoScrollRaf = requestAnimationFrame(tick);
}

function stopPhraseAutoScroll(): void {
  if (phraseAutoScrollRaf !== undefined) {
    cancelAnimationFrame(phraseAutoScrollRaf);
    phraseAutoScrollRaf = undefined;
  }
}

function updatePhraseDragHover(x: number, y: number): void {
  const under = document.elementFromPoint(x, y);
  const slot = under?.closest<HTMLElement>('.phrase-slot');
  if (phraseLastHoverSlot && phraseLastHoverSlot !== slot) {
    phraseLastHoverSlot.classList.remove('phrase-slot--over');
  }
  if (slot) {
    slot.classList.add('phrase-slot--over');
    phraseLastHoverSlot = slot;
  } else {
    phraseLastHoverSlot = undefined;
  }
}

const FINAL_PHRASE_PLAIN =
  'RETOURNE à TON POINT de DEPART. La DERNIERE BOITE est au COUVENT. DERRIERE le PANNEAU !';

function renderPhraseBoard(): string {
  if (state.final.phraseSolved) {
    return `
      <div class="phrase-board phrase-board--done notice ok">
        <strong>Phrase validée ✓</strong>
        <p class="phrase-resolved">${FINAL_PHRASE_PLAIN}</p>
      </div>
    `;
  }

  const fragments = collectedFragments(state);
  const slots = state.final.phraseSlots;
  const connectors = TRIZAC_TRAIL.final.phraseConnectors ?? [];

  const palette = fragments
    .map((fragment) => {
      const used = slots.includes(fragment);
      const isSelected = selectedFragment === fragment && !used;
      return `<button type="button" class="phrase-chip ${used ? 'used' : ''} ${isSelected ? 'selected' : ''}" data-fragment="${escapeAttr(fragment)}" ${used ? 'disabled aria-disabled="true"' : ''}>${escapeText(fragment)}</button>`;
    })
    .join('');

  let phraseLine = '';
  for (let i = 0; i < slots.length; i++) {
    const connector = connectors[i] ?? ' ';
    if (connector) phraseLine += `<span class="phrase-glue">${escapeText(connector)}</span>`;
    const filled = slots[i];
    phraseLine += filled
      ? `<button type="button" class="phrase-slot filled" data-slot="${i}" aria-label="Emplacement ${i + 1}, contient ${escapeAttr(filled)}">${escapeText(filled)}</button>`
      : `<button type="button" class="phrase-slot empty" data-slot="${i}" aria-label="Emplacement ${i + 1} vide">_____</button>`;
  }
  const tail = connectors[slots.length] ?? '';
  if (tail) phraseLine += `<span class="phrase-glue">${escapeText(tail)}</span>`;

  const allFilled = slots.every((s) => s.length > 0);
  const helper = selectedFragment
    ? `<p class="small">Fragment sélectionné : <strong>${escapeText(selectedFragment)}</strong>. Touche un emplacement pour le déposer.</p>`
    : allFilled
      ? '<p class="small">Tous les fragments sont placés. Si la phrase est correcte, elle se valide automatiquement.</p>'
      : '<p class="small">Touche un fragment dans la palette pour le sélectionner.</p>';

  return `
    <div class="phrase-board">
      <div class="phrase-palette" aria-label="Fragments à placer">${palette}</div>
      <p class="phrase-line">${phraseLine}</p>
      ${helper}
      <div class="footer-actions">
        <button class="btn ghost" type="button" data-action="reset-phrase-slots">Tout réinitialiser</button>
      </div>
    </div>
  `;
}

async function tryValidatePhraseFromSlots(): Promise<void> {
  const slots = state.final.phraseSlots;
  if (slots.some((s) => !s)) return;
  const connectors = TRIZAC_TRAIL.final.phraseConnectors ?? [];
  let attempt = '';
  for (let i = 0; i < slots.length; i++) {
    attempt += (connectors[i] ?? ' ') + slots[i];
  }
  attempt += connectors[slots.length] ?? '';
  state.final.phraseAttempts += 1;
  if (await matchesHash(attempt, TRIZAC_TRAIL.final.phraseAnswerHash)) {
    state.final.phraseSolved = true;
    selectedFragment = undefined;
    setMessage('Phrase finale validée !', 'ok');
    persistAndRender();
  } else {
    // Sauvegarde silencieuse : on laisse le joueur ajuster sans toast intrusif.
    saveState(state);
  }
}

function onPhraseChipClick(fragment: string): void {
  const slots = state.final.phraseSlots;
  const usedIdx = slots.findIndex((s) => s === fragment);
  if (usedIdx >= 0) {
    // Reprend un fragment déjà posé.
    slots[usedIdx] = '';
    selectedFragment = undefined;
    saveState(state);
    render();
    return;
  }
  // Toggle de la sélection.
  selectedFragment = selectedFragment === fragment ? undefined : fragment;
  render();
}

async function onPhraseSlotClick(index: number): Promise<void> {
  const slots = state.final.phraseSlots;
  if (selectedFragment) {
    slots[index] = selectedFragment;
    selectedFragment = undefined;
    saveState(state);
    await tryValidatePhraseFromSlots();
    // tryValidatePhraseFromSlots déclenche déjà render() en cas de succès ;
    // dans les autres cas on doit forcer le re-render pour montrer le dépôt.
    if (!state.final.phraseSolved) render();
  } else if (slots[index]) {
    slots[index] = '';
    saveState(state);
    render();
  }
}

function renderSecretReveal(): string {
  if (!state.final.codeSolved) return '';
  return `
    <div class="parchment" style="margin-top:1rem;">
      <span class="parchment-label">Secret de Triz</span>
      <p class="parchment-words"><span style="--i:0">TRIZAC</span></p>
      <p class="small">Bravo. La dernière boîte t'attendait au Couvent, derrière le panneau, à deux pas de la Mairie. Triz garde encore quelques mystères : reviens un jour explorer le plateau.</p>
    </div>
  `;
}

function renderScorePanel(): string {
  const score = computeScore(state);
  const { current, next } = computeRank(state);
  const badges = computeBadges(state);
  const solved = solvedCount(state);
  const toNext = next ? Math.min(1, solved / next.threshold) : 1;

  return `
    <section class="card score-card">
      <p class="badge">Carnet de l’enquêteur</p>
      <h2>Score local</h2>
      <div class="rank">
        <span class="rank-medal">${current.icon}</span>
        <div class="rank-body">
          <strong>${current.label}</strong>
          ${
            next
              ? `<span class="small">Prochain rang : ${next.label} · ${solved}/${next.threshold} sceaux</span>
                 <div class="rank-bar"><span style="width:${Math.round(toNext * 100)}%"></span></div>`
              : '<span class="small">Rang maximal atteint 🏔️</span>'
          }
        </div>
      </div>
      <div class="progress-grid">
        <div class="metric"><span>Boîtes</span><strong>${score.boxesPoints}</strong></div>
        <div class="metric"><span>Final</span><strong>${score.finalPoints}</strong></div>
        <div class="metric"><span>Temps</span><strong>${score.timeBonus}</strong></div>
      </div>
      <div class="badge-grid">
        ${badges
          .map(
            (badge) =>
              `<div class="trophy ${badge.earned ? 'earned' : 'locked'}">
                 <span class="trophy-icon">${badge.icon}</span>
                 <span class="trophy-label">${badge.label}</span>
                 <span class="small">${badge.hint}</span>
               </div>`
          )
          .join('')}
      </div>
      ${
        state.final.codeSolved
          ? `<div class="notice ok"><strong>Enquête terminée.</strong> Score final : ${score.total} points.</div>
             <button class="btn primary full" data-action="share">📣 Partager mon score sur Facebook</button>
             <p class="small">Tu seras redirigé·e vers Facebook : <strong>sélectionne le groupe Trizac</strong> dans le sélecteur de destination pour publier ton score avec un aperçu du jeu.</p>`
          : '<p class="small">Le score reste local à ce téléphone : aucune base de données, aucun classement global.</p>'
      }
    </section>
  `;
}

/**
 * Construit le texte du partage de score. Pas trop long pour rester lisible
 * dans la zone « commentaire » d'un post Facebook (ou tweet).
 */
function buildShareText(): string {
  const score = computeScore(state);
  const { current } = computeRank(state);
  return [
    `🔎 Geocaching de l'estive — ${current.label}`,
    `${solvedCount(state)}/${TRIZAC_TRAIL.boxes.length} sceaux · ${score.total} points`,
    `« ${collectedPhrase(state)} »`,
    'Viens essayer le parcours à Trizac !'
  ].join('\n');
}

/**
 * URL publique de l'app à partager. En prod, fournie via `VITE_PUBLIC_URL`
 * (cf. .env.example). En l'absence, on retombe sur `window.location.origin`
 * — utile en dev, mais Facebook ne fera pas d'aperçu sur localhost.
 */
function getShareUrl(): string {
  const envUrl = import.meta.env.VITE_PUBLIC_URL as string | undefined;
  return (envUrl && envUrl.length > 0 ? envUrl : window.location.origin).replace(/\/$/, '');
}

async function shareScore(): Promise<void> {
  const text = buildShareText();
  const url = getShareUrl();

  // 1) Web Share API : sur mobile (iOS/Android), ouvre le picker natif qui
  //    inclut Facebook (et son flot interne pour publier dans un groupe).
  //    L'URL portera les balises Open Graph pour un aperçu riche.
  if (navigator.share) {
    try {
      await navigator.share({ title: "Geocaching de l'estive", text, url });
      return;
    } catch (error) {
      // Annulé par l'utilisateur : on ne tombe pas en fallback (l'intention
      // était claire). DOMException name "AbortError".
      if ((error as DOMException)?.name === 'AbortError') return;
      // Sinon (pas supporté, refus de permission), on bascule sur Facebook.
    }
  }

  // 2) Bureau ou navigateur sans Web Share : on ouvre directement le dialogue
  //    de partage Facebook. L'utilisateur choisit le groupe Trizac dedans.
  shareScoreOnFacebook(text, url);
}

function shareScoreOnFacebook(text: string, url: string): void {
  // sharer.php : URL publique pour la prévisualisation OG.
  // `quote` est obsolète depuis 2017 côté Facebook : on copie le texte dans
  // le presse-papier en parallèle pour que l'utilisateur le colle facilement.
  const shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  if (navigator.clipboard) {
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setMessage(
          'Texte copié. Choisis le groupe Trizac dans Facebook puis colle-le dans le post.',
          'info'
        );
        render();
      })
      .catch(() => {
        setMessage('Sélectionne le groupe Trizac dans Facebook pour publier.', 'info');
        render();
      });
  } else {
    setMessage('Sélectionne le groupe Trizac dans Facebook pour publier.', 'info');
    render();
  }
  window.open(shareUrl, '_blank', 'noopener,noreferrer,width=620,height=700');
}

function bindGameEvents(): void {
  app.querySelectorAll<HTMLButtonElement>('button[data-box-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const boxId = button.dataset.boxId;
      if (boxId) selectBox(boxId);
    });
  });

  TRIZAC_TRAIL.boxes.forEach((box) => {
    app.querySelector<HTMLFormElement>(`[data-unlock-form="${box.id}"]`)?.addEventListener('submit', (event) => {
      void submitUnlockCode(event, box);
    });

    app.querySelector<HTMLFormElement>(`[data-riddle-form="${box.id}"]`)?.addEventListener('submit', (event) => {
      void submitRiddleAnswer(event, box);
    });

    // Auto-validation : on hash la saisie courante (debouncée). Si elle correspond
    // au hash attendu, on déclenche la même mécanique que le submit, sans gonfler
    // le compteur d'essais sur chaque frappe.
    const unlockInput = app.querySelector<HTMLInputElement>(
      `[data-unlock-form="${box.id}"] [name="unlock-code"]`
    );
    if (unlockInput) bindAutoCheck(unlockInput, (value) => tryAutoUnlock(box, value));

    const riddleInput = app.querySelector<HTMLInputElement>(
      `[data-riddle-form="${box.id}"] [name="riddle-answer"]`
    );
    if (riddleInput) bindAutoCheck(riddleInput, (value) => tryAutoSolve(box, value));
  });

  app.querySelectorAll<HTMLButtonElement>('[data-fiche-step]').forEach((button) => {
    button.addEventListener('click', () => {
      const boxId = button.dataset.ficheBox;
      const step = Number(button.dataset.ficheStep) as FicheStep;
      if (!boxId || !(step === 1 || step === 2 || step === 3)) return;
      activeFicheStepByBox.set(boxId, step);
      render();
    });
  });

  TRIZAC_TRAIL.boxes.forEach((box) => {
    app.querySelector<HTMLFormElement>(`[data-stone-form="${box.id}"]`)?.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget as HTMLFormElement;
      const input = form.elements.namedItem('stone-value') as HTMLInputElement | null;
      const value = input?.value.trim() ?? '';
      state.boxes[box.id].notes.stoneValue = value;
      // Après validation de l'étape 3, on enchaîne directement sur l'indice
      // (fiche) de la boîte suivante non encore complétée.
      const nextBox = findNextUnfinishedBox(box);
      if (nextBox) {
        state.activeBoxId = nextBox.id;
        activeView = 'fiche';
        setMessage(`Valeur enregistrée. Direction la boîte ${nextBox.order} · ${nextBox.name}.`, 'ok');
      } else {
        activeView = 'progression';
        setMessage('Valeur enregistrée. 7 boîtes terminées : place à l’énigme finale !', 'ok');
      }
      persistAndRender();
    });
  });

  app.querySelectorAll<HTMLButtonElement>('[data-decoder-box]').forEach((button) => {
    button.addEventListener('click', () => {
      const box = TRIZAC_TRAIL.boxes.find((item) => item.id === button.dataset.decoderBox);
      if (box) revealDecoder(box);
    });
  });

  app.querySelectorAll<HTMLButtonElement>('[data-cadenas-box]').forEach((button) => {
    button.addEventListener('click', () => {
      const box = TRIZAC_TRAIL.boxes.find((item) => item.id === button.dataset.cadenasBox);
      if (box) revealCadenas(box);
    });
  });

  // Carnet : chaque champ persiste à la frappe sans re-render lourd (pas de DOM
  // reset pendant que le joueur tape). Le re-render arrivera naturellement au
  // prochain changement de vue.
  app
    .querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-carnet-field]')
    .forEach((el) => {
      el.addEventListener('input', () => {
        const boxId = el.dataset.carnetBox;
        const field = el.dataset.carnetField as keyof import('./types').BoxNotes | undefined;
        if (!boxId || !field) return;
        updateCarnetNote(boxId, field, el.value);
      });
    });

  // Board de phrase finale : palette + slots. Le drag (pointer events) est
  // géré globalement par setupPhraseDrag ; ici on câble le fallback tap.
  app.querySelectorAll<HTMLButtonElement>('[data-fragment]').forEach((button) => {
    button.addEventListener('click', () => {
      if (isPhraseDragSuppressedClick()) return;
      const fragment = button.dataset.fragment;
      if (fragment) onPhraseChipClick(fragment);
    });
  });
  app.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((button) => {
    button.addEventListener('click', () => {
      if (isPhraseDragSuppressedClick()) return;
      const idx = Number(button.dataset.slot);
      if (Number.isFinite(idx)) void onPhraseSlotClick(idx);
    });
  });
  app.querySelector<HTMLButtonElement>('[data-action="reset-phrase-slots"]')?.addEventListener('click', () => {
    state.final.phraseSlots = ['', '', '', '', '', '', ''];
    selectedFragment = undefined;
    setMessage('Tous les fragments sont revenus dans la palette.', 'info');
    persistAndRender();
  });

  app.querySelector('[data-action="rot13"]')?.addEventListener('click', () => {
    const input = app.querySelector<HTMLTextAreaElement>('[data-tool="rot13-input"]');
    const output = app.querySelector<HTMLOutputElement>('[data-tool="rot13-output"]');
    if (input && output) output.value = rot13(input.value);
  });

  app.querySelector('[data-action="morse"]')?.addEventListener('click', () => {
    const input = app.querySelector<HTMLTextAreaElement>('[data-tool="morse-input"]');
    const output = app.querySelector<HTMLOutputElement>('[data-tool="morse-output"]');
    if (input && output) output.value = decodeMorse(input.value);
  });

  app.querySelector('[data-action="alphabet"]')?.addEventListener('click', () => {
    const input = app.querySelector<HTMLInputElement>('[data-tool="alphabet-input"]');
    const output = app.querySelector<HTMLOutputElement>('[data-tool="alphabet-output"]');
    if (input && output) output.value = alphabetRanks(input.value);
  });

  app.querySelector<HTMLFormElement>('[data-mystery-code-form]')?.addEventListener('submit', (event) => {
    void submitMysteryCode(event);
  });

  app.querySelector('[data-action="share"]')?.addEventListener('click', () => {
    void shareScore();
  });
}

function initOrUpdateMap(): void {
  const mapContainer = document.querySelector<HTMLDivElement>('#map');
  if (!mapContainer) return;

  // Le re-render recrée le conteneur : on détruit l'ancienne instance (anti-fuite)
  // après avoir mémorisé la vue, puis on recrée sur le nouveau conteneur.
  if (map && map.getContainer() !== mapContainer) {
    lastMapView = { center: [map.getCenter().lat, map.getCenter().lng], zoom: map.getZoom() };
    map.remove();
    map = undefined;
    userMarker = undefined;
    boxMarkers = new Map();
  }

  if (!map) {
    const center: [number, number] = lastMapView?.center ?? [TRIZAC_TRAIL.start.lat, TRIZAC_TRAIL.start.lng];
    const zoom = lastMapView?.zoom ?? TRIZAC_TRAIL.defaultZoom;
    map = L.map(mapContainer, { zoomControl: false, attributionControl: true }).setView(center, zoom);
    map.attributionControl.setPosition('bottomleft');

    const tileUrl = import.meta.env.VITE_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    L.tileLayer(tileUrl, {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors'
    }).addTo(map);

    L.marker([TRIZAC_TRAIL.start.lat, TRIZAC_TRAIL.start.lng], {
      icon: L.divIcon({ className: 'leaflet-marker-dot', html: 'D', iconSize: [30, 30] })
    })
      .addTo(map)
      .bindPopup(TRIZAC_TRAIL.startLabel);
  }

  boxMarkers.forEach((marker) => marker.remove());
  boxMarkers = new Map();

  TRIZAC_TRAIL.boxes.forEach((box) => {
    const marker = L.marker([box.point.lat, box.point.lng], {
      icon: L.divIcon({
        className: `leaflet-marker-dot ${statusClass(box)} ${box.id === state.activeBoxId ? 'active' : ''}`,
        html: String(box.order),
        iconSize: [30, 30]
      })
    })
      .addTo(map!)
      .bindPopup(`${box.order}. ${box.name}<br>${statusLabel(box)}`);

    marker.on('click', () => selectBox(box.id));

    boxMarkers.set(box.id, marker);
  });

  if (state.lastKnownPosition) updateMapPosition(state.lastKnownPosition);
  map.invalidateSize();
}

function updateMapPosition(position: TrailPoint): void {
  if (!map) return;

  if (!userMarker) {
    userMarker = L.marker([position.lat, position.lng], {
      icon: L.divIcon({ className: 'leaflet-user-dot', iconSize: [20, 20] })
    }).addTo(map);
  } else {
    userMarker.setLatLng([position.lat, position.lng]);
  }
}

interface FocusSnapshot {
  selector: string;
  value: string;
  start: number | null;
  end: number | null;
}

/** Mémorise le champ en cours de saisie avant un re-render complet du DOM. */
function captureFocus(): FocusSnapshot | undefined {
  const el = document.activeElement;
  if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLTextAreaElement)) return undefined;
  if (!app.contains(el)) return undefined;
  const name = el.getAttribute('name');
  const tool = el.getAttribute('data-tool');
  const selector = name ? `[name="${name}"]` : tool ? `[data-tool="${tool}"]` : '';
  if (!selector) return undefined;
  let start: number | null = null;
  let end: number | null = null;
  try {
    start = el.selectionStart;
    end = el.selectionEnd;
  } catch {
    // selectionStart non disponible (ex. input[type=number]) : on ignore le curseur.
  }
  return { selector, value: el.value, start, end };
}

/** Restaure focus, valeur et position du curseur après le re-render. */
function restoreFocus(snapshot?: FocusSnapshot): void {
  if (!snapshot) return;
  const el = app.querySelector<HTMLInputElement | HTMLTextAreaElement>(snapshot.selector);
  if (!el) return;
  el.value = snapshot.value;
  el.focus({ preventScroll: true });
  if (snapshot.start !== null) {
    try {
      el.setSelectionRange(snapshot.start, snapshot.end ?? snapshot.start);
    } catch {
      // Certains types d'input refusent setSelectionRange : sans gravité.
    }
  }
}

function render(): void {
  // Le rendu remplace tout le DOM par innerHTML : on préserve la saisie en cours
  // pour qu'un re-render (mise à jour GPS, etc.) n'efface pas ce que tape l'utilisateur.
  const focus = captureFocus();
  if (!state.startedAt) renderWelcome();
  else renderGame();
  restoreFocus(focus);
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Échec non bloquant : l'app reste utilisable en ligne.
    });
  });
}

// Bannière « Installer en PWA » (indépendante du cycle de rendu de #app).
initPwaInstall();

// Drag-and-drop des fragments de phrase finale : un seul setup global, les
// listeners pointermove/up vivent sur window et survivent aux re-renders.
setupPhraseDrag();

render();

window.addEventListener('online', () => {
  setMessage('Réseau retrouvé. Les cartes peuvent se recharger.', 'ok');
  render();
});

window.addEventListener('offline', () => {
  setMessage('Mode hors-ligne. Le guidage GPS et la progression locale restent disponibles.', 'info');
  render();
});

// Pratique pour les tests manuels depuis la console du navigateur.
Object.assign(window, {
  __inquistaire: {
    state: () => state,
    normalizeInput
  }
});
