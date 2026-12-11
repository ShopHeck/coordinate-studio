import {useEffect, useState} from "preact/hooks";

import {designReferences, fetchProofs} from "./proofs.js";

/**
 * Renders the approved engraving proof for every personalized line. Renders
 * nothing for orders without Coordinate Studio designs.
 */
export function ProofBlock() {
  const references = designReferences(shopify.lines.value);
  const key = references.join(",");
  const [state, setState] = useState({status: "idle", proofs: []});

  useEffect(() => {
    const wanted = key ? key.split(",") : [];
    if (wanted.length === 0) return undefined;
    let cancelled = false;
    setState({status: "loading", proofs: []});
    (async () => {
      try {
        const token = await shopify.sessionToken.get();
        const proofs = await fetchProofs({token, references: wanted, fetchImpl: fetch});
        if (!cancelled) setState({status: "ready", proofs});
      } catch {
        if (!cancelled) setState({status: "error", proofs: []});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key]);

  if (references.length === 0) return null;
  if (state.status === "ready" && state.proofs.length === 0) return null;

  return (
    <s-section heading="Your engraving proof">
      <s-stack gap="base">
        {state.status === "loading" || state.status === "idle" ? (
          <s-text color="subdued">Loading your approved design…</s-text>
        ) : null}
        {state.status === "error" ? (
          <s-text color="subdued">
            Your approved design is saved with your order. Contact the store if you need a copy.
          </s-text>
        ) : null}
        {state.proofs.map((proof) => (
          <s-box key={proof.reference} maxInlineSize="360px">
            <s-image src={proof.url} alt={proof.altText} aspectRatio={proof.aspectRatio} inlineSize="fill" objectFit="contain" />
          </s-box>
        ))}
        {state.status === "ready" ? (
          <s-text color="subdued">This is exactly what will be engraved.</s-text>
        ) : null}
      </s-stack>
    </s-section>
  );
}
