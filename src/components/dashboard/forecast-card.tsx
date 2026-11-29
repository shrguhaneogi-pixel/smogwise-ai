import { BarChart3, CalendarClock, CloudOff, Info } from "lucide-react";
import { formatHour, lowerWindow, windowLabel } from "@/lib/forecast";
import type { Forecast } from "@/lib/schemas";

function ForecastChart({ forecast }: { forecast: Forecast }) {
  const { hours, timezone } = forecast;
  const values = hours.flatMap(({ aqi }) => aqi === null ? [] : [aqi]);
  const spread = Math.max(50, Math.max(...values) - Math.min(...values));
  const step = Math.max(10, Math.ceil(spread / 50) * 10);
  const low = Math.max(0, Math.floor((Math.min(...values) - step * 0.4) / step) * step);
  const high = Math.max(low + step * 4, Math.ceil((Math.max(...values) + step * 0.4) / step) * step);
  const ticks = Array.from({ length: (high - low) / step + 1 }, (_, index) => high - index * step);
  const chart = { left: 52, right: 730, top: 10, bottom: 192 };
  const x = (index: number) => chart.left + (chart.right - chart.left) * index / Math.max(1, hours.length - 1);
  const y = (aqi: number) => chart.bottom - (aqi - low) / (high - low) * (chart.bottom - chart.top);
  const segments: [number, number][][] = [[]];
  for (const [index, { aqi }] of hours.entries()) {
    const segment = segments[segments.length - 1];
    if (aqi !== null) segment.push([x(index), y(aqi)]);
    else if (segment.length) segments.push([]);
  }
  const labels = hours.map(({ time }, index) => ({ time, index })).filter(({ index }) => index % 4 === 0 || index === hours.length - 1);

  return (
    <div className="chart-frame" aria-hidden="true">
        <svg viewBox="0 0 748 219" preserveAspectRatio="none" className="chart-plot">
          <defs><linearGradient id="area-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#bdd9ba" stopOpacity=".8" /><stop offset="100%" stopColor="#e3eee1" stopOpacity=".72" /></linearGradient></defs>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={chart.left} x2={chart.right} y1={y(tick)} y2={y(tick)} className="chart-grid" />
              <text x={chart.left - 9} y={y(tick) + 4} textAnchor="end">{tick}</text>
            </g>
          ))}
          {labels.map(({ index }) => <line key={index} x1={x(index)} x2={x(index)} y1={chart.top} y2={chart.bottom} className="chart-grid" />)}
          {segments.filter((segment) => segment.length).map((segment) => {
            const points = segment.map(([pointX, pointY]) => `${pointX},${pointY}`).join(" ");
            return (
              <g key={segment[0][0]}>
                <polygon points={`${segment[0][0]},${chart.bottom} ${points} ${segment[segment.length - 1][0]},${chart.bottom}`} fill="url(#area-fill)" />
                <polyline points={points} className="chart-line" />
                {segment.map(([pointX, pointY]) => <circle key={pointX} cx={pointX} cy={pointY} r={3.1} className="chart-point" />)}
              </g>
            );
          })}
          <text transform="rotate(-90 13 108)" x="13" y="108" textAnchor="middle">AQI</text>
          {labels.map(({ time, index }) => <text key={time} x={x(index)} y="212" textAnchor="middle">{formatHour(time, timezone, true)}</text>)}
        </svg>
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
