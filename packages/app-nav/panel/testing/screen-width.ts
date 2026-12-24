import { vi } from "vitest";

const WIDE_STYLES = ".md\\:hidden { display: none }";

/** Stands for a window of this width. jsdom applies no media query, so the styles of a wide one are added here. */
export function setScreenWidth(width: number): void {
  window.innerWidth = width;
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  document.head.innerHTML = width >= 768 ? `<style>${WIDE_STYLES}</style>` : "";
}
