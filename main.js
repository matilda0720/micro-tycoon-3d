// Micro Tycoon 3D – Prototype (Three.js)
// Realistisk-ish look via PBR materials + environment map (CDN).
// Kräver att du kör via en lokal server (pga moduler).
//
// Mac:
//   cd till mappen
//   python3 -m http.server 8000
//   öppna http://localhost:8000
//
// Kontroller: WASD, mus för att titta, Shift för sprint, E vid kiosken.
//
// OBS: Använder CDN för three.js, GLTFLoader och envmap → behöver internet.

import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js";
import { RGBELoader } from "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/RGBELoader.js";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js";

const canvas = document.getElementById("c");

// HUD
const moneyEl = document.getElementById("hudMoney");
const rpsEl = document.getElementById("hudRps");
const customersEl = document.getElementById("hudCustomers");
const hintEl = document.getElementById("hint");

// Shop DOM
const shopOverlay = document.getElementById("shopOverlay");
const shopList = document.getElementById("shopList");
const closeShopBtn = document.getElementById("closeShop");

const fmt = (n) => {
  if (!isFinite(n)) return "∞";
  const abs = Math.abs(n);
  if (abs < 1000) return Math.floor(n).toLocaleString("sv-SE");
  const units = ["", "k", "M", "B"];
  let u = 0, v = abs;
  while (v >= 1000 && u < units.length - 1) { v /= 1000; u++; }
  const out = (Math.sign(n) * v).toFixed(v < 10 && u > 0 ? 2 : v < 100 && u > 0 ? 1 : 0);
  return out.replace(".", ",") + units[u];
};

// --- Save/state
const STORAGE_KEY = "micro_tycoon_3d_v1";
const defaultState = () => ({
  v: 1,
  money: 0,
  owned: { lemonade: 0, ads: 0, intern: 0, kiosk: 0, franchise: 0 },
  placed: { lemonade: 0, ads: 0, intern: 0, kiosk: 0, franchise: 0 },
  lastTick: Date.now(),
});

const UPGRADES = [
  { id:"lemonade", name:"Lemonadstånd", desc:"Bygger ett stand i världen. Ger stabil inkomst.", baseCost:25, costMult:1.15, rps:1 },
  { id:"ads", name:"Annonser", desc:"Fler kunder spawnar. Bra för att skala tidigt.", baseCost:140, costMult:1.18, rps:6 },
  { id:"intern", name:"Praktikant", desc:"Visuell NPC i världen. (Liten bonus via rps).", baseCost:650, costMult:1.20, rps:22 },
  { id:"kiosk", name:"Kiosk", desc:"Större “kassa” när kunder handlar.", baseCost:3200, costMult:1.22, rps:90 },
  { id:"franchise", name:"Franchise", desc:"Stora pengar. Större byggnad + prestige.", baseCost:18000, costMult:1.25, rps:420 },
];

let state = load() ?? defaultState();

function calcRps(s){ return UPGRADES.reduce((sum,u)=>sum + (s.owned[u.id]||0)*u.rps, 0); }
function upgradeCost(s,u){ return Math.floor(u.baseCost * Math.pow(u.costMult, (s.owned[u.id]||0))); }

function save(){ state.lastTick = Date.now(); localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function load(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return null;
    const s = JSON.parse(raw);
    return { ...defaultState(), ...s };
  }catch{ return null; }
}
function applyOffline(){
  const t = Date.now();
  const dt = Math.max(0, t - (state.lastTick||t))/1000;
  const seconds = Math.min(6*60*60, dt);
  if(seconds >= 5) state.money += Math.floor(calcRps(state) * seconds);
  save();
}
applyOffline();

function updateHud(){
  moneyEl.textContent = `${fmt(state.money)} kr`;
  rpsEl.textContent = `${fmt(calcRps(state))} kr/s`;
}

// --- Scene setup
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x07090e, 12, 42);

const camera = new THREE.PerspectiveCamera(65, 2, 0.1, 200);
camera.position.set(0, 4.5, 8.5);

// OrbitControls for mouse-look (we'll lock to player)
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 3.5;
controls.maxDistance = 10.5;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minPolarAngle = 0.35;
controls.target.set(0, 1.2, 0);

// Lights
const hemi = new THREE.HemisphereLight(0x9fb3ff, 0x1b2233, 0.55);
scene.add(hemi);

const dir = new THREE.DirectionalLight(0xffffff, 1.05);
dir.position.set(9, 14, 6);
dir.castShadow = true;
dir.shadow.mapSize.set(2048, 2048);
dir.shadow.camera.left = -18;
dir.shadow.camera.right = 18;
dir.shadow.camera.top = 18;
dir.shadow.camera.bottom = -18;
dir.shadow.camera.near = 0.5;
dir.shadow.camera.far = 50;
scene.add(dir);

// Environment map (HDRI)
new RGBELoader()
  .setPath("https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/equirectangular/")
  .load("royal_esplanade_1k.hdr", (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = hdr;
    scene.background = new THREE.Color(0x07090e);
  });

// Ground
const groundGeo = new THREE.PlaneGeometry(80, 80);
const groundMat = new THREE.MeshStandardMaterial({
  color: 0x0d1220,
  roughness: 0.92,
  metalness: 0.05
});
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI/2;
ground.receiveShadow = true;
scene.add(ground);

// Simple “street” strip
const street = new THREE.Mesh(
  new THREE.PlaneGeometry(18, 6),
  new THREE.MeshStandardMaterial({ color: 0x0b0f1a, roughness: 0.98, metalness: 0.02 })
);
street.rotation.x = -Math.PI/2;
street.position.set(1.5, 0.01, 0.5);
street.receiveShadow = true;
scene.add(street);

// Decorative blocks (walls) for depth
const deco = new THREE.Group();
scene.add(deco);

function makeBlock(x,z,w,d,h,color=0x111a2a){
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w,h,d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05 })
  );
  m.position.set(x, h/2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  deco.add(m);
  return m;
}
makeBlock(-10, -6, 6, 2, 2.2);
makeBlock( 10, -6, 6, 2, 2.2);
makeBlock(-10,  8, 6, 2, 2.2);
makeBlock( 10,  8, 6, 2, 2.2);

// Player (gubbe) – start as capsule, optionally replaced by GLTF model
const playerGroup = new THREE.Group();
scene.add(playerGroup);

const playerMat = new THREE.MeshStandardMaterial({ color: 0x6ee7ff, roughness: 0.35, metalness: 0.15 });
const headMat   = new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 0.35, metalness: 0.12 });

const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.65, 8, 16), playerMat);
body.castShadow = true;
body.position.y = 1.0;
playerGroup.add(body);

const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), headMat);
head.castShadow = true;
head.position.y = 1.75;
playerGroup.add(head);

playerGroup.position.set(-4.5, 0, -2.5);

// Optional: load a nicer GLTF “helmet” as backpack (cheap realism)
const gltfLoader = new GLTFLoader();
gltfLoader.load(
  "https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf/DamagedHelmet/glTF/DamagedHelmet.gltf",
  (gltf) => {
    const model = gltf.scene;
    model.scale.setScalar(0.6);
    model.position.set(0.0, 1.05, -0.35);
    model.rotation.y = Math.PI;
    model.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; }});
    playerGroup.add(model);
  }
);

// Kiosk (interaction)
const kioskGroup = new THREE.Group();
scene.add(kioskGroup);

const kioskBase = new THREE.Mesh(
  new THREE.BoxGeometry(2.2, 1.2, 1.4),
  new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.55, metalness: 0.08 })
);
kioskBase.castShadow = true;
kioskBase.receiveShadow = true;
kioskBase.position.y = 0.6;
kioskGroup.add(kioskBase);

const kioskRoof = new THREE.Mesh(
  new THREE.ConeGeometry(1.55, 0.9, 4),
  new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 0.45, metalness: 0.10 })
);
kioskRoof.position.y = 1.55;
kioskRoof.rotation.y = Math.PI/4;
kioskRoof.castShadow = true;
kioskGroup.add(kioskRoof);

kioskGroup.position.set(6.5, 0, 3.5);

// Coin spawns
const coins = [];
const coinGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.08, 24);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.65 });

function spawnCoin(){
  const m = new THREE.Mesh(coinGeo, coinMat);
  m.castShadow = true;
  m.position.set(rand(-11, 11), 0.25, rand(-9, 9));
  m.rotation.x = Math.PI/2;
  m.userData.spin = rand(0.6, 1.8);
  scene.add(m);
  coins.push(m);
}
for(let i=0;i<14;i++) spawnCoin();

// Purchased buildings
const buildings = [];
const SLOTS = {
  lemonade: [
    {x: -1.5, z: -2.5},{x: -0.2, z: -2.5},{x: -1.5, z: -1.1},{x: -0.2, z: -1.1},
    {x: -1.5, z:  0.4},{x: -0.2, z:  0.4},
  ],
  ads: [
    {x: 2.2, z: -3.6},{x: 3.8, z: -3.6},{x: 5.4, z: -3.6},
    {x: 2.2, z: -2.0},{x: 3.8, z: -2.0},{x: 5.4, z: -2.0},
  ],
  intern: [
    {x: -2.6, z: 4.0},{x: -1.4, z: 4.6},{x: -3.8, z: 5.1},{x: -2.0, z: 5.8},
  ],
  kiosk: [
    {x: 7.8, z: 1.6},{x: 9.2, z: 2.2},{x: 9.0, z: 4.9},
  ],
  franchise: [
    {x: -7.8, z: 5.8},{x: -6.2, z: 6.6},{x: -9.2, z: 6.8},
  ],
};

function makeStand(){
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 0.7),
    new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.55, metalness: 0.08 }));
  base.position.y = 0.28; base.castShadow = true; base.receiveShadow = true;
  g.add(base);

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.78),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.02, transparent:true, opacity:0.18 }));
  top.position.y = 0.72; top.castShadow = true;
  g.add(top);

  return g;
}

function makeBillboard(){
  const g = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.85, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.50, metalness: 0.10 }));
  board.position.y = 1.0; board.castShadow = true;
  g.add(board);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 1.1, 14),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.05, transparent:true, opacity:0.18 }));
  post.position.y = 0.55; post.castShadow = true;
  g.add(post);
  return g;
}

function makeTower(){
  const g = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.8, 1.0),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.20 }));
  tower.position.y = 1.4; tower.castShadow = true; tower.receiveShadow = true;
  g.add(tower);

  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.28, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x6ee7ff, roughness: 0.35, metalness: 0.30 }));
  badge.position.set(0, 2.3, 0.54); badge.castShadow = true;
  g.add(badge);
  return g;
}

function spawnPurchasedVisual(id){
  const placed = state.placed[id] || 0;
  const slots = SLOTS[id] || [];
  const pos = slots[Math.min(placed, slots.length-1)] || {x: rand(-9,9), z: rand(-7,7)};

  let obj;
  if (id === "lemonade") obj = makeStand();
  else if (id === "ads") obj = makeBillboard();
  else if (id === "intern") obj = makeCustomer(true); // intern looks like customer
  else if (id === "kiosk") {
    obj = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.6, metalness: 0.08, transparent:true, opacity:0.28 }));
    b.position.y = 0.55; b.castShadow = true; b.receiveShadow = true;
    obj.add(b);
  }
  else if (id === "franchise") obj = makeTower();
  else obj = makeStand();

  obj.position.set(pos.x, 0, pos.z);
  obj.userData.isBusiness = true;
  obj.traverse?.(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; }});
  scene.add(obj);
  buildings.push(obj);

  // build animation
  obj.scale.setScalar(0.6);
  animateScale(obj, 1.0, 0.18);

  state.placed[id] = placed + 1;
}

function rebuildWorldFromState(){
  // clear
  for(const b of buildings){ scene.remove(b); }
  buildings.length = 0;
  for(const k of Object.keys(state.placed)) state.placed[k] = 0;

  for(const u of UPGRADES){
    const count = state.owned[u.id] || 0;
    for(let i=0;i<count;i++) spawnPurchasedVisual(u.id);
  }
  save();
}
rebuildWorldFromState();

// Customers (NPCs)
const customers = [];
function makeCustomer(isIntern=false){
  const g = new THREE.Group();
  const matBody = new THREE.MeshStandardMaterial({ color: isIntern ? 0x34d399 : 0x60a5fa, roughness: 0.45, metalness: 0.08 });
  const matHead = new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 0.45, metalness: 0.08 });

  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.4, 8, 14), matBody);
  b.position.y = 0.8; b.castShadow = true;
  g.add(b);
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.20, 18, 14), matHead);
  h.position.y = 1.32; h.castShadow = true;
  g.add(h);

  g.userData.ai = { mode:"wander", tx:0, tz:0, payCd: 0.0 };
  g.userData.speed = isIntern ? 0.9 : 1.0;
  g.userData.isCustomer = !isIntern;
  return g;
}

function spawnCustomer(){
  const c = makeCustomer(false);
  c.position.set(rand(-10,10), 0, rand(-8,8));
  pickNewWanderTarget(c);
  scene.add(c);
  customers.push(c);
}

// baseline customers
for(let i=0;i<3;i++) spawnCustomer();

// --- Shop logic
function renderShop(){
  shopList.innerHTML = "";
  for (const u of UPGRADES){
    const owned = state.owned[u.id]||0;
    const cost = upgradeCost(state,u);

    const item = document.createElement("div");
    item.className = "item";

    const left = document.createElement("div");
    left.innerHTML = `
      <h3>${u.name}</h3>
      <p class="desc">${u.desc}</p>
      <div class="badge">
        <span>Ägs: <b>${owned}</b></span>
        <span>+${fmt(u.rps)} kr/s</span>
      </div>
    `;

    const btn = document.createElement("button");
    btn.className = "btn buy";
    btn.textContent = state.money >= cost ? `Köp (${fmt(cost)} kr)` : `För dyrt (${fmt(cost)} kr)`;
    btn.disabled = state.money < cost;
    btn.addEventListener("click", () => buyUpgrade(u.id));

    item.appendChild(left);
    item.appendChild(btn);
    shopList.appendChild(item);
  }
}

function openShop(){
  shopOverlay.classList.remove("hidden");
  shopOverlay.setAttribute("aria-hidden","false");
  renderShop();
  controls.enabled = false;
}
function closeShop(){
  shopOverlay.classList.add("hidden");
  shopOverlay.setAttribute("aria-hidden","true");
  controls.enabled = true;
}
closeShopBtn.addEventListener("click", closeShop);
window.addEventListener("keydown", (e) => { if (e.key === "Escape") closeShop(); });

function buyUpgrade(id){
  const u = UPGRADES.find(x=>x.id===id);
  if(!u) return;
  const cost = upgradeCost(state,u);
  if(state.money < cost) return;

  state.money -= cost;
  state.owned[id] = (state.owned[id]||0) + 1;

  spawnPurchasedVisual(id);
  save();
  updateHud();
  renderShop();
}

// --- Controls / movement
const keys = new Set();
window.addEventListener("keydown", (e) => {
  if (["KeyW","KeyA","KeyS","KeyD","ShiftLeft","ShiftRight"].includes(e.code)) keys.add(e.code);
  if (e.code === "KeyE") tryInteract();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));

function showHint(text, on=true){
  hintEl.textContent = text;
  hintEl.style.opacity = on ? "1" : "0";
}

function tryInteract(){
  if (!isNearKiosk()) return;
  if (shopOverlay.classList.contains("hidden")) openShop();
}

function isNearKiosk(){
  const dx = playerGroup.position.x - kioskGroup.position.x;
  const dz = playerGroup.position.z - kioskGroup.position.z;
  return (dx*dx + dz*dz) < (2.5*2.5);
}

// --- Economy tick
let accIncome = 0;
let accAutosave = 0;
let accSpawn = 0;

function customerPayment(){
  const businesses = (state.owned.lemonade + state.owned.kiosk + state.owned.franchise);
  const base = 6 + businesses * 2;
  const scale = Math.min(140, Math.floor(calcRps(state) * 0.12));
  return base + scale;
}

// --- Helpers
function rand(a,b){ return a + Math.random()*(b-a); }

function animateScale(obj, target=1, dur=0.2){
  const start = obj.scale.x;
  const t0 = performance.now();
  const ms = dur*1000;
  function step(){
    const t = (performance.now() - t0)/ms;
    const k = t >= 1 ? 1 : easeOutBack(t);
    const s = start + (target - start) * k;
    obj.scale.setScalar(s);
    if(t < 1) requestAnimationFrame(step);
  }
  step();
}
function easeOutBack(t){
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function pickNewWanderTarget(c){
  c.userData.ai.mode = "wander";
  c.userData.ai.tx = rand(-11,11);
  c.userData.ai.tz = rand(-9,9);
}
function pickBuildingTarget(c){
  if(!buildings.length){ pickNewWanderTarget(c); return; }
  const t = buildings[Math.floor(Math.random()*buildings.length)];
  c.userData.ai.mode = "toBuilding";
  c.userData.ai.tx = t.position.x;
  c.userData.ai.tz = t.position.z;
}

// Resize
function resizeRendererToDisplaySize(){
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const need = canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio());
  if (need){
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
}

// Main loop
let last = performance.now();
updateHud();

function loop(){
  requestAnimationFrame(loop);
  const now = performance.now();
  const dt = Math.min(0.05, (now - last)/1000);
  last = now;

  resizeRendererToDisplaySize();

  // Player movement (relative to camera yaw)
  const speedBase = (keys.has("ShiftLeft") || keys.has("ShiftRight")) ? 6.2 : 4.4;
  let mx = 0, mz = 0;
  if (keys.has("KeyW")) mz -= 1;
  if (keys.has("KeyS")) mz += 1;
  if (keys.has("KeyA")) mx -= 1;
  if (keys.has("KeyD")) mx += 1;

  if (mx !== 0 || mz !== 0){
    const len = Math.hypot(mx, mz);
    mx /= len; mz /= len;

    // camera yaw from controls
    const yaw = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
    const sin = Math.sin(yaw), cos = Math.cos(yaw);

    // rotate input by yaw
    const dx = mx * cos + mz * sin;
    const dz = mz * cos - mx * sin;

    playerGroup.position.x += dx * speedBase * dt;
    playerGroup.position.z += dz * speedBase * dt;

    // face moving direction
    playerGroup.rotation.y = Math.atan2(dx, dz);
  }

  // bounds
  playerGroup.position.x = THREE.MathUtils.clamp(playerGroup.position.x, -13, 13);
  playerGroup.position.z = THREE.MathUtils.clamp(playerGroup.position.z, -11, 11);

  // Update controls target to player
  controls.target.lerp(new THREE.Vector3(playerGroup.position.x, 1.1, playerGroup.position.z), 0.12);
  controls.update();

  // Kiosk hint
  if (isNearKiosk()){
    showHint("Tryck E för att öppna Shop", true);
  } else {
    showHint("", false);
  }

  // Coin spin + pickup
  for (let i=coins.length-1; i>=0; i--){
    const c = coins[i];
    c.rotation.z += c.userData.spin * dt;
    // pickup check
    const dx = c.position.x - playerGroup.position.x;
    const dz = c.position.z - playerGroup.position.z;
    if (dx*dx + dz*dz < 0.65*0.65){
      scene.remove(c);
      coins.splice(i,1);
      const val = Math.max(1, Math.floor(6 + calcRps(state) * 0.22));
      state.money += val;
      spawnCoin();
      updateHud();
    }
  }

  // Passive income
  accIncome += dt;
  if (accIncome >= 0.10){
    state.money += calcRps(state) * accIncome;
    accIncome = 0;
    updateHud();
  }

  // Customer spawn rate influenced by ads
  const ads = state.owned.ads || 0;
  const spawnRate = Math.min(0.60, 0.06 + ads * 0.03); // customers/sec
  accSpawn += dt * spawnRate;
  if (accSpawn >= 1){
    accSpawn = 0;
    const maxCustomers = 18 + ads * 3;
    if (customers.length < maxCustomers){
      spawnCustomer();
      customersEl.textContent = `${customers.length}`;
    }
  }

  // Customer AI + payment
  for (const c of customers){
    c.userData.ai.payCd = Math.max(0, c.userData.ai.payCd - dt);

    if (c.userData.ai.mode === "wander" && Math.random() < 0.008){
      pickBuildingTarget(c);
    }

    const dx = c.userData.ai.tx - c.position.x;
    const dz = c.userData.ai.tz - c.position.z;
    const dist = Math.hypot(dx, dz);
    const sp = 2.6 * c.userData.speed;

    if (dist > 0.01){
      c.position.x += (dx/dist) * sp * dt;
      c.position.z += (dz/dist) * sp * dt;
      c.rotation.y = Math.atan2((dx/dist), (dz/dist));
    }

    if (dist < 0.6){
      if (c.userData.ai.mode === "toBuilding"){
        if (c.userData.ai.payCd <= 0){
          const pay = customerPayment();
          state.money += pay;
          c.userData.ai.payCd = 2.2 + Math.random()*1.8;
          updateHud();
        }
        pickNewWanderTarget(c);
      } else {
        pickNewWanderTarget(c);
      }
    }
  }

  // Autosave
  accAutosave += dt;
  if (accAutosave >= 10){
    accAutosave = 0;
    save();
  }

  renderer.render(scene, camera);
}
loop();
