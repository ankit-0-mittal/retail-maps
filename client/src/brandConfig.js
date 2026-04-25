/**
 * Brand configuration mapping brand codes to real brand identities.
 * Uses Clearbit Logo API for real brand logos.
 */

export const BRAND_MAP = {
  HD: {
    name: "The Home Depot",
    domain: "homedepot.com",
    color: "#f96302",
    bgColor: "#fff3e6",
  },
  L: {
    name: "Lowe's",
    domain: "lowes.com",
    color: "#004990",
    bgColor: "#e6f0fa",
  },
  M: {
    name: "Menards",
    domain: "menards.com",
    color: "#0053a0",
    bgColor: "#e6f0fa",
  },
  W: {
    name: "Walmart",
    domain: "walmart.com",
    color: "#0071ce",
    bgColor: "#e6f4ff",
  },
  DT: {
    name: "Dollar Tree",
    domain: "dollartree.com",
    color: "#00853f",
    bgColor: "#e6f7ef",
  },
  FD: {
    name: "Family Dollar",
    domain: "familydollar.com",
    color: "#e31837",
    bgColor: "#fde8eb",
  },
  SG: {
    name: "Sam's Club",
    domain: "samsclub.com",
    color: "#00857d",
    bgColor: "#e6f5f4",
  },
  HFT: {
    name: "Harbor Freight Tools",
    domain: "harborfreight.com",
    color: "#d02029",
    bgColor: "#fde8e9",
  },
  AH: {
    name: "Ace Hardware",
    domain: "acehardware.com",
    color: "#d40029",
    bgColor: "#ffe6ea",
  },
  BCF: {
    name: "Burlington",
    domain: "burlington.com",
    color: "#cc0000",
    bgColor: "#ffe6e6",
  },
  TVC: {
    name: "TVC",
    domain: null,
    color: "#6b21a8",
    bgColor: "#f3e8ff",
  },
  FAHS: {
    name: "Farm & Home Supply",
    domain: null,
    color: "#166534",
    bgColor: "#dcfce7",
  },
  DIB: {
    name: "DIB",
    domain: null,
    color: "#0369a1",
    bgColor: "#e0f2fe",
  },
};

/**
 * Get brand config for a given brand code.
 * Falls back to a generated config using the code itself.
 */
export function getBrandConfig(code) {
  const upperCode = code?.toUpperCase?.() || "?";
  if (BRAND_MAP[upperCode]) {
    return BRAND_MAP[upperCode];
  }

  // Fallback for unknown brands
  const hash = upperCode
    .split("")
    .reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const fallbackColors = [
    { color: "#0f766e", bgColor: "#ccfbf1" },
    { color: "#b45309", bgColor: "#fef3c7" },
    { color: "#be123c", bgColor: "#ffe4e6" },
    { color: "#4338ca", bgColor: "#e0e7ff" },
    { color: "#047857", bgColor: "#d1fae5" },
  ];
  const pick = fallbackColors[hash % fallbackColors.length];

  return {
    name: upperCode,
    domain: null,
    color: pick.color,
    bgColor: pick.bgColor,
  };
}

/**
 * Get logo URL for a brand. Uses Clearbit Logo API.
 * Returns null if no domain is known.
 */
export function getBrandLogoUrl(code) {
  const config = getBrandConfig(code);
  if (!config.domain) return null;
  return `https://logo.clearbit.com/${config.domain}`;
}

/**
 * Get a deterministic color for a brand code (for markers).
 */
export function getBrandColor(code) {
  return getBrandConfig(code).color;
}

