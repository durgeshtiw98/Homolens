'use client';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/** Decorative particles only; never derived from a user's health data. */
export default function DnaScene() {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'high-performance' }); }
    catch { el.classList.add('no-webgl'); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.z = 12;
    const group = new THREE.Group();
    group.rotation.z = -0.93;
    scene.add(group);
    const positions: number[] = [], colors: number[] = [];
    const color = new THREE.Color();
    const add = (x:number,y:number,z:number, glow:number) => {
      positions.push(x,y,z); color.setRGB(glow, glow*(0.22+Math.random()*.25), glow*(0.035+Math.random()*.07)); colors.push(color.r,color.g,color.b);
    };
    // Two loose, glowing strands with a fine particulate halo.
    for (let i=0; i<14500; i++) {
      const t=(i/14500)*Math.PI*5.4, strand=i%2 ? Math.PI : 0;
      const a=t+strand, scatter=(Math.random()-.5)*.22;
      const radius=1.55+scatter;
      add(Math.cos(a)*radius+(Math.random()-.5)*.08, (t/(Math.PI*5.4)-.5)*10.2, Math.sin(a)*radius+(Math.random()-.5)*.13, .55+Math.random()*.45);
    }
    // Bridges of individually scattered particles.
    for (let rung=0; rung<56; rung++) {
      const t=rung/55*Math.PI*5.4, y=(t/(Math.PI*5.4)-.5)*10.2;
      for (let j=0; j<90; j++) {
        const q=Math.random()*2-1;
        add(Math.cos(t)*q*1.55+(Math.random()-.5)*.08, y+(Math.random()-.5)*.045, Math.sin(t)*q*1.55+(Math.random()-.5)*.08, .32+Math.random()*.48);
      }
    }
    const dustPositions:number[]=[], dustColors:number[]=[];
    for(let i=0;i<1100;i++){dustPositions.push((Math.random()-.5)*15,(Math.random()-.5)*11,(Math.random()-.5)*6);const a=.18+Math.random()*.38;dustColors.push(a,a*.28,a*.07)}
    const textureCanvas=document.createElement('canvas'); textureCanvas.width=64; textureCanvas.height=64;
    const ctx=textureCanvas.getContext('2d');
    if(ctx){const gradient=ctx.createRadialGradient(32,32,0,32,32,32);gradient.addColorStop(0,'rgba(255,255,255,1)');gradient.addColorStop(.12,'rgba(255,255,255,.95)');gradient.addColorStop(.35,'rgba(255,255,255,.25)');gradient.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64)}
    const texture=new THREE.CanvasTexture(textureCanvas);
    const makePoints=(pos:number[],col:number[],size:number)=>{const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(col,3));const material=new THREE.PointsMaterial({size,map:texture,transparent:true,vertexColors:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.9});return new THREE.Points(geometry,material)};
    const helix=makePoints(positions,colors,.075),dust=makePoints(dustPositions,dustColors,.048); group.add(helix);scene.add(dust);
    const resize=()=>{const {width,height}=el.getBoundingClientRect();if(!width||!height)return;camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height,false)};
    resize();const observer=new ResizeObserver(resize);observer.observe(el);
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    renderer.setAnimationLoop((time:number)=>{const t=reduced?0:time*.001;group.rotation.y=t*.12;group.rotation.z=-.93+Math.sin(t*.22)*.025;dust.rotation.y=t*.015;renderer.render(scene,camera)});
    return()=>{observer.disconnect();renderer.setAnimationLoop(null);helix.geometry.dispose();(helix.material as THREE.Material).dispose();dust.geometry.dispose();(dust.material as THREE.Material).dispose();texture.dispose();renderer.dispose();renderer.domElement.remove()};
  }, []);
  return <div ref={mount} className="dna-canvas" aria-hidden="true"/>;
}
