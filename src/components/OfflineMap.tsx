import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { legKey } from '../db/legs'
import type { Leg, Place, StayBase } from '../db/model'
import { baseMarkerSvg } from '../db/stays'
import { drawingPoints, type Drawing, type LegFocus } from '../drawing'
import { segmentColor } from '../format'
import { drawnPath, drawWalkDot, placePinSvg, SOLID_LINE, UNDEFINED_LINE, WALK_DOT, YOU_LINE, type YouAreHere } from '../mapLines'
import { isCovered } from '../offlineMap/area'
import { deleteTripMap } from '../offlineMap/download'
import { matchPlaces, type OsmMatch } from '../offlineMap/match'
import { offlineStyle, registerOfflineProtocol } from '../offlineMap/style'
import { useTripMapDownload } from '../offlineMap/useTripMapDownload'
import type { LatLng } from '../routing/types'
import { useIsDark } from '../theme'
import { t, tn } from '../i18n/t'

type Base = StayBase & { city: string }

interface Props {
  tripId: string
  places: Place[]
  legs: Map<string, Leg>
  selectedPlaceId: string | null
  onSelectPlace: (id: string) => void
  /** A tap on the map; `name` when it was on a point of interest. */
  onTap: (tap: LatLng & { name?: string }) => void
  drawing?: Drawing | null
  /** The open leg (or the one being drawn): only its line is shown and the map zooms to it. */
  focus?: LegFocus
  bases?: Base[]
  /** The places with the day's "back to base" stops, for the leg lines (default: the places). */
  route?: Place[]
  /** The Logbook: your GPS position, with a dashed straight line to where you're going. */
  you?: YouAreHere
  /** The Logbook: no OpenStreetMap / download details under the map (only a warning when a place is outside it). */
  compact?: boolean
  /** Where the map was tapped to add a place, marked "+" until it is added or cancelled. */
  pending?: LatLng
}

/** Where a place is drawn on the offline map, and why. */
type Shown = Place & { source: 'osm' | 'google' | 'own'; osmName?: string }

/**
 * The day map drawn from OpenStreetMap data saved on this device: works
 * without internet. Google places are first looked up in that data; those
 * not found keep Google's position (dashed pins).
 */
export function OfflineMapPanel({ tripId, places, bases = [], compact, ...mapProps }: Props) {
  const { online, area, tripPoints, estimate, progress, error, download, cancel } = useTripMapDownload(tripId)
  const [matches, setMatches] = useState<Map<string, OsmMatch | null> | null>(null)

  const placesKey = places.map((p) => `${p.id}:${p.name}:${p.lat},${p.lng}`).join('|')
  useEffect(() => {
    if (!area) return
    let stale = false
    void matchPlaces(places).then((m) => !stale && setMatches(m))
    return () => {
      stale = true
    }
    // Look up again only when the places (or the downloaded area) change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area, placesKey])

  if (area === undefined || tripPoints === undefined) return null

  const downloader = (
    <>
      {progress ? (
        <div className="offline-progress">
          <span className="small">
            {t('Downloading the map…')} {t('{done} / {total} tiles ({mb} MB)', { done: progress.done, total: progress.total, mb: (progress.bytes / 1024 / 1024).toFixed(1) })}
          </span>
          <span className="progress">
            <span style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
          </span>
          <button type="button" onClick={cancel}>
            {t('Cancel')}
          </button>
        </div>
      ) : (
        <button type="button" className={area ? '' : 'primary'} disabled={!online || !estimate} onClick={download}>
          {area ? t('Update the offline map') : t('Download the offline map for this trip')}
        </button>
      )}
      {!online && <span className="muted small"> {t('(needs internet)')}</span>}
      {error && <p className="error small">{error}</p>}
    </>
  )

  if (!area) {
    return (
      <div className="card offline-map-setup">
        <p>
          <strong>{t('Offline map (OpenStreetMap)')}</strong>
        </p>
        <p className="muted small">
          {t('Download it once with internet: the area around every place and city base of this trip')}
          {estimate ? ` ${t('(about {n} map tiles, up to 50 MB)', { n: estimate.tiles.length })}` : ''} {t('is saved on this device and then works without internet. Free, from OpenFreeMap.')}
        </p>
        {downloader}
      </div>
    )
  }

  const covered = new Set(area.tiles)
  const outside = places.filter((p) => !isCovered(covered, p))
  const shown: Shown[] = places.map((p) => {
    if (!p.googlePlaceId) return { ...p, source: 'own' }
    const m = matches?.get(p.id)
    return m ? { ...p, lat: m.lat, lng: m.lng, source: 'osm', osmName: m.name } : { ...p, source: 'google' }
  })
  const googleCount = shown.filter((p) => p.source !== 'own').length
  const fromGoogle = shown.filter((p) => p.source === 'google')

  if (compact) {
    return (
      <>
        <OfflineDayMap places={shown} bases={bases} {...mapProps} />
        {outside.length > 0 && (
          <p className="warning small">{t('Part of the way is outside the downloaded map: update it on a day\'s page.')}</p>
        )}
      </>
    )
  }

  return (
    <>
      <OfflineDayMap places={shown} bases={bases} {...mapProps} />
      <div className="offline-map-status small">
        {matches === null ? (
          <span className="muted">{t('Looking up the places in OpenStreetMap…')}</span>
        ) : (
          googleCount > 0 && (
            <span>
              {t('{n} of {m} places found in OpenStreetMap', { n: googleCount - fromGoogle.length, m: googleCount })}
              {fromGoogle.length > 0 && (
                <span className="muted">
                  {' '}
                  {t('· shown at Google\'s position (dashed):')} {fromGoogle.map((p) => p.name).join(', ')}
                </span>
              )}
            </span>
          )
        )}
        {outside.length > 0 && (
          <span className="warning"> · {tn(outside.length, '{n} place is outside the downloaded map: update it.', '{n} places are outside the downloaded map: update it.')}</span>
        )}
        <details className="offline-map-manage">
          <summary>{t('Offline map: {mb} MB, {age}', { mb: (area.bytes / 1024 / 1024).toFixed(1), age: formatAge(area.downloadedAt) })}</summary>
          <p className="muted small">
            {t('Update it after adding places in new areas. The map shows detail up to street level around your places and cities; elsewhere it gets coarser.')}
          </p>
          <div className="row wrap">
            {downloader}
            <button type="button" className="danger-outline" disabled={!!progress} onClick={() => void deleteTripMap(tripId)}>
              {t('Delete it from this device')}
            </button>
          </div>
        </details>
      </div>
    </>
  )
}

function formatAge(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)
  return days === 0 ? t('downloaded today') : tn(days, 'downloaded {n} day ago', 'downloaded {n} days ago')
}

const LEGS_SOURCE = 'tabi-legs'
const DRAFT_SOURCE = 'tabi-draft'
const YOU_SOURCE = 'tabi-you'

function OfflineDayMap({
  places,
  legs,
  selectedPlaceId,
  onSelectPlace,
  onTap,
  drawing,
  focus,
  bases = [],
  route,
  you,
  pending,
}: Omit<Props, 'tripId' | 'places'> & { places: Shown[] }) {
  const dark = useIsDark()
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [missing, setMissing] = useState(false)
  // Latest handlers, read by the map's click listener.
  const handlers = useRef({ onTap, onSelectPlace })
  useEffect(() => {
    handlers.current = { onTap, onSelectPlace }
  })

  // The map is rebuilt when light/dark mode changes (each has its own style).
  useEffect(() => {
    let created: MapLibreMap | null = null
    let cancelled = false
    registerOfflineProtocol()
    void offlineStyle(dark).then((style) => {
      if (cancelled || !container.current) return
      if (!style) return setMissing(true)
      const m = new maplibregl.Map({
        container: container.current,
        style,
        center: [139.7671, 35.6812],
        zoom: 12,
        maxZoom: 19,
        // Kanji and kana are drawn with the phone's fonts (nothing to download).
        localIdeographFontFamily: 'sans-serif',
        attributionControl: { compact: true },
      })
      // The first frame waits for a repaint that nothing asks for once the offline files are read: the map stayed
      // black until touched (User, 2026-10-28). Ask for one until it has loaded.
      const kick = setInterval(() => m.triggerRepaint(), 200)
      m.once('load', () => clearInterval(kick))
      m.once('remove', () => clearInterval(kick))
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      // Your position on the map (GPS: works offline).
      m.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), 'top-right')
      // Walking dots are images drawn like Google's circles, one per color, made when first needed.
      m.setMissingStyleImageResolver((id) => {
        if (!id.startsWith(DOT_PREFIX) || m.hasImage(id)) return
        m.addImage(id, drawWalkDot(id.slice(DOT_PREFIX.length), 2), { pixelRatio: 2 })
      })
      m.on('load', () => {
        // Saved legs, then the segment being drawn on top: same styles for both.
        for (const source of [LEGS_SOURCE, DRAFT_SOURCE]) {
          m.addSource(source, { type: 'geojson', data: emptyCollection() })
          addLegLayers(m, source)
        }
        m.addSource(YOU_SOURCE, { type: 'geojson', data: emptyCollection() })
        m.addLayer({
          id: YOU_SOURCE,
          type: 'line',
          source: YOU_SOURCE,
          paint: { 'line-color': YOU_LINE.color, 'line-opacity': YOU_LINE.opacity, 'line-width': YOU_LINE.width, 'line-dasharray': [YOU_LINE.dash / YOU_LINE.width, YOU_LINE.gap / YOU_LINE.width] },
        })
        setMap(m)
      })
      m.on('click', (e) => {
        // A point of interest under the finger gives its name (e.g. a shop to add as a pin).
        const poiLayers = m.getStyle().layers.filter((l) => 'source-layer' in l && l['source-layer'] === 'poi').map((l) => l.id)
        const feature = poiLayers.length ? m.queryRenderedFeatures(e.point, { layers: poiLayers })[0] : undefined
        const props = feature?.properties ?? {}
        const name = [props['name:latin'] ?? props.name_en, props['name:nonlatin']].filter(Boolean).join(' ') || props.name
        handlers.current.onTap({ lat: e.lngLat.lat, lng: e.lngLat.lng, name: typeof name === 'string' && name ? name : undefined })
      })
      created = m
    })
    return () => {
      cancelled = true
      created?.remove()
      setMap(null)
    }
  }, [dark])

  // Keep the map sized to its box (it is hidden with CSS by "Hide map").
  useEffect(() => {
    if (!map || !container.current) return
    const observer = new ResizeObserver(() => map.resize())
    observer.observe(container.current)
    return () => observer.disconnect()
  }, [map])

  // Place pins (numbered) and city bases, rebuilt only when what they show changes.
  const pinsKey = JSON.stringify([places.map((p) => [p.id, p.lat, p.lng, p.name, p.source, p.osmName]), bases, selectedPlaceId])
  useEffect(() => {
    if (!map) return
    const markers = places.map((place, i) => {
      // The same pin as on the Google map (a span: the app's button styles would change its colors).
      const el = document.createElement('span')
      el.setAttribute('role', 'button')
      el.className = 'map-pin'
      // Selected: bigger, thick ring in the walking blue; dashed when the position came from Google.
      el.innerHTML = placePinSvg(String(i + 1), { selected: place.id === selectedPlaceId, dashed: place.source === 'google' })
      el.title =
        place.source === 'google' ? t('{name} (position from Google: not found in OpenStreetMap)', { name: place.name }) : place.osmName ? `${place.name} · ${place.osmName}` : place.name
      el.addEventListener('click', (e) => {
        e.stopPropagation() // Not a tap on the map.
        handlers.current.onSelectPlace(place.id)
      })
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([place.lng, place.lat]).addTo(map)
      // MapLibre sets z-index on the marker's element: keep the selected pin above the others.
      if (place.id === selectedPlaceId) el.style.zIndex = '2'
      return marker
    })
    const baseMarkers = bases.map((base) => {
      const el = document.createElement('span')
      el.className = 'base-pin'
      el.innerHTML = baseMarkerSvg(base)
      el.title = t('Base in {city}: {name}', { city: base.city, name: base.name })
      return new maplibregl.Marker({ element: el }).setLngLat([base.lng, base.lat]).addTo(map)
    })
    return () => [...markers, ...baseMarkers].forEach((m) => m.remove())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, pinsKey])

  // Legs between consecutive stops (places where they are drawn, and base stops).
  const shownById = new Map(places.map((p) => [p.id, p]))
  const stops = (route ?? places).map((p) => shownById.get(p.id) ?? p)
  const legsKey = stops.map((p) => `${p.id}:${p.lat},${p.lng}`).join('|')
  // With a focused leg (open in the list, or being drawn) only that leg is
  // shown; the segment being drawn is left out (its draft is drawn instead).
  const drawingSegment = drawing?.segmentId
  const focusKey = focus && `${focus.fromId}>${focus.toId}`
  useEffect(() => {
    const source = map?.getSource<GeoJSONSource>(LEGS_SOURCE)
    if (!source) return
    const features: GeoJSON.Feature[] = []
    for (let i = 0; i < stops.length - 1; i++) {
      const from = stops[i]
      const to = stops[i + 1]
      if (focus && (from.id !== focus.fromId || to.id !== focus.toId)) continue
      const drawn = (legs.get(legKey(from.id, to.id))?.segments ?? []).filter((s) => s.path.length > 1 && s.id !== drawingSegment)
      if (drawn.length === 0) {
        if (!drawing) features.push(line([from, to], { style: 'undefined' }))
        continue
      }
      for (const s of drawn) features.push(line(drawnPath(s), { style: s.mode === 'walk' ? 'walk' : 'solid', color: segmentColor(s) }))
    }
    source.setData({ type: 'FeatureCollection', features })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, legsKey, legs, drawingSegment, focusKey])

  // The segment being drawn by hand, and its points.
  const draftPath = useMemo(() => (drawing ? (drawing.snapped?.path ?? drawingPoints(drawing)) : []), [drawing])
  useEffect(() => {
    const source = map?.getSource<GeoJSONSource>(DRAFT_SOURCE)
    if (!source || !map) return
    const color = drawing ? segmentColor(drawing) : '#000'
    const style = drawing?.mode === 'walk' ? 'walk' : 'solid'
    source.setData(draftPath.length > 1 ? { type: 'FeatureCollection', features: [line(draftPath, { style, color })] } : emptyCollection())
    const points = drawing ? [drawing.start && { p: drawing.start, c: 'start' }, ...drawing.taps.map((p) => ({ p, c: '' })), drawing.end && { p: drawing.end, c: 'end' }] : []
    const markers = points
      .filter((x): x is { p: LatLng; c: string } => !!x)
      .map(({ p, c }) => {
        const el = document.createElement('span')
        el.className = `draft-dot ${c}`
        return new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map)
      })
    return () => markers.forEach((m) => m.remove())
  }, [map, drawing, draftPath])

  // You (the GPS dot) and the straight line to where you're going, moved as the position changes.
  const youKey = you && `${you.position.lat},${you.position.lng}>${you.target.lat},${you.target.lng}`
  useEffect(() => {
    const source = map?.getSource<GeoJSONSource>(YOU_SOURCE)
    if (!source || !map || !you) return
    source.setData({ type: 'FeatureCollection', features: [line([you.position, you.target], {})] })
    const el = document.createElement('span')
    el.className = 'you-dot'
    el.title = t('You')
    const marker = new maplibregl.Marker({ element: el }).setLngLat([you.position.lng, you.position.lat]).addTo(map)
    return () => {
      marker.remove()
      source.setData(emptyCollection())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, youKey])

  // The tapped spot, marked "+" while the card below the map asks to add it.
  const pendingKey = pending && `${pending.lat},${pending.lng}`
  useEffect(() => {
    if (!map || !pending) return
    const el = document.createElement('span')
    el.className = 'map-pin pending-pin'
    el.title = t('The spot you tapped')
    el.innerHTML = placePinSvg('+', { selected: true })
    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([pending.lng, pending.lat]).addTo(map)
    return () => {
      marker.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, pendingKey])

  // Fit the places (and bases), or the focused leg: when their set changes or a
  // leg is opened, not on every edit. Closing a leg leaves the map where it is (as the Google map).
  const fitKey = focusKey ?? [...places.map((p) => `${p.id}:${p.lat},${p.lng}`), ...bases.map((b) => `${b.lat},${b.lng}`)].sort().join('|')
  const wasFocused = useRef(false)
  useEffect(() => {
    const closed = wasFocused.current && !focusKey
    wasFocused.current = !!focusKey
    if (closed || !map) return
    const points = focus ? focus.points : [...places, ...bases]
    if (points.length === 0) return
    if (points.length === 1) {
      map.easeTo({ center: [points[0].lng, points[0].lat], zoom: Math.max(map.getZoom(), 15) })
      return
    }
    const bounds = new maplibregl.LngLatBounds()
    points.forEach((p) => bounds.extend([p.lng, p.lat]))
    map.fitBounds(bounds, { padding: 48, maxZoom: 16, duration: 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey])

  if (missing) return <p className="error">{t('The offline map files are missing: update the offline map.')}</p>
  return (
    <div className="offline-map-frame">
      <div ref={container} className="day-map offline-day-map" />
      {!map && (
        <div className="offline-map-loading" role="status">
          <span className="spinner" aria-hidden="true" /> {t('Loading the map…')}
        </div>
      )}
    </div>
  )
}

const DOT_PREFIX = 'tabi-dot-'

/** Leg styles, the same as on the Google map (see mapLines.ts): dashed "not defined", solid transit, walking dots. */
function addLegLayers(m: MapLibreMap, source: string) {
  const { color, opacity, width, dash, gap } = UNDEFINED_LINE
  m.addLayer({
    id: `${source}-undefined`,
    type: 'line',
    source,
    filter: ['==', ['get', 'style'], 'undefined'],
    // Dash lengths are in line widths.
    paint: { 'line-color': color, 'line-opacity': opacity, 'line-width': width, 'line-dasharray': [dash / width, gap / width] },
  })
  m.addLayer({
    id: `${source}-solid`,
    type: 'line',
    source,
    filter: ['==', ['get', 'style'], 'solid'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-opacity': SOLID_LINE.opacity, 'line-width': SOLID_LINE.width },
  })
  m.addLayer({
    id: `${source}-walk`,
    type: 'symbol',
    source,
    filter: ['==', ['get', 'style'], 'walk'],
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': WALK_DOT.spacing,
      'icon-image': ['concat', DOT_PREFIX, ['get', 'color']],
      // Every dot is drawn, even where they touch other symbols.
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-padding': 0,
    },
  })
}

function line(path: LatLng[], properties: Record<string, string>): GeoJSON.Feature {
  return { type: 'Feature', properties, geometry: { type: 'LineString', coordinates: path.map((p) => [p.lng, p.lat]) } }
}

function emptyCollection(): GeoJSON.FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}
