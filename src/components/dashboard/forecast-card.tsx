import { BarChart3, CalendarClock, CloudOff, Info } from "lucide-react";
import { formatHour, lowerWindow, windowLabel } from "@/lib/forecast";
import type { Forecast } from "@/lib/schemas";

function roundCoord(value: number) {
  return Number(value.toFixed(1));
}

function ForecastChart({ forecast }: { forecast: Forecast }) {
  const { hours, timezone } = forecast;
  const values = hours.flatMap(({ aqi }) => aqi === null ? [] : [aqi]);
  const spread = Math.max(50, Math.max(...values) - Math.min(...values));
  const step = Math.max(10, Math.ceil(spread / 50) * 10);
  const low = Math.max(0, Math.floor((Math.min(...values) - step * 0.4) / step) * step);
  const high = Math.max(low + step * 4, Math.ceil((Math.max(...values) + step * 0.4) / step) * step);
  const ticks = Array.from({ length: (high - low) / step + 1 }, (_, index) => high - index * step);
  const maxIndex = Math.max(1, hours.length - 1);
  const xPct = (index: number) => (hours.length === 1 ? 50 : (index / maxIndex) * 100);
  const yPct = (aqi: number) => ((high - aqi) / (high - low)) * 100;
  const segments: [number, number][][] = [[]];
  const pointsList: { key: number; left: number; top: number }[] = [];
  for (const [index, { time, aqi }] of hours.entries()) {
    const segment = segments[segments.length - 1];
    if (aqi !== null) {
      const left = xPct(index);
      const top = yPct(aqi);
      segment.push([roundCoord(left * 10), roundCoord(top * 4)]);
      pointsList.push({ key: time, left: roundCoord(left), top: roundCoord(top) });
    } else if (segment.length) segments.push([]);
  }
  const labels = hours
    .map(({ time }, index) => ({ time, index }))
    .filter(({ index }) => index === 0 || index === hours.length - 1 || (index % 4 === 0 && hours.length - 1 - index >= 4));

  return (
    <div className="chart-frame" aria-hidden="true">
      <div className="chart-y-title">AQI</div>
      <div className="chart-y-axis">
        {ticks.map((tick) => (
          <span key={tick} style={{ top: `${roundCoord(yPct(tick))}%` }}>{tick}</span>
        ))}
      </div>
      <div className="chart-plot-area">
        <svg viewBox="0 0 1000 400" preserveAspectRatio="none" className="chart-plot">
          <defs><linearGradient id="area-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#bdd9ba" stopOpacity=".8" /><stop offset="100%" stopColor="#e3eee1" stopOpacity=".72" /></linearGradient></defs>
          {ticks.map((tick) => {
            const tickY = roundCoord(yPct(tick) * 4);
            return <line key={tick} x1={0} x2={1000} y1={tickY} y2={tickY} className="chart-grid" />;
          })}
          {labels.map(({ index }) => {
            const labelX = roundCoord(xPct(index) * 10);
            return <line key={index} x1={labelX} x2={labelX} y1={0} y2={400} className="chart-grid" />;
          })}
          {segments.filter((segment) => segment.length).map((segment) => {
            const points = segment.map(([pointX, pointY]) => `${pointX},${pointY}`).join(" ");
            return (
              <g key={segment[0][0]}>
                <polygon points={`${segment[0][0]},400 ${points} ${segment[segment.length - 1][0]},400`} fill="url(#area-fill)" />
                <polyline points={points} className="chart-line" />
              </g>
            );
          })}
        </svg>
        {pointsList.map((point) => (
          <span key={point.key} className="chart-dot" style={{ left: `${point.left}%`, top: `${point.top}%` }} />
        ))}
      </div>
      <div className="chart-x-axis">
        {labels.map(({ time, index }, labelIndex) => (
          <span
            key={time}
            className={labels.length > 1 ? (labelIndex === 0 ? "chart-x-start" : labelIndex === labels.length - 1 ? "chart-x-end" : undefined) : undefined}
            style={{ left: `${roundCoord(xPct(index))}%` }}
          >
            {formatHour(time, timezone, true)}
          </span>
        ))}
      </div>
    </div>
  );
}

function HourlyValues({ forecast: { status, hours, timezone } }: { forecast: Forecast }) {
  return (
    <details className="hourly-details">
      <summary>View hourly values <span>· local time</span></summary>
      <div className="hourly-table" role="region" aria-label="Scrollable hourly values" tabIndex={0}>
        <table>
          <caption className="sr-only">{status === "demo" ? "Illustrative" : "Modeled"} hourly US AQI and particle concentrations in {timezone}</caption>
          <thead><tr><th scope="col">Time</th><th scope="col">US AQI</th><th scope="col">PM2.5 (µg/m³)</th><th scope="col">PM10 (µg/m³)</th></tr></thead>
          <tbody>{hours.map((reading) => <tr key={reading.time}><th scope="row">{formatHour(reading.time, timezone)}</th><td>{reading.aqi ?? "—"}</td><td>{reading.pm25 ?? "—"}</td><td>{reading.pm10 ?? "—"}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

export function ForecastCard({ forecast, now, pending }: { forecast: Forecast | null; now: number; pending: boolean }) {
  const hasReadings = forecast?.hours.some(({ aqi }) => aqi !== null);
  const window = forecast && lowerWindow(forecast, now);

  return (
    <section className="panel forecast-card" aria-labelledby="forecast-heading" aria-busy={pending}>
      <div className="panel-heading">
        <h2 id="forecast-heading"><BarChart3 aria-hidden="true" size={23} /> Today’s hourly forecast</h2>
        {forecast && <span className="forecast-zone">{forecast.status === "demo" ? "Example day" : forecast.timezone.replaceAll("_", " ")}</span>}
      </div>
      {forecast && hasReadings ? <ForecastChart forecast={forecast} /> : (
        <div className="chart-empty"><CloudOff aria-hidden="true" size={30} /><p>{pending ? "Loading the hourly forecast…" : "Hourly US AQI is unavailable."}</p></div>
      )}
      {forecast && <HourlyValues forecast={forecast} />}
      <div className="forecast-insight">
        {window ? <CalendarClock aria-hidden="true" size={23} /> : <Info aria-hidden="true" size={21} />}
        <div>
          <p>{window && forecast ? <><strong>Lower forecast window</strong> {windowLabel(window, forecast.timezone)} · US AQI up to {window.peak}</> : <strong>{forecast?.status === "stale" ? "This forecast is cached" : "Check local conditions"}</strong>}</p>
          <p>{window ? "A relative dip can still have elevated pollution. Check local advisories." : "Regional estimates can miss neighborhood conditions and change throughout the day."}</p>
        </div>
      </div>
    </section>
  );
}
