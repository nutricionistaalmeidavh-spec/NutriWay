import { useEffect, useRef } from 'react';
import {
  AmbientLight,
  Color,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Button } from '@/components/ui/button';
import {
  buildBody,
  chooseCamera,
  getLandmark,
  isVisibleFrom,
  pointKeys,
  pointLabel,
  type AnatomyPoint,
  type Landmark,
} from '@/lib/anatomy-3d-geometry';
import { validFold, type AssessmentInput } from '../../../../../packages/shared/src/assessment.ts';

type Props = {
  sex: AssessmentInput['sex'];
  protocol: AssessmentInput['protocol'];
  selected: AnatomyPoint;
  zoom: boolean;
  values: Record<string, string>;
  onPick: (key: AnatomyPoint) => void;
  onZoom: () => void;
  onUnavailable: () => void;
};
type Runtime = {
  focus: (key: AnatomyPoint, zoom: boolean) => void;
  preset: (angle: number) => void;
  turn: (step: number) => void;
  scale: (factor: number) => void;
};
export function Anatomy3D({ sex, protocol, selected, zoom, values, onPick, onZoom, onUnavailable }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const runtime = useRef<Runtime | null>(null);
  const keys = pointKeys(protocol, sex);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      onUnavailable();
      return;
    }
    const canvas = renderer.domElement;
    canvas.className = 'nw-anatomy-canvas';
    canvas.setAttribute('aria-label', 'Modelo anatômico 3D rotacionável');
    canvas.setAttribute('role', 'img');
    node.prepend(canvas);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(new Color(0xe9f1eb), 0);
    const scene = new Scene();
    const camera = new PerspectiveCamera(34, 1, 0.03, 25);
    camera.position.set(0, 0.9, 3.6);
    const body = buildBody(sex);
    scene.add(body, new AmbientLight(0xffffff, 1.25));
    const key = new DirectionalLight(0xffffff, 2.4);
    key.position.set(-3, 4, 4);
    const fill = new DirectionalLight(0xe4f5ff, 1.1);
    fill.position.set(3, 1, -4);
    scene.add(key, fill);
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 0.9, 0.02);
    controls.enableDamping = false;
    controls.enablePan = false;
    controls.minDistance = 0.45;
    controls.maxDistance = 9;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI - 0.12;
    controls.rotateSpeed = 0.75;
    controls.zoomSpeed = 0.9;
    const markers = new Map<AnatomyPoint, Landmark>();
    const buttons = new Map<AnatomyPoint, HTMLButtonElement>();
    for (const k of pointKeys(protocol, sex)) {
      const point = getLandmark(body, k, protocol, sex);
      const button = node.querySelector<HTMLButtonElement>('[data-point="' + k + '"]');
      if (point && button) {
        markers.set(k, point);
        buttons.set(k, button);
      }
    }
    if (markers.size !== pointKeys(protocol, sex).length) {
      controls.dispose();
      body.geometry.dispose();
      body.material.dispose();
      renderer.dispose();
      canvas.remove();
      onUnavailable();
      return;
    }
    let width = 1,
      height = 1,
      disposed = false;
    const draw = () => {
      if (disposed) return;
      camera.updateMatrixWorld(true);
      renderer.render(scene, camera);
      const occupied: { x: number; y: number }[] = [];
      for (const [k, p] of markers) {
        const b = buttons.get(k)!;
        const projection = p.position.clone().project(camera);
        const visible =
          projection.z >= -1 &&
          projection.z <= 1 &&
          Math.abs(projection.x) < 0.96 &&
          Math.abs(projection.y) < 0.96 &&
          isVisibleFrom(body, p, camera.position);
        b.hidden = !visible;
        if (visible) {
          const ax = ((projection.x + 1) * width) / 2,
            ay = ((1 - projection.y) * height) / 2;
          const offsets = [
            [0, 0],
            [30, -18],
            [-30, -18],
            [34, 20],
            [-34, 20],
            [0, -45],
            [0, 45],
            [50, 0],
            [-50, 0],
          ];
          let best = { x: ax, y: ay };
          for (const [dx, dy] of offsets) {
            best = {
              x: Math.max(22, Math.min(width - 22, ax + dx)),
              y: Math.max(22, Math.min(height - 22, ay + dy)),
            };
            if (occupied.every((p) => Math.hypot(best.x - p.x, best.y - p.y) >= 44)) break;
          }
          occupied.push(best);
          b.style.left = best.x + 'px';
          b.style.top = best.y + 'px';
          b.style.setProperty('--leader-length', Math.hypot(ax - best.x, ay - best.y) + 'px');
          b.style.setProperty('--leader-angle', Math.atan2(ay - best.y, ax - best.x) + 'rad');
        }
      }
      node.dataset.azimuth = controls.getAzimuthalAngle().toFixed(4);
      node.dataset.distance = camera.position.distanceTo(controls.target).toFixed(3);
    };
    function fullDistance() {
      return Math.max(
        3.6,
        1.35 / (Math.max(camera.aspect, 0.35) * 2 * Math.tan((camera.fov * Math.PI) / 360)),
      );
    }
    function resize() {
      if (disposed || !node || !node.clientWidth || !node.clientHeight) return;
      width = Math.max(1, node.clientWidth);
      height = Math.max(1, node.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      draw();
    }
    const focus = (k: AnatomyPoint, near: boolean) => {
      const p = markers.get(k);
      if (!p) return;
      controls.target.copy(near ? p.position : new Vector3(0, 0.9, 0.02));
      camera.position.copy(chooseCamera(body, p, near, near ? 0.9 : fullDistance()));
      controls.update();
      draw();
    };
    const preset = (a: number) => {
      const distance = fullDistance();
      controls.target.set(0, 0.9, 0.02);
      camera.position.set(Math.sin(a) * distance, 0.9, Math.cos(a) * distance + 0.02);
      controls.update();
      draw();
    };
    const turn = (step: number) => {
      const relative = camera.position.clone().sub(controls.target);
      relative.applyAxisAngle(new Vector3(0, 1, 0), step);
      camera.position.copy(controls.target).add(relative);
      controls.update();
      draw();
    };
    const scale = (factor: number) => {
      const offset = camera.position.clone().sub(controls.target);
      offset.setLength(
        Math.max(controls.minDistance, Math.min(controls.maxDistance, offset.length() * factor)),
      );
      camera.position.copy(controls.target).add(offset);
      controls.update();
      draw();
    };
    runtime.current = { focus, preset, turn, scale };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(node);
    controls.addEventListener('change', draw);
    const lost = (event: Event) => {
      event.preventDefault();
      onUnavailable();
    };
    canvas.addEventListener('webglcontextlost', lost);
    resize();
    preset(0);
    node.dataset.ready = 'true';
    return () => {
      disposed = true;
      delete node.dataset.ready;
      runtime.current = null;
      resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      controls.removeEventListener('change', draw);
      controls.dispose();
      body.geometry.dispose();
      body.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, [sex, protocol, onUnavailable]);
  useEffect(() => {
    runtime.current?.focus(selected, zoom);
  }, [selected, zoom, sex, protocol]);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1" aria-label="Vistas do modelo 3D">
        <Button type="button" variant="outline" size="sm" onClick={() => runtime.current?.preset(0)}>
          Anterior 3D
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => runtime.current?.preset(-Math.PI / 2)}
        >
          Lateral 3D
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => runtime.current?.preset(Math.PI)}>
          Posterior 3D
        </Button>
      </div>
      <p role="status" className="text-sm font-semibold">
        Ponto selecionado · {pointLabel(selected, protocol, sex)}
      </p>
      <div
        tabIndex={0}
        role="group"
        aria-label="Modelo 3D. Use as setas para girar e mais ou menos para ajustar o zoom."
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
            runtime.current?.turn(((event.key === 'ArrowLeft' ? -1 : 1) * Math.PI) / 6);
          else if (['+', '=', '-'].includes(event.key))
            runtime.current?.scale(event.key === '-' ? 1.25 : 0.8);
          else return;
          event.preventDefault();
        }}
        ref={host}
        className="nw-anatomy-3d-stage"
        data-testid="anatomy-3d"
      >
        <div className="nw-anatomy-3d-hint">Arraste para girar · pinça ou roda para aproximar</div>
        {keys.map((k, i) => {
          const value = values[k] ?? '';
          const filled =
            k === 'waist' || k === 'hip'
              ? Number(value) > 0 && Number(value) <= 300
              : validFold(Number(value));
          return (
            <button
              key={k}
              type="button"
              data-point={k}
              hidden
              aria-label={'Ponto ' + pointLabel(k, protocol, sex) + ' 3D'}
              aria-pressed={selected === k}
              title={pointLabel(k, protocol, sex)}
              data-filled={filled}
              className="nw-anatomy-pin nw-anatomy-3d-pin"
              onClick={() => onPick(k)}
            >
              <span>{i + 1}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1" aria-label="Controles acessíveis do modelo">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => runtime.current?.turn(-Math.PI / 6)}
          aria-label="Girar modelo para esquerda"
        >
          ← Girar
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => runtime.current?.turn(Math.PI / 6)}
          aria-label="Girar modelo para direita"
        >
          Girar →
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => runtime.current?.scale(0.8)}
          aria-label="Aumentar zoom 3D"
        >
          +
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => runtime.current?.scale(1.25)}
          aria-label="Diminuir zoom 3D"
        >
          −
        </Button>
        <Button type="button" variant="outline" size="sm" aria-pressed={zoom} onClick={onZoom}>
          {zoom ? 'Voltar ao corpo inteiro' : 'Ampliar ponto 3D'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Modelo de superfície genérico. Os pontos giram com a malha e ficam ocultos quando estão atrás do
        corpo. Não representa a composição corporal do paciente.
      </p>
    </div>
  );
}
