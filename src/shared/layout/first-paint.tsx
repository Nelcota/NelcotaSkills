import { ScriptOnce } from '@tanstack/react-router'

import { THEME_KEY } from '#shared/theme'

import { MENU_KEY } from './use-side-menu'

// Runs while the page is still being read, before anything is painted: the prerendered page is
// always dark and with the menu open, and this gives it what the browser remembers.
const SCRIPT = `(function(){var shell=document.currentScript.parentElement;try{
var theme=localStorage.getItem('${THEME_KEY}');
var isLight=theme==='light'||(theme==='system'&&matchMedia('(prefers-color-scheme: light)').matches);
if(isLight)shell.dataset.tone='light';
if(localStorage.getItem('${MENU_KEY}')==='closed')shell.dataset.menu='closed';
}catch(error){}})()`

/** Goes first inside the shell it paints. */
export const FirstPaint = () => <ScriptOnce>{SCRIPT}</ScriptOnce>
