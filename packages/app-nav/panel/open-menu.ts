/** An open menu anywhere in the page. The click or key that closes it does not also hide a floating panel. */
export function isMenuOpen(): boolean {
  return document.querySelector("[role='menu'][data-state='open']") !== null;
}
