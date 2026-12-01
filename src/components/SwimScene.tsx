import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { SwimDistance, SwimPair, SwimRacer } from "../lib/swimming";

const laneSpacing = 3.15;
const lanes = [-laneSpacing, 0, laneSpacing];
const waterWidth = laneSpacing * lanes.length + 0.55;

export default function SwimScene({ distance, racers, cameraActive }: {
  distance: SwimDistance;
  racers: SwimPair<SwimRacer>;
  cameraActive: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const target = useRef(racers);
  target.current = racers;
  const cameraInUse = useRef(cameraActive);
  cameraInUse.current = cameraActive;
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
    setUnavailable(false);
    const fullPixelRatio = Math.min(devicePixelRatio, 1.75);
    const cameraPixelRatio = Math.min(fullPixelRatio, 0.85);
    renderer.setPixelRatio(cameraInUse.current ? cameraPixelRatio : fullPixelRatio);
    renderer.domElement.dataset.engine = "swimming-pool";
    element.append(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog("#c3e6ed", 43, 89);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 115);
    const waterLength = distance + 2;
    const startX = -distance / 2;
    const finishX = startX + distance;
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
    function repeatBox(
      size: [number, number, number], color: string, positions: [number, number, number][],
    ) {
      const instances = new THREE.InstancedMesh(
        new THREE.BoxGeometry(...size),
        new THREE.MeshStandardMaterial({ color }),
        positions.length,
      );
      const transform = new THREE.Matrix4();
      positions.forEach((position, index) => {
        instances.setMatrixAt(index, transform.makeTranslation(...position));
      });
      scene.add(instances);
    }
    box(4, -1.25, 0, distance + 56, 1, 90, "#9bbe91");
    const hillGeometry = new THREE.SphereGeometry(1, 28, 16);
    for (const [x, z, width, height, color] of [
      [12, -23, 17, 6, "#74a59c"],
      [19, 2, 17, 8, "#81aaa9"],
      [14, 21, 14, 5, "#78a691"],
    ] as const) {
      const hill = mesh(hillGeometry, color);
      hill.position.set(finishX + x, -2, z);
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
    tileTexture.repeat.set((distance + 7) * 1.25, 5);
    tileTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
    const postPositions: [number, number, number][] = [];
    const seatPositions: [number, number, number][] = [];
    const backPositions: [number, number, number][] = [];
    const legPositions: [number, number, number][] = [];
    for (const side of [-1, 1]) {
      box(0, -0.45, side * 7, distance + 7, 0.6, 3.7, "#e6dfcc");
      const tiles = mesh(new THREE.PlaneGeometry(distance + 7, 3.7), "#ede7d6");
      tiles.rotation.x = -Math.PI / 2;
      tiles.position.set(0, -0.144, side * 7);
      tiles.material.map = tileTexture;
      box(0, -0.18, side * 8.9, distance + 7, 0.12, 0.14, "#f8f3e6");
      for (let x = startX - 2; x <= finishX + 2; x += 3) {
        postPositions.push([x, 0.43, side * 9.5]);
      }
      for (const y of [0.45, 0.98]) box(0, y, side * 9.5, distance + 4, 0.08, 0.08, "#e5f0e2");
      for (let index = 0; index <= Math.ceil(distance / 8); index++) {
        const x = Math.min(finishX + 2, startX + 1 + index * 8);
        const z = side * (11.4 + index % 3 * 1.15);
        const height = 2.8 + index % 3 * 0.6;
        const trunk = mesh(new THREE.CylinderGeometry(0.13, 0.2, height, 8), "#766046");
        trunk.position.set(x, height / 2 - 0.55, z);
        const crown = mesh(new THREE.IcosahedronGeometry(1.55, 1), index % 2 ? "#52936b" : "#3f795c");
        crown.position.set(x, height - 0.25, z);
        crown.scale.set(0.95, 1.25, 0.9);
      }
      for (let x = startX + 4, index = 0; x <= finishX; x += 10, index++) {
        const z = side * 7.25;
        seatPositions.push([x, 0.27, z]);
        backPositions.push([x, 0.58, z + side * 0.24]);
        for (const offset of [-0.73, 0.73]) legPositions.push([x + offset, 0.02, z]);
        if (index % 3 === 1) {
          const shade = mesh(new THREE.ConeGeometry(1.38, 0.45, 12), side === -1 ? "#e47e54" : "#377f9d");
          shade.position.set(x, 2.25, z);
          box(x, 0.95, z, 0.08, 2.3, 0.08, "#e8ece0");
        }
      }
    }
    repeatBox([0.11, 1.25, 0.11], "#e5f0e2", postPositions);
    repeatBox([2, 0.13, 0.58], "#a36749", seatPositions);
    repeatBox([2, 0.27, 0.09], "#b97c56", backPositions);
    repeatBox([0.09, 0.48, 0.46], "#426367", legPositions);
    box(finishX + 2.8, -0.38, 0, 3, 0.66, 14, "#dfd5c1");
    for (const z of [-5.6, 5.6]) box(finishX, 1.24, z, 0.12, 3, 0.12, "#f5f4df");
    for (let i = 0; i < 20; i++) {
      const flag = mesh(
        new THREE.ConeGeometry(0.22, 0.39, 3),
        i % 2 ? "#f3efe0" : "#ed7659",
      );
      flag.rotation.z = Math.PI;
      flag.position.set(finishX, 2.38, 0.55 * (i - 9.5));
    }
    box(finishX, 2.61, 0, 0.035, 0.035, 11.2, "#f5f4df");
    box(0, -0.76, 0, waterLength, 0.2, waterWidth, "#66c6cf");
    const floorTiles = tileTexture.clone();
    floorTiles.repeat.set(waterLength * 2, waterWidth * 2);
    const floor = mesh(new THREE.PlaneGeometry(waterLength, waterWidth), "#73ceda");
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.654;
    floor.material.map = floorTiles;
    for (const side of [-1, 1]) {
      box(0, -0.25, side * (waterWidth / 2 + 0.21), waterLength + 0.5, 0.7, 0.5, "#f7fff8");
      box(side * (waterLength / 2 + 0.1), -0.25, 0, 0.45, 0.7, waterWidth, "#f7fff8");
    }
    for (const z of lanes) {
      box(0, -0.62, z, distance, 0.04, 0.16, "#147594");
      for (const x of [startX + 0.75, finishX - 0.75]) {
        box(x, -0.61, z, 0.16, 0.04, 0.9, "#147594");
      }
    }
    const waterTime = { value: 0 };
    const waterMaterial = new THREE.MeshStandardMaterial({
      color: "#42bbd3", transparent: true, opacity: 0.46, depthWrite: false, roughness: 0.34,
    });
    waterMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.poolTime = waterTime;
      shader.uniforms.poolRippleLength = { value: waterLength * 2.8 };
      shader.vertexShader = `varying vec2 vPoolUv;
${shader.vertexShader}`.replace(
        "#include <uv_vertex>", `#include <uv_vertex>
vPoolUv = uv;`,
      );
      shader.fragmentShader = `
        varying vec2 vPoolUv;
        uniform float poolTime;
        uniform float poolRippleLength;
        ${shader.fragmentShader}
      `.replace("#include <map_fragment>", `
        #include <map_fragment>
        vec2 ripple = vPoolUv * vec2(poolRippleLength, 32.0);
        float px = ripple.x + 0.85 * sin(ripple.y * 0.91 + poolTime * 0.78);
        float py = ripple.y + 0.72 * sin(ripple.x * 0.61 - poolTime * 0.64);
        float crests = abs(sin(px + poolTime * 0.67) + sin(py - poolTime * 0.52));
        float glint = 1.0 - smoothstep(0.03, 0.25, crests);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.67, 0.92, 0.98), glint * 0.24);
      `);
    };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(waterLength, waterWidth), waterMaterial);
    water.rotation.x = -Math.PI / 2;
    scene.add(water);
    const ropePositions = [-waterWidth / 2 + 0.15, waterWidth / 2 - 0.15];
    const floatCount = distance * 2 + 1;
    const floats = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.098, 10, 8),
      new THREE.MeshStandardMaterial({ color: "#ffffff" }),
      floatCount * ropePositions.length,
    );
    const floatPosition = new THREE.Matrix4();
    ropePositions.forEach((z, lane) => {
      const rope = mesh(new THREE.CylinderGeometry(0.035, 0.035, distance, 8), "#ffffff");
      rope.rotation.z = Math.PI / 2;
      rope.position.set(0, 0.06, z);
      for (let index = 0; index < floatCount; index++) {
        const instance = lane * floatCount + index;
        floats.setMatrixAt(instance, floatPosition.makeTranslation(startX + index / 2, 0.06, z));
        floats.setColorAt(instance, new THREE.Color(index < 5 || index > floatCount - 6
          ? "#ec8567" : index % 2 === 0 ? "#f5fdff" : "#205c85"));
      }
    });
    scene.add(floats);
    for (const z of [-laneSpacing, laneSpacing]) {
      box(startX - 1.7, -0.07, z, 0.65, 0.27, 1.05, "#c2d2d3");
      box(startX - 1.7, 0.085, z, 0.8, 0.06, 1.2, "#17688b");
    }
    const ripples = Array.from({ length: distance / 2 + 1 }, (_, i) => {
      const line = mesh(new THREE.PlaneGeometry(0.5 + i % 4 * 0.3, 0.025), "#b4ecf7");
      line.rotation.x = -Math.PI / 2;
      line.position.set(startX + i * 2, 0.012, Math.sin(i * 9.6) * 4.6);
      return line;
    });

    const swimmers = ["#ccea82", "#2d70c8"].map((color, index) => {
      const body = new THREE.Group();
      scene.add(body);
      body.rotation.z = Math.PI / 2;
      body.position.set(startX, 0.06, index === 0 ? -laneSpacing : laneSpacing);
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
      // Leave time for hand inference while keeping the pool animation responsive.
      if (cameraInUse.current && now - previous < 41) return;
      const pixelRatio = cameraInUse.current ? cameraPixelRatio : fullPixelRatio;
      if (renderer.getPixelRatio() !== pixelRatio) {
        renderer.setPixelRatio(pixelRatio);
        resize();
      }
      const delta = Math.min(0.08, Math.max(0, (now - previous) / 1000));
      previous = now;
      waterTime.value = now * 0.001;
      swimmers.forEach((swimmer, index) => {
        const racer = target.current[index];
        const count = racer.strokes;
        if (count < swimmer.count) {
          swimmer.phase = 0;
          swimmer.distance = 0;
        }
        swimmer.count = count;
        swimmer.distance = THREE.MathUtils.damp(swimmer.distance, racer.meters, 5, delta);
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
      // Frame both swimmers while they are close and follow the leader when the field spreads out.
      const spread = leadingX - trailingX;
      if (target.current.every((racer) => racer.strokes === 0)) followX = startX;
      const followTarget = Math.max(trailingX + Math.min(3, spread * 0.25), leadingX - 7);
      followX = THREE.MathUtils.damp(followX, followTarget, 7, delta);
      camera.position.set(followX - 6.9, 3.7 + Math.min(12, spread) * 0.035, 0);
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
      scene.traverse((object) => {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          object.material.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [distance]);

  return <div ref={host} className="swim-scene" role="img" aria-label="從兩位游泳選手後方往前看的三泳道 3D 泳池">
    {unavailable && <p>此裝置無法顯示三泳道 3D 泳池，仍可依下方進度比賽。</p>}
  </div>;
}
