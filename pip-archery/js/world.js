import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import {CompatRenderer} from './compat-renderer.js';

const clamp=T.MathUtils.clamp;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const material=(color, extra={})=>new T.MeshStandardMaterial({color,roughness:.84,...extra});
const boxGeo=new T.BoxGeometry(1,1,1), sphereGeo=new T.SphereGeometry(1,24,16);
const coneGeo=new T.ConeGeometry(1,1,7), rockGeo=new T.IcosahedronGeometry(1,1);
const pipeGeo=new T.CylinderGeometry(1,1,1,10);
const discGeo=new T.CylinderGeometry(1,1,1,48);
function mesh(group, geometry, mat, pos, scale) {
  const m=new T.Mesh(geometry,mat);
  m.position.set(...pos);m.scale.set(...scale);group.add(m);
  return m;
}
const box=(g,m,p,s)=>mesh(g,boxGeo,m,p,s);
const ball=(g,m,p,s)=>mesh(g,sphereGeo,m,p,s);
const cylinder=(g,m,a,b,r)=>{
  const start=v(...a),end=v(...b),d=end.clone().sub(start);
  const obj=mesh(g,pipeGeo,m,start.clone().lerp(end,.5).toArray(),[r,d.length(),r]);
  obj.quaternion.setFromUnitVectors(v(0,1),d.normalize());
  return obj;
};
function instanceStatic(group){
  const batches=new Map();
  for(const item of [...group.children]){
    if(!item.isMesh)continue;
    const key=[item.geometry.id,item.material.id,item.castShadow,item.receiveShadow].join('/');
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(item);
  }
  for(const items of batches.values()){
    if(items.length<3)continue;
    const first=items[0],batch=new T.InstancedMesh(first.geometry,first.material,items.length);
    batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;
    items.forEach((item,i)=>{item.updateMatrix();batch.setMatrixAt(i,item.matrix);group.remove(item);});
    batch.computeBoundingSphere();group.add(batch);
  }
}
function seedRandom(seed) {
  return ()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed / 4294967296;
  };
}

function makePip() {
  const group=new T.Group(), body=new T.Group(), head=new T.Group(), right=new T.Group(), left=new T.Group();
  group.add(body);
  const brown=material(0x855737),dark=material(0x654128),cream=material(0xf3d8a8),face=material(0xffefd2);
  const pale=material(0xfff9ec),navy=material(0x171e51,{roughness:.35}),amber=material(0xffa919),mark=material(0xc39a67);
  ball(body,brown,[0,1.02,0],[.8,1.04,.62]).castShadow=true;
  ball(body,cream,[0,.92,-.37],[.56,.73,.32]);
  for(const y of [.66,.86,1.06]) for(const x of [-.21,0,.21]) {
    const z=-.37-.31*Math.sqrt(1-(x/.58)**2-((y-.92)/.76)**2);
    const tip=ball(body,mark,[x,y,z],[.072,.022,.022]);tip.rotation.z=x*.9;
  }
  head.position.y=1.77;body.add(head);
  ball(head,brown,[0,0,-.04],[.83,.73,.66]).castShadow=true;
  for(const side of [-1,1]){
    const ear=mesh(head,coneGeo,brown,[side*.58,.46,-.08],[.21,.46,.2]);ear.rotation.z=-side*.29;
    ball(head,face,[side*.38,-.02,-.48],[.405,.435,.24]);
  }
  const eyes=new T.Group();head.add(eyes);
  for(const side of [-1,1]){
    ball(eyes,pale,[side*.36,.015,-.66],[.29,.308,.115]);
    ball(eyes,navy,[side*.35,.025,-.757],[.147,.152,.058]);
    ball(eyes,pale,[side*.35-.044,.079,-.805],[.044,.047,.023]);
  }
  const beak=mesh(head,new T.ConeGeometry(.19,.35,3),amber,[0,-.22,-.69],[1,1,.82]);
  beak.rotation.z=Math.PI;
  for(const side of [-1,1]){
    const foot=ball(body,amber,[side*.3,.12,-.21],[.23,.14,.32]);foot.castShadow=true;
    for(const offset of [-.12,0,.12]) ball(body,amber,[side*.3+offset,.11,-.43],[.077,.077,.13]);
  }
  right.position.set(.62,1.33,.02); left.position.set(-.62,1.33,.02);
  body.add(right,left);
  for(const [wing,side] of [[right,1],[left,-1]]){
    ball(wing,dark,[side*.11,-.31,0],[.23,.57,.32]).castShadow=true;
    for(let i=0;i<3;i++) ball(wing,brown,[side*(.22-i*.014),-.27-i*.13,.05],[.13,.24,.21]);
  }
  const bow=new T.Group();body.add(bow);
  const wood=material(0x934729),gold=material(0xe8ae56),grip=material(0x343427);
  const stringMat=new T.LineBasicMaterial({color:0xffefd2});
  const bowCurve=new T.CatmullRomCurve3([v(0,.92,.12),v(0,.62,-.18),v(0,.30,-.23),v(),v(0,-.30,-.23),v(0,-.62,-.18),v(0,-.92,.12)]);
  bow.add(new T.Mesh(new T.TubeGeometry(bowCurve,32,.055,8,false),wood));
  cylinder(bow,grip,[0,-.16,0],[0,.16,0],.074);
  for(const y of [-.2,.2,-.89,.89]) ball(bow,gold,[0,y,Math.abs(y)>.5?.1:-.08],[.066,.062,.068]);
  const stringGeo=new T.BufferGeometry().setFromPoints([v(0,.92,.12),v(),v(0,-.92,.12)]);
  const string=new T.Line(stringGeo,stringMat);string.frustumCulled=false;bow.add(string);
  return {group,body,head,eyes,right,left,bow,stringGeo};
}

const leafGeo=(()=>{
  const geometry=new T.BufferGeometry();
  const vertices=[];
  for(let i=0;i<13;i++){
    const t=i/12,w=.38*Math.sin(Math.PI*t)**.64,y=Math.sin(t*Math.PI*.94)*.61-.42*t*t;
    vertices.push(t*2.6,y,0,t*2.6,y-.15*w,w,t*2.6,y-.15*w,-w);
  }
  const indices=[];
  for(let i=0;i<12;i++){const a=3*i,b=a+3;indices.push(a,a+1,b,b,a+1,b+1,a,b,a+2,b,b+2,a+2);}
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
})();
const trunks=[material(0x88664b),material(0xa2835c),material(0x9b7451)], leaves=[0x347f4e,0x509d50,0x408c52,0x76ac54].map(color=>material(color,{side:T.DoubleSide}));
const plume=material(0x9bb870,{side:T.DoubleSide}), boards=[0xae7746,0xbc8854,0xa46e41,0xb27d48].map(color=>material(color));
const support=material(0x754c37),tan=material(0xffe2a7),charcoal=material(0x1a5c5b);
const flowerMats=[0xf76d61,0xff9573,0xffd05d,0xf37da1].map(color=>material(color));
const waterfallMat=new T.MeshBasicMaterial({color:0xabffff,transparent:true,opacity:.68,side:T.DoubleSide,depthWrite:false});
const froth=new T.MeshBasicMaterial({color:0xd8fffa,transparent:true,opacity:.46,depthWrite:false});

export class World {
  constructor(container) {
    this.container=container;
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
    this.software=!context;
    this.renderer=context?new T.WebGLRenderer({canvas,context,antialias:true}):new CompatRenderer(container);
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.27;
    this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    this.scene=new T.Scene();
    this.camera=new T.PerspectiveCamera(52,1,.15,330);
    this.camera.position.set(5,3,7);
    this.environment=new T.Group();this.scene.add(this.environment);
    this.foreground=new T.Group();this.scene.add(this.foreground);
    this.targets=[];this.arrows=[];
    this.pip=makePip();this.scene.add(this.pip.group);
    this.trophy=new T.Group();
    const cup=material(0xf6ba43,{metalness:.58,roughness:.31});
    const goblet=new T.LatheGeometry([new T.Vector2(.18,0),new T.Vector2(.18,.12),new T.Vector2(.08,.16),new T.Vector2(.095,.4),new T.Vector2(.22,.44),new T.Vector2(.34,.6),new T.Vector2(.38,.86),new T.Vector2(.32,.86),new T.Vector2(.28,.62)],32);
    this.trophy.add(new T.Mesh(goblet,cup));
    box(this.trophy,support,[0,-.05,0],[.55,.11,.44]);
    for(const side of [-1,1]){
      const handle=mesh(this.trophy,new T.TorusGeometry(.21,.029,8,24),cup,[side*.38,.63,0],[.8,1,1]);
      handle.rotation.z=side*.12;
    }
    this.scene.add(this.trophy);this.trophy.visible=false;
    this.ambient=new T.HemisphereLight(0xf2fffa,0x7b694a,2.15);this.scene.add(this.ambient);
    this.sun=new T.DirectionalLight(0xffe7b6,2.7);this.sun.position.set(-24,31,12);this.sun.target.position.set(0,0,-12);
    this.sun.castShadow=true;
    Object.assign(this.sun.shadow.camera,{left:-22,right:22,top:32,bottom:-29,near:1,far:92});
    this.sun.shadow.mapSize.set(1536,1536);this.sun.shadow.normalBias=.046;
    this.scene.add(this.sun,this.sun.target);
    this.skyMat=new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,uniforms:{tint:{value:new T.Color()}},
      vertexShader:'varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec3 p; uniform vec3 tint; void main(){vec3 d=normalize(p); float h=max(0.,d.y); vec3 c=mix(tint*.55+vec3(.43,.43,.32),tint*.94,smoothstep(0.,.71,h)); float s=pow(max(dot(d,normalize(vec3(-.63,.37,-.69))),0.),75.); c=mix(c,vec3(1.,.92,.73),s*.83); gl_FragColor=vec4(c,1.); #include <colorspace_fragment>\n}'.replace(' #include','\n#include')
    });
    const sky=new T.Mesh(new T.SphereGeometry(290,32,20),this.skyMat);sky.frustumCulled=false;this.scene.add(sky);
    this.waterMat=new T.ShaderMaterial({
      uniforms:{time:{value:0},tint:{value:new T.Color()}},
      side:T.DoubleSide,
      vertexShader:'varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 p; uniform float time; uniform vec3 tint; void main(){float w=sin(p.x*.22+p.y*.87+time*.9)+.55*sin(p.x*.71-p.y*.15-time*.7); float r=pow(max(.0,sin(p.y*2.2+sin(p.x*.23+time*.3)+time*.66)),17.); float gl=pow(max(.0,sin(p.x*.83+p.y*.32+time*.17)),15.); vec3 c=tint*(1.03+.12*w)+vec3(.17,.30,.24)*r*gl; gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}'
    });
    container.append(this.renderer.domElement);
    this.quality('medium');this.resize();
    addEventListener('resize',()=>this.resize());
  }
  quality(preset){
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,preset==='high'?1.75:preset==='medium'?1.3:1));
    this.renderer.shadowMap.enabled=preset!=='low';this.sun.shadow.needsUpdate=true;
    this.resize();
  }
  resize(){
    const w=this.container.clientWidth,h=this.container.clientHeight;
    this.camera.aspect=w/Math.max(1,h);this.camera.updateProjectionMatrix();
    this.renderer.setSize(w,h,false);
  }
  load(level,index) {
    if(this.environment.children.length){
      const materials=new Set(),geometries=new Set();
      this.environment.traverse(o=>{if(o.userData.uniqueMaterial) materials.add(o.material);if(o.userData.uniqueGeometry) geometries.add(o.geometry);});
      materials.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());
    }
    this.environment.clear();this.clearTargets();this.clearArrows();
    this.palms=[];this.waterfalls=[];this.flags=[];
    this.level=level;this.index=index;
    this.skyMat.uniforms.tint.value.set(level.sky);
    this.waterMat.uniforms.tint.value.set(level.sea);
    this.scene.fog=new T.FogExp2(level.sky,.0105);
    this.sun.color.set(index===3?0xffc184:0xffe9be);
    const g=this.environment,r=seedRandom(678+index*241);
    const pick=(a)=>a[Math.floor(r()*a.length)];
    const land=material(level.grass),hill=material(level.hill,{flatShading:true}),rock=material(level.rock,{flatShading:true}),sand=material(level.sand),shade=material(new T.Color(level.grass).multiplyScalar(.74));
    const ocean=new T.Mesh(new T.PlaneGeometry(410,330),this.waterMat);
    ocean.userData.uniqueGeometry=true;ocean.rotation.x=-Math.PI/2;ocean.position.set(0,index===3?-13:-2.15,-50);g.add(ocean);
    const base=mesh(g,rockGeo,rock,[0,-4,-16],[19,4,32]);base.receiveShadow=true;
    mesh(g,rockGeo,sand,[0,-2.06,-16],[19.8,2.18,32]);
    const turf=mesh(g,rockGeo,land,[0,-1.86,-16],[18.8,2.05,30]);turf.receiveShadow=true;[base,turf].forEach(o=>o.userData.uniqueMaterial=true);
    const lane=box(g,sand,[0,.03,-17],[15,.12,36]);lane.receiveShadow=true;lane.userData.uniqueMaterial=true;
    for(let j=0;j<9;j++) box(g,shade,[0,.101,-6-j*3.45],[14.5,.022,.03]);
    box(g,support,[0,.035,-.2],[11.1,.34,9.5]);
    for(let i=0;i<26;i++) box(g,pick(boards),[0,.24,4.1-i*.338],[10.8,.15,.325]).receiveShadow=true;
    for(const side of [-1,1]){
      for(let i=0;i<4;i++){
        const z=3.8-i*2.52;
        box(g,support,[side*5.15,.91,z],[.23,1.33,.23]).castShadow=true;
        box(g,tan,[side*5.15,1.59,z],[.29,.11,.29]);
        if(i<3){box(g,support,[side*5.15,1.2,z-1.26],[.12,.13,2.52]);box(g,boards[1],[side*5.15,.7,z-1.26],[.11,.1,2.52]);}
      }
      for(let i=0;i<3;i++) this.flag(g,side*(7.2+i*.6),-7-i*9,side,i);
    }
    for(let i=0;i<28;i++){
      const x=(i-13.5)*10+(r()-.5)*9,z=-84-r()*67;
      const h=6+r()*25, w=7+r()*18;
      const m=mesh(g,rockGeo,hill,[x,-3+h*.27,z],[w,h,9+r()*21]);m.rotation.y=r()*6;m.userData.uniqueMaterial=true;
    }
    const cliffX=index===2?[-20,20]:[-33,33];
    if(index!==4) for(const side of [-1,1]){
      for(let i=0;i<9;i++){
        const x=cliffX[side===-1?0:1]+side*r()*14,z=-34-r()*24;
        const height=3+r()*(index===2?17:8);
        mesh(g,rockGeo,rock,[x,height*.14-1,z],[3+r()*6,height,4+r()*6]).rotation.y=r()*3;
        mesh(g,rockGeo,hill,[x,height*.72-1,z],[4+r()*4,height*.38,5+r()*6]).rotation.y=r()*3;
      }
    }
    for(let i=0;i<14;i++){
      const x=(r()-.5)*175,y=19+r()*29,z=-62-r()*54;
      const cloud=material(0xffffff,{transparent:true,opacity:.42,depthWrite:false});
      for(let j=0;j<3;j++){const o=ball(g,cloud,[x+j*4,y+r()*1.5,z+r()*2],[4+r()*6,1+r()*1.5,3]);o.userData.uniqueMaterial=true;}
    }
    const vegetation=new T.Group();g.add(vegetation);
    for(const side of [-1,1]){
      const count=index===1?25:14;
      for(let i=0;i<count;i++){
        const z=4-i*(45/count)-r()*2,x=side*(9+r()*6);
        this.palm(vegetation,x,z,index===1?3+r()*4:3.8+r()*3.8,r,side);
      }
      for(let i=0;i<78;i++){
        const x=side*(7.25+r()*9),z=5-r()*46;
        const s=.24+r()*1.4;
        mesh(vegetation,rockGeo,i%3===0?shade:land,[x,s*.22-.12,z],[s,s*.55,s*.8]).rotation.y=r()*3;
        if(i%3===0){
          for(let j=0;j<4;j++){
            const h=.22+r()*.62;
            cylinder(vegetation,leaves[0],[x,0,z],[x+.16*j,h,z+j*.12],.024);
            const flower=mesh(vegetation,rockGeo,pick(flowerMats),[x+.16*j,h,z+j*.12],[.13,.105,.13]);flower.rotation.y=r()*4;
          }
        }
      }
    }
    instanceStatic(vegetation);
    const plantGeo=new T.BufferGeometry();
    const plantPos=[],plantColor=[];
    for(let i=0;i<570;i++){
      const x=(r()>.5?1:-1)*(7.25+r()*9),z=5-r()*46,h=.13+r()*.48;
      const color=new T.Color(i%2?0x5e9542:0x9bc061);
      plantPos.push(x-.051,0,z,x+.049,0,z,x+(r()-.5)*.5,h,z-.15);
      for(let j=0;j<3;j++) plantColor.push(color.r,color.g,color.b);
    }
    plantGeo.setAttribute('position',new T.Float32BufferAttribute(plantPos,3));plantGeo.setAttribute('color',new T.Float32BufferAttribute(plantColor,3));plantGeo.computeVertexNormals();
    const plants=new T.Mesh(plantGeo,material(0xffffff,{vertexColors:true,side:T.DoubleSide}));
    plants.userData.uniqueGeometry=plants.userData.uniqueMaterial=true;g.add(plants);
    if(index===2 || index===0) this.falls(g,index===2?[-15,15]:[18],index===2?-42:-56);
    if(index===4) this.stadium(g,r);
    if(index===1) this.bridge(g);
    if(index===3) {
      for(let i=0;i<15;i++) {
        const o=ball(g,froth,[(i%2?1:-1)*(19+r()*28),-4+r()*2,-12-r()*45],[3+r()*8,.5+r(),4+r()*6]);
        this.waterfalls.push({o,base:o.position.y,phase:r()*6});
      }
    }
    this.pip.group.position.set(-.86,.315,-.18);
  }
  flag(g,x,z,side,i){
    cylinder(g,tan,[x,0,z],[x,4.4,z],.061);
    const geo=new T.PlaneGeometry(1.52,.85,12,5);
    const m=material([0xe96c53,0xe9b756,0x288e82][i],{side:T.DoubleSide});
    const flag=new T.Mesh(geo,m);flag.position.set(x+side*.76,3.94,z);flag.userData.uniqueGeometry=flag.userData.uniqueMaterial=true;g.add(flag);
    const edge=box(g,tan,[x+side*.73,3.96,z+.05],[.92,.06,.04]);this.flags.push({flag,edge,side});
  }
  palm(g,x,z,h,r,side){
    const curve=new T.CatmullRomCurve3([v(x,0,z),v(x-side*.22,h*.32,z),v(x-side*.71,h*.72,z+.11),v(x-side*1.18,h,z+.32)]);
    for(let i=0;i<11;i++){
      const lo=curve.getPoint(i/11),hi=curve.getPoint((i+1)/11);
      const section=cylinder(g,trunks[i%3],lo.toArray(),hi.toArray(),.16-.005*i);section.castShadow=i<3;
    }
    const crown=new T.Group();crown.position.copy(curve.getPoint(1));g.add(crown);
    const phase=r()*6;const size=.72+r()*.39;
    for(let i=0;i<8;i++){
      const leaf=mesh(crown,leafGeo,leaves[i%4],[0,0,0],[size,.88*size,size]);leaf.rotation.y=phase+i*Math.PI/4;leaf.rotation.z=(i%3-1)*.14;
    }
    for(let i=0;i<4;i++){
      const leaf=mesh(crown,leafGeo,plume,[0,.08,0],[size*.65,size*.72,size*.65]);leaf.rotation.y=phase+i*1.57;leaf.rotation.z=.33;
    }
    this.palms.push({crown,phase});
  }
  falls(g,positions,z){
    for(const x of positions){
      const floor=-1,top=this.index===2?11:6;
      for(let i=0;i<9;i++){
        const ribbon=new T.Mesh(new T.PlaneGeometry(.48,top-floor),waterfallMat);
        ribbon.position.set(x-1.8+i*.45,(top+floor)/2,z+.2*Math.sin(i));g.add(ribbon);ribbon.userData.uniqueGeometry=true;
        this.waterfalls.push({o:ribbon,base:ribbon.position.y,phase:i});
      }
      for(let i=0;i<10;i++){
        const foam=ball(g,froth,[x+(i-4.5)*.46,floor+.12,z+.4+(i%3)*.35],[.75,.29,.45]);
        this.waterfalls.push({o:foam,base:foam.position.y,phase:i});
      }
    }
  }
  bridge(g){
    const water=box(g,material(0x429e90,{roughness:.42}),[10,-.01,-21],[18,.07,2.8]);water.userData.uniqueMaterial=true;
    for(let i=0;i<12;i++) box(g,boards[i%4],[10,.19+i*(11-i)*.006,-23.1+i*.38],[2.9,.14,.35]);
    for(const x of [8.5,11.5]) for(const z of [-23,-21,-19]) box(g,support,[x,.62,z],[.16,1.03,.16]);
    for(const x of [8.5,11.5]) cylinder(g,boards[1],[x,1.08,-23.1],[x,1.08,-18.9],.072);
  }
  stadium(g,r){
    for(const side of [-1,1]){
      for(let i=0;i<4;i++){
        box(g,boards[i],[side*(10.7+i*1.23),.6+i*.52,-20],[1.3,1.1,23]);
        for(let j=0;j<25;j++){
          const x=side*(10.7+i*1.23),y=1.3+i*.52,z=-9-j*.91;
          ball(g,flowerMats[j%4],[x,y,z],[.26,.32,.25]);
          const head=ball(g,tan,[x,y+.37,z],[.175,.182,.175]);
          this.waterfalls.push({o:head,base:y+.37,phase:r()*6});
        }
      }
      cylinder(g,charcoal,[side*14,0,-28],[side*14,9,-28],.095);
      box(g,tan,[side*14,9,-28],[1.36,.54,.38]);
    }
    box(g,support,[0,1,-37],[18,2,1.1]);
    box(g,charcoal,[0,3.8,-37],[6,1.1,.5]);
  }
  clearTargets(){
    for(const item of this.targets){this.foreground.remove(item.group);item.disposables.forEach(mat=>mat.dispose());}
    this.targets=[];
  }
  setTargets(options, assist){
    this.clearTargets();
    this.targets=options.map((word,i)=>{
      const group=new T.Group();this.foreground.add(group);
      const radius=this.level.radius*(assist?1.13:1);
      const rim=material(0xc49759),core=material(0xe3ad61);
      const targetColors=[0xeed9a9,0x3d9290,0xf5daad,0xbf6450];
      const discs=[rim,...targetColors.map(color=>material(color)),core];
      const layers=[1.04,1,.8,.61,.42,.2];
      layers.forEach((r,k)=>{
        const layer=mesh(group,discGeo,discs[k],[0,0,.023*k],[radius*r,k? .036:.23,radius*r]);
        layer.rotation.x=Math.PI/2;layer.castShadow=k===0;
      });
      const stand=new T.Group();group.add(stand);
      cylinder(stand,support,[-.64,-2.55,-.37],[-.29,-.32,-.16],.083);
      cylinder(stand,support,[.64,-2.55,-.37],[.29,-.32,-.16],.083);
      box(stand,boards[1],[0,-radius-.24,.05],[1.6,.23,.17]);
      return {word,group,radius,baseX:(i-1.5)*3.75,baseY:2.62+(this.index===0?0:[.09,.51,-.21,.3][i]),baseZ:-this.level.distance+(this.index>1?[1.7,-.9,1.1,-2][i]:0),core,disposables:discs};
    });
    this.moveTargets(0);
  }
  moveTargets(time){
    const portrait=Math.min(1,this.camera.aspect/.95);
    this.targets.forEach((target,index)=>{
      const sway=this.level.moving&&(this.index!==4||index%2===1)?Math.sin(time*.91+index*1.4):0;
      target.group.position.set(target.baseX*Math.max(.53,portrait)+sway*.40*portrait,target.baseY+sway*.22,target.baseZ);
      if(portrait<.77) target.group.position.y+=index%2===0?-.48:.86;
    });
  }
  project(point){
    const screen=point.clone().project(this.camera);
    return {x:(screen.x+1)*innerWidth/2,y:(1-screen.y)*innerHeight/2,visible:screen.z<1};
  }
  direction(screenX,screenY){
    return v(screenX*2-1,1-screenY*2,.4).unproject(this.camera).sub(this.camera.position).normalize();
  }
  targetPoint(target){
    return this.project(target.group.position);
  }
  labelPoint(target){
    return this.project(target.group.position.clone().add(v(0,-target.radius-.29,.18)));
  }
  launch(x,y,tension,wind,assist){
    const origin=this.pip.bow.localToWorld(v(0,0,-.13));
    const direction=this.direction(x,y);
    if(direction.z>-.25) return null;
    const depth=this.level.distance;
    const cameraTime=(-depth-this.camera.position.z)/direction.z;
    const aim=this.camera.position.clone().addScaledVector(direction,cameraTime);
    const speed=25+tension*24,flight=origin.distanceTo(aim)/speed;
    const gravity=assist?3.6:7.2;
    aim.y+=gravity*flight*flight*(assist?.49:.31);
    const velocity=aim.sub(origin).normalize().multiplyScalar(speed);
    const root=new T.Group();
    cylinder(root,tan,[0,0,-.47],[0,0,.44],.026);
    const point=mesh(root,coneGeo,charcoal,[0,0,.53],[.068,.22,.068]);point.rotation.x=Math.PI/2;
    for(let i=0;i<3;i++){
      const f=new T.Group();f.rotation.z=i*2.094;root.add(f);
      box(f,flowerMats[1],[0,.08,-.32],[.029,.14,.2]);
    }
    const tailGeo=new T.BufferGeometry().setFromPoints([origin,origin]);
    const tailMat=new T.LineBasicMaterial({color:0xffedb7,transparent:true,opacity:.65});
    const trail=new T.Line(tailGeo,tailMat);trail.frustumCulled=false;
    this.foreground.add(root,trail);
    const arrow={root,trail,tailGeo,tailMat,velocity,gravity,wind:wind*(assist?.22:1),position:origin.clone(),age:0};
    this.arrows.push(arrow);this.poseArrow(arrow);
    return arrow;
  }
  poseArrow(arrow){
    arrow.root.position.copy(arrow.position);
    arrow.root.quaternion.setFromUnitVectors(v(0,0,1),arrow.velocity.clone().normalize());
    const tip=arrow.tailGeo.getAttribute('position');
    const end=arrow.position.clone().addScaledVector(arrow.velocity,-.042);
    tip.setXYZ(0,...end.toArray());tip.setXYZ(1,...arrow.position.toArray());tip.needsUpdate=true;
  }
  step(arrow,delta,assist){
    if(!arrow||arrow.done) return null;
    const p=arrow.position.clone(),q=p.clone().addScaledVector(arrow.velocity,delta);
    q.x+=.5*arrow.wind*delta*delta;q.y-=.5*arrow.gravity*delta*delta;
    arrow.velocity.x+=arrow.wind*delta;arrow.velocity.y-=arrow.gravity*delta;arrow.age+=delta;
    const candidates=[];
    for(const target of this.targets){
      const center=target.group.position,z=center.z+.22;
      if(p.z>=z&&q.z<=z){
        const t=(p.z-z)/(p.z-q.z),hit=p.clone().lerp(q,t);
        const ratio=Math.hypot(hit.x-center.x,hit.y-center.y)/target.radius;
        if(ratio<=(assist?1.12:1)) candidates.push({target,hit,ratio,t});
      }
    }
    candidates.sort((a,b)=>a.t-b.t);
    const impact=candidates[0];
    if(impact){
      arrow.position.copy(impact.hit).addScaledVector(arrow.velocity.clone().normalize(),-.38);
      this.poseArrow(arrow);arrow.done=true;arrow.trail.visible=false;return impact;
    }
    arrow.position.copy(q);this.poseArrow(arrow);
    if(q.y<.1||q.z<-54||arrow.age>2.2){arrow.done=true;arrow.trail.visible=false;return {miss:true};}
    return null;
  }
  clearArrows(){
    for(const arrow of this.arrows){
      this.foreground.remove(arrow.root,arrow.trail);arrow.tailGeo.dispose();arrow.tailMat.dispose();
    }
    this.arrows=[];
  }
  draw(time,delta,state){
    const {playing,draw,aim,reaction,flight,cinematic,champion,walk}=state;
    this.waterMat.uniforms.time.value=time;
    for(const {crown,phase} of this.palms) {crown.rotation.z=Math.sin(time*.79+phase)*.075;crown.rotation.x=Math.cos(time*.53+phase)*.054;}
    for(const {o,base,phase} of this.waterfalls) o.position.y=base+Math.sin(time*3+phase)*.13;
    for(const {flag,edge,side} of this.flags){
      const positions=flag.geometry.getAttribute('position');
      for(let i=0;i<positions.count;i++){
        const x=positions.getX(i),y=positions.getY(i),weight=(x*side+.76)/1.52;
        positions.setZ(i,Math.sin(time*4.8+x*6+y*2)*.20*weight);
      }
      positions.needsUpdate=true;edge.position.z=flag.position.z+Math.sin(time*4.8)*.075;
    }
    const pip=this.pip;
    const cheer=reaction?.correct?Math.max(0,Math.sin(reaction.age*10))*.35:0;
    const settle=reaction&&!reaction.correct?Math.sin(reaction.age*11)*.13:0;
    const stride=playing?Math.max(0,1-walk*1.65):0;
    pip.group.position.set(playing?-1.08:-1.54,.315+cheer+Math.abs(Math.sin(walk*18))*.09*stride,playing?-.15+stride*1.3:1.75);
    this.trophy.visible=champion;
    this.trophy.position.set(-.49,1.48+cheer,1.23);
    this.trophy.rotation.y=time*.8;
    pip.group.rotation.y=playing?(aim.x-.5)*-.68:Math.PI+Math.sin(time*.7)*.14;
    pip.body.scale.y=1+Math.sin(time*2.8)*.018;
    pip.head.rotation.y=playing?(aim.x-.5)*-.54:settle;
    pip.head.rotation.x=playing?(aim.y-.5)*-.52:settle;
    const blink=time%4.4;
    pip.eyes.scale.y=blink>.03&&blink<.15?.09:1;
    pip.left.rotation.x=playing?1.13+draw*.34:Math.sin(time*1.5)*.2+.22;
    pip.right.rotation.x=playing?.88+draw*.55:champion?.92:.4;
    pip.left.rotation.z=-cheer-.14;pip.right.rotation.z=cheer+.15;
    pip.bow.position.set(.83,1.64,-.74);
    pip.bow.rotation.x=playing?(aim.y-.5)*-.96:.15;
    pip.bow.rotation.y=playing?(aim.x-.5)*-.78:-.2;
    pip.bow.rotation.z=playing?.035:-.24;
    pip.stringGeo.getAttribute('position').setZ(1,.12+draw*.58);
    pip.stringGeo.getAttribute('position').needsUpdate=true;
    const wide=this.camera.aspect<.87;
    const desired=playing?v(wide?0:.35,3.14-draw*.12,wide?7.2:5.6-draw*.46):v(-2.4,3.35,7.3);
    const look=playing?v((aim.x-.5)*.42,2.65+(0.5-aim.y)*.31,-18):v(-2.8,2.66,-16);
    if(flight&&cinematic){desired.x+=.23;look.x+=.40;}
    const easing=1-Math.exp(-delta*7);
    this.camera.position.lerp(desired,easing);
    this.camera.lookAt(look);
    this.camera.fov=T.MathUtils.lerp(this.camera.fov,playing?(wide?65:49-draw*3):50,easing);
    this.camera.updateProjectionMatrix();
    this.scene.updateMatrixWorld();
    this.renderer.render(this.scene,this.camera,this,state);
  }
}
