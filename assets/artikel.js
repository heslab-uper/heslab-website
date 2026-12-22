/* Tanda geser (pemilik 2026-12-22): tabel yang lebih lebar dari layar diberi
   tulisan "Geser tabel ke samping" di atasnya. Lebar diukur di peramban, jadi
   tabel yang muat tidak bertanda. Tanpa JavaScript tabel tetap bisa digeser. */
(function () {
  "use strict";
  var wraps = document.querySelectorAll(".artikel-isi .table-wrap");
  if (!wraps.length) return;
  var hints = Array.prototype.map.call(wraps, function (wrap) {
    var p = document.createElement("p");
    p.className = "tabel-geser";
    p.textContent = "Geser tabel ke samping \u2192";
    p.hidden = true;
    wrap.parentNode.insertBefore(p, wrap);
    return p;
  });
  function periksa() {
    Array.prototype.forEach.call(wraps, function (wrap, i) {
      hints[i].hidden = wrap.scrollWidth <= wrap.clientWidth + 1;
    });
  }
  periksa();
  window.addEventListener("resize", periksa);
  window.addEventListener("load", periksa);   // lebar huruf bisa berubah sesudah font dimuat
})();

/* Halaman satu artikel (pemilik 2026-11-22, A3): baris "Bagikan".
   Markup dari build_page_artikel._share_html: .bagikan[data-judul][data-url]
   berisi tautan WhatsApp (selalu tampil) dan dua tombol yang hidden sampai
   skrip ini memastikan browser mendukungnya:
   - .bagikan-salin : salin alamat artikel (Clipboard API);
   - .bagikan-lain  : menu bagikan bawaan ponsel (Web Share API).
   Tanpa JavaScript tautan WhatsApp tetap jalan. */
(function () {
  "use strict";
  var box = document.querySelector(".bagikan");
  if (!box) return;
  var url = box.getAttribute("data-url");
  var judul = box.getAttribute("data-judul");

  var salin = box.querySelector(".bagikan-salin");
  if (salin && navigator.clipboard) {
    salin.hidden = false;
    salin.addEventListener("click", function () {
      navigator.clipboard.writeText(url).then(function () {
        salin.textContent = "Tersalin";
      }, function () {
        // Clipboard ditolak (izin browser): tampilkan alamatnya agar disalin manual.
        window.prompt("Salin alamat artikel:", url);
      });
      setTimeout(function () { salin.textContent = "Salin tautan"; }, 2000);
    });
  }

  // "Salin kutipan" di bagian Cara mengutip (D5, 2026-11-22)
  var kutip = document.querySelector(".kutip-salin");
  if (kutip && navigator.clipboard) {
    kutip.hidden = false;
    kutip.addEventListener("click", function () {
      navigator.clipboard.writeText(kutip.getAttribute("data-salin")).then(function () {
        kutip.textContent = "Tersalin";
      }, function () {
        window.prompt("Salin kutipan:", kutip.getAttribute("data-salin"));
      });
      setTimeout(function () { kutip.textContent = "Salin kutipan"; }, 2000);
    });
  }

  var lain = box.querySelector(".bagikan-lain");
  if (lain && navigator.share) {
    lain.hidden = false;
    lain.addEventListener("click", function () {
      // Batal oleh pengguna juga masuk ke catch; tidak perlu pesan.
      navigator.share({ title: judul, url: url }).catch(function () {});
    });
  }
})();
