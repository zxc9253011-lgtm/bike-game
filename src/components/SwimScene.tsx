import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { POOL_METERS, STROKE_METERS } from "../lib/swimming";

export default function SwimScene({ strokes }: { strokes: [number, number] }) {
  const host = useRef<HTMLDivElement>(null);
  const target = useRef(strokes);
  target.current = strokes;
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const element = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setUnavailable(true);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.domElement.dataset.engine = "swimming-pool";
    element.append(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#9edbed");
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(2, 16, 24);
    camera.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight("#ecfbff", "#43819a", 2.1));
    const sun = new THREE.DirectionalLight("#fff4df", 2.2);
    sun.position.set(-8, 12, 4);
    scene.add(sun);

    function mesh(geometry: THREE.BufferGeometry, color: string, parent: THREE.Object3D = scene) {
      const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
      parent.add(object);
      return object;
    }
    function box(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
      const object = mesh(new THREE.BoxGeometry(w, h, d), color);
      object.position.set(x, y, z);
      return object;
    }
    box(0, -1.25, 0, 45, 1, 38, "#e9f1df");
    box(0, -0.76, 0, 27, 0.2, 8, "#63cce0");
    for (const z of [-4.25, 4.25]) box(0, -0.25, z, 27.5, 0.7, 0.5, "#f7fff8");
    for (const x of [-13.6, 13.6]) box(x, -0.25, 0, 0.45, 0.7, 8, "#f7fff8");
    for (const z of [-2, 2]) {
      box(0, -0.62, z, 25, 0.04, 0.16, "#147594");
      for (const x of [-11.75, 11.75]) box(x, -0.61, z, 0.16, 0.04, 0.9, "#147594");
    }
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(27, 8),
      new THREE.MeshStandardMaterial({ color: "#29aeda", transparent: true, opacity: 0.38, depthWrite: false }),
    );
    water.rotation.x = -Math.PI / 2;
    scene.add(water);
    for (const z of [-3.8, 0, 3.8]) {
      const rope = mesh(new THREE.CylinderGeometry(0.035, 0.035, 26, 8), "#ffffff");
      rope.rotation.z = Math.PI / 2;
      rope.position.set(0, 0.06, z);
      for (let index = 0; index <= 52; index++) {
        const float = mesh(new THREE.SphereGeometry(0.095, 10, 8), index < 5 || index > 47
          ? "#ef715b" : index % 2 === 0 ? "#fcffff" : "#154b80");
        float.position.set(index / 2 - 13, 0.06, z);
      }
    }
    for (const z of [-2, 2]) {
      box(-13.85, 0.3, z, 0.65, 0.75, 1.05, "#c2d2d3");
      box(-13.85, 0.73, z, 0.8, 0.14, 1.2, "#17688b");
    }
    const ripples = Array.from({ length: 26 }, (_, i) => {
      const line = mesh(new THREE.PlaneGeometry(0.5 + i % 4 * 0.3, 0.025), "#b4ecf7");
      line.rotation.x = -Math.PI / 2;
      line.position.set(i - 12.5, 0.012, Math.sin(i * 9.6) * 3.6);
      return line;
    });

    const swimmers = ["#ccea82", "#2d70c8"].map((color, index) => {
      const body = new THREE.Group();
      scene.add(body);
      body.rotation.z = Math.PI / 2;
      body.position.set(-12.5, 0.06, index === 0 ? 2 : -2);
      const skin = "#e8ad80";
      const torso = mesh(new THREE.CapsuleGeometry(0.23, 0.57, 6, 12), color, body);
      torso.scale.x = 0.72;
      const head = mesh(new THREE.SphereGeometry(0.19, 18, 12), color, body);
      head.position.y = -0.69;
      const face = mesh(new THREE.SphereGeometry(0.15, 16, 10), skin, body);
      face.position.set(-0.095, -0.7, 0);
      const goggles = mesh(new THREE.BoxGeometry(0.1, 0.095, 0.27), "#24405a", body);
      goggles.position.set(0.075, -0.786, 0);
      const limbs = [-1, 1].map((side) => {
        const arm = new THREE.Group();
        body.add(arm);
        arm.position.set(0, -0.32, side * 0.23);
        const upper = mesh(new THREE.CapsuleGeometry(0.075, 0.27, 5, 10), skin, arm);
        upper.position.y = -0.18;
        const forearm = new THREE.Group();
        arm.add(forearm);
        forearm.position.y = -0.39;
        forearm.rotation.z = -0.32;
        const hand = mesh(new THREE.CapsuleGeometry(0.061, 0.23, 5, 10), skin, forearm);
        hand.position.y = -0.16;
        const leg = new THREE.Group();
        body.add(leg);
        leg.position.set(0, 0.38, side * 0.12);
        const shin = mesh(new THREE.CapsuleGeometry(0.085, 0.53, 5, 10), skin, leg);
        shin.position.y = 0.33;
        return { arm, leg };
      });
      const wake = new THREE.Group();
      scene.add(wake);
      for (let i = 0; i < 3; i++) {
        const ring = mesh(new THREE.TorusGeometry(0.25 + i * 0.13, 0.021, 6, 28), "#c7f4fe", wake);
        ring.rotation.x = Math.PI / 2;
        ring.position.x = -i * 0.45;
        ring.scale.y = 0.7;
      }
      return { body, limbs, wake, count: 0, phase: 0, distance: 0 };
    });

    function resize() {
      const { clientWidth, clientHeight } = element;
      if (!clientWidth || !clientHeight) return;
      camera.aspect = clientWidth / clientHeight;
      camera.fov = camera.aspect < 1.5 ? 42 * 1.5 / camera.aspect : 42;
      camera.updateProjectionMatrix();
      renderer.setSize(clientWidth, clientHeight, false);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    let previous = performance.now();
    renderer.setAnimationLoop((now: number) => {
      const delta = Math.min(0.05, Math.max(0, (now - previous) / 1000));
      previous = now;
      swimmers.forEach((swimmer, index) => {
        const count = target.current[index];
        if (count < swimmer.count) {
          swimmer.phase = 0;
          swimmer.distance = 0;
        }
        swimmer.count = count;
        swimmer.distance = THREE.MathUtils.damp(swimmer.distance, Math.min(POOL_METERS, count * STROKE_METERS), 5, delta);
        swimmer.phase = Math.min(count * Math.PI * 2, swimmer.phase + delta * 12);
        swimmer.body.position.x = -12.5 + swimmer.distance;
        swimmer.body.position.y = 0.06 + Math.sin(now / 350 + index) * 0.035;
        const moving = count * Math.PI * 2 - swimmer.phase > 0.05;
        swimmer.limbs.forEach(({ arm, leg }, side) => {
          arm.rotation.z = swimmer.phase + side * Math.PI + 0.62;
          leg.rotation.z = moving ? Math.sin(swimmer.phase * 2 + side * Math.PI) * 0.24 : 0;
        });
        swimmer.wake.position.set(swimmer.body.position.x - 0.85, 0.025, swimmer.body.position.z);
        swimmer.wake.visible = moving;
      });
      ripples.forEach((line, index) => {
        line.scale.x = 0.65 + 0.35 * Math.sin(now / 600 + index);
      });
      renderer.render(scene, camera);
    });

    return () => {
      observer.disconnect();
      renderer.setAnimationLoop(null);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          object.material.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className="swim-scene" role="img" aria-label="3D 泳池與兩位游泳選手">
    {unavailable && <p>此裝置無法顯示 3D 泳池，仍可依下方進度比賽。</p>}
  </div>;
}
