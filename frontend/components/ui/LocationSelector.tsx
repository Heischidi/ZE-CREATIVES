"use client";

import React from "react";
import { MapPin } from "lucide-react";
import {
  COUNTRIES,
  NIGERIAN_STATES,
  LocationParts,
  composeLocationValue,
  getNigerianLocationsForState,
} from "@/lib/locations";

interface LocationSelectorProps {
  country: string;
  state: string;
  lga?: string;
  address: string;
  onChange: (next: LocationParts) => void;
  label?: string;
  optional?: boolean;
  variant?: "glass" | "panel";
  addressPlaceholder?: string;
}

export function LocationSelector({
  country,
  state,
  lga = "",
  address,
  onChange,
  label = "Location",
  optional = false,
  variant = "glass",
  addressPlaceholder = "Street address, area, or landmark (e.g. 14 Admiralty Way)",
}: LocationSelectorProps) {
  const inputClass =
    variant === "glass"
      ? "w-full rounded-2xl glass-input px-4 py-3 text-sm"
      : "w-full rounded-2xl bg-[#FCFAFF] border border-[#EAE1FF] px-4 py-3 text-sm text-[#171526] placeholder:text-[#77738D]/70 outline-none focus:border-[#7952F5]";

  const wrapperClass =
    variant === "glass"
      ? "p-4 rounded-2xl glass-panel space-y-3.5"
      : "p-4 rounded-2xl bg-[#FCFAFF]/80 border border-[#EAE1FF] space-y-3.5";

  const isNigeria = country === "Nigeria";
  const stateOptions =
    isNigeria && state ? getNigerianLocationsForState(state) : null;
  const showAddressField = isNigeria ? Boolean(state) : Boolean(country);
  const preview = composeLocationValue({ country, state, lga, address }, true);

  const dynamicAddressPlaceholder =
    isNigeria && state && lga
      ? `Street address or landmark in ${lga}, ${state}`
      : isNigeria && state
      ? `Street address or landmark in ${state}`
      : addressPlaceholder;

  const handleCountryChange = (nextCountry: string) => {
    const isNextNigeria = nextCountry === "Nigeria";
    const keepState =
      isNextNigeria &&
      NIGERIAN_STATES.includes(state as (typeof NIGERIAN_STATES)[number]);

    onChange({
      country: nextCountry,
      state: isNextNigeria ? (keepState ? state : "") : isNigeria ? "" : state,
      lga: isNextNigeria && keepState ? lga : "",
      address: nextCountry ? address : "",
    });
  };

  return (
    <div className={wrapperClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#171526]">
          <MapPin className="w-3.5 h-3.5 text-[#7952F5]" />
          {label}
          {optional ? " (Optional)" : ""}
        </span>
        {preview && (
          <span className="text-[11px] font-semibold text-[#7952F5] bg-[#F4F0FF] border border-[#EAE1FF] px-2.5 py-0.5 rounded-full truncate max-w-full">
            {preview}
          </span>
        )}
      </div>

      <div
        className={`grid grid-cols-1 gap-3.5 ${
          isNigeria && state ? "sm:grid-cols-3" : "sm:grid-cols-2"
        }`}
      >
        <div>
          <label className="block text-[11px] font-bold text-[#77738D] uppercase tracking-wider mb-1.5">
            Country
          </label>
          <select
            value={country}
            onChange={(e) => handleCountryChange(e.target.value)}
            className={inputClass}
          >
            <option value="">Select country...</option>
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {isNigeria ? (
          <div>
            <label className="block text-[11px] font-bold text-[#77738D] uppercase tracking-wider mb-1.5">
              State (Nigeria)
            </label>
            <select
              value={state}
              onChange={(e) =>
                onChange({
                  country,
                  state: e.target.value,
                  lga: "",
                  address,
                })
              }
              className={inputClass}
            >
              <option value="">Select a state in Nigeria...</option>
              {NIGERIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        ) : country ? (
          <div>
            <label className="block text-[11px] font-bold text-[#77738D] uppercase tracking-wider mb-1.5">
              State / City
            </label>
            <input
              type="text"
              value={state}
              onChange={(e) =>
                onChange({
                  country,
                  state: e.target.value,
                  lga: "",
                  address,
                })
              }
              placeholder="e.g. Accra, London, New York"
              className={inputClass}
            />
          </div>
        ) : null}

        {isNigeria && state && stateOptions && (
          <div>
            <label className="block text-[11px] font-bold text-[#77738D] uppercase tracking-wider mb-1.5">
              LGA / Area ({state})
            </label>
            <select
              value={lga}
              onChange={(e) =>
                onChange({
                  country,
                  state,
                  lga: e.target.value,
                  address,
                })
              }
              className={inputClass}
            >
              <option value="">Select LGA or area in {state}...</option>
              {stateOptions.popularAreas.length > 0 ? (
                <>
                  <optgroup label="Popular Areas & Districts">
                    {stateOptions.popularAreas.map((area) => (
                      <option key={`area-${area}`} value={area}>
                        {area}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Local Government Areas (LGAs)">
                    {stateOptions.lgas.map((item) => (
                      <option key={`lga-${item}`} value={item}>
                        {item}
                      </option>
                    ))}
                  </optgroup>
                </>
              ) : (
                stateOptions.lgas.map((item) => (
                  <option key={`lga-${item}`} value={item}>
                    {item}
                  </option>
                ))
              )}
            </select>
          </div>
        )}
      </div>

      {isNigeria && !state && (
        <p className="text-[11px] text-[#77738D]">
          Select a state in Nigeria above to choose your LGA / area and enter your address details.
        </p>
      )}

      {showAddressField && (
        <div>
          <label className="block text-[11px] font-bold text-[#77738D] uppercase tracking-wider mb-1.5">
            Address Details
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) =>
              onChange({
                country,
                state,
                lga,
                address: e.target.value,
              })
            }
            placeholder={dynamicAddressPlaceholder}
            className={inputClass}
          />
        </div>
      )}
    </div>
  );
}
