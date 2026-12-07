// The fonts ship with the app, so it works offline and in the phone builds.
import '@fontsource/jersey-10/latin-400.css';
import '@fontsource/dotgothic16/latin-400.css';
import '@fontsource/silkscreen/latin-400.css';
import './ui/style.css';
import { startGame } from './game/game';
import { applyTokens } from './ui/tokens';
import { registerSW } from 'virtual:pwa-register';

applyTokens();
startGame();

// Offline support and updates for the installed web app. Skipped in the
// Capacitor shell, which already ships every file.
if (!('Capacitor' in window)) registerSW({ immediate: true });
