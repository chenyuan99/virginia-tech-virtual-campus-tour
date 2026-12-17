"""Packed surface codes used by both WebGL and the software renderer."""

import numpy as np


def exposure(material, normal, roof, wood):
    # 0 stays clear, 1 is lawn, 2 is roof. Higher codes describe how much
    # of each upward-facing leaf or branch can hold snow.
    result = np.zeros(len(material), dtype="u1")
    result[(material >= 1) & (material <= 3)] = 1
    result[roof & (np.abs(normal) > 0.34)] = 2
    canopy = np.isin(material, (4, 6)) | (material >= 10) | wood
    tops = canopy & (normal > 0.04)
    result[tops] = 3 + np.rint(252 * np.sqrt(normal[tops])).clip(0, 252).astype("u1")
    return result
