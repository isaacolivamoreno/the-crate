import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

function canvasTexture(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function birchTexture() {
  return canvasTexture(512, 128, ctx => {
    ctx.fillStyle = "#b88955";
    ctx.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 950; i++) {
      const x = (i * 127) % 512;
      const y = (i * 29.23) % 128;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(254,216,150,.22)" : "rgba(85,44,20,.12)";
      ctx.lineWidth = i % 7 === 0 ? 1.8 : 0.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + 45, y + 1.7, x + 67, y - 2, x + 115 + (i % 82), y);
      ctx.stroke();
    }
  });
}

function wrapTitle(ctx, title, x, y) {
  const words = title.split(" ");
  let line = "";
  let lineCount = 0;
  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (line && ctx.measureText(next).width > 420 && lineCount < 3) {
      ctx.fillText(line, x, y, 420);
      y += 57;
      line = word;
      lineCount++;
    } else {
      line = next;
    }
  }
  ctx.fillText(line, x, y, 420);
}

function sleeveTexture(record) {
  return canvasTexture(512, 512, ctx => {
    ctx.fillStyle = "#e4d4b6";
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = record.color || "#485849";
    ctx.fillRect(22, 22, 468, 468);
    ctx.strokeStyle = "#e4d4b6";
    ctx.lineWidth = 1.6;
    for (let radius = 50; radius <= 186; radius += 7) {
      ctx.beginPath();
      ctx.arc(302, 323, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = record.color || "#485849";
    ctx.fillRect(35, 48, 430, 190);
    ctx.fillStyle = "#f7ebd4";
    ctx.font = "24px monospace";
    ctx.fillText((record.artist || "Crate Room").toUpperCase(), 46, 68, 415);
    ctx.font = "bold 57px Georgia";
    wrapTitle(ctx, record.title, 44, 136);
    ctx.font = "17px monospace";
    ctx.fillText(record.catno || "COLLECTION", 46, 467);
  });
}

function buildCrate(scene) {
  const wood = new THREE.MeshStandardMaterial({ map: birchTexture(), roughness: 0.82 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x9d673c, roughness: 0.87 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x755339, roughness: 0.9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x645442, roughness: 0.45, metalness: 0.56 });
  function box(width, height, depth, x, y, z, material = wood) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  box(0.356, 0.016, 0.362, 0, 0.025, 0, dark);
  for (const side of [-1, 1]) {
    box(0.045, 0.018, 0.355, side * 0.134, 0.011, 0, edge);
    for (const y of [0.051, 0.108, 0.165]) {
      box(0.357, 0.048, 0.015, 0, y, side * 0.177);
      box(0.015, 0.048, 0.357, side * 0.177, y, 0);
    }
    for (const end of [-1, 1]) {
      box(0.024, 0.177, 0.025, side * 0.161, 0.102, end * 0.163, edge);
      for (const y of [0.055, 0.11, 0.168]) {
        box(0.008, 0.008, 0.002, side * 0.158, y, end * 0.185, metal);
      }
    }
  }
  const stamp = canvasTexture(512, 128, ctx => {
    ctx.clearRect(0, 0, 512, 128);
    ctx.strokeStyle = "#442a17";
    ctx.lineWidth = 4;
    ctx.strokeRect(29, 19, 454, 90);
    ctx.fillStyle = "#442a17";
    ctx.font = "bold 50px monospace";
    ctx.textAlign = "center";
    ctx.fillText("CRATE ROOM", 256, 81);
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.141, 0.035),
    new THREE.MeshBasicMaterial({ map: stamp, transparent: true, depthWrite: false }));
  plate.position.set(0, 0.108, 0.185);
  scene.add(plate);
}

function buildSleeves(scene) {
  const sleeves = [];
  for (let i = 0; i < 10; i++) {
    const jacket = new THREE.MeshStandardMaterial({
      color: [0xc9b996, 0x545b41, 0xb49765, 0x7d4940, 0x383d35][i % 5],
      roughness: 0.86,
    });
    const face = new THREE.MeshStandardMaterial({ roughness: 0.75, color: 0xffffff });
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.316, 0.316, 0.005),
      [jacket, jacket, jacket, jacket, face, jacket]);
    sleeve.castShadow = true;
    sleeve.receiveShadow = true;
    sleeve.position.set((i % 3 - 1) * 0.002, 0.182, 0.143 - i * 0.03);
    sleeve.rotation.set(-0.2, 0, (i % 3 - 1) * 0.012);
    scene.add(sleeve);
    sleeves.push({ mesh: sleeve, face, jacket, record: null });
  }
  return sleeves;
}

export default function CrateScene({ records, active }) {
  const container = useRef(null);
  const sceneState = useRef(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const element = container.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    } catch {
      setUnavailable(true);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.29;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    element.append(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 8);
    scene.add(new THREE.HemisphereLight(0xffead8, 0x746452, 2.0));
    const key = new THREE.DirectionalLight(0xffe1ba, 2.5);
    key.position.set(-0.65, 1.0, 0.68);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -0.48, right: 0.48, top: 0.48, bottom: -0.48, near: 0.1, far: 3 });
    key.shadow.normalBias = 0.003;
    scene.add(key);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({ opacity: 0.42 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    buildCrate(scene);
    const sleeves = buildSleeves(scene);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const coverLoader = new THREE.TextureLoader();
    let disposed = false;
    let frame = 0;
    let target = 0;
    let cursor = 0;

    function render() {
      const distance = Math.abs(target - cursor);
      cursor = motion.matches || distance < 0.01 ? target : THREE.MathUtils.lerp(cursor, target, 0.19);
      sleeves.forEach(({ mesh }, index) => {
        const relative = index - cursor;
        const lift = Math.max(0, 1 - Math.abs(relative));
        mesh.position.y = 0.184 + lift * 0.133;
        mesh.rotation.x = -0.24 + lift * 0.18 + (relative < 0 ? 0.42 * (1 - lift) : 0);
      });
      renderer.render(scene, camera);
      frame = cursor === target ? 0 : requestAnimationFrame(render);
    }

    function redraw() {
      if (!frame) frame = requestAnimationFrame(render);
    }

    function resize() {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      const setback = Math.max(1, 1.04 / camera.aspect);
      camera.position.set(0.54 * setback, 0.54 * setback, 0.87 * setback);
      camera.lookAt(0, 0.218, 0);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      redraw();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();

    function update(records, active) {
      const start = Math.max(0, Math.min(active - 2, records.length - sleeves.length));
      target = Math.max(0, active - start);
      sleeves.forEach((slot, index) => {
        const record = records[start + index];
        slot.mesh.visible = Boolean(record) || index < 8;
        if (slot.record === record) return;
        slot.record = record;
        slot.face.map?.dispose();
        slot.face.map = record ? sleeveTexture(record) : null;
        slot.face.color.copy(record ? new THREE.Color(0xffffff) : slot.jacket.color);
        slot.face.needsUpdate = true;
        if (record?.cover) {
          coverLoader.load(record.cover, texture => {
            if (disposed || slot.record !== record) return texture.dispose();
            texture.colorSpace = THREE.SRGBColorSpace;
            slot.face.map?.dispose();
            slot.face.map = texture;
            slot.face.needsUpdate = true;
            redraw();
          }, undefined, () => {});
        }
      });
      redraw();
    }

    sceneState.current = update;
    return () => {
      disposed = true;
      sceneState.current = null;
      observer.disconnect();
      cancelAnimationFrame(frame);
      const materials = new Set();
      scene.traverse(object => {
        object.geometry?.dispose();
        if (object.material) [].concat(object.material).forEach(material => materials.add(material));
      });
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
      key.shadow.map?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => sceneState.current?.(records, active), [records, active]);

  return <div className="crate-canvas" ref={container} aria-hidden="true">
    {unavailable && <div className="flat-crate"><div className="flat-sleeve">
      {records[active]?.cover ? <img src={records[active].cover} alt="" /> : <span>{records[active]?.title || "Crate Room"}</span>}
    </div><div className="flat-box">CRATE ROOM</div></div>}
  </div>;
}
