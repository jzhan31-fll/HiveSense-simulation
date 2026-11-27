# HiveSense simulation

Open `index.html` in a browser, or use a local server such as the VS Code Live Server extension. No backend, hardware, or install step is needed. Chart.js is included locally.

Use the navigation to open the Overview, Treatment monitoring, Sensor history, Simulation controls, and Hardware connection views separately for screenshots. Each view has its own link (for example `index.html#treatment`). The simulation and settings stay active when switching views; use the pause button in the header to freeze readings before a screenshot. A browser refresh resets the simulation.

All readings are simulated. Adjust the sensor sliders to change readings immediately, even while paused; the internal temperature slider also sets its setpoint. While running, the simulation updates every two seconds. Apply threshold settings to update the status; values outside a range are critical, and values within 10% of a boundary are warnings (zero airflow is treated as the natural lower limit). The manual warning is a demonstration and can be cleared with the same button. Reset restores defaults and clears history.

The Simulation controls view shows the live outdoor, airflow, and calculated internal readings together. The internal temperature model uses its previous reading, the internal setpoint, outdoor temperature, and airflow. Each update adds `0.15 × (setpoint − internal)` and `(outdoor − internal) × (0.005 + 0.04 × airflow / (airflow + 5))`, plus a small random variation; the simulated result is bounded to 30–110°F. These coefficients are illustrative, not calibrated measurements or a physical forecast. External wind does not directly measure internal ventilation, and this modeled reading must not be used for treatment decisions.

The treatment panel uses a separate simulated outdoor temperature, not the internal hive temperature. It classifies temperatures below 50°F as a warning, 50°F to below 86°F as suitable, 86°F to below 92°F as caution, and 92°F or above as critical, using the reference ranges supplied for this demonstration. These boundaries are not product-specific. The adjustable airflow limits are demonstration settings; external wind is not a direct measurement of internal hive ventilation.

The five-day outlook is generated from fixed offsets relative to the simulated outdoor temperature. It is not a real weather forecast or a treatment schedule. It flags simulated lows below 50°F, highs at or above 86°F, and spikes of at least 8°F above the current simulated temperature.

The anemometer uses a simulated 0–5 V output. Its configurable conversion factor defaults to 9 m/s per volt, so the default input range is 0–45 m/s. Changing the factor changes the slider's maximum and clamps the simulated reading if necessary.

`SimulatedSensorSource` in `app.js` separates the source of readings from the dashboard. A future MSP430 integration can replace it with an adapter supplying internal and outdoor temperatures in °F, voltage in V, and wind speed in m/s; the current simulation requires no device connection. Outdoor temperature is a separate simulated input; the prototype's BME280 is shown as the internal sensor, not as an outdoor sensor. The BME280 also supports humidity, but this demonstration does not simulate or display humidity.

These environmental readings do not measure Varroa mites or establish that mites have been eliminated. This monitoring demonstration is not a substitute for the treatment product's instructions or beekeeper safety procedures. Follow the specific product label and applicable safety guidance.
