import { createRoot, hydrateRoot } from "react-dom/client";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/space-grotesk/index.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "../app/globals.css";
import Home from "../app/page";

const root = document.getElementById("root")!;
if (root.hasChildNodes()) hydrateRoot(root, <Home />);
else createRoot(root).render(<Home />);
