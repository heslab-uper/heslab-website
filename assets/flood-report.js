/*
 * flood-report.js
 * ===============
 * Form laporan banjir (/lapor-banjir/, build_page_lapor_banjir.py). Alamat
 * penerima (apps_script/flood_report.gs) dibaca dari data-endpoint.
 *
 * - Peta Leaflet: klik atau geser penanda mengisi lintang/bujur; tombol
 *   lokasi memakai GPS perangkat hanya bila ditekan.
 * - Foto diperkecil lewat canvas (sisi terpanjang data-max-px, JPEG). Gambar
 *   ulang lewat canvas membuang EXIF, termasuk lokasi dan jenis perangkat.
 * - Dikirim sebagai JSON dengan Content-Type text/plain (permintaan sederhana,
 *   tanpa preflight CORS); jawaban Apps Script {ok, report_id | error}.
 */
(function () {
  "use strict";
  var form = document.getElementById("flood-form");
  if (!form) return;
  var endpoint = form.getAttribute("data-endpoint");
  var maxPhotos = Number(form.getAttribute("data-max-photos")) || 3;
  var maxPx = Number(form.getAttribute("data-max-px")) || 1600;
  var statusEl = document.getElementById("flood-status");
  var submitBtn = document.getElementById("flood-submit");
  var thumbs = document.getElementById("flood-thumbs");
  var gpsStatus = document.getElementById("flood-gps-status");
  var latIn = form.elements.lat, lonIn = form.elements.lon;
  var sourceIn = form.elements.location_source;
  var photoIn = form.elements.photos;

  var MESSAGES = {
    bad_request: "Laporan tidak terbaca. Muat ulang halaman lalu coba lagi.",
    captcha: "Pemeriksaan anti-spam gagal. Tunggu sebentar lalu kirim lagi.",
    busy: "Sedang banyak laporan masuk. Coba lagi beberapa menit lagi.",
    consent: "Centang persetujuan di bagian bawah form.",
    date: "Isi tanggal kejadian (tidak boleh setelah hari ini).",
    time: "Jam kejadian tidak sah.",
    location: "Pilih titik di peta (wilayah Indonesia) atau tulis alamat.",
    depth: "Pilih tinggi air.",
    duration: "Lama tergenang paling banyak 720 jam.",
    photo: "Salah satu foto tidak bisa dibaca. Coba foto lain atau kirim tanpa foto.",
    network: "Laporan belum terkirim karena koneksi gagal. Periksa internet lalu kirim lagi."
  };

  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = "flood-status" + (kind ? " " + kind : "");
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  var now = new Date();
  var today = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  form.elements.event_date.max = today;
  // Kebanyakan laporan dikirim pada hari kejadian: tanggal terisi hari ini,
  // tetap bisa diubah (2026-12-14, kemudahan di ponsel).
  function fillToday() { if (!form.elements.event_date.value) form.elements.event_date.value = today; }
  fillToday();

  // ---- Peta ----------------------------------------------------------
  var map = null, marker = null;
  function setPoint(lat, lon, source, pan) {
    latIn.value = lat.toFixed(5);
    lonIn.value = lon.toFixed(5);
    sourceIn.value = source;
    if (!map) return;
    if (marker) marker.setLatLng([lat, lon]);
    else {
      marker = L.marker([lat, lon], { draggable: true }).addTo(map);
      marker.on("dragend", function () {
        var p = marker.getLatLng();
        setPoint(p.lat, p.lng, "map", false);
      });
    }
    if (pan) map.setView([lat, lon], Math.max(map.getZoom(), 15));
  }
  function initMap() {
    var el = document.getElementById("flood-map");
    if (!el || typeof L === "undefined") {
      if (el) el.style.display = "none";
      return;
    }
    map = L.map(el, { scrollWheelZoom: false }).setView([-2.5, 118], 5);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    map.on("click", function (ev) { setPoint(ev.latlng.lat, ev.latlng.lng, "map", false); });
  }
  // Leaflet dimuat defer sebelum berkas ini, jadi sudah tersedia di sini.
  initMap();

  function typedPoint() {
    var lat = parseFloat(String(latIn.value).replace(",", "."));
    var lon = parseFloat(String(lonIn.value).replace(",", "."));
    if (isFinite(lat) && isFinite(lon)) {
      sourceIn.value = "manual";
      if (map) {
        if (marker) marker.setLatLng([lat, lon]);
        else setPoint(lat, lon, "manual", false);
        map.setView([lat, lon], Math.max(map.getZoom(), 14));
      }
    }
  }
  latIn.addEventListener("change", typedPoint);
  lonIn.addEventListener("change", typedPoint);

  document.getElementById("flood-gps").addEventListener("click", function () {
    if (!navigator.geolocation) {
      gpsStatus.textContent = "Perangkat ini tidak mendukung lokasi otomatis.";
      return;
    }
    gpsStatus.textContent = "Mencari lokasi...";
    navigator.geolocation.getCurrentPosition(function (pos) {
      setPoint(pos.coords.latitude, pos.coords.longitude, "gps", true);
      gpsStatus.textContent = "Lokasi terisi (ketelitian ±" + Math.round(pos.coords.accuracy) + " m).";
    }, function () {
      gpsStatus.textContent = "Lokasi tidak bisa diambil. Klik peta atau tulis alamat.";
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  });

  // ---- Foto ----------------------------------------------------------
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
        var canvas = document.createElement("canvas");
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        var data = canvas.toDataURL("image/jpeg", 0.82);
        resolve(data.slice(data.indexOf(",") + 1));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("photo")); };
      img.src = url;
    });
  }
  photoIn.addEventListener("change", function () {
    thumbs.textContent = "";
    var files = Array.prototype.slice.call(photoIn.files || []);
    if (files.length > maxPhotos) {
      setStatus("Paling banyak " + maxPhotos + " foto; hanya " + maxPhotos + " foto pertama yang dikirim.", "warn");
    } else {
      setStatus("");
    }
    files.slice(0, maxPhotos).forEach(function (f) {
      var img = document.createElement("img");
      img.alt = f.name;
      img.src = URL.createObjectURL(f);
      img.onload = function () { URL.revokeObjectURL(img.src); };
      thumbs.appendChild(img);
    });
  });

  // ---- Kirim ---------------------------------------------------------
  function checked(name) {
    return Array.prototype.slice.call(form.querySelectorAll('input[name="' + name + '"]:checked'))
      .map(function (el) { return el.value; });
  }
  function firstError() {
    var f = form.elements;
    if (!f.event_date.value) return ["date", f.event_date];
    var hasPoint = latIn.value.trim() && lonIn.value.trim();
    if (!hasPoint && f.address.value.trim().length < 5) return ["location", f.address];
    if (!checked("depth_level").length) return ["depth", form.querySelector('input[name="depth_level"]')];
    if (!f.consent_research.checked) return ["consent", f.consent_research];
    return null;
  }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var err = firstError();
    if (err) {
      setStatus(MESSAGES[err[0]], "error");
      if (err[1] && err[1].focus) err[1].focus();
      return;
    }
    var f = form.elements;
    var tokenEl = form.querySelector('input[name="cf-turnstile-response"]');
    var payload = {
      event_date: f.event_date.value,
      event_time: f.event_time.value,
      time_zone: f.time_zone.value,
      still_flooding: (checked("still_flooding")[0] || "unknown"),
      lat: latIn.value.trim(),
      lon: lonIn.value.trim(),
      location_source: sourceIn.value || "manual",
      address: f.address.value,
      depth_level: checked("depth_level")[0],
      water_depth_cm: f.water_depth_cm.value,
      duration_hours: f.duration_hours.value,
      local_rain: f.local_rain.value,
      impacts: checked("impacts"),
      description: f.description.value,
      reporter_name: f.reporter_name.value,
      contact: f.contact.value,
      credit: f.credit.checked ? "yes" : "no",
      consent_photo_publish: f.consent_photo_publish.checked ? "yes" : "no",
      consent_research: "yes",
      page: location.pathname,
      website: f.website.value,
      turnstile_token: tokenEl ? tokenEl.value : ""
    };
    submitBtn.disabled = true;
    var files = Array.prototype.slice.call(photoIn.files || []).slice(0, maxPhotos);
    setStatus(files.length ? "Menyiapkan foto..." : "Mengirim laporan...");
    Promise.all(files.map(shrink)).then(function (photos) {
      payload.photos = photos;
      setStatus("Mengirim laporan...");
      return fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      }).then(function (res) { return res.json(); }, function () { return { ok: false, error: "network" }; });
    }, function () {
      return { ok: false, error: "photo" };
    }).then(function (res) {
      if (res && res.ok) {
        form.reset();
        fillToday();
        thumbs.textContent = "";
        if (marker && map) { map.removeLayer(marker); marker = null; }
        setStatus("Terima kasih, laporan terkirim. Nomor laporan: " + res.report_id + ".", "ok");
      } else {
        setStatus(MESSAGES[(res && res.error) || "network"] || MESSAGES.network, "error");
      }
    }).catch(function () {
      setStatus(MESSAGES.network, "error");
    }).then(function () {
      submitBtn.disabled = false;
      if (window.turnstile && tokenEl) { try { window.turnstile.reset(); } catch (e) { /* abaikan */ } }
    });
  });
})();
