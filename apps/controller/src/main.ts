import { createApp } from 'vue';
import '@capslock/ui/palette.css';
import App from './App.vue';
import { KEY_SLICE_CSS, imageSet, keyStyle } from './skin';
import './style.css';

const NEUTRAL_KEY = 7;

// Rendus utilisés par style.css : adresses de la banque d'assets, servie par la console.
const root = document.documentElement.style;
root.setProperty('--background-portrait', imageSet('background/portrait'));
root.setProperty('--background-landscape', imageSet('background/landscape'));
root.setProperty('--key-slice', KEY_SLICE_CSS);
// Touches de l'interface (rejoindre, menus) : argent, la couleur neutre des joueurs.
for (const [name, value] of Object.entries(keyStyle(NEUTRAL_KEY))) root.setProperty(name, value);

createApp(App).mount('#app');
