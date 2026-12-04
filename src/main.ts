// Game entry point.
//
// Until the sim, renderer and input are ported into src/ (the next Phase 0 tasks),
// the playable game is the chase-cam prototype, so send the player there.
// Each port replaces part of this file; the prototype itself stays untouched.
const PROTOTYPE_PATH = 'prototype/index.html';

window.location.replace(new URL(PROTOTYPE_PATH, document.baseURI).href);
