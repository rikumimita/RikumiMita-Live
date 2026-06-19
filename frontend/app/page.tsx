import Stage from "@/components/Stage";

/**
 * The single full-viewport "stage": Rikumi's room + avatar with all UI overlaid.
 * Everything is client-rendered (animation, audio, websocket), so the page itself
 * is a thin server shell that mounts the client <Stage />.
 */
export default function Home() {
  return <Stage />;
}
