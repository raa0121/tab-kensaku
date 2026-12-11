import { createPicker } from "./picker";

const ctxToken = new URLSearchParams(location.search).get("ctx") ?? undefined;
createPicker(document.body, { variant: "popup", ctxToken, close: () => window.close() });
