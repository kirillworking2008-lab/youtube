(() => {
  const W = 1080, H = 1920, FPS = 12;
  const view = document.getElementById("view");
  const full = document.getElementById("full");
  const vctx = view.getContext("2d");
  const fctx = full.getContext("2d");

  const HIP_X = 318, HIP_Y = 630;

  const PARTS = [
    { id: "thighR", parent: "hip", src: "assets/thigh_r.png", imgX: 315, imgY: 595, px: 388, py: 640, label: "бедро П" },
    { id: "shinR", parent: "thighR", src: "assets/shin_r.png", imgX: 320, imgY: 755, px: 392, py: 790, label: "голень П" },
    { id: "footR", parent: "shinR", src: "assets/foot_r.png", imgX: 315, imgY: 845, px: 400, py: 875, label: "стопа П" },
    { id: "thighL", parent: "hip", src: "assets/thigh_l.png", imgX: 170, imgY: 595, px: 250, py: 640, label: "бедро Л" },
    { id: "shinL", parent: "thighL", src: "assets/shin_l.png", imgX: 175, imgY: 755, px: 248, py: 790, label: "голень Л" },
    { id: "footL", parent: "shinL", src: "assets/foot_l.png", imgX: 155, imgY: 845, px: 240, py: 875, label: "стопа Л" },
    { id: "torso", parent: "hip", src: "assets/torso.png", imgX: 193, imgY: 285, px: 318, py: 630, label: "торс" },
    { id: "neck", parent: "torso", src: null, imgX: 0, imgY: 0, px: 318, py: 340, label: "шея" },
    { id: "uarmL", parent: "torso", src: "assets/arm_u_l.png", imgX: 141, imgY: 420, px: 208, py: 428, label: "плечо Л" },
    { id: "farmL", parent: "uarmL", src: "assets/arm_f_l.png", imgX: 140, imgY: 509, px: 169, py: 515, label: "локоть Л" },
    { id: "handL", parent: "farmL", src: "assets/arm_h_l.png", imgX: 149, imgY: 589, px: 178, py: 596, label: "кисть Л" },
    { id: "uarmR", parent: "torso", src: "assets/arm_u_r.png", imgX: 408, imgY: 420, px: 430, py: 428, label: "плечо П" },
    { id: "farmR", parent: "uarmR", src: "assets/arm_f_r.png", imgX: 424, imgY: 509, px: 469, py: 515, label: "локоть П" },
    { id: "handR", parent: "farmR", src: "assets/arm_h_r.png", imgX: 408, imgY: 589, px: 460, py: 596, label: "кисть П" },
    { id: "head", parent: "neck", src: "assets/head.png", imgX: 178, imgY: 0, px: 318, py: 318, label: "голова" },
  ];
  const DRAW = [
    "thighR", "shinR", "footR", "thighL", "shinL", "footL",
    "uarmL", "farmL", "handL",
    "torso",
    "uarmR", "farmR", "handR",
    "head",
  ];
  const JOINTS = [
    "hip", "torso", "neck", "head",
    "uarmL", "farmL", "handL",
    "uarmR", "farmR", "handR",
    "thighL", "shinL", "footL",
    "thighR", "shinR", "footR",
  ];

  const bones = {
    hip: { id: "hip", parent: null, angle: 0, px: HIP_X, py: HIP_Y, label: "таз", flip: 1 },
  };
  PARTS.forEach((p) => {
    bones[p.id] = { ...p, angle: p.rest || 0, img: null, flip: 1 };
  });

  let rootX = 520, rootY = 1284, scale = 0.78;
  let frame = 0, duration = 8, playing = false, showBones = true;
  let keys = [];
  let bgImg = null;
  let drag = null;
  let lastTs = 0;
  let ready = false;
  let selected = null;

  function keyMagenta(img) {
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height);
    const a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] > 200 && a[i + 2] > 200 && a[i + 1] < 100) a[i + 3] = 0;
    }
    x.putImageData(d, 0, 0);
    return c;
  }

  function loadImg(src) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = src;
    });
  }

  function dumpAngles() {
    const a = { hip: bones.hip.angle };
    PARTS.forEach((p) => (a[p.id] = bones[p.id].angle));
    return a;
  }
  function dumpFlips() {
    const fl = {};
    JOINTS.forEach((id) => (fl[id] = bones[id].flip || 1));
    return fl;
  }
  function loadAngles(a, fl) {
    JOINTS.forEach((id) => {
      if (a && a[id] != null) bones[id].angle = a[id];
      if (fl && fl[id] != null) bones[id].flip = fl[id];
    });
  }
  function shortest(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function lerpAng(a, b, t) {
    return lerp(a, shortest(a, b), t);
  }

  function applyFrame(f) {
    if (!keys.length) return;
    const sorted = keys.slice().sort((p, q) => p.f - q.f);
    const first = sorted[0], last = sorted[sorted.length - 1];
    if (f <= first.f) {
      loadAngles(first.a, first.fl);
      rootX = first.x;
      rootY = first.y;
      scale = first.s;
      return;
    }
    if (f >= last.f) {
      loadAngles(last.a, last.fl);
      rootX = last.x;
      rootY = last.y;
      scale = last.s;
      return;
    }
    let i = 0;
    while (sorted[i + 1].f < f) i++;
    const A = sorted[i], B = sorted[i + 1];
    const t = (f - A.f) / Math.max(1, B.f - A.f);
    const e = t * t * (3 - 2 * t);
    JOINTS.forEach((id) => {
      bones[id].angle = lerpAng(A.a[id] || 0, B.a[id] || 0, e);
      const fa = (A.fl && A.fl[id]) || 1;
      const fb = (B.fl && B.fl[id]) || 1;
      bones[id].flip = t < 0.5 ? fa : fb;
    });
    rootX = lerp(A.x, B.x, e);
    rootY = lerp(A.y, B.y, e);
    scale = lerp(A.s, B.s, e);
  }

  function worldOf(id) {
    const b = bones[id];
    if (!b.parent) {
      return { x: rootX, y: rootY, a: b.angle };
    }
    const p = worldOf(b.parent);
    const dx = (b.px - bones[b.parent].px) * scale;
    const dy = (b.py - bones[b.parent].py) * scale;
    const c = Math.cos(p.a), s = Math.sin(p.a);
    return { x: p.x + dx * c - dy * s, y: p.y + dx * s + dy * c, a: p.a + b.angle };
  }

  function drawPart(id) {
    const b = bones[id];
    if (!b.img) return;
    const w = worldOf(id);
    const lpX = b.px - b.imgX;
    const lpY = b.py - b.imgY;
    fctx.save();
    fctx.translate(w.x, w.y);
    fctx.rotate(w.a);
    fctx.scale(scale * (b.flip || 1), scale);
    fctx.drawImage(b.img, -lpX, -lpY);
    fctx.restore();
  }

  const CAPS = [
    { id: "farmL", color: "#f8c890", r: 16 },
    { id: "farmR", color: "#f8c890", r: 16 },
    { id: "handL", color: "#f8c890", r: 13 },
    { id: "handR", color: "#f8c890", r: 13 },
    { id: "shinL", color: "#5c6b38", r: 15 },
    { id: "shinR", color: "#5c6b38", r: 15 },
  ];
  function drawJointCaps() {
    CAPS.forEach((c) => {
      const w = worldOf(c.id);
      const r = c.r * scale;
      fctx.beginPath();
      fctx.arc(w.x, w.y, r, 0, Math.PI * 2);
      fctx.fillStyle = c.color;
      fctx.fill();
      fctx.lineWidth = Math.max(2, 3.2 * scale);
      fctx.strokeStyle = "#120e0c";
      fctx.stroke();
    });
  }

  function boneLen(a, b) {
    return Math.hypot(bones[b].px - bones[a].px, bones[b].py - bones[a].py) * scale;
  }
  function bindDir(a, b) {
    return Math.atan2(bones[b].py - bones[a].py, bones[b].px - bones[a].px);
  }
  const IK = {
    handL: { a: "uarmL", b: "farmL", sign: 1 },
    handR: { a: "uarmR", b: "farmR", sign: -1 },
    footL: { a: "thighL", b: "shinL", sign: 1 },
    footR: { a: "thighR", b: "shinR", sign: -1 },
  };
  function ikTo(endId, tx, ty) {
    const ch = IK[endId];
    if (!ch) return;
    const sh = worldOf(ch.a);
    const L1 = boneLen(ch.a, ch.b);
    const L2 = boneLen(ch.b, endId);
    let dx = tx - sh.x, dy = ty - sh.y;
    let D = Math.hypot(dx, dy);
    const maxD = L1 + L2 - 2;
    const minD = Math.abs(L1 - L2) + 8;
    if (D < 1e-3) return;
    if (D > maxD) { dx *= maxD / D; dy *= maxD / D; D = maxD; }
    if (D < minD) { dx *= minD / D; dy *= minD / D; D = minD; }
    const angT = Math.atan2(dy, dx);
    let cosA = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D);
    cosA = Math.max(-1, Math.min(1, cosA));
    const a1 = Math.acos(cosA);
    const parentA = worldOf(bones[ch.a].parent).a;
    const dirU = angT - ch.sign * a1;
    bones[ch.a].angle = dirU - parentA - bindDir(ch.a, ch.b);
    const el = worldOf(ch.b);
    const dirF = Math.atan2(ty - el.y, tx - el.x);
    bones[ch.b].angle = dirF - worldOf(ch.a).a - bindDir(ch.b, endId);
  }

  function drawBones() {
    if (!showBones) return;
    fctx.save();
    JOINTS.forEach((id) => {
      const b = bones[id];
      if (b.parent) {
        const p = worldOf(b.parent);
        const w = worldOf(id);
        fctx.strokeStyle = "rgba(240,180,41,0.95)";
        fctx.lineWidth = 5;
        fctx.beginPath();
        fctx.moveTo(p.x, p.y);
        fctx.lineTo(w.x, w.y);
        fctx.stroke();
      }
    });
    JOINTS.forEach((id) => {
      const w = worldOf(id);
      fctx.beginPath();
      const rad = id === selected ? 18 : id === "hip" ? 16 : 12;
      fctx.arc(w.x, w.y, rad, 0, Math.PI * 2);
      fctx.fillStyle = id === selected ? "#f0b429" : id === "hip" ? "#f0b429" : "#fff";
      fctx.fill();
      fctx.strokeStyle = id === selected ? "#fff" : "#1b140e";
      fctx.lineWidth = id === selected ? 3 : 2;
      fctx.stroke();
    });
    fctx.restore();
  }

  function render() {
    if (bgImg) fctx.drawImage(bgImg, 0, 0, W, H);
    else {
      fctx.fillStyle = "#222";
      fctx.fillRect(0, 0, W, H);
    }
    if (ready) {
      DRAW.forEach(drawPart);
      drawJointCaps();
    }
    drawBones();
    vctx.clearRect(0, 0, view.width, view.height);
    vctx.drawImage(full, 0, 0, view.width, view.height);
  }

  function totalFrames() {
    return Math.max(1, Math.round(duration * FPS) - 1);
  }
  function setStatus(t) {
    document.getElementById("status").textContent = t || "";
  }
  function fmt(f) {
    return (f / FPS).toFixed(2) + "s  /  к." + f;
  }
  function refreshUi() {
    document.getElementById("timeLabel").textContent = fmt(frame);
    document.getElementById("scrub").max = totalFrames();
    document.getElementById("scrub").value = frame;
    document.getElementById("scale").value = scale;
    document.getElementById("keysList").innerHTML = keys
      .slice()
      .sort((a, b) => a.f - b.f)
      .map((k) => `<div class="keychip" data-f="${k.f}">ключ ${k.f} · ${(k.f / FPS).toFixed(2)}с</div>`)
      .join("");
    document.getElementById("ticks").innerHTML = keys
      .map((k) => `<div class="tick" style="left:${(k.f / totalFrames()) * 100}%"></div>`)
      .join("");
    document.getElementById("btnHideBones").classList.toggle("active", showBones);
    const lab = document.getElementById("selLabel");
    if (lab) {
      const b = selected && bones[selected];
      lab.textContent = b ? "кость: " + (b.label || selected) + (b.flip === -1 ? " · зеркало" : "") : "кость: —";
    }
  }

  function addKey() {
    keys = keys.filter((k) => k.f !== frame);
    keys.push({ f: frame, x: rootX, y: rootY, s: scale, a: dumpAngles(), fl: dumpFlips() });
    refreshUi();
    setStatus("ключ " + frame);
  }
  function maybeAuto() {
    if (document.getElementById("autoKey").checked) addKey();
  }

  function hit(mx, my) {
    let best = null, bestD = 56;
    JOINTS.forEach((id) => {
      const w = worldOf(id);
      const d = Math.hypot(mx - w.x, my - w.y);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    });
    return best;
  }
  function canvasPos(ev) {
    const r = view.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) / r.width) * W,
      y: ((ev.clientY - r.top) / r.height) * H,
    };
  }

  function setMenu(open) {
    document.body.classList.toggle("menu-open", open);
  }
  document.getElementById("btnMenu").onclick = () => setMenu(true);
  document.getElementById("btnClose").onclick = () => setMenu(false);
  document.getElementById("scrim").onclick = () => setMenu(false);

  view.addEventListener("pointerdown", (ev) => {
    view.setPointerCapture(ev.pointerId);
    const p = canvasPos(ev);
    const id = hit(p.x, p.y);
    if (!id) return;
    selected = id;
    drag = { id, x: p.x, y: p.y };
    playing = false;
    refreshUi();
  });
  view.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    const p = canvasPos(ev);
    if (drag.id === "hip") {
      rootX += p.x - drag.x;
      rootY += p.y - drag.y;
    } else if (IK[drag.id]) {
      ikTo(drag.id, p.x, p.y);
    } else {
      const w = worldOf(drag.id);
      const a1 = Math.atan2(drag.y - w.y, drag.x - w.x);
      const a2 = Math.atan2(p.y - w.y, p.x - w.x);
      bones[drag.id].angle += a2 - a1;
    }
    drag.x = p.x;
    drag.y = p.y;
    maybeAuto();
    render();
  });
  view.addEventListener("pointerup", () => (drag = null));

  document.getElementById("btnPlay").onclick = () => {
    playing = !playing;
    lastTs = 0;
    document.getElementById("btnPlay").textContent = playing ? "❚❚" : "▶";
  };
  document.getElementById("btnPrev").onclick = () => {
    playing = false;
    frame = Math.max(0, frame - 1);
    applyFrame(frame);
    refreshUi();
    render();
  };
  document.getElementById("btnNext").onclick = () => {
    playing = false;
    frame = Math.min(totalFrames(), frame + 1);
    applyFrame(frame);
    refreshUi();
    render();
  };
  document.getElementById("btnKey").onclick = addKey;
  document.getElementById("btnDelKey").onclick = () => {
    keys = keys.filter((k) => k.f !== frame);
    if (!keys.length) addKey();
    refreshUi();
  };
  document.getElementById("btnReset").onclick = () => {
    JOINTS.forEach((id) => {
      bones[id].angle = bones[id].rest || 0;
      bones[id].flip = 1;
    });
    rootX = 520;
    rootY = 1284;
    scale = 0.78;
    maybeAuto();
    refreshUi();
    render();
  };
  document.getElementById("btnFlip").onclick = () => {
    if (!selected) {
      setStatus("сначала тапни кость");
      return;
    }
    bones[selected].flip = (bones[selected].flip || 1) * -1;
    maybeAuto();
    refreshUi();
    render();
    setStatus((bones[selected].label || selected) + (bones[selected].flip === -1 ? " зеркало" : " обычная"));
  };
  document.getElementById("btnHideBones").onclick = () => {
    showBones = !showBones;
    refreshUi();
    render();
  };
  document.getElementById("scrub").oninput = (e) => {
    playing = false;
    frame = +e.target.value;
    applyFrame(frame);
    refreshUi();
    render();
  };
  document.getElementById("duration").onchange = (e) => {
    duration = Math.max(1, Math.min(60, +e.target.value || 8));
    refreshUi();
  };
  document.getElementById("scale").oninput = (e) => {
    scale = +e.target.value;
    maybeAuto();
    render();
  };
  document.getElementById("keysList").onclick = (e) => {
    const chip = e.target.closest("[data-f]");
    if (!chip) return;
    frame = +chip.dataset.f;
    applyFrame(frame);
    refreshUi();
    render();
  };
  document.getElementById("bgFile").onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      bgImg = img;
      render();
      setStatus("фон загружен");
    };
    img.src = URL.createObjectURL(f);
  };
  document.getElementById("btnSave").onclick = () => {
    const blob = new Blob([JSON.stringify({ duration, keys, frame }, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "roni_shot.json";
    a.click();
  };
  document.getElementById("projFile").onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const p = JSON.parse(reader.result);
        duration = p.duration || 8;
        keys = p.keys || keys;
        frame = p.frame || 0;
        document.getElementById("duration").value = duration;
        applyFrame(frame);
        refreshUi();
        render();
      } catch {
        setStatus("json не открылся");
      }
    };
    reader.readAsText(f);
  };

  document.getElementById("btnExport").onclick = async () => {
    const btn = document.getElementById("btnExport");
    btn.disabled = true;
    const was = showBones;
    showBones = false;
    playing = false;
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const stream = full.captureStream(0);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12_000_000 });
    const chunks = [];
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size) chunks.push(ev.data);
    };
    const stopped = new Promise((res) => (rec.onstop = res));
    rec.start();
    const n = totalFrames();
    const track = stream.getVideoTracks()[0];
    for (let f = 0; f <= n; f++) {
      frame = f;
      applyFrame(f);
      render();
      if (track.requestFrame) track.requestFrame();
      await new Promise((r) => setTimeout(r, 1000 / FPS));
      if (f % 15 === 0) setStatus("кадр " + f + " / " + n);
    }
    rec.stop();
    await stopped;
    showBones = was;
    frame = 0;
    applyFrame(0);
    render();
    refreshUi();
    const blob = new Blob(chunks, { type: "video/webm" });
    if (window.RoniApp && window.RoniApp.saveBase64) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const b64 = String(reader.result).split(",")[1] || "";
        window.RoniApp.saveBase64(b64, "roni_shot.webm");
        setStatus("сохранил в Загрузки: roni_shot.webm");
      };
      reader.readAsDataURL(blob);
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "roni_shot.webm";
      a.click();
      setStatus("готово: roni_shot.webm → в CapCut");
    }
    btn.disabled = false;
  };

  window.addEventListener("keydown", (e) => {
    if (e.target.matches("input")) return;
    if (e.code === "Space") {
      e.preventDefault();
      document.getElementById("btnPlay").click();
    }
    if (e.key === "k" || e.key === "к") addKey();
    if (e.key === "ArrowRight") document.getElementById("btnNext").click();
    if (e.key === "ArrowLeft") document.getElementById("btnPrev").click();
    if (e.key === "m" || e.key === "ь") setMenu(!document.body.classList.contains("menu-open"));
    if (e.key === "f" || e.key === "а") document.getElementById("btnFlip").click();
  });

  function tick(ts) {
    if (playing) {
      if (!lastTs) lastTs = ts;
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;
      frame += dt * FPS;
      if (frame >= totalFrames()) {
        frame = 0;
        playing = false;
        document.getElementById("btnPlay").textContent = "▶";
      }
      applyFrame(Math.round(frame));
      refreshUi();
    }
    render();
    requestAnimationFrame(tick);
  }

  function poseHang() {
    JOINTS.forEach((id) => {
      bones[id].angle = 0;
      bones[id].flip = 1;
    });
    rootX = 520;
    rootY = 1284;
    scale = 0.78;
  }
  function poseWave(lift, bend, flick) {
    poseHang();
    bones.uarmR.angle = lift;
    bones.farmR.angle = bend;
    bones.handR.angle = flick;
  }

  async function boot() {
    setStatus("гружу твоего Рони…");
    try {
      bgImg = await loadImg("assets/bg.png");
    } catch {
      bgImg = null;
    }
    await Promise.all(
      PARTS.map(async (p) => {
        if (!p.src) return;
        const im = await loadImg(p.src);
        bones[p.id].img = keyMagenta(im);
      })
    );
    ready = true;
    poseHang();
    const hang = { f: 0, x: rootX, y: rootY, s: scale, a: dumpAngles(), fl: dumpFlips() };
    poseWave(-2.15, 0.3, -0.1);
    const up = { f: 7, x: rootX, y: rootY, s: scale, a: dumpAngles(), fl: dumpFlips() };
    poseWave(-2.55, -0.15, 0.2);
    const up2 = { f: 12, x: rootX, y: rootY, s: scale, a: dumpAngles(), fl: dumpFlips() };
    poseHang();
    const back = { f: 19, x: rootX, y: rootY, s: scale, a: dumpAngles(), fl: dumpFlips() };
    keys = [hang, up, up2, back];
    frame = 0;
    applyFrame(0);
    refreshUi();
    setStatus("12 к/с · тапни кость и Отразить");
    requestAnimationFrame(tick);
  }
  boot();
})();
