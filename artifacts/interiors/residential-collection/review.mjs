import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RESIDENTIAL_COLLECTION} from '/src/interiors/residentialCollection.ts';
import {normalizeInteriorAsset} from '/src/interiors/assetNormalization.ts';
const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
const scene=new T.Scene();scene.background=new T.Color('#26332f');
const camera=new T.PerspectiveCamera(34,1,.01,50),controls=new OrbitControls(camera,canvas);
scene.add(new T.AmbientLight('#ffffff',.35));
const light=new T.DirectionalLight('#fffaf1',2.5);light.position.set(-3,5,-4);light.castShadow=true;light.shadow.mapSize.set(2048,2048);light.shadow.camera.left=-4;light.shadow.camera.right=4;light.shadow.camera.top=4;light.shadow.camera.bottom=-4;light.shadow.bias=-.0002;light.shadow.normalBias=.008;scene.add(light);
const fill=new T.DirectionalLight('#ffffff',.5);fill.position.set(3,2,3);scene.add(fill);
const floor=new T.Mesh(new T.PlaneGeometry(14,14),new T.MeshStandardMaterial({color:'#b4b09f',roughness:.86}));floor.rotation.x=-Math.PI/2;floor.position.y=-.001;floor.receiveShadow=true;scene.add(floor);
scene.environment=await new RGBELoader().loadAsync('/assets/realism/studio_small_09_1k.hdr');scene.environment.mapping=T.EquirectangularReflectionMapping;scene.environmentIntensity=.85;
let model,asset,token=0,view='Perspective';
const select=document.querySelector('select');
for(const a of RESIDENTIAL_COLLECTION){const o=document.createElement('option');o.value=a.kind;o.textContent=a.label;select.append(o);}
function frame(){const extent=Math.max(asset.width,asset.height,asset.depth)/1000,target=asset.height/2000;controls.target.set(0,target,0);const distance=extent*2.1;
if(view==='Front')camera.position.set(0,target,-distance);else if(view==='Back')camera.position.set(0,target,distance);else if(view==='Above')camera.position.set(0,extent*2.6,-.001);else camera.position.set(extent*.95,extent*.9,-distance);
camera.lookAt(controls.target);controls.update();}
async function load(){const current=++token;document.querySelector('#status').textContent='Loading…';asset=RESIDENTIAL_COLLECTION.find(a=>a.kind===select.value);
try{const gltf=await new GLTFLoader().loadAsync(`/assets/realism/${asset.assetId}/${asset.assetId}_1k.gltf`);if(current!==token)return;if(model)scene.remove(model);
model=normalizeInteriorAsset(gltf.scene,0,true);model.scale.multiply(new T.Vector3(asset.width/1000,asset.height/1000,asset.depth/1000));model.position.multiply(new T.Vector3(asset.width/1000,asset.height/1000,asset.depth/1000));scene.add(model);frame();document.querySelector('#status').textContent='Ready: '+asset.kind;document.querySelector('#details').textContent=`${asset.label} · ${asset.width} × ${asset.depth} × ${asset.height} mm · original PlanScape design · local PBR assets`;}
catch(error){document.querySelector('#status').textContent='ERROR '+error.message;throw error;}}
select.addEventListener('change',load);for(const id of ['front','back','angled','top'])document.querySelector('#'+id).addEventListener('click',()=>{view={front:'Front',back:'Back',angled:'Perspective',top:'Above'}[id];frame();});
function resize(){renderer.setSize(innerWidth,innerHeight-92,false);camera.aspect=innerWidth/(innerHeight-92);camera.updateProjectionMatrix();}addEventListener('resize',resize);resize();await load();
renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
