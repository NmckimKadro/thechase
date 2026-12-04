// The display font ships with the app, so it works offline and in the phone builds.
import '@fontsource/jersey-10/latin-400.css';
import './ui/style.css';
import { startGame } from './game/game';
import { applyTokens } from './ui/tokens';

applyTokens();
startGame();
