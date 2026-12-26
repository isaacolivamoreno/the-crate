import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { artworkSources } from "./artwork.js";
import { createCrateModel } from "./crateModel.js";

function placeholder(record) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  context.fillStyle = record.color || "#343530";
  context.fillRect(0, 0, 256, 256);
  context.fillStyle = "#ede4d1";
  context.font = "bold 29px Georgia";
  context.fillText(record.title, 18, 43, 220);
  context.font = "13px sans-serif";
  context.fillText(record.artist || "The Crate", 18, 64, 220);
  context.strokeStyle = "#ede4d170";
  for (let radius = 22; radius < 93; radius += 5) {
    context.beginPath();
    context.arc(145, 150, radius, 0, Math.PI * 2);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function backdrop(scene) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({
    color: 0xa77c4c, roughness: 0.83,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(10, 4), new THREE.MeshStandardMaterial({
    color: 0xa29684, roughness: 1,
  }));
  wall.position.set(0, 2, -0.58);
  wall.receiveShadow = true;
  scene.add(wall);
}

export default function CrateScene({ records, active, motion, draw, select }) {
  const container = useRef(null);
  const data = useRef(records);
  const selection = useRef(select);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const element = container.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
    } catch {
      setUnavailable(true);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute("aria-hidden", "true");
    element.append(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.06, 16);
    const crate = createCrateModel(THREE);
    scene.add(crate.group, new THREE.HemisphereLight(0xffe9d0, 0x695b4f, 1.9));
    backdrop(scene);
    const lamp = new THREE.DirectionalLight(0xffeddb, 2.4);
    lamp.position.set(-0.66, 1.3, 0.89);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    Object.assign(lamp.shadow.camera, { left: -0.54, right: 0.54, top: 0.54, bottom: -0.54, near: 0.1, far: 3 });
    lamp.shadow.normalBias = 0.0015;
    scene.add(lamp);
    scene.background = new THREE.Color(0xa29684);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const loader = new THREE.TextureLoader();
    const raycaster = new THREE.Raycaster();
    const sleeves = crate.records;
    let disposed = false;
    let frame = 0;
    let last = 0;
    let animateUntil = 0;
    let visibleRecords;
    let first = 0;
    let previousActive = -1;

    function redraw() {
      animateUntil = performance.now() + (reduced.matches ? 0 : 340);
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(render);
      }
    }

    function assign(index) {
      const sleeve = sleeves[index];
      const record = data.current[first + index];
      const face = sleeve.children[0].material[4];
      if (record === sleeve.userData.record) return;
      sleeve.userData.record = record;
      sleeve.userData.vinylIndex = record ? first + index : -1;
      sleeve.userData.requested = false;
      face.map?.dispose();
      face.map = null;
      face.color.setHex(sleeve.userData.baseColor);
      face.needsUpdate = true;
    }

    async function paint(index) {
      const sleeve = sleeves[index];
      const record = sleeve.userData.record;
      if (!record || sleeve.userData.requested) return;
      sleeve.userData.requested = true;
      const face = sleeve.children[0].material[4];
      face.map ||= placeholder(record);
      face.color.set(0xffffff);
      face.needsUpdate = true;

      for (const url of artworkSources(record)) {
        let cover;
        try {
          cover = await loader.loadAsync(url);
        } catch {
          continue;
        }
        if (disposed || sleeve.userData.record !== record) {
          cover.dispose();
          return;
        }
        cover.colorSpace = THREE.SRGBColorSpace;
        cover.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
        face.map.dispose();
        face.map = cover;
        face.needsUpdate = true;
        redraw();
        return;
      }
      if (!disposed && sleeve.userData.record === record) sleeve.userData.requested = false;
    }

    function render(time) {
      const dt = (time - last) / 1000;
      last = time;
      const records = data.current;
      const current = Math.round(motion.current.cursor);
      const end = first + sleeves.length;
      const remap = records !== visibleRecords || current < first || current >= end - 3 && end < records.length;
      if (remap) {
        visibleRecords = records;
        first = Math.max(0, Math.min(current - Math.floor(sleeves.length / 3), records.length - sleeves.length));
        sleeves.forEach((sleeve, index) => {
          assign(index);
          sleeve.visible = index < Math.max(9, records.length - first);
        });
      }

      if (remap || previousActive !== current) {
        previousActive = current;
        // Give the raised sleeve priority, then prefetch enough to cover the next flips.
        for (const shift of [0, 1, -1, 2, -2, 3, -3, 4]) {
          const index = current - first + shift;
          if (sleeves[index]?.userData.record) void paint(index);
        }
      }
      crate.animateCrate(dt, records.length ? motion.current.cursor - first : -1, reduced.matches);
      renderer.render(scene, camera);
      frame = time < animateUntil ? requestAnimationFrame(render) : 0;
    }

    function resize() {
      const { clientWidth: width, clientHeight: height } = element;
      if (!width || !height) return;
      camera.aspect = width / height;
      const setback = 1.13 * Math.max(1, 0.99 / camera.aspect);
      camera.position.set(0.135 * setback, 0.59 * setback, 0.91 * setback);
      camera.lookAt(0, 0.235, 0);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      redraw();
    }

    function pick(event) {
      if (performance.now() < motion.current.ignoreClickUntil) return;
      const box = element.getBoundingClientRect();
      raycaster.setFromCamera({
        x: (event.clientX - box.left) * 2 / box.width - 1,
        y: 1 - (event.clientY - box.top) * 2 / box.height,
      }, camera);
      const hit = raycaster.intersectObjects(sleeves.filter(sleeve => sleeve.userData.vinylIndex >= 0))[0];
      if (hit) selection.current(hit.object.parent.userData.vinylIndex);
    }

    draw.current = redraw;
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    element.addEventListener("click", pick);
    resize();

    return () => {
      disposed = true;
      draw.current = null;
      observer.disconnect();
      element.removeEventListener("click", pick);
      cancelAnimationFrame(frame);
      const materials = new Set();
      scene.traverse(object => {
        object.geometry?.dispose();
        if (object.material) [].concat(object.material).forEach(material => materials.add(material));
      });
      for (const material of materials) {
        material.map?.dispose();
        material.bumpMap?.dispose();
        material.dispose();
      }
      lamp.shadow.map?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [draw, motion]);

  useEffect(() => {
    data.current = records;
    selection.current = select;
    draw.current?.();
  }, [records, select, draw]);

  const record = records[active];
  return <div className="crate-canvas" ref={container} aria-hidden="true">
    {unavailable && <div className="flat-crate"><div className="flat-sleeve">
      {record?.cover ? <img src={artworkSources(record)[0]} alt="" /> : <span>{record?.title || "The Crate"}</span>}
    </div><div className="flat-box">THE CRATE</div></div>}
  </div>;
}
