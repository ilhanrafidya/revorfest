import { Color, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, type Texture, type WebGLRenderer } from "three";

/** Image-based light without an image: a dark room with a few softboxes, filtered on the GPU once. */
export function studioLight(renderer: WebGLRenderer, rim = "#6f5bff"): { map: Texture; dispose: () => void } {
  const room = new Scene();
  room.background = new Color(0.03, 0.03, 0.038);
  const made: { dispose: () => void }[] = [];
  const box = (w: number, h: number, x: number, y: number, z: number, color: Color) => {
    const g = new PlaneGeometry(w, h);
    const m = new MeshBasicMaterial({ color, side: 2 });
    const o = new Mesh(g, m);
    o.position.set(x, y, z);
    o.lookAt(0, 0, 0);
    room.add(o);
    made.push(g, m);
  };
  const lamp = (c: string, k: number) => new Color(c).multiplyScalar(k);
  box(7, 2.2, 0, 7, 3, lamp("#fff4e2", 13)); // key, overhead
  box(1.1, 7, 6, 1.5, 3.5, lamp("#ffffff", 10)); // strip right
  box(0.8, 7, -6.5, 1, 1.5, lamp(rim, 11)); // rim left
  box(0.8, 6, 5, 1, -5, lamp(rim, 6)); // kicker behind
  box(8, 1, 0, -4, 5, lamp("#8fa0c8", 0.8)); // floor bounce
  box(4.5, 3.2, -3.4, 3.2, 6.4, lamp("#fff6ea", 2.6)); // big soft fill by the camera
  box(3, 5, 4.2, 0.5, 6.5, lamp("#dfe4ff", 0.75));
  box(9, 2.6, 0, 1.2, -7, lamp("#ffe9cf", 0.7)); // wall glow, so metal never reflects pure black
  const gen = new PMREMGenerator(renderer);
  const rt = gen.fromScene(room, 0.025);
  gen.dispose();
  made.forEach((d) => d.dispose());
  return { map: rt.texture, dispose: () => rt.dispose() };
}
