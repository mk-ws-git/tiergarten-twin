import "@fontsource-variable/instrument-sans/index.css";
import "@fontsource-variable/newsreader/index.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./ui/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
