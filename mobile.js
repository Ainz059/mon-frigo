/* Mon Frigo - force l'affichage "mobile" quand Chrome est resté en "Version pour ordinateur".
   En mode ordinateur, Chrome mesure la page sur ~980 px de large puis la réduit à l'écran : tout devient minuscule.
   On détecte ce cas (écran tactile étroit mais page très large) et on agrandit la page pour retrouver la mise en page mobile. */
(function () {
  "use strict";
  function ajuster() {
    var h = document.documentElement;
    try {
      h.style.zoom = "";
      var tactile = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      var large = h.clientWidth;
      var ecran = window.screen && window.screen.width;
      if (tactile && ecran && ecran <= 700 && large > ecran * 1.25) {
        h.style.zoom = String(large / ecran);
      }
    } catch (e) {}
  }
  ajuster();
  document.addEventListener("DOMContentLoaded", ajuster);
  window.addEventListener("load", ajuster);
  window.addEventListener("orientationchange", function () { setTimeout(ajuster, 300); });
})();
