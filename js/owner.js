/* Owner-only parts of the tracker (Adi, 2026-12-17): the 🎯 Jobs notebook is Adi's own job hunt, so
   once the tracker is public only his GitHub account sees it. The rule matches the one js/sync.js uses
   for <body data-signed-in-as>: a sync token on this device and the GitHub login it belongs to.
   This hides, it does not protect: the repo is public, so the jobs files stay readable on GitHub.

   TrackerOwner.is()  true when this browser is signed in as the owner.
   [data-owner-only]  elements start with the hidden attribute; for the owner they are shown.
   data-owner-page    on this file's own <script> tag: the whole page is the owner's (see below). */
(function () {
  'use strict';
  var OWNER = 'cacti23';
  function is() {
    try {
      return !!localStorage.getItem('tracker-sync-token') && localStorage.getItem('tracker-sync-login') === OWNER;
    } catch (e) { return false; }
  }
  function reveal() {
    if (!is()) return;
    var els = document.querySelectorAll('[data-owner-only][hidden]');
    for (var i = 0; i < els.length; i++) els[i].hidden = false;
  }
  window.TrackerOwner = { login: OWNER, is: is };
  // A page that is the owner's alone (🌱 Life: Habits, the gym split) loads this file in <head> with
  // data-owner-page="<hub address>": anyone else is sent to the hub before the page draws, even when
  // they type the address. Same caveat as above: the page's HTML is still public on GitHub.
  var me = document.currentScript;
  if (me && me.hasAttribute('data-owner-page') && !is()) {
    if (document.documentElement) document.documentElement.style.visibility = 'hidden';
    location.replace(me.getAttribute('data-owner-page') || '/');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reveal);
  else reveal();
})();
