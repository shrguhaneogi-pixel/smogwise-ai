"use client";

import { Wind } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { PlanCard } from "@/components/action-plan/plan-card";
import { ProfileForm } from "@/components/profile/profile-form";
import { CAMS_URL, DEFAULT_PLACE, DEFAULT_PROFILE, GUIDANCE, OPEN_METEO_URL, STORAGE_KEY } from "@/lib/constants";
import { DEMO_FORECAST, localDate } from "@/lib/forecast";
import { forecastChanged, planDateExpired } from "@/lib/plan-validity";
import { buildPlan, selectActions } from "@/lib/recommendation-engine";
import { forecastSchema, placeSchema, planSchema, profileSchema, type Forecast, type Place, type Plan, type Profile } from "@/lib/schemas";
import { AirCard } from "./air-card";
import { ForecastCard } from "./forecast-card";
import { LocationPicker } from "./location-picker";

const storedPreferences = z.object({ place: placeSchema, profile: profileSchema });
const plannerResponse = z.object({ plan: planSchema, forecast: forecastSchema.nullable() });
const seconds = () => Math.floor(Date.now() / 1000);
type SavedPlan = { plan: Plan; profile: Profile; forecast: Forecast | null; outdatedReason?: string };
const examplePlan = (profile: Profile): SavedPlan => ({
  plan: buildPlan(selectActions(profile, DEMO_FORECAST, DEMO_FORECAST.fetchedAt), DEMO_FORECAST),
  profile,
  forecast: DEMO_FORECAST,
});
const INITIAL_PLAN = examplePlan(DEFAULT_PROFILE);

export function Planner() {
  const [place, setPlace] = useState(DEFAULT_PLACE);
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [mode, setMode] = useState<"live" | "demo">("live");
  const [forecast, setForecast] = useState<Forecast | null>(DEMO_FORECAST);
  const [forecastPending, setForecastPending] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [savedPlan, setSavedPlan] = useState<SavedPlan | null>(INITIAL_PLAN);
  const [generating, setGenerating] = useState(false);
  const [planError, setPlanError] = useState("");
  const [now, setNow] = useState(DEMO_FORECAST.fetchedAt);
  const livePlace = useRef(DEFAULT_PLACE);
  const forecastRequest = useRef<AbortController | null>(null);
  const planRequest = useRef<AbortController | null>(null);

  const loadForecast = useCallback(async (selected: Place) => {
    forecastRequest.current?.abort();
    const controller = new AbortController();
    forecastRequest.current = controller;
    setUnavailable(false);
    setForecastPending(true);
    function reconsiderPlan(next: Forecast | null) {
      const checkedAt = seconds();
      setNow(checkedAt);
      setSavedPlan((previous) => {
        if (previous?.plan.source === "demo") return next ? null : previous;
        if (!previous || previous.outdatedReason) return previous;
        return forecastChanged(previous.plan, previous.profile, previous.forecast, next, checkedAt)
          ? { ...previous, outdatedReason: "Air quality has changed." }
          : previous;
      });
    }
    try {
      const params = new URLSearchParams({ latitude: String(selected.latitude), longitude: String(selected.longitude) });
      const response = await fetch(`/api/air-quality?${params}`, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error();
      const data = forecastSchema.parse(await response.json());
      if (!controller.signal.aborted) {
        setForecast(data);
        reconsiderPlan(data);
      }
    } catch {
      if (!controller.signal.aborted) {
        setUnavailable(true);
        setForecast((previous) => previous?.status === "demo" ? previous : null);
        reconsiderPlan(null);
      }
    } finally {
      if (!controller.signal.aborted) setForecastPending(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      let selected = DEFAULT_PLACE;
      try {
        const stored = storedPreferences.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
        if (stored.success) {
          selected = stored.data.place;
          livePlace.current = selected;
          setPlace(selected);
          setProfile(stored.data.profile);
          if (selected.id === DEFAULT_PLACE.id) setSavedPlan(examplePlan(stored.data.profile));
        }
      } catch {
        // Storage can be disabled or contain an older format.
      }
      if (selected.id !== DEFAULT_PLACE.id) {
        setForecast(null);
        setSavedPlan(null);
      }
      setNow(seconds());
      void loadForecast(selected);
    });
    const untilNextMinute = () => 60000 - Date.now() % 60000;
    let timer = window.setTimeout(updateClock, untilNextMinute());
    function updateClock() {
      setNow(seconds());
      window.clearTimeout(timer);
      timer = window.setTimeout(updateClock, untilNextMinute());
    }
    document.addEventListener("visibilitychange", updateClock);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", updateClock);
      forecastRequest.current?.abort();
      planRequest.current?.abort();
    };
  }, [loadForecast]);

  useEffect(() => {
    if (mode !== "live") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !generating) void loadForecast(place);
    }, 600000);
    return () => window.clearInterval(timer);
  }, [generating, loadForecast, mode, place]);

  function save(nextPlace: Place, nextProfile: Profile) {
    if (!profileSchema.safeParse(nextProfile).success) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ place: nextPlace, profile: nextProfile }));
    } catch {
      // Preferences still work in memory when browser storage is unavailable.
    }
  }

  function selectCity(selected: Place, nextMode: "live" | "demo") {
    forecastRequest.current?.abort();
    planRequest.current?.abort();
    setForecastPending(nextMode === "live");
    setUnavailable(false);
    setGenerating(false);
    setPlanError("");
    setPlace(selected);
    setMode(nextMode);
    if (nextMode === "demo") {
      setForecast(DEMO_FORECAST);
      const valid = profileSchema.safeParse(profile);
      setSavedPlan(valid.success ? examplePlan(valid.data) : null);
    } else {
      livePlace.current = selected;
      setForecast(null);
      setSavedPlan(null);
      save(selected, profile);
      void loadForecast(selected);
    }
  }

  function changeProfile(nextProfile: Profile) {
    planRequest.current?.abort();
    setGenerating(false);
    setProfile(nextProfile);
    setSavedPlan((previous) => previous ? { ...previous, outdatedReason: "Your profile has changed." } : null);
    setPlanError("");
    save(livePlace.current, nextProfile);
  }

  async function generate() {
    if (generating) return;
    const input = profileSchema.safeParse(profile);
    if (!input.success) {
      setPlanError("Check your household size and routine times.");
      return;
    }
    forecastRequest.current?.abort();
    setForecastPending(false);
    const controller = new AbortController();
    planRequest.current = controller;
    setGenerating(true);
    setPlanError("");
    try {
      const response = await fetch("/api/generate-plan", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, place, profile: input.data }), signal: controller.signal,
      });
      if (response.status === 429) throw new Error("Please wait a minute before generating another plan.");
      if (!response.ok) throw new Error("The action plan is unavailable. Please try again.");
      const result = plannerResponse.parse(await response.json());
      if (!controller.signal.aborted) {
        setSavedPlan({ ...result, profile: input.data });
        setForecast(result.forecast);
        setUnavailable(!result.forecast);
        setNow(seconds());
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setPlanError(error instanceof Error && !(error instanceof z.ZodError) && error.message.startsWith("Please wait")
          ? error.message : "The action plan is unavailable. Please try again.");
      }
    } finally {
      if (!controller.signal.aborted) setGenerating(false);
    }
  }

  const expired = savedPlan && planDateExpired(savedPlan.plan, savedPlan.forecast, now);
  const outdatedReason = expired ? "This daily plan has expired." : savedPlan?.outdatedReason;
  const belongsToToday = !forecast || forecast.status === "demo" || forecast.localDate === localDate(now, forecast.timezone);
  const displayedForecast = belongsToToday ? forecast : null;

  function checkShareDate() {
    const checkedAt = seconds();
    if (!savedPlan) return false;
    if (!planDateExpired(savedPlan.plan, savedPlan.forecast, checkedAt)) return true;
    setNow(checkedAt);
    return false;
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="site-header">
        <div className="shell header-inner">
          <a href="#main" className="brand"><span className="brand-mark"><Wind size={24} aria-hidden="true" /></span> SmogWise AI</a>
          <nav aria-label="Main navigation"><a href="#air-quality">Air quality</a><a href="#action-plan">Action plan</a></nav>
          <LocationPicker place={place} mode={mode} onSelect={selectCity} />
        </div>
      </header>
      <main className="shell" id="main" tabIndex={-1}>
        <div className="intro">
          <h1>Your clean-air planner</h1>
          <p>Breathe smarter. Live cleaner. Reduce your footprint.</p>
        </div>
        <div className="dashboard-grid" id="air-quality">
          <AirCard place={place} forecast={displayedForecast} pending={forecastPending} generating={generating} unavailable={unavailable || !belongsToToday} onRefresh={() => void loadForecast(place)} />
          <ForecastCard forecast={displayedForecast} now={now} pending={forecastPending} />
          <ProfileForm profile={profile} onChange={changeProfile} onGenerate={generate} busy={generating} error={planError} />
          <PlanCard key={`${place.id}:${mode}`} plan={savedPlan?.plan ?? null} place={place} profile={savedPlan?.profile ?? profile} outdatedReason={outdatedReason} generating={generating} checkingForecast={forecastPending} checkShareDate={checkShareDate} />
        </div>
      </main>
      <footer className="shell site-footer">
        <p><strong>Model &amp; data</strong> Regional estimates from <a href={OPEN_METEO_URL}>Open-Meteo</a> and <a href={CAMS_URL}>Copernicus CAMS</a>. Conditions can vary locally.</p>
        <nav aria-label="Guidance sources"><a href={GUIDANCE.airnow.url}>AQI guidance (PDF)</a><a href={GUIDANCE.indoor.url}>Indoor air guidance</a></nav>
      </footer>
    </>
  );
}
