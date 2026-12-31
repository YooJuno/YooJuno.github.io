---
title: "LiDAR-based 3D Object Detection"
slug: "lidar-based-3d-object-detection"
date: "2026-12-31"
createdAt: "2026-12-31T17:20:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - 3D Detection
  - PointPillars
  - CenterPoint
  - Argoverse 2
summary: "Argoverse 2에서 차량 한 대에 찍힌 193개 포인트와 CenterPoint의 예측을 비교했다. 입력 표현, 학습 타깃, Heatmap에서 3D Box를 복원하는 과정."
---

**LiDAR-based 3D Object Detection**은 LiDAR가 관측한 표면에서 물체의 종류와 공간상 위치, 크기, 방향을 추정하는 작업이다.

<dl class="algorithm-io">
<dt>분류</dt><dd>3D Perception · Object Detection</dd>
<dt>입력</dt><dd>LiDAR 포인트 클라우드. 지도 학습에는 객체별 클래스와 3D Box 추가</dd>
<dt>출력</dt><dd>객체별 클래스, score, 중심 (X, Y, Z), 길이·폭·높이, yaw</dd>
</dl>

## 관측점과 차량 중심

Argoverse 2에서 차량 한 대를 골라 XY 평면에 표시했다. 파란 선은 데이터셋의 정답 박스(Ground Truth, GT)다. 센서는 그림 왼쪽에 있고, 박스 안에 들어온 포인트 193개 중 대부분이 센서 쪽 면에 몰려 있다.

![차량의 왼쪽 끝에 집중된 LiDAR 포인트와 평균 위치, 오른쪽으로 1.74 m 떨어진 정답 박스 중심](./returns.png)

포인트의 평균 X는 35.72 m, 차량 중심의 X는 37.46 m다. **XY 평면에서 두 점의 거리는 1.74 m**다. 차량에 속한 포인트를 정확히 골라도 평균을 내면 관측한 면 쪽으로 치우친다.

이 차량의 중심은 포인트가 드문 곳에 있다. CenterPoint는 주변의 포인트 배치와 차량 중심 사이의 관계를 학습한다.

## 입력 표현

<div class="post-compact-table">

| 분류 | 대표 모델 | 특징 추출 단위 |
| --- | --- | --- |
| Point | [PointRCNN](https://arxiv.org/abs/1812.04244) | 개별 포인트와 주변 포인트 |
| Voxel | [VoxelNet](https://arxiv.org/abs/1711.06396) | X, Y, Z를 나눈 3D 격자 |
| Pillar | [PointPillars](https://arxiv.org/abs/1812.05784) | XY 격자마다 높이 방향으로 모은 포인트 |
| Point–Voxel | [PV-RCNN](https://arxiv.org/abs/1912.13192) | 여러 해상도의 voxel 특징을 모은 keypoint |

</div>

<figure class="post-figure">

![PointPillars가 XY 격자에 포인트를 모아 2D 특징 맵으로 변환하는 구조](./pillars.png)

<figcaption>각 pillar 안의 포인트를 하나의 특징 벡터로 압축한다. 이 벡터를 원래 XY 위치에 배치한 pseudo-image가 2D CNN의 입력이다. <a href="https://arxiv.org/pdf/1812.05784#page=3">Lang 외, 2019, 그림 2</a></figcaption>
</figure>

**Encoder**가 포인트를 특징으로 바꾸면 **Detection Head**가 그 특징에서 박스를 예측한다. 같은 PointPillars encoder에도 서로 다른 head를 붙일 수 있다.

- **Anchor-based** — 각 위치에 미리 정한 크기와 방향의 박스를 배치하고, 정답 박스까지의 차이를 학습한다.
- **Center-based** — 물체 중심이 있는 위치를 먼저 찾고, 그 위치에서 크기와 방향을 예측한다. [CenterPoint](https://arxiv.org/abs/2006.11275)가 대표적인 모델이다.

<figure class="post-figure post-figure--diagram">

![방향이 다른 차량에 대한 고정 앵커와 중심점 표현 비교](./heads.png)

<figcaption>파란색은 차량 박스다. 차량의 방향이 달라지면 왼쪽의 빨간 anchor와 겹치는 면적도 바뀐다. 오른쪽은 중심을 먼저 찾고 방향을 별도로 추정한다. <a href="https://arxiv.org/pdf/2006.11275#page=1">Yin 외, 2021, 그림 1</a></figcaption>
</figure>

## CenterPoint 학습

[Yin 외, CVPR 2021, §4](https://arxiv.org/pdf/2006.11275#page=3)에서는 위에서 내려다본 평면인 BEV(Bird’s-Eye View)에 클래스별 중심을 표시한다. 차량 중심에 포인트가 하나도 없어도 그 위치가 학습 타깃이다.

1. **좌표 정렬** — 포인트와 GT 박스를 같은 좌표계에 둔다. 학습 샘플을 회전할 때는 박스 중심과 yaw에도 같은 회전을 적용한다.
2. **Center Heatmap** — GT 중심을 출력 격자에 투영한다. 해당 클래스의 중심 셀에 값 1을 두고 주변에 Gaussian을 그린다. 중심에 가까운 셀의 오답에는 더 작은 가중치를 준다.
3. **Box Regression** — 중심 셀에서 셀 내부의 XY offset, 중심 높이 Z, 크기의 로그값, yaw의 sin과 cos을 학습한다. 방향을 두 값으로 표현하면 −179°와 179°가 서로 가깝다.
4. **Loss** — Heatmap에는 변형된 Focal Loss, GT 중심 셀에서 읽은 박스 속성에는 L1 Loss를 적용해 가중치를 갱신한다.

### Detection Head 비교

같은 encoder에서 head를 바꾼 논문의 one-stage 실험이다. [nuScenes validation, Table 6](https://arxiv.org/pdf/2006.11275#page=6)

<div class="post-compact-table">

| Encoder | Head | mAP | NDS |
| --- | --- | ---: | ---: |
| VoxelNet | Anchor | 52.6 | 63.0 |
| VoxelNet | Center | 56.4 | 64.8 |
| PointPillars | Anchor | 46.2 | 59.1 |
| PointPillars | Center | 50.3 | 60.2 |

</div>

Center 방식의 mAP가 VoxelNet에서 3.8점, PointPillars에서 4.1점 높았다. [nuScenes 평가](https://github.com/nutonomy/nuscenes-devkit/blob/master/python-sdk/nuscenes/eval/detection/README.md)는 같은 클래스의 예측과 GT를 XY 중심 거리로 매칭한다. mAP는 거리 기준 0.5, 1, 2, 4 m에서 구한 AP를 클래스별로 평균한다. NDS에는 크기, 방향, 속도 등의 오차도 들어간다.

<figure class="post-figure">

![CenterPoint의 1단계 중심 검출과 2단계 박스 보정 구조](./stages.png)

<figcaption>CenterPoint의 2단계 구성. 첫 단계에서 중심과 박스를 예측하고, 두 번째 단계에서 중심과 옆면의 특징을 다시 읽어 박스와 점수를 보정한다. <a href="https://arxiv.org/pdf/2006.11275#page=4">Yin 외, 2021, 그림 2</a></figcaption>
</figure>

## Argoverse 2 추론

첫 그림과 같은 프레임을 [Autoware CenterPoint tiny v4.1](https://huggingface.co/AutowareFoundation/lidar_centerpoint/blob/494c8171def40bd36cc2feb323e0a5acbfab132b/README.md)로 추론했다. 이 모델은 Argoverse 2와 TIER IV 데이터로 사전 학습됐다. 추가 학습 없이 현재 스캔 전체를 입력했다.

- **입력** — 포인트 98,384개. X, Y, Z와 단일 스캔의 시간차 0을 사용했다.
- **Pillar** — XY를 0.32 m 간격으로 나눈 480 × 480 격자 중 6,818개에 포인트가 들어왔다.
- **Heatmap** — 출력은 240 × 240, 한 셀은 0.64 m다. Car 채널에서 아래 차량의 score는 0.80이었다.
- **후처리** — score 기준 0.35와 방향 유효성 검사, NMS를 거쳐 전체 클래스에서 박스 47개가 남았다.

![CenterPoint tiny가 출력한 Car Heatmap과 예측 박스. 파란 GT 박스에 비해 검은 점선의 오른쪽 끝이 짧다.](./heatmap.png)

붉은색은 모델이 출력한 Car score, ×는 offset을 적용한 예측 중심이다. 추론이 끝난 뒤 GT를 읽고 첫 그림의 차량과 XY 중심이 가장 가까운 Car 박스를 골랐다.

### Box Decoding

두 중심은 같은 셀 `(176, 126)`에 있다. 어느 지점에 박스를 그릴지는 **셀 안의 offset**이 결정한다.

<div class="post-compact-table">

| 위치 | X | Y |
| --- | ---: | ---: |
| GT 중심의 격자 좌표 | 176.4231 | 126.4531 |
| GT offset | 0.4231 | 0.4531 |
| 예측 offset | 0.1738 | 0.4473 |

</div>

X 방향의 차이는 0.2493셀이다. 0.64 m를 곱하면 약 0.16 m다. 이 녹화에서 검출 좌표계의 원점은 차량 좌표계보다 전방으로 1.35018 m 떨어져 있다. 격자 시작점 −76.8 m와 이 차이를 반영해 차량 좌표로 변환했다.

```text
X = (176 + 0.1738) × 0.64 − 76.8
    + 1.35018
  = 37.30 m
Y = (126 + 0.4473) × 0.64 − 76.8
  = 4.13 m
```

<div class="post-compact-table">

| 차량 좌표계 (m) | GT | CenterPoint tiny |
| --- | ---: | ---: |
| 중심 X | 37.46 | 37.30 |
| 중심 Y | 4.13 | 4.13 |
| 중심 Z | 0.43 | 0.47 |
| 길이 | 4.67 | 4.30 |
| 폭 | 1.89 | 1.86 |
| 높이 | 1.74 | 1.72 |

</div>

이 차량의 **XY 중심 오차는 0.16 m**였다. 반면 차량 길이는 0.37 m 짧게 잡혔다. 그림 왼쪽의 두 박스는 거의 겹치지만 포인트가 드문 오른쪽에서 경계가 벌어진다. 한 대의 중심 오차로는 박스 전체의 정확도나 다른 차량의 검출률을 판단할 수 없다.

## 재현

[Argoverse 2 Sensor](https://www.argoverse.org/av2.html) validation의 `04994d08-156c-3018-9717-ba0e29be8153` 로그, `315971486059794000` ns 스캔을 사용했다. 두 그림은 [Wilson 외](https://arxiv.org/abs/2301.00493)의 데이터를 가공해 그렸다. [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)

[재현 코드](/content/downloads/blog/lidar-based-3d-object-detection/av2_center.py)에 원본 로그 디렉터리와 [tiny 가중치](https://huggingface.co/AutowareFoundation/lidar_centerpoint/tree/494c8171def40bd36cc2feb323e0a5acbfab132b/tiny) 디렉터리를 전달한다. [LiDAR Studio의 Python 모듈](https://github.com/YooJuno/lidar_studio/tree/bdd4498cbdd1335f971c86410caa4372ecbb028d/python)과 ONNX Runtime CPU를 사용한다.

```bash
export PYTHONPATH=/path/to/lidar_studio/python
python av2_center.py "$LOG_DIR" "$MODEL_DIR"
```

모델별 입력 채널과 좌표계, 중복 박스 제거 기준은 [CenterPoint 3D 객체 검출](/blog/lidar-object-detection/)에 정리했다.
