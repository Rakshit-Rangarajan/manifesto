"use client";
import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import "./ambient-effects.css";

/** Decorative, lightweight SVG/CSS ambience; no emoji or network assets. */
export default function AmbientEffects({ light }: { light: boolean }) {
  type Climate = "sunny" | "cloudy" | "rain" | "storm" | "snow" | "fog" | "wind" | "hail";
  const [automatic, setAutomatic] = useState<Climate>("sunny");
  const [override, setOverride] = useState<Climate | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const climate = override ?? automatic;
  const [windDirection, setWindDirection] = useState(1);
  useEffect(() => { if (climate === "wind") setWindDirection(Math.random() < .5 ? -1 : 1); }, [climate]);
  const precipitation = climate === "rain" || climate === "storm" || climate === "snow" || climate === "hail";
  const [profile, setProfile] = useState<"lite" | "balanced" | "full">("full");
  const [visible, setVisible] = useState(true);
  const ambienceRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compact = window.matchMedia("(max-width: 768px)");
    const sync = () => {
      const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
      setProfile(reduced.matches ? "lite" : compact.matches || (device.deviceMemory ?? 8) <= 4 || device.connection?.saveData ? "balanced" : "full");
    };
    sync();
    reduced.addEventListener("change", sync);
    compact.addEventListener("change", sync);
    return () => { reduced.removeEventListener("change", sync); compact.removeEventListener("change", sync); };
  }, []);
  useEffect(() => {
    let inView = true;
    const sync = () => setVisible(inView && !document.hidden);
    const hero = ambienceRef.current?.closest(".evo-hero");
    const observer = hero && "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); }) : null;
    if (hero && observer) observer.observe(hero);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => { observer?.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, []);
  const particleCount = profile === "lite" ? 0 : profile === "balanced" ? 16 : climate === "snow" ? 37 : climate === "hail" ? 29 : 52;
  const scatter = (seed: number) => { const n = Math.sin(seed * 127.1 + 19.19) * 43758.5453; return n - Math.floor(n); };
  const options: Climate[] = ["sunny","cloudy","rain","storm","snow","fog","wind","hail"];
  const classify = (code: number, wind: number): Climate => {
    if (code === 95) return "storm";
    if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
    if ([96, 99].includes(code)) return "hail";
    if ([45, 48].includes(code)) return "fog";
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "rain";
    if (wind >= 35) return "wind";
    if ([1, 2, 3].includes(code)) return "cloudy";
    return "sunny";
  };
  useEffect(() => {
    if (!panelOpen) return;
    const close = (event: PointerEvent) => { if (panelRef.current && !panelRef.current.contains(event.target as Node)) setPanelOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setPanelOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [panelOpen]);
  useEffect(() => {
    let active = true;
    let pending: AbortController | null = null;
    const cacheKey = "evo-climate-city-v2";
    const update = async () => {
      if (!active || document.hidden || pending) return;
      try {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          const age = Date.now() - parsed.timestamp;
          if (Number.isFinite(parsed.code) && Number.isFinite(parsed.wind) && age >= 0 && age < 30 * 60_000) {
            setAutomatic(classify(parsed.code, parsed.wind));
            return;
          }
        }
      } catch { /* Storage unavailable or invalid; still fetch weather. */ }
      const controller = new AbortController();
      pending = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10000);
      try {
        // City-level Bengaluru fallback; never request precise browser location.
        const response = await fetch("https://api.open-meteo.com/v1/forecast?latitude=12.9716&longitude=77.5946&current=weather_code,wind_speed_10m&timezone=Asia%2FKolkata", { signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        const code = data?.current?.weather_code;
        const wind = Number(data?.current?.wind_speed_10m ?? 0);
        if (active && Number.isFinite(code) && Number.isFinite(wind)) {
          setAutomatic(classify(code, wind));
          try { sessionStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), code, wind })); } catch { /* Optional cache. */ }
        }
      } catch { /* Offline or timed out: retain existing ambience. */ }
      finally { window.clearTimeout(timeout); pending = null; }
    };
    void update();
    const interval = window.setInterval(update, 15 * 60 * 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      active = false;
      pending?.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return <><div ref={ambienceRef} className={"evo-ambience " + (!visible ? "evo-ambience-paused " : "") + (light ? "is-day" : "is-night") + " climate-" + climate} style={{"--wind-direction": windDirection} as CSSProperties} aria-hidden="true">
    <div className="evo-halo" /><div className="evo-climate-light" /><div className="evo-climate-particles" />
    {visible && precipitation && <div className="evo-weather-field">{Array.from({length: particleCount}, (_, i) => <i key={`${climate}-${i}`} className="evo-weather-drop" style={{left:`${scatter(i+1)*100}%`,width:`${climate==="snow" ? 2+scatter(i+13)*4 : climate==="hail" ? 2+scatter(i+13)*3 : .7+scatter(i+13)*.8}px`,height:`${climate==="rain"||climate==="storm" ? 8+scatter(i+23)*14 : climate==="hail" ? 2+scatter(i+13)*3 : 2+scatter(i+13)*4}px`,animationDuration:`${climate==="snow" ? 9+scatter(i+17)*10 : climate==="hail" ? 1.6+scatter(i+17)*1.5 : 1.1+scatter(i+17)*1.6}s`,animationDelay:`${-scatter(i+29)*19}s`,"--fall-drift":`${(scatter(i+31)-.5)*(climate==="snow"?170:85)}px`,"--fall-sway":`${(scatter(i+41)-.5)*90}px`,"--drop-opacity":`${.18+scatter(i+47)*.45}`} as CSSProperties}/> )}</div>}
    {<>
      {Array.from({length: !visible || profile === "lite" ? 0 : profile === "balanced" ? 7 : 17}, (_, i) => <span key={i} className="evo-petal-flight" style={{left: `${3 + (i * 37.7) % 94}%`, animationDuration: `${17 + (i % 7) * 2.7}s`, animationDelay: `${-i * 3.13}s`, width: `${profile === "balanced" ? 32 + (i % 4) * 7 : 42 + (i % 4) * 10}px`, "--petal-opacity": `${.24 + (i % 5) * .09}`, "--drift-a": `${(i % 2 ? -1 : 1) * (18 + i * 3)}px`, "--drift-b": `${(i % 3 - 1) * (22 + i * 2)}px`, "--drift-c": `${(i % 2 ? -1 : 1) * (45 + i * 4)}px`, "--wind-duration": `${3.5 + (i % 6) * .65}s`, "--wind-distance": `${55 + (i % 5) * 15}vw`, "--wind-rise": `${(i % 5 - 2) * 9}vh`, "--depth-blur": `${i % 6 === 0 ? .65 : 0}px` } as CSSProperties}><svg className="evo-petal" viewBox="0 0 36 42" style={{animationDelay:`${-i*.31}s`,animationDuration:`${3.5+(i%5)*.8}s`}}><defs><linearGradient id={`petal-grad-${i}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff4f6"/><stop offset=".45" stopColor="#f6b0cb"/><stop offset="1" stopColor="#cf6b99"/></linearGradient></defs><path d="M17 39 C9 31 3 24 5 15 C6 8 12 4 17 3 C23 5 31 11 30 19 C29 27 23 34 17 39Z" fill={`url(#petal-grad-${i})`} stroke="#ffe6f1" strokeWidth=".7"/><path d="M17 38 Q12 22 17 4" fill="none" stroke="#c46c92" strokeOpacity=".42" strokeWidth=".85"/><path d="M17 38 Q25 23 29 19" fill="none" stroke="#fff6fa" strokeOpacity=".52" strokeWidth=".9"/></svg></span>)} 
      {visible && profile === "full" && !light && [0, 1].map(i => <span key={i} className={"evo-meteor evo-meteor-" + i}/>)}
    </>}
  </div>
    <div className="evo-climate-control" ref={panelRef}>
      <button type="button" className="evo-climate-trigger" aria-label="Atmosphere settings: long press or activate" aria-expanded={panelOpen}
        onPointerDown={() => { hold.current = setTimeout(() => setPanelOpen(true), 550); }}
        onPointerUp={() => { if (hold.current) clearTimeout(hold.current); }}
        onPointerCancel={() => { if (hold.current) clearTimeout(hold.current); }}
        onContextMenu={e => { e.preventDefault(); setPanelOpen(true); }}
        onClick={event => { if (event.detail === 0) setPanelOpen(value => !value); }}
        title="Hold for atmosphere controls">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/></svg>
      </button>
      {panelOpen && <div className="evo-climate-panel" role="group" aria-label="Atmosphere controls">
        <div className="evo-climate-heading">Atmosphere <button type="button" onClick={() => setPanelOpen(false)} aria-label="Close atmosphere controls">×</button></div>
        <button type="button" className={override === null ? "selected" : ""} onClick={() => setOverride(null)}>Automatic</button>
        <div className="evo-climate-options">{options.map(option => <button key={option} type="button" className={override === option ? "selected" : ""} onClick={() => setOverride(option)}>{option}</button>)}</div>
      </div>}
    </div>
  </>;
}
