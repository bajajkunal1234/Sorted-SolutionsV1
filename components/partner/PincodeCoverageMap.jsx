'use client';

import { useState, useMemo, useEffect } from 'react';
import { MapContainer, TileLayer, Circle, Marker, Popup, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, MapPin, Crosshair, Plus, Ban, X, Target, RotateCcw } from 'lucide-react';
import { MUMBAI_LOCALITIES, MUMBAI_LOCALITY_COORDS } from '@/lib/data/mumbaiLocalities';
import { haversineKm } from '@/lib/partnerConfig';

const MUMBAI_DEFAULT_CENTER = [19.119, 72.869];

// Build deduplicated pincode directory with coordinates and locality labels
function buildPincodeDirectory() {
    const byPin = new Map();

    const findCoords = (locName) => {
        if (!locName) return null;
        const clean = locName.toLowerCase();
        for (const [k, v] of Object.entries(MUMBAI_LOCALITY_COORDS)) {
            if (k.toLowerCase() === clean) return v;
        }
        for (const [k, v] of Object.entries(MUMBAI_LOCALITY_COORDS)) {
            const kl = k.toLowerCase();
            if (kl.includes(clean) || clean.includes(kl)) return v;
        }
        return null;
    };

    MUMBAI_LOCALITIES.forEach(item => {
        const pin = String(item.pincode || '').trim();
        if (!pin) return;
        const coords = findCoords(item.name);
        if (!byPin.has(pin)) {
            byPin.set(pin, {
                pincode: pin,
                localities: [item.name],
                latSum: coords ? coords.lat : 0,
                lngSum: coords ? coords.lng : 0,
                coordCount: coords ? 1 : 0,
            });
        } else {
            const entry = byPin.get(pin);
            if (!entry.localities.includes(item.name)) entry.localities.push(item.name);
            if (coords) {
                entry.latSum += coords.lat;
                entry.lngSum += coords.lng;
                entry.coordCount += 1;
            }
        }
    });

    const list = [];
    byPin.forEach(entry => {
        if (entry.coordCount > 0) {
            list.push({
                pincode: entry.pincode,
                localities: entry.localities,
                label: entry.localities.slice(0, 2).join(', '),
                lat: entry.latSum / entry.coordCount,
                lng: entry.lngSum / entry.coordCount,
            });
        }
    });
    return list.sort((a, b) => a.pincode.localeCompare(b.pincode));
}

const PINCODE_DIRECTORY = buildPincodeDirectory();

const homeBaseIcon = new L.DivIcon({
    className: '',
    html: `<div style="width:28px;height:28px;border-radius:50%;background:#111827;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:13px;">🏠</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
});

function MapViewportSync({ focusTarget }) {
    const map = useMap();

    useEffect(() => {
        const t = setTimeout(() => map.invalidateSize(), 250);
        return () => clearTimeout(t);
    }, [map]);

    useEffect(() => {
        if (focusTarget && Array.isArray(focusTarget) && focusTarget.length === 2) {
            map.flyTo(focusTarget, 12, { animate: true, duration: 0.65 });
        }
    }, [focusTarget, map]);

    return null;
}

function HomePinClickCatcher({ enabled, onPick }) {
    useMapEvents({
        click(e) {
            if (enabled && onPick) {
                onPick(e.latlng.lat, e.latlng.lng);
            }
        },
    });
    return null;
}

/**
 * Google-Ads-Style Pincode Location Targeting Map.
 * - Live Add/Remove of Included (Blue) and Excluded (Red) pincodes directly on the map or search bar
 * - Optional Home Pin + Radius (km) auto-targeting
 */
export default function PincodeCoverageMap({
    includedPincodes = [],
    excludedPincodes = [],
    baseLat = null,
    baseLng = null,
    radiusKm = 6,
    onChange,
    readOnly = false,
    height = '320px',
    darkTheme = false,
}) {
    const [searchQuery, setSearchQuery] = useState('');
    const [brushMode, setBrushMode] = useState('include'); // 'include' | 'exclude' | 'home'
    const [focusPoint, setFocusPoint] = useState(
        baseLat && baseLng ? [Number(baseLat), Number(baseLng)] : MUMBAI_DEFAULT_CENTER
    );
    const [locatingGps, setLocatingGps] = useState(false);

    const includedSet = useMemo(() => new Set((includedPincodes || []).map(String)), [includedPincodes]);
    const excludedSet = useMemo(() => new Set((excludedPincodes || []).map(String)), [excludedPincodes]);

    const searchMatches = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return [];
        return PINCODE_DIRECTORY.filter(item =>
            item.pincode.includes(q) ||
            item.localities.some(l => l.toLowerCase().includes(q))
        ).slice(0, 8);
    }, [searchQuery]);

    const emitChange = (nextIncluded, nextExcluded, nextLat = baseLat, nextLng = baseLng, nextRadius = radiusKm) => {
        if (readOnly || !onChange) return;
        onChange({
            included_pincodes: nextIncluded,
            excluded_pincodes: nextExcluded,
            baseLat: nextLat,
            baseLng: nextLng,
            coverageRadiusKm: nextRadius,
        });
    };

    const togglePincode = (pin, targetMode = brushMode) => {
        if (readOnly) return;
        const p = String(pin);
        let inc = [...includedPincodes].map(String);
        let exc = [...excludedPincodes].map(String);

        if (targetMode === 'exclude') {
            inc = inc.filter(x => x !== p);
            if (exc.includes(p)) {
                exc = exc.filter(x => x !== p);
            } else {
                exc.push(p);
            }
        } else {
            exc = exc.filter(x => x !== p);
            if (inc.includes(p)) {
                inc = inc.filter(x => x !== p);
            } else {
                inc.push(p);
            }
        }
        emitChange(inc, exc);
    };

    const removeIncluded = (pin) => {
        if (readOnly) return;
        emitChange(includedPincodes.filter(x => String(x) !== String(pin)), excludedPincodes);
    };

    const removeExcluded = (pin) => {
        if (readOnly) return;
        emitChange(includedPincodes, excludedPincodes.filter(x => String(x) !== String(pin)));
    };

    const applyRadiusSelection = (lat, lng, km) => {
        if (readOnly || !lat || !lng) return;
        const matched = PINCODE_DIRECTORY.filter(item => haversineKm(lat, lng, item.lat, item.lng) <= km)
            .map(item => item.pincode);
        const excSet = new Set(excludedPincodes.map(String));
        const merged = [...new Set([...matched])].filter(pin => !excSet.has(pin));
        emitChange(merged, excludedPincodes, lat, lng, km);
    };

    const handleUseCurrentGps = () => {
        if (readOnly || typeof navigator === 'undefined' || !navigator.geolocation) return;
        setLocatingGps(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const lat = pos.coords.latitude;
                const lng = pos.coords.longitude;
                setFocusPoint([lat, lng]);
                applyRadiusSelection(lat, lng, radiusKm || 6);
                setLocatingGps(false);
            },
            () => {
                setLocatingGps(false);
            },
            { enableHighAccuracy: true, timeout: 8000 }
        );
    };

    const getPinInfo = (pin) => PINCODE_DIRECTORY.find(p => p.pincode === String(pin));

    const surfaceBg = darkTheme ? 'var(--bg-elevated, #1e293b)' : '#ffffff';
    const subtleBg = darkTheme ? 'var(--bg-secondary, #0f172a)' : '#f8fafc';
    const textMain = darkTheme ? 'var(--text-primary, #f8fafc)' : '#0f172a';
    const textMuted = darkTheme ? 'var(--text-secondary, #94a3b8)' : '#64748b';
    const borderCol = darkTheme ? 'var(--border-primary, #334155)' : '#e2e8f0';

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Search + Mode Controls */}
            {!readOnly && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ position: 'relative' }}>
                        <Search size={16} color={textMuted} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search Mumbai pincode or locality (e.g. 400053, Andheri)..."
                            style={{
                                width: '100%',
                                padding: '10px 12px 10px 36px',
                                borderRadius: 10,
                                border: `1px solid ${borderCol}`,
                                backgroundColor: surfaceBg,
                                color: textMain,
                                fontSize: 13.5,
                                boxSizing: 'border-box',
                                outline: 'none',
                            }}
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: textMuted }}
                            >
                                <X size={15} />
                            </button>
                        )}

                        {searchMatches.length > 0 && (
                            <div style={{
                                position: 'absolute',
                                top: 'calc(100% + 4px)',
                                left: 0,
                                right: 0,
                                zIndex: 1200,
                                backgroundColor: surfaceBg,
                                border: `1px solid ${borderCol}`,
                                borderRadius: 12,
                                boxShadow: '0 12px 28px rgba(0,0,0,0.16)',
                                maxHeight: 240,
                                overflowY: 'auto',
                            }}>
                                {searchMatches.map(item => {
                                    const isInc = includedSet.has(item.pincode);
                                    const isExc = excludedSet.has(item.pincode);
                                    return (
                                        <div
                                            key={item.pincode}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: 8,
                                                padding: '9px 12px',
                                                borderBottom: `1px solid ${borderCol}`,
                                            }}
                                        >
                                            <div
                                                onClick={() => setFocusPoint([item.lat, item.lng])}
                                                style={{ cursor: 'pointer', flex: 1, minWidth: 0 }}
                                            >
                                                <div style={{ fontWeight: 700, fontSize: 13, color: textMain }}>
                                                    {item.pincode}
                                                </div>
                                                <div style={{ fontSize: 11.5, color: textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {item.localities.join(', ')}
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        togglePincode(item.pincode, 'include');
                                                        setFocusPoint([item.lat, item.lng]);
                                                    }}
                                                    style={{
                                                        padding: '5px 10px',
                                                        borderRadius: 8,
                                                        border: 'none',
                                                        fontSize: 11.5,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                        backgroundColor: isInc ? '#2563eb' : 'rgba(37,99,235,0.12)',
                                                        color: isInc ? '#ffffff' : '#2563eb',
                                                    }}
                                                >
                                                    {isInc ? 'Targeted ✓' : '+ Target'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        togglePincode(item.pincode, 'exclude');
                                                        setFocusPoint([item.lat, item.lng]);
                                                    }}
                                                    style={{
                                                        padding: '5px 9px',
                                                        borderRadius: 8,
                                                        border: 'none',
                                                        fontSize: 11.5,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                        backgroundColor: isExc ? '#ef4444' : 'rgba(239,68,68,0.1)',
                                                        color: isExc ? '#ffffff' : '#ef4444',
                                                    }}
                                                >
                                                    {isExc ? 'Excluded' : 'Exclude'}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Google Ads style brush selector + Radius quick button */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <button
                            type="button"
                            onClick={() => setBrushMode('include')}
                            style={{
                                padding: '6px 10px',
                                borderRadius: 8,
                                border: `1px solid ${brushMode === 'include' ? '#2563eb' : borderCol}`,
                                backgroundColor: brushMode === 'include' ? '#eff6ff' : surfaceBg,
                                color: brushMode === 'include' ? '#1d4ed8' : textMuted,
                                fontSize: 12,
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                cursor: 'pointer',
                            }}
                        >
                            <Plus size={13} /> Tap Map = Target
                        </button>
                        <button
                            type="button"
                            onClick={() => setBrushMode('exclude')}
                            style={{
                                padding: '6px 10px',
                                borderRadius: 8,
                                border: `1px solid ${brushMode === 'exclude' ? '#ef4444' : borderCol}`,
                                backgroundColor: brushMode === 'exclude' ? '#fef2f2' : surfaceBg,
                                color: brushMode === 'exclude' ? '#dc2626' : textMuted,
                                fontSize: 12,
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                cursor: 'pointer',
                            }}
                        >
                            <Ban size={13} /> Exclude
                        </button>
                        <button
                            type="button"
                            onClick={() => setBrushMode('home')}
                            style={{
                                padding: '6px 10px',
                                borderRadius: 8,
                                border: `1px solid ${brushMode === 'home' ? '#0f172a' : borderCol}`,
                                backgroundColor: brushMode === 'home' ? '#f1f5f9' : surfaceBg,
                                color: brushMode === 'home' ? '#0f172a' : textMuted,
                                fontSize: 12,
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                cursor: 'pointer',
                            }}
                        >
                            <MapPin size={13} /> Set Home Pin
                        </button>
                        <button
                            type="button"
                            onClick={handleUseCurrentGps}
                            disabled={locatingGps}
                            style={{
                                padding: '6px 10px',
                                borderRadius: 8,
                                border: `1px solid ${borderCol}`,
                                backgroundColor: '#ecfdf5',
                                color: '#047857',
                                fontSize: 12,
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                cursor: 'pointer',
                                marginLeft: 'auto',
                            }}
                        >
                            <Crosshair size={13} /> {locatingGps ? 'Locating...' : 'GPS + Radius'}
                        </button>
                    </div>

                    {/* Radius Bar when Home Pin is set */}
                    {baseLat && baseLng && (
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: '8px 12px',
                            borderRadius: 10,
                            backgroundColor: subtleBg,
                            border: `1px solid ${borderCol}`,
                            fontSize: 12,
                        }}>
                            <Target size={14} color="#2563eb" />
                            <span style={{ color: textMain, fontWeight: 600 }}>Radius: {radiusKm} km</span>
                            <input
                                type="range"
                                min={2}
                                max={20}
                                step={1}
                                value={radiusKm}
                                onChange={(e) => {
                                    const km = Number(e.target.value);
                                    applyRadiusSelection(baseLat, baseLng, km);
                                }}
                                style={{ flex: 1, accentColor: '#2563eb' }}
                            />
                            <button
                                type="button"
                                onClick={() => emitChange([], [], baseLat, baseLng, radiusKm)}
                                style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                            >
                                <RotateCcw size={11} /> Clear
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Live Interactive Map */}
            <div style={{
                height,
                width: '100%',
                borderRadius: 14,
                overflow: 'hidden',
                border: `1px solid ${borderCol}`,
                position: 'relative',
                zIndex: 1,
            }}>
                <MapContainer
                    center={focusPoint}
                    zoom={11}
                    style={{ height: '100%', width: '100%' }}
                    scrollWheelZoom={true}
                >
                    <TileLayer
                        attribution="&copy; Google Maps"
                        url="https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
                    />
                    <MapViewportSync focusTarget={focusPoint} />
                    <HomePinClickCatcher
                        enabled={!readOnly && brushMode === 'home'}
                        onPick={(lat, lng) => {
                            setFocusPoint([lat, lng]);
                            applyRadiusSelection(lat, lng, radiusKm || 6);
                            setBrushMode('include');
                        }}
                    />

                    {/* Home Radius Ring */}
                    {baseLat && baseLng && (
                        <>
                            <Circle
                                center={[Number(baseLat), Number(baseLng)]}
                                radius={(Number(radiusKm) || 6) * 1000}
                                pathOptions={{
                                    color: '#0f172a',
                                    weight: 1.5,
                                    dashArray: '6 5',
                                    fillColor: '#2563eb',
                                    fillOpacity: 0.04,
                                }}
                                interactive={false}
                            />
                            <Marker position={[Number(baseLat), Number(baseLng)]} icon={homeBaseIcon}>
                                <Popup>Home / Base Location ({radiusKm} km radius)</Popup>
                            </Marker>
                        </>
                    )}

                    {/* All Mumbai Pincode Target Zones */}
                    {PINCODE_DIRECTORY.map(zone => {
                        const isInc = includedSet.has(zone.pincode);
                        const isExc = excludedSet.has(zone.pincode);

                        // In readOnly mode, only render selected zones prominently
                        if (readOnly && !isInc && !isExc) return null;

                        const pathOptions = isInc
                            ? { color: '#1d4ed8', weight: 2.5, fillColor: '#2563eb', fillOpacity: 0.34 }
                            : isExc
                            ? { color: '#dc2626', weight: 2, dashArray: '4 4', fillColor: '#ef4444', fillOpacity: 0.28 }
                            : { color: '#94a3b8', weight: 1, fillColor: '#cbd5e1', fillOpacity: 0.14 };

                        return (
                            <Circle
                                key={zone.pincode}
                                center={[zone.lat, zone.lng]}
                                radius={1150}
                                pathOptions={pathOptions}
                                eventHandlers={{
                                    click: () => {
                                        if (!readOnly && brushMode !== 'home') {
                                            togglePincode(zone.pincode, brushMode);
                                        }
                                    },
                                }}
                            >
                                <Tooltip direction="top" sticky>
                                    <div style={{ fontSize: 11.5, lineHeight: 1.35 }}>
                                        <strong>{zone.pincode}</strong> — {zone.label}
                                        <div style={{ fontSize: 10.5, color: isInc ? '#2563eb' : isExc ? '#ef4444' : '#64748b' }}>
                                            {isInc ? 'Targeted (Click to remove)' : isExc ? 'Excluded (Click to remove)' : 'Click to target'}
                                        </div>
                                    </div>
                                </Tooltip>
                            </Circle>
                        );
                    })}
                </MapContainer>

                {/* Live Coverage Counter Overlay */}
                <div style={{
                    position: 'absolute',
                    bottom: 10,
                    left: 10,
                    zIndex: 800,
                    backgroundColor: 'rgba(15, 23, 42, 0.88)',
                    color: '#ffffff',
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    pointerEvents: 'none',
                }}>
                    <span style={{ color: '#60a5fa' }}>{includedPincodes.length} Targeted</span>
                    {excludedPincodes.length > 0 && (
                        <span style={{ color: '#fca5a5' }}>• {excludedPincodes.length} Excluded</span>
                    )}
                </div>
            </div>

            {/* Selected Included / Excluded Chips — Removing immediately un-shades map */}
            {(includedPincodes.length > 0 || excludedPincodes.length > 0) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {includedPincodes.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {includedPincodes.map(pin => {
                                const info = getPinInfo(pin);
                                return (
                                    <span
                                        key={pin}
                                        onClick={() => info && setFocusPoint([info.lat, info.lng])}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                            padding: '4px 9px',
                                            borderRadius: 999,
                                            backgroundColor: '#eff6ff',
                                            border: '1px solid #bfdbfe',
                                            color: '#1d4ed8',
                                            fontSize: 11.5,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <span>{pin}{info?.localities?.[0] ? ` · ${info.localities[0]}` : ''}</span>
                                        {!readOnly && (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); removeIncluded(pin); }}
                                                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#1d4ed8', display: 'flex' }}
                                                aria-label={`Remove ${pin}`}
                                            >
                                                <X size={13} />
                                            </button>
                                        )}
                                    </span>
                                );
                            })}
                        </div>
                    )}
                    {excludedPincodes.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {excludedPincodes.map(pin => {
                                const info = getPinInfo(pin);
                                return (
                                    <span
                                        key={`exc-${pin}`}
                                        onClick={() => info && setFocusPoint([info.lat, info.lng])}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                            padding: '4px 9px',
                                            borderRadius: 999,
                                            backgroundColor: '#fef2f2',
                                            border: '1px solid #fecaca',
                                            color: '#dc2626',
                                            fontSize: 11.5,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <span>Excluded: {pin}{info?.localities?.[0] ? ` · ${info.localities[0]}` : ''}</span>
                                        {!readOnly && (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); removeExcluded(pin); }}
                                                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#dc2626', display: 'flex' }}
                                                aria-label={`Remove excluded ${pin}`}
                                            >
                                                <X size={13} />
                                            </button>
                                        )}
                                    </span>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
