// Типы только для того, что CRM использует из liquid-glass-js.
export interface GlRefs {
  gl?: WebGLRenderingContext;
  texture?: WebGLTexture;
  textureSizeLoc?: WebGLUniformLocation;
  scrollYLoc?: WebGLUniformLocation;
  containerPositionLoc?: WebGLUniformLocation;
  blurRadiusLoc?: WebGLUniformLocation;
  edgeIntensityLoc?: WebGLUniformLocation;
  rimIntensityLoc?: WebGLUniformLocation;
}
export interface ContainerOptions {
  type?: 'rounded' | 'circle' | 'pill';
  borderRadius?: number;
  tintOpacity?: number;
}
export default class Container {
  static instances: Container[];
  static pageSnapshot: HTMLCanvasElement | null;
  static isCapturing: boolean;
  static waitingForSnapshot: Container[];
  constructor(options?: ContainerOptions);
  type: 'rounded' | 'circle' | 'pill';
  borderRadius: number;
  element: HTMLElement;
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext | null;
  gl_refs: GlRefs;
  webglInitialized: boolean;
  createElement(): void;
  updateSizeFromDOM(): void;
  capturePageSnapshot(): void;
  initWebGL(): void;
  setupShader(image: HTMLCanvasElement): void;
  startRenderLoop(): void;
  getPosition(): { x: number; y: number };
  render: () => void;
}
