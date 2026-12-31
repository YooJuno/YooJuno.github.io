"""Point-to-point ICP in two and three dimensions on Argoverse 2 Sensor.

Usage: python icp.py path/to/04994d08-156c-3018-9717-ba0e29be8153
Dependencies: numpy, scipy, pyarrow. Input: original AV2 validation log.
Transform direction: moving scan to reference. Vehicle poses are used only for evaluation.
"""
import sys
from pathlib import Path

import numpy as np
from pyarrow.feather import read_table
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation


def translation(row):
    return np.array([row[key] for key in ("tx_m", "ty_m", "tz_m")])


def cloud(path, origin):
    scan = read_table(path, columns=["x", "y", "z"])
    # Keep the vehicle axes (forward, left, up), move the origin to the upper LiDAR.
    xyz = np.column_stack([col.to_numpy() for col in scan.columns])
    xyz = (xyz - origin).astype(np.float32).astype(float)
    r = np.linalg.norm(xyz[:, :2], axis=1)
    return xyz[(r > 3) & (r < 35) & (xyz[:, 2] > -1.25) & (xyz[:, 2] < 3)]


def voxel(points, size=.2):
    cells = np.floor(points / size).astype(np.int32)
    keys = np.ascontiguousarray(cells).view(np.dtype((np.void, 4 * cells.shape[1])))
    return points[np.unique(keys, return_index=True)[1]]


def apply(points, pose):
    return points @ pose[:-1, :-1].T + pose[:-1, -1]


def fit(p, q):
    a, b = p.mean(axis=0), q.mean(axis=0)
    u, _, vt = np.linalg.svd((p - a).T @ (q - b))
    if np.linalg.det(vt.T @ u.T) < 0:
        vt[-1] *= -1
    step = np.eye(p.shape[1] + 1)
    step[:-1, :-1] = vt.T @ u.T
    step[:-1, -1] = b - step[:-1, :-1] @ a
    return step


def icp(moving, fixed, initial=None, gate=1.5, iterations=60):
    pose = np.eye(moving.shape[1] + 1) if initial is None else initial.copy()
    tree = cKDTree(fixed)
    history = []
    for i in range(iterations + 1):
        p = apply(moving, pose)
        distances, index = tree.query(p, distance_upper_bound=gate)
        keep = np.isfinite(distances)
        if keep.sum() < 6:
            raise ValueError("Too few correspondences")
        history.append((pose.copy(), float(np.sqrt(np.mean(distances[keep]**2))), int(keep.sum())))
        if i == iterations:
            break
        step = fit(p[keep], fixed[index[keep]])
        if np.linalg.norm(step - np.eye(len(step))) < 1e-5:
            break
        pose = step @ pose
    return history


def build_map(clouds):
    poses = [np.eye(4)]
    local = voxel(clouds[0])
    for xyz in clouds[1:]:
        guess = poses[-1]
        if len(poses) >= 2:
            guess = poses[-1] @ np.linalg.inv(poses[-2]) @ poses[-1]
        pose = icp(voxel(xyz), local, guess)[-1][0]
        poses.append(pose)
        local = voxel(np.vstack((local, apply(xyz, pose))))
        local = local[np.linalg.norm(local[:, :2] - pose[:2, 3], axis=1) < 35]
    return np.array(poses)


def describe(pose):
    yaw = np.degrees(np.arctan2(pose[1, 0], pose[0, 0]))
    return np.r_[pose[:-1, -1], yaw].round(4)


def reference_poses(root, paths, origin):
    poses = read_table(root / "city_SE3_egovehicle.feather").to_pylist()
    lookup = {row["timestamp_ns"]: row for row in poses}
    world = []
    for path in paths:
        row = lookup[int(path.stem)]
        q = [row[k] for k in ("qx", "qy", "qz", "qw")]
        pose = np.eye(4)
        pose[:3, :3] = Rotation.from_quat(q).as_matrix()
        pose[:3, 3] = translation(row) + pose[:3, :3] @ origin
        world.append(pose)
    return np.linalg.inv(world[0]) @ np.array(world)


def main(root):
    calibration = read_table(root / "calibration/egovehicle_SE3_sensor.feather").to_pylist()
    origin = translation(next(row for row in calibration if row["sensor_name"] == "up_lidar"))
    paths = sorted((root / "sensors/lidar").glob("*.feather"), key=lambda p: int(p.stem))[:31]
    if len(paths) < 31 or int(paths[0].stem) != 315971486059794000:
        raise ValueError("Expected the first 31 sweeps of AV2 log 04994d08-156c-3018-9717-ba0e29be8153")
    clouds = [cloud(path, origin) for path in paths]
    local = build_map(clouds)
    reference = reference_poses(root, paths, origin)
    print("Translations in metres, yaw in degrees. Frame indices start at zero.")
    for j in (1, 4, 10):
        dt = (int(paths[j].stem) - int(paths[0].stem)) / 1e9
        print(f"Frame {j}, dt={dt:.6f} s")
        for d in (2, 3):
            fixed = voxel(clouds[0][:, :d])
            moving = voxel(clouds[j][:, :d])
            h = icp(moving, fixed)
            pose, rmse, n = h[-1]
            print(f"  {d}D", describe(pose), f"updates={len(h)-1}, pairs={n}, RMSE={rmse:.4f}")
        print("  Local map", describe(local[j]))
        print("  Reference", describe(reference[j]))
    print("3 s endpoint error (m)", np.linalg.norm((local[-1] - reference[-1])[:3, 3]))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
