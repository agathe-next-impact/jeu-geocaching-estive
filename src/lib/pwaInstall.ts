/**
 * Bannière d'installation PWA.
 *
 * Vit en dehors du cycle de rendu de #app (qui se réécrit entièrement via
 * innerHTML à chaque render) : on l'attache directement au <body> pour qu'elle
 * survive aux re-renders sans qu'on ait à la recréer à chaque fois.
 *
 * Deux chemins :
 *  • Chromium (Android/desktop) → capture de `beforeinstallprompt`, bouton natif.
 *  • iOS / iPadOS Safari → l'événement n'existe pas : on affiche la procédure
 *    manuelle « Partager → Sur l'écran d'accueil ».
 */

const DISMISS_KEY = 'inquistaire-auvernhat:pwa-install-dismissed:v1';
const APP_NAME = "Geocaching de l'estive";

// L'événement n'est pas typé dans lib.dom : on en décrit la forme utile.
interface BeforeInstallPromptEvent extends Event {
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

let deferredPrompt: BeforeInstallPromptEvent | undefined;
let banner: HTMLElement | undefined;

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS récent se déguise en « Macintosh » : on le repère via le tactile.
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function dismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberDismissal(): void {
  try {
    localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    // Stockage indisponible (mode privé strict) : sans gravité, on réaffichera.
  }
}

function removeBanner(): void {
  banner?.remove();
  banner = undefined;
}

function showBanner(mode: 'prompt' | 'ios'): void {
  if (banner || dismissed() || isStandalone()) return;

  const goButton = '<button class="btn primary pwa-install-go" type="button">Installer</button>';
  const iosHint =
    '<p class="pwa-install-ios">Appuie sur <span class="pwa-share">⎙ Partager</span> puis « Sur l’écran d’accueil ».</p>';

  const el = document.createElement('section');
  el.className = 'pwa-install';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', `Installer ${APP_NAME}`);
  el.innerHTML = `
    <div class="pwa-install-icon" aria-hidden="true">⛰️</div>
    <div class="pwa-install-body">
      <strong>Installer l’application</strong>
      <span>${APP_NAME} sur ton écran d’accueil — plein écran et hors-ligne.</span>
      ${mode === 'ios' ? iosHint : ''}
    </div>
    ${mode === 'prompt' ? goButton : ''}
    <button class="pwa-install-close" type="button" aria-label="Plus tard">✕</button>
  `;

  el.querySelector('.pwa-install-close')?.addEventListener('click', () => {
    rememberDismissal();
    removeBanner();
  });

  el.querySelector('.pwa-install-go')?.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    const promptEvent = deferredPrompt;
    deferredPrompt = undefined;
    removeBanner();
    try {
      await promptEvent.prompt();
      await promptEvent.userChoice;
    } catch {
      // L'utilisateur a fermé la fenêtre native d'installation : rien à faire.
    }
  });

  document.body.appendChild(el);
  banner = el;
}

export function initPwaInstall(): void {
  if (isStandalone()) return; // Déjà installée : aucune bannière.

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // On choisit nous-mêmes le moment d'affichage.
    deferredPrompt = event as BeforeInstallPromptEvent;
    showBanner('prompt');
  });

  window.addEventListener('appinstalled', () => {
    rememberDismissal();
    deferredPrompt = undefined;
    removeBanner();
  });

  // iOS/iPadOS Safari n'émet jamais `beforeinstallprompt` : on propose la
  // procédure manuelle, avec un léger délai pour laisser l'app s'afficher.
  if (isIos() && !dismissed()) {
    window.setTimeout(() => showBanner('ios'), 1200);
  }
}
