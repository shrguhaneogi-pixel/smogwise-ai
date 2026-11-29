"use client";

import { Dialog } from "radix-ui";
import { ChevronDown, FlaskConical, MapPin, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { DEFAULT_PLACE } from "@/lib/constants";
import { placeSchema, type Place } from "@/lib/schemas";

const resultsSchema = z.object({ places: z.array(placeSchema).max(8) });

export function LocationPicker({ place, mode, onSelect }: {
  place: Place;
  mode: "live" | "demo";
  onSelect: (place: Place, mode: "live" | "demo") => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const searchField = useRef<HTMLInputElement>(null);
  useEffect(() => () => request.current?.abort(), []);

  function onOpenChange(value: boolean) {
    setOpen(value);
    if (!value) {
      request.current?.abort();
      setQuery("");
      setResults(null);
      setError("");
      setSearching(false);
    }
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const city = query.trim();
    if (city.length < 2) {
      setError("Enter at least two characters.");
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setSearching(true);
    setError("");
    setResults(null);
    try {
      const response = await fetch(`/api/locations?${new URLSearchParams({ q: city })}`, { signal: controller.signal });
      if (response.status === 400) {
        const body = await response.json().catch(() => null) as { error?: unknown } | null;
        if (!controller.signal.aborted) {
          setError(typeof body?.error === "string" ? body.error : "Enter a valid city name between 2 and 70 characters.");
        }
        return;
      }
      if (!response.ok) throw new Error();
      const { places } = resultsSchema.parse(await response.json());
      if (!controller.signal.aborted) setResults(places);
    } catch {
      if (!controller.signal.aborted) setError("City search is unavailable. Try again in a moment.");
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }

  function select(selected: Place, nextMode: "live" | "demo") {
    onSelect(selected, nextMode);
    onOpenChange(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>
        <Button variant="outline" className="location-trigger" aria-label={`Change city, currently ${place.name}, ${place.country}`}>
          <MapPin aria-hidden="true" size={18} />
          <span>{place.name}, {place.country}</span>
          <ChevronDown aria-hidden="true" size={15} />
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-panel" onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchField.current?.focus();
        }}>
          <div className="dialog-heading">
            <Dialog.Title>Change city</Dialog.Title>
            <Dialog.Close asChild><Button variant="plain" aria-label="Close city picker"><X aria-hidden="true" size={20} /></Button></Dialog.Close>
          </div>
          <Dialog.Description>Choose a city to see its regional air quality forecast.</Dialog.Description>
          <form className="city-search" onSubmit={search}>
            <label htmlFor="city-search" className="sr-only">City name</label>
            <input ref={searchField} id="city-search" name="city" type="search" autoComplete="off" spellCheck={false} placeholder="Search for a city, e.g. Kolkata…" value={query} maxLength={70} onChange={(event) => setQuery(event.target.value)} />
            <Button type="submit" disabled={searching}><Search aria-hidden="true" size={16} /> Search</Button>
          </form>
          <p role="status" className="sr-only">
            {searching ? "Searching for cities." : results ? (results.length ? `${results.length} ${results.length === 1 ? "city" : "cities"} found.` : "No cities found.") : ""}
          </p>
          {searching && <p>Searching for cities…</p>}
          {error && <p role="alert" className="error">{error}</p>}
          {results && (results.length ? (
            <ul className="city-results" aria-label="City results">
              {results.map((result) => (
                <li key={result.id}>
                  <Button variant="plain" onClick={() => select(result, "live")}>
                    <MapPin aria-hidden="true" size={17} />
                    <span><strong>{result.name}</strong><small>{[result.region, result.country].filter(Boolean).join(", ")}</small></span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : <p>No cities found. Try a different spelling.</p>)}
          <div className="city-demo">
            {mode === "demo" && <Button variant="outline" onClick={() => select(place, "live")}>Use live forecast</Button>}
            {mode === "live" && <Button variant="plain" onClick={() => select(DEFAULT_PLACE, "demo")}><FlaskConical aria-hidden="true" size={16} /> Try illustrative Kolkata data</Button>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
