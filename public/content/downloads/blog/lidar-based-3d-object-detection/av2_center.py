"""Run CenterPoint tiny v4.1 on the first scan of AV2 04994d08-156c-3018-9717-ba0e29be8153.
Usage: PYTHONPATH=/path/to/lidar_studio/python python av2_center.py LOG_DIR MODEL_DIR
Requires lidar_studio bdd4498, its CenterPoint tiny v4.1 weights, ONNX, NumPy, SciPy, matplotlib,
pandas, pyarrow and ONNX Runtime. Input is the original Sensor log, no cameras.
"""
import argparse
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon
from matplotlib.lines import Line2D
import numpy as np
from pyarrow.feather import read_table
from scipy.spatial.transform import Rotation
from lidar_detection.adapters.centerpoint import CenterPoint, pillarize, decode

parser = argparse.ArgumentParser()
parser.add_argument("log", type=Path)
parser.add_argument("weights", type=Path)
args = parser.parse_args()
ts = 315971486059794000
track = "35500404-b06e-40ec-9e06-8aca90a1f996"
xyz = read_table(args.log / "sensors/lidar" / f"{ts}.feather", columns=["x", "y", "z"]).to_pandas().to_numpy(dtype=np.float32)
# This log only. Match the importer’s LiDAR origin, then apply the detector mount height.
sensor_origin = np.array([1.35018, 0, 1.64042])
points = np.ascontiguousarray(xyz - sensor_origin, dtype=np.float32)
points[:, 2] += sensor_origin[2]
detector = CenterPoint(args.weights, provider="cpu", cpu_threads=3, warmup=False)
features, indices, stats = pillarize(points, "tiny")
values = detector.session.run(None, {"vfe/input_features": features, "voxel_indices": indices})
outputs = dict(zip(detector.output_names, values))
boxes = decode(outputs, 0.35)
boxes[:, 0] += sensor_origin[0]
print("Raw points, pillars, post-NMS boxes:", len(points), len(indices), len(boxes))

# Only now load labels for inspection. Match the nearest car in XY.
gt = read_table(args.log / "annotations.feather").to_pandas()
row = gt[(gt.timestamp_ns == ts) & (gt.track_uuid == track)].iloc[0]
center = np.array([row.tx_m, row.ty_m, row.tz_m])
size = np.array([row.length_m, row.width_m, row.height_m])
rotation = Rotation.from_quat([row.qx, row.qy, row.qz, row.qw]).as_matrix()
inside = xyz[np.all(np.abs((xyz-center) @ rotation) <= size/2, axis=1)]
mean = inside.astype(float).mean(axis=0)
cars = boxes[boxes[:, 8] == 0]
pred = cars[np.argmin(np.linalg.norm(cars[:, :2]-center[:2], axis=1))]
print("GT center, size:", center, size)
print("Points in GT, mean:", len(inside), mean)
print("Prediction (x y z l w h yaw score class):", pred)
for name, xy in [("mean", mean[:2]), ("pred", pred[:2])]:
    print(name, "XY distance to GT:", np.linalg.norm(xy-center[:2]))

step = detector.spec.voxel[0]*detector.spec.downsample
origin = np.array(detector.spec.minimum[:2]) + sensor_origin[:2]
target = (center[:2] - origin) / step
logits = outputs["head/heatmap"][0, 0]
scores = 1 / (1 + np.exp(-np.clip(logits, -80, 80)))
ys, xs = np.nonzero(np.isclose(scores, pred[7], atol=1e-6))
xy = origin + step * (np.column_stack([xs, ys]) + outputs["head/reg"][0, :2, ys, xs])
k = np.argmin(np.linalg.norm(xy - pred[:2], axis=1))
j, i = ys[k], xs[k]
reg = outputs["head/reg"][0, :2, j, i]
assert np.allclose(origin + step * (np.array([i,j]) + reg), pred[:2], atol=1e-4)
print("BEV GT coordinate:", target, "cell:", (i, j), "offset:", reg, "score:", scores[j,i])

def outline(c, dims, rot):
    corners = np.array([[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]]) * dims/2
    return (corners @ rot.T + c)[:, :2]

gt_box = outline(center, size, rotation)
pred_box = outline(pred[:3], pred[3:6], Rotation.from_euler("z", pred[6]).as_matrix())
ink, blue, orange = "#132941", "#0565bc", "#bb3c10"
plt.rcParams.update({"font.size": 12, "axes.edgecolor": "#a6b3bf", "axes.labelcolor": ink, "text.color": ink,
                     "xtick.color": "#465971", "ytick.color": "#465971", "axes.linewidth": .65})
fig, ax = plt.subplots(figsize=(8, 4.9), layout="constrained")
ax.set_aspect("equal")
ax.set(xlim=(34,41), ylim=(2.25,6), xlabel="Ego X (m)", ylabel="Ego Y (m)")
ax.set_axisbelow(True)
ax.grid(color="#dce4e9", lw=.6)
ax.scatter(*inside[:, :2].T, s=7, lw=0, alpha=.7, color=ink)
ax.add_patch(Polygon(gt_box, fill=False, edgecolor=blue, lw=2))
ax.scatter(*mean[:2], color=orange, marker="D", s=65, edgecolor="white", zorder=4)
ax.scatter(*center[:2], color=blue, marker="+", linewidths=2.5, s=180, zorder=4)
ax.annotate("", center[:2], mean[:2], arrowprops=dict(arrowstyle="<->", lw=1.3, color=ink,shrinkA=8,shrinkB=8))
ax.text((mean[0]+center[0])/2, center[1]+.68, f"{np.linalg.norm(mean[:2]-center[:2]):.2f} m",ha="center")
ax.legend(handles=[Line2D([],[],color=c,marker=m,ls="none",ms=9,label=t)
                   for m,c,t in [(".",ink,f"LiDAR ({len(inside)})"),("D",orange,"Point mean"),("+",blue,"GT center")]],
          loc="lower center", bbox_to_anchor=(.5,1), ncol=3, frameon=False)
fig.savefig("returns.png", dpi=190)
plt.close(fig)

fig, ax = plt.subplots(figsize=(8, 5.2), layout="constrained")
sx, sy = origin
im = ax.imshow(scores, origin="lower", extent=(sx,sx+step*scores.shape[1],sy,sy+step*scores.shape[0]),
               interpolation="nearest",cmap="YlOrRd",vmin=0,vmax=1)
ax.set(xlim=(34,41),ylim=(2.25,6),xlabel="Ego X (m)",ylabel="Ego Y (m)")
ax.add_patch(Polygon(gt_box,fill=False,edgecolor=blue,lw=1.8,label="Ground truth"))
ax.add_patch(Polygon(pred_box,fill=False,edgecolor=ink,lw=2.1,ls="--",label="CenterPoint tiny"))
ax.scatter(*pred[:2],marker="x",lw=2,s=85,color=ink,zorder=4)
ax.annotate(f"Car   {pred[7]:.2f}",pred[:2],(38.25,5.53),ha="center",va="center",
            arrowprops=dict(arrowstyle="-",color=ink,shrinkB=8))
ax.legend(loc="lower center", bbox_to_anchor=(.5,1),ncol=2,frameon=False)
fig.colorbar(im,ax=ax,shrink=.73,label="Car score")
fig.savefig("heatmap.png",dpi=190)
