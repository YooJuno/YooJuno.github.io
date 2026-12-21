---
title: "LiDAR–Camera Fusion"
slug: "lidar-camera-projection"
date: "2026-12-20"
createdAt: "2026-12-20T21:22:13+09:00"
category: "Perception"
tags:
  - LiDAR
  - Camera Calibration
  - Sensor Fusion
  - nuScenes
summary: "카메라·LiDAR 보정, 시간 동기화, 검출 매칭. nuScenes와 KITTI 실측 예제."
updated: "2026-12-21"
---

카메라가 본 보행자와 LiDAR가 찾은 3D 박스를 연결하려면 두 결과를 같은 좌표계에서 비교해야 한다. **LiDAR–Camera Projection**은 LiDAR의 3D 위치를 영상의 픽셀 좌표로 옮기는 계산이다. 이 투영으로 검출을 연결하고 점군에 카메라 색을 입힐 수 있다.

<figure class="post-figure">

![KITTI 도심에서 자전거가 지나가는 원본 사진과, 같은 프레임에 라이다 점을 거리별로 겹친 사진.](./kitti-city-projection.webp)

<figcaption>KITTI Raw 0005 · 프레임 15. 위는 왼쪽 컬러 영상, 아래는 같은 프레임의 LiDAR 투영이다. 주황색은 가까운 점, 청록색은 먼 점이다.</figcaption>
</figure>

<div id="핀홀-카메라-모델" class="post-heading-anchor" aria-hidden="true"></div>

## 카메라 투영

`R`과 `t`로 LiDAR 점을 카메라 좌표계로 옮긴다. 광학 좌표축은 오른쪽 +X, 아래 +Y, 앞쪽 +Z다. `Z`는 광축 방향 깊이다.

```text
P_camera = R × P_lidar + t
         = (X, Y, Z)
```

<figure class="post-figure post-figure--diagram">

![카메라 광학 중심에서 같은 방향으로 뻗은 광선 위의 두 점이 가상 영상면 한 곳에 투영된다.](./pinhole.svg)

<figcaption>같은 광선 위의 A와 B는 깊이가 달라도 같은 픽셀에 찍힌다.</figcaption>
</figure>

왜곡을 보정한 영상의 픽셀 위치는 아래 식으로 구한다. 왼쪽 위를 원점으로 가로는 `u`, 세로는 `v`다. [OpenCV 핀홀 카메라 모델](https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html)

```text
u = fx × X / Z + cx
v = fy × Y / Z + cy
```

`fx`, `fy`는 픽셀 단위 초점거리, `(cx, cy)`는 주점이다. 모두 내부 파라미터 행렬 `K`에 들어 있다. `fx = 1,000 px`에서 오른쪽으로 1 m 떨어진 점은 깊이 20 m에서 주점보다 50 px, 깊이 40 m에서 25 px 오른쪽에 찍힌다.

<div id="카메라와-lidar를-정합하는-순서" class="post-heading-anchor" aria-hidden="true"></div>

## 센서 정합

정차 데이터로 장착 변환을 구하고 주행 데이터로 시간 동기화를 검증한다.

<div id="1-카메라-내부-파라미터-구하기" class="post-heading-anchor" aria-hidden="true"></div>

### 1. 내부 보정

- 실제 해상도와 초점으로 체커보드를 촬영한다. 영상 중앙과 모서리를 채우고 거리와 기울기를 바꾼다.
- 칸 크기와 교차점으로 `K`와 왜곡 계수를 구한다. 일반 렌즈는 `calibrateCamera`, 어안은 어안 모델을 쓴다.
- 보정된 영상에는 해당 영상에 맞는 `K`를 적용한다. [OpenCV 카메라 보정](https://docs.opencv.org/4.x/dc/dbb/tutorial_py_calibration.html)

<div id="2-두-센서로-같은-타깃-찍기" class="post-heading-anchor" aria-hidden="true"></div>

### 2. 타깃 촬영

- 센서를 고정하고 정차한다. 양쪽에서 보이고 LiDAR 점이 충분히 찍히는 크기의 판을 쓴다.
- 판의 위치와 각도를 바꿔 사진과 점군을 쌍으로 저장한다. 일부 촬영분은 검증용으로 빼 둔다.

<div id="3-장착-변환-구하기" class="post-heading-anchor" aria-hidden="true"></div>

### 3. 외부 보정

- **점 대응.** LiDAR에서 원형 구멍 중심을 판의 평면과 구멍 가장자리로 추정한다. 영상에서는 판의 자세와 설계 치수로 같은 중심의 픽셀을 구한다. 여러 자세의 대응점에 `solvePnPRansac`을 적용하고 `solvePnPRefineLM`으로 다듬는다. [OpenCV PnP](https://docs.opencv.org/4.x/d5/d1f/calib3d_solvePnP.html)
- **평면·외곽선 대응.** 일반 체커보드를 쓸 때는 영상에서 구한 판의 자세에 LiDAR 평면과 외곽선을 맞춘다. 정면에서만 찍으면 판과 평행한 방향의 오차를 가려내기 어렵다. [평면과 외곽선을 이용한 보정](https://publications.ri.cmu.edu/automatic-extrinsic-calibration-of-a-camera-and-a-3d-lidar-using-line-and-plane-correspondences)
- **좌표·왜곡.** `R, t`는 LiDAR → 카메라 변환이다. 점 단위가 m이면 `t`도 m이다. 원본 영상에는 해당 렌즈 모델을, 보정 영상에는 보정된 `K`와 왜곡 0을 적용한다. 어안 영상의 PnP 대응점은 보정 영상 좌표로 옮긴다.

<div id="4-보정에-쓰지-않은-장면에서-확인하기" class="post-heading-anchor" aria-hidden="true"></div>

### 4. 재투영 검증

- 검증용 장면에 LiDAR 점을 투영한다. 대응점의 픽셀 오차를 재고, 평면 보정은 판까지의 거리와 테두리 오차를 본다.
- 화면 중앙·가장자리와 근거리·원거리를 나눠 중앙값과 95백분위수를 기록한다. 초점거리 1,000 px, 깊이 20 m에서 가로 5 px은 약 10 cm다.

<figure class="post-figure">

![넓은 교차로의 원본 사진과 교통섬 기둥, 붉은 차량, 먼 수목 위에 라이다 점을 겹친 결과.](./kitti-crossing-projection.webp)

<figcaption>KITTI Raw 0018 · 프레임 45. 데이터셋의 보정값으로 투영했다. 교통섬 기둥과 차량 뒷면에서 점과 사진의 경계를 비교할 수 있다.</figcaption>
</figure>

<div id="5-주행-녹화에서-시각-맞추기" class="post-heading-anchor" aria-hidden="true"></div>

### 5. 시간 동기화

- **기록.** 카메라 노출 시각과 LiDAR 측정 시각을 같은 시계 기준으로 저장한다.
- **주행 비교.** 기둥이나 건물 모서리에서 차량 움직임 보정 전후를 비교한다. 속도와 회전 방향도 바꿔 본다.
- **스캔 보정.** 한 스캔 안에서 구조물이 휘면 각 점의 측정 시각과 차량 자세로 보정한다.
- **Perception Studio.** `Driving → Calibration`에서 녹화와 카메라를 선택한다. `Show source calibration`은 원본 보정값, `Mount TF only`는 장착 변환만 적용한 결과를 보여 준다.

<figure class="post-figure">

![KITTI 주행 영상에서 시간 보정 전후를 비교할 오른쪽 건물과 기둥을 표시한 사진.](./kitti-timing-context.webp)

<figcaption>KITTI Raw 0005. LiDAR 프레임 30을 한 프레임 늦은 카메라 영상 31과 짝지어 113.8 ms 시차를 만들었다.</figcaption>
</figure>

<figure class="post-figure">

![같은 기둥의 LiDAR 점이 차량 움직임을 반영하기 전에는 주황색으로 왼쪽에 나타나고, 보정 후에는 청록색으로 기둥에 가까워지는 GIF.](./kitti-time-offset.gif)

<figcaption>차량 자세 보정 전후. 주황색은 장착 변환만 적용한 결과, 청록색은 KITTI GPS·IMU의 시각별 차량 자세를 반영한 결과다. 강조한 기둥 점의 투영 이동량은 원본 영상 기준 중앙값 46.7 px다.</figcaption>
</figure>

## nuScenes 투영 예제

- **입력.** [nuScenes Mini](https://www.nuscenes.org/nuscenes) `scene-0103`의 21번째 키프레임, `LIDAR_TOP` 스캔의 1,685번째 점.
- **변환.** `T`는 두 센서의 시각 차이를 반영한 `LIDAR_TOP → CAM_FRONT_LEFT` 변환이다. 카메라 앞에 있는지는 변환한 뒤의 `Z`로 판단한다.

```python
import numpy as np

p = np.array([-11.29412746, 3.42770171, -0.83308774, 1.0])
T = np.array([
    [ 0.56848558, 0.82191551,  0.03576364, -0.11673717],
    [-0.01336516, 0.05269235, -0.99852135, -0.34417969],
    [-0.82258465, 0.56716701,  0.04093987, -0.68387494],
])
K = np.array([
    [1257.86253, 0, 827.24106],
    [0, 1257.86253, 450.91550],
    [0, 0, 1],
])

xyz = T @ p
if xyz[2] > 0.5:
    q = K @ xyz
    u, v = q[:2] / q[2]
    if 0 <= u < 1600 and 0 <= v < 900:
        print(xyz.round(4))
        print(f"({u:.2f}, {v:.2f})")
```

- **결과.** 카메라 좌표는 `(−3.7498, 0.8192, 10.5165) m`, 투영 위치는 **(378.73, 548.90) px**. 가장 가까운 픽셀은 행·열 순서로 `image[549, 379]`다.

## 시차와 회전 오차

nuScenes 예제에서 두 센서의 기준 시각은 **43.221 ms** 차이가 난다. 같은 시계로 기록했더라도 측정 순간이 다르면 각 시각의 차량 자세가 필요하다. [타임스탬프 동기화](/blog/time-synchronization-ntp-ptp-rtc/)

```text
라이다 점 → 라이다 시각의 차량 → 세계 좌표
          → 촬영 시각의 차량 → 카메라 → 픽셀
```

`W_lidar`와 `W_camera`는 각 시각의 차량 자세와 센서 장착 변환을 합친 센서 → 세계 변환이다. LiDAR → 카메라 변환은 `T = inv(W_camera) @ W_lidar`다. [nuScenes SDK](https://github.com/nutonomy/nuscenes-devkit/blob/master/python-sdk/nuscenes/nuscenes.py) · [Perception Studio 변환 코드](https://github.com/YooJuno/perception_studio/blob/75d060db99c5382bb16f80e5dd44c02a8f2c903f/tools/perception_data.py)

<figure class="post-figure post-figure--diagram">

![같은 점의 가로 좌표가 장착값만 쓸 때 366.52, 차량 움직임을 반영할 때 378.73, 여기에 양의 0.8도 회전을 더할 때 398.43픽셀로 달라진다.](./pixel-shift.svg)

<figcaption>같은 점의 가로 위치를 원본 영상 좌표로 확대했다. 각도 실험은 차량 움직임을 반영한 점을 카메라의 +Y축 주위로 0.8° 더 회전시켰다.</figcaption>
</figure>

- **한 점의 이동량.** 차량 움직임을 반영한 기준 투영과 비교하면 장착값만 쓸 때 **12.23 px**, 기준에 +0.8° 회전을 더할 때 **19.70 px** 이동했다.
- **스캔 비교.** nuScenes 스캔 34,752점 중 기준 화면에 들어온 깊이 0.5 m 초과 점은 3,667개였다. 설정을 바꾼 뒤에도 화면에 남은 점만 비교했다.

| 변경 조건 | 공통으로 보이는 점 | 중앙값 | 95백분위수 |
| --- | ---: | ---: | ---: |
| 장착값만 사용 | 3,623 | 4.97 px | 20.81 px |
| +0.8° 회전 추가 | 3,625 | 18.87 px | 23.68 px |

수치는 설정 간 픽셀 이동량이다. 실제 정합 오차는 영상에서 관측한 대응점으로 따로 잰다. 차량 자세를 보정한 뒤에도 물체 움직임과 스캔 내부 시차가 남을 수 있다.

<figure class="post-figure">

![같은 KITTI 사진의 확대 영역. 왼쪽의 기준 투영과 오른쪽의 Y축 0.8도 회전 후 투영을 십자표시로 비교했다.](./kitti-yaw-check.webp)

<figcaption>KITTI Raw 0018 · 프레임 10. 카메라 +Y축 회전만 0.8° 더했다. 같은 점이 (403.09, 236.71)에서 (413.94, 236.46)으로 10.86 px 이동했다. 흰 원은 기준 위치다.</figcaption>
</figure>

<div id="투영한-3d-박스와-카메라-검출-연결하기" class="post-heading-anchor" aria-hidden="true"></div>

## 검출 매칭

1. **투영.** 카메라 촬영 시각에 맞춰 LiDAR의 3D 박스를 투영하고 2D 사각형으로 감싼다.
2. **매칭.** 클래스가 같고 IoU(교집합 ÷ 합집합)가 충분한 박스를 카메라별로 일대일 매칭한다.
3. **추적.** Perception Studio에서는 영상과 매칭된 저신뢰 LiDAR 후보를 다음 관측으로 확인한다. 신뢰도가 높은 LiDAR 후보는 카메라 미검출 프레임에서도 쓴다. [박스 매칭 코드](https://github.com/YooJuno/perception_studio/blob/4f60f00/tools/fusion_association.py) · [융합·추적 코드](https://github.com/YooJuno/perception_studio/blob/4f60f00/tools/driving_perception.py)

가로 20 px인 같은 크기의 두 박스에서 하나만 옆으로 12 px 밀리면 IoU가 1에서 0.25로 떨어진다.

아래 사진에서 주황색은 투영한 KITTI 3D 주석의 범위, 하늘색은 YOLOX-s의 2D 검출이다.

<figure class="post-figure">

![그늘에 있는 은색 차의 투영된 3D 주석 범위와 YOLOX-s가 검출한 2D 범위를 나란히 비교했다.](./kitti-0005-association.webp)

<figcaption>KITTI Raw 0005 · 프레임 120. 은색 차의 IoU는 0.92.</figcaption>
</figure>

<figure class="post-figure">

![교차로를 진행하는 붉은 차량의 투영된 3D 주석 범위와 YOLOX-s 2D 검출 범위를 나란히 비교했다.](./kitti-0018-association.webp)

<figcaption>KITTI Raw 0018 · 프레임 45. 붉은 차의 IoU는 0.90.</figcaption>
</figure>

**PointPainting**은 투영한 픽셀의 카메라 분할 점수를 LiDAR 점에 붙여 3D 검출에 사용한다. [PointPainting 논문](https://openaccess.thecvf.com/content_CVPR_2020/html/Vora_PointPainting_Sequential_Fusion_for_3D_Object_Detection_CVPR_2020_paper.html)

<div id="프러스텀으로-3d-박스-만들기" class="post-heading-anchor" aria-hidden="true"></div>
<div id="2d-검출에서-3d-박스까지" class="post-heading-anchor" aria-hidden="true"></div>

## Camera-Guided 3D Detection

위 교차로의 붉은 차에 3D 박스를 새로 맞췄다. 입력은 KITTI Raw `2011_09_26_drive_0018_sync` 프레임 45의 왼쪽 컬러 영상, Velodyne 스캔, 센서 보정값이다.

<figure class="post-figure">

![같은 KITTI 사진에서 붉은 차를 2D 검출하고, 박스 안의 LiDAR 후보점 1,826개를 표시한 뒤 차량 점 1,083개를 골라 3D 박스를 투영하는 GIF.](./kitti-frustum-workflow.gif)

<figcaption>2D 검출 → 프러스텀 후보 → 차량 점 선택 → 3D 박스 피팅. 네 단계 모두 같은 사진과 LiDAR 스캔을 썼다.</figcaption>
</figure>

<div id="1-사진에서-차를-검출한다" class="post-heading-anchor" aria-hidden="true"></div>

### 1. 2D 검출

- YOLOX-s가 붉은 차를 `car`로 검출했다. 점수는 0.92, 박스 범위는 약 (799, 190)–(999, 308) px다.

<figure class="post-figure">

![KITTI 교차로 원본 영상에서 YOLOX-s가 우측 붉은 차에 그린 청록색 2D 박스.](./kitti-frustum-detection.webp)

<figcaption>붉은 차의 YOLOX-s 검출 결과.</figcaption>
</figure>

<div id="2-2d-박스-안으로-투영되는-lidar-점을-모은다" class="post-heading-anchor" aria-hidden="true"></div>

### 2. 프러스텀

- 박스의 네 모서리를 지나는 광선이 3D 검색 범위인 프러스텀의 옆면을 정한다.
- 카메라 앞에 있고 투영 위치가 박스 안인 LiDAR 점 **1,826개**를 모았다. 깊이 상한을 두지 않아 차량 뒤쪽 점도 포함됐다.

<figure class="post-figure">

<div class="post-figure-pair">

![2D 박스 안에 투영된 실측 LiDAR 점을 거리별로 표시한 사진.](./kitti-frustum-candidates.webp)

![2D 박스의 좌우 경계 광선과 그 사이에 놓인 점들을 위에서 본 그림.](./kitti-frustum-candidates-plan.webp)

</div>

<figcaption>박스 안에 겹쳐 보이는 점들의 깊이는 8.2–55.7 m다. 주황색은 가까운 점, 파란색은 먼 점이다.</figcaption>
</figure>

<div id="3-노면과-배경을-걷어내고-차에-찍힌-점을-남긴다" class="post-heading-anchor" aria-hidden="true"></div>

### 3. 차량 점 분리

- **노면 필터.** 2 m 격자마다 낮은 점들로 노면을 추정하고, 노면 위 0.20–2.70 m의 점을 남겼다.
- **깊이 그룹.** 깊이순으로 정렬해 이웃 점의 차이가 0.70 m를 넘을 때 그룹을 나눴다.
- **선택.** 가장 큰 그룹에 차량 뒷면과 옆면을 따라 찍힌 **1,083점**이 남았다. 깊이 범위는 8.2–11.5 m다.

<figure class="post-figure">

<div class="post-figure-pair">

![붉은 차의 뒷면과 옆면에서 선택한 점은 청록색, 제외한 점은 회색으로 표시한 사진.](./kitti-frustum-foreground.webp)

![확대된 평면도에서 차의 뒷면과 옆면을 따라 ㄴ자로 모인 청록색 점들.](./kitti-frustum-foreground-plan.webp)

</div>

<figcaption>청록색은 선택한 차량 점, 회색은 제외한 점이다. 평면도는 차량 주변만 확대했다.</figcaption>
</figure>

<div id="4-남은-점에-회전된-3d-박스를-맞춘다" class="post-heading-anchor" aria-hidden="true"></div>

### 4. 3D 박스 피팅

- **바닥면.** 1° 간격으로 회전한 각 방향에서 평면 좌표의 1–99백분위 범위를 둘렀다. 면적이 가장 작은 사각형을 골랐다.
- **높이.** 아래 면은 추정 노면, 위 면은 선택한 점 높이의 99백분위에 뒀다.
- **재투영.** 박스의 꼭짓점 8개를 사진에 투영해 점군의 박스와 나란히 확인했다.

<figure class="post-figure">

<div class="post-figure-pair">

![붉은 차 사진에 추정한 주황색 3D 박스를 투영한 모습.](./kitti-frustum-fit.webp)

![실측 LiDAR 점군을 감싼 같은 3D 박스를 비스듬히 내려다본 모습.](./kitti-frustum-fit-cloud.webp)

</div>

<figcaption>추정 박스는 길이 2.81 m, 폭 1.38 m, 높이 1.43 m다.</figcaption>
</figure>

크기는 관측된 표면을 감싼 추정치다. 가려진 부분이 많으면 길이가 짧아지고, 깊이가 비슷한 차량은 같은 그룹에 섞일 수 있다. [Frustum PointNets](https://arxiv.org/abs/1711.08488)는 같은 방식으로 검색 범위를 좁힌 뒤, 학습 모델로 점을 분리하고 3D 박스를 추정한다.

### 화면 가장자리

- 붉은 차가 화면 오른쪽에서 잘린 프레임이다. 2D 박스 안에 들어온 LiDAR 점 **3,409개**의 깊이는 **3.5–43.2 m**다.
- 히스토그램의 4–7 m 구간에 가까운 차량 점이 몰려 있다. 그보다 먼 점도 같은 박스에 찍히므로 박스 안의 점을 모두 차량으로 쓰면 크기가 부풀 수 있다.

<figure class="post-figure">

<div class="post-figure-pair">

![오른쪽 가장자리에서 잘린 붉은 차의 2D 검출과 그 범위에 들어온 LiDAR 점.](./kitti-frustum-edge.webp)

![같은 후보의 깊이 분포. 4~7m에 가까운 점이 집중되고 43m 부근까지 배경 점이 이어진다.](./kitti-frustum-edge-depth.webp)

</div>

<figcaption>KITTI Raw 0018 · 프레임 90. 주황색은 가까운 점, 파란색은 먼 점이다.</figcaption>
</figure>

## Point Cloud Colorization

`Camera RGB`는 투영한 픽셀의 색을 LiDAR 점에 붙인다. `Intensity`는 LiDAR 반사 강도를 표시한다.

<figure class="post-figure">

![같은 라이다 점군을 반사 강도의 명암으로 그린 모습과 카메라 RGB로 그린 모습. 건물과 자전거의 3D 위치는 양쪽에서 같다.](./kitti-colorization.webp)

<figcaption>KITTI Raw 0005 · 프레임 15. 같은 점군을 반사 강도(왼쪽)와 카메라 색(오른쪽)으로 표시했다.</figcaption>
</figure>

- **픽셀 샘플링.** nuScenes 영상에서 움직임을 보정한 `image[549, 379]`는 `RGB(43, 46, 53)`, 장착값만 쓴 `image[549, 367]`은 `RGB(78, 84, 84)`다. OpenCV의 BGR을 RGB로 바꾼 값이다.
- **가림 처리.** 한 픽셀에 점이 겹치면 가장 가까운 Z를 기준으로 먼 점을 건너뛴다. 카메라가 여러 대면 광축과 이루는 각도가 작은 쪽의 색을 쓴다. 앞쪽 물체에 측정점이 없으면 가림을 구분하기 어렵다. [Camera RGB 코드](https://github.com/YooJuno/perception_studio/blob/75d060db99c5382bb16f80e5dd44c02a8f2c903f/src/lidar_camera_rgb.cpp)
- **영상 표시.** 오버레이는 화면을 최대 160 × 90칸으로 나눠 칸마다 가장 가까운 점을 그린다. [영상 오버레이 코드](https://github.com/YooJuno/perception_studio/blob/75d060db99c5382bb16f80e5dd44c02a8f2c903f/src/camera_point_projection.cpp)

<div id="투영이-어긋날-때-확인할-것" class="post-heading-anchor" aria-hidden="true"></div>

## 투영 오차 점검

- **화면 전체가 밀림.** 좌표 변환 방향과 단위를 확인한다. 리사이즈한 비율만큼 초점거리와 주점을 조정하고, 크롭한 좌상단 픽셀 수를 주점에서 뺀다.
- **가장자리만 휨.** 원본 영상과 왜곡 보정 영상에 맞는 `K`와 렌즈 왜곡 모델을 사용했는지 확인한다.
- **주행 중에만 밀림.** 고정 구조물에서 `Mount TF only`를 켰다 끄며 비교한다. 움직임 보정 후에도 보행자만 어긋나면 보행자의 움직임을 따로 확인한다.

KITTI의 360° 거리 영상과 전방 영상 예제는 [LiDAR–Visual SLAM](/blog/lidar-visual-slam/)에서 볼 수 있다.

## 이미지 출처

사진과 점군은 Andreas Geiger, Philip Lenz, Christoph Stiller, Raquel Urtasun의 KITTI Raw 동기화 데이터(`2011_09_26` · `drive_0005`, `drive_0018`)를 사용했다. 프레임 번호는 0부터 시작하는 원본 파일 번호다. 투영, 확대, 박스 표시, 점군 시각화를 적용한 이미지도 원본과 같은 라이선스를 따른다. [KITTI Raw](https://www.cvlibs.net/datasets/kitti/raw_data.php) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
