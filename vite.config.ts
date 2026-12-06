import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The FastAPI backend runs on 127.0.0.1:8765 (see README). /api is proxied so the browser talks to one origin.
const proxy = { "/api": { target: `http://127.0.0.1:${process.env.CIRCL_API_PORT || 8765}`, changeOrigin: false } };
declare const process: { env: Record<string, string | undefined> };
export default defineConfig({ plugins: [react()], server: { proxy }, preview: { proxy } });
