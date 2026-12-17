// Fixed station and endpoints. No player location or client-supplied URL is used.
const station = "KBCB";
const sources = [
  "https://aviationweather.gov/api/data/metar?ids=KBCB&format=json&hours=72",
  "https://api.weather.gov/stations/KBCB/observations?limit=220",
];

function observation(data) {
  const metar = data?.icaoId ? data : null;
  const nws = data?.properties;
  if ((metar?.icaoId ?? nws?.stationId) !== station) return null;
  const at = metar ? metar.obsTime * 1000 : Date.parse(nws.timestamp);
  const age = Date.now() - at;
  if (!Number.isFinite(age) || age < -300000 || age > 72 * 3600000) return null;

  // Ignore remarks (which can mention earlier conditions) and nearby showers.
  const raw = (metar?.rawOb ?? nws?.rawMessage ?? "").split(" RMK")[0];
  const codes = raw
    .split(/\s+/)
    .filter((code) =>
      /^[+-]?(?:MI|PR|BC|DR|BL|SH|TS|FZ)?(?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|HZ|DU|SA|SQ|FC|TS)+$/.test(
        code,
      ),
    )
    .join(" ");
  const cover =
    metar?.cover ||
    raw.match(/\b(?:OVC|VV|BKN|SCT|FEW|CLR|SKC|CAVOK|NSC|NCD)/g)?.at(-1);
  const fraction = {
    OVC: 1,
    VV: 1,
    BKN: 0.8,
    SCT: 0.42,
    FEW: 0.18,
    CLR: 0,
    SKC: 0,
    CAVOK: 0,
    NSC: 0,
    NCD: 0,
  }[cover];
  const snow = /SN|SG|IC|PL|GS/.test(codes);
  const rain = /RA|DZ|GR|UP/.test(codes);
  const storm = /TS/.test(codes);
  const fog = /FG|BR|HZ|FU|DU|SA/.test(codes);
  if (!Number.isFinite(fraction) && !snow && !rain && !storm && !fog)
    return null;
  const clouds = Math.max(fraction ?? 0, storm ? 1 : rain || snow ? 0.85 : 0);
  const kind = storm
    ? "Thunderstorm"
    : snow && rain
      ? "Wintry mix"
      : snow
        ? "Snow"
        : rain
          ? /FZ/.test(codes)
            ? "Freezing rain"
            : /DZ/.test(codes)
              ? "Drizzle"
              : "Rain"
          : fog
            ? /FG/.test(codes)
              ? "Fog"
              : "Mist"
            : clouds === 1
              ? "Overcast"
              : clouds > 0.6
                ? "Mostly cloudy"
                : clouds > 0
                  ? "Partly cloudy"
                  : "Clear";
  const temp = metar ? metar.temp : nws.temperature?.value;
  const wind = metar ? metar.wspd : nws.windSpeed?.value;
  const direction = metar ? metar.wdir : nws.windDirection?.value;
  const miles = metar
    ? parseFloat(metar.visib)
    : (nws.visibility?.value ?? 16094) / 1609.34;
  return {
    station,
    at,
    kind,
    clouds,
    storm,
    rain,
    snow,
    intensity: codes.includes("+")
      ? 1
      : codes.includes("-") || /DZ/.test(codes)
        ? 0.35
        : 0.65,
    mist: Math.max(
      /FG/.test(codes) ? 0.92 : fog ? 0.45 : 0,
      Number.isFinite(miles) ? Math.min(1, Math.max(0, 1 - miles / 5)) : 0,
    ),
    degrees: Number.isFinite(temp) ? Math.round(temp * 1.8 + 32) : null,
    wind: Number.isFinite(wind)
      ? Math.round(wind * (metar ? 1.15078 : 0.62137))
      : null,
    direction: Number.isFinite(direction) ? direction : null,
  };
}

module.exports = async function weather(req, res) {
  for (const url of sources) {
    try {
      const result = await fetch(url, {
        headers: {
          "User-Agent":
            "CampusTour/1.0 (https://github.com/chenyuan99/virginia-tech-virtual-campus-tour)",
        },
        signal: AbortSignal.timeout(url === sources[0] ? 5500 : 3500),
      });
      if (!result.ok) continue;
      // Send the last three days of snow and temperature observations so
      // visitors can catch up without sending us a player ID or saved state.
      const data = await result.json();
      const records = (Array.isArray(data) ? data : (data?.features ?? [data]))
        .map(observation)
        .filter(Boolean)
        .sort((a, b) => a.at - b.at);
      const current = records.at(-1);
      if (!current || Date.now() - current.at >= 90 * 60000) continue;
      const history = records
        .slice(0, -1)
        .map(({ at, degrees, snow, rain, intensity }) => ({
          at,
          degrees,
          snow,
          rain,
          intensity,
        }));
      res.setHeader(
        "Cache-Control",
        "public, max-age=60, s-maxage=300, stale-while-revalidate=60",
      );
      return res.status(200).json({ ...current, history });
    } catch {
      // The second feed can still have a valid observation during an outage.
    }
  }
  res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
  return res.status(503).json({ error: "No recent Blacksburg observation" });
};
