(() => {
  "use strict";

  const M = Math;
  const N = Number;
  const D = document;
  const HDR = { "content-type": "application/json", accept: "application/json" };
  const on = (el, ev, fn, o) => el.addEventListener(ev, fn, o);
  const obs = (el, fn, o) => new MutationObserver(fn).observe(el, o);
  const cls = (el, k, v) => el.classList.toggle(k, v);
  const sa = (el, k, v) => el.setAttribute(k, v);
  const mk = (tag, text, ...kids) => {
    const el = D.createElement(tag);
    if (text) el.textContent = text;
    if (kids.length) el.append(...kids);
    return el;
  };
  const scripts = {};
  const loadScript = (src) => scripts[src] ||= new Promise((resolve, reject) => {
    const el = D.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = resolve;
    el.onerror = () => { delete scripts[src]; reject(new Error("UNAVAILABLE")); };
    D.head.append(el);
  });
  const errMsg = (e) => {
    const c = e?.message || "";
    return c.includes("PAUSED") ? "Personalization paused."
      : c.includes("UNAVAILABLE") ? "Unavailable for this option."
      : c.includes("UNSAFE") ? "Text exceeds engraving area."
      : c.includes("AREA") ? "Complete every required engraving."
      : c.includes("EXPIRED") ? "Session expired. Reload."
      : "Service unavailable.";
  };

  function shiftLatLng(lat, lng, dx, dy, z) {
    const w = 512 * (2 ** z);
    const sin = M.sin(lat * M.PI / 180);
    const ny = M.min(M.max(((.5 - M.log((1 + sin) / (1 - sin)) / (4 * M.PI)) * w + dy) / w, 0), 1);
    return [
      N(M.min(85, M.max(-85, 90 - 360 * M.atan(M.exp((ny - .5) * 2 * M.PI)) / M.PI)).toFixed(6)),
      N((((lng + (dx / w) * 360 + 540) % 360) - 180).toFixed(6)),
    ];
  }

  function createPersonalizer(root) {
    const q = (k) => root.querySelector(`[data-cs-${k}]`);
    const qa = (k) => [...root.querySelectorAll(`[data-cs-${k}]`)];
    const txt = (k, v) => { q(k).textContent = v; };
    const hide = (v, ...ks) => ks.forEach((k) => { q(k).hidden = v; });
    const BUSY = "aria-busy";
    const CTA = "Approve & Add to Cart";
    const AM = "approval-message";
    const ds = root.dataset;
    const eng = q("engraving");
    // On the photo the engraving is drawn to physical scale, which is only a few
    // pixels tall for small areas. A magnified copy below keeps the text legible.
    const closeup = mk("div");
    closeup.className = "cs-personalizer__zoom";
    sa(closeup, "aria-hidden", "true");
    closeup.hidden = true;
    q("image-stage").after(closeup);
    const res = q("results");
    const mapBox = q("map");
    const mapImg = q("map-img");
    const latIn = q("latitude");
    const lngIn = q("longitude");
    const approveBtn = q("approve");
    const confirmIn = q("confirm");
    const proxy = ds.proxyPath || "/apps/coordinate-studio";
    // The layout engine and outline fonts load on first use, not with the product page.
    const engine = async (family) => {
      await loadScript(ds.csEngine);
      await loadScript(ds.csEngine.replace("engine.js", `font-${family}.js`));
      return [self.CoordinateStudioEngine, self.CoordinateStudioFonts[family]];
    };
    let session;
    let product;
    let loc;
    let preview;
    let step = 1;
    let zoom = 15;
    let mapTimer = 0;
    let startSeq = 0;
    let cart;
    let drag;
    let renderSeq = 0;
    // Extra engraving areas (e.g. the back), from a lazy asset; null when none.
    let areas;
    // Template definitions from the server, by template id. They decide which fields,
    // labels, limits, and fonts the shopper sees; the server re-checks all of them.
    let defs = {};

    async function api(path, payload) {
      const r = await fetch(`${proxy}/${path}`, { method: "POST", headers: HDR, body: JSON.stringify(payload) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok || !b.data) throw new Error(b.error?.code || "UNAVAILABLE");
      return b.data;
    }

    const tpl = () => root.querySelector('input[name="templateId"]:checked');
    const val = (n) => (root.querySelector(`[name="${n}"]`)?.value || "").trim();
    const areasOk = () => !areas || areas.ok();
    const setApprove = () => { approveBtn.disabled = !preview?.doc?.fitsSafeArea || !areasOk() || !confirmIn.checked; };
    const fv = (def, n) => (def?.fields[n] ? val(n) : "");
    const getP = (templateId, def = defs[templateId]) => ({
      templateId,
      primaryText: fv(def, "primaryText"),
      secondaryText: "",
      dateText: fv(def, "dateText"),
      message: fv(def, "message"),
      fontFamily: val("fontFamily") || "serif",
      alignment: "center",
      fontScale: N(val("fontScale") || 1),
      letterSpacingMm: .04,
    });

    function setStep(n, focus = true) {
      step = n;
      qa("step").forEach((p) => { p.hidden = N(p.dataset.csStep) !== n; });
      qa("step-indicator").forEach((i) => {
        const v = N(i.dataset.csStepIndicator);
        cls(i, "is-current", v === n);
        cls(i, "is-complete", v < n);
        if (v === n) sa(i, "aria-current", "step");
        else i.removeAttribute("aria-current");
      });
      if (n === 3) updateSummary();
      if (focus) root.querySelector(`[data-cs-step="${n}"] h3`)?.focus();
    }

    function updateFields(def, init) {
      if (!def) return;
      qa("field").forEach((f) => {
        const r = def.fields[f.dataset.csField];
        const inp = f.querySelector("input");
        f.hidden = !r;
        inp.required = !!r?.required;
        if (!r) return;
        f.firstChild.textContent = r.required ? r.label : `${r.label} (optional)`;
        inp.maxLength = r.maxLength;
        inp.style.textTransform = r.uppercase ? "uppercase" : "";
      });
      const fs = root.querySelector('[name="fontFamily"]');
      [...fs.options].forEach((o) => { o.hidden = o.disabled = !def.fonts.includes(o.value); });
      if (init || !def.fonts.includes(fs.value)) fs.value = def.defaultFont;
    }

    function updateSummary() {
      txt("summary-place", loc?.label || "Custom coordinates");
      txt("summary-coordinates", preview?.formatted || "—");
      txt("summary-template", tpl()?.dataset.name || "—");
      setApprove();
    }

    function renderPreview() {
      const t = tpl();
      if (!product || !loc || !t) return;
      cart = null;
      const p = getP(t.value);
      const seq = ++renderSeq;
      engine(p.fontFamily).then(([E, font]) => {
        if (seq !== renderSeq) return;
        const formatted = E.formatCoordinates(loc.latitude, loc.longitude, val("coordinateFormat") || "cardinal");
        const doc = E.layout({
          template: defs[t.value],
          personalization: p,
          engravingArea: product.engravingArea,
          formattedCoordinates: formatted,
          placeLabel: loc.label,
          font,
        });
        preview = { formatted, doc };
        // The outline SVG is used as a mask so the finish colour stays in CSS.
        const art = mk("i");
        art.style.setProperty("--cs-art", `url("data:image/svg+xml,${encodeURIComponent(E.svg(doc, () => font))}")`);
        eng.replaceChildren(art);
        closeup.replaceChildren(art.cloneNode());
        closeup.hidden = false;
        cls(eng, "is-live", true);
        cls(eng, "is-overflow", !doc.fitsSafeArea);
        txt("validation", doc.warnings.map((w) => w.message).join(" "));
        return areas?.render(engine);
      }).then(() => {
        if (seq !== renderSeq || !preview) return;
        q('next="3"').disabled = !preview.doc.fitsSafeArea || !areasOk();
        setApprove();
        if (step === 3) updateSummary();
      }, (e) => {
        if (seq === renderSeq) txt("validation", errMsg(e));
      });
    }

    function refreshMap() {
      if (!loc) return;
      hide(false, "map-wrap");
      const { latitude: la, longitude: lo } = loc;
      txt("map-coords", `${M.abs(la).toFixed(4)}${la < 0 ? "S" : "N"} ${M.abs(lo).toFixed(4)}${lo < 0 ? "W" : "E"}`);
      clearTimeout(mapTimer);
      mapTimer = setTimeout(() => {
        mapImg.style.transform = "";
        mapImg.src = `${proxy}/map?lat=${loc.latitude.toFixed(6)}&lng=${loc.longitude.toFixed(6)}&z=${zoom}`;
      }, 120);
    }

    function setLoc(next) {
      loc = next;
      latIn.value = `${next.latitude}`;
      lngIn.value = `${next.longitude}`;
      q('next="2"').disabled = false;
      refreshMap();
      renderPreview();
    }

    async function start() {
      const seq = ++startSeq;
      sa(root, BUSY, "true");
      hide(false, "status");
      hide(true, "workspace", "fallback", "map-wrap");
      cart = loc = preview = null;
      confirmIn.checked = false;
      approveBtn.textContent = CTA;
      try {
        const data = await api("session", { productId: ds.productId, variantId: ds.variantId });
        if (seq !== startSeq) return;
        session = data.session;
        product = data.product;
        const { preview: pr, variant, templates } = product;
        const { overlay: o } = pr.transform;
        const img = q("product-image");
        img.src = pr.imageUrl;
        img.alt = pr.altText;
        img.width = pr.widthPx;
        img.height = pr.heightPx;
        img.style.objectFit = product.preview.transform.imageFit;
        q("image-stage").style.aspectRatio = `${pr.widthPx}/${pr.heightPx}`;
        closeup.hidden = true;
        eng.style.cssText = `left:${o.leftPercent}%;top:${o.topPercent}%;width:${o.widthPercent}%;height:${o.heightPercent}%;transform:rotate(${o.rotateDeg}deg)`;
        txt("variant-name", variant.name);
        defs = {};
        q("templates").replaceChildren(...templates.map((t, i) => {
          const inp = mk("input");
          defs[t.id] = t.definition;
          inp.type = "radio";
          inp.name = "templateId";
          inp.value = t.id;
          inp.checked = !i;
          inp.dataset.name = t.name;
          return mk("label", "", inp, mk("span", "", mk("strong", t.name), mk("small", t.description || "Engraving")));
        }));
        const first = tpl();
        if (first) updateFields(defs[first.value], 1);
        const box = q("areas");
        box.replaceChildren();
        areas = null;
        if (product.additionalAreas?.length) {
          await loadScript(ds.csEngine.replace("engine.js", "areas.js"));
          if (seq !== startSeq) return;
          areas = self.CoordinateStudioAreas.mount(box, product.additionalAreas);
        }
        box.hidden = !areas;
        hide(true, "status", "fallback");
        hide(false, "workspace");
        setStep(1, false);
      } catch (e) {
        if (seq === startSeq) {
          hide(true, "status", "workspace");
          hide(false, "fallback");
          q("fallback").querySelector("strong").textContent = errMsg(e);
        }
      } finally {
        if (seq === startSeq) sa(root, BUSY, "false");
      }
    }

    on(q("search"), "submit", async (e) => {
      e.preventDefault();
      const query = val("query");
      if (!session || query.length < 3) return;
      res.hidden = false;
      sa(res, BUSY, "true");
      res.textContent = "Searching…";
      try {
        const places = await api("places", { sessionId: session.id, sessionToken: session.accessToken, query });
        res.replaceChildren(...(places.length ? places.map((pl) => {
          const b = mk("button", "", mk("strong", pl.label), mk("small", pl.address || `${pl.latitude}, ${pl.longitude}`));
          b.type = "button";
          on(b, "click", () => { res.hidden = true; zoom = 15; setLoc(pl); });
          return b;
        }) : [mk("p", "No matches.")]));
      } catch (err) {
        res.textContent = errMsg(err);
      } finally {
        sa(res, BUSY, "false");
      }
    });

    const onPtr = (e) => {
      const t = e.type[7];
      if (t === "d") {
        if (!loc || e.target.closest("button")) return;
        mapBox.setPointerCapture(e.pointerId);
        cls(mapBox, "is-dragging", true);
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, m: 0 };
      } else if (drag && drag.id === e.pointerId) {
        if (t === "m") {
          const dx = e.clientX - drag.x;
          const dy = e.clientY - drag.y;
          if (M.abs(dx) > 4 || M.abs(dy) > 4) drag.m = 1;
          if (drag.m) mapImg.style.transform = `translate(${dx}px,${dy}px)`;
        } else if (loc) {
          cls(mapBox, "is-dragging", false);
          const r = mapBox.getBoundingClientRect();
          const sc = 480 / M.max(r.width, 1);
          const dx = (drag.m ? drag.x - e.clientX : e.clientX - r.left - r.width / 2) * sc;
          const dy = (drag.m ? drag.y - e.clientY : e.clientY - r.top - r.height / 2) * sc;
          drag = null;
          const [latitude, longitude] = shiftLatLng(loc.latitude, loc.longitude, dx, dy, zoom);
          setLoc({ ...loc, latitude, longitude, providerId: undefined });
        }
      }
    };
    ["down", "move", "up"].forEach((t) => on(mapBox, `pointer${t}`, onPtr));

    // Keyboard: arrows nudge the pin (Shift for larger steps), +/- zoom.
    on(mapBox, "keydown", (e) => {
      if (!loc) return;
      const k = e.key;
      const s = e.shiftKey ? 60 : 12;
      const mv = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[k];
      if (mv) {
        e.preventDefault();
        const [latitude, longitude] = shiftLatLng(loc.latitude, loc.longitude, mv[0], mv[1], zoom);
        setLoc({ ...loc, latitude, longitude, providerId: undefined });
      } else if (k === "+" || k === "=" || k === "-") {
        e.preventDefault();
        zoom = M.min(18, M.max(2, zoom + (k === "-" ? -1 : 1)));
        refreshMap();
      }
    });

    // Warm the engine as soon as the shopper engages with the block.
    const warm = () => { engine(val("fontFamily") || "serif").catch(() => {}); };
    on(root, "pointerdown", warm, { once: true });
    on(root, "focusin", warm, { once: true });

    on(root, "click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const d = b.dataset;
      if (d.csNext) setStep(N(d.csNext));
      else if (d.csBack) setStep(N(d.csBack));
      else if (d.csZoom && loc) { zoom = M.min(18, M.max(2, zoom + (d.csZoom === "in" ? 1 : -1))); refreshMap(); }
      else if (d.csFinish) {
        const dark = d.csFinish === "dark";
        cls(eng, "is-etched-dark", dark);
        cls(eng, "is-etched-light", !dark);
        qa("finish").forEach((o) => { cls(o, "is-active", o === b); sa(o, "aria-pressed", `${o === b}`); });
      } else if (b.hasAttribute("data-cs-retry")) start();
    });

    on(root, "input", (e) => {
      const t = e.target;
      if (t === confirmIn) setApprove();
      else if (t === latIn || t === lngIn) {
        const lat = N(latIn.value);
        const lng = N(lngIn.value);
        if (N.isFinite(lat) && M.abs(lat) <= 90 && N.isFinite(lng) && M.abs(lng) <= 180) {
          setLoc({ latitude: lat, longitude: lng, label: loc?.label || "Custom coordinates", address: null });
        }
      } else if (step === 2) renderPreview();
    });
    on(root, "change", (e) => {
      if (e.target.name === "templateId") updateFields(defs[e.target.value]);
      if (step === 2) renderPreview();
    });

    on(approveBtn, "click", async () => {
      const t = tpl();
      if (!session || !loc || !t || !confirmIn.checked) return;
      approveBtn.disabled = true;
      try {
        if (!cart) {
          approveBtn.textContent = "Approving…";
          txt(AM, "Approving…");
          const L = { latitude: loc.latitude, longitude: loc.longitude, coordinateFormat: val("coordinateFormat") };
          if (loc.providerId) { L.placeProvider = "mapbox"; L.placeProviderId = loc.providerId; }
          if (loc.label) L.placeLabel = loc.label;
          if (loc.address) L.placeAddress = loc.address;
          cart = (await api("approve", {
            sessionId: session.id,
            sessionToken: session.accessToken,
            location: L,
            personalization: getP(t.value),
            areas: areas ? areas.values() : [],
            confirmation: { spelling: true, location: true, production: true },
          })).cart;
        }
        approveBtn.textContent = "Adding…";
        // Lazy cart handoff: form quantity, nested fee line, theme cart drawer.
        await loadScript(ds.csEngine.replace("engine.js", "cart.js"));
        if (await self.CoordinateStudioCart.add(cart, ds.afterAdd) === "drawer") void start();
      } catch (e) {
        const m = e?.message || "";
        txt(AM, m.startsWith("CART") ? m.slice(5) || "Approved. Tap again to add to cart." : errMsg(e));
        approveBtn.disabled = false;
        approveBtn.textContent = cart ? "Retry Add to Cart" : CTA;
      }
    });

    const syncVariant = (id) => { if (id && id !== ds.variantId) { ds.variantId = id; void start(); } };
    const sel = 'form[action*="/cart/add"] [name="id"]';
    const seen = new WeakSet();
    const watch = () => D.querySelectorAll(sel).forEach((c) => {
      if (!seen.has(c)) { seen.add(c); obs(c, () => syncVariant(c.value), { attributes: true, attributeFilter: ["value"] }); }
    });
    on(D, "change", (e) => { const c = e.target.closest(sel); if (c) syncVariant(c.value); });
    watch();
    obs(D.body, watch, { childList: true, subtree: true });
    on(self, "popstate", () => syncVariant(new URLSearchParams(location.search).get("variant")));

    void start();
  }

  D.querySelectorAll("[data-coordinate-studio]").forEach(createPersonalizer);
})();
