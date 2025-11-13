# Regions map — editable values

This is a simple static web page that loads `Regions and Offices.kml`, converts it to GeoJSON in the browser and displays regions in a Leaflet map. It also provides a sidebar where you can assign numeric values to each region and recolor polygons based on those values.

How to run

The easiest way to run this application is using Visual Studio Code with the Live Server extension. Here's a step-by-step guide for first-time users:

1. Install Visual Studio Code:
   - Go to https://code.visualstudio.com/
   - Click the big blue "Download" button for Windows
   - Once downloaded, run the installer (VSCodeUserSetup-{version}.exe)
   - Follow the installation wizard, keeping all default settings
   - Launch VS Code after installation

2. Install the Live Server extension:
   - Open VS Code
   - Click the Extensions icon on the left sidebar (looks like four squares with one shifted away) or press Ctrl+Shift+X
   - Type "Live Server" in the search bar
   - Look for "Live Server" by Ritwick Dey (it should be the most popular one with millions of downloads)
   - Click the "Install" button
   - Wait for installation to complete

3. Open the project in VS Code:
   - In VS Code, go to File > Open Folder
   - Navigate to and select the folder containing this README file
   - Click "Select Folder"
   - If you see a security prompt asking "Do you trust the authors of the files in this folder?", click "Yes, I trust the authors"

4. Start Live Server:
   - In VS Code's bottom bar (at the very bottom of the window), look for "Go Live"
   - Click "Go Live" - this will start the server
   - Your default web browser should open automatically
   - If the browser doesn't open automatically, open your browser and go to http://127.0.0.1:5500/leaflet/

5. Using the application:
   - The map should now be running in your browser
   - If you see a blank page or errors, try clicking on "index.html" in VS Code and then click "Go Live" again
   - To stop the server when you're done, click "Stop Live Server" in VS Code's bottom bar

Troubleshooting:
- If you don't see "Go Live" in the bottom bar, try closing and reopening VS Code
- If the page shows errors, make sure all files are in the correct locations as described in the "File Structure" section below

2. The page will load `Regions and Offices.kml` (it expects the file at the repository root next to the `leaflet/` folder). If the KML path is different, edit `leaflet/app.js` (variable `kmlPath`).

Features

- Shows polygons from the KML on a Leaflet map.
- Lists each region name in the sidebar with a numeric input.
- Change a value to recolor that region. Use "Auto color" to apply the min→green max→red scale.
- Export values as JSON and import them back.

File Structure

Your folder structure should look like this:
```
regions/                    # Main folder
├── Regions and Offices.kml # KML data file
└── leaflet/               # Web application folder
    ├── index.html         # Main HTML file
    ├── style.css         # Styles
    ├── app.js           # Application code
    └── README.md        # This file
```

Next steps / improvements

- Use a better color scale (e.g., `chroma.js`) and add classification modes (quantiles, buckets).
- Persist values to localStorage or a small backend.
- Allow manual color pick per region.
