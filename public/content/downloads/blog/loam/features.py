"""Illustrate A-LOAM's sharp and flat feature selection on a KITTI Raw HDL-64 scan.
Python/NumPy example, following the scanline rules of scanRegistration.cpp at
https://github.com/HKUST-Aerial-Robotics/A-LOAM/tree/e51f88c12b483ce42dfa219783712c7234dc8c08
Usage: python features.py 2011_09_26_drive_0005_sync/velodyne_points/data/0000000015.bin
"""
from pathlib import Path
import sys
import numpy as np


def features(path):
    xyz = np.fromfile(path, "<f4").reshape(-1, 4)[:, :3].astype(float)
    angle = np.degrees(np.arctan2(xyz[:, 2], np.linalg.norm(xyz[:, :2], axis=1)))
    rings = np.where(angle >= -8.83, (2-angle)*3 + .5, 32 + (-8.83-angle)*2 + .5).astype(int)
    keep = (angle <= 2) & (angle >= -24.33) & (np.linalg.norm(xyz, axis=1) >= .1)
    edges, planes = [], []
    for ring in range(51):
        pts = xyz[keep & (rings == ring)]
        if len(pts) < 17:
            continue
        neighbors = np.lib.stride_tricks.sliding_window_view(pts, 11, axis=0)
        differences = neighbors.sum(axis=2) - 11 * pts[5:-5]
        score = np.zeros(len(pts))
        score[5:-5] = (differences**2).sum(1)
        used = np.zeros(len(pts), bool)
        breaks = (np.diff(pts, axis=0)**2).sum(1) > .05
        cuts = 5 + (len(pts)-11) * np.arange(7) // 6
        for start, stop in zip(cuts, cuts[1:]):
            order = np.argsort(score[start:stop], kind="stable") + start
            # Retain the two strongest edges and four flattest points.
            # Suppress neighbors of up to twenty edge candidates per sector.
            for edge in (True, False):
                n = 0
                for i in (order[::-1] if edge else order):
                    if (score[i] <= .1 if edge else score[i] >= .1):
                        break
                    if used[i]:
                        continue
                    n += 1
                    if edge and n <= 2:
                        edges.append(pts[i])
                    if not edge:
                        planes.append(pts[i])
                        if n == 4:
                            break
                    used[i] = True
                    for direction in (-1, 1):
                        k = i
                        for _ in range(5):
                            if breaks[min(k, k + direction)]:
                                break
                            k += direction
                            used[k] = True
                    if edge and n == 20:
                        break
    return xyz, np.array(edges), np.array(planes)


if __name__ == "__main__":
    print("Raw, sharp, flat:", *(len(x) for x in features(Path(sys.argv[1]))))
