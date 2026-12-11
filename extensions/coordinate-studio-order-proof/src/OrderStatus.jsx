import "@shopify/ui-extensions/preact";
import {render} from "preact";

import {ProofBlock} from "./ProofBlock.jsx";

async function extension() {
  render(<ProofBlock />, document.body);
}

export default extension;
