import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  Vector3,
} from 'three';
import {
  assessmentFoldSites,
  type AssessmentInput,
  type FoldSite,
} from '../../../../packages/shared/src/assessment.ts';
import {
  meshJoints,
  meshPositions,
  meshTopology,
  meshVertexCount,
  meshTriangleCount,
} from './anatomy-mesh-data.ts';
import { foldGuide, type AnatomyView } from './anatomy.ts';

export type AnatomyPoint = FoldSite | 'waist' | 'hip';
type Sex = AssessmentInput['sex'];
type Protocol = AssessmentInput['protocol'];
export type BodyMesh = Mesh<BufferGeometry, MeshStandardMaterial>;
export type Landmark = { position: Vector3; normal: Vector3; view: AnatomyView };
const decode = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
export function buildBody(sex: Sex): BodyMesh {
  const raw = decode(meshPositions[sex]),
    topology = decode(meshTopology);
  if (raw.length !== meshVertexCount * 6 || topology.length !== meshTriangleCount * 6)
    throw new Error('Malha anatômica incompleta');
  const pd = new DataView(raw.buffer),
    td = new DataView(topology.buffer);
  const positions = new Float32Array(meshVertexCount * 3);
  const indices = new Uint16Array(meshTriangleCount * 3);
  for (let i = 0; i < positions.length; i++) positions[i] = pd.getInt16(i * 2, true) / 10000;
  for (let i = 0; i < indices.length; i++) indices[i] = td.getUint16(i * 2, true);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const body = new Mesh(
    geometry,
    new MeshStandardMaterial({ color: 0xc3d1c5, roughness: 0.83, metalness: 0, side: DoubleSide }),
  );
  body.updateMatrixWorld(true);
  return body;
}
export function pointKeys(protocol: Protocol, sex: Sex): AnatomyPoint[] {
  return [...assessmentFoldSites(protocol, sex), 'waist', 'hip'];
}
export function pointLabel(key: AnatomyPoint, protocol: Protocol, sex: Sex) {
  return key === 'waist' ? 'Cintura' : key === 'hip' ? 'Quadril' : foldGuide(key, protocol, sex).label;
}
function fromJoint(sex: Sex, key: keyof typeof meshJoints.F) {
  const p = meshJoints[sex][key];
  return new Vector3(p[0], p[1], p[2]);
}
export function getLandmark(
  body: BodyMesh,
  key: AnatomyPoint,
  protocol: Protocol,
  sex: Sex,
): Landmark | null {
  const shoulder = fromJoint(sex, 'joint-r-shoulder'),
    elbow = fromJoint(sex, 'joint-r-elbow');
  const arm = shoulder.clone().lerp(elbow, 0.5);
  const upperLeg = fromJoint(sex, 'joint-r-upper-leg'),
    knee = fromJoint(sex, 'joint-r-knee');
  const thigh = upperLeg.clone().lerp(knee, 0.48),
    pelvis = fromJoint(sex, 'joint-pelvis');
  const thorax = fromJoint(sex, 'joint-spine-2');
  let view: AnatomyView = 'front',
    origin: Vector3;
  const direction = new Vector3(0, 0, -1);
  switch (key) {
    case 'chest':
      origin = new Vector3(
        shoulder.x * (sex === 'F' ? 0.78 : 0.64),
        shoulder.y - (sex === 'F' ? 0.075 : 0.105),
        1,
      );
      break;
    case 'abdomen':
      origin = new Vector3(-0.023, pelvis.y + 0.16, 1);
      break;
    case 'thigh':
      origin = new Vector3(thigh.x, thigh.y, 1);
      break;
    case 'biceps':
      origin = new Vector3(arm.x, arm.y, 1);
      break;
    case 'triceps':
      view = 'back';
      origin = new Vector3(arm.x, arm.y, -1);
      direction.set(0, 0, 1);
      break;
    case 'subscapular':
      view = 'back';
      origin = new Vector3(shoulder.x * 0.56, shoulder.y - 0.17, -1);
      direction.set(0, 0, 1);
      break;
    case 'midaxillary':
      view = 'side';
      origin = new Vector3(0, thorax.y + 0.085, thorax.z);
      direction.set(-1, 0, 0);
      break;
    case 'suprailiac':
      view = protocol === 'durnin' ? 'side' : 'front';
      origin = new Vector3(0, pelvis.y + 0.115, pelvis.z);
      direction.set(-0.88, 0, protocol === 'durnin' ? 0 : 0.55).normalize();
      break;
    case 'waist':
      origin = new Vector3(0, pelvis.y + 0.215, 1);
      break;
    case 'hip':
      origin = new Vector3(0, pelvis.y - 0.045, 1);
      break;
  }
  const ray = new Raycaster(origin, direction, 0, 2);
  const hit = ray.intersectObject(body, false)[0];
  if (!hit?.face) return null;
  const normal = hit.face.normal.clone().normalize();
  const outward = key === 'midaxillary' || key === 'suprailiac' ? direction : direction.clone().negate();
  if (normal.dot(outward) < 0) normal.negate();
  return { position: hit.point.clone().addScaledVector(normal, 0.007), normal, view };
}
export function isVisibleFrom(body: BodyMesh, point: Landmark, camera: Vector3) {
  const ray = point.position.clone().sub(camera),
    dist = ray.length();
  if (dist < 0.001) return false;
  const hit = new Raycaster(camera, ray.normalize(), 0, Math.max(0, dist - 0.012)).intersectObject(
    body,
    false,
  )[0];
  return !hit;
}
export function chooseCamera(body: BodyMesh, point: Landmark, zoom: boolean, distance: number) {
  const target = zoom ? point.position : new Vector3(0, 0.9, 0.02);
  const base = point.view === 'front' ? 0 : point.view === 'back' ? Math.PI : -Math.PI / 2;
  const angles = [0, -0.25, 0.25, -0.55, 0.55, -0.9, 0.9, Math.PI / 2, -Math.PI / 2, Math.PI];
  for (const delta of angles) {
    for (const y of [0, 0.3, -0.3, 0.7, -0.7]) {
      const a = base + delta;
      const camera = target
        .clone()
        .add(new Vector3(Math.sin(a), y, Math.cos(a)).normalize().multiplyScalar(distance));
      if (isVisibleFrom(body, point, camera)) return camera;
    }
  }
  return target.clone().addScaledVector(point.normal, distance);
}
