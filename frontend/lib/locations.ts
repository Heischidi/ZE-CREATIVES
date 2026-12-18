export const NIGERIAN_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "FCT - Abuja",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
] as const;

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

/**
 * Combines address details, state/city, and optionally country into one display string.
 */
export function composeLocationValue(
  parts: LocationParts,
  includeCountry = true
): string {
  const segments = [
    parts.address.trim(),
    parts.state.trim(),
    ...(includeCountry ? [parts.country.trim()] : []),
  ].filter(Boolean);
  return segments.join(", ");
}

/**
 * Restores `{ country, state, address }` from stored `location` and `country` strings.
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

  if (!resolvedState && tokens.length > 0) {
    resolvedState = tokens.pop() || "";
  }

  const resolvedAddress = tokens.join(", ");
  return {
    country: resolvedCountry,
    state: resolvedState,
    address: resolvedAddress,
  };
}
