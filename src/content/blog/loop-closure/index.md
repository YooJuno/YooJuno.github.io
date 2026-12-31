---
title: "Loop Closure"
slug: "loop-closure"
date: "2026-12-31"
createdAt: "2026-12-31T16:39:00+09:00"
category: "Perception"
tags:
  - SLAM
  - LiDAR
  - Visual SLAM
  - DBoW2
  - Scan Context
  - Pose Graph
summary: "재방문 후보 검색과 상대 자세 검증. KITTI 02의 재방문 오차와 Cartographer의 서브맵 정합, 포즈 그래프 최적화."
---

**루프 클로저**는 이전에 지나간 장소를 다시 찾고, 두 시점의 위치와 방향 차이를 측정해 궤적에 제약을 추가하는 과정이다.

<dl class="algorithm-io">
<dt>분류</dt><dd>SLAM · 재방문 검출과 상대 자세 추정</dd>
<dt>입력</dt><dd>현재 영상 또는 스캔, 과거 keyframe 또는 submap, 추정 궤적</dd>
<dt>출력</dt><dd>검증된 두 시점의 상대 변환과 신뢰도</dd>
</dl>

![KITTI 02에서 같은 도로를 두 번 통과한 장면. 위쪽은 프레임 935, 아래쪽은 프레임 4205.](./kitti02-revisit.jpg)

*KITTI 02 · 프레임 935와 4205. 약 339초 간격으로 같은 도로를 통과했다.*

영상 검색으로 같은 도로를 찾았지만 LiDAR 스캔 정합으로 구한 두 위치의 간격은 **0.31 m**였다. KITTI 기준 궤적에서는 **4.11 m**다. [정합 결과와 Pose Graph 보정값](#포즈-그래프-최적화)

## 장소 인식

최근 몇 초간의 스캔은 서로 겹치는 구간이 많다. 재방문 검색에서는 시간적으로 가까운 키프레임을 제외하고, 나머지 중에서 현재 관측과 비슷한 후보를 고른다.

### Visual Place Recognition

- **[DBoW2](https://github.com/dorian3d/DBoW2)** — 영상의 ORB descriptor를 트리 형태의 사전에서 가장 가까운 visual word로 양자화한다. 같은 단어를 포함하는 과거 keyframe을 역색인으로 찾고 Bag of Words 벡터를 비교한다. [Gálvez-López · Tardós, 2012](https://doi.org/10.1109/TRO.2012.2197158)
- **[NetVLAD](https://arxiv.org/abs/1511.07247)** — CNN이 추출한 각 위치의 특징을 여러 군집에 가중 배정한다. 군집 중심에서 벗어난 잔차를 군집별로 합쳐 영상 한 장을 대표하는 벡터로 만든다. 이 벡터가 가까운 영상부터 검증한다.

[ORB-SLAM](/blog/slam-where-am-i/#loop-closing)은 DBoW2가 찾은 후보를 이웃 keyframe과 함께 비교한다. 유사한 후보군이 세 번 연속 등장하면 양쪽의 3D 점으로 Sim(3)을 구한다. 검색 단계는 장소를 좁히고, 이 변환이 지도에 추가할 상대 자세와 축척을 결정한다.

### Scan Context

1. LiDAR 주변을 거리별 동심원과 방위각 구간으로 분할한다.
2. 각 칸에 가장 높은 포인트의 높이를 기록한다. 행은 거리, 열은 방위각이다.
3. 각 행을 하나의 값으로 요약한 **ring key**로 과거 스캔을 검색한다. 같은 자리에서 회전하면 주로 열의 위치가 달라진다.
4. 후보의 열을 원형으로 이동하며 열별 코사인 유사도를 비교한다. 가장 잘 맞는 이동량을 요 각도 초기값으로 쓴다.

예를 들어 360°를 60열로 나눈 경우 한 열은 6°다. 세 열 차이라면 회전 차이의 크기는 약 18°다. [Kim · Kim, IROS 2018](https://ieeexplore.ieee.org/document/8593953) · [Scan Context 구현](https://github.com/gisbi-kim/scancontext_tro)

### LiDAR Iris

- 거리와 방위각으로 나눈 칸마다 높이 구간별 포인트 유무를 비트로 기록한다.
- 푸리에 변환으로 회전에 따른 열 이동을 추정한다.
- Log-Gabor 필터 응답을 이진화하고, 두 서명의 비트가 다른 비율인 해밍 거리로 후보를 비교한다. [Wang 외, LiDAR Iris](https://arxiv.org/abs/1912.03825)

<figure class="post-figure post-figure--diagram">

![방향이 다른 두 LiDAR 스캔의 평면 분포와 거리·방위각으로 펼친 Iris 영상](./iris-image.jpg)

<figcaption>같은 교차로를 다른 방향에서 관측했다. 위에서 보이는 회전이 아래 LiDAR Iris 영상에서는 열 방향 이동으로 나타난다. <a href="https://arxiv.org/pdf/1912.03825#page=2">Wang 외, 2019, 그림 2</a></figcaption>
</figure>

[LiDAR Iris 논문 그림 10](https://arxiv.org/pdf/1912.03825#page=6)은 KITTI 00·05·08과 자체 기록 두 개에서 검색 성능을 평가했다. KITTI 08에는 반대 방향으로 재방문한 구간만 있다. 현재 스캔에 대해 과거 후보 하나를 찾는 Protocol A에서 M2DP는 이 구간의 루프를 찾지 못했다. 저자들은 방향이 바뀔 때 나타나는 열 이동을 보정한 LiDAR Iris가 다섯 기록 모두에서 높은 precision과 recall을 보였다고 보고했다.

**평가 단위** — Protocol A는 가장 유사한 과거 위치가 실제 위치에서 4 m 미만인지 판정한다. Protocol B는 두 위치 사이 거리가 4 m 이하인 모든 쌍을 양성으로 놓는다. 후보 하나를 찾는 성능과 전체 쌍의 분류 성능은 구분해야 한다.

반복되는 지하 주차장 기둥처럼 서로 다른 위치에서 비슷한 패턴이 나타날 수 있다. 검색 점수만으로는 두 스캔 사이의 이동량을 알 수 없다.

## 상대 자세 검증

LiDAR에서는 과거 후보 주변의 포인트 클라우드를 기준으로 두고 현재 스캔을 정합한다. 초기값에는 오도메트리로 구한 상대 자세와 장소 검색에서 얻은 회전 추정치를 활용할 수 있다.

- **[ICP](/blog/icp/)** — 대응점 간 거리 또는 점과 평면 사이의 거리를 줄여 회전과 이동을 추정한다.
- **[NDT](/blog/ndt/)** — 과거 스캔을 격자별 정규분포로 표현하고, 현재 포인트가 그 분포에 잘 맞는 자세를 찾는다.

검증할 때는 정합 잔차와 함께 **겹친 영역의 비율, 대응점의 공간 분포, 초기값에서 바뀐 이동량**을 본다. 긴 벽 한 면에 대응점이 몰리면 벽을 따라 몇 m 이동해도 점과 평면 사이의 거리는 거의 변하지 않는다.

## 포즈 그래프 최적화

[Pose Graph](/blog/slam-optimization/#pose-graph)에서 **Node**는 한 시점의 위치와 방향, **Edge**는 두 시점 사이에서 측정한 이동과 회전이다. 프레임 935와 4205는 중간 키프레임을 거쳐 Odometry로 연결돼 있다. 두 프레임의 스캔을 직접 정합해 얻은 제약이 Loop Edge다.

<div class="post-compact-table">

| KITTI 02 · 935 ↔ 4205 | 두 위치 사이의 거리 |
| --- | ---: |
| [Loop Edge의 측정값](https://github.com/YooJuno/lidar-visual-slam/blob/main/results/kitti02/fusion/loops.csv#L2) | 0.31 m |
| [최적화 후 노드 간 거리](https://github.com/YooJuno/lidar-visual-slam/blob/main/results/kitti02/fusion/robot_poses.txt) | 0.35 m |
| [KITTI 기준 궤적](https://github.com/YooJuno/lidar-visual-slam/blob/main/results/kitti02/paired_loop_errors.csv#L2) | 4.11 m |

</div>

정합으로 측정한 상대 이동은 **0.31 m**였다. 최적화 후 저장한 [노드 936과 4206](https://github.com/YooJuno/lidar-visual-slam/blob/main/cpp/replay.cpp#L272-L290)의 X, Y, Z 좌표로 거리를 계산하면 **0.35 m**다. 이 구현에서 노드 ID는 프레임 번호에 1을 더한 값이다.

최적화 결과는 정합값과 약 4 cm 차이지만 기준 궤적보다 **약 3.8 m** 짧다. 같은 도로를 찾고도 두 위치 사이의 거리를 과소평가한 사례다. [KITTI 기준 궤적](https://github.com/YooJuno/lidar-visual-slam/blob/main/scripts/report.py#L169-L174)은 사후 평가에만 사용했다.

[Pose Graph Optimization](/blog/slam-optimization/#pose-graph-optimization)은 각 측정의 불확실성에 따라 잔차에 가중치를 주고 여러 자세를 함께 조정한다. 잘못된 Edge에 큰 가중치를 주면 그 양쪽의 궤적까지 틀어진다. [iSAM2](/blog/slam-optimization/#isam2)는 새 제약이 영향을 주는 부분만 다시 계산한다.

## SLAM별 구성

### Cartographer

1. **로컬 정합** — 현재 스캔을 활성 서브맵에 맞추고 관측을 누적한다.
2. **Fast Correlative Scan Matching** — 노드와 다른 서브맵 사이에서 위치와 각도를 탐색한다. 거친 격자에서 얻은 점수 상한이 낮은 구간은 분기 한정법으로 제외한다.
3. **Ceres Scan Matching** — 통과한 후보의 위치와 회전을 연속 좌표에서 정밀하게 조정한다.
4. **전역 최적화** — 새 제약을 넣고 노드와 서브맵의 자세를 함께 보정한다. [Cartographer](/blog/cartographer/)

### LOAM 계열과 HDL Graph SLAM

- **[LOAM](/blog/loam/)** — 원 논문은 연속 스캔의 특징 정합과 지도 정합을 다룬다. 명시적인 루프 검출은 없다.
- **[LeGO-LOAM](/blog/lego-loam/)** — 루프 기능을 켜면 추정 위치 근처의 과거 키프레임을 찾고 ICP로 검증한 뒤 iSAM2에 반영한다. 누적 오차가 검색 반경보다 크면 후보를 놓친다.
- **[HDL Graph SLAM](https://github.com/koide3/hdl_graph_slam)** — NDT 기반 오도메트리와 루프 검출을 사용하며 GPS, IMU, 바닥 평면 제약도 그래프에 추가할 수 있다.

## KITTI 02 결과

첫 사진의 KITTI 02 주행에서는 RTAB-Map의 영상 단어 검색으로 후보를 찾았다. 동일한 스테레오 오도메트리에서 재방문 상대 자세에 LiDAR ICP를 적용한 경우와 적용하지 않은 경우를 비교했다.

![KITTI 02에서 공통 스테레오 오도메트리와 그래프 최적화 후 두 궤적을 기준 경로에 정렬한 결과](./kitti02-trajectory.png)

*회색 점선은 공통 오도메트리, 갈색과 청록색은 각각 영상 정합과 LiDAR ICP 추가 후의 궤적이다.*

- 공통 자세 933개를 기준 궤적에 강체 정렬한 위치 오차(RMSE) — 오도메트리 **13.22 m**, 영상 정합 **7.52 m**, LiDAR ICP 추가 **7.65 m**
- 두 실행 모두 루프 48쌍을 채택했고, 이 중 47쌍이 공통이었다. 전체 궤적 오차와 개별 루프의 상대 자세 오차는 따로 평가했다.

[실행 설정과 평가](/blog/lidar-visual-slam/#loop-closure) · [KITTI Odometry, Geiger 외](https://www.cvlibs.net/datasets/kitti/) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
