"""Read the local mesh archive without pickle or Blender dependencies."""

import numpy as np


def meshes():
    with np.load("webmesh.npz", allow_pickle=False) as data:
        for i in range(len(data.files) // 4):
            pos, colors, materials, kind = (data[f"{i}_{k}"] for k in range(4))
            yield pos, colors, materials, kind.item()
