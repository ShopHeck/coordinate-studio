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
  const billingProducts = document.querySelector("[data-billing-products]");
  const billingProductsRemaining = document.querySelector("[data-billing-products-remaining]");
  const billingUsage = document.querySelector("[data-billing-usage]");
  const billingOverage = document.querySelector("[data-billing-overage]");
  const billingMessage = document.querySelector("[data-billing-message]");
  const pricingLink = document.querySelector("[data-pricing-link]");
  const syncBillingButton = document.querySelector("[data-sync-billing]");
  const availabilityStatus = document.querySelector("[data-availability-status]");
  const availabilityMessage = document.querySelector("[data-availability-message]");
  const toggleAvailabilityButton = document.querySelector("[data-toggle-availability]");
  const feeStatus = document.querySelector("[data-fee-status]");
  const feeMessage = document.querySelector("[data-fee-message]");
  const chooseFeeButton = document.querySelector("[data-choose-fee]");
  const clearFeeButton = document.querySelector("[data-clear-fee]");
  const templatesMessage = document.querySelector("[data-templates-message]");
  const templateList = document.querySelector("[data-template-list]");
  const templateCreateForm = document.querySelector("[data-template-create]");
  const templateLayoutSelect = document.querySelector("[data-template-layouts]");
  const productionCount = document.querySelector("[data-production-count]");
  const productionMessage = document.querySelector("[data-production-message]");
  const productionList = document.querySelector("[data-production-list]");
  const refreshProductionButton = document.querySelector("[data-refresh-production]");
  const batchPrepareButton = document.querySelector("[data-batch-prepare-export]");
  const batchDownloadButton = document.querySelector("[data-batch-download-svgs]");

  if (
    !root || !loading || !errorState || !ready || !retry || !errorMessage
    || !studioStatus || !studioMessage || !sourceGrid || !searchForm
    || !importBar || !importButton || !selectionCount || !calibrationWorkspace
  ) return;

  const selectedProducts = new Set();
  let embeddedContext = null;
  let latestProductionJobs = [];
  let storefrontAvailability = null;
  let workspaceInitialized = false;
  let onboardingRequest = 0;

  async function loadOnboarding() {
    if (!workspaceInitialized) return;
    const summary = document.querySelector("[data-onboarding-summary]");
    const list = document.querySelector("[data-onboarding-steps]");
    if (!summary || !list) return;
    const revision = ++onboardingRequest;
    try {
      const data = await jsonRequest("/api/v1/shopify/onboarding");
      if (revision !== onboardingRequest) return;
      list.replaceChildren();
      const labels = { complete: "Complete", action_required: "To do", blocked: "Not ready", unverified: "Manual check" };
      const next = data.steps.find((step) => step.id === data.nextStepId);
      summary.textContent = `${data.completedCount} of ${data.totalCount} steps verified.${next ? ` Next: ${next.title}.` : ""}`;
      data.steps.forEach((step, index) => {
        const row = element("li", step.status === "complete" ? "is-complete" : step.id === data.nextStepId ? "is-current" : "");
        const marker = element("span", "", step.status === "complete" ? "✓" : String(index + 1));
        marker.setAttribute("aria-hidden", "true");
        const detail = element("div");
        detail.append(element("small", "", labels[step.status] || "Unverified"), element("strong", "", step.title), element("p", "", step.detail));
        if (step.status !== "complete") {
          const link = element("a", "shopify-theme-link", step.actionLabel);
          link.href = step.href;
          if (step.href.startsWith("/")) { link.target = "_blank"; link.rel = "noopener"; }
          detail.append(link);
        }
        row.append(marker, detail);
        list.append(row);
      });
    } catch {
      if (revision !== onboardingRequest) return;
      list.replaceChildren();
      summary.textContent = "Setup progress is unavailable. Use the setup guide or reload the app to retry; no completion has been assumed.";
    }
  }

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
    if (code === "PRODUCTION_VERSION_CONFLICT") {
      return "This job changed in another session. The newest version has been loaded before any further action.";
    }
    if (code === "PRODUCTION_EXPORT_NOT_ALLOWED") {
      return "Mark the paid design ready before generating its production SVG.";
    }
    if (code === "SHOPIFY_EMBEDDED_CAPABILITY_REQUIRED") {
      return "Your Shopify staff role does not allow this production action.";
    }
    if (code === "STOREFRONT_CALIBRATION_CONFLICT") {
      return "This calibration changed in another session. The latest version has been reloaded for review.";
    }
    if (code === "STOREFRONT_CALIBRATION_INCOMPLETE") {
      return "Choose a material, physical engraving area, template, and bounded preview before approval.";
    }
    if (code === "STOREFRONT_TEMPLATE_INCOMPATIBLE") {
      return "Allowed templates must engrave the location, and additional areas need a text-only template.";
    }
    if (code === "STOREFRONT_PUBLICATION_NOT_READY") {
      return "Every active variant must pass the readiness checks before publication.";
    }
    if (code === "STOREFRONT_MEDIA_TOO_LARGE") return "That image is larger than 10 MB. Resize or compress it and try again.";
    if (code === "STOREFRONT_MEDIA_UNSUPPORTED_TYPE") return "Upload a PNG, JPEG, WebP, or AVIF image.";
    if (code === "STOREFRONT_MEDIA_NOT_CONFIGURED" || code === "STOREFRONT_MEDIA_UNAVAILABLE") {
      return "Preview image storage is temporarily unavailable. Try again in a moment.";
    }
    if (code === "SHOPIFY_SUBSCRIPTION_REQUIRED") return "Choose or refresh an active Shopify plan in Plan and usage before publishing or exporting.";
    if (code === "SHOPIFY_PLAN_LIMIT_REACHED") return "Your plan allowance has been reached. Review Plan and usage, change your plan, or unpublish an unused product.";
    return "Coordinate Studio could not complete that request. Nothing was published. Try again in a moment.";
  }

  function billingSyncDetail(code) {
    if (code === "SHOPIFY_PARTNER_API_RESPONSE_INVALID") return "Shopify response needs review";
    if (code === "SHOPIFY_PARTNER_API_AUTH_DENIED") return "Partner API credential needs review";
    if (code === "SHOPIFY_PARTNER_API_GRAPHQL_DENIED") return "Shopify subscription access needs review";
    if (code === "SHOPIFY_PARTNER_APP_NOT_PUBLIC") return "Configured app identity is not public";
    if (code === "SHOPIFY_PARTNER_SHOP_NOT_FOUND") return "Review store identity was not found";
    if (code === "SHOPIFY_PARTNER_ACTIVE_SUBSCRIPTION_FEATURE_UNAVAILABLE") return "Shopify subscription verification is not enabled";
    if (code === "SHOPIFY_PARTNER_APP_AUTHORITY_INVALID") return "Configured app identity needs review";
    if (code === "SHOPIFY_PARTNER_SHOP_AUTHORITY_INVALID") return "Connected store identity needs review";
    if (code === "SHOPIFY_PARTNER_API_PERMISSION_DENIED") return "Partner API client permission needs review";
    if (code === "SHOPIFY_PARTNER_QUERY_UNSUPPORTED") return "Shopify subscription query is unavailable";
    if (code === "SHOPIFY_PARTNER_API_INTERNAL_ERROR") return "Shopify subscription service returned an internal error";
    if (code === "SHOPIFY_PARTNER_API_DENIED") return "Shopify access needs review";
    if (code === "SHOPIFY_PARTNER_API_UNAVAILABLE") return "Shopify is temporarily unavailable";
    if (code === "SHOPIFY_PLAN_HANDLE_UNRECOGNIZED") return "Plan mapping needs review";
    if (code === "SHOPIFY_APP_PRICING_NOT_CONFIGURED") return "Plan verification is not configured";
    return code ? "Verification needs review" : null;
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

  function showProductionMessage(message, isError = false) {
    if (!productionMessage) return;
    productionMessage.hidden = false;
    productionMessage.textContent = message;
    productionMessage.classList.toggle("is-error", isError);
  }

  function clearProductionMessage() {
    if (!productionMessage) return;
    productionMessage.hidden = true;
    productionMessage.textContent = "";
    productionMessage.classList.remove("is-error");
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
    const verificationFailed = subscription?.status === "SYNC_ERROR";
    const verifiedPlan = Boolean(data.canUsePaidFeatures && data.entitlements);
    const planLabel = subscription?.planLabel || (subscription?.status === "SYNC_ERROR" ? "Verification issue" : "No active plan");
    billingPlan.textContent = planLabel;
    const syncDetail = subscription?.status === "SYNC_ERROR"
      ? billingSyncDetail(subscription.syncErrorCode)
      : null;
    billingStatus.textContent = subscription
      ? `${subscription.status.replaceAll("_", " ").toLowerCase()}${syncDetail ? ` · ${syncDetail}` : ""}${subscription.cancelAtEndOfCycle ? " · ends after this cycle" : ""}`
      : "not verified yet";
    if (billingProducts && billingProductsRemaining) {
      billingProducts.textContent = verifiedPlan
        ? `${data.limits.publishedProducts} of ${data.limits.includedProducts} included`
        : `${data.limits.publishedProducts} published`;
      billingProductsRemaining.textContent = verificationFailed
        ? "Product allowance unavailable until Shopify verifies the plan"
        : verifiedPlan
          ? data.limits.productsRemaining > 0
            ? `${data.limits.productsRemaining} products remain`
            : "Product allowance reached · change plan to publish more"
          : "Choose a Shopify plan to publish personalized products";
    }
    billingUsage.textContent = verifiedPlan
      ? `${data.usage.quantity} of ${data.usage.included} included`
      : `${data.usage.quantity} recorded`;
    const unitPrice = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: data.usage.currencyCode,
    }).format(data.usage.additionalUnitPriceMinor / 100);
    billingOverage.textContent = verificationFailed
      ? "Export allowance unavailable until Shopify verifies the plan"
      : !verifiedPlan
        ? "Choose a Shopify plan to generate production exports"
        : data.usage.meterActive
          ? `${data.usage.projectedOverageUnits} overage units · ${unitPrice} each`
          : data.usage.allowanceRemaining > 0
            ? `${data.usage.allowanceRemaining} exports remain · overages unavailable`
            : "Included allowance reached · change plan to continue";
    billingMessage.textContent = data.verification?.needsRefresh
      ? "The saved plan needs a fresh Shopify verification. Use Refresh verified plan before publishing or exporting."
      : verificationFailed
      ? "Shopify could not verify the current plan. No billing or entitlement change was applied; refresh after Shopify restores subscription access."
      : data.configured && verifiedPlan && data.usage.meterActive
        ? "Shopify verified this plan and its production export meter. Additional exports are billed by Shopify."
        : data.configured && verifiedPlan
          ? "Shopify verified the subscription, but not an export meter. Coordinate Studio therefore enforces the included allowance when billing enforcement is active."
          : data.configured
            ? "Select a Shopify-hosted plan, then return here to verify its allowances."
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
    let renderedPlan = false;
    let phase = forceSync ? "request_refresh" : "request_saved";
    delete root.dataset.billingError;
    if (syncBillingButton) {
      syncBillingButton.disabled = true;
      syncBillingButton.textContent = forceSync ? "Verifying with Shopify…" : "Loading plan…";
    }
    try {
      const data = await jsonRequest("/api/v1/shopify/billing", {
        method: forceSync ? "POST" : "GET",
      });
      phase = "render_saved";
      renderBilling(data);
      renderedPlan = true;
      if (!forceSync && data.verification?.needsRefresh) {
        phase = "request_refresh";
        const refreshed = await jsonRequest("/api/v1/shopify/billing", { method: "POST" });
        phase = "render_refreshed";
        renderBilling(refreshed);
      }
      phase = "onboarding";
      await loadOnboarding();
    } catch (caught) {
      const category = caught instanceof TypeError ? "CLIENT_TYPE_ERROR"
        : caught instanceof SyntaxError ? "RESPONSE_PARSE_ERROR"
          : "REQUEST_FAILED";
      root.dataset.billingError = `${phase}:${category}`;
      console.warn("coordinate_studio.billing_display_failed", { phase, category });
      if (renderedPlan) {
        if (billingStatus) billingStatus.textContent += " · verification needs refresh";
        if (billingMessage) billingMessage.textContent = "The latest plan refresh could not be displayed. Last saved details are shown; use Refresh verified plan to retry. Saved details do not grant paid-feature access.";
      } else {
        if (billingPlan) billingPlan.textContent = "Plan unavailable";
        if (billingStatus) billingStatus.textContent = "Verification needs retry";
        if (billingMessage) billingMessage.textContent = "Plan details could not be loaded. Use Refresh verified plan to retry. Your Shopify plan has not been changed.";
      }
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

  const feeErrors = {
    PERSONALIZATION_FEE_TAG_MISSING: "Tag that product cs-personalization-fee in Shopify, then choose it again. The checkout rule recognises fee lines by this tag.",
    PERSONALIZATION_FEE_PRODUCT_NOT_ACTIVE: "That product is not active. Set it to Active and available on the Online Store, then choose it again.",
    PERSONALIZATION_FEE_PRODUCT_REQUIRES_PERSONALIZATION: "A fee product cannot also be tagged cs-personalization-required. Remove that tag and try again.",
    PERSONALIZATION_FEE_PRICE_INVALID: "Give the fee product a price above zero, then choose it again.",
    PERSONALIZATION_FEE_VARIANT_NOT_FOUND: "Shopify could not find that product variant. Refresh and choose it again.",
  };

  function renderFee(data) {
    if (!feeStatus || !feeMessage || !chooseFeeButton || !clearFeeButton) return;
    const fee = data.fee;
    feeStatus.textContent = fee
      ? `${fee.productTitle}${fee.variantTitle && fee.variantTitle !== "Default Title" ? ` · ${fee.variantTitle}` : ""} · ${fee.priceAmount} ${fee.currency} per item`
      : "No personalization fee";
    feeStatus.classList.toggle("is-paused", !fee);
    feeMessage.textContent = fee
      ? "New approvals add this fee under each personalized item in the cart. The price always comes from Shopify; change it there. Paid orders missing the fee are flagged for review."
      : "Personalized items currently sell at the product price only. Choose a fee product to charge for engraving.";
    chooseFeeButton.textContent = fee ? "Change fee product" : "Choose fee product";
    chooseFeeButton.disabled = !globalThis.shopify?.resourcePicker;
    clearFeeButton.hidden = !fee;
    clearFeeButton.disabled = false;
  }

  async function loadFee() {
    if (!embeddedContext) return;
    try {
      const params = new URLSearchParams({ connectionId: embeddedContext.connection.id });
      renderFee(await jsonRequest(`/api/v1/storefront/personalization-fee?${params}`));
    } catch (caught) {
      if (feeMessage) feeMessage.textContent = friendlyError(caught instanceof Error ? caught.message : "");
    }
  }

  async function saveFee(externalVariantId) {
    if (!embeddedContext || !feeMessage) return;
    try {
      renderFee(await jsonRequest("/api/v1/storefront/personalization-fee", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ connectionId: embeddedContext.connection.id, externalVariantId }),
      }));
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "";
      feeMessage.textContent = feeErrors[code] ?? friendlyError(code);
      if (chooseFeeButton) chooseFeeButton.disabled = false;
      if (clearFeeButton) clearFeeButton.disabled = false;
    }
  }

  // Design templates: the merchant edits constraints; the server validates every value.
  const templateFieldLimits = { primaryText: 40, dateText: 30, message: 60 };
  const templateFontNames = { serif: "Keepsake serif", sans: "Modern sans", condensed: "Condensed" };
  const templateErrors = {
    TEMPLATE_VERSION_CONFLICT: "This template changed in another window. The latest version is shown; make your change again.",
    TEMPLATE_LAST_FOR_PRODUCT: "This is the only template on at least one product. Give those products another template under Product setup first.",
    TEMPLATE_USED_BY_AREA: "An additional engraving area uses this template. Pick another template for that area under Product setup first.",
    TEMPLATE_LIMIT_REACHED: "You have reached the template limit. Archive a template you no longer use.",
    TEMPLATE_NOT_FOUND: "That template is no longer available. The list has been refreshed.",
    INVALID_DESIGN_TEMPLATE: "Some values are out of range. Check the limits, fonts, and default font, then save again.",
  };

  function showTemplatesMessage(message, isError = false) {
    if (!templatesMessage) return;
    templatesMessage.textContent = message;
    templatesMessage.classList.toggle("is-error", isError);
  }

  let templateControlCount = 0;

  function labelled(text, control) {
    const wrapper = element("div", "shopify-template-control");
    templateControlCount += 1;
    control.id = `shopify-template-control-${templateControlCount}`;
    const label = element("label", "", text);
    label.htmlFor = control.id;
    wrapper.append(label, control);
    return wrapper;
  }

  function inputControl(name, attributes) {
    const input = document.createElement("input");
    input.name = name;
    for (const [key, value] of Object.entries(attributes)) {
      if (key === "checked") input.checked = Boolean(value);
      else input.setAttribute(key, String(value));
    }
    return input;
  }

  function templateEditor(template) {
    const definition = template.definition;
    const details = element("details", "shopify-template-card");
    const summary = element("summary");
    summary.append(
      element("strong", "", template.name),
      element("small", "", `Version ${template.version} · ${template.productCount === 1 ? "1 product" : `${template.productCount} products`}`),
    );
    details.append(summary);

    const form = element("form", "shopify-template-form");
    form.dataset.templateId = template.id;
    form.dataset.version = String(template.version);
    form.append(
      labelled("Name", inputControl("name", { value: template.name, maxlength: 80, required: true })),
      labelled("Description shown to shoppers", inputControl("description", { value: template.description ?? "", maxlength: 160 })),
    );

    const fieldKeys = definition.lines.map((line) => line.source).filter((source) => source in templateFieldLimits);
    if (fieldKeys.length === 0) {
      form.append(element("p", "shopify-template-note", "Shoppers only choose a place for this layout. There is no text field to configure."));
    }
    for (const key of fieldKeys) {
      const rule = definition.fields[key];
      const group = element("fieldset", "shopify-template-field");
      group.dataset.field = key;
      group.append(
        element("legend", "", `${rule.label} field`),
        labelled("Label", inputControl("label", { value: rule.label, maxlength: 40, required: true })),
        labelled(`Max characters (1–${templateFieldLimits[key]})`, inputControl("maxLength", {
          type: "number", min: 1, max: templateFieldLimits[key], step: 1, value: rule.maxLength, required: true,
        })),
        labelled("Required", inputControl("required", { type: "checkbox", checked: rule.required })),
        labelled("Engrave in capital letters", inputControl("uppercase", { type: "checkbox", checked: rule.uppercase })),
      );
      form.append(group);
    }

    const fonts = element("fieldset", "shopify-template-fonts");
    fonts.append(element("legend", "", "Fonts shoppers can choose"));
    for (const [value, name] of Object.entries(templateFontNames)) {
      fonts.append(labelled(name, inputControl("font", { type: "checkbox", value, checked: definition.fonts.includes(value) })));
    }
    const defaultFont = document.createElement("select");
    defaultFont.name = "defaultFont";
    for (const [value, name] of Object.entries(templateFontNames)) {
      const option = element("option", "", name);
      option.value = value;
      option.selected = value === definition.defaultFont;
      defaultFont.append(option);
    }
    form.append(
      fonts,
      labelled("Default font", defaultFont),
      labelled("Smallest text height to engrave (mm)", inputControl("minTextHeightMm", {
        type: "number", min: 0.3, max: 10, step: 0.05, value: definition.minTextHeightMm, required: true,
      })),
    );

    const actions = element("div", "shopify-template-actions");
    const save = element("button", "shopify-button", "Save template");
    save.type = "submit";
    const archive = element("button", "shopify-button is-secondary", "Archive");
    archive.type = "button";
    archive.addEventListener("click", () => void archiveTemplate(form, archive));
    actions.append(save, archive);
    form.append(actions);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void saveTemplate(form);
    });
    details.append(form);
    return details;
  }

  function renderTemplates(data) {
    if (!templateList || !templateLayoutSelect) return;
    const open = new Set([...templateList.querySelectorAll("details[open] form")].map((form) => form.dataset.templateId));
    templateList.replaceChildren(...data.templates.map((template) => {
      const editor = templateEditor(template);
      editor.open = open.has(template.id);
      return editor;
    }));
    if (templateLayoutSelect.options.length === 0) {
      for (const layout of data.layouts) {
        const option = element("option", "", layout.name);
        option.value = layout.key;
        templateLayoutSelect.append(option);
      }
    }
    showTemplatesMessage(data.templates.length
      ? `${data.templates.length} active template${data.templates.length === 1 ? "" : "s"}. Open one to change its limits.`
      : "No active templates. Create one below, then assign it to products.");
  }

  async function loadTemplates() {
    if (!embeddedContext) return;
    try {
      renderTemplates(await jsonRequest("/api/v1/storefront/templates"));
    } catch (caught) {
      showTemplatesMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
    }
  }

  async function afterTemplateChange(message) {
    await loadTemplates();
    showTemplatesMessage(message);
    await loadStudio("", { preserveMessage: true });
  }

  async function templateFailure(code) {
    if (code === "TEMPLATE_VERSION_CONFLICT" || code === "TEMPLATE_NOT_FOUND") await loadTemplates();
    showTemplatesMessage(templateErrors[code] ?? friendlyError(code), true);
  }

  async function saveTemplate(form) {
    const fields = {};
    for (const group of form.querySelectorAll("fieldset[data-field]")) {
      fields[group.dataset.field] = {
        label: group.querySelector('[name="label"]').value.trim(),
        maxLength: Number(group.querySelector('[name="maxLength"]').value),
        required: group.querySelector('[name="required"]').checked,
        uppercase: group.querySelector('[name="uppercase"]').checked,
      };
    }
    const fonts = [...form.querySelectorAll('[name="font"]:checked')].map((input) => input.value);
    const description = form.elements.namedItem("description").value.trim();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const saved = await jsonRequest(`/api/v1/storefront/templates/${encodeURIComponent(form.dataset.templateId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          expectedVersion: Number(form.dataset.version),
          name: form.elements.namedItem("name").value.trim(),
          description: description || null,
          fields,
          fonts,
          defaultFont: form.elements.namedItem("defaultFont").value,
          minTextHeightMm: Number(form.elements.namedItem("minTextHeightMm").value),
        }),
      });
      await afterTemplateChange(`Saved “${saved.name}” as version ${saved.version}. New designs use it now.`);
    } catch (caught) {
      await templateFailure(caught instanceof Error ? caught.message : "");
    } finally {
      button.disabled = false;
    }
  }

  async function archiveTemplate(form, button) {
    if (button.dataset.confirm !== "true") {
      button.dataset.confirm = "true";
      button.textContent = "Confirm archive";
      return;
    }
    button.disabled = true;
    try {
      const params = new URLSearchParams({ expectedVersion: form.dataset.version });
      await jsonRequest(`/api/v1/storefront/templates/${encodeURIComponent(form.dataset.templateId)}?${params}`, { method: "DELETE" });
      await afterTemplateChange("Template archived and removed from its products. Approved orders are unchanged.");
    } catch (caught) {
      button.disabled = false;
      button.dataset.confirm = "";
      button.textContent = "Archive";
      await templateFailure(caught instanceof Error ? caught.message : "");
    }
  }

  templateCreateForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = templateCreateForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const created = await jsonRequest("/api/v1/storefront/templates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          layoutKey: templateCreateForm.elements.namedItem("layoutKey").value,
          name: templateCreateForm.elements.namedItem("name").value.trim(),
        }),
      });
      templateCreateForm.reset();
      await afterTemplateChange(`Created “${created.name}”. Adjust its limits below, then add it to products under Product setup.`);
    } catch (caught) {
      await templateFailure(caught instanceof Error ? caught.message : "");
    } finally {
      button.disabled = false;
    }
  });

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

  const MAX_ADDITIONAL_AREAS = 3;

  const CALIBRATION_PRESETS = [
    { label: "Bar necklace (38×6mm)", widthMm: 38, heightMm: 6, margin: 0.8, w: 56, h: 12 },
    { label: "Cuff bracelet (55×8mm)", widthMm: 55, heightMm: 8, margin: 1, w: 64, h: 14 },
    { label: "Disc pendant (18×18mm)", widthMm: 18, heightMm: 18, margin: 1.2, w: 34, h: 34 },
    { label: "Keychain tag (45×12mm)", widthMm: 45, heightMm: 12, margin: 1, w: 58, h: 18 },
    { label: "Ring band (25×4mm)", widthMm: 25, heightMm: 4, margin: 0.5, w: 46, h: 10 },
  ];

  const STUDIO_PLATE_SHAPES = [
    { id: "horizontal-bar", label: "Horizontal Bar", widthMm: 38, heightMm: 6, margin: 0.8, overlay: { leftPercent: 18, topPercent: 43, widthPercent: 64, heightPercent: 14 } },
    { id: "vertical-bar", label: "Vertical Bar", widthMm: 8, heightMm: 38, margin: 0.8, overlay: { leftPercent: 43, topPercent: 20, widthPercent: 14, heightPercent: 60 } },
    { id: "cuff-bracelet", label: "Cuff Bracelet", widthMm: 55, heightMm: 8, margin: 1.0, overlay: { leftPercent: 15, topPercent: 42, widthPercent: 70, heightPercent: 16 } },
    { id: "round-disc", label: "Round Disc", widthMm: 18, heightMm: 18, margin: 1.2, overlay: { leftPercent: 31, topPercent: 31, widthPercent: 38, heightPercent: 38 } },
    { id: "dog-tag", label: "Dog Tag", widthMm: 28, heightMm: 45, margin: 1.5, overlay: { leftPercent: 31, topPercent: 25, widthPercent: 38, heightPercent: 54 } },
    { id: "keychain-bar", label: "Keychain Bar", widthMm: 45, heightMm: 12, margin: 1.0, overlay: { leftPercent: 20, topPercent: 40, widthPercent: 60, heightPercent: 20 } },
    { id: "ring-band", label: "Ring Band", widthMm: 25, heightMm: 4, margin: 0.5, overlay: { leftPercent: 20, topPercent: 44, widthPercent: 60, heightPercent: 12 } },
    { id: "plaque", label: "Plaque / Sign", widthMm: 90, heightMm: 40, margin: 2.5, overlay: { leftPercent: 16, topPercent: 29, widthPercent: 68, heightPercent: 42 } },
  ];

  const STUDIO_PLATE_FINISHES = [
    { id: "gold-18k", label: "18k Gold", bgInner: "#f7f4ee", bgOuter: "#e3ddd2", stops: ["#e7cb88", "#f6e3b0", "#cfa95c", "#edd599", "#b99043"], bevelLight: "rgba(255,252,235,0.72)", bevelDark: "rgba(104,76,26,0.45)", grain: "metal" },
    { id: "sterling-silver", label: "Sterling Silver", bgInner: "#f4f5f6", bgOuter: "#dfe2e6", stops: ["#d8dde2", "#f3f6f8", "#bcc4cc", "#e5eaee", "#a6afb8"], bevelLight: "rgba(255,255,255,0.82)", bevelDark: "rgba(72,82,92,0.42)", grain: "metal" },
    { id: "rose-gold", label: "Rose Gold", bgInner: "#f7f2f0", bgOuter: "#e4d8d4", stops: ["#e2b2a4", "#f4cfc3", "#c88e7f", "#e9bfb2", "#b17869"], bevelLight: "rgba(255,244,238,0.72)", bevelDark: "rgba(110,64,54,0.45)", grain: "metal" },
    { id: "matte-black", label: "Matte Black", bgInner: "#f1efe9", bgOuter: "#dbd7ce", stops: ["#35393d", "#474c52", "#24282b", "#383d42", "#1d2023"], bevelLight: "rgba(255,255,255,0.22)", bevelDark: "rgba(0,0,0,0.65)", grain: "matte" },
    { id: "brushed-brass", label: "Brushed Brass", bgInner: "#f5f2ea", bgOuter: "#e0d9c8", stops: ["#cfb16c", "#e6cf92", "#b29048", "#d9bc77", "#9a7937"], bevelLight: "rgba(255,248,220,0.62)", bevelDark: "rgba(90,68,26,0.48)", grain: "brushed" },
    { id: "natural-walnut", label: "Natural Walnut", bgInner: "#f5f2ec", bgOuter: "#e2dbd0", stops: ["#7c5439", "#926647", "#65412a", "#845a3d", "#563520"], bevelLight: "rgba(230,196,162,0.42)", bevelDark: "rgba(46,26,14,0.58)", grain: "wood" },
  ];

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function buildPlatePath(ctx, shapeId, W, H) {
    if (shapeId === "horizontal-bar") {
      drawRoundedRectPath(ctx, W * 0.14, H * 0.405, W * 0.72, H * 0.19, 18);
      return { x: W * 0.14, y: H * 0.405, w: W * 0.72, h: H * 0.19, eyelet: "ends" };
    }
    if (shapeId === "vertical-bar") {
      drawRoundedRectPath(ctx, W * 0.405, H * 0.15, W * 0.19, H * 0.70, 18);
      return { x: W * 0.405, y: H * 0.15, w: W * 0.19, h: H * 0.70, eyelet: "top" };
    }
    if (shapeId === "cuff-bracelet") {
      drawRoundedRectPath(ctx, W * 0.10, H * 0.39, W * 0.80, H * 0.22, 82);
      return { x: W * 0.10, y: H * 0.39, w: W * 0.80, h: H * 0.22, eyelet: "none" };
    }
    if (shapeId === "round-disc") {
      const r = H * 0.285;
      ctx.beginPath();
      ctx.arc(W / 2, H * 0.515, r, 0, Math.PI * 2);
      ctx.closePath();
      return { x: W / 2 - r, y: H * 0.515 - r, w: r * 2, h: r * 2, eyelet: "bail", r };
    }
    if (shapeId === "dog-tag") {
      drawRoundedRectPath(ctx, W * 0.28, H * 0.17, W * 0.44, H * 0.68, 56);
      return { x: W * 0.28, y: H * 0.17, w: W * 0.44, h: H * 0.68, eyelet: "hole-top" };
    }
    if (shapeId === "keychain-bar") {
      drawRoundedRectPath(ctx, W * 0.15, H * 0.36, W * 0.70, H * 0.28, 34);
      return { x: W * 0.15, y: H * 0.36, w: W * 0.70, h: H * 0.28, eyelet: "hole-left" };
    }
    if (shapeId === "ring-band") {
      drawRoundedRectPath(ctx, W * 0.16, H * 0.415, W * 0.68, H * 0.17, 26);
      return { x: W * 0.16, y: H * 0.415, w: W * 0.68, h: H * 0.17, eyelet: "none" };
    }
    drawRoundedRectPath(ctx, W * 0.12, H * 0.24, W * 0.76, H * 0.52, 22);
    return { x: W * 0.12, y: H * 0.24, w: W * 0.76, h: H * 0.52, eyelet: "plaque" };
  }

  function renderStudioPlatePng(shape, finish) {
    const W = 1200;
    const H = 900;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.44, 60, W * 0.5, H * 0.5, W * 0.65);
    bg.addColorStop(0, finish.bgInner);
    bg.addColorStop(1, finish.bgOuter);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.shadowColor = "rgba(24, 22, 18, 0.24)";
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 22;
    const bounds = buildPlatePath(ctx, shape.id, W, H);
    const grad = ctx.createLinearGradient(bounds.x, bounds.y, bounds.x + bounds.w, bounds.y + bounds.h);
    finish.stops.forEach((color, idx) => grad.addColorStop(idx / (finish.stops.length - 1), color));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    ctx.save();
    buildPlatePath(ctx, shape.id, W, H);
    ctx.clip();
    const sheen = ctx.createLinearGradient(bounds.x, bounds.y, bounds.x, bounds.y + bounds.h);
    sheen.addColorStop(0, finish.bevelLight);
    sheen.addColorStop(0.28, "rgba(255,255,255,0.08)");
    sheen.addColorStop(0.65, "rgba(0,0,0,0.04)");
    sheen.addColorStop(1, finish.bevelDark);
    ctx.fillStyle = sheen;
    ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);

    if (finish.grain === "wood") {
      ctx.strokeStyle = "rgba(44, 24, 12, 0.16)";
      ctx.lineWidth = 2;
      for (let y = bounds.y - 20; y < bounds.y + bounds.h + 20; y += 9) {
        ctx.beginPath();
        ctx.moveTo(bounds.x, y);
        ctx.bezierCurveTo(
          bounds.x + bounds.w * 0.33, y + Math.sin(y * 0.05) * 6,
          bounds.x + bounds.w * 0.66, y - Math.cos(y * 0.04) * 6,
          bounds.x + bounds.w, y + Math.sin(y * 0.03) * 4,
        );
        ctx.stroke();
      }
    } else if (finish.grain === "brushed" || finish.grain === "metal") {
      const step = finish.grain === "brushed" ? 3 : 5;
      const alpha = finish.grain === "brushed" ? 0.065 : 0.03;
      for (let y = bounds.y; y < bounds.y + bounds.h; y += step) {
        ctx.fillStyle = y % (step * 2) === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 0.7})`;
        ctx.fillRect(bounds.x, y, bounds.w, 1);
      }
    }
    ctx.restore();

    ctx.save();
    buildPlatePath(ctx, shape.id, W, H);
    ctx.lineWidth = 3;
    ctx.strokeStyle = finish.bevelLight;
    ctx.stroke();
    ctx.restore();

    if (bounds.eyelet === "ends") {
      for (const cx of [bounds.x - 12, bounds.x + bounds.w + 12]) {
        ctx.beginPath();
        ctx.arc(cx, H * 0.5, 16, 0, Math.PI * 2);
        ctx.lineWidth = 7;
        ctx.strokeStyle = finish.stops[2];
        ctx.stroke();
      }
    } else if (bounds.eyelet === "top" || bounds.eyelet === "bail") {
      const cy = bounds.y - 18;
      ctx.beginPath();
      ctx.arc(W / 2, cy, 20, 0, Math.PI * 2);
      ctx.lineWidth = 8;
      ctx.strokeStyle = finish.stops[2];
      ctx.stroke();
    } else if (bounds.eyelet === "hole-top") {
      ctx.beginPath();
      ctx.arc(W / 2, bounds.y + 42, 16, 0, Math.PI * 2);
      ctx.fillStyle = finish.bgOuter;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = finish.bevelDark;
      ctx.stroke();
    } else if (bounds.eyelet === "hole-left") {
      ctx.beginPath();
      ctx.arc(bounds.x + 42, H * 0.5, 16, 0, Math.PI * 2);
      ctx.fillStyle = finish.bgOuter;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = finish.bevelDark;
      ctx.stroke();
    } else if (bounds.eyelet === "plaque") {
      for (const [cx, cy] of [
        [bounds.x + 28, bounds.y + 28],
        [bounds.x + bounds.w - 28, bounds.y + 28],
        [bounds.x + 28, bounds.y + bounds.h - 28],
        [bounds.x + bounds.w - 28, bounds.y + bounds.h - 28],
      ]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.fillStyle = finish.bevelDark;
        ctx.fill();
      }
    }

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve({ blob, widthPx: W, heightPx: H });
        else reject(new Error("STOREFRONT_MEDIA_UNAVAILABLE"));
      }, "image/png");
    });
  }

  function measureImageBlob(blob) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({ widthPx: img.naturalWidth || null, heightPx: img.naturalHeight || null });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({ widthPx: null, heightPx: null });
      };
      img.src = url;
    });
  }

  async function uploadCustomPreviewMedia(variantId, blob, meta) {
    const formData = new FormData();
    formData.append("file", blob, meta.filename || "blank-preview.png");
    if (meta.widthPx) formData.append("widthPx", String(meta.widthPx));
    if (meta.heightPx) formData.append("heightPx", String(meta.heightPx));
    if (meta.altText) formData.append("altText", meta.altText);
    formData.append("kind", meta.kind || "upload");
    return jsonRequest(`/api/v1/storefront/render-profiles/${variantId}/media`, {
      method: "POST",
      body: formData,
    });
  }

  function buildMediaToolsPanel(variant, onUploaded) {
    const panel = element("div", "shopify-media-tools");
    const head = element("div", "shopify-media-tools-head");
    head.append(element("small", "", "Private preview photo / studio plate"));
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/png,image/jpeg,image/webp,image/avif";
    fileInput.hidden = true;
    const uploadButton = element("button", "shopify-media-upload-btn", "Upload blank photo");
    uploadButton.type = "button";
    head.append(uploadButton, fileInput);
    panel.append(head);

    const plateRow = element("div", "shopify-plate-controls");
    const shapeSelect = document.createElement("select");
    shapeSelect.setAttribute("aria-label", "Studio proof plate shape");
    for (const shape of STUDIO_PLATE_SHAPES) {
      const opt = document.createElement("option");
      opt.value = shape.id;
      opt.textContent = shape.label;
      shapeSelect.append(opt);
    }
    const finishSelect = document.createElement("select");
    finishSelect.setAttribute("aria-label", "Studio proof plate finish");
    for (const finish of STUDIO_PLATE_FINISHES) {
      const opt = document.createElement("option");
      opt.value = finish.id;
      opt.textContent = finish.label;
      finishSelect.append(opt);
    }
    const generateButton = element("button", "", "Generate studio plate");
    generateButton.type = "button";
    plateRow.append(shapeSelect, finishSelect, generateButton);
    panel.append(plateRow);

    function setBusy(busy) {
      uploadButton.disabled = busy;
      generateButton.disabled = busy;
      shapeSelect.disabled = busy;
      finishSelect.disabled = busy;
    }

    uploadButton.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      fileInput.value = "";
      if (!file) return;
      clearStudioMessage();
      setBusy(true);
      uploadButton.textContent = "Uploading…";
      try {
        const dims = await measureImageBlob(file);
        const cleanName = file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "Custom blank photo";
        const result = await uploadCustomPreviewMedia(variant.id, file, {
          filename: file.name,
          widthPx: dims.widthPx,
          heightPx: dims.heightPx,
          altText: `Blank photo · ${cleanName}`,
          kind: "upload",
        });
        showStudioMessage(`Uploaded private blank preview for ${variant.name}. Drag the brass frame and click Save & approve.`);
        await onUploaded(result, null);
      } catch (caught) {
        showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
      } finally {
        setBusy(false);
        uploadButton.textContent = "Upload blank photo";
      }
    });

    generateButton.addEventListener("click", async () => {
      const shape = STUDIO_PLATE_SHAPES.find((item) => item.id === shapeSelect.value) || STUDIO_PLATE_SHAPES[0];
      const finish = STUDIO_PLATE_FINISHES.find((item) => item.id === finishSelect.value) || STUDIO_PLATE_FINISHES[0];
      clearStudioMessage();
      setBusy(true);
      generateButton.textContent = "Generating…";
      try {
        const rendered = await renderStudioPlatePng(shape, finish);
        const result = await uploadCustomPreviewMedia(variant.id, rendered.blob, {
          filename: `studio-plate-${shape.id}-${finish.id}.png`,
          widthPx: rendered.widthPx,
          heightPx: rendered.heightPx,
          altText: `Studio Plate · ${shape.label} · ${finish.label}`,
          kind: "studio_plate",
        });
        showStudioMessage(`Generated ${shape.label} (${finish.label}) Studio Proof Plate and centered the engraving frame. Click Save & approve.`);
        await onUploaded(result, shape);
      } catch (caught) {
        showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
      } finally {
        setBusy(false);
        generateButton.textContent = "Generate studio plate";
      }
    });

    return panel;
  }

  function inputField(labelText, name, value, options = {}) {
    const label = element("label", "shopify-field");
    if (options.unit) {
      const head = element("span", "shopify-field-head");
      const out = document.createElement("output");
      out.dataset.outputFor = name;
      out.textContent = `${Number(value).toFixed(1)}${options.unit}`;
      head.append(element("span", "", labelText), out);
      label.append(head);
    } else {
      label.append(element("span", "", labelText));
    }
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
      const emptyWrap = element("div", "shopify-calibration-empty-media");
      emptyWrap.append(element("p", "", "No Shopify product photo is mirrored for this variant yet. Upload a private blank photo or generate a Studio Proof Plate below to calibrate it immediately."));
      emptyWrap.append(buildMediaToolsPanel(variant, async () => {
        await loadStudio("", { preserveMessage: true });
      }));
      card.append(emptyWrap);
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
    image.draggable = false;
    const registration = element("div", "shopify-registration");
    registration.append(element("span", "", "40.6694° N · 73.9624° W"));
    for (const corner of ["nw", "ne", "sw", "se"]) {
      const handle = element("div", "shopify-reg-handle");
      handle.dataset.handle = corner;
      registration.append(handle);
    }
    stage.append(image, registration);
    preview.append(
      stage,
      element("small", "", `Drag brass frame to place or pull corners to resize · ${asset.altText || `Render v${asset.version}`}`),
    );

    const form = element("form", "shopify-calibration-form");
    form.append(
      selectField(
        "Source image",
        "storefrontMediaAssetId",
        variant.mediaAssets.map((item) => ({
          value: item.id,
          label: item.altText || `Immutable render v${item.version}`,
        })),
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
    const presetRow = element("div", "shopify-presets");
    presetRow.append(element("small", "", "Quick presets"));
    for (const preset of CALIBRATION_PRESETS) {
      const chip = element("button", "shopify-preset-chip", preset.label);
      chip.type = "button";
      chip.addEventListener("click", () => {
        setInputValue("widthMm", preset.widthMm);
        setInputValue("heightMm", preset.heightMm);
        setInputValue("marginTopMm", preset.margin);
        setInputValue("marginRightMm", preset.margin);
        setInputValue("marginBottomMm", preset.margin);
        setInputValue("marginLeftMm", preset.margin);
        setOverlay({
          leftPercent: Number(((100 - preset.w) / 2).toFixed(1)),
          topPercent: Number(((100 - preset.h) / 2).toFixed(1)),
          widthPercent: preset.w,
          heightPercent: preset.h,
        });
      });
      presetRow.append(chip);
    }
    geometry.append(presetRow);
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
    for (const [label, name, value, min, max, unit] of [
      ["Left", "leftPercent", transform.overlay.leftPercent, 0, 100, "%"],
      ["Top", "topPercent", transform.overlay.topPercent, 0, 100, "%"],
      ["Width", "widthPercent", transform.overlay.widthPercent, 4, 100, "%"],
      ["Height", "heightPercent", transform.overlay.heightPercent, 4, 100, "%"],
      ["Rotation", "rotateDeg", transform.overlay.rotateDeg, -30, 30, "°"],
    ]) {
      registrationFields.append(inputField(label, name, value, { type: "range", min, max, step: 0.1, unit }));
    }
    form.append(registrationFields);

    const templates = element("fieldset", "shopify-template-fields");
    templates.append(element("legend", "", "Allowed templates"));
    for (const template of workspace.templates.filter((item) => !item.textOnly)) {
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

    // Additional engraving areas: the back of a pendant, the inside of a ring. Each is
    // text only, with its own text-only template; the server re-validates everything.
    const textOnlyTemplates = workspace.templates.filter((item) => item.textOnly);
    const extraAreas = element("fieldset", "shopify-area-fields");
    extraAreas.append(element("legend", "", "Additional engraving areas"));
    const extraList = element("div", "shopify-area-list");
    const addAreaButton = element("button", "shopify-button is-secondary", "Add engraving area");
    addAreaButton.type = "button";
    const extraHint = element("p", "shopify-area-hint", textOnlyTemplates.length
      ? "Shoppers fill these in after the main design, e.g. names on the back. They export in the same production file."
      : "Create a text-only template (Names and date, or Short message) under Templates to add extra areas.");
    extraAreas.append(extraHint, extraList, addAreaButton);
    form.append(extraAreas);

    function syncAreaControls() {
      const count = extraList.children.length;
      addAreaButton.disabled = !textOnlyTemplates.length || count >= MAX_ADDITIONAL_AREAS;
      [...extraList.children].forEach((row, index) => {
        row.querySelector("h4").textContent = `Area ${index + 2}`;
      });
    }

    function addAreaRow(extra) {
      const row = element("div", "shopify-area-row");
      const head = element("div", "shopify-area-row-head");
      const removeButton = element("button", "shopify-button is-secondary", "Remove");
      removeButton.type = "button";
      removeButton.addEventListener("click", () => {
        row.remove();
        syncAreaControls();
      });
      head.append(element("h4", "", "Area"), removeButton);
      const name = inputControl("areaName", { type: "text", maxlength: 80, required: true, value: extra?.name || "Back" });
      const number = (field, value, min) => inputControl(field, { type: "number", min, max: 1000, step: 0.1, required: true, value });
      const template = document.createElement("select");
      template.name = "areaTemplateId";
      for (const item of textOnlyTemplates) {
        const option = element("option", "", item.name);
        option.value = item.id;
        option.selected = item.id === extra?.templateId;
        template.append(option);
      }
      const required = inputControl("areaRequired", { type: "checkbox", checked: Boolean(extra?.required) });
      const requiredLabel = element("label", "shopify-area-required");
      requiredLabel.append(required, element("span", "", "Shoppers must fill this in"));
      row.append(
        head,
        labelled("Name shown to shoppers", name),
        labelled("Text-only template", template),
        labelled("Width (mm)", number("areaWidthMm", extra?.widthMm ?? area.widthMm, 0.1)),
        labelled("Height (mm)", number("areaHeightMm", extra?.heightMm ?? area.heightMm, 0.1)),
        labelled("Safe margin, all sides (mm)", number("areaMarginMm", extra?.marginTopMm ?? 1, 0)),
        requiredLabel,
      );
      extraList.append(row);
      syncAreaControls();
    }

    addAreaButton.addEventListener("click", () => {
      addAreaRow(null);
      extraList.lastElementChild?.querySelector("input")?.focus();
    });
    for (const extra of variant.additionalAreas || []) addAreaRow(extra);
    syncAreaControls();

    function collectAdditionalAreas() {
      return [...extraList.children].map((row) => {
        const value = (field) => row.querySelector(`[name="${field}"]`);
        const margin = Number(value("areaMarginMm").value);
        return {
          name: value("areaName").value.trim(),
          templateId: value("areaTemplateId").value,
          required: value("areaRequired").checked,
          widthMm: Number(value("areaWidthMm").value),
          heightMm: Number(value("areaHeightMm").value),
          marginTopMm: margin,
          marginRightMm: margin,
          marginBottomMm: margin,
          marginLeftMm: margin,
        };
      });
    }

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
    const saveDraftButton = element("button", "shopify-button is-secondary", "Save draft");
    saveDraftButton.type = "submit";
    const saveApproveButton = element("button", "shopify-button", "Save & approve");
    saveApproveButton.type = "button";
    const readySiblings = product.variants.filter((item) => item.profile && item.mediaAssets.length > 0);
    const applyAllButton = readySiblings.length > 1
      ? element("button", "shopify-button is-secondary", `Apply to all ${readySiblings.length} variants`)
      : null;
    if (applyAllButton) applyAllButton.type = "button";
    if (applyAllButton) actionRow.append(applyAllButton);
    actionRow.append(saveDraftButton, saveApproveButton);
    form.append(actionRow);
    preview.append(buildMediaToolsPanel(variant, async (result, plateShape) => {
      const newAsset = result.asset;
      variant.mediaAssets.unshift(newAsset);
      const mediaSelect = form.querySelector('select[name="storefrontMediaAssetId"]');
      if (mediaSelect) {
        const opt = document.createElement("option");
        opt.value = newAsset.id;
        opt.textContent = newAsset.altText || `Immutable render v${newAsset.version}`;
        mediaSelect.prepend(opt);
        mediaSelect.value = newAsset.id;
      }
      image.src = newAsset.imageUrl;
      image.alt = newAsset.altText || variant.name;
      if (newAsset.widthPx && newAsset.heightPx) {
        stage.style.aspectRatio = `${newAsset.widthPx} / ${newAsset.heightPx}`;
      }
      if (plateShape) {
        setInputValue("widthMm", plateShape.widthMm);
        setInputValue("heightMm", plateShape.heightMm);
        setInputValue("marginTopMm", plateShape.margin);
        setInputValue("marginRightMm", plateShape.margin);
        setInputValue("marginBottomMm", plateShape.margin);
        setInputValue("marginLeftMm", plateShape.margin);
        setInputValue("rotateDeg", 0);
        setOverlay(plateShape.overlay);
      }
    }));
    body.append(preview, form);
    card.append(body);

    function setInputValue(name, value) {
      const input = form.querySelector(`[name="${name}"]`);
      if (input) input.value = String(value);
    }

    function readOverlay() {
      return {
        leftPercent: Number(form.querySelector('[name="leftPercent"]').value),
        topPercent: Number(form.querySelector('[name="topPercent"]').value),
        widthPercent: Number(form.querySelector('[name="widthPercent"]').value),
        heightPercent: Number(form.querySelector('[name="heightPercent"]').value),
        rotateDeg: Number(form.querySelector('[name="rotateDeg"]').value),
      };
    }

    function updateRegistration() {
      const ov = readOverlay();
      registration.style.left = `${ov.leftPercent}%`;
      registration.style.top = `${ov.topPercent}%`;
      registration.style.width = `${ov.widthPercent}%`;
      registration.style.height = `${ov.heightPercent}%`;
      registration.style.transform = `rotate(${ov.rotateDeg}deg)`;
      for (const [name, value, unit] of [
        ["leftPercent", ov.leftPercent, "%"],
        ["topPercent", ov.topPercent, "%"],
        ["widthPercent", ov.widthPercent, "%"],
        ["heightPercent", ov.heightPercent, "%"],
        ["rotateDeg", ov.rotateDeg, "°"],
      ]) {
        const out = form.querySelector(`[data-output-for="${name}"]`);
        if (out) out.textContent = `${value.toFixed(1)}${unit}`;
      }
    }

    function setOverlay(patch) {
      const current = { ...readOverlay(), ...patch };
      const width = Math.min(100, Math.max(4, current.widthPercent));
      const height = Math.min(100, Math.max(4, current.heightPercent));
      const left = Math.min(100 - width, Math.max(0, current.leftPercent));
      const top = Math.min(100 - height, Math.max(0, current.topPercent));
      setInputValue("leftPercent", left.toFixed(1));
      setInputValue("topPercent", top.toFixed(1));
      setInputValue("widthPercent", width.toFixed(1));
      setInputValue("heightPercent", height.toFixed(1));
      updateRegistration();
    }

    let dragState = null;
    registration.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      const handle = event.target instanceof HTMLElement ? event.target.dataset.handle || "move" : "move";
      const rect = stage.getBoundingClientRect();
      registration.setPointerCapture(event.pointerId);
      registration.classList.add("is-dragging");
      dragState = {
        pointerId: event.pointerId,
        mode: handle,
        startX: event.clientX,
        startY: event.clientY,
        stageWidth: Math.max(rect.width, 1),
        stageHeight: Math.max(rect.height, 1),
        origin: readOverlay(),
      };
    });
    registration.addEventListener("pointermove", (event) => {
      if (!dragState || dragState.pointerId !== event.pointerId) return;
      const dx = ((event.clientX - dragState.startX) / dragState.stageWidth) * 100;
      const dy = ((event.clientY - dragState.startY) / dragState.stageHeight) * 100;
      const o = dragState.origin;
      if (dragState.mode === "move") {
        setOverlay({ leftPercent: o.leftPercent + dx, topPercent: o.topPercent + dy });
        return;
      }
      let left = o.leftPercent;
      let top = o.topPercent;
      let width = o.widthPercent;
      let height = o.heightPercent;
      if (dragState.mode.includes("e")) {
        width = Math.min(100 - left, Math.max(4, o.widthPercent + dx));
      }
      if (dragState.mode.includes("s")) {
        height = Math.min(100 - top, Math.max(4, o.heightPercent + dy));
      }
      if (dragState.mode.includes("w")) {
        const right = o.leftPercent + o.widthPercent;
        left = Math.min(right - 4, Math.max(0, o.leftPercent + dx));
        width = right - left;
      }
      if (dragState.mode.includes("n")) {
        const bottom = o.topPercent + o.heightPercent;
        top = Math.min(bottom - 4, Math.max(0, o.topPercent + dy));
        height = bottom - top;
      }
      setOverlay({ leftPercent: left, topPercent: top, widthPercent: width, heightPercent: height });
    });
    const endDrag = (event) => {
      if (!dragState || dragState.pointerId !== event.pointerId) return;
      registration.classList.remove("is-dragging");
      dragState = null;
    };
    registration.addEventListener("pointerup", endDrag);
    registration.addEventListener("pointercancel", endDrag);

    function collectCalibrationPayload() {
      const values = new FormData(form);
      const ov = readOverlay();
      return {
        storefrontMediaAssetId: String(values.get("storefrontMediaAssetId") || ""),
        materialId: String(values.get("materialId") || ""),
        templateIds: values.getAll("templateId").map(String),
        engravingArea: {
          name: area.name,
          widthMm: Number(values.get("widthMm")),
          heightMm: Number(values.get("heightMm")),
          marginTopMm: Number(values.get("marginTopMm")),
          marginRightMm: Number(values.get("marginRightMm")),
          marginBottomMm: Number(values.get("marginBottomMm")),
          marginLeftMm: Number(values.get("marginLeftMm")),
        },
        additionalAreas: collectAdditionalAreas(),
        transform: {
          schemaVersion: 1,
          imageFit: "contain",
          overlay: ov,
        },
        calibrationNotes: String(values.get("calibrationNotes") || "").trim() || null,
      };
    }

    function setCardButtonsDisabled(disabled) {
      saveDraftButton.disabled = disabled;
      saveApproveButton.disabled = disabled;
      if (applyAllButton) applyAllButton.disabled = disabled;
    }

    async function persistVariant(targetVariant, payload, alsoApprove) {
      const targetMediaId = targetVariant.id === variant.id
        ? payload.storefrontMediaAssetId
        : (targetVariant.profile.storefrontMediaAssetId || targetVariant.mediaAssets[0].id);
      const saved = await jsonRequest(`/api/v1/storefront/render-profiles/${targetVariant.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...payload,
          profileId: targetVariant.profile.id,
          expectedUpdatedAt: targetVariant.profile.updatedAt,
          storefrontMediaAssetId: targetMediaId,
        }),
      });
      if (alsoApprove) {
        await jsonRequest(`/api/v1/storefront/render-profiles/${targetVariant.id}/approve`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            profileId: saved.id,
            expectedUpdatedAt: saved.updatedAt,
          }),
        });
      }
    }

    updateRegistration();
    form.addEventListener("input", () => {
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
      setCardButtonsDisabled(true);
      saveDraftButton.textContent = "Saving…";
      try {
        await persistVariant(variant, collectCalibrationPayload(), false);
        showStudioMessage(`${variant.name} calibration saved as a reviewable draft.`);
        await loadStudio("", { preserveMessage: true });
      } catch (caught) {
        showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
        setCardButtonsDisabled(false);
        saveDraftButton.textContent = "Save draft";
      }
    });
    saveApproveButton.addEventListener("click", async () => {
      clearStudioMessage();
      setCardButtonsDisabled(true);
      saveApproveButton.textContent = "Saving & approving…";
      try {
        await persistVariant(variant, collectCalibrationPayload(), true);
        showStudioMessage(`${variant.name} calibration saved and approved.`);
        await loadStudio("", { preserveMessage: true });
      } catch (caught) {
        showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
        setCardButtonsDisabled(false);
        saveApproveButton.textContent = "Save & approve";
      }
    });
    if (applyAllButton) {
      applyAllButton.addEventListener("click", async () => {
        clearStudioMessage();
        const payload = collectCalibrationPayload();
        if (!payload.materialId || payload.templateIds.length === 0) {
          showStudioMessage("Choose a material and at least one template before applying to all variants.", true);
          return;
        }
        setCardButtonsDisabled(true);
        let applied = 0;
        try {
          for (const target of readySiblings) {
            applied += 1;
            applyAllButton.textContent = `Applying ${applied} of ${readySiblings.length}…`;
            await persistVariant(target, payload, true);
          }
          showStudioMessage(`Applied and approved calibration across all ${readySiblings.length} variants.`);
          await loadStudio("", { preserveMessage: true });
        } catch (caught) {
          showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
          await loadStudio("", { preserveMessage: true });
        }
      });
    }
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
          await loadStudio("", { preserveMessage: true });
        } catch (caught) {
          showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
          publish.disabled = false;
        }
      });
      const removeButton = element("button", "shopify-button is-danger-ghost", "Remove");
      removeButton.type = "button";
      let removeTimer = null;
      removeButton.addEventListener("click", async () => {
        if (removeButton.dataset.confirming !== "true") {
          removeButton.dataset.confirming = "true";
          removeButton.className = "shopify-button is-danger";
          removeButton.textContent = "Confirm remove";
          removeTimer = globalThis.setTimeout(() => {
            delete removeButton.dataset.confirming;
            removeButton.className = "shopify-button is-danger-ghost";
            removeButton.textContent = "Remove";
          }, 4500);
          return;
        }
        if (removeTimer) globalThis.clearTimeout(removeTimer);
        removeButton.disabled = true;
        publish.disabled = true;
        removeButton.textContent = "Removing…";
        try {
          await jsonRequest(`/api/v1/storefront/products/${product.id}`, {
            method: "DELETE",
          });
          showStudioMessage(`${product.name} removed from the calibration queue. Historical orders remain preserved.`);
          await loadStudio("", { preserveMessage: true });
        } catch (caught) {
          showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
          delete removeButton.dataset.confirming;
          removeButton.className = "shopify-button is-danger-ghost";
          removeButton.textContent = "Remove";
          removeButton.disabled = false;
          publish.disabled = product.status !== "ACTIVE" && !product.readiness.ready;
        }
      });
      const headerActions = element("div", "shopify-product-header-actions");
      headerActions.append(publish, removeButton);
      header.append(heading, headerActions);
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
      await loadOnboarding();
    } catch (caught) {
      studioStatus.textContent = "Setup needs attention";
      showStudioMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
    }
  }

  function productionActionButton(label, secondary = false) {
    const button = element("button", secondary ? "shopify-button is-secondary" : "shopify-button", label);
    button.type = "button";
    return button;
  }

  function jobStatusLabel(status) {
    return {
      QUEUED: "Queued",
      NEEDS_REVIEW: "Needs review",
      READY: "Ready",
      ENGRAVING: "Engraving",
      QUALITY_CONTROL: "Quality control",
      PASSED: "QC passed",
      FAILED: "Failed",
      COMPLETED: "Completed",
      CANCELLED: "Cancelled",
    }[status] || status.replaceAll("_", " ").toLowerCase();
  }

  function setProductionCardBusy(card, busy) {
    card.querySelectorAll("button, textarea, input").forEach((control) => {
      control.disabled = busy;
    });
    card.classList.toggle("is-busy", busy);
  }

  async function mutateProductionJob(card, path, init, successMessage) {
    clearProductionMessage();
    setProductionCardBusy(card, true);
    try {
      await jsonRequest(path, init);
      showProductionMessage(successMessage);
      await loadProduction({ preserveMessage: true });
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "PRODUCTION_REQUEST_FAILED";
      showProductionMessage(friendlyError(code), true);
      await loadProduction({ preserveMessage: true });
    }
  }

  async function downloadProductionFile(file) {
    clearProductionMessage();
    try {
      const response = await authorizedFetch(`/api/v1/production/files/${file.id}/download`);
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error?.code || "PRODUCTION_FILE_NOT_READY");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `coordinate-studio-production-v${file.version}.svg`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showProductionMessage(`Private SVG version ${file.version} downloaded and audit logged.`);
    } catch (caught) {
      showProductionMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
    }
  }

  async function downloadBatchProductionZip() {
    if (!batchDownloadButton) return;
    clearProductionMessage();
    const previousLabel = batchDownloadButton.textContent;
    batchDownloadButton.disabled = true;
    batchDownloadButton.textContent = "Preparing ZIP…";
    try {
      const response = await authorizedFetch("/api/v1/production/exports/batch");
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error?.code || "PRODUCTION_FILE_NOT_READY");
      }
      const count = response.headers.get("x-production-batch-count") || "ready";
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `coordinate-studio-batch-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showProductionMessage(`Downloaded ${count} ready production SVGs + manifest.csv.`);
    } catch (caught) {
      showProductionMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
    } finally {
      batchDownloadButton.disabled = false;
      batchDownloadButton.textContent = previousLabel;
    }
  }

  function jobsNeedingPreparation(jobs) {
    return jobs.filter((job) => {
      const hasReadySvg = job.files.some((file) => file.status === "READY" && file.format === "SVG");
      return job.status === "QUEUED"
        || job.status === "NEEDS_REVIEW"
        || (job.status === "READY" && !hasReadySvg);
    });
  }

  async function prepareAndExportQueuedJobs() {
    if (!batchPrepareButton) return;
    const targets = jobsNeedingPreparation(latestProductionJobs);
    if (targets.length === 0) return;
    clearProductionMessage();
    batchPrepareButton.disabled = true;
    if (batchDownloadButton) batchDownloadButton.disabled = true;
    if (refreshProductionButton) refreshProductionButton.disabled = true;
    let preparedCount = 0;
    let failedCount = 0;
    let lastErrorCode = null;
    const hardStopCodes = new Set([
      "SHOPIFY_SUBSCRIPTION_REQUIRED",
      "SHOPIFY_PLAN_LIMIT_REACHED",
      "SHOPIFY_EMBEDDED_CAPABILITY_REQUIRED",
      "SHOPIFY_SESSION_TOKEN_EXPIRED",
      "SHOPIFY_SESSION_TOKEN_INVALID",
    ]);
    for (let index = 0; index < targets.length; index += 1) {
      const job = targets[index];
      batchPrepareButton.textContent = `Preparing ${index + 1} of ${targets.length}…`;
      try {
        let expectedVersion = job.version;
        if (job.status === "QUEUED" || job.status === "NEEDS_REVIEW") {
          const transitioned = await jsonRequest(`/api/v1/production/jobs/${job.id}/status`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ expectedVersion, status: "READY" }),
          });
          expectedVersion = transitioned.version;
        }
        await jsonRequest("/api/v1/production/exports", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            jobId: job.id,
            expectedVersion,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        preparedCount += 1;
      } catch (caught) {
        failedCount += 1;
        lastErrorCode = caught instanceof Error ? caught.message : "PRODUCTION_REQUEST_FAILED";
        if (hardStopCodes.has(lastErrorCode)) break;
      }
    }
    if (failedCount > 0) {
      const prefix = preparedCount > 0
        ? `Prepared and exported ${preparedCount} ${preparedCount === 1 ? "job" : "jobs"}, but ${failedCount} could not finish. `
        : "";
      showProductionMessage(`${prefix}${friendlyError(lastErrorCode || "")}`, true);
    } else {
      showProductionMessage(`Prepared and exported ${preparedCount} ${preparedCount === 1 ? "job" : "jobs"}. Ready for batch ZIP download.`);
    }
    await loadProduction({ preserveMessage: true });
  }

  function svgNode(tag, attrs = {}, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) {
      node.setAttribute(key, String(value));
    }
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderSnapshotProof(snapshot) {
    if (!snapshot?.engravingArea || !snapshot?.document?.elements?.length) return null;
    const area = snapshot.engravingArea;
    const w = Number(area.widthMm) || 40;
    const h = Number(area.heightMm) || 15;
    const pad = Math.max(1.2, Math.min(w, h) * 0.14);
    const wrap = element("section", "shopify-production-proof");
    const head = element("div", "shopify-production-proof-head");
    head.append(
      element("strong", "", "Inline SVG proof"),
      element("span", "", `${w} × ${h} mm${snapshot.templateName ? ` · ${snapshot.templateName}` : ""}`),
    );
    const stage = element("div", "shopify-production-proof-stage");
    const svg = svgNode("svg", {
      viewBox: `${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`,
      role: "img",
      "aria-label": `Engraving proof ${snapshot.formattedCoordinates || ""}`,
    });
    svg.append(
      svgNode("rect", { x: 0, y: 0, width: w, height: h, rx: Math.min(w, h) * 0.08, fill: "#202a27", stroke: "#6f837b", "stroke-width": 0.2 }),
      svgNode("rect", {
        x: area.marginLeftMm || 0,
        y: area.marginTopMm || 0,
        width: Math.max(0.5, w - (area.marginLeftMm || 0) - (area.marginRightMm || 0)),
        height: Math.max(0.5, h - (area.marginTopMm || 0) - (area.marginBottomMm || 0)),
        fill: "none",
        stroke: "#e2bd73",
        "stroke-width": 0.14,
        "stroke-dasharray": "0.7 0.5",
        opacity: "0.65",
      }),
    );
    const fontFamilies = {
      serif: "Georgia,serif",
      sans: "Arial,sans-serif",
      condensed: "Arial Narrow,Arial,sans-serif",
    };
    for (const item of snapshot.document.elements) {
      if (item.type === "text" || item.type === "coordinates") {
        const x = item.xMm + item.widthMm / 2;
        const y = item.yMm + item.heightMm * 0.82;
        svg.append(svgNode("text", {
          x,
          y,
          "font-family": fontFamilies[item.fontFamily] || fontFamilies.serif,
          "font-size": item.fontSizeMm || 1.2,
          "letter-spacing": item.letterSpacingMm ?? 0.04,
          "text-anchor": "middle",
          fill: "#f6e2b4",
        }, item.content));
      } else if (item.type === "icon" && item.content === "heart") {
        const cx = item.xMm + item.widthMm / 2;
        const top = item.yMm + item.heightMm * 0.18;
        const bottom = item.yMm + item.heightMm * 0.88;
        const left = item.xMm + item.widthMm * 0.08;
        const right = item.xMm + item.widthMm * 0.92;
        const d = `M ${cx} ${bottom} C ${left} ${item.yMm + item.heightMm * 0.58}, ${left} ${top}, ${cx} ${item.yMm + item.heightMm * 0.38} C ${right} ${top}, ${right} ${item.yMm + item.heightMm * 0.58}, ${cx} ${bottom} Z`;
        svg.append(svgNode("path", { d, fill: "#f6e2b4" }));
      } else if (item.type === "icon" && item.content === "compass") {
        const cx = item.xMm + item.widthMm / 2;
        const cy = item.yMm + item.heightMm / 2;
        const r = Math.min(item.widthMm, item.heightMm) * 0.45;
        const g = svgNode("g", { fill: "none", stroke: "#f6e2b4", "stroke-width": 0.18 });
        g.append(
          svgNode("circle", { cx, cy, r }),
          svgNode("path", { d: `M ${cx} ${cy - r * 0.75} L ${cx + r * 0.28} ${cy + r * 0.45} L ${cx} ${cy + r * 0.2} L ${cx - r * 0.28} ${cy + r * 0.45} Z` }),
        );
        svg.append(g);
      } else if (item.type === "divider") {
        const y = item.yMm + item.heightMm / 2;
        svg.append(svgNode("line", { x1: item.xMm, y1: y, x2: item.xMm + item.widthMm, y2: y, stroke: "#f6e2b4", "stroke-width": 0.18 }));
      }
    }
    stage.append(svg);
    wrap.append(head, stage);
    return wrap;
  }

  function renderProductionJob(job) {
    const card = element("article", "shopify-production-card");
    const header = element("header");
    const heading = element("div");
    heading.append(
      element("small", "", job.order.source === "SHOPIFY" ? job.order.externalOrderLabel || "Shopify paid order" : "Paid order"),
      element("h3", "", job.order.number),
    );
    const state = element("span", `shopify-production-state status-${job.status.toLowerCase()}`, jobStatusLabel(job.status));
    header.append(heading, state);
    card.append(header);

    const snapshot = job.item.snapshot;
    const proof = renderSnapshotProof(snapshot);
    if (proof) card.append(proof);
    if (snapshot?.additionalAreas?.length) {
      // Extra areas are extra groups in the same production SVG, after the primary area.
      const extras = element("ul", "shopify-production-areas");
      extras.setAttribute("aria-label", "Additional engraving areas");
      for (const extra of snapshot.additionalAreas) {
        const item = element("li");
        item.append(
          element("strong", "", extra.name),
          element("span", "", ` ${extra.widthMm} × ${extra.heightMm} mm · ${extra.text}`),
        );
        extras.append(item);
      }
      card.append(extras);
    }
    const summary = element("div", "shopify-production-grid");
    const product = element("article");
    product.append(
      element("small", "", "Product"),
      element("strong", "", job.item.productName),
      element("span", "", `${job.item.quantity} × ${job.item.variantName}${job.item.materialName ? ` · ${job.item.materialName}` : ""}`),
    );
    const approved = element("article");
    approved.append(
      element("small", "", "Approved design snapshot"),
      element("strong", "", snapshot?.placeLabel || "Customer-approved personalization"),
      element("span", "", snapshot?.formattedCoordinates || "Immutable paid design"),
    );
    const timing = element("article");
    timing.append(
      element("small", "", "Production control"),
      element("strong", "", `Version ${job.version}`),
      element("span", "", `${Math.max(1, Math.ceil(job.estimatedDurationSec / 60))} min estimate · ${job.files.length} SVG ${job.files.length === 1 ? "version" : "versions"}`),
    );
    summary.append(product, approved, timing);
    card.append(summary);

    if (job.internalNotes) {
      const warning = element("aside", "shopify-production-warning");
      warning.setAttribute("role", "alert");
      warning.append(
        element("strong", "", "Operator attention required"),
        element("p", "", job.internalNotes),
      );
      card.append(warning);
    }

    const actions = element("div", "shopify-production-actions");
    const latestReadyFile = [...job.files]
      .filter((file) => file.status === "READY" && file.format === "SVG")
      .sort((left, right) => right.version - left.version)[0];

    if (["QUEUED", "NEEDS_REVIEW", "FAILED"].includes(job.status)) {
      const readyButton = productionActionButton("Mark design ready");
      readyButton.addEventListener("click", () => void mutateProductionJob(
        card,
        `/api/v1/production/jobs/${job.id}/status`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ expectedVersion: job.version, status: "READY" }),
        },
        `${job.order.number} is ready for production.`,
      ));
      actions.append(readyButton);
    }

    if (["READY", "ENGRAVING", "QUALITY_CONTROL", "PASSED", "FAILED", "COMPLETED"].includes(job.status)) {
      const exportButton = productionActionButton(latestReadyFile ? "Regenerate private SVG" : "Generate private SVG", true);
      exportButton.addEventListener("click", () => void mutateProductionJob(
        card,
        "/api/v1/production/exports",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jobId: job.id, expectedVersion: job.version, idempotencyKey: crypto.randomUUID() }),
        },
        `${job.order.number} production SVG generated and stored privately.`,
      ));
      actions.append(exportButton);
    }

    if (latestReadyFile) {
      const downloadButton = productionActionButton(`Download SVG v${latestReadyFile.version}`, true);
      downloadButton.addEventListener("click", () => void downloadProductionFile(latestReadyFile));
      actions.append(downloadButton);
    }

    const transitionByStatus = {
      READY: { label: "Start engraving", status: "ENGRAVING", message: `${job.order.number} engraving started.` },
      ENGRAVING: { label: "Send to quality control", status: "QUALITY_CONTROL", message: `${job.order.number} is ready for quality control.` },
      PASSED: { label: "Mark production complete", status: "COMPLETED", message: `${job.order.number} production completed.` },
    }[job.status];
    if (transitionByStatus) {
      const transitionButton = productionActionButton(transitionByStatus.label);
      transitionButton.addEventListener("click", () => void mutateProductionJob(
        card,
        `/api/v1/production/jobs/${job.id}/status`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ expectedVersion: job.version, status: transitionByStatus.status }),
        },
        transitionByStatus.message,
      ));
      actions.append(transitionButton);
    }

    card.append(actions);

    if (job.status === "QUALITY_CONTROL") {
      const qc = element("fieldset", "shopify-production-qc");
      qc.append(element("legend", "", "Quality-control checklist"));
      const checks = [];
      for (const [name, labelText] of [["spelling", "Spelling and numbers"], ["placement", "Placement and safe area"], ["finish", "Finish and legibility"]]) {
        const label = element("label");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.name = name;
        checks.push(checkbox);
        label.append(checkbox, element("span", "", labelText));
        qc.append(label);
      }
      const failureReason = document.createElement("textarea");
      failureReason.maxLength = 1000;
      failureReason.placeholder = "Required only when quality control fails";
      failureReason.setAttribute("aria-label", "Quality-control failure reason");
      const passButton = productionActionButton("Pass quality control");
      passButton.disabled = true;
      const failButton = productionActionButton("Fail quality control", true);
      failButton.disabled = true;
      const updateQcButtons = () => {
        passButton.disabled = !checks.every((checkbox) => checkbox.checked);
        failButton.disabled = failureReason.value.trim().length === 0;
      };
      checks.forEach((checkbox) => checkbox.addEventListener("change", updateQcButtons));
      failureReason.addEventListener("input", updateQcButtons);
      passButton.addEventListener("click", () => void mutateProductionJob(
        card,
        `/api/v1/production/jobs/${job.id}/qc`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ expectedVersion: job.version, result: "PASS", checks: { spelling: true, placement: true, finish: true } }),
        },
        `${job.order.number} passed quality control.`,
      ));
      failButton.addEventListener("click", () => void mutateProductionJob(
        card,
        `/api/v1/production/jobs/${job.id}/qc`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            expectedVersion: job.version,
            result: "FAIL",
            checks: {
              spelling: checks[0].checked,
              placement: checks[1].checked,
              finish: checks[2].checked,
            },
            failureReason: failureReason.value.trim(),
          }),
        },
        `${job.order.number} was returned for correction.`,
      ));
      const qcActions = element("div", "shopify-production-actions");
      qcActions.append(passButton, failButton);
      qc.append(failureReason, qcActions);
      card.append(qc);
    }
    return card;
  }

  function renderProduction(jobs) {
    if (!productionList || !productionCount) return;
    latestProductionJobs = jobs;
    productionList.replaceChildren();
    productionCount.textContent = `${jobs.length} paid ${jobs.length === 1 ? "production job" : "production jobs"}`;
    if (batchPrepareButton) {
      const pendingCount = jobsNeedingPreparation(jobs).length;
      batchPrepareButton.hidden = pendingCount === 0;
      batchPrepareButton.disabled = pendingCount === 0;
      batchPrepareButton.textContent = `Prepare & export ${pendingCount} queued ${pendingCount === 1 ? "job" : "jobs"}`;
    }
    if (batchDownloadButton) {
      const readySvgCount = jobs.filter(
        (job) => job.status !== "CANCELLED" && job.files.some((file) => file.status === "READY" && file.format === "SVG"),
      ).length;
      batchDownloadButton.hidden = readySvgCount === 0;
      batchDownloadButton.disabled = readySvgCount === 0;
      batchDownloadButton.textContent = `Download ${readySvgCount} ready ${readySvgCount === 1 ? "SVG" : "SVGs"} (.zip)`;
    }
    if (jobs.length === 0) {
      productionList.append(element("p", "shopify-production-empty", "No paid Shopify designs are waiting for production."));
      return;
    }
    for (const job of jobs) productionList.append(renderProductionJob(job));
  }

  async function loadProduction(options = {}) {
    if (!embeddedContext || !productionCount || !productionList) return;
    productionCount.textContent = "Loading production queue…";
    if (refreshProductionButton) refreshProductionButton.disabled = true;
    try {
      let reconciliation = null;
      if (options.reconcile) {
        reconciliation = await jsonRequest("/api/v1/shopify/orders/reconcile", {
          method: "POST",
        });
      }
      const jobs = await jsonRequest("/api/v1/production/jobs");
      if (reconciliation && reconciliation.disposition !== "no_recovery_needed") {
        showProductionMessage(
          `Recovered ${reconciliation.createdJobCount} paid ${reconciliation.createdJobCount === 1 ? "job" : "jobs"} from Shopify.`,
          reconciliation.openIssueCount > 0,
        );
      } else if (!options.preserveMessage) {
        clearProductionMessage();
      }
      renderProduction(jobs);
      await loadOnboarding();
    } catch (caught) {
      productionCount.textContent = "Production queue unavailable";
      showProductionMessage(friendlyError(caught instanceof Error ? caught.message : ""), true);
    } finally {
      if (refreshProductionButton) refreshProductionButton.disabled = false;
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
        loadFee(),
        loadTemplates(),
        loadProduction(),
      ]);
      workspaceInitialized = true;
      await loadOnboarding();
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

  refreshProductionButton?.addEventListener("click", () => {
    void loadProduction({ reconcile: true });
  });

  batchPrepareButton?.addEventListener("click", () => {
    void prepareAndExportQueuedJobs();
  });

  batchDownloadButton?.addEventListener("click", () => {
    void downloadBatchProductionZip();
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

  chooseFeeButton?.addEventListener("click", async () => {
    if (!globalThis.shopify?.resourcePicker) return;
    chooseFeeButton.disabled = true;
    try {
      // App Bridge picker: Shopify returns the merchant's own product and variant ids.
      const selection = await globalThis.shopify.resourcePicker({ type: "variant", action: "select", multiple: false });
      const variantId = selection?.[0]?.id;
      if (!variantId) {
        chooseFeeButton.disabled = false;
        return;
      }
      await saveFee(variantId);
    } catch {
      chooseFeeButton.disabled = false;
    }
  });

  clearFeeButton?.addEventListener("click", () => {
    clearFeeButton.disabled = true;
    void saveFee(null);
  });

  void bootstrap();
})();
