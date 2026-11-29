import { MapPin, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AQI_CATEGORIES, aqiCategory, formatHour } from "@/lib/forecast";
import type { Forecast, Place } from "@/lib/schemas";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export function AirCard({ place, forecast, pending, generating, unavailable, onRefresh }: {
  place: Place;
  forecast: Forecast | null;
  pending: boolean;
  generating: boolean;
  unavailable: boolean;
  onRefresh: () => void;
}) {
  const aqi = forecast?.current?.aqi ?? null;
  const category = aqiCategory(aqi);
  const categoryIndex = category ? AQI_CATEGORIES.indexOf(category) : -1;
  const previous = AQI_CATEGORIES[categoryIndex - 1]?.max ?? 0;
  const part = category && aqi !== null ? Math.max(0.05, Math.min(0.95, (aqi - previous) / ((categoryIndex === 5 ? 500 : category.max) - previous))) : 0;
  const status = forecast?.status === "demo" ? "Illustrative data" : forecast?.status === "stale" ? "Cached estimate" : forecast ? "Modeled estimate" : pending ? "Loading forecast" : "Unavailable";

  return (
    <section className="panel air-card" aria-labelledby="city-heading">
      <div className="panel-heading air-heading">
        <h2 id="city-heading"><MapPin aria-hidden="true" size={22} /> {place.name}, {place.country}</h2>
        <span className={`badge ${forecast?.status === "stale" || unavailable ? "badge--muted" : ""}`}>{status}</span>
      </div>
      <div className="aqi-reading">
        <strong className="aqi-number">{aqi ?? <><span aria-hidden="true">—</span><span className="sr-only">AQI unavailable</span></>}</strong>
        <p>US Air Quality Index (AQI)</p>
        <span className={`severity severity--${category?.tone ?? "unknown"}`}>{category?.label ?? "No AQI reading"}</span>
      </div>
      <div className="aqi-scale" aria-hidden="true">
        <div className="scale-labels">{AQI_CATEGORIES.map(({ short }) => <span key={short}>{short}</span>)}</div>
        <div className="scale-track">
          {AQI_CATEGORIES.map(({ short, color }) => <span key={short} style={{ backgroundColor: color }} />)}
          {category && <i className="scale-marker" style={{ left: `${(categoryIndex + part) * 100 / AQI_CATEGORIES.length}%` }} />}
        </div>
        <div className="scale-ranges">{AQI_CATEGORIES.map(({ range }) => <span key={range}>{range}</span>)}</div>
      </div>
      <dl className="pollutants">
        <div><dt>PM<sub>2.5</sub></dt><dd>{forecast?.current?.pm25 != null ? <><strong>{number.format(forecast.current.pm25)}</strong> µg/m³</> : "Unavailable"}</dd></div>
        <div><dt>PM<sub>10</sub></dt><dd>{forecast?.current?.pm10 != null ? <><strong>{number.format(forecast.current.pm10)}</strong> µg/m³</> : "Unavailable"}</dd></div>
      </dl>
      <div className="reading-detail">
        <span role="status">{pending ? "Checking live conditions…" : unavailable ? "Live data unavailable" : forecast?.current && forecast.status !== "demo" ? `Estimate at ${formatHour(forecast.current.time, forecast.timezone)} local time` : forecast?.status === "demo" ? "Sample concentrations" : "Current estimate unavailable"}</span>
        {forecast?.status !== "demo" || unavailable ? <Button variant="plain" className="refresh-button" onClick={onRefresh} disabled={pending || generating}><RefreshCw aria-hidden="true" size={14} /> Refresh</Button> : null}
      </div>
    </section>
  );
}
