'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const pinIcon = new L.Icon({
    iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
    iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34], shadowSize: [41, 41],
});

const MUMBAI_CENTER = [19.076, 72.8777];

/**
 * geocode(query) — calls our server-side proxy → Google Geocoding API.
 * Returns [lat, lng] or null.
 */
async function geocode(query) {
    if (!query || query.trim().length < 3) return null;
    try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        if (data.success) return [data.lat, data.lng];
    } catch (_) { /* silent */ }
    return null;
}

function DraggableMarker({ position, onMove }) {
    const markerRef = useRef(null);
    return (
        <Marker
            draggable={true}
            eventHandlers={{
                dragend() {
                    const m = markerRef.current;
                    if (m) { const { lat, lng } = m.getLatLng(); onMove({ lat, lng }); }
                }
            }}
            position={position}
            icon={pinIcon}
            ref={markerRef}
        />
    );
}

function MapClickHandler({ readOnly, onMove }) {
    useMapEvents({
        click(e) {
            if (!readOnly && e?.latlng && onMove) {
                onMove({ lat: e.latlng.lat, lng: e.latlng.lng });
            }
        }
    });
    return null;
}

function MapController({ center }) {
    const map = useMap();

    useEffect(() => {
        if (map) {
            // Force redraw immediately
            map.invalidateSize();
            // Schedule a deferred redraw to account for modal CSS transition settling
            const timer = setTimeout(() => {
                map.invalidateSize();
            }, 350);
            return () => clearTimeout(timer);
        }
    }, [map]);

    useEffect(() => {
        if (center && map) {
            map.invalidateSize();
            map.flyTo(center, 17, { animate: true, duration: 1.2 });
        }
    }, [center, map]);
    return null;
}

/**
 * PinDropMap — Google-powered geocoding with Leaflet/Carto map display.
 */
export default function PinDropMap({
    building = '',
    street = '',
    localityQuery = '',
    pincodeQuery = '',
    geocodeQuery = '', // legacy
    initialLat,
    initialLng,
    onChange,
    onAddressSelected, // new callback for place components
    height = '240px',
    label,
    readOnly = false,
    hideSearch = false,
    theme = 'dark',
}) {
    const isLight = theme === 'light';
    const hasCoords = !!(initialLat && initialLng && !isNaN(Number(initialLat)) && !isNaN(Number(initialLng)));
    const [position, setPosition] = useState(hasCoords ? [Number(initialLat), Number(initialLng)] : MUMBAI_CENTER);
    const [mapCenter, setMapCenter] = useState(hasCoords ? [Number(initialLat), Number(initialLng)] : null);
    const [geocoding, setGeocoding] = useState(false);
    const [searchStatus, setSearchStatus] = useState(hasCoords ? 'found' : '');
    const [foundAddress, setFoundAddress] = useState(hasCoords ? 'Pin location ready' : '');

    const debounceRef = useRef(null);
    const lastKey = useRef('');
    const userDragged = useRef(false);
    const hasExplicitCoordsRef = useRef(hasCoords);
    const lastLocalMoveRef = useRef('');

    // Google Maps Autocomplete states
    const [searchTerm, setSearchTerm] = useState('');
    const [predictions, setPredictions] = useState([]);
    const [searching, setSearching] = useState(false);
    const searchDebounceRef = useRef(null);

    const placePin = useCallback((result) => {
        if (!userDragged.current) {
            setPosition(result);
            setMapCenter(result);
            if (onChange) onChange({ lat: result[0], lng: result[1] });
        } else {
            setMapCenter(result); // pan map but keep user's pin
        }
    }, [onChange]);

    const runSearch = useCallback(async (bld, str, loc, pin) => {
        const cleanLoc = (loc && loc !== '__other__' && loc !== 'undefined') ? String(loc).trim() : '';
        if (!cleanLoc && !pin && !str && !bld) return;

        setGeocoding(true);
        setSearchStatus('searching');
        setFoundAddress('');

        const cityCtx = 'Mumbai, Maharashtra, India';
        const queries = [];

        if (bld && str && cleanLoc)   queries.push(`${bld}, ${str}, ${cleanLoc}, ${cityCtx}`);
        if (bld && cleanLoc)          queries.push(`${bld}, ${cleanLoc}, ${cityCtx}`);
        if (str && cleanLoc)          queries.push(`${str}, ${cleanLoc}, ${cityCtx}`);
        if (cleanLoc)                 queries.push(`${cleanLoc}, ${cityCtx}`);
        if (pin)                      queries.push(`${pin}, India`);

        let placed = false;
        for (const q of queries) {
            if (hasExplicitCoordsRef.current || userDragged.current) break;
            const result = await geocode(q);
            if (hasExplicitCoordsRef.current || userDragged.current) break;
            if (result) {
                hasExplicitCoordsRef.current = true;
                placePin(result);
                setSearchStatus('found');
                const labelText =
                    q.startsWith(bld || '!!') && bld ? 'Building found ✅'
                    : q.startsWith(str || '!!') && str ? 'Street found ✅'
                    : loc && q.includes(loc) ? 'Area found ✅'
                    : 'Pincode area ✅';
                setFoundAddress(labelText);
                placed = true;
                break;
            }
        }

        if (!placed) setSearchStatus('not_found');
        setGeocoding(false);
    }, [placePin]);

    // Debounced trigger when address text fields change (only if no explicit/GPS/saved coords yet)
    useEffect(() => {
        if (readOnly || hasExplicitCoordsRef.current || userDragged.current) return;
        if (!building && !street && !localityQuery && !pincodeQuery) return;

        const key = `${building}|${street}|${localityQuery}|${pincodeQuery}`;
        if (debounceRef.current) clearTimeout(debounceRef.current);

        debounceRef.current = setTimeout(() => {
            if (key === lastKey.current || hasExplicitCoordsRef.current || userDragged.current) return;
            lastKey.current = key;
            userDragged.current = false;
            runSearch(building, street, localityQuery, pincodeQuery);
        }, 800);

        return () => clearTimeout(debounceRef.current);
    }, [building, street, localityQuery, pincodeQuery, readOnly, runSearch]);

    // Sync pre-stored or GPS-updated coords
    useEffect(() => {
        const latNum = Number(initialLat);
        const lngNum = Number(initialLng);
        if (initialLat != null && initialLng != null && !isNaN(latNum) && !isNaN(lngNum)) {
            hasExplicitCoordsRef.current = true;
            const moveKey = `${latNum},${lngNum}`;
            const p = [latNum, lngNum];
            setPosition(p);
            if (lastLocalMoveRef.current !== moveKey) {
                setMapCenter(p);
            }
        }
    }, [initialLat, initialLng]);

    const handleMove = (coords) => {
        userDragged.current = true;
        hasExplicitCoordsRef.current = true;
        lastLocalMoveRef.current = `${coords.lat},${coords.lng}`;
        setPosition([coords.lat, coords.lng]);
        setSearchStatus('found');
        setFoundAddress('Pin adjusted');
        if (onChange) onChange(coords);
    };

    const handleSearch = () => {
        userDragged.current = false;
        hasExplicitCoordsRef.current = false;
        lastKey.current = '';
        if (searchTerm.trim().length >= 2) {
            fetchPredictions(searchTerm.trim());
        } else {
            runSearch(building, street, localityQuery, pincodeQuery);
        }
    };

    const fetchPredictions = async (queryText) => {
        setSearching(true);
        try {
            const res = await fetch(`/api/admin/places-autocomplete?q=${encodeURIComponent(queryText)}`);
            const data = await res.json();
            if (data.success) {
                setPredictions(data.predictions || []);
            }
        } catch (err) {
            console.error('Autocomplete fetch error:', err);
        } finally {
            setSearching(false);
        }
    };

    // Autocomplete searching logic
    const handleSearchChange = (val) => {
        setSearchTerm(val);
        if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
        if (val.trim().length < 2) {
            setPredictions([]);
            return;
        }
        searchDebounceRef.current = setTimeout(() => {
            fetchPredictions(val);
        }, 400);
    };

    const handleSelectPrediction = (pred) => {
        setSearchTerm(pred.description);
        setPredictions([]);
        
        const coords = [pred.lat, pred.lng];
        setPosition(coords);
        setMapCenter(coords);
        userDragged.current = false;
        hasExplicitCoordsRef.current = true;
        setSearchStatus('found');
        setFoundAddress('Google Maps location ✅');

        if (onChange) onChange({ lat: pred.lat, lng: pred.lng });
        if (onAddressSelected) {
            onAddressSelected({
                building_name: pred.building_name,
                address: pred.address,
                locality: pred.locality,
                city: pred.city,
                pincode: pred.pincode,
                lat: pred.lat,
                lng: pred.lng
            });
        }
    };

    const statusText = geocoding
        ? '🔍 Finding your exact location...'
        : searchStatus === 'found'
            ? `${foundAddress} — drag red pin to your exact entrance`
            : searchStatus === 'not_found'
                ? '⚠️ Not found — drag pin manually'
                : '📍 Fill address fields or search Google above to place pin';

    const barBg = searchStatus === 'found' ? 'rgba(16,185,129,0.08)' : 'rgba(56,189,248,0.07)';
    const barBorder = searchStatus === 'found' ? 'rgba(16,185,129,0.22)' : 'rgba(56,189,248,0.18)';
    const textColor = geocoding ? '#7dd3fc'
        : searchStatus === 'found' ? '#6ee7b7'
        : searchStatus === 'not_found' ? '#fca5a5'
        : '#64748b';

    return (
        <div>
            {label && (
                <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
                    {label}
                </div>
            )}

            {/* Google Places Autocomplete search bar */}
            {!readOnly && !hideSearch && (
                <div style={{ position: 'relative', marginBottom: 8 }}>
                    <div style={{ display: 'flex', gap: 6, position: 'relative' }}>
                        <div style={{ position: 'relative', flex: 1 }}>
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => handleSearchChange(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        if (searchTerm.trim().length >= 2) {
                                            fetchPredictions(searchTerm.trim());
                                        }
                                    }
                                }}
                                placeholder="🔍 Search building, society or landmark on Google..."
                                style={{
                                    width: '100%',
                                    padding: '10px 66px 10px 12px',
                                    borderRadius: 10,
                                    border: isLight ? '1px solid #cbd5e1' : '1px solid rgba(56,189,248,0.28)',
                                    background: isLight ? '#f8fafc' : 'rgba(255, 255, 255, 0.06)',
                                    color: isLight ? '#0f172a' : '#f8fafc',
                                    fontSize: 13,
                                    outline: 'none',
                                    boxSizing: 'border-box'
                                }}
                            />
                            {searching && (
                                <div style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: isLight ? '#2563eb' : '#38bdf8', fontSize: 11, fontWeight: 600 }}>
                                    Searching...
                                </div>
                            )}
                            {!searching && searchTerm && (
                                <button
                                    type="button"
                                    onClick={() => { setSearchTerm(''); setPredictions([]); }}
                                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 13, padding: '2px 4px' }}
                                    title="Clear search"
                                >
                                    ✕
                                </button>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={() => searchTerm.trim().length >= 2 ? fetchPredictions(searchTerm.trim()) : handleSearch()}
                            disabled={searching || geocoding}
                            style={{
                                padding: '0 12px',
                                borderRadius: 10,
                                border: isLight ? '1px solid #cbd5e1' : '1px solid rgba(56,189,248,0.3)',
                                background: isLight ? '#eff6ff' : 'rgba(56,189,248,0.12)',
                                color: isLight ? '#1e3a5f' : '#38bdf8',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap'
                            }}
                        >
                            Find
                        </button>
                    </div>
                    {predictions.length > 0 && (
                        <div style={{
                            position: 'absolute', top: '100%', left: 0, right: 0,
                            background: isLight ? '#ffffff' : '#1e293b',
                            border: isLight ? '1px solid #cbd5e1' : '1px solid rgba(255,255,255,0.14)',
                            borderRadius: 10, marginTop: 4, zIndex: 1000,
                            boxShadow: '0 8px 24px rgba(0,0,0,0.35)', maxHeight: '200px', overflowY: 'auto'
                        }}>
                            {predictions.map(pred => (
                                <div
                                    key={pred.place_id}
                                    onClick={() => handleSelectPrediction(pred)}
                                    style={{
                                        padding: '10px 12px',
                                        color: isLight ? '#1e293b' : '#cbd5e1',
                                        fontSize: 12,
                                        cursor: 'pointer',
                                        borderBottom: isLight ? '1px solid #f1f5f9' : '1px solid rgba(255,255,255,0.06)',
                                        display: 'flex', alignItems: 'flex-start', gap: 6
                                    }}
                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isLight ? '#eff6ff' : 'rgba(56,189,248,0.12)'}
                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                >
                                    <span>📍</span> <span>{pred.description}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {!readOnly && !hideSearch && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <div style={{ flex: 1, padding: '7px 12px', background: barBg, border: `1px solid ${barBorder}`, borderRadius: 8, fontSize: 12, color: isLight ? '#334155' : textColor, fontWeight: 500 }}>
                        {statusText}
                    </div>
                    <button
                        type="button"
                        onClick={handleSearch}
                        disabled={geocoding}
                        style={{
                            padding: '7px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700,
                            border: '1px solid rgba(99,102,241,0.4)', background: 'rgba(99,102,241,0.12)',
                            color: isLight ? '#4f46e5' : '#818cf8', cursor: geocoding ? 'not-allowed' : 'pointer',
                            whiteSpace: 'nowrap', opacity: geocoding ? 0.5 : 1,
                        }}
                    >
                        {geocoding ? '...' : '🔍 Address'}
                    </button>
                </div>
            )}

            <div style={{
                height, width: '100%', borderRadius: 12, overflow: 'hidden',
                border: readOnly ? '1px solid rgba(255,255,255,0.07)' : '1px solid rgba(56,189,248,0.25)',
                position: 'relative', zIndex: 0,
                boxShadow: readOnly ? 'none' : '0 2px 12px rgba(56,189,248,0.1)'
            }}>
                <MapContainer center={position} zoom={hasCoords ? 17 : 12} style={{ height: '100%', width: '100%' }} scrollWheelZoom={true}>
                    <TileLayer
                        url="https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
                        attribution='&copy; Google Maps'
                    />
                    {mapCenter && <MapController center={mapCenter} />}
                    <MapClickHandler readOnly={readOnly} onMove={handleMove} />
                    {readOnly
                        ? <Marker position={position} icon={pinIcon} />
                        : <DraggableMarker position={position} onMove={handleMove} />
                    }
                </MapContainer>
            </div>

            {position && !(position[0] === MUMBAI_CENTER[0] && position[1] === MUMBAI_CENTER[1]) && (
                <div style={{ marginTop: 6, fontSize: 11, color: '#475569', textAlign: 'right', fontFamily: 'monospace' }}>
                    {readOnly ? '📍' : '✓'} {position[0].toFixed(5)}, {position[1].toFixed(5)}
                </div>
            )}
        </div>
    );
}
