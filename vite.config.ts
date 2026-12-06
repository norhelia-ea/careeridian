import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The FastAPI backend runs on 127.0.0.1:8765 (see README). /api is proxied so the browser talks to one origin.
const proxy = { "/api": { target: "http://127.0.0.1:8765", changeOrigin: false } };
export default defineConfig({ plugins: [react()], server: { proxy }, preview: { proxy } });
