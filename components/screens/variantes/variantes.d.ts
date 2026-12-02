/** Tipos de los módulos copiados de los mockups (JS literal). */
export interface VarianteMockup {
  id: string;
  label: string;
  html: string;
  css: string;
  onShow(root: HTMLElement): void;
  onHide(): void;
}
