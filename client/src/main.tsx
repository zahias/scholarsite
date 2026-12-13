import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "./index.css";
import "./styles/tokens-v2.css";
import { initDesignFlag } from "./lib/designFlag";

initDesignFlag();

createRoot(document.getElementById("root")!).render(<App />);
