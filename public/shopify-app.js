(() => {
  "use strict";

  const root = document.querySelector("[data-shopify-app]");
  const loading = document.querySelector('[data-state="loading"]');
  const errorState = document.querySelector('[data-state="error"]');
  const ready = document.querySelector('[data-state="ready"]');
  const retry = document.querySelector("[data-retry]");
  const errorMessage = document.querySelector("[data-error-message]");
  const studioStatus = document.querySelector("[data-studio-status]");
  const studioMessage = document.querySelector("[data-studio-message]");
  const sourceGrid = document.querySelector("[data-source-products]");
  const searchForm = document.querySelector("[data-product-search]");
  const importBar = document.querySelector("[data-import-bar]");
  const importButton = document.querySelector("[data-import-selected]");
  const selectionCount = document.querySelector("[data-selection-count]");
  const calibrationWorkspace = document.querySelector("[data-calibration-workspace]");
  const billingPlan = document.querySelector("[data-billing-plan]");
  const billingStatus = document.querySelector("[data-billing-status]");
  const billingUsage = document.querySelector("[data-billing-usage]");
  const billingOverage = document.querySelector("[data-billing-overage]");
  const billingMessage = document.querySelector("[data-billing-message]");
  const pricingLink = document.querySelector("[data-pricing-link]");
  const syncBillingButton = document.querySelector("[data-sync-billing]");
  const availabilityStatus = document.querySelector("[data-availability-status]");
  const availabilityMessage = document.querySelector("[data-availability-message]");
  const toggleAvailabilityButton = document.querySelector("[data-toggle-availability]");

  if (
    !root || !loading || !errorState || !ready || !retry || !errorMessage
    || !studioStatus || !studioMessage || !sourceGrid || !searchForm
    || !importBar || !importButton || !selectionCount || !calibrationWorkspace
  ) return;

  const selectedProducts = new Set();
  let embeddedContext = null;
  let storefrontAvailability = null;

  function showState(state) {
    loading.hidden = state !== "loading";
    errorState.hidden = state !== "error";
    ready.hidden = state !== "ready";
  }

  if (root.dataset.embeddedLaunch !== "true") {
    errorMessage.textContent = "Open Coordinate Studio from Shopify Admin. Shopify verifies the store and merchant before this workspace can load.";
    retry.textContent = "Open Shopify Admin";
    retry.addEventListener("click", () => {
      globalThis.location.assign("https://admin.shopify.com");
    });
    showState("error");
    return;
  }

  function setText(selector, value) {
    document.querySelectorAll(selector).forEach((element) => {
      element.textContent = value ?? "";
    });
  }

  function friendlyError(code) {
    if (
      code === "SHOPIFY_SESSION_TOKEN_MISSING"
      || code === "SHOPIFY_SESSION_TOKEN_INVALID"
      || code === "SHOPIFY_SESSION_TOKEN_EXPIRED"
      || code === "SHOPIFY_EMBEDDED_AUTH_REQUIRED"
    ) {
      return "Shopify could not verify this admin session. Reload the app from Shopify Admin and try again.";
    }
    if (
      code === "SHOPIFY_EMBEDDED_ACCESS_DENIED"
      || code === "SHOPIFY_TENANT_UNAVAILABLE"
      || code === "SHOPIFY_EMBEDDED_MEMBERSHIP_REQUIRED"
    ) {
      return "This store workspace is currently unavailable. A store owner can review access with Coordinate Studio support.";
    }
    if (code === "SHOPIFY_REQUIRED_SCOPE_MISSING") {
      return "The app needs its current product-read permission. Review the app permissions in Shopify Admin, then retry.";
    }
    if (code === "SHOPIFY_APP_PRICING_NOT_CONFIGURED") {
      return "Shopify plan verification is not configured for this environment yet. Product setup remains available while launch billing is completed.";
    }
    if (code === "SHOPIFY_PLAN_HANDLE_UNRECOGNIZED") {
      return "Shopify returned a plan that is not mapped to a Coordinate Studio tier. Access remains unchanged until support reviews the plan configuration.";
    }
    if (code.startsWith("SHOPIFY_PARTNER_API_") || code === "SHOPIFY_BILLING_SYNC_FAILED") {
      return "Shopify could not verify the current plan. No billing or entitlement change was applied; try refreshing in a moment.";
    }
    if (code === "SHOPIFY_APP_BRIDGE_UNAVAILABLE") {
      return "Shopify could not initialize the secure app session. Reload Coordinate Studio from Shopify Admin and try again.";
    }
    if (code === "STOREFRONT_CALIBRATION_CONFLICT") {
      return "This calibration changed in another session. The latest version has been reloaded for review.";
    }
    if (code === "STOREFRONT_CALIBRATION_INCOMPLETE") {
      return "Choose a material, physical engraving area, template, and bounded preview before approval.";
    }
    if (code === "STOREFRONT_PUBLICATION_NOT_READY") {
      return "Every active variant must pass the readiness checks before publication.";
    }
    return "Coordinate Studio could not complete that request. Nothing was published. Try again in a moment.";
  }

  function showStudioMessage(message, isError = false) {
    studioMessage.hidden = false;
    studioMessage.textContent = message;
    studioMessage.classList.toggle("is-error", isError);
  }

  function clearStudioMessage() {
    studioMessage.hidden = true;
    studioMessage.textContent = "";
    studioMessage.classList.remove("is-error");
  }

  async function bridge() {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if (globalThis.shopify?.idToken) return globalThis.shopify;
      await new Promise((resolve) => globalThis.setTimeout(resolve, 50));
    }
    throw new Error("SHOPIFY_APP_BRIDGE_UNAVAILABLE");
  }

  async function authorizedFetch(path, init = {}) {
    const shopify = await bridge();
    const token = await shopify.idToken();
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${token}`);
    return fetch(path, {
      ...init,
      headers,
      cache: "no-store",
      credentials: "same-origin",
    });
  }

  async function jsonRequest(path, init = {}) {
    const response = await authorizedFetch(path, init);
    const payload = await response.json();
    if (!response.ok || !payload.data) {
      throw new Error(payload.error?.code ?? "SHOPIFY_STUDIO_REQUEST_FAILED");
    }
    return payload.data;
  }

  function renderReady(data) {
    setText("[data-security-label]", "Verified through Shopify");
    setText("[data-shop-name]", data.shop.name);
    setText("[data-shop-domain]", data.shop.domain);
    setText("[data-tenant-name]", data.actor.tenantName);
    setText("[data-actor-role]", data.actor.role.replaceAll("_", " ").toLowerCase());
    setText("[data-scopes]", data.connection.scopes.join(", "));
    setText("[data-api-version]", data.connection.apiVersion);
    setText("[data-connection-status]", data.connection.status.toLowerCase());
    document.querySelectorAll("[data-theme-editor-link]").forEach((link) => {
      link.href = data.storefront.themeEditorUrl;
    });
    showState("ready");
  }

  function renderBilling(data) {
    if (!billingPlan || !billingStatus || !billingUsage || !billingOverage || !billingMessage || !pricingLink) return;
    const subscription = data.subscription;
    const planLabel = subscription?.planLabel || (subscription?.status === "SYNC_ERROR" ? "Verification issue" : "No active plan");
    billingPlan.textContent = planLabel;
    billingStatus.textContent = subscription
      ? `${subscription.status.replaceAll("_", " ").toLowerCase()}${subscription.cancelAtEndOfCycle ? " · ends after this cycle" : ""}`
      : "not verified yet";
    billingUsage.textContent = `${data.usage.quantity} of ${data.usage.included} included`;
    billingOverage.textContent = data.usage.projectedOverageUnits > 0
      ? `${data.usage.projectedOverageUnits} projected overage units`
      : `${data.usage.eventCount} committed export event${data.usage.eventCount === 1 ? "" : "s"}`;
    billingMessage.textContent = data.configured
      ? "Plan authority comes from Shopify’s Partner API. Redirect parameters and browser labels never grant access."
      : "Plan synchronization is staged but the Partner API client is not configured in this environment.";
    if (data.pricingUrl) {
      pricingLink.href = data.pricingUrl;
      pricingLink.hidden = false;
    } else {
      pricingLink.hidden = true;
    }
  }

  async function loadBilling(forceSync = false) {
    if (!embeddedContext) return;
    if (syncBillingButton) {
      syncBillingButton.disabled = true;
      syncBillingButton.textContent = forceSync ? "Verifying with Shopify…" : "Loading plan…";
    }
    try {
      const data = await jsonRequest("/api/v1/shopify/billing", {
        method: forceSync ? "POST" : "GET",
      });
      renderBilling(data);
    } catch (caught) {
      const message = friendlyError(caught instanceof Error ? caught.message : "");
      if (billingMessage) billingMessage.textContent = message;
    } finally {
      if (syncBillingButton) {
        syncBillingButton.disabled = false;
        syncBillingButton.textContent = "Refresh verified plan";
      }
    }
  }

  function renderAvailability(data) {
    storefrontAvailability = data;
    if (!availabilityStatus || !availabilityMessage || !toggleAvailabilityButton) return;
    availabilityStatus.textContent = data.enabled ? "Accepting personalized designs" : "Personalization paused";
    availabilityStatus.classList.toggle("is-paused", !data.enabled);
    availabilityMessage.textContent = data.enabled
      ? "Customers can open the designer on published products. Pause instantly if production capacity or support coverage is unavailable."
      : "The ordinary Shopify product page and cart remain available. New Coordinate Studio design sessions are blocked until you resume.";
    toggleAvailabilityButton.textContent = data.enabled ? "Pause personalization" : "Resume personalization";
    toggleAvailabilityButton.disabled = false;
  }

  async function loadAvailability() {
    if (!embeddedContext) return;
    try {
      renderAvailability(await jsonRequest("/api/v1/storefront/availability"));
    } catch (caught) {
      if (availabilityMessage) availabilityMessage.textContent = friendlyError(caught instanceof Error ? caught.message : "");
      if (toggleAvailabilityButton) toggleAvailabilityButton.disabled = true;
    }
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function updateSelectionCount() {
    selectionCount.textContent = `${selectedProducts.size} selected`;
    importButton.disabled = selectedProducts.size === 0;
  }

  function renderSourceProducts(products, importedIds) {
    sourceGrid.replaceChildren();
    if (products.length === 0) {
      sourceGrid.append(element("p", "shopify-studio-empty", "No Shopify products match this search."));
      importBar.hidden = true;
      return;
    }
    importBar.hidden = false;
    for (const product of products) {
      const card = element("label", "shopify-source-card");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selectedProducts.has(product.id);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) selectedProducts.add(product.id);
        else selectedProducts.delete(product.id);
        card.classList.toggle("is-selected", checkbox.checked);
        updateSelectionCount();
      });
      card.classList.toggle("is-selected", checkbox.checked);
      card.append(checkbox);

      const imageFrame = element("span", "shopify-source-image");
      if (product.images[0]) {
        const image = document.createElement("img");
        image.src = product.images[0].url;
        image.alt = product.images[0].altText || product.title;
        image.loading = "lazy";
        imageFrame.append(image);
      } else {
        imageFrame.append(element("span", "shopify-image-placeholder", "No image"));
      }
      if (importedIds.has(product.id)) {
        imageFrame.append(element("em", "", "Imported"));
      }
      card.append(imageFrame);

      const copy = element("span", "shopify-source-copy");
      copy.append(
        element("small", "", `${product.vendor || "Shopify product"} · ${product.status.toLowerCase()}`),
        element("strong", "", product.title),
        element("span", "", `${product.variants.length} ${product.variants.length === 1 ? "variant" : "variants"}`),
      );
      card.append(copy);
      sourceGrid.append(card);
    }
    updateSelectionCount();
  }

  function inputField(labelText, name, value, options = {}) {
    const label = element("label", "shopify-field");
    label.append(element("span", "", labelText));
    const input = document.createElement("input");
    input.name = name;
    input.type = options.type || "number";
    input.value = String(value);
    if (options.min !== undefined) input.min = String(options.min);
    if (options.max !== undefined) input.max = String(options.max);
    if (options.step !== undefined) input.step = String(options.step);
    label.append(input);
    return label;
  }

  function selectField(labelText, name, choices, selectedValue) {
    const label = element("label", "shopify-field");
    label.append(element("span", "", labelText));
    const select = document.createElement("select");
    select.name = name;
    for (const choice of choices) {
      const option = document.createElement("option");
      option.value = choice.value;
      option.textContent = choice.label;
      option.selected = choice.value === selectedValue;
      select.append(option);
    }
    label.append(select);
    return label;
  }

  function renderVariantCalibration(product, variant, workspace) {
    const profile = variant.profile;
    const asset = variant.mediaAssets.find((item) => item.id === profile?.storefrontMediaAssetId)
      || variant.mediaAssets[0];
    const card = element("article", "shopify-calibration-card");
    const header = element("header");
    const heading = element("div");
    heading.append(
      element("small", "", variant.sku),
      element("h4", "", variant.name),
      element("p", "", [variant.color, variant.size].filter(Boolean).join(" · ") || "Default variant"),
    );
    header.append(heading, element(
      "span",
      variant.approved ? "shopify-calibration-state is-ready" : "shopify-calibration-state",
      variant.approved ? "Approved render" : "Calibration required",
    ));
    card.append(header);

    if (!profile || !asset) {
      card.append(element("p", "shopify-calibration-blocked", "The immutable source image is not ready. Retry the product import."));
      return card;
    }

    const transform = profile.transform || {
      schemaVersion: 1,
      imageFit: "contain",
      overlay: { leftPercent: 20, topPercent: 42, widthPercent: 60, heightPercent: 16, rotateDeg: 0 },
    };
    const area = variant.engravingArea || {
      name: "Primary",
      widthMm: 40,
      heightMm: 15,
      marginTopMm: 1,
      marginRightMm: 1,
      marginBottomMm: 1,
      marginLeftMm: 1,
    };
    const body = element("div", "shopify-calibration-body");
    const preview = element("section", "shopify-calibration-preview");
    const stage = element("div", "shopify-calibration-stage");
    stage.style.aspectRatio = asset.widthPx && asset.heightPx ? `${asset.widthPx} / ${asset.heightPx}` : "4 / 3";
    const image = document.createElement("img");
    image.src = asset.imageUrl;
    image.alt = asset.altText || variant.name;
    image.className = `is-${transform.imageFit}`;
    const registration = element("div", "shopify-registration");
    registration.append(element("span", "", "40.6694° N · 73.9624° W"));
    stage.append(image, registration);
    preview.append(stage, element("small", "", `Immutable Shopify render v${asset.version} · ${asset.checksum.slice(0, 12)}…`));

    const form = element("form", "shopify-calibration-form");
    form.append(
      selectField(
        "Source image",
        "storefrontMediaAssetId",
        variant.mediaAssets.map((item) => ({ value: item.id, label: `Immutable render v${item.version}` })),
        asset.id,
      ),
      selectField(
        "Physical material",
        "materialId",
        [{ value: "", label: "Choose material" }, ...workspace.materials.map((item) => ({ value: item.id, label: item.name }))],
        variant.materialId || "",
      ),
    );
    const geometry = element("fieldset", "shopify-geometry-fields");
    geometry.append(element("legend", "", "Physical engraving area"));
    for (const [label, name, value] of [
      ["Width (mm)", "widthMm", area.widthMm],
      ["Height (mm)", "heightMm", area.heightMm],
      ["Top margin", "marginTopMm", area.marginTopMm],
      ["Right margin", "marginRightMm", area.marginRightMm],
      ["Bottom margin", "marginBottomMm", area.marginBottomMm],
      ["Left margin", "marginLeftMm", area.marginLeftMm],
    ]) {
      geometry.append(inputField(label, name, value, { min: name.includes("margin") ? 0 : 0.1, max: 1000, step: 0.1 }));
    }
    form.append(geometry);

    const registrationFields = element("fieldset", "shopify-registration-fields");
    registrationFields.append(element("legend", "", "Preview registration"));
    for (const [label, name, value, min, max] of [
      ["Left", "leftPercent", transform.overlay.leftPercent, 0, 100],
      ["Top", "topPercent", transform.overlay.topPercent, 0, 100],
      ["Width", "widthPercent", transform.overlay.widthPercent, 1, 100],
      ["Height", "heightPercent", transform.overlay.heightPercent, 1, 100],
      ["Rotation", "rotateDeg", transform.overlay.rotateDeg, -30, 30],
    ]) {
      registrationFields.append(inputField(label, name, value, { type: "range", min, max, step: 0.1 }));
    }
    form.append(registrationFields);

    const templates = element("fieldset", "shopify-template-fields");
    templates.append(element("legend", "", "Allowed templates"));
    for (const template of workspace.templates) {
      const label = element("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.name = "templateId";
      checkbox.value = template.id;
      checkbox.checked = product.templateIds.includes(template.id);
      label.append(checkbox, element("span", "", template.name));
      templates.append(label);
    }
    form.append(templates);

    const noteLabel = element("label", "shopify-field shopify-notes");
    noteLabel.append(element("span", "", "Calibration notes"));
    const notes = document.createElement("textarea");
    notes.name = "calibrationNotes";
    notes.maxLength = 500;
    notes.value = profile.calibrationNotes || "";
    notes.placeholder = "Record the physical alignment reference used for approval.";
    noteLabel.append(notes);
    form.append(noteLabel);

    const actionRow = element("div", "shopify-calibration-actions");
    const saveButton = element("button", "shopify-button", "Save calibration");
    saveButton.type = "submit";
    const approveButton = element("button", "shopify-button is-secondary", "Approve render");
    approveButton.type = "button";
    approveButton.disabled = profile.status !== "DRAFT" || !profile.transform;
    actionRow.append(saveButton, approveButton);
    form.append(actionRow);
    body.append(preview, form);
    card.append(body);

    let dirty = false;
    function updateRegistration() {
      const values = new FormData(form);
      const left = Number(values.get("leftPercent"));
      const top = Number(values.get("topPercent"));
      const width = Number(values.get("widthPercent"));
      const height = Number(values.get("heightPercent"));
      const rotate = Number(values.get("rotateDeg"));
      registration.style.left = `${left}%`;
      registration.style.top = `${top}%`;
      registration.style.width = `${width}%`;
      registration.style.height = `${height}%`;
      registration.style.transform = `rotate(${rotate}deg)`;
    }
    updateRegistration();
    form.addEventListener("input", () => {
      dirty = true;
      approveButton.disabled = true;
      updateRegistration();
    });
    form.addEventListener("change", (event) => {
      const target = event.target;
      if (target instanceof HTMLSelectElement && target.name === "storefrontMediaAssetId") {
        const selected = variant.mediaAssets.find((item) => item.id === target.value);
        if (selected) {
          image.src = selected.imageUrl;
          image.alt = selected.altText || variant.name;
        }
      }
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearStudioMessage();
      saveButton.disabled = true;
      saveButton.textContent = "Saving…";
      try {
        const values = new FormData(form);
        const templateIds = values.getAll("templateId").map(String);
        const selectedAsset = String(values.get("storefrontMediaAssetId") || "");
        await jsonRequest(`/api/v1/storefront/render-profiles/${variant.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            profileId: profile.id,
            expectedUpdatedAt: profile.updatedAt,
            storefrontMediaAssetId: selectedAsset,
            materialId: String(values.get("materialId") || ""),
            templateIds,
            engravingArea: {
              name: area.name,
              widthMm: Number(values.get("widthMm")),
              heightMm: Number(values.get("heightMm")),
              marginTopMm: Number(values.get("marginTopMm")),
              marginRightMm: Number(values.get("marginRightMm")),
              marginBottomMm: Number(values.get("marginBottomMm")),
              marginLeftMm: Number(values.get("marginLeftMm")),
            },
            transform: {
              schemaVersion: 1,
              imageFit: "contain",
              overlay: {
                leftPercent: Number(values.get("leftPercent")),
                topPercent: Number(values.get("topPercent")),
                widthPercent: Number(values.get("widthPercent")),
                heightPercent: Number(values.get("heightPercent")),
                rotateDeg: Number(values.get("rotateDeg")),
              },
            },
            calibrationNotes: String(values.get("calibrationNotes") || "").trim() || null,
          }),
        });
        dirty = false;
        showStudioMessage(`${variant.name} calibration saved as a reviewable draft.`);
        await loadStudio();
      } catch (caught) {
        showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
      } finally {
        saveButton.disabled = false;
        saveButton.textContent = "Save calibration";
      }
    });
    approveButton.addEventListener("click", async () => {
      if (dirty) return;
      clearStudioMessage();
      approveButton.disabled = true;
      approveButton.textContent = "Approving…";
      try {
        await jsonRequest(`/api/v1/storefront/render-profiles/${variant.id}/approve`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            profileId: profile.id,
            expectedUpdatedAt: profile.updatedAt,
          }),
        });
        showStudioMessage(`${variant.name} render profile approved.`);
        await loadStudio();
      } catch (caught) {
        showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
      } finally {
        approveButton.textContent = "Approve render";
      }
    });
    return card;
  }

  function renderCalibrationWorkspace(workspace) {
    calibrationWorkspace.replaceChildren();
    if (workspace.products.length === 0) {
      calibrationWorkspace.append(element("p", "shopify-studio-empty", "Import a Shopify product to open the calibration bench."));
      return;
    }
    for (const product of workspace.products) {
      const section = element("section", "shopify-calibration-product");
      const header = element("header");
      const heading = element("div");
      heading.append(
        element("small", "", `${product.status.toLowerCase()} · synced ${new Date(product.lastSyncedAt).toLocaleDateString()}`),
        element("h3", "", product.name),
      );
      const publish = element(
        "button",
        product.status === "ACTIVE" ? "shopify-button is-secondary" : "shopify-button",
        product.status === "ACTIVE" ? "Unpublish" : "Publish product",
      );
      publish.type = "button";
      publish.disabled = product.status !== "ACTIVE" && !product.readiness.ready;
      publish.addEventListener("click", async () => {
        publish.disabled = true;
        try {
          await jsonRequest(`/api/v1/storefront/products/${product.id}/publication`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: product.status === "ACTIVE" ? "unpublish" : "publish" }),
          });
          showStudioMessage(product.status === "ACTIVE"
            ? `${product.name} unpublished. Existing approved snapshots remain unchanged.`
            : `${product.name} published to the Coordinate Studio catalog.`);
          await loadStudio();
        } catch (caught) {
          showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
          publish.disabled = false;
        }
      });
      header.append(heading, publish);
      section.append(header);
      const gates = element("div", "shopify-readiness-gates");
      for (const gate of product.readiness.gates) {
        gates.append(element("span", gate.ready ? "is-ready" : "", `${gate.ready ? "✓" : "·"} ${gate.label}`));
      }
      section.append(gates);
      const variants = element("div", "shopify-calibration-list");
      for (const variant of product.variants) {
        variants.append(renderVariantCalibration(product, variant, workspace));
      }
      section.append(variants);
      calibrationWorkspace.append(section);
    }
  }

  async function loadStudio(query = "", options = {}) {
    if (!embeddedContext) return;
    studioStatus.textContent = "Loading product studio…";
    try {
      const params = new URLSearchParams({ connectionId: embeddedContext.connection.id });
      if (query.trim()) params.set("search", query.trim());
      const [catalog, calibration] = await Promise.all([
        jsonRequest(`/api/v1/storefront/products?${params}`),
        jsonRequest("/api/v1/storefront/calibration"),
      ]);
      if (studioMessage.classList.contains("is-error") && !options.preserveMessage) {
        clearStudioMessage();
      }
      const importedIds = new Set(calibration.products.map((product) => product.externalProductId));
      renderSourceProducts(catalog.products, importedIds);
      renderCalibrationWorkspace(calibration);
      studioStatus.textContent = `${calibration.products.length} imported · ${calibration.products.filter((product) => product.readiness.ready).length} ready`;
    } catch (caught) {
      studioStatus.textContent = "Setup needs attention";
      showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
    }
  }

  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = new FormData(searchForm);
    void loadStudio(String(values.get("query") || ""));
  });

  importButton.addEventListener("click", async () => {
    if (!embeddedContext || selectedProducts.size === 0) return;
    clearStudioMessage();
    importButton.disabled = true;
    importButton.textContent = "Importing immutable source assets…";
    try {
      const result = await jsonRequest("/api/v1/storefront/imports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          connectionId: embeddedContext.connection.id,
          productIds: [...selectedProducts],
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      selectedProducts.clear();
      const importedCopy = `${result.importedCount} product${result.importedCount === 1 ? "" : "s"} imported as calibration drafts`;
      const failedCopy = result.failedCount
        ? `; ${result.failedCount} ${result.failedCount === 1 ? "product needs" : "products need"} attention`
        : "";
      showStudioMessage(`${importedCopy}${failedCopy}.`, result.failedCount > 0);
      await loadStudio("", { preserveMessage: true });
    } catch (caught) {
      showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
    } finally {
      importButton.textContent = "Import selected products";
      updateSelectionCount();
    }
  });

  async function bootstrap() {
    showState("loading");
    try {
      if (root.dataset.configured !== "true") {
        throw new Error("SHOPIFY_EMBEDDED_NOT_CONFIGURED");
      }
      const shopify = await bridge();
      const token = await shopify.idToken();
      const response = await fetch("/api/v1/shopify/session/bootstrap", {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        cache: "no-store",
        credentials: "same-origin",
        body: "{}",
      });
      const payload = await response.json();
      if (!response.ok || !payload.data) {
        throw new Error(payload.error?.code ?? "SHOPIFY_EMBEDDED_BOOTSTRAP_FAILED");
      }
      embeddedContext = payload.data;
      renderReady(payload.data);
      const returnedFromPlanSelection = new URLSearchParams(globalThis.location.search).has("plan_handle");
      await Promise.all([
        loadStudio(),
        loadBilling(returnedFromPlanSelection),
        loadAvailability(),
      ]);
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "SHOPIFY_EMBEDDED_BOOTSTRAP_FAILED";
      root.dataset.bootstrapError = code;
      console.error("coordinate_studio.bootstrap_failed", code);
      errorMessage.textContent = friendlyError(code);
      showState("error");
    }
  }

  retry.addEventListener("click", () => {
    void bootstrap();
  });

  syncBillingButton?.addEventListener("click", () => {
    void loadBilling(true);
  });

  toggleAvailabilityButton?.addEventListener("click", async () => {
    if (!storefrontAvailability || !toggleAvailabilityButton) return;
    toggleAvailabilityButton.disabled = true;
    const nextEnabled = !storefrontAvailability.enabled;
    toggleAvailabilityButton.textContent = nextEnabled ? "Resuming…" : "Pausing…";
    try {
      renderAvailability(await jsonRequest("/api/v1/storefront/availability", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled }),
      }));
    } catch (caught) {
      if (availabilityMessage) availabilityMessage.textContent = friendlyError(caught instanceof Error ? caught.message : "");
      toggleAvailabilityButton.disabled = false;
      toggleAvailabilityButton.textContent = storefrontAvailability.enabled ? "Pause personalization" : "Resume personalization";
    }
  });

  void bootstrap();
})();
