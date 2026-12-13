import { Application, Container, TextureStyle } from 'pixi.js';

export interface Layers {
  terrain: Container;
  bodies: Container;
  figures: Container;
  fx: Container;
  blocks: Container;
  /** Screen-space, not transformed by the camera. */
  overlay: Container;
}

export interface App {
  app: Application;
  /** Transformed by the camera. */
  world: Container;
  layers: Layers;
}

export async function createApp(canvasParent: HTMLElement): Promise<App> {
  TextureStyle.defaultOptions.scaleMode = 'nearest';
  const app = new Application();
  await app.init({
    resizeTo: canvasParent,
    background: '#1c2418',
    antialias: false,
    roundPixels: true,
    autoDensity: true,
    resolution: window.devicePixelRatio || 1,
  });
  canvasParent.appendChild(app.canvas);
  const world = new Container();
  const mk = (label: string): Container => Object.assign(new Container(), { label });
  const terrain = mk('terrain'), bodies = mk('bodies'), figures = mk('figures'), fx = mk('fx'), blocks = mk('blocks');
  world.addChild(terrain, bodies, figures, fx, blocks);
  const overlay = mk('overlay');
  app.stage.addChild(world, overlay);
  return { app, world, layers: { terrain, bodies, figures, fx, blocks, overlay } };
}
