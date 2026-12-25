import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export default function FoodMap({ here, foods }) {
  const box = useRef(null)
  useEffect(() => {
    const center = here ?? foods[0] ?? { lat: 17.0, lng: 80.0 }
    const map = L.map(box.current).setView([center.lat, center.lng], here ? 12 : 6)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map)
    if (here) L.circle([here.lat, here.lng], { radius: 15000, color: '#c2410c', fillOpacity: 0.05 }).addTo(map)
    for (const f of foods) {
      const label = document.createElement('span')
      label.textContent = `${f.title} (${f.servings - f.taken} left)`
      L.circleMarker([f.lat, f.lng], { radius: 9, color: '#c2410c', fillOpacity: 0.8 }).addTo(map).bindPopup(label)
    }
    return () => map.remove()
  }, [here, foods.map(f => f.id + ':' + f.taken).join()])
  return <div className="map" ref={box} />
}
