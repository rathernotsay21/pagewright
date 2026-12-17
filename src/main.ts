import { mount } from 'svelte';
import App from './App.svelte';
import { defaultSettings, parseSettings } from './lib/app/settings';
import { createPlatform } from './lib/platform';
import { blockSystemMenu } from './lib/ui/contextmenu';
import './lib/ui/fonts.css';
import './lib/ui/tokens.css';
import './lib/ui/base.css';

const target = document.getElementById('app');
if (target === null) throw new Error('index.html is missing #app');

blockSystemMenu();

const platform = await createPlatform();
const stored = await platform.loadSettings();

mount(App, {
  target,
  props: {
    platform,
    initialSettings: stored.ok ? parseSettings(stored.value) : defaultSettings,
    storageProblem: stored.ok
      ? undefined
      : 'Pagewright couldn’t open its data file, so changes won’t be saved this time.',
  },
});
