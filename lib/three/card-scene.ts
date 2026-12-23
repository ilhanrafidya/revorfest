import { PerspectiveCamera, Scene } from "three";
import type { Kit } from "@/lib/kits";
import { buildCard, SIZE, type Card3D } from "./card";
import type { CardFace } from "./card-texture";
import { createStage, type Stage } from "./stage";
import { createTilt, type Tilt } from "./tilt";

export type CardStage = { setFace: (f: CardFace) => void; gyro: (on: boolean) => void; dispose: () => void };

/** Distance at which the whole card, plus room to turn, fits the view (`tall`: view height / usable height). */
export function fitCard(camera: PerspectiveCamera, room = 1.13, tall = 1) {
  const h = (SIZE.y * room * tall) / 2 / Math.tan((camera.fov * Math.PI) / 360);
  return Math.max(h, (SIZE.x * room * 1.06) / 2 / Math.tan((camera.fov * Math.PI) / 360) / camera.aspect);
}

/** The interactive card: drag to turn, flick to flip, tilt the phone. */
export function mountCard(
  host: HTMLElement,
  p: { face: CardFace; photo: string | null; kit: Kit; low?: boolean; onReady?: () => void; onFail?: () => void },
): CardStage {
  let card: Card3D | null = null;
  let tilt: Tilt | null = null;
  let stage: Stage | null = null;
  let gone = false;
  let pending: CardFace | null = null;
  let swapAt = 0;
  let latest = p.face;

  // the renderer has to exist before the card can bake its pattern, so the scene starts empty
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 0.1, 60);
  let wakeStage = () => {};
  stage = createStage(
    host,
    ({ renderer, canvas, wake }) => {
      wakeStage = wake;
      tilt = createTilt(canvas, wake);
      buildCard(renderer, p.face, p.photo, p.kit)
        .then((c) => {
          if (gone) return c.dispose();
          card = c;
          if (latest !== p.face) c.setFace(latest); // the numbers changed while it was being built
          scene.add(c.group);
          return renderer.compileAsync(scene, camera).then(() => {
            wake();
            requestAnimationFrame(() => requestAnimationFrame(() => !gone && p.onReady?.()));
          });
        })
        .catch(() => p.onFail?.());
      return {
        scene,
        camera,
        update(dt, t) {
          const moving = tilt!.step(dt, t);
          if (!card) return false;
          card.group.rotation.set(tilt!.pitch, tilt!.yaw, 0, "XYZ");
          // new numbers are printed while the card is edge-on
          if (pending && tilt!.yaw >= swapAt) {
            card.setFace(pending);
            pending = null;
          }
          card.sync(camera, t);
          // the Weak card keeps smouldering
          return moving;
        },
        resize() {
          camera.position.set(0, 0, fitCard(camera));
          camera.updateMatrixWorld();
        },
        dispose() {
          gone = true;
          tilt?.dispose();
          card?.dispose();
        },
      };
    },
    { low: p.low, maxDpr: 2.5, onFail: p.onFail },
  );

  return {
    setFace(f) {
      latest = f;
      if (!card || !tilt) return;
      pending = f;
      swapAt = tilt.yaw + Math.PI * 0.5;
      tilt.spin(1);
      wakeStage();
    },
    gyro: (on) => tilt?.gyro(on),
    dispose: () => stage?.dispose(),
  };
}
