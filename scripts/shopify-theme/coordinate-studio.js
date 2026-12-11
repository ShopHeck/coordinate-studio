(() => {
  "use strict";

  const M = Math;
  const N = Number;
  const D = document;
  const FONTS = {
    serif: "Cormorant Garamond,Georgia,serif",
    sans: "DM Sans,Avenir Next,sans-serif",
    condensed: "DIN Condensed,Arial Narrow,sans-serif",
  };
  const HDR = { "content-type": "application/json", accept: "application/json" };
  const on = (el, ev, fn) => el.addEventListener(ev, fn);
  const obs = (el, fn, o) => new MutationObserver(fn).observe(el, o);
  const cls = (el, k, v) => el.classList.toggle(k, v);
  const sa = (el, k, v) => el.setAttribute(k, v);
  const mk = (tag, text, ...kids) => {
    const el = D.createElement(tag);
    if (text) el.textContent = text;
    if (kids.length) el.append(...kids);
    return el;
  };
  const errMsg = (e) => {
    const c = e?.message || "";
    return c.includes("PAUSED") ? "Personalization paused."
      : c.includes("UNAVAILABLE") ? "Unavailable for this option."
      : c.includes("UNSAFE") ? "Text exceeds engraving area."
      : c.includes("EXPIRED") ? "Session expired. Reload."
      : "Service unavailable.";
  };

  function fmtCoords(lat, lng, fmt) {
    const a = M.abs;
    const fx = (v, n = 6) => v.toFixed(n);
    const lc = lat >= 0 ? "N" : "S";
    const gc = lng >= 0 ? "E" : "W";
    if (fmt[0] === "s") return `${lat > 0 ? "+" : ""}${fx(lat)}, ${lng > 0 ? "+" : ""}${fx(lng)}`;
    if (fmt === "compact") return `${fx(a(lat), 4)}${lc} ${fx(a(lng), 4)}${gc}`;
    if (fmt.length === 15) return `${fx(lat)}°, ${fx(lng)}°`;
    const pair = (fn) => `${fn(lat)} ${lc}, ${fn(lng)} ${gc}`;
    if (fmt[8] === "d") {
      return pair((v) => {
        let d = M.floor(a(v));
        let m = N(fx((a(v) - d) * 60, 3));
        if (m === 60) { d += 1; m = 0; }
        return `${d}° ${fx(m, 3)}′`;
      });
    }
    if (fmt[8] === "m") {
      return pair((v) => {
        const h = M.round(a(v) * 36e4);
        const r = h % 36e4;
        return `${M.floor(h / 36e4)}° ${M.floor(r / 6e3)}′ ${fx((r % 6e3) / 100, 2)}″`;
      });
    }
    return pair((v) => `${fx(a(v))}°`);
  }

  function buildDoc(slug, p, a, coords, label) {
    const { widthMm: aw, heightMm: ah, marginLeftMm: sx, marginTopMm: sy, marginRightMm: sr, marginBottomMm: sb } = a;
    const sw = aw - sx - sr;
    const sh = ah - sy - sb;
    const cx = sx + sw / 2;
    const cy = sy + sh / 2;
    const s = p.fontScale;
    const ff = p.fontFamily;
    const cf = ff === "serif" ? .49 : ff === "condensed" ? .43 : .53;
    const els = [];
    const warns = [];
    const push = (role, c, x, y, w, h, fs) => {
      els.push([c, `left:${(x / aw) * 100}%;top:${(y / ah) * 100}%;width:${(w / aw) * 100}%;height:${(h / ah) * 100}%;font-family:${FONTS[ff] || FONTS.serif};font-size:${M.max(10, (fs / ah) * 95)}cqh`]);
      if (x < sx - .001 || y < sy - .001 || x + w > sx + sw + .001 || y + h > sy + sh + .001) {
        warns.push(`${role} exceeds safe area.`);
      }
    };
    const add = (role, c, x, y, fs) => {
      const w = c.length * fs * cf + M.max(0, c.length - 1) * .04;
      const h = fs * 1.12;
      push(role, c, x - w / 2, y - h / 2, w, h, fs);
    };
    const pl = label || "Selected place";
    const req = (v, m) => { if (!v) warns.push(`Add ${m}.`); };
    let kx = cx;
    let ky = cy;
    let ks = 1.2;

    if (slug.endsWith("date")) {
      req(p.dateText, "a date");
      add("Date", p.dateText || "Add a date", cx, cy - 1.5, 1.05 * s);
      ky = cy + 1.15; ks = .92;
    } else if (slug.endsWith("names")) {
      req(p.primaryText, "names");
      add("Names", p.primaryText || "Add names", cx, cy - 1.4, 1.25 * s);
      ky = cy + 1.2; ks = .88;
    } else if (slug[2] === "m") {
      push("Icon", "⌖", cx - 11.9, cy - 1.075, 2.15, 2.15, 1.9);
      kx = cx + 1.1; ks = .92;
    } else if (slug[0] === "h") {
      push("Icon", "♥", cx - 11.8, cy - 1.1, 2.2, 2.2, 1.9);
      add("Place", pl, cx + 1.2, cy - 1.25, 1.02 * s);
      kx = cx + 1.2; ky = cy + 1.05; ks = .82;
    } else if (slug[0] === "l") {
      req(p.message, "a message");
      add("Place", pl, cx, cy - 1.75, .88 * s);
      add("Message", p.message || "Add a message", cx, cy, 1.08 * s);
      ky = cy + 1.85; ks = .72;
    }
    add("Coordinates", coords, kx, ky, ks * s);
    return { els, warns, fit: !warns.length };
  }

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
    const res = q("results");
    const mapBox = q("map");
    const mapImg = q("map-img");
    const latIn = q("latitude");
    const lngIn = q("longitude");
    const approveBtn = q("approve");
    const confirmIn = q("confirm");
    const proxy = ds.proxyPath || "/apps/coordinate-studio";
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

    async function api(path, payload) {
      const r = await fetch(`${proxy}/${path}`, { method: "POST", headers: HDR, body: JSON.stringify(payload) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok || !b.data) throw new Error(b.error?.code || "UNAVAILABLE");
      return b.data;
    }

    const tpl = () => root.querySelector('input[name="templateId"]:checked');
    const val = (n) => (root.querySelector(`[name="${n}"]`)?.value || "").trim();
    const setApprove = () => { approveBtn.disabled = !preview?.doc?.fit || !confirmIn.checked; };
    const getP = (templateId) => ({
      templateId,
      primaryText: val("primaryText"),
      secondaryText: "",
      dateText: val("dateText"),
      message: val("message"),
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

    function updateFields(slug) {
      qa("field").forEach((f) => {
        const k = f.dataset.csField[0];
        f.hidden = !(k === "p" ? slug.endsWith("names") : k === "d" ? slug.endsWith("date") : slug[0] === "l");
      });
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
      const formatted = fmtCoords(loc.latitude, loc.longitude, val("coordinateFormat") || "cardinal");
      const doc = buildDoc(t.dataset.slug, getP(t.value), product.engravingArea, formatted, loc.label);
      preview = { formatted, doc };

      eng.replaceChildren(...doc.els.map(([c, css]) => {
        const el = mk("span", c);
        sa(el, "data-cs-element", "");
        el.style.cssText = css;
        return el;
      }));
      cls(eng, "is-live", true);
      cls(eng, "is-overflow", !doc.fit);
      txt("validation", doc.warns.join(" "));
      q('next="3"').disabled = !doc.fit;
      setApprove();
      if (step === 3) updateSummary();
    }

    function refreshMap() {
      if (!loc) return;
      hide(false, "map-wrap");
      txt("map-coords", fmtCoords(loc.latitude, loc.longitude, "compact"));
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
        eng.style.cssText = `left:${o.leftPercent}%;top:${o.topPercent}%;width:${o.widthPercent}%;height:${o.heightPercent}%;transform:rotate(${o.rotateDeg}deg)`;
        txt("variant-name", variant.name);
        q("templates").replaceChildren(...templates.map((t, i) => {
          const inp = mk("input");
          inp.type = "radio";
          inp.name = "templateId";
          inp.value = t.id;
          inp.checked = !i;
          inp.dataset.slug = t.slug;
          inp.dataset.name = t.name;
          return mk("label", "", inp, mk("span", "", mk("strong", t.name), mk("small", t.description || "Engraving")));
        }));
        const first = tpl();
        if (first) updateFields(first.dataset.slug);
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
      if (e.target.name === "templateId") updateFields(e.target.dataset.slug);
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
            confirmation: { spelling: true, location: true, production: true },
          })).cart;
        }
        approveBtn.textContent = "Adding…";
        const sr = self.Shopify?.routes?.root || "/";
        const r = await fetch(`${sr}cart/add.js`, {
          method: "POST",
          headers: HDR,
          body: JSON.stringify({ items: [{ id: N(cart.variantId), quantity: 1, properties: cart.properties }] }),
        });
        if (!r.ok) throw new Error("CART");
        location.assign(`${sr}cart`);
      } catch (e) {
        txt(AM, e?.message === "CART" ? "Approved. Tap again to add to cart." : errMsg(e));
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
