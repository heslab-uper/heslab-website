/* Kotak "Kondisi hujan dan banjir terkini" di beranda (pemilik 2026-12-23).
   Markup dan alamat data: build_page_beranda._conditions_html. Tanpa skrip ini, atau bila data portal
   gagal dimuat, kotak tetap tautan ke portal dan sisa beranda tidak terpengaruh.
   - Gagal atau terlalu lama: hujan "Tidak diketahui", FEWS "Status tidak tersedia"; tidak pernah 0 atau "normal".
   - Data lebih tua dari batas umurnya (jam pengunjung): ditandai "Data belum diperbarui".
   - Status FEWS bukan jaminan aman (pemilik 2026-12-23): tingkat "normal" ditulis data-fews-normal dengan huruf
     biasa, data terlambat tanpa status terakhir; catatan dan tautan resmi sudah ada di HTML.
   - FEWS: aturan sama dengan portal (home_kondisi.js): wilayah sungai yang T0-nya lama tidak dihitung. */
(function () {
  "use strict";
  var panel = document.querySelector(".kondisi");
  if (!panel || typeof fetch !== "function") return;
  var LEVELS = ["normal", "waspada", "siaga", "awas"];
  var COLORS = { waspada: "#8a6500", siaga: "#b4540a", awas: "#b32d20" };
  var batas = parseFloat(panel.getAttribute("data-batas-detik")) * 1000;
  var umurFews = parseFloat(panel.getAttribute("data-fews-umur-jam"));

  function kotak(nama) {
    var el = panel.querySelector('[data-kotak="' + nama + '"]');
    return {
      set: function (k, v) { el.querySelector('[data-k="' + k + '"]').textContent = v; },
      kelas: function (k, ya) { el.classList.toggle(k, ya); },
      warna: function (w) { el.querySelector('[data-k="nilai"]').style.color = w; }
    };
  }
  function lewat(tanggal, jam) { return (Date.now() - tanggal.getTime()) / 36e5 > jam; }
  function angka(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

  /* Muat JSON, tampilkan; gagal/terlambat -> pesan gagal. Data yang datang terlambat tetap menggantikannya. */
  function muat(url, k, isi, judul, pesan) {
    function gagal() {
      k.kelas("is-gagal", true); k.kelas("is-tinggi", false); k.warna("");
      k.set("nilai", judul); k.set("teks", pesan); k.set("waktu", "");
    }
    var tunggu = setTimeout(gagal, batas);
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (d) {
      clearTimeout(tunggu);
      k.kelas("is-gagal", false);
      isi(d);
    }).catch(function () { clearTimeout(tunggu); gagal(); });
  }

  var hujan = kotak("hujan");
  muat(panel.getAttribute("data-ringkasan"), hujan, function (d) {
    var r = d.rainfall, akhir = new Date(r && r.end_iso);
    if (!r || !r.date_label || isNaN(akhir)) throw new Error("ringkasan hujan kosong");
    if (r.v_max === null || !r.n_total) {
      hujan.set("nilai", "Tidak ada data"); hujan.set("teks", "Laporan hari ini belum berisi angka hujan.");
    } else {
      hujan.set("nilai", r.v_max + " mm");
      hujan.set("teks", "Tertinggi, di " + r.kab_max + "; " + r.n_rain + " dari " + r.n_total + " kabupaten/kota berhujan.");
    }
    var lama = lewat(akhir, r.max_age_hours);
    hujan.kelas("is-lama", lama);
    hujan.set("waktu", (lama ? "Data belum diperbarui. " : "") + "Laporan " + r.date_label + " · " + r.product);
  }, "Tidak diketahui", "Data hujan tidak dapat dimuat. Buka laporan di HESLab Portal.");

  var fews = kotak("fews");
  /* "WS Citarum: 146 ruas awas, 98 ruas siaga, 141 ruas waspada." Satu baris per wilayah sungai (pemilik 2026-12-23):
     jumlah gabungan membuat wilayah yang hanya waspada terbaca awas. */
  function rincian(b) {
    return b.label + ": " + LEVELS.slice(1).reverse().filter(function (k) { return (b.levels || {})[k] > 0; })
      .map(function (k) { return angka(b.levels[k]) + " ruas " + k; }).join(", ") + ".";
  }
  function t0(b) { return new Date(String(b.t0_wib).slice(0, 13) + ":00:00+07:00"); }
  muat(panel.getAttribute("data-fews"), fews, function (d) {
    var semua = (d.basins || []).filter(function (b) { return !isNaN(t0(b)) && LEVELS.indexOf(b.highest) >= 0; });
    if (!semua.length) throw new Error("status FEWS kosong");
    var baru = semua.filter(function (b) { return !lewat(t0(b), umurFews); });
    if (!baru.length) {
      fews.kelas("is-tinggi", false); fews.warna(""); fews.set("nilai", "Status tidak tersedia");
      fews.set("teks", "Data model terlambat diperbarui. Ini tidak berarti aman."); fews.set("waktu", "");
      return;
    }
    var akhir = String(baru.map(function (b) { return b.t0_wib; }).sort().pop()), nama = function (b) { return b.label; };
    var top = Math.max.apply(null, baru.map(function (b) { return LEVELS.indexOf(b.highest); }));
    fews.kelas("is-tinggi", top > 0);
    fews.warna(top > 0 ? COLORS[LEVELS[top]] : "");
    fews.set("nilai", top > 0 ? LEVELS[top].charAt(0).toUpperCase() + LEVELS[top].slice(1) : panel.getAttribute("data-fews-normal"));
    var teks;
    if (top === 0) {
      teks = angka(baru.reduce(function (s, b) { return s + (b.reaches || 0); }, 0)) + " ruas sungai dihitung di " +
        baru.map(nama).join(", ") + ".";
    } else {
      var tingkat = function (b) { return LEVELS.indexOf(b.highest); };
      teks = baru.filter(function (b) { return tingkat(b) > 0; })
        .sort(function (a, b) { return tingkat(b) - tingkat(a); }).map(rincian).join("\n");
    }
    if (baru.length < semua.length) {
      teks += (top > 0 ? "\n" : " ") + "Status tidak tersedia untuk " + semua.filter(function (b) { return baru.indexOf(b) < 0; }).map(nama).join(", ") + ".";
    }
    fews.set("teks", teks);
    fews.set("waktu", "Awal prediksi " + akhir.slice(8, 10) + "/" + akhir.slice(5, 7) + " " + akhir.slice(11, 13) + ".00 WIB");
  }, "Status tidak tersedia", "Data model tidak dapat dimuat. Ini tidak berarti aman.");
})();
