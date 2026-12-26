// 펀드 페이지 3D 큐브(assets/fund-cube.js)와 IB 페이지 3D 사람들(assets/ib-people.js)이 함께 쓰는 three.js 조각만 묶는다 → vendor/three-lite.js (외부 CDN 없음).
// 다시 만들기: npm i --prefix /tmp/three three@0.188.0 esbuild && cp src/three-lite-entry.js /tmp/three/ &&
//   /tmp/three/node_modules/.bin/esbuild /tmp/three/three-lite-entry.js --bundle --minify --format=iife --global-name=T3 --outfile=vendor/three-lite.js
export { Scene, PerspectiveCamera, WebGLRenderer, Group, Mesh, InstancedMesh, Object3D, MeshPhysicalMaterial, PlaneGeometry, DirectionalLight, PMREMGenerator, NeutralToneMapping, ShadowMaterial, PCFShadowMap, Vector3, Vector2, Color, MeshBasicMaterial, LatheGeometry, SphereGeometry, CylinderGeometry, RingGeometry } from 'three';
export { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
