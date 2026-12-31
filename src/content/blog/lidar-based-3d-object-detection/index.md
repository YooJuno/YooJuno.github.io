---
title: "LiDAR-based 3D Object Detection"
slug: "lidar-based-3d-object-detection"
date: "2026-12-31"
createdAt: "2026-12-31T17:20:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - 3D Detection
  - VoxelNet
  - PointPillars
  - PointRCNN
  - PV-RCNN
  - CenterPoint
  - DSVT
summary: "포인트 클라우드에서 클래스와 3D 박스를 추정하는 과정. VoxelNet, PointPillars, PointRCNN, PV-RCNN, CenterPoint의 특징 추출과 박스 예측 방식 비교."
---

**LiDAR-based 3D Object Detection**은 포인트 클라우드에서 물체의 종류를 판별하고 위치, 크기, 방향을 3D 박스로 추정한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>3D Perception · Object Detection</dd>
<dt>입력</dt><dd>LiDAR 포인트의 X, Y, Z 좌표. 모델에 따라 반사 강도, 측정 시각 등 추가</dd>
<dt>출력</dt><dd>객체별 클래스, 신뢰도, 중심(X, Y, Z), 길이·폭·높이, 방향(yaw)</dd>
</dl>

## 관측점과 차량 중심

Argoverse 2에서 차량 한 대를 골라 XY 평면에 표시했다. 파란 선은 데이터셋의 정답 박스(Ground Truth, GT)다. 센서는 그림 왼쪽에 있고, 박스 안에 들어온 포인트 193개 중 대부분이 센서 쪽 면에 몰려 있다.

![차량의 왼쪽 끝에 집중된 LiDAR 포인트와 평균 위치, 오른쪽으로 1.74 m 떨어진 정답 박스 중심](./returns.png)

포인트의 평균 X는 35.72 m, 차량 중심의 X는 37.46 m다. **XY 평면에서 두 점의 거리는 1.74 m**다. 차량에 속한 포인트를 정확히 골라도 평균을 내면 관측한 면 쪽으로 치우친다.

*출처 — [Argoverse 2 Sensor, Wilson 외](https://arxiv.org/abs/2301.00493) · [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). 차량 한 대의 포인트와 정답 박스를 XY 평면에 투영했다.*

## 검출 과정

1. **입력 정렬** — 포인트를 검출 모델의 좌표계로 변환하고 유효 거리와 높이 범위를 적용한다. 여러 스캔을 쓰는 모델은 이전 스캔을 현재 시점에 맞춰 자차 움직임을 보정한다.
2. **Feature Encoding** — 개별 포인트의 이웃이나 격자 안에서 높이, 반사 강도, 상대 위치 등의 특징을 추출한다.
3. **Backbone** — 주변 특징을 결합해 바퀴나 차체처럼 부분적으로 관측된 구조와 물체 전체의 공간 관계를 학습한다.
4. **Detection Head** — 객체의 클래스와 박스 파라미터를 예측한다. 초기 후보를 만든 뒤 영역별 특징으로 박스를 다시 보정하는 모델도 있다.
5. **Box Decoding** — 예측한 값을 미터 단위 위치·크기와 회전각으로 복원한다. 모델에 따라 신뢰도 임계값과 NMS로 중복 후보를 걸러낸다.

[Ground Segmentation](/blog/ground-segmentation/)과 [Point Cloud Clustering](/blog/lidar-point-cloud-clustering/)을 먼저 실행해야 하는지는 입력 규격에 달려 있다. 아래 검출 모델들은 지면이 포함된 포인트 클라우드에서 직접 객체를 찾는다.

### 학습과 평가

- **학습** — 정답 박스(GT)를 모델의 출력 형식에 맞춰 학습 타깃으로 변환한다. 분류 오차와 위치·크기·방향 오차를 계산해 가중치를 갱신한다.
- **추론** — 학습된 가중치와 새로운 스캔으로 박스를 예측한다. GT 박스는 평가 단계에서만 대조한다.
- **평가** — 클래스별로 예측과 GT를 대응시킨다. [KITTI](https://www.cvlibs.net/datasets/kitti/eval_object.php?obj_benchmark=3d)는 3D IoU, [nuScenes](https://github.com/nutonomy/nuscenes-devkit/blob/master/python-sdk/nuscenes/eval/detection/README.md)는 XY 중심 거리를 매칭 기준으로 쓴다.

<figure class="post-figure">

![KITTI 주행 영상에서 차량, 보행자, 자전거 탑승자를 감싼 VoxelNet의 3D 박스](./voxelnet-kitti.jpg)

<figcaption>왼쪽부터 차량, 보행자, 자전거 탑승자다. VoxelNet은 LiDAR만으로 검출했다. 녹색 박스는 검출 위치를 확인할 수 있도록 카메라 영상에 투영한 결과다. <a href="https://arxiv.org/pdf/1711.06396#page=8">Zhou·Tuzel, 그림 6</a></figcaption>
</figure>

## 입력 표현

<div class="post-compact-table">

| 입력 단위 | 특징을 모으는 범위 | 대표 모델 |
| --- | --- | --- |
| Voxel | X, Y, Z로 나눈 3D 격자 | [VoxelNet](#voxelnet) |
| Pillar | 같은 XY 셀의 전체 높이 | [PointPillars](#pointpillars) |
| Point | 각 포인트와 주변 이웃 | [PointRCNN](#pointrcnn) |
| Point–Voxel | 3D 격자의 특징과 원본에서 샘플링한 keypoint | [PV-RCNN](#pv-rcnn) |

</div>

## 박스 예측 방식

**Anchor-based** 방식은 미리 정한 박스에서 얼마나 이동하고 회전해야 하는지 예측한다. **Center-based** 방식은 물체 중심이 있을 확률이 높은 위치를 찾고 그 위치에서 박스 속성을 읽는다.

<figure class="post-figure post-figure--diagram">

![방향이 다른 차량에 대한 고정 앵커와 중심점 표현 비교](./heads.png)

<figcaption>파란색은 차량 박스다. 차량의 방향이 달라지면 왼쪽의 빨간 anchor와 겹치는 면적도 바뀐다. 오른쪽은 중심을 먼저 찾고 방향을 별도로 추정한다. <a href="https://arxiv.org/pdf/2006.11275#page=1">Yin 외, 2021, 그림 1</a></figcaption>
</figure>

입력 표현과 박스 예측 방식은 별도로 선택할 수 있다. 예를 들어 PointPillars의 encoder 뒤에 anchor head 또는 center head를 붙일 수 있다.

## 모델별 구조

### VoxelNet

[Zhou·Tuzel, CVPR 2018](https://arxiv.org/abs/1711.06396) · **Voxel + 3D CNN**

Voxel 안의 포인트마다 좌표, 반사 강도, voxel 내부의 평균 좌표에 대한 상대 위치를 입력한다. Voxel Feature Encoding(VFE)은 포인트별 특징과 voxel 전체의 최댓값을 결합한다. 3D 합성곱으로 인접한 voxel의 특징을 모은 뒤 Region Proposal Network가 anchor별 점수와 박스 보정량을 예측한다.

<figure class="post-figure">

![VoxelNet의 3D 격자 분할, 포인트 샘플링, VFE와 3D 특징 텐서](./voxelnet.png)

<figcaption>아래쪽은 한 voxel에 속한 포인트가 특징 벡터 하나로 압축되는 과정이다. 위쪽은 3D 특징에서 박스 후보를 생성하는 경로다. <a href="https://arxiv.org/pdf/1711.06396#page=2">Zhou·Tuzel, 2018, 그림 2</a></figcaption>
</figure>

### PointPillars

[Lang 외, CVPR 2019](https://arxiv.org/abs/1812.05784) · **Pillar + 2D CNN**

XY 셀 안의 포인트를 높이 방향으로 나누지 않고 하나의 pillar에 모은다. Z 좌표는 포인트 특징에 포함한다. 각 pillar를 벡터 하나로 압축한 뒤 2D 합성곱으로 처리해 3D 격자 연산을 줄인다.

<figure class="post-figure">

![PointPillars가 XY 격자에 포인트를 모아 2D 특징 맵으로 변환하는 구조](./pillars.png)

<figcaption>각 pillar 안의 포인트를 하나의 특징 벡터로 압축한다. 이 벡터를 원래 XY 위치에 배치한 pseudo-image가 2D CNN의 입력이다. <a href="https://arxiv.org/pdf/1812.05784#page=3">Lang 외, 2019, 그림 2</a></figcaption>
</figure>

<figure class="post-figure">

<div class="post-figure-pair">

![PointPillars의 KITTI 사례 (a) 보행자와 자전거 탑승자 혼동, (b) 기둥을 보행자로 오인한 사례](./pillars-kitti-ab.jpg)

![PointPillars의 KITTI 사례 (c) 정답에 빠진 객체, (d) 보행자와 테이블을 묶은 자전거 탑승자 박스](./pillars-kitti-cd.jpg)

</div>

<figcaption>KITTI의 검출 오류. (d)에서는 보행자와 테이블을 자전거 탑승자 한 명으로 분류했다. (c)에는 모델이 검출했지만 정답에서 누락된 물체가 있다. 회색은 정답, 색이 있는 박스는 예측이다. <a href="https://arxiv.org/pdf/1812.05784#page=4">Lang 외, 그림 4</a></figcaption>
</figure>

### PointRCNN

[Shi 외, CVPR 2019](https://arxiv.org/abs/1812.04244) · **Point + 2단계 검출**

각 포인트가 객체에 속하는지 추정하고 foreground 포인트에서 3D 박스 후보를 생성한다. 두 번째 단계는 후보 주변 포인트를 박스 중심과 방향에 맞춘 좌표계로 옮겨 위치, 크기, 회전을 다시 추정한다.

<figure class="post-figure">

![PointRCNN의 포인트 단위 foreground 분류와 3D 박스 후보 보정](./pointrcnn.png)

<figcaption>위 단계의 주황색 박스가 아래 단계의 입력이다. 각 후보 안의 포인트를 같은 방향으로 정렬한 뒤 박스 오차를 예측한다. <a href="https://arxiv.org/pdf/1812.04244#page=3">Shi 외, 2019, 그림 2</a></figcaption>
</figure>

<figure class="post-figure">

![PointRCNN이 KITTI에서 검출한 차량을 카메라 영상과 같은 시점의 LiDAR 스캔에 표시한 네 장면](./pointrcnn-kitti.jpg)

<figcaption>차량이 향하는 방향을 위 영상에서는 박스 앞면의 X로, 아래 포인트 클라우드에서는 빨간 선으로 표시했다. <a href="https://arxiv.org/pdf/1812.04244#page=9">Shi 외, 그림 6 일부</a></figcaption>
</figure>

### PV-RCNN

[Shi 외, CVPR 2020](https://arxiv.org/abs/1912.13192) · **Point–Voxel + RoI-grid Pooling**

3D sparse convolution으로 여러 해상도의 voxel 특징을 계산한다. 원본 스캔에서 샘플링한 keypoint에 이 특징을 모은 뒤, 각 후보 박스 내부의 3D 격자 위치에서 주변 keypoint 특징을 읽어 박스를 보정한다.

<figure class="post-figure">

![PV-RCNN의 voxel 특징 추출과 keypoint 집계, RoI-grid pooling](./pvrcnn.png)

<figcaption>위 경로는 voxel에서 박스 후보를 생성한다. 아래 경로는 같은 3D 특징을 keypoint에 모아 후보별 보정에 사용한다. <a href="https://arxiv.org/pdf/1912.13192#page=4">Shi 외, 2020, 그림 2</a></figcaption>
</figure>

<figure class="post-figure post-figure--diagram">

![PV-RCNN의 박스 내부 격자점과 두 반경에서 수집한 keypoint](./roi-neighbors.png)

<figcaption>빨간 점은 박스 안에 일정한 간격으로 배치한 grid point다. 각 위치에서 반경을 달리해 노란색 keypoint의 특징을 모은다. <a href="https://arxiv.org/pdf/1912.13192#page=5">Shi 외, 그림 4</a></figcaption>
</figure>

<div id="centerpoint-학습" class="post-heading-anchor" aria-hidden="true"></div>

### CenterPoint

[Yin 외, CVPR 2021](https://arxiv.org/abs/2006.11275) · **BEV + Center Heatmap**

포인트 특징을 위에서 내려다본 평면(BEV)에 배치하고 클래스별 중심 heatmap을 예측한다. 국소 최댓값을 찾은 뒤 해당 셀의 offset, 높이, 크기, 방향을 읽어 3D 박스를 복원한다.

<figure class="post-figure">

![Waymo 검증 데이터의 도로 두 곳에서 CenterPoint가 예측한 3D 박스와 내부 포인트](./centerpoint-waymo.png)

<figcaption>Waymo 검증 세트. 파란색은 원본 포인트, 녹색은 예측 박스, 빨간색은 박스에 포함된 포인트다. 차체의 한쪽 면에서만 반사점이 잡혀도 박스는 차량 전체를 감싼다. <a href="https://arxiv.org/pdf/2006.11275#page=8">Yin 외, 그림 3</a></figcaption>
</figure>

<div id="argoverse-2-추론" class="post-heading-anchor" aria-hidden="true"></div>
<div id="box-decoding" class="post-heading-anchor" aria-hidden="true"></div>
<div id="재현" class="post-heading-anchor" aria-hidden="true"></div>

Argoverse 2에서 앞서 살펴본 차량의 포인트 평균은 GT 중심과 1.74 m 떨어져 있었다. 같은 프레임에서 CenterPoint tiny가 예측한 중심 오차는 0.16 m였고, 길이는 0.37 m 짧았다. [Heatmap과 박스 복원 결과](/blog/lidar-object-detection/#argoverse-2-추론) · [재현 코드](/blog/lidar-object-detection/#재현)

### DSVT

[Wang 외, CVPR 2023](https://arxiv.org/abs/2301.06051) · **Sparse Voxel Transformer**

DSVT는 검출기의 backbone으로 사용한다. 각 window 안에서 포인트가 있는 voxel을 비슷한 크기의 집합으로 나누고 집합 안에서 self-attention을 계산한다. 다음 층에서 분할 기준 축을 바꾸면 앞 층에서 서로 다른 집합에 있던 voxel도 정보를 교환할 수 있다.

<figure class="post-figure post-figure--diagram">

![DSVT의 같은 window를 X축과 Y축 기준으로 각각 묶은 sparse voxel 집합](./dsvt.png)

<figcaption>왼쪽과 오른쪽의 활성 voxel 위치는 같다. 분할 축을 바꾸면 같은 색으로 묶여 attention을 계산하는 이웃이 달라진다. <a href="https://arxiv.org/pdf/2301.06051#page=2">Wang 외, 2023, 그림 2</a></figcaption>
</figure>

<figure class="post-figure">

![DSVT를 사용한 Waymo 검증 장면에서 파란색 정답 박스와 초록색 예측 박스의 차이](./dsvt-waymo.png)

<figcaption>Waymo 검증 장면. 파란색은 정답, 초록색은 예측이다. 오른쪽 앞의 차량은 두 박스의 중심이 가까워도 지붕 쪽 모서리에서 차이가 보인다. <a href="https://arxiv.org/pdf/2301.06051#page=14">Wang 외, 그림 4(a)</a></figcaption>
</figure>

## Detection Head 비교

Yin 외는 VoxelNet과 PointPillars에서 각각 encoder를 고정하고 anchor head를 center head로 바꿨다. 아래 값은 2단계 보정을 생략한 [nuScenes 검증 세트 결과(표 6)](https://arxiv.org/pdf/2006.11275#page=6)

<div class="post-compact-table">

| Encoder | Head | mAP | NDS |
| --- | --- | ---: | ---: |
| VoxelNet | Anchor | 52.6 | 63.0 |
| VoxelNet | Center | 56.4 | 64.8 |
| PointPillars | Anchor | 46.2 | 59.1 |
| PointPillars | Center | 50.3 | 60.2 |

</div>

Center 방식의 mAP가 VoxelNet에서 3.8점, PointPillars에서 4.1점 높았다. [nuScenes 평가](https://github.com/nutonomy/nuscenes-devkit/blob/master/python-sdk/nuscenes/eval/detection/README.md)는 같은 클래스의 예측과 GT를 XY 중심 거리로 매칭한다. mAP는 거리 기준 0.5, 1, 2, 4 m에서 구한 AP를 클래스별로 평균한다. NDS에는 크기, 방향, 속도 등의 오차도 들어간다.
