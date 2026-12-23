"""Split-face dolomite for the Drillfield. Build the courses once, offline."""

import math
from random import Random

from architecture import face

# Muted buff, cool gray, iron pink, umber and charcoal, in baked daylight.
# https://www.vt.edu/about/traditions/hokie-stone.html
STONE = (
    (174, 156, 136),
    (160, 145, 131),
    (184, 168, 146),
    (149, 136, 125),
    (140, 139, 137),
    (123, 121, 122),
    (161, 157, 150),
    (173, 142, 133),
    (147, 115, 103),
    (129, 110, 99),
    (97, 92, 90),
)


def tint(color, factor):
    return tuple(round(k * factor) for k in color)


def wall(a, b, low, high, *, shade=1, relief=False):
    """Face the right side of segment a-b. Keep the existing stone wall as mortar."""
    length = math.dist(a, b)
    dx, dy = (b[0] - a[0]) / length, (b[1] - a[1]) / length
    rng = Random(f"{a}/{b}/{low}")

    def point(u, z, offset):
        return (a[0] + dx * u + dy * offset, a[1] + dy * u - dx * offset, z)

    # Some blocks span both courses, others split at a variable bed joint.
    # The gaps must survive quantization to 1/64 metre in campus.bin.
    z = low
    while z < high:
        top = min(high, z + rng.uniform(0.68, 1.04))
        if high - top < 0.34:
            top = high
        joint = z + (top - z) * rng.uniform(0.38, 0.62)
        u = 0
        while u < length:
            end = min(length, u + rng.uniform(1.15, 2.65))
            if length - end < 0.62:
                end = length
            split = end - u > 1.32 and rng.random() < 0.76
            rows = [(z, joint), (joint, top)] if split else [(z, top)]
            for lo, hi in rows:
                left = u
                while left < end:
                    right = min(end, left + rng.uniform(0.62, 1.36)) if split else end
                    if end - right < 0.52:
                        right = end
                    color = tint(rng.choice(STONE), shade * rng.uniform(0.96, 1.04))
                    depth = rng.choice((0.047, 0.0625, 0.078)) if relief else 0.03125
                    skew = rng.uniform(-0.024, 0.024)
                    p = point(left + 0.022, lo + 0.022, depth)
                    q = point(right - 0.022, lo + 0.022, depth)
                    r = point(right - 0.022, hi - 0.022 + skew, depth)
                    s = point(left + 0.022, hi - 0.022 - skew, depth)
                    face(p, q, r, s, color, light=1 if relief else 0)
                    if relief:
                        face(
                            s,
                            r,
                            point(right - 0.022, hi, 0.016),
                            point(left + 0.022, hi, 0.016),
                            tint(color, 1.19),
                            light=1,
                        )
                    left = right
            u = end
        z = top
