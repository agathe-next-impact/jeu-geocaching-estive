import L from 'leaflet';
import './styles.css';
import { TRIZAC_TRAIL } from './data/trizac';
import { bearingDegrees, distanceMeters, formatDistance, getBrowserPosition } from './lib/geo';
import { matchesHash, normalizeInput } from './lib/hash';
import { alphabetRanks, decodeMorse, rot13 } from './lib/riddleTools';
import { allBoxesSolved, collectedPhrase, computeScore, elapsedMinutes } from './lib/score';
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
type AppView = 'carte' | 'boites' | 'fiche' | 'progression';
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
    setMessage(`Énigme validée. Mot ajouté au carnet : ${box.riddle.collectedWord}.`, 'ok');
    pendingFx = { boxId: box.id, kind: 'correct' };
  } else {
    setMessage('Réponse incorrecte. Tu peux utiliser un indice si tu es bloqué.', 'danger');
    pendingFx = { boxId: box.id, kind: 'wrong' };
  }

  persistAndRender();
}

function revealHint(box: TrailBox): void {
  const progress = state.boxes[box.id];
  if (progress.hintsUsed < box.riddle.hints.length) {
    progress.hintsUsed += 1;
    setMessage('Indice débloqué. Il sera pris en compte dans le score.', 'info');
    persistAndRender();
  }
}

async function submitFinalPhrase(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const input = form.elements.namedItem('final-phrase') as HTMLInputElement | null;
  const value = input?.value ?? '';

  state.final.phraseAttempts += 1;
  if (await matchesHash(value, TRIZAC_TRAIL.final.phraseAnswerHash)) {
    state.final.phraseSolved = true;
    setMessage('Phrase finale validée.', 'ok');
  } else {
    setMessage('La phrase finale n’est pas encore correcte.', 'danger');
  }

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
  return `
    <header class="view-head"><h2>Progression</h2></header>
    <section class="card">
      ${renderCarnetGauge()}
      <div class="progress-grid">
        <div class="metric"><span>Temps</span><strong>${elapsedMinutes(state) ?? 0}′</strong></div>
        <div class="metric"><span>Score</span><strong>${score.total}</strong></div>
        <div class="metric"><span>Indices</span><strong>${totalHintsUsed()}</strong></div>
      </div>
    </section>
    ${renderFinalPanel()}
    ${renderScorePanel()}
  `;
}

function totalHintsUsed(): number {
  return TRIZAC_TRAIL.boxes.reduce((sum, box) => sum + (state.boxes[box.id]?.hintsUsed ?? 0), 0);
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

function renderObjectiveSteps(box: TrailBox): string {
  const progress = state.boxes[box.id];
  const stage = progress?.solved ? 3 : progress?.unlocked ? 2 : 1;
  const steps = [
    { n: 1, label: 'Observe' },
    { n: 2, label: 'Décode' },
    { n: 3, label: 'Valide' }
  ];
  return `
    <ol class="objective" aria-label="Étapes de la boîte">
      ${steps
        .map((step) => {
          const status = step.n < stage ? 'done' : step.n === stage ? 'current' : 'todo';
          return `<li class="obj-step ${status}"><span class="obj-num">${status === 'done' ? '✓' : step.n}</span>${step.label}</li>`;
        })
        .join('')}
    </ol>
  `;
}

function renderActiveBox(box: TrailBox, distance?: number, bearing?: number): string {
  const progress = state.boxes[box.id];
  const openAllowed = canOpenBox(box);
  const hintHtml = box.riddle.hints
    .slice(0, progress.hintsUsed)
    .map((hint, index) => `<div class="notice">Indice ${index + 1} : ${hint}</div>`)
    .join('');

  return `
    <section class="card" data-active-box-card="${box.id}">
      ${renderPlaceReveal(box, distance)}
      <p class="badge">Boîte ${box.order} · ${box.plusCode ?? 'coordonnées terrain'}</p>
      <h2>${box.icon ?? '📍'} ${box.name}</h2>
      ${renderObjectiveSteps(box)}
      ${box.lore ? `<p class="box-lore">${box.lore}</p>` : ''}
      <div class="fact-card">
        ${box.localFact ? `<p><strong>À savoir :</strong> ${box.localFact}</p>` : ''}
        ${box.fieldMission ? `<p><strong>Mission terrain :</strong> ${box.fieldMission}</p>` : ''}
      </div>
      <p class="small">
        Distance : <strong>${formatDistance(distance)}</strong>
        ${bearing !== undefined ? ` · Cap : <strong>${bearing}°</strong>` : ''}
        · Rayon : ${box.radiusMeters} m
      </p>
      ${!openAllowed && !progress.unlocked ? '<div class="notice">Approche-toi de la boîte pour pouvoir saisir son code.</div>' : ''}
      ${!progress.unlocked ? renderUnlockForm(box, openAllowed) : renderRiddleForm(box)}
      <div class="footer-actions">
        <button class="btn" data-action="hint" data-hint-box="${box.id}" ${progress.hintsUsed >= box.riddle.hints.length || !progress.unlocked ? 'disabled' : ''}>💡 Indice (${progress.hintsUsed}/${box.riddle.hints.length})</button>
        <button class="btn ghost" data-action="locate">📍 Ma position</button>
      </div>
      <div style="display:grid;gap:.5rem;margin-top:.75rem;">${hintHtml}</div>
    </section>
  `;
}

function renderUnlockForm(box: TrailBox, openAllowed: boolean): string {
  return `
    <form data-unlock-form="${box.id}" class="input-row">
      <input name="unlock-code" inputmode="text" autocomplete="off" placeholder="Code de la boîte" aria-label="Code de la boîte ${box.name}" ${!openAllowed ? 'disabled' : ''} />
      <button class="btn primary" type="submit" ${!openAllowed ? 'disabled' : ''}>Ouvrir</button>
    </form>
  `;
}

function renderRiddleForm(box: TrailBox): string {
  const progress = state.boxes[box.id];

  if (progress.solved) {
    return `<div class="notice ok">Énigme résolue. Mot collecté : <span class="kbd" data-collected>${box.riddle.collectedWord}</span></div>`;
  }

  return `
    <div>
      <h3>${box.riddle.title}</h3>
      <p>${box.riddle.prompt}</p>
      ${renderHelperTool(box)}
      <form data-riddle-form="${box.id}" class="input-row">
        <input name="riddle-answer" inputmode="text" autocomplete="off" placeholder="Réponse" aria-label="Réponse de l’énigme" />
        <button class="btn primary" type="submit">Valider</button>
      </form>
    </div>
  `;
}

function renderHelperTool(box: TrailBox): string {
  if (box.riddle.type === 'rot13') {
    return `
      <div class="helper-tool">
        <label>Outil ROT13</label>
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

function renderFinalPanel(): string {
  if (!allBoxesSolved(state)) return '';

  const words = collectedPhrase(state).split(' ').filter(Boolean);
  const parchmentWords = words
    .map((word, index) => `<span style="--i:${index}">${word}</span>`)
    .join(' ');
  return `
    <section class="card final-card">
      <p class="badge">Final</p>
      <h2>Secret de Triz</h2>
      ${TRIZAC_TRAIL.final.story ? `<p class="box-lore">${TRIZAC_TRAIL.final.story}</p>` : ''}
      <div class="parchment">
        <span class="parchment-label">Fragments réunis</span>
        <p class="parchment-words">${parchmentWords || '—'}</p>
      </div>
      <form data-final-phrase-form class="input-row">
        <input name="final-phrase" placeholder="Phrase finale" ${state.final.phraseSolved ? 'disabled' : ''} />
        <button class="btn primary" type="submit" ${state.final.phraseSolved ? 'disabled' : ''}>Valider</button>
      </form>
      <h3>CODE MYSTÈRE</h3>
      <p class="small">${TRIZAC_TRAIL.final.equationLabel}</p>
      <form data-mystery-code-form>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;">
          <input name="milan" type="number" inputmode="numeric" placeholder="Milan" />
          <input name="fromage" type="number" inputmode="numeric" placeholder="Fromage" />
          <input name="cascade" type="number" inputmode="numeric" placeholder="Cascade" />
          <input name="vache" type="number" inputmode="numeric" placeholder="Vache" />
          <input name="puyMary" type="number" inputmode="numeric" placeholder="Puy Mary" />
          <input name="volcan" type="number" inputmode="numeric" placeholder="Volcan" />
          <input name="gentiane" type="number" inputmode="numeric" placeholder="Gentiane" />
        </div>
        <div class="footer-actions">
          <button class="btn primary" type="submit" ${state.final.codeSolved ? 'disabled' : ''}>Calculer et valider</button>
          ${state.final.lastComputedCode !== undefined ? `<span class="badge">Dernier calcul : ${state.final.lastComputedCode}</span>` : ''}
        </div>
      </form>
    </section>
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
             <button class="btn primary full" data-action="share">📣 Partager mon score</button>
             <p class="small">Astuce : fais une capture d’écran de cette carte pour la partager.</p>`
          : '<p class="small">Le score reste local à ce téléphone : aucune base de données, aucun classement global.</p>'
      }
    </section>
  `;
}

async function shareScore(): Promise<void> {
  const score = computeScore(state);
  const { current } = computeRank(state);
  const text = `🔎 Geocaching de l'estive — ${current.label}\n${solvedCount(state)}/${TRIZAC_TRAIL.boxes.length} sceaux · ${score.total} points\n« ${collectedPhrase(state)} »`;
  try {
    if (navigator.share) {
      await navigator.share({ title: "Geocaching de l'estive", text });
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      setMessage('Score copié dans le presse-papier.', 'ok');
      render();
    }
  } catch {
    // Partage annulé par l'utilisateur : rien à faire.
  }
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
  });

  app.querySelectorAll<HTMLButtonElement>('[data-hint-box]').forEach((button) => {
    button.addEventListener('click', () => {
      const box = TRIZAC_TRAIL.boxes.find((item) => item.id === button.dataset.hintBox);
      if (box) revealHint(box);
    });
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

  app.querySelector<HTMLFormElement>('[data-final-phrase-form]')?.addEventListener('submit', (event) => {
    void submitFinalPhrase(event);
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
