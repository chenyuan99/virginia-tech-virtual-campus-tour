// This is the preview's World implementation. The normal tour never loads Unity.
const World = (() => {
  const state = new Float32Array(16 + 22 * 4);
  const frame = { state, guests: null, version: 0 };
  let instance;

  async function load(canvas) {
    const response = await fetch("walls.json");
    if (!response.ok) throw Error("Could not load campus walls");
    const { floor, can, projection } = navigation(await response.json());
    window.vtUnityFrame = frame;
    if (!instance) {
      instance = await createUnityInstance(canvas, {
        dataUrl: "Build/Campus.data",
        frameworkUrl: "Build/Campus.framework.js",
        codeUrl: "Build/Campus.wasm",
        companyName: "VT Tour",
        productName: "Campus",
        productVersion: "1",
        matchWebGLToCanvasSize: false,
        webglContextAttributes: { alpha: true, premultipliedAlpha: false },
      });
    }
    function draw(view, light, visitors) {
      const { f, aspect } = projection(view, canvas.width, canvas.height);
      const { season, snow } = light;
      state.set([
        view.x,
        view.z,
        view.y,
        view.yaw,
        view.pitch,
        f * aspect,
        light.night,
        light.amber,
        light.on,
        light.overcast,
        light.mist,
        light.storm,
        snow.ground,
        snow.trees,
        snow.roofs,
        season.leafLoss,
      ]);
      for (let i = 0; i < 22; i++) {
        const color = season.palette[i],
          p = 16 + i * 4;
        const hidden = i === 5 ? !season.litter : season.bare.has(i);
        for (let j = 0; j < 3; j++) state[p + j] = color ? color[j] / 255 : 0;
        state[p + 3] = hidden ? -1 : color ? season.fade[i] || 0 : 1;
      }
      frame.guests = visitors?.length
        ? Walkers.mesh(visitors, view, floor)
        : null;
      frame.version++;
    }
    return { floor, can, draw, gl: true };
  }
  return { load };
})();
