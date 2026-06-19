/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Produce a standalone server build so the runtime Docker image only needs
  // `node server.js` (no node_modules copy). This is what frontend/Dockerfile
  // expects.
  output: "standalone",
  // The frontend talks to the backend via WebSocket. The browser resolves
  // NEXT_PUBLIC_WS_URL at *build* time (Next.js inlines public env vars).
  // Override with `--build-arg NEXT_PUBLIC_WS_URL=...` if your backend lives
  // somewhere other than ws://localhost:8765.
  // Transpile @pixiv/three-vrm + three.js (they ship modern ESM).
  transpilePackages: ["@pixiv/three-vrm", "three", "mmd-parser"],
};

export default nextConfig;
