(() => {
  "use strict";

  const by = (root, selector) => root.querySelector(selector);
  const all = (root, selector) => [...root.querySelectorAll(selector)];

  function friendlyError(code) {
    if (code === "STOREFRONT_PERSONALIZATION_PAUSED") {
      return "Personalization is temporarily paused by this store.";
    }
    if (code === "STOREFRONT_PRODUCT_UNAVAILABLE" || code === "STOREFRONT_VARIANT_UNAVAILABLE") {
      return "Personalization is not enabled for this product option.";
    }
    if (code === "STOREFRONT_DESIGN_UNSAFE") {
      return "This text does not fit the approved engraving area. Shorten it or choose a smaller text size.";
    }
    if (code === "STOREFRONT_SESSION_EXPIRED") return "This design session expired. Start again to keep your approval secure.";
    return "The design service is unavailable right now.";
  }

  function createPersonalizer(root) {
    const status = by(root, "[data-cs-status]");
    const workspace = by(root, "[data-cs-workspace]");
    const fallback = by(root, "[data-cs-fallback]");
    const retry = by(root, "[data-cs-retry]");
    const image = by(root, "[data-cs-product-image]");
    const imageStage = by(root, "[data-cs-image-stage]");
    const engraving = by(root, "[data-cs-engraving]");
    const search = by(root, "[data-cs-search]");
    const results = by(root, "[data-cs-results]");
    const latitudeInput = by(root, "[data-cs-latitude]");
    const longitudeInput = by(root, "[data-cs-longitude]");
    const templateHost = by(root, "[data-cs-templates]");
    const validation = by(root, "[data-cs-validation]");
    const approvalMessage = by(root, "[data-cs-approval-message]");
    const approveButton = by(root, "[data-cs-approve]");
    const cartButton = by(root, "[data-cs-cart]");
    const variantName = by(root, "[data-cs-variant-name]");
    const proxyPath = root.dataset.proxyPath || "/apps/coordinate-studio";
    let session = null;
    let product = null;
    let location = null;
    let latestPreview = null;
    let currentStep = 1;
    let previewTimer = 0;
    let requestSequence = 0;
    let cartPayload = null;

    async function api(path, payload) {
      const response = await fetch(`${proxyPath}/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.data) throw new Error(body.error?.code || "SHOPIFY_STOREFRONT_UNAVAILABLE");
      return body.data;
    }

    function showFailure(error) {
      status.hidden = true;
      workspace.hidden = true;
      fallback.hidden = false;
      const message = by(fallback, "strong");
      message.textContent = friendlyError(error instanceof Error ? error.message : "");
    }

    function setStep(step) {
      currentStep = step;
      all(root, "[data-cs-step]").forEach((panel) => {
        panel.hidden = Number(panel.dataset.csStep) !== step;
      });
      all(root, "[data-cs-step-indicator]").forEach((indicator) => {
        const value = Number(indicator.dataset.csStepIndicator);
        indicator.classList.toggle("is-current", value === step);
        indicator.classList.toggle("is-complete", value < step);
      });
      if (step === 3) updateSummary();
    }

    function selectedTemplate() {
      return by(root, 'input[name="templateId"]:checked');
    }

    function updateFieldVisibility(slug) {
      const visible = {
        primaryText: slug === "coordinates-with-names",
        dateText: slug === "coordinates-with-date",
        message: slug === "location-and-short-message",
      };
      all(root, "[data-cs-field]").forEach((field) => {
        field.hidden = !visible[field.dataset.csField];
      });
    }

    function designPayload() {
      const template = selectedTemplate();
      if (!session || !location || !template) return null;
      const value = (name) => by(root, `[name="${name}"]`)?.value || "";
      return {
        sessionId: session.id,
        sessionToken: session.accessToken,
        location: {
          latitude: location.latitude,
          longitude: location.longitude,
          coordinateFormat: value("coordinateFormat"),
          ...(location.providerId ? { placeProvider: "mapbox", placeProviderId: location.providerId } : {}),
          ...(location.label ? { placeLabel: location.label } : {}),
          ...(location.address ? { placeAddress: location.address } : {}),
        },
        personalization: {
          templateId: template.value,
          primaryText: value("primaryText"),
          secondaryText: "",
          dateText: value("dateText"),
          message: value("message"),
          fontFamily: value("fontFamily"),
          alignment: "center",
          fontScale: Number(value("fontScale")),
          letterSpacingMm: .04,
        },
      };
    }

    function renderDocument(data) {
      latestPreview = data;
      engraving.replaceChildren();
      const area = data.document.engravingArea;
      data.document.elements.forEach((item) => {
        const element = document.createElement("span");
        element.dataset.csElement = item.id;
        element.textContent = item.type === "icon"
          ? ({ heart: "♥", compass: "⌖", location: "⌾" }[item.content] || "•")
          : item.content;
        element.style.left = `${item.xMm / area.widthMm * 100}%`;
        element.style.top = `${item.yMm / area.heightMm * 100}%`;
        element.style.width = `${item.widthMm / area.widthMm * 100}%`;
        element.style.height = `${item.heightMm / area.heightMm * 100}%`;
        element.style.fontFamily = item.fontFamily === "serif" ? "Georgia, serif" : item.fontFamily === "condensed" ? "Arial Narrow, sans-serif" : "Arial, sans-serif";
        element.style.fontSize = `${Math.max(8, item.fontSizeMm / area.heightMm * 85)}%`;
        engraving.append(element);
      });
      validation.textContent = data.document.warnings.map((warning) => warning.message).join(" ");
      const review = by(root, '[data-cs-next="3"]');
      review.disabled = !data.document.fitsSafeArea;
      approveButton.disabled = !data.document.fitsSafeArea || !allConfirmed();
    }

    async function requestPreview() {
      const payload = designPayload();
      if (!payload) return;
      const sequence = ++requestSequence;
      validation.textContent = "Checking the production-safe layout…";
      try {
        const data = await api("preview", payload);
        if (sequence === requestSequence) renderDocument(data);
      } catch (error) {
        if (sequence === requestSequence) {
          latestPreview = null;
          validation.textContent = friendlyError(error instanceof Error ? error.message : "");
          by(root, '[data-cs-next="3"]').disabled = true;
        }
      }
    }

    function schedulePreview() {
      clearTimeout(previewTimer);
      previewTimer = window.setTimeout(requestPreview, 240);
    }

    function selectPlace(place) {
      location = place;
      latitudeInput.value = String(place.latitude);
      longitudeInput.value = String(place.longitude);
      results.hidden = true;
      by(root, '[data-cs-next="2"]').disabled = false;
      schedulePreview();
    }

    function renderSearchResults(places) {
      results.replaceChildren();
      if (!places.length) {
        const empty = document.createElement("p");
        empty.textContent = "No places matched. Try a more specific search or enter coordinates manually.";
        results.append(empty);
      }
      places.forEach((place) => {
        const button = document.createElement("button");
        button.type = "button";
        const strong = document.createElement("strong");
        strong.textContent = place.label;
        const small = document.createElement("small");
        small.textContent = place.address || `${place.latitude}, ${place.longitude}`;
        button.append(strong, small);
        button.addEventListener("click", () => selectPlace(place));
        results.append(button);
      });
      results.hidden = false;
    }

    function renderTemplates(templates) {
      templateHost.replaceChildren();
      templates.forEach((template, index) => {
        const label = document.createElement("label");
        const input = document.createElement("input");
        input.type = "radio";
        input.name = "templateId";
        input.value = template.id;
        input.checked = index === 0;
        input.dataset.slug = template.slug;
        const copy = document.createElement("span");
        const strong = document.createElement("strong");
        strong.textContent = template.name;
        const small = document.createElement("small");
        small.textContent = template.description || "Coordinate engraving layout";
        copy.append(strong, small);
        label.append(input, copy);
        templateHost.append(label);
      });
      const first = selectedTemplate();
      if (first) updateFieldVisibility(first.dataset.slug);
    }

    function applyProduct(data) {
      session = data.session;
      product = data.product;
      image.src = product.preview.imageUrl;
      image.alt = product.preview.altText;
      image.width = product.preview.widthPx;
      image.height = product.preview.heightPx;
      imageStage.style.aspectRatio = `${product.preview.widthPx} / ${product.preview.heightPx}`;
      const overlay = product.preview.transform.overlay;
      engraving.style.left = `${overlay.leftPercent}%`;
      engraving.style.top = `${overlay.topPercent}%`;
      engraving.style.width = `${overlay.widthPercent}%`;
      engraving.style.height = `${overlay.heightPercent}%`;
      engraving.style.transform = `rotate(${overlay.rotateDeg}deg)`;
      variantName.textContent = product.variant.name;
      renderTemplates(product.templates);
      status.hidden = true;
      fallback.hidden = true;
      workspace.hidden = false;
      setStep(1);
    }

    async function start() {
      status.hidden = false;
      workspace.hidden = true;
      fallback.hidden = true;
      cartPayload = null;
      cartButton.hidden = true;
      location = null;
      latestPreview = null;
      try {
        applyProduct(await api("session", {
          productId: root.dataset.productId,
          variantId: root.dataset.variantId,
        }));
      } catch (error) {
        showFailure(error);
      }
    }

    function updateManualLocation() {
      const latitude = Number(latitudeInput.value);
      const longitude = Number(longitudeInput.value);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return;
      location = { latitude, longitude, label: "Selected coordinates", address: null };
      by(root, '[data-cs-next="2"]').disabled = false;
      schedulePreview();
    }

    function allConfirmed() {
      return all(root, "[data-cs-confirm]").every((input) => input.checked);
    }

    function updateSummary() {
      by(root, "[data-cs-summary-place]").textContent = location?.label || "Selected coordinates";
      by(root, "[data-cs-summary-coordinates]").textContent = latestPreview?.formattedCoordinates || "Preview required";
      by(root, "[data-cs-summary-template]").textContent = selectedTemplate()?.nextElementSibling?.querySelector("strong")?.textContent || "—";
      approveButton.disabled = !latestPreview?.document?.fitsSafeArea || !allConfirmed();
    }

    search.addEventListener("submit", async (event) => {
      event.preventDefault();
      const query = new FormData(search).get("query");
      if (!session || typeof query !== "string" || query.trim().length < 3) return;
      results.hidden = false;
      results.textContent = "Searching places…";
      try {
        renderSearchResults(await api("places", {
          sessionId: session.id,
          sessionToken: session.accessToken,
          query: query.trim(),
        }));
      } catch (error) {
        results.textContent = friendlyError(error instanceof Error ? error.message : "");
      }
    });

    [latitudeInput, longitudeInput].forEach((input) => input.addEventListener("input", updateManualLocation));
    root.addEventListener("input", (event) => {
      if (event.target.matches("[data-cs-confirm]")) {
        approveButton.disabled = !latestPreview?.document?.fitsSafeArea || !allConfirmed();
      } else if (currentStep === 2) schedulePreview();
    });
    root.addEventListener("change", (event) => {
      if (event.target.matches('input[name="templateId"]')) updateFieldVisibility(event.target.dataset.slug);
      if (currentStep === 2) schedulePreview();
    });
    all(root, "[data-cs-next]").forEach((button) => button.addEventListener("click", () => setStep(Number(button.dataset.csNext))));
    all(root, "[data-cs-back]").forEach((button) => button.addEventListener("click", () => setStep(Number(button.dataset.csBack))));
    retry.addEventListener("click", start);

    approveButton.addEventListener("click", async () => {
      const payload = designPayload();
      if (!payload || !allConfirmed()) return;
      approveButton.disabled = true;
      approvalMessage.textContent = "Freezing the approved design…";
      try {
        const data = await api("approve", {
          ...payload,
          confirmation: { spelling: true, location: true, production: true },
        });
        cartPayload = data.cart;
        approvalMessage.textContent = "Design approved. Shopify will keep the product, price, and checkout authoritative.";
        cartButton.hidden = false;
        cartButton.focus();
      } catch (error) {
        approvalMessage.textContent = friendlyError(error instanceof Error ? error.message : "");
        approveButton.disabled = false;
      }
    });

    cartButton.addEventListener("click", async () => {
      if (!cartPayload) return;
      cartButton.disabled = true;
      cartButton.textContent = "Adding to cart…";
      try {
        const response = await fetch(`${window.Shopify?.routes?.root || "/"}cart/add.js`, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            items: [{
              id: Number(cartPayload.variantId),
              quantity: 1,
              properties: cartPayload.properties,
            }],
          }),
        });
        if (!response.ok) throw new Error("CART_ADD_FAILED");
        window.location.assign(`${window.Shopify?.routes?.root || "/"}cart`);
      } catch {
        approvalMessage.textContent = "Shopify could not add this item. Your approved design is safe; try adding it again.";
        cartButton.disabled = false;
        cartButton.textContent = "Add personalized item to cart";
      }
    });

    document.addEventListener("change", (event) => {
      const control = event.target.closest('form[action*="/cart/add"] [name="id"]');
      if (!control || !control.value || control.value === root.dataset.variantId) return;
      root.dataset.variantId = control.value;
      void start();
    });

    void start();
  }

  document.querySelectorAll("[data-coordinate-studio]").forEach(createPersonalizer);
})();
