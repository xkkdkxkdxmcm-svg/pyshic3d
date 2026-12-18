import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as CANNON from 'cannon-es';

// --- SAHNE VE RENDERER ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 40, 140);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(16, 12, 18);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

// --- IŞIKLAR VE GÜNEŞ ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.5);
sunLight.position.set(20, 25, 20);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 100;
const d = 35;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
scene.add(sunLight);

// --- FİZİK DÜNYASI (CANNON-ES) ---
const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, -9.82, 0),
});
world.broadphase = new CANNON.SAPBroadphase(world);
world.defaultContactMaterial.friction = 0.6;

const groundMat = new CANNON.Material('ground');
const wheelMat = new CANNON.Material('wheel');
world.addContactMaterial(new CANNON.ContactMaterial(groundMat, wheelMat, {
  friction: 0.85,
  restitution: 0.1,
}));

// Zemin (Düz Alan)
const groundGeo = new THREE.PlaneGeometry(160, 160);
const groundMeshMat = new THREE.MeshStandardMaterial({ color: 0x3a5f3a, roughness: 0.9 });
const groundMesh = new THREE.Mesh(groundGeo, groundMeshMat);
groundMesh.rotation.x = -Math.PI / 2;
groundMesh.receiveShadow = true;
scene.add(groundMesh);

const groundBody = new CANNON.Body({
  mass: 0,
  material: groundMat,
  shape: new CANNON.Plane(),
});
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
world.addBody(groundBody);

// Başlangıç Yokuşu (Arabanın yokuş aşağı inmesi için)
function createRamp(x = 0, y = 2.5, z = -12, length = 26, width = 10, angleDeg = 18) {
  const rad = THREE.MathUtils.degToRad(angleDeg);
  const geo = new THREE.BoxGeometry(width, 0.8, length);
  const mat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.8 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.x = rad;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const shape = new CANNON.Box(new CANNON.Vec3(width / 2, 0.4, length / 2));
  const body = new CANNON.Body({ mass: 0, material: groundMat, shape });
  body.position.set(x, y, z);
  body.quaternion.setFromEuler(rad, 0, 0);
  world.addBody(body);
  return { mesh, body };
}
createRamp(0, 3.8, -10, 26, 12, 18);

// --- DEĞİŞKENLER ---
let isSimulating = false;
const physicsObjects = []; // { mesh, body, initialPos, initialQuat }
const selectableMeshes = new Map(); // id -> { mesh, name, colliderType: null | 'wheel' | 'box' }
let meshCounter = 0;
const vehicles = []; // { vehicle, chassisBody, chassisMesh, wheelMeshes, wheelBodies }
const gltfLoader = new GLTFLoader();

const statusEl = document.getElementById('status');
const meshSelect = document.getElementById('mesh-select');

function updateStatus(msg) {
  statusEl.textContent = msg;
}

function registerMesh(mesh, customName) {
  meshCounter++;
  const id = 'm_' + meshCounter;
  const name = customName || mesh.name || `Parça_${meshCounter}`;
  selectableMeshes.set(id, { mesh, name, colliderType: null });

  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = name;
  meshSelect.appendChild(opt);
  return id;
}

// --- GLB / GLTF MODEL YÜKLEME ---
document.getElementById('glb-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  updateStatus('Model yükleniyor...');

  gltfLoader.load(url, (gltf) => {
    const model = gltf.scene;
    model.position.set(0, 8.2, -16);
    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        registerMesh(child, child.name || file.name.replace(/\.(glb|gltf)$/i, ''));
      }
    });
    scene.add(model);
    updateStatus(`Yüklendi: ${file.name}. Listeden tekerlekleri seçip Collider ekleyin.`);
  }, undefined, (err) => {
    console.error(err);
    updateStatus('Model yükleme hatası!');
  });
});

// --- HAZIR 3D MODELLER ---
document.getElementById('add-box').addEventListener('click', () => {
  const geo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
  const mat = new THREE.MeshStandardMaterial({ color: Math.random() * 0xffffff });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((Math.random() - 0.5) * 4, 10, -14);
  mesh.castShadow = true;
  scene.add(mesh);

  const body = new CANNON.Body({ mass: 15, shape: new CANNON.Box(new CANNON.Vec3(0.75, 0.75, 0.75)) });
  body.position.copy(mesh.position);
  world.addBody(body);

  physicsObjects.push({
    mesh, body,
    initialPos: mesh.position.clone(),
    initialQuat: mesh.quaternion.clone()
  });
  registerMesh(mesh, `Kutu_${meshCounter + 1}`);
  updateStatus('Kutu eklendi.');
});

document.getElementById('add-sphere').addEventListener('click', () => {
  const r = 0.8;
  const geo = new THREE.SphereGeometry(r, 24, 24);
  const mat = new THREE.MeshStandardMaterial({ color: Math.random() * 0xffffff });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((Math.random() - 0.5) * 4, 10, -14);
  mesh.castShadow = true;
  scene.add(mesh);

  const body = new CANNON.Body({ mass: 10, shape: new CANNON.Sphere(r) });
  body.position.copy(mesh.position);
  world.addBody(body);

  physicsObjects.push({
    mesh, body,
    initialPos: mesh.position.clone(),
    initialQuat: mesh.quaternion.clone()
  });
  registerMesh(mesh, `Küre_${meshCounter + 1}`);
  updateStatus('Küre eklendi.');
});

document.getElementById('add-ramp').addEventListener('click', () => {
  createRamp((Math.random() - 0.5) * 8, 2.5, 4, 14, 6, -15);
  updateStatus('Ek yokuş eklendi.');
});

// --- HAZIR TEST ARABASI (GERÇEK FİZİKLİ) ---
document.getElementById('add-demo-car').addEventListener('click', () => {
  const startPos = new CANNON.Vec3(0, 8.8, -18);

  // Şasi (Gövde)
  const chassisShape = new CANNON.Box(new CANNON.Vec3(1.1, 0.45, 2.2));
  const chassisBody = new CANNON.Body({ mass: 150 });
  chassisBody.addShape(chassisShape);
  chassisBody.position.copy(startPos);
  chassisBody.quaternion.setFromEuler(THREE.MathUtils.degToRad(18), 0, 0);

  const chassisGeo = new THREE.BoxGeometry(2.2, 0.9, 4.4);
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, metalness: 0.4, roughness: 0.4 });
  const chassisMesh = new THREE.Mesh(chassisGeo, chassisMat);
  chassisMesh.castShadow = true;
  scene.add(chassisMesh);

  physicsObjects.push({
    mesh: chassisMesh, body: chassisBody,
    initialPos: new THREE.Vector3(startPos.x, startPos.y, startPos.z),
    initialQuat: new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(18), 0, 0))
  });

  // Gerçek RaycastVehicle
  const vehicle = new CANNON.RaycastVehicle({ chassisBody });
  const wheelOptions = {
    radius: 0.55,
    directionLocal: new CANNON.Vec3(0, -1, 0),
    suspensionStiffness: 35,
    suspensionRestLength: 0.4,
    frictionSlip: 2.2,
    dampingRelaxation: 2.3,
    dampingCompression: 4.4,
    maxSuspensionForce: 100000,
    rollInfluence: 0.05,
    axleLocal: new CANNON.Vec3(-1, 0, 0),
    chassisConnectionPointLocal: new CANNON.Vec3(1, 0, 1),
    maxSuspensionTravel: 0.3,
    customSlidingRotationalSpeed: -30,
    useCustomSlidingRotationalSpeed: true,
  };

  const positions = [
    new CANNON.Vec3(-1.25, -0.2, 1.45),
    new CANNON.Vec3(1.25, -0.2, 1.45),
    new CANNON.Vec3(-1.25, -0.2, -1.45),
    new CANNON.Vec3(1.25, -0.2, -1.45),
  ];

  const wheelMeshes = [];
  const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 24);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelVisualMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.85 });

  positions.forEach((p, idx) => {
    wheelOptions.chassisConnectionPointLocal.copy(p);
    vehicle.addWheel(wheelOptions);
    const wm = new THREE.Mesh(wheelGeo, wheelVisualMat);
    wm.castShadow = true;
    scene.add(wm);
    wheelMeshes.push(wm);
    registerMesh(wm, `Test_Teker_${idx + 1}`);
  });

  vehicle.addToWorld(world);
  vehicles.push({ vehicle, wheelMeshes });
  updateStatus('Test arabası yokuşun tepesine eklendi. "Fiziği Başlat"a basın!');
});

// --- SEÇİLİ PARÇAYA COLLIDER EKLEME ---
function applyCollider(type) {
  const id = meshSelect.value;
  if (!id || !selectableMeshes.has(id)) {
    updateStatus('Önce listeden bir parça seçin.');
    return;
  }
  const item = selectableMeshes.get(id);
  item.colliderType = type;

  // Görsel işaretleme (Tekerlek = Yeşil, Gövde = Mavi)
  const box = new THREE.Box3().setFromObject(item.mesh);
  const size = new THREE.Vector3();
  box.getSize(size);

  if (type === 'wheel') {
    const r = Math.max(size.y, size.z) / 2;
    const h = size.x || r * 0.6;
    const helperGeo = new THREE.CylinderGeometry(r, r, h, 16);
    helperGeo.rotateZ(Math.PI / 2);
    const helper = new THREE.Mesh(helperGeo, new THREE.MeshBasicMaterial({ color: 0x22c55e, wireframe: true }));
    item.mesh.add(helper);
    updateStatus(`${item.name} -> TEKERLEK (Silindir Collider) atandı.`);
  } else {
    const helperGeo = new THREE.BoxGeometry(size.x, size.y, size.z);
    const helper = new THREE.Mesh(helperGeo, new THREE.MeshBasicMaterial({ color: 0x3b82f6, wireframe: true }));
    item.mesh.add(helper);
    updateStatus(`${item.name} -> GÖVDE (Kutu Collider) atandı.`);
  }
}

document.getElementById('col-wheel').addEventListener('click', () => applyCollider('wheel'));
document.getElementById('col-box').addEventListener('click', () => applyCollider('box'));

// --- SEÇİLİ PARÇALARI GERÇEK FİZİKLİ ARACA DÖNÜŞTÜRME ---
document.getElementById('btn-bind-car').addEventListener('click', () => {
  const wheelItems = [];
  const boxItems = [];

  selectableMeshes.forEach((item) => {
    if (item.colliderType === 'wheel') wheelItems.push(item);
    if (item.colliderType === 'box') boxItems.push(item);
  });

  if (wheelItems.length === 0) {
    updateStatus('En az 1 adet Tekerlek Collider ekleyin!');
    return;
  }

  // Her seçili tekerleğe gerçek dönen fizik gövdesi oluştur
  wheelItems.forEach((w) => {
    const box = new THREE.Box3().setFromObject(w.mesh);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const r = Math.max(size.y, size.z) / 2 || 0.4;
    const h = size.x || 0.3;

    const shape = new CANNON.Cylinder(r, r, h, 16);
    const q = new CANNON.Quaternion();
    q.setFromEuler(0, 0, Math.PI / 2);

    const body = new CANNON.Body({ mass: 18, material: wheelMat });
    body.addShape(shape, new CANNON.Vec3(0, 0, 0), q);
    body.position.set(center.x, center.y, center.z);
    world.addBody(body);

    physicsObjects.push({
      mesh: w.mesh, body,
      initialPos: w.mesh.position.clone(),
      initialQuat: w.mesh.quaternion.clone()
    });
  });

  // Gövde parçalarına kutu fizik gövdesi oluştur
  boxItems.forEach((b) => {
    const box = new THREE.Box3().setFromObject(b.mesh);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const shape = new CANNON.Box(new CANNON.Vec3(size.x / 2 || 0.5, size.y / 2 || 0.5, size.z / 2 || 0.5));
    const body = new CANNON.Body({ mass: 80 });
    body.addShape(shape);
    body.position.set(center.x, center.y, center.z);
    world.addBody(body);

    physicsObjects.push({
      mesh: b.mesh, body,
      initialPos: b.mesh.position.clone(),
      initialQuat: b.mesh.quaternion.clone()
    });
  });

  updateStatus(`${wheelItems.length} tekerlek ve ${boxItems.length} gövde fiziğe bağlandı. Başlatın!`);
});

// --- FİZİK KONTROLLERİ ---
const btnPlay = document.getElementById('btn-play');
btnPlay.addEventListener('click', () => {
  isSimulating = !isSimulating;
  btnPlay.textContent = isSimulating ? 'Duraklat' : 'Fiziği Başlat';
  btnPlay.className = isSimulating ? 'btn gray' : 'btn green';
  updateStatus(isSimulating ? 'Gerçek fizik çalışıyor...' : 'Duraklatıldı.');
});

document.getElementById('btn-reset').addEventListener('click', () => {
  isSimulating = false;
  btnPlay.textContent = 'Fiziği Başlat';
  btnPlay.className = 'btn green';

  physicsObjects.forEach((obj) => {
    obj.body.position.copy(obj.initialPos);
    obj.body.quaternion.copy(obj.initialQuat);
    obj.body.velocity.set(0, 0, 0);
    obj.body.angularVelocity.set(0, 0, 0);
    obj.mesh.position.copy(obj.initialPos);
    obj.mesh.quaternion.copy(obj.initialQuat);
  });
  updateStatus('Sahne sıfırlandı.');
});

// --- GÜNEŞ VE IŞIK KONTROLLERİ ---
const sunY = document.getElementById('sun-y');
const sunX = document.getElementById('sun-x');
const sunIntensity = document.getElementById('sun-intensity');
const ambientIntensity = document.getElementById('ambient-intensity');

function updateSun() {
  const elev = THREE.MathUtils.degToRad(Number(sunY.value));
  const azim = THREE.MathUtils.degToRad(Number(sunX.value));
  const dist = 40;
  sunLight.position.set(
    dist * Math.cos(elev) * Math.cos(azim),
    dist * Math.sin(elev),
    dist * Math.cos(elev) * Math.sin(azim)
  );
  sunLight.intensity = Number(sunIntensity.value);
  ambientLight.intensity = Number(ambientIntensity.value);

  document.getElementById('val-sun-y').textContent = sunY.value + '°';
  document.getElementById('val-sun-x').textContent = sunX.value + '°';
  document.getElementById('val-intensity').textContent = sunIntensity.value;
  document.getElementById('val-ambient').textContent = ambientIntensity.value;
}

sunY.addEventListener('input', updateSun);
sunX.addEventListener('input', updateSun);
sunIntensity.addEventListener('input', updateSun);
ambientIntensity.addEventListener('input', updateSun);

// --- MENÜ AÇ/KAPAT ---
document.getElementById('ui-toggle').addEventListener('click', () => {
  document.getElementById('panel').classList.toggle('hidden');
});

// --- EKRAN BOYUTU ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- ANA DÖNGÜ ---
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (isSimulating) {
    world.step(1 / 60, dt, 3);

    physicsObjects.forEach((obj) => {
      obj.mesh.position.copy(obj.body.position);
      obj.mesh.quaternion.copy(obj.body.quaternion);
    });

    vehicles.forEach((v) => {
      for (let i = 0; i < v.vehicle.wheelInfos.length; i++) {
        v.vehicle.updateWheelTransform(i);
        const t = v.vehicle.wheelInfos[i].worldTransform;
        v.wheelMeshes[i].position.copy(t.position);
        v.wheelMeshes[i].quaternion.copy(t.quaternion);
      }
    });
  }

  controls.update();
  renderer.render(scene, camera);
}
animate();
    
