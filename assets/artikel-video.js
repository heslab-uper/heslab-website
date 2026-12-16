/* Video YouTube di halaman artikel (pemilik 2026-12-16): dimuat hanya sesudah diklik.
   Markup dari build_page_artikel._video_html: .artikel-video > a.artikel-video-putar[data-video].
   Sebelum klik tidak ada permintaan ke YouTube. Tanpa JavaScript tautannya
   membuka video di YouTube. */
(function () {
  "use strict";
  document.querySelectorAll(".artikel-video-putar").forEach(function (a) {
    a.addEventListener("click", function (ev) {
      // Ctrl/Shift/Cmd + klik: biarkan membuka YouTube di tab baru.
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      ev.preventDefault();
      var f = document.createElement("iframe");
      f.className = "artikel-video-pemutar";
      f.src = "https://www.youtube-nocookie.com/embed/" + a.getAttribute("data-video") +
        "?autoplay=1&rel=0&playsinline=1";
      f.title = a.getAttribute("data-judul");
      f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      f.allowFullscreen = true;
      // YouTube menolak memutar tanpa alamat situs asal.
      f.referrerPolicy = "strict-origin-when-cross-origin";
      a.replaceWith(f);
      f.focus();
    });
  });
})();
