import '@fontsource/grandstander/latin-600.css';
import '@fontsource/grandstander/latin-800.css';
import './ui/style.css';
import { parseSave } from './core/save';
import { loadText } from './platform/device';
import { Audio } from './platform/sound';
import { createStore } from './platform/store';
import { Game } from './ui/game';

const game = new Game(document.getElementById('app')!, parseSave(await loadText()), createStore(), new Audio());
if (import.meta.env.DEV) Object.assign(window, { game });
