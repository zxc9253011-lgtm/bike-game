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
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setUnavailable(true);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.domElement.dataset.engine = "swimming-pool";
    element.append(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog("#c3e6ed", 27, 65);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    const startX = -POOL_METERS / 2;
    let followX = startX;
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
    box(4, -1.25, 0, 86, 1, 90, "#9bbe91");
    const hillGeometry = new THREE.SphereGeometry(1, 28, 16);
    for (const [x, z, width, height, color] of [
      [37, -23, 17, 6, "#74a59c"],
      [44, 2, 17, 8, "#81aaa9"],
      [39, 21, 14, 5, "#78a691"],
    ] as const) {
      const hill = mesh(hillGeometry, color);
      hill.position.set(x, -2, z);
      hill.scale.set(8, height, width);
    }

    const tileCanvas = document.createElement("canvas");
    tileCanvas.width = tileCanvas.height = 64;
    const tile = tileCanvas.getContext("2d")!;
    tile.fillStyle = "#dbe8e2";
    tile.fillRect(0, 0, 64, 64);
    tile.fillStyle = "#f5f6ee";
    tile.fillRect(1, 1, 62, 62);
    const tileTexture = new THREE.CanvasTexture(tileCanvas);
    tileTexture.colorSpace = THREE.SRGBColorSpace;
    tileTexture.wrapS = tileTexture.wrapT = THREE.RepeatWrapping;
    tileTexture.repeat.set(40, 5);
    tileTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
    for (const side of [-1, 1]) {
      box(0, -0.45, side * 6, 32, 0.6, 3.7, "#e6dfcc");
      const tiles = mesh(new THREE.PlaneGeometry(32, 3.7), "#ede7d6");
      tiles.rotation.x = -Math.PI / 2;
      tiles.position.set(0, -0.144, side * 6);
      tiles.material.map = tileTexture;
      box(0, -0.18, side * 7.9, 32, 0.12, 0.14, "#f8f3e6");
      for (let x = -15; x <= 15; x += 3) {
        box(x, 0.43, side * 8.5, 0.11, 1.25, 0.11, "#e5f0e2");
      }
      for (const y of [0.45, 0.98]) box(0, y, side * 8.5, 30, 0.08, 0.08, "#e5f0e2");
      for (const [index, x] of [-13, -7, 0, 6, 12, 20].entries()) {
        const z = side * (10.4 + index % 3 * 1.15);
        const height = 2.8 + index % 3 * 0.6;
        const trunk = mesh(new THREE.CylinderGeometry(0.13, 0.2, height, 8), "#766046");
        trunk.position.set(x, height / 2 - 0.55, z);
        const crown = mesh(new THREE.IcosahedronGeometry(1.55, 1), index % 2 ? "#52936b" : "#3f795c");
        crown.position.set(x, height - 0.25, z);
        crown.scale.set(0.95, 1.25, 0.9);
      }
      for (const [index, x] of [-8.5, 2, 9].entries()) {
        const z = side * 6.25;
        box(x, 0.27, z, 2, 0.13, 0.58, "#a36749");
        box(x, 0.58, z + side * 0.24, 2, 0.27, 0.09, "#b97c56");
        for (const offset of [-0.73, 0.73]) box(x + offset, 0.02, z, 0.09, 0.48, 0.46, "#426367");
        if (index === 1) {
          const shade = mesh(new THREE.ConeGeometry(1.38, 0.45, 12), side === -1 ? "#e47e54" : "#377f9d");
          shade.position.set(x, 2.25, z);
          box(x, 0.95, z, 0.08, 2.3, 0.08, "#e8ece0");
        }
      }
    }
    box(15.3, -0.38, 0, 3, 0.66, 12, "#dfd5c1");
    for (const z of [-4.7, 4.7]) box(12.5, 1.24, z, 0.12, 3, 0.12, "#f5f4df");
    for (let i = 0; i < 16; i++) {
      const flag = mesh(
        new THREE.ConeGeometry(0.22, 0.39, 3),
        i % 2 ? "#f3efe0" : "#ed7659",
      );
      flag.rotation.z = Math.PI;
      flag.position.set(12.5, 2.38, 0.57 * (i - 7.5));
    }
    box(12.5, 2.61, 0, 0.035, 0.035, 9.4, "#f5f4df");
    box(0, -0.76, 0, 27, 0.2, 8, "#66c6cf");
    const floorTiles = tileTexture.clone();
    floorTiles.repeat.set(54, 16);
    const floor = mesh(new THREE.PlaneGeometry(27, 8), "#73ceda");
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.654;
    floor.material.map = floorTiles;
    for (const z of [-4.25, 4.25]) box(0, -0.25, z, 27.5, 0.7, 0.5, "#f7fff8");
    for (const x of [-13.6, 13.6]) box(x, -0.25, 0, 0.45, 0.7, 8, "#f7fff8");
    for (const z of [-2, 2]) {
      box(0, -0.62, z, 25, 0.04, 0.16, "#147594");
      for (const x of [-11.75, 11.75]) box(x, -0.61, z, 0.16, 0.04, 0.9, "#147594");
    }
    const waterTime = { value: 0 };
    const waterMaterial = new THREE.MeshStandardMaterial({
      color: "#42bbd3", transparent: true, opacity: 0.46, depthWrite: false, roughness: 0.34,
    });
    waterMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.poolTime = waterTime;
      shader.vertexShader = `varying vec2 vPoolUv;
${shader.vertexShader}`.replace(
        "#include <uv_vertex>", `#include <uv_vertex>
vPoolUv = uv;`,
      );
      shader.fragmentShader = `
        varying vec2 vPoolUv;
        uniform float poolTime;
        ${shader.fragmentShader}
      `.replace("#include <map_fragment>", `
        #include <map_fragment>
        vec2 ripple = vPoolUv * vec2(76.0, 28.0);
        float px = ripple.x + 0.85 * sin(ripple.y * 0.91 + poolTime * 0.78);
        float py = ripple.y + 0.72 * sin(ripple.x * 0.61 - poolTime * 0.64);
        float crests = abs(sin(px + poolTime * 0.67) + sin(py - poolTime * 0.52));
        float glint = 1.0 - smoothstep(0.03, 0.25, crests);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.67, 0.92, 0.98), glint * 0.24);
      `);
    };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(27, 8), waterMaterial);
    water.rotation.x = -Math.PI / 2;
    scene.add(water);
    const ropePositions = [-3.8, 0, 3.8];
    const floatCount = 53;
    const floats = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.098, 10, 8),
      new THREE.MeshStandardMaterial({ color: "#ffffff" }),
      floatCount * ropePositions.length,
    );
    const floatPosition = new THREE.Matrix4();
    ropePositions.forEach((z, lane) => {
      const rope = mesh(new THREE.CylinderGeometry(0.035, 0.035, 26, 8), "#ffffff");
      rope.rotation.z = Math.PI / 2;
      rope.position.set(0, 0.06, z);
      for (let index = 0; index < floatCount; index++) {
        const instance = lane * floatCount + index;
        floats.setMatrixAt(instance, floatPosition.makeTranslation(index / 2 - 13, 0.06, z));
        floats.setColorAt(instance, new THREE.Color(index < 5 || index > 47
          ? "#ec8567" : index % 2 === 0 ? "#f5fdff" : "#205c85"));
      }
    });
    scene.add(floats);
    for (const z of [-2, 2]) {
      box(-14.2, -0.07, z, 0.65, 0.27, 1.05, "#c2d2d3");
      box(-14.2, 0.085, z, 0.8, 0.06, 1.2, "#17688b");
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
      body.position.set(startX, 0.06, index === 0 ? -2 : 2);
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
      // Keep both lanes in view on portrait and landscape screens.
      camera.fov = Math.max(43, THREE.MathUtils.radToDeg(2 * Math.atan(0.66 / camera.aspect)));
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
      waterTime.value = now * 0.001;
      swimmers.forEach((swimmer, index) => {
        const count = target.current[index];
        if (count < swimmer.count) {
          swimmer.phase = 0;
          swimmer.distance = 0;
        }
        swimmer.count = count;
        swimmer.distance = THREE.MathUtils.damp(swimmer.distance, Math.min(POOL_METERS, count * STROKE_METERS), 5, delta);
        swimmer.phase = Math.min(count * Math.PI * 2, swimmer.phase + delta * 12);
        swimmer.body.position.x = startX + swimmer.distance;
        swimmer.body.position.y = 0.06 + Math.sin(now / 350 + index) * 0.035;
        const moving = count * Math.PI * 2 - swimmer.phase > 0.05;
        swimmer.limbs.forEach(({ arm, leg }, side) => {
          arm.rotation.z = swimmer.phase + side * Math.PI + 0.62;
          leg.rotation.z = moving ? Math.sin(swimmer.phase * 2 + side * Math.PI) * 0.24 : 0;
        });
        swimmer.wake.position.set(swimmer.body.position.x - 0.85, 0.025, swimmer.body.position.z);
        swimmer.wake.visible = moving;
      });
      const trailingX = Math.min(swimmers[0].body.position.x, swimmers[1].body.position.x);
      const leadingX = Math.max(swimmers[0].body.position.x, swimmers[1].body.position.x);
      // Bias the camera forward as the lead grows while keeping the trailing swimmer in view.
      const spread = leadingX - trailingX;
      if (target.current.every((count) => count === 0)) followX = startX;
      followX = THREE.MathUtils.damp(followX, trailingX + Math.min(3, spread * 0.25), 7, delta);
      camera.position.set(followX - 6.9, 3.7 + spread * 0.035, 0);
      camera.lookAt(followX + 7.2, 0.45, 0);

      ripples.forEach((line, index) => {
        line.scale.x = 0.65 + 0.35 * Math.sin(now / 600 + index);
      });
      renderer.render(scene, camera);
    });

    return () => {
      observer.disconnect();
      renderer.setAnimationLoop(null);
      tileTexture.dispose();
      floorTiles.dispose();
      floats.dispose();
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

  return <div ref={host} className="swim-scene" role="img" aria-label="從兩位游泳選手後方往前看的 3D 泳池">
    {unavailable && <p>此裝置無法顯示 3D 泳池，仍可依下方進度比賽。</p>}
  </div>;
}
