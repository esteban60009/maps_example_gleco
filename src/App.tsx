import { useState, useEffect, useRef } from 'react';
import { GoogleMap, useJsApiLoader, DirectionsRenderer, Marker, Autocomplete } from '@react-google-maps/api';
import './App.css'; // <--- IMPORTANTE: Importamos los estilos nuevos

const libraries: any[] = ['places', 'geometry'];
const center = { lat: 19.4326, lng: -99.1332 };

const gpsOptions = {
  enableHighAccuracy: true,
  timeout: 5000,
  maximumAge: 0
};

function App() {
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [directionsResponse, setDirectionsResponse] = useState<any>(null);
  const [routeSteps, setRouteSteps] = useState<any[]>([]);
  const [routePath, setRoutePath] = useState<google.maps.LatLng[]>([]);
  
  const [distance, setDistance] = useState('');
  const [duration, setDistanceDuration] = useState('');
  
  const [visualPosition, setVisualPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [heading, setHeading] = useState(0);

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);

  const destRef = useRef<HTMLInputElement>(null);

  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: "AIzaSyAqwQRc5wDz2pvJuw_crdqgh8T7gnybVnA", // <--- TU API KEY
    libraries: libraries,
    language: 'es',
  });

  useEffect(() => {
    if (!navigator.geolocation) return;

    const watcher = navigator.geolocation.watchPosition(
      (position) => {
        if (position.coords.accuracy > 50 && isNavigating) return;

        const rawLat = position.coords.latitude;
        const rawLng = position.coords.longitude;
        const rawPos = new google.maps.LatLng(rawLat, rawLng);

        let finalPos = { lat: rawLat, lng: rawLng };
        let newHeading = position.coords.heading || heading;

        if (isNavigating && routePath.length > 0) {
          const snapped = getClosestPointOnPath(rawPos, routePath);
          if (snapped) {
             finalPos = { lat: snapped.lat(), lng: snapped.lng() };
             if (!position.coords.heading && visualPosition) {
                const prev = new google.maps.LatLng(visualPosition.lat, visualPosition.lng);
                newHeading = google.maps.geometry.spherical.computeHeading(prev, snapped);
             }
          }
        }

        setVisualPosition(finalPos);
        setHeading(newHeading);

        if (isNavigating && map) {
          map.panTo(finalPos);
          map.setZoom(19);
          checkProgress(finalPos);
        }
      },
      (error) => console.log("Error GPS:", error),
      gpsOptions
    );

    return () => navigator.geolocation.clearWatch(watcher);
  }, [isNavigating, map, routePath, visualPosition]);

  function getClosestPointOnPath(userPos: google.maps.LatLng, path: google.maps.LatLng[]) {
    if (!google.maps.geometry.poly.isLocationOnEdge(userPos, new google.maps.Polyline({ path }), 10e-5)) {
      // return null; 
    }
    let minDistance = Number.MAX_VALUE;
    let closest = userPos;
    for (let i = 0; i < path.length; i++) {
      const dist = google.maps.geometry.spherical.computeDistanceBetween(userPos, path[i]);
      if (dist < minDistance) {
        minDistance = dist;
        closest = path[i];
      }
    }
    if (minDistance < 40) return closest;
    return userPos;
  }

  function checkProgress(userPos: { lat: number; lng: number }) {
    if (currentStepIndex >= routeSteps.length) return;
    const nextStepLocation = routeSteps[currentStepIndex].end_location;
    // @ts-ignore
    const distanceToTurn = google.maps.geometry.spherical.computeDistanceBetween(
      new google.maps.LatLng(userPos.lat, userPos.lng),
      nextStepLocation
    );

    if (distanceToTurn < 25) {
      const nextIndex = currentStepIndex + 1;
      setCurrentStepIndex(nextIndex);
      const element = document.getElementById(`step-${nextIndex}`);
      if (element) element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  async function calculateRoute() {
    if (!visualPosition || !destRef.current || destRef.current.value === '') return;
    // @ts-ignore
    const directionsService = new google.maps.DirectionsService();
    try {
      const results = await directionsService.route({
        origin: visualPosition,
        destination: destRef.current.value,
        // @ts-ignore
        travelMode: google.maps.TravelMode.DRIVING,
        language: 'es'
      });
      setDirectionsResponse(results);
      const leg = results.routes[0].legs[0];
      setDistance(leg.distance?.text || '');
      setDistanceDuration(leg.duration?.text || '');
      setRouteSteps(leg.steps);
      setRoutePath(results.routes[0].overview_path);
      setCurrentStepIndex(0);
      setIsNavigating(true);
    } catch (error) {
      alert("No se pudo calcular la ruta.");
    }
  }

  function clearRoute() {
    setDirectionsResponse(null);
    setDistance('');
    setDistanceDuration('');
    setRouteSteps([]);
    setIsNavigating(false);
    setRoutePath([]);
    if (destRef.current) destRef.current.value = '';
    if (map && visualPosition) {
      map.panTo(visualPosition);
      map.setZoom(15);
    }
  }

  if (!isLoaded) return <div>Cargando...</div>;

  return (
    <div className="main-container">
      {/* PANEL LATERAL (Ahora usa clases CSS) */}
      <div className="sidebar">
        <h2 style={{marginTop: 0, color: '#333', fontSize: '1.2rem'}}>Navegador React</h2>
        
        <div style={{ marginBottom: '10px' }}>
          <Autocomplete>
            <input ref={destRef} type="text" placeholder="Destino..." style={{ width: '100%', padding: '12px', marginBottom: '10px', boxSizing: 'border-box' }} />
          </Autocomplete>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button onClick={calculateRoute} style={{ flex: 1, padding: '12px', background: '#2196F3', color: 'white', border: 'none', borderRadius: '4px' }}>INICIAR</button>
            <button onClick={clearRoute} style={{ padding: '12px', background: '#f44336', color: 'white', border: 'none', borderRadius: '4px' }}>X</button>
          </div>
        </div>

        {distance && <div style={{ padding: '8px', background: '#e3f2fd', borderRadius: '4px', marginBottom: '5px', fontSize: '0.9rem' }}><strong>{distance}</strong> ({duration})</div>}
        
        <div className="steps-container">
          {routeSteps.map((step: any, index: number) => (
            <div id={`step-${index}`} key={index} style={{ 
              padding: '10px', marginBottom: '5px', borderRadius: '5px',
              backgroundColor: index === currentStepIndex ? '#4CAF50' : (index < currentStepIndex ? '#eee' : 'white'),
              color: index === currentStepIndex ? 'white' : 'black',
              borderBottom: '1px solid #ddd',
              fontSize: '0.9rem'
            }}>
              <div dangerouslySetInnerHTML={{ __html: step.instructions }} />
              <small style={{ fontWeight: 'bold' }}>{step.distance?.text}</small>
            </div>
          ))}
        </div>
      </div>

      {/* MAPA */}
      <div className="map-wrapper">
        <GoogleMap
          mapContainerStyle={{ width: '100%', height: '100%' }}
          center={center}
          zoom={15}
          onLoad={(mapInstance) => setMap(mapInstance)}
          options={{ zoomControl: false, streetViewControl: false, mapTypeControl: false, fullscreenControl: false }}
        >
          {visualPosition && (
            <Marker 
              position={visualPosition} 
              icon={{
                path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
                scale: 6,
                fillColor: "#2196F3",
                fillOpacity: 1,
                strokeWeight: 2,
                strokeColor: "white",
                rotation: heading
              }}
            />
          )}
          {directionsResponse && (
            <DirectionsRenderer directions={directionsResponse} options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#1976D2', strokeWeight: 6 } }} />
          )}
        </GoogleMap>
      </div>
    </div>
  );
}

export default App;