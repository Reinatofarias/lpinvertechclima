// Cada página com captura própria guarda se o lead já preencheu o popup.
export function getLeadStorageKey(pathname: string): string {
  if (pathname.includes("pmoc-palmas")) return "invertech_lead_captured_pmoc";
  return "invertech_lead_captured_main";
}

export function getPageName(pathname: string): string {
  if (pathname.includes("pmoc-palmas")) return "PMOC Palmas";
  return "Principal";
}
