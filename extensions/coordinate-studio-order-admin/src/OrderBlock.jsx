import "@shopify/ui-extensions/preact";
import {render} from "preact";
import {useEffect, useState} from "preact/hooks";

import {numericOrderId, orderModel} from "./order.js";

async function extension() {
  render(<OrderBlock />, document.body);
}

export default extension;

function OrderBlock() {
  const orderId = numericOrderId(shopify.data.selected[0]?.id);
  const [state, setState] = useState({status: "loading", order: null});

  useEffect(() => {
    if (!orderId) {
      setState({status: "empty", order: null});
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        // Relative URLs resolve against the app URL; Shopify adds the ID token.
        const response = await fetch(`/api/v1/shopify/orders/${orderId}/design-proofs`);
        if (!response.ok) throw new Error(String(response.status));
        const order = orderModel(await response.json());
        if (!cancelled) setState({status: order ? "ready" : "empty", order});
      } catch {
        if (!cancelled) setState({status: "error", order: null});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (state.status === "loading") {
    return (
      <s-admin-block heading="Coordinate Studio">
        <s-spinner accessibilityLabel="Loading personalization" />
      </s-admin-block>
    );
  }
  if (state.status === "error") {
    return (
      <s-admin-block heading="Coordinate Studio">
        <s-text color="subdued">Production details are unavailable right now.</s-text>
      </s-admin-block>
    );
  }
  if (state.status === "empty" || !state.order) {
    return (
      <s-admin-block heading="Coordinate Studio" collapsedSummary="No personalized items">
        <s-text color="subdued">No Coordinate Studio designs on this order.</s-text>
      </s-admin-block>
    );
  }

  const {order} = state;
  return (
    <s-admin-block heading="Coordinate Studio" collapsedSummary={`${order.items.length} personalized item${order.items.length === 1 ? "" : "s"}`}>
      <s-stack gap="base">
        {order.issues ? <s-banner tone="warning">{order.issues}</s-banner> : null}
        {order.items.map((item) => (
          <s-stack key={item.key} direction="inline" gap="base" alignItems="center">
            {item.proofUrl ? (
              <s-box inlineSize="160px">
                <s-image src={item.proofUrl} alt={`Approved proof for ${item.productName}`} />
              </s-box>
            ) : null}
            <s-stack gap="small-200">
              <s-text type="strong">{item.productName} × {item.quantity}</s-text>
              <s-badge tone={item.status.tone}>{item.status.label}</s-badge>
            </s-stack>
          </s-stack>
        ))}
        <s-link href="/shopify">Open production queue</s-link>
      </s-stack>
    </s-admin-block>
  );
}
