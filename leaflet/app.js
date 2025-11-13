// app.js — load KML, convert to GeoJSON, show on Leaflet map and provide value editor
(function(){
  // Check that required libraries are loaded
  if (typeof L === 'undefined' || typeof toGeoJSON === 'undefined') {
    console.error('Required libraries not loaded:', {
      leaflet: typeof L !== 'undefined',
      togeojson: typeof toGeoJSON !== 'undefined'
    });
    return;
  }

  console.log('App starting...');
  const kmlPath = '../Regions and Offices.kml';
  
  // List of Melbourne metro regions
  const metroRegions = [
    'Western Melbourne',
    'Brimbank Melton',
    'Hume Merri-bek',
    'North Eastern Melbourne',
    'Outer Eastern Melbourne',
    'Inner Eastern Melbourne',
    'Southern Melbourne',
    'Bayside Peninsula'
  ];
  
  // Debug: Print list of all expected regions for verification
  const expectedRegions = [
    'Barwon',
    'Bayside Peninsula',
    'Brimbank Melton',
    'Central Highlands',
    'Goulburn',
    'Hume Merri-bek',
    'Inner Eastern Melbourne',
    'Inner Gippsland',
    'Loddon',
    'Mallee',
    'North Eastern Melbourne',
    'Outer Eastern Melbourne',
    'Outer Gippsland',
    'Ovens Murray',
    'Southern Melbourne',
    'Western Melbourne',
    'Wimmera South West'
  ];
  
  console.log('Expected regions:', expectedRegions.length);

  console.log('Initializing map...');
  // Initialize all maps
  const map = L.map('map', {
    minZoom: 4,
    maxZoom: 19
  }).setView([-36.5,144],6);
  
  const metroMap = L.map('metro-map', {
    minZoom: 4,
    maxZoom: 19
  });

  const combinedMap = L.map('combined-map', {
    minZoom: 4,
    maxZoom: 19
  });
  
  console.log('Maps initialized');
  
  // Set plain white background for all maps
  map.createPane('labels');
  map.getPane('labels').style.zIndex = 650;
  metroMap.createPane('labels');
  metroMap.getPane('labels').style.zIndex = 650;
  combinedMap.createPane('labels');
  combinedMap.getPane('labels').style.zIndex = 650;
  
  console.log('Map panes configured');

  let geojsonLayer;
  let metroGeoJsonLayer;
  let features = [];
  const values = {}; // name -> numeric value

  const regionListEl = document.getElementById('regionList');
  const exportBtn = document.getElementById('export');
  const importBtn = document.getElementById('importBtn');
  const importFile = document.getElementById('importFile');

  function fetchKml(){
    console.log('Fetching KML from:', kmlPath);
    return fetch(kmlPath)
      .then(r => {
        if(!r.ok) throw new Error(`Failed to fetch KML: ${r.status} ${r.statusText}`);
        console.log('KML fetched successfully');
        return r.text();
      })
      .catch(err => {
        console.error('KML fetch error:', err);
        throw err;
      });
  }

  function parseKmlToGeojson(kmlText){
    console.log('Parsing KML...');
    try {
      const parser = new DOMParser();
      const kml = parser.parseFromString(kmlText, 'application/xml');
      if(kml.getElementsByTagName('parsererror').length > 0) {
        throw new Error('XML parsing failed');
      }
      console.log('XML parsed, converting to GeoJSON...');
      
      // Handle different ways the library might be exposed
      const converter = window.toGeoJSON || toGeoJSON;
      if (!converter || !converter.kml) {
        throw new Error('toGeoJSON.kml function not found');
      }
      
      const gj = converter.kml(kml);
      
      // Log the raw conversion result first
      console.log('Raw GeoJSON before filtering:', JSON.stringify(gj, null, 2));

      // Filter out Point features (offices), keep only Polygons and MultiPolygons (region boundaries)
      if (gj.features) {
        gj.features = gj.features.filter(f => {
          // Check if it's a valid feature with geometry
          if (!f || !f.geometry) return false;

          // Handle different geometry types
          const geomType = f.geometry.type;
          const isValidType = (
            geomType === 'Polygon' || 
            geomType === 'MultiPolygon' ||
            (geomType === 'GeometryCollection' && f.geometry.geometries?.some(g => 
              g.type === 'Polygon' || g.type === 'MultiPolygon'
            ))
          );

          // Debug logging for feature filtering
          console.log('Feature filtering:', {
            name: f.properties?.name,
            geometryType: geomType,
            isValid: isValidType,
            hasMultiplePolygons: geomType === 'MultiPolygon' ? f.geometry.coordinates.length : 'N/A'
          });

          return isValidType;
        });
      }
      
      // Split features into metro and non-metro
      if (gj.features) {
        // Log all features with full details
        console.log('All features after filtering:', gj.features.map(f => ({
          type: f.geometry?.type,
          name: f.properties?.name || f.properties?.Name,
          folder: f.properties?.folder,
          hasGeometry: !!f.geometry,
          description: f.properties?.description,
          multiPolygonParts: f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates.length : 1,
          allProps: f.properties
        })));
        
        // First, let's see what properties we're getting
      console.log('Raw KML conversion:', gj);
      
      const allFeatures = gj.features.filter(f => {
        // Log each feature's properties for debugging
        console.log('Feature properties:', f.properties);
        
        // Check for both single polygons and collections of polygons
        const isPolygonal = f.geometry && (
          // Direct polygon types
          f.geometry.type === 'Polygon' || 
          f.geometry.type === 'MultiPolygon' ||
          // Handle GeometryCollection that might contain polygons
          (f.geometry.type === 'GeometryCollection' && 
           f.geometry.geometries.some(g => 
             g.type === 'Polygon' || g.type === 'MultiPolygon'
           ))
        );
        
        // Check all possible name properties, including looking in description and styleUrl
        let name = null;
        if (f.properties) {
          // First check direct name properties in order of preference
          if (f.properties) {
            name = f.properties.name ||  // Standard KML name tag
                   f.properties.Name ||  // Alternative capitalization
                   f.properties.n ||     // Custom n tag used in some elements
                   f.properties.N ||     // Alternative capitalization
                   null;
          }
          
          // Look for name in description (some KML files store it there)
          if (!name && f.properties.description) {
            // Look for text before the first hyphen or newline
            const descMatch = f.properties.description.match(/^([^-\n]+?)(?:\s+-|$)/);
            if (descMatch) {
              name = descMatch[1].trim();
            }
          }
          
          // Look in Folder name/n if present
          if (!name && f.properties.folder) {
            name = f.properties.folder;
          }
          
          // Look for area names in known formats
          if (!name && f.properties.description) {
            // Try to match "Area Name Area" pattern
            const areaMatch = f.properties.description.match(/([A-Za-z\s-]+)\s+Area/);
            if (areaMatch) {
              name = areaMatch[1].trim();
            }
          }
        }
        
        if (name) {
          // Clean up the name
          name = name.trim()
            .replace(/\s+Area$/, '') // Remove "Area" suffix
            .replace(/\s+Region$/, '') // Remove "Region" suffix
            .replace(/\s+/g, ' '); // Normalize spaces
          
          console.log('Found named feature:', {
            name,
            geometryType: f.geometry?.type,
            hasGeometry: !!f.geometry,
            properties: f.properties,
            source: 'name property' +
                   (f.properties.n ? ' (n tag)' : '') +
                   (f.properties.description ? ' or description' : '') +
                   (f.properties.folder ? ' or folder' : '')
          });
          
          // Store the found name back in properties for consistency
          f.properties.name = name;
        } else {
          console.log('Unnamed feature:', {
            geometryType: f.geometry?.type,
            hasGeometry: !!f.geometry,
            properties: f.properties
          });
        }
        
        return isPolygonal;
      });
        
        const metroFeatures = allFeatures.filter(f => {
          const name = f.properties && (f.properties.name || f.properties.Name);
          return name && metroRegions.includes(name);
        });
        
        const nonMetroFeatures = allFeatures.filter(f => {
          const name = f.properties && (f.properties.name || f.properties.Name);
          return name && !metroRegions.includes(name);
        });
        
        console.log('Found regions:', allFeatures.map(f => f.properties?.name || f.properties?.Name));
        
        // Update the gj object with non-metro features
        gj.features = nonMetroFeatures;
        
        // Create a new GeoJSON for metro features
        const metroGj = {
          type: 'FeatureCollection',
          features: metroFeatures
        };
        
        console.log('Split into:', nonMetroFeatures.length, 'regional and', metroFeatures.length, 'metro regions');
        return { main: gj, metro: metroGj };
      }
      return { main: gj, metro: { type: 'FeatureCollection', features: [] } };
    } catch(err) {
      console.error('KML parsing error:', err);
      throw err;
    }
  }

  function getValueStyle(name, value) {
    const min = currentMin();
    const max = currentMax();

    return {
      color: '#666', 
      weight: 2, 
      opacity: 1,
      fillOpacity: value === null || value === undefined ? 0.4 : 0.8,
      fillColor: value === null || value === undefined ? '#e0e0e0' : valueToColor(value, min, max)
    };
  }

  function defaultStyle(feature){
    // Get feature name, logging any potential issues
    const name = feature.properties?.name || feature.properties?.Name;
    if (!name) {
      console.warn('Feature missing name:', feature);
    }
    
    const v = (name && values[name] !== undefined) ? values[name] : null;

    // Log styling info for debugging
    console.log('Styling feature:', {
      name,
      geometryType: feature.geometry?.type,
      hasValue: v !== null,
      value: v,
      multiPolygonParts: feature.geometry?.type === 'MultiPolygon' ? feature.geometry.coordinates.length : 1
    });

    return getValueStyle(name, v);
  }

  function addLabel(feature, layer, targetMap) {
    const name = feature.properties && (feature.properties.name || feature.properties.Name) || 'Unnamed';
    // Get the center of the polygon
    const bounds = layer.getBounds();
    const center = bounds.getCenter();
    
    // Get the value if it exists
    const value = values[name];
    const labelText = value !== undefined ? 
      `<div class="label-name">${name}</div><div class="label-value">${value}</div>` : 
      `<div class="label-name">${name}</div>`;
    
    // Create a label with a transparent background
    const icon = L.divIcon({
      className: 'region-label',
      html: `<div class="label-container">${labelText}</div>`,
      iconSize: null, // Let it size to content
      iconAnchor: null
    });
    
    // Add the label to the specified map
    const marker = L.marker(center, {
      icon: icon,
      interactive: false // Makes the label click-through
    }).addTo(targetMap);
    
    // Store reference to marker for updates
    if (!layer.labels) layer.labels = [];
    layer.labels.push(marker);
  }

  function onEachFeature(feature, layer, targetMap){
    // Use name from properties (should be normalized during initial parsing)
    const name = feature.properties?.name || 'Unnamed';
    
    // Add popup with additional info if available
    const desc = feature.properties?.description || '';
    layer.bindPopup(`<strong>${name}</strong>${desc ? '<br>' + desc : ''}`);
    
    // Add the label after a short delay to ensure the layer is added
    setTimeout(() => addLabel(feature, layer, targetMap), 100);
    
    // Handle click to highlight sidebar row
    layer.on('click', ()=>{
      document.querySelectorAll('.region-row').forEach(r=>r.classList.remove('selected'));
      const row = document.querySelector(`[data-name="${cssEscape(name)}"]`);
      if(row) row.classList.add('selected');
    });
  }

  // Color management system
  const colorSystem = {
    // Helper function to interpolate between colors
    interpolate: function(t, colors) {
      const numSegments = colors.length - 1;
      const segment = Math.min(Math.floor(t * numSegments), numSegments - 1);
      const segmentT = (t * numSegments) - segment;
      
      const c1 = colors[segment];
      const c2 = colors[segment + 1];
      
      const r = Math.round(c1[0] + (c2[0] - c1[0]) * segmentT);
      const g = Math.round(c1[1] + (c2[1] - c1[1]) * segmentT);
      const b = Math.round(c1[2] + (c2[2] - c1[2]) * segmentT);
      
      return `rgb(${r},${g},${b})`;
    },

    // Current color spectrum
    spectrum: [
      [255, 204, 0],       // yellow-orange (near zero)
      [255, 255, 0],       // yellow (middle)
      [255, 255, 153]      // light yellow (far from zero)
    ],

    // Function to set a new color spectrum
    setSpectrum: function(colors) {
      this.spectrum = colors;
      updateStyles();
    },

    // Maps a value to a color along the spectrum
    getColor: function(value, min, max) {
      if (min === max) return `rgb(${this.spectrum[0].join(',')})`;
      const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
      return this.interpolate(t, this.spectrum);
    }
  };
  // Example of how to change the color spectrum:
  colorSystem.setSpectrum([
    [153, 51, 153],    // purple
    [255, 51, 51],    // red
    [255, 153, 0],    // orange
    [255, 255, 0],    // yellow
    [255, 255, 153]   // light yellow
]);

  function valueToColor(v, min=0, max=100) {
    return colorSystem.getColor(v, min, max);
  }

  function cssEscape(s){ return s.replace(/"/g,'\"').replace(/\]/g,'\\]'); }

  function rebuildRegionList(){
    regionListEl.innerHTML = '';
    features.forEach(f=>{
      const name = f.properties && (f.properties.name || f.properties.Name) || 'Unnamed';
      const row = document.createElement('div'); row.className = 'region-row'; row.setAttribute('data-name', name);
      const n = document.createElement('div'); n.className = 'region-name'; n.textContent = name;
      const inp = document.createElement('input'); inp.className = 'region-input'; inp.type = 'number'; inp.placeholder = 'value';
      if(values[name] !== undefined) inp.value = values[name];
      inp.addEventListener('input', ()=>{
        const val = inp.value === '' ? null : Number(inp.value);
        if(val === null || Number.isNaN(val)) delete values[name]; else values[name] = val;
        updateStyles();
        saveValues(); // Save to localStorage when values change
      });
      const preview = document.createElement('div'); preview.className = 'color-preview';
      preview.style.background = (values[name] !== undefined) ? valueToColor(values[name], currentMin(), currentMax()) : '#cccccc';
      row.appendChild(n); row.appendChild(inp); row.appendChild(preview);
      regionListEl.appendChild(row);
    });
  }

  function currentMin(){
    const nums = Object.values(values).filter(v=>typeof v === 'number');
    return nums.length ? Math.min(...nums) : 0;
  }
  function currentMax(){
    const nums = Object.values(values).filter(v=>typeof v === 'number');
    return nums.length ? Math.max(...nums) : 100;
  }

  function createLegendControl(isMetro = false) {
    const legend = L.control({ position: 'bottomright' });
    
    legend.onAdd = function() {
      const div = L.DomUtil.create('div', 'region-legend');
      div.innerHTML = '<h4>' + (isMetro ? 'Inner Areas' : 'Outer Areas') + '</h4>';
      return div;
    };
    
    return legend;
  }

  function updateLegend(map, legendControl, featureList) {
    if (!legendControl || !legendControl.getContainer()) return;

    const div = legendControl.getContainer();
    const title = div.querySelector('h4').textContent; // preserve the title
    const items = [];

    // Sort features by value (null values at the bottom)
    featureList.sort((a, b) => {
      const valA = values[a.properties.name];
      const valB = values[b.properties.name];
      if (valA === undefined && valB === undefined) return 0;
      if (valA === undefined) return 1;
      if (valB === undefined) return -1;
      return valB - valA; // Sort descending
    });

    featureList.forEach(feature => {
      const name = feature.properties.name;
      const value = values[name];
      const style = getValueStyle(name, value);
      
      items.push(`
        <div class="legend-item">
          <div class="legend-color" style="background: ${style.fillColor}"></div>
          <div>${name}${value !== undefined ? ': ' + value : ''}</div>
        </div>
      `);
    });

    div.innerHTML = `<h4>${title}</h4>` + items.join('');
  }

  function updateStyles(){
    const min = currentMin();
    const max = currentMax();
    
    // Update map layers
    function updateMapStyle(feature) {
      const name = feature.properties && (feature.properties.name || feature.properties.Name);
      const v = values[name];
      
      // Update labels if they exist
      if (feature.layer && feature.layer.labels) {
        feature.layer.labels.forEach(marker => {
          const labelText = v !== undefined ? 
            `<div class="label-name">${name}</div><div class="label-value">${v}</div>` : 
            `<div class="label-name">${name}</div>`;
          marker.setIcon(L.divIcon({
            className: 'region-label',
            html: `<div class="label-container">${labelText}</div>`,
            iconSize: null,
            iconAnchor: null
          }));
        });
      }
      
      return {
        color: '#666', 
        weight: 2, 
        opacity: 1,
        fillOpacity: v === undefined ? 0.4 : 0.8,
        fillColor: v === undefined ? '#e0e0e0' : valueToColor(v, min, max)
      };
    }
    
    // Update both maps
    if (geojsonLayer) {
      geojsonLayer.eachLayer(layer => {
        const feature = layer.feature;
        feature.layer = layer;  // Store reference to layer
        const style = updateMapStyle(feature);
        layer.setStyle(style);
      });
    }
    if (metroGeoJsonLayer) {
      metroGeoJsonLayer.eachLayer(layer => {
        const feature = layer.feature;
        feature.layer = layer;  // Store reference to layer
        const style = updateMapStyle(feature);
        layer.setStyle(style);
      });
    }
    
    // Update legends
    if (map.legend) {
      const mainFeatures = geojsonLayer.getLayers().map(l => l.feature);
      updateLegend(map, map.legend, mainFeatures);
    }
    if (metroMap.legend) {
      const metroFeatures = metroGeoJsonLayer.getLayers().map(l => l.feature);
      updateLegend(metroMap, metroMap.legend, metroFeatures);
    }
    
    // Update color previews in the sidebar
    document.querySelectorAll('.region-row').forEach(row => {
      const name = row.getAttribute('data-name');
      const preview = row.querySelector('.color-preview');
      const v = values[name];
      if (preview) {
        preview.style.background = v === undefined ? '#cccccc' : valueToColor(v, min, max);
      }
    });
    // update previews
    document.querySelectorAll('.region-row').forEach(row=>{
      const name = row.getAttribute('data-name');
      const preview = row.querySelector('.color-preview');
      const v = values[name];
      preview.style.background = (v === undefined) ? '#cccccc' : valueToColor(v, min, max);
    });
  }

  function wireButtons(){
    const viewSelect = document.getElementById('viewSelect');
    const mainMapEl = document.getElementById('map');
    const metroMapEl = document.getElementById('metro-map');
    const combinedMapEl = document.getElementById('combined-map');
    let labelsVisible = true;
    
    viewSelect.addEventListener('change', () => {
      // Hide all maps first
      [mainMapEl, metroMapEl, combinedMapEl].forEach(el => el.classList.remove('active'));
      
      // Show selected map
      switch(viewSelect.value) {
        case 'regional':
          mainMapEl.classList.add('active');
          map.invalidateSize();
          break;
        case 'metro':
          metroMapEl.classList.add('active');
          metroMap.invalidateSize();
          break;
        case 'combined':
          combinedMapEl.classList.add('active');
          combinedMap.invalidateSize();
          break;
      }
      
      // Update label visibility based on checkbox
      const maps = [map, metroMap, combinedMap];
      maps.forEach(m => {
        if (m._layers) {
          Object.values(m._layers).forEach(layer => {
            if (layer.labels) {
              layer.labels.forEach(label => {
                label.getElement().style.display = labelsVisible ? 'block' : 'none';
              });
            }
          });
        }
      });
    });

    exportBtn.addEventListener('click', ()=>{
      const blob = new Blob([JSON.stringify(values, null, 2)],{type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'region-values.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    importBtn.addEventListener('click', ()=> importFile.click());
    importFile.addEventListener('change', (ev)=>{
      const f = ev.target.files && ev.target.files[0]; if(!f) return;
      const reader = new FileReader();
      reader.onload = ()=>{
        try{
          const obj = JSON.parse(reader.result);
          Object.keys(obj).forEach(k=>{ const n = Number(obj[k]); if(!Number.isNaN(n)) values[k]=n; });
          saveValues(); // Save imported values to localStorage
          rebuildRegionList(); 
          updateStyles();
        }catch(e){ alert('Invalid JSON'); }
      };
      reader.readAsText(f);
    });
  }

  // Load initial values from localStorage
  function loadInitialValues() {
    try {
      const savedValues = localStorage.getItem('regionValues');
      if (savedValues) {
        const obj = JSON.parse(savedValues);
        Object.keys(obj).forEach(k => {
          const n = Number(obj[k]);
          if (!Number.isNaN(n)) values[k] = n;
        });
        console.log('Loaded values from localStorage');
      } else {
        // Default values if nothing is in localStorage
        const defaultValues = {
          "Barwon": 0.15,
          "Bayside Peninsula": -0.78,
          "Brimbank Melton": 0.08,
          "Central Highlands": 0.45,
          "Goulburn": 1.50,
          "Hume Merri-bek": 0.48,
          "Inner Eastern Melbourne": -1.41,
          "Inner Gippsland": 0.87,
          "Loddon": 0.67,
          "Mallee": 1.42,
          "North Eastern Melbourne": -0.53,
          "Outer Eastern Melbourne": -0.49,
          "Outer Gippsland": 1.65,
          "Ovens Murray": 1.18,
          "Southern Melbourne": 0.60,
          "Western Melbourne": -0.56,
          "Wimmera South West": 0.88
        };
        Object.assign(values, defaultValues);
        localStorage.setItem('regionValues', JSON.stringify(defaultValues));
        console.log('Set default values in localStorage');
      }
    } catch (err) {
      console.log('Error loading values:', err.message);
    }
    return Promise.resolve(); // Keep the promise chain working
  }

  // Save values to localStorage whenever they change
  function saveValues() {
    try {
      localStorage.setItem('regionValues', JSON.stringify(values));
      console.log('Saved values to localStorage');
    } catch (err) {
      console.log('Error saving values:', err.message);
    }
  }

  // initialiser
  function init(){
    Promise.all([
      fetchKml().then(parseKmlToGeojson),
      loadInitialValues()
    ]).then(([gj]) => {
      // store features and render both maps
      const { main, metro } = gj;
      
      // Log the features we're about to render
      console.log('Rendering features:', {
        mainFeatures: main.features?.length || 0,
        metroFeatures: metro.features?.length || 0,
        mainNames: main.features?.map(f => f.properties?.name),
        metroNames: metro.features?.map(f => f.properties?.name)
      });
      
      // Main map - all non-metro regions
      features = main.features || [];
      
      // Create legends
      const mainLegend = createLegendControl(false).addTo(map);
      const metroLegend = createLegendControl(true).addTo(metroMap);
      const combinedLegend = createLegendControl(false).addTo(combinedMap);

      // Set up the combined view
      const combinedLayer = L.geoJSON(main, {
        style: defaultStyle,
        onEachFeature: (feature, layer) => onEachFeature(feature, layer, combinedMap)
      }).addTo(combinedMap);

      // Add metro regions to combined view
      const combinedMetroLayer = L.geoJSON(metro, {
        style: defaultStyle,
        onEachFeature: (feature, layer) => onEachFeature(feature, layer, combinedMap)
      }).addTo(combinedMap);

      // Add faint metro outline to main map
      L.geoJSON(metro, {
        style: {
          color: '#333',
          weight: 1,
          opacity: 0.7,
          fillOpacity: 0.15,
          fillColor: '#444'
        }
      }).addTo(map);
      
      // Create GeoJSON layer with specific options for handling multi-geometries
      geojsonLayer = L.geoJSON(main, {
        style: defaultStyle,
        onEachFeature: (feature, layer) => onEachFeature(feature, layer, map),
        // Ensure proper handling of GeometryCollections
        coordsToLatLng: function(coords) {
          return new L.LatLng(coords[1], coords[0], coords[2]);
        }
      }).addTo(map);
      
      if (features.length) {
        map.fitBounds(geojsonLayer.getBounds());
        console.log('Fitted bounds to features');
      }
      
      // Metro map - only Melbourne metropolitan regions
      const metroFeatures = metro.features || [];
      const metroLayer = L.geoJSON(metro, { 
        style: defaultStyle, 
        onEachFeature: (feature, layer) => onEachFeature(feature, layer, metroMap)
      }).addTo(metroMap);
      if (metroFeatures.length) {
        metroMap.fitBounds(metroLayer.getBounds(), {
          padding: [50, 50], // More padding around the bounds
          maxZoom: 9 // Slightly further zoomed out
        });
      }

      // Fit combined map to all features
      if (features.length) {
        combinedMap.fitBounds(combinedLayer.getBounds().extend(combinedMetroLayer.getBounds()), {
          padding: [50, 50],
          maxZoom: 9
        });
      }

      // Store legends for updates
      map.legend = mainLegend;
      metroMap.legend = metroLegend;
      combinedMap.legend = combinedLegend;

      // Initial legend updates
      updateLegend(map, mainLegend, main.features);
      updateLegend(metroMap, metroLegend, metro.features);
      updateLegend(combinedMap, combinedLegend, [...main.features, ...metro.features]);

      // Set up label visibility toggle
      const labelToggle = document.getElementById('labelToggle');
      if (labelToggle) {
        labelToggle.addEventListener('change', () => {
          labelsVisible = labelToggle.checked;
          [map, metroMap, combinedMap].forEach(m => {
            if (m._layers) {
              Object.values(m._layers).forEach(layer => {
                if (layer.labels) {
                  layer.labels.forEach(label => {
                    label.getElement().style.display = labelsVisible ? 'block' : 'none';
                  });
                }
              });
            }
          });
        });
      }
      
      // Store reference to metro layer for updates
      metroGeoJsonLayer = metroLayer;
      
      // Combine all features for the sidebar list
      features = [...features, ...metroFeatures];
      rebuildRegionList();
      wireButtons();
    }).catch(err=>{
      console.error(err); alert('Error loading KML: '+err.message);
    });
  }

  // run
  init();

})();
