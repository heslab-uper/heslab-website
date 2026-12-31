/* Kotak "Kondisi hujan dan banjir terkini" di beranda (pemilik 2026-12-23).
   Markup dan alamat data: build_page_beranda._conditions_html. Tanpa skrip ini, atau bila data portal
   gagal dimuat, kotak tetap tautan ke portal dan sisa beranda tidak terpengaruh.
   - Gagal atau terlalu lama: hujan "Tidak diketahui", FEWS "Status tidak tersedia"; tidak pernah 0 atau "normal".
   - Hujan ditulis dari kedua produk utama portal, GSMaP NRT v9 lalu v8 (pemilik 2026-12-23): v9 di tingkat atas
     ringkasan, sisanya di "others". Ringkasan tanpa "others" = satu produk saja.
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
      /* Produk lain di bawah angka pertama: [{nilai, teks}]; [] mengosongkan. */
      lain: function (daftar) {
        var wadah = el.querySelector('[data-k="lain"]');
        if (!wadah) return;
        wadah.textContent = "";
        daftar.forEach(function (x) {
          [["kondisi-nilai", x.nilai], ["", x.teks]].forEach(function (b) {
            var s = document.createElement("span"); s.className = b[0]; s.textContent = b[1]; wadah.appendChild(s);
          });
        });
      },
      warna: function (w) { el.querySelector('[data-k="nilai"]').style.color = w; }
    };
  }
  function lewat(tanggal, jam) { return (Date.now() - tanggal.getTime()) / 36e5 > jam; }
  function angka(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

  /* Muat JSON, tampilkan; gagal/terlambat -> pesan gagal. Data yang datang terlambat tetap menggantikannya. */
  function muat(url, k, isi, judul, pesan) {
    function gagal() {
      k.kelas("is-gagal", true); k.kelas("is-tinggi", false); k.warna("");
      k.set("nilai", judul); k.set("teks", pesan); k.set("waktu", ""); k.set("kering", ""); k.lain([]);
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
    function isi(x) {
      var tanggal = x.date_label === r.date_label ? "" : " (laporan " + x.date_label + ")";
      if (x.v_max === null || !x.n_total) return { nilai: "Tidak ada data", teks: "Laporan " + x.product + " belum berisi angka hujan" + tanggal + "." };
      return { nilai: x.v_max + " mm", teks: "Tertinggi, di " + x.kab_max + " · " + x.product + "; " + x.n_rain + " dari " +
        x.n_total + " kabupaten/kota berhujan" + tanggal + "." };
    }
    var utama = isi(r);
    hujan.set("nilai", utama.nilai); hujan.set("teks", utama.teks); hujan.lain((r.others || []).map(isi));
    var lama = lewat(akhir, r.max_age_hours);
    hujan.kelas("is-lama", lama);
    hujan.set("waktu", (lama ? "Data belum diperbarui. " : "") + "Laporan " + r.date_label);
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
      fews.set("teks", "Data model terlambat diperbarui. Ini tidak berarti aman."); fews.set("waktu", ""); fews.set("kering", "");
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
    fews.set("kering", "Model menganggap tidak ada hujan sesudah pukul " + akhir.slice(11, 13) + ".00 WIB.");
    fews.set("waktu", "Awal prediksi " + akhir.slice(8, 10) + "/" + akhir.slice(5, 7) + " " + akhir.slice(11, 13) + ".00 WIB");
  }, "Status tidak tersedia", "Data model tidak dapat dimuat. Ini tidak berarti aman.");
})();
