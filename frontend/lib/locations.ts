import {
  NIGERIAN_STATES,
  NIGERIA_STATE_LGAS,
  NIGERIA_POPULAR_AREAS,
  getNigerianLocationsForState,
  type NigerianState,
} from "./nigeriaLgas";

export {
  NIGERIAN_STATES,
  NIGERIA_STATE_LGAS,
  NIGERIA_POPULAR_AREAS,
  getNigerianLocationsForState,
  type NigerianState,
};

export const COUNTRIES = [
  "Nigeria",
  "Ghana",
  "Kenya",
  "South Africa",
  "Egypt",
  "Rwanda",
  "Senegal",
  "Tanzania",
  "Uganda",
  "Cameroon",
  "Côte d'Ivoire",
  "Ethiopia",
  "Morocco",
  "United Kingdom",
  "United States",
  "Canada",
  "United Arab Emirates",
  "Germany",
  "France",
  "Netherlands",
  "Australia",
  "India",
  "Other",
] as const;

export interface LocationParts {
  country: string;
  state: string;
  lga?: string;
  address: string;
}

const KNOWN_COUNTRY_SET = new Set(COUNTRIES.map((c) => c.toLowerCase()));

function matchNigerianState(token: string): string | null {
  const clean = token.trim().toLowerCase().replace(/\s+state$/i, "");
  if (!clean) return null;
  if (
    clean === "abuja" ||
    clean === "fct" ||
    clean === "fct abuja" ||
    clean === "fct - abuja" ||
    clean === "federal capital territory"
  ) {
    return "FCT - Abuja";
  }
  const found = NIGERIAN_STATES.find((st) => st.toLowerCase() === clean);
  return found || null;
}

function matchNigerianLgaOrArea(state: string, token: string): string | null {
  const clean = token.trim().toLowerCase().replace(/\s+lga$/i, "");
  if (!clean) return null;
  if (state === "Lagos" && (clean === "vi" || clean === "victoria island")) {
    return "Victoria Island (VI)";
  }
  if (state === "Lagos" && clean === "vgc") {
    return "VGC (Victoria Garden City)";
  }
  const { all } = getNigerianLocationsForState(state);
  const found = all.find((item) => item.toLowerCase() === clean);
  return found || null;
}

/**
 * Combines address details, LGA/area, state/city, and optionally country into one display string.
 */
export function composeLocationValue(
  parts: LocationParts,
  includeCountry = true
): string {
  const segments = [
    parts.address.trim(),
    (parts.lga || "").trim(),
    parts.state.trim(),
    ...(includeCountry ? [parts.country.trim()] : []),
  ].filter(Boolean);
  return segments.join(", ");
}

/**
 * Restores `{ country, state, lga, address }` from stored `location` and `country` strings.
 */
export function parseLocationValue(
  location?: string | null,
  country?: string | null
): LocationParts {
  let resolvedCountry = (country || "").trim();
  const rawLocation = (location || "").trim();

  if (!rawLocation) {
    return {
      country: resolvedCountry,
      state: "",
      lga: "",
      address: "",
    };
  }

  const tokens = rawLocation
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length > 0) {
    const lastLower = tokens[tokens.length - 1].toLowerCase();
    if (KNOWN_COUNTRY_SET.has(lastLower)) {
      if (!resolvedCountry) {
        const matched = COUNTRIES.find((c) => c.toLowerCase() === lastLower);
        resolvedCountry = matched || tokens[tokens.length - 1];
      }
      tokens.pop();
    }
  }

  // Try matching a Nigerian state in the tokens (typically last remaining token)
  let resolvedState = "";
  for (let i = tokens.length - 1; i >= 0; i--) {
    const matchedState = matchNigerianState(tokens[i]);
    if (matchedState) {
      resolvedState = matchedState;
      if (!resolvedCountry) {
        resolvedCountry = "Nigeria";
      }
      tokens.splice(i, 1);
      break;
    }
  }

  // Try matching a Nigerian LGA or popular area inside the resolved state
  let resolvedLga = "";
  if (resolvedCountry === "Nigeria" && resolvedState) {
    for (let i = tokens.length - 1; i >= 0; i--) {
      const matchedLga = matchNigerianLgaOrArea(resolvedState, tokens[i]);
      if (matchedLga) {
        resolvedLga = matchedLga;
        tokens.splice(i, 1);
        break;
      }
    }
  }

  if (!resolvedState && tokens.length > 0) {
    resolvedState = tokens.pop() || "";
  }

  const resolvedAddress = tokens.join(", ");
  return {
    country: resolvedCountry,
    state: resolvedState,
    lga: resolvedLga,
    address: resolvedAddress,
  };
}
