---
title: "Deep LiDAR Odometry"
slug: "deep-lidar-odometry"
date: "2026-12-31"
createdAt: "2026-12-31T16:47:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - Deep Learning
  - Odometry
  - DeLORA
summary: "LO-Net·PWCLO-Net·DeLORA의 입력과 학습 방식. KITTI Raw 연속 11개 스캔에서 DeLORA의 이동량 과소 추정과 ICP 비교."
---

**딥러닝 기반 LiDAR 오도메트리**는 연속된 포인트 클라우드에서 센서의 상대 이동과 회전을 추정한다. 모델에 따라 스캔을 거리 영상으로 펼치거나 3D 좌표에서 직접 대응 특징을 찾는다.

<dl class="algorithm-io">
<dt>분류</dt><dd>학습 기반 3D LiDAR 오도메트리</dd>
<dt>입력</dt><dd>직전 스캔과 현재 스캔</dd>
<dt>출력</dt><dd>두 시점 사이의 상대 변환. 시간 순서대로 합성하면 시작점 기준 궤적이 된다.</dd>
</dl>

![연속된 KITTI 스캔을 DeLORA 입력으로 투영한 거리 채널. 가로축은 방위각이고 세로축은 고도각이다.](./input.png)

*KITTI Raw 0005 · 프레임 15와 16. 같은 방향에서 가장 가까운 포인트의 거리를 색으로 표시했다. 어두운 빈칸은 관측이 없는 방향이다.*

## 입력 표현과 학습

회전식 LiDAR로 도로를 다시 스캔하면 같은 물체에서도 서로 다른 점을 측정하게 된다. 세 논문은 두 스캔에서 **어떤 관측을 믿고 자세를 추정할지** 서로 다른 방식으로 정한다.

### LO-Net

- 스캔을 원통형 영상으로 투영하고 주변 표면의 법선을 추정한다.
- 두 스캔에서 움직임 추정을 방해하는 영역의 영향을 마스크로 낮춘다.
- 학습 중에는 기준 상대 자세를 사용하고, 추정 자세로 정렬한 뒤의 법선 일치도도 학습에 반영한다. [Li 외, LO-Net](https://arxiv.org/abs/1904.08242)

<figure class="post-figure">

![KITTI 포인트의 표면 법선을 색으로 표시한 세 가지 방법의 추정 결과](./normals.png)

<figcaption>색은 법선의 방향을 나타낸다. 같은 표면에서 색이 얼마나 일정한지, 물체 경계에서 색이 얼마나 뚜렷하게 바뀌는지 비교할 수 있다. <a href="https://arxiv.org/pdf/1904.08242#page=8">Li 외, 2019, 그림 8</a></figcaption>
</figure>

[LO-Net 표 1](https://arxiv.org/pdf/1904.08242#page=7)에서 KITTI 00–06으로 학습한 모델의 07–10 평균 이동 오차는 1.75%였다. 별도의 Mapping 단계를 더하면 0.83%로 줄었다. 이 두 수치의 차이에는 지도 정합의 효과가 포함된다.

### PWCLO-Net

- 3D 포인트 클라우드를 여러 해상도로 샘플링해 특징을 추출한다.
- 두 스캔에서 대응 가능성이 높은 이웃을 모아 매칭 특징을 만든다. 학습한 가중치로 자세 추정에 쓸 특징을 강조한다.
- 거친 해상도에서 먼저 자세를 구한다. 그 변환으로 포인트를 옮긴 뒤 더 촘촘한 해상도에서 남은 이동과 회전을 보정한다. [Wang 외, PWCLO-Net](https://arxiv.org/abs/2012.00972)

<figure class="post-figure">

![실제 도로 영상과 PWCLO-Net이 자세 추정에 사용한 포인트별 가중치](./mask.jpg)

<figcaption>아래의 큰 점 2,048개가 자세 추정에 쓰인 포인트다. 파란색에서 빨간색으로 갈수록 가중치가 크다. 왼쪽 차량과 도로변 구조물의 가중치가 다르다. <a href="https://arxiv.org/pdf/2012.00972#page=8">Wang 외, 2021, 그림 8</a></figcaption>
</figure>

[PWCLO-Net 표 5(a)](https://arxiv.org/pdf/2012.00972#page=8)의 KITTI 07–10 실험에서는 같은 네트워크에서 mask를 뺀 경우 평균 이동 오차가 1.490%, 전체 모델은 1.085%였다. Mask는 각 특징이 회전과 이동 추정에 기여하는 정도를 조절한다.

### DeLORA

학습 중 예측한 변환으로 현재 스캔을 이전 스캔에 옮기고 가까운 포인트를 대응시킨다. 대응점과 표면 사이의 거리, 표면 법선의 방향 차이가 줄어들도록 학습한다. 기준 궤적을 학습 레이블로 쓰지 않는 자기지도 방식이다. [Nubert 외, DeLORA](https://arxiv.org/abs/2011.05418)

공개 KITTI 체크포인트의 **추론** 과정은 다음과 같다.

1. 두 스캔의 평균 거리로 XYZ 좌표를 정규화한다.
2. 방위각과 고도각으로 각 스캔을 64×720 격자에 투영한다. 셀마다 X·Y·Z와 거리, 총 네 채널을 저장한다.
3. 두 영상을 채널 방향으로 결합하고 ResNet에서 특징을 추출한다.
4. 이동 벡터와 회전 쿼터니언을 추정한다. 이동량에 앞서 구한 평균 거리를 곱해 m 단위로 복원한다.

<figure class="post-figure">

![DeLORA의 두 스캔 입력과 자세 추정, 학습 시 정합 오차 계산 경로](./delora.png)

<figcaption>초록색 경로가 두 스캔에서 이동과 회전을 출력한다. 학습할 때는 이 변환으로 스캔을 정렬한 뒤 오른쪽의 대응점과 법선으로 손실을 계산한다. <a href="https://arxiv.org/pdf/2011.05418#page=3">Nubert 외, 2021, 그림 2</a></figcaption>
</figure>

## DeLORA 논문 실험

저자들은 KITTI Odometry 00–08로 학습하고 09·10에서 100–800 m 구간의 오차를 구했다. [Nubert 외, 표 II](https://arxiv.org/pdf/2011.05418#page=6)

<div class="post-compact-table">

| 구성 | 09 이동 오차 | 10 이동 오차 |
| --- | ---: | ---: |
| DeLORA | 6.05% | 6.44% |
| DeLORA + LOAM Mapping | 1.54% | 1.78% |

</div>

두 시퀀스에서 모두 지도 정합을 추가했을 때 오차가 크게 줄었다. 네트워크 자체의 움직임 추정 성능을 보려면 첫 행을 사용해야 한다. LO-Net과는 학습 시퀀스도 다르다.

## KITTI Raw 결과

`2011_09_26_drive_0005_sync`의 15~25번 스캔으로 연속 10쌍을 만들었다. 15번의 LiDAR 위치와 방향을 원점으로 두고 각 쌍의 상대 변환을 누적했다.

![프레임 15부터 약 1초 동안 OXTS와 ICP의 X 이동과 요는 증가하지만 DeLORA는 변화가 작다.](./motion.png)

*왼쪽은 시작 좌표계의 X 이동, 오른쪽은 요 변화다. OXTS는 스캔 시각에 맞춰 보간한 뒤 IMU에서 LiDAR 좌표계로 변환했다.*

<div class="post-compact-table">

| 1.033초 후 | X 이동 | 요 변화 |
| --- | ---: | ---: |
| OXTS 기준 | +3.257 m | +6.778° |
| Point-to-point ICP | +3.057 m | +6.718° |
| DeLORA | +0.133 m | −0.476° |

</div>

**첫 스캔 쌍부터 차이가 났다.** 15→16번 구간에서 OXTS의 X 이동은 0.322 m, DeLORA는 0.015 m였다. 요도 각각 +0.640°와 −0.047°로 방향이 달랐다. 누적 전부터 이동량을 작게 추정했다.

- **DeLORA** — [공개 KITTI 예제 가중치](https://github.com/leggedrobotics/delora/tree/15a25ee8e8fc543a1001b7ae297d467743fbffd0/checkpoints), CPU 추론. 추가 학습과 ICP 후처리 없이 실행했다.
- **[ICP](/blog/icp/)** — 같은 시각의 스캔에서 거리 0.3~30 m, 높이 −1.3 m 초과 포인트를 사용했다. 현재 스캔을 네 점마다 하나씩 남기고 대응 거리를 1.5 m로 제한했다.
- **해석 범위** — 두 방법의 전처리가 다르다. 이 기록에서 관측한 과소 추정의 원인은 확인되지 않았다. KITTI Odometry 전체 시퀀스의 성능은 별도 평가가 필요하다.

## 재현

[실험 코드 다운로드](/content/downloads/blog/deep-lidar-odometry/example.zip) · [DeLORA 구현](https://github.com/leggedrobotics/delora/tree/15a25ee8e8fc543a1001b7ae297d467743fbffd0)

```bash
drive=2011_09_26/2011_09_26_drive_0005_sync
scans="$drive/velodyne_points/data"
PYTHONPATH=delora/src python delora_run.py delora/checkpoints/kitti_example.pth "$scans"
python geometry.py "$scans"
python reference.py "$drive"
```

`reference.py`는 평가용 OXTS 데이터와 `2011_09_26/calib_imu_to_velo.txt`를 읽는다. 두 추론 스크립트에는 OXTS를 입력하지 않는다.

[KITTI Raw, Geiger 외](https://www.cvlibs.net/datasets/kitti/raw_data.php) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
