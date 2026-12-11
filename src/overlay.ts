import { createPicker } from "./picker";

// Injected on every shortcut press; the content-script global survives
// between injections on the same page, which is what makes this a toggle.
const g = globalThis as unknown as { __tabKensaku?: { toggle: () => void } };

if (g.__tabKensaku) {
  g.__tabKensaku.toggle();
} else {
  let host: HTMLElement | null = null;
  let picker: { destroy: () => void } | null = null;
  let previouslyFocused: Element | null = null;

  function close(): void {
    picker?.destroy();
    picker = null;
    host?.remove();
    host = null;
    if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
      previouslyFocused.focus();
    }
    previouslyFocused = null;
  }

  function open(): void {
    previouslyFocused = document.activeElement;
    host = document.createElement("div");
    const shadow = host.attachShadow({ mode: "closed" });
    document.documentElement.append(host);
    picker = createPicker(shadow, { variant: "overlay", close });
  }

  g.__tabKensaku = { toggle: () => (host ? close() : open()) };
  open();
}
