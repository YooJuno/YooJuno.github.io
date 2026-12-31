---
title: "SLAM Optimization"
slug: "slam-optimization"
date: "2026-12-31"
createdAt: "2026-12-31T17:12:13+09:00"
category: "Perception"
tags:
  - SLAM
  - Bundle Adjustment
  - Pose Graph
  - iSAM2
summary: "Pose Graph의 Node와 Edge, Odometry와 Loop Closure 제약. 다섯 자세의 보정 예제와 Bundle Adjustment, iSAM2."
---

**SLAM Optimization**은 여러 시점의 관측과 추정값 사이의 오차를 줄이도록 센서 자세와 지도 좌표를 조정하는 과정이다.

<dl class="algorithm-io">
<dt>분류</dt><dd>SLAM Backend · 비선형 최소제곱 최적화</dd>
<dt>입력</dt><dd>초기 자세, 관측값과 불확실성, 필요에 따라 3D Landmark 초기 좌표</dd>
<dt>출력</dt><dd>보정된 자세와 궤적. Bundle Adjustment에서는 3D Landmark 좌표도 갱신</dd>
</dl>

## Pose Graph

**Pose Graph**(포즈 그래프)는 시점별로 추정한 로봇의 위치와 방향을 노드로 두고, 두 시점 사이에서 측정한 이동과 회전을 선으로 연결한 그래프다.

- **Node**　한 시점의 위치와 방향(Pose). 2D에서는 X, Y, yaw로, 3D에서는 X, Y, Z, roll, pitch, yaw로 표현한다.
- **Edge**　두 노드 사이의 제약. 한 노드를 기준으로 측정한 다른 노드의 상대 자세와 그 불확실성을 담는다.

<figure class="post-figure post-figure--diagram">

![오른쪽을 보는 X₁, X₂에서 위를 보는 X₃, 왼쪽을 보는 X₄, 아래를 보는 X₅까지 연결된 그래프. X₅와 X₂ 사이에 점선으로 루프 제약이 추가된다.](./pose-graph.svg)

<figcaption>흰 점은 위치, 삼각형의 뾰족한 끝은 전방을 나타낸다. <a href="https://github.com/borglab/gtsam/blob/4.2/examples/Pose2SLAMExample.cpp#L73-L99">GTSAM의 2D 예제</a>에서 다섯 상대 자세 제약을 모두 만족하는 배치다.</figcaption>
</figure>

- **실선 · Odometry**　연속된 시점의 자세를 잇는다. X₂에서 2 m 전진하고 왼쪽으로 90° 회전하면 X₃가 된다.
- **점선 · [Loop Closure](/blog/loop-closure/)**　재방문한 두 시점의 상대 자세를 나타낸다. X₅에서 보면 X₂는 전방 2 m에 있고, 방향은 왼쪽으로 90° 돌아 있다.

점선이 추가되면 실선을 따라 X₅ → X₄ → X₃ → X₂로 누적한 상대 변환과 X₅ → X₂를 직접 측정한 값을 비교할 수 있다.

## 관측값과 잔차

센서로 측정한 값과 현재 추정한 자세에서 예측한 값의 차이를 **잔차**라고 한다. Pose Graph에서는 상대 이동과 회전으로, Bundle Adjustment에서는 영상의 픽셀 단위로 잔차를 계산한다.

### Pose Graph Optimization

[GTSAM 코드의 초기값](https://github.com/borglab/gtsam/blob/4.2/examples/Pose2SLAMExample.cpp#L95-L99)에서 X₅의 yaw는 −90°, X₂는 약 −11.5°다. 두 노드에서 계산한 상대 회전은 78.5°로, 점선에 기록한 90°와 **11.5° 차이**가 난다.

X₂의 yaw를 0°로 고치면 점선의 회전 오차는 사라진다. 이때 X₂에 연결된 실선 두 개의 잔차도 달라진다. Pose Graph Optimization에서는 **Edge의 측정값은 그대로 두고 여러 노드의 위치와 방향을 함께 조정**해 전체 오차를 줄인다.

- **측정값** `Zᵢⱼ`　Odometry나 스캔 정합으로 얻은 i 기준 j의 상대 자세.
- **예측값** `Xᵢ⁻¹ Xⱼ`　지도 좌표계에서 추정한 두 자세로 계산한 i 기준 j의 상대 자세.
- **잔차** `rᵢⱼ = Log(Zᵢⱼ⁻¹ Xᵢ⁻¹ Xⱼ)`　측정값에서 예측값까지의 변환을 이동과 회전 성분으로 표현한 벡터.

상대 자세만 측정하면 궤적 전체를 옮기거나 돌려도 잔차가 같다. 보통 첫 자세를 고정하거나, GTSAM 예제처럼 시작 위치와 방향에 대한 사전 정보(Prior)를 추가해 좌표계의 기준을 정한다. [GTSAM PoseSLAM](https://gtsam.org/tutorials/intro.html#sec_Pose2SLAM)

[LiDAR SLAM](/blog/lidar-slam/#optimization)에서는 보정된 자세에 각 키프레임의 포인트 클라우드를 다시 배치해 지도를 갱신한다. [KITTI 02의 정합 측정값과 보정 결과](/blog/loop-closure/#포즈-그래프-최적화)

### Bundle Adjustment

[Visual SLAM](/blog/visual-slam/)에서 한 Landmark를 여러 Keyframe이 관측하면 각 영상에 **Reprojection Error**가 하나씩 생긴다.

- **변수**　카메라 자세 Xᵢ와 3D Landmark 위치 Pⱼ.
- **관측**　영상 i에 기록한 점 j의 픽셀 좌표 uᵢⱼ.
- **잔차**　`rᵢⱼ = uᵢⱼ − π(Xᵢ⁻¹ Pⱼ)`. 지도 좌표의 점을 카메라 좌표로 옮겨 투영한 위치와 관측 위치의 차이.

같은 3D 점을 세 영상에서 관측했다면 점을 한 번 옮길 때 세 영상의 잔차가 모두 달라진다. [ORB-SLAM](/blog/slam-where-am-i/)의 Local Bundle Adjustment는 주변 Keyframe과 Map Point를 함께 조정하고, 같은 점을 관측한 다른 Keyframe의 자세는 고정한다. [논문 VI-D절](https://arxiv.org/pdf/1502.00956)

단안 영상만으로는 카메라 사이의 거리와 3D 점까지의 깊이를 같은 비율로 늘려도 픽셀 좌표가 같다. 실제 크기를 복원하려면 길이를 알고 있는 기준이 필요하다.

## 비선형 최소제곱

Pose Graph Optimization과 Bundle Adjustment는 모두 Gauss–Newton이나 Levenberg–Marquardt로 풀 수 있다.

각 잔차를 관측 공분산의 역행렬 Ωₖ로 가중해 `∑ₖ rₖᵀ Ωₖ rₖ`를 최소화할 수 있다. 관측을 더 정확하다고 가정할수록 해당 잔차에 큰 가중치가 걸린다.

[KITTI 02](/blog/loop-closure/#포즈-그래프-최적화)에서 프레임 935와 4205의 정합 결과는 **0.31 m**였다. 잘못된 측정에 큰 가중치를 주면 잔차가 작아져도 추정 궤적은 기준 궤적에서 멀어질 수 있다.

### Gauss–Newton

1. 현재 추정값에서 가중치를 반영한 잔차 r과 Jacobian J를 계산한다.
2. 선형 근사 `r + JΔ`의 제곱합을 최소화하는 보정량 Δ를 구한다. 정규방정식은 `JᵀJΔ = −Jᵀr`이다.
3. 위치와 회전에 보정량을 적용하고 새 자세에서 다시 선형화한다.

### Levenberg–Marquardt

`(JᵀJ + λI)Δ = −Jᵀr`처럼 감쇠항을 추가한다. 실제 비용이 선형 근사로 예측한 만큼 줄면 λ를 낮춘다. 비용이 오르면 갱신을 취소하고 λ를 키워 보정 폭을 줄인다. [Ceres Solver의 Trust Region 알고리즘](https://ceres-solver.readthedocs.io/latest/nnls_solving.html#levenberg-marquardt)

## iSAM2

[Kaess 외, *iSAM2* (2012)](https://www.cs.cmu.edu/~kaess/pub/Kaess12ijrr.html)는 관측이 한 건씩 추가될 때 이전 계산을 재사용할 수 있는 범위를 **Bayes Tree**로 관리한다.

1. 새 관측에 연결된 변수에서 트리의 루트까지 영향을 받는 경로를 찾는다.
2. 추정값이 선형화 기준에서 크게 변한 변수를 골라 관련 관측을 다시 선형화한다.
3. 영향을 받은 부분을 다시 분해하고, 바뀌지 않은 하위 트리를 연결한다.

<figure class="post-figure post-figure--diagram">

![x₁과 x₃ 사이에 관측을 추가하기 전과 후의 Bayes Tree. 오른쪽 초록색 하위 트리는 그대로 유지된다.](./isam2-bayes-tree.png)

<figcaption>파란 점선으로 표시한 제약을 추가하면 빨간 점선 안의 노드만 다시 계산한다. 초록색 하위 트리는 그대로 연결한다. <a href="https://www.cs.cmu.edu/~kaess/pub/Kaess12ijrr.pdf#page=8">Kaess 외, 그림 6</a> 인용.</figcaption>
</figure>

### 논문의 처리 시간

저자들이 3D 시뮬레이션에서 측정한 업데이트당 평균 시간이다. iSAM2는 단일 스레드에서 10단계마다 재선형화 여부를 확인했다. [논문 표 1](https://www.cs.cmu.edu/~kaess/pub/Kaess12ijrr.pdf#page=14)

<div class="post-compact-table">

| 데이터 | 자세 수 | iSAM1 | iSAM2 |
| --- | ---: | ---: | ---: |
| Sphere2500 | 2,500 | 21.7 ms | 30.4 ms |
| Torus10000 | 10,000 | 86.4 ms | 35.2 ms |

</div>

<figure class="post-figure post-figure--diagram">

![시뮬레이션 궤적의 최적화 전후 비교. 위는 Sphere2500, 아래는 Torus10000.](./isam2-sphere-torus.png)

<figcaption>오도메트리를 누적한 궤적(왼쪽)과 iSAM2 보정 결과(오른쪽). 위는 구면, 아래는 고리 표면을 주행한 시뮬레이션이다. <a href="https://www.cs.cmu.edu/~kaess/pub/Kaess12ijrr.pdf#page=13">Kaess 외, 그림 13</a> 인용.</figcaption>
</figure>

Torus10000에서 iSAM2는 평균 35.2 ms, 최대 **487 ms**가 걸렸다. 재선형화 대상이 늘면 트리에서 다시 계산할 부분도 커진다. Sphere2500에서는 iSAM1의 평균 시간이 더 짧았다.

## 구현

- [GTSAM](https://gtsam.org/tutorials/intro.html)　Factor Graph 구성과 iSAM2 증분 업데이트.
- [g2o](https://ieeexplore.ieee.org/document/5979949/)　자세와 Landmark를 Vertex로, 관측을 Edge로 표현하는 그래프 최적화 라이브러리.
- [Ceres Solver](https://ceres-solver.readthedocs.io/latest/nnls_tutorial.html)　Parameter Block과 Residual Block으로 Bundle Adjustment와 Pose Graph 구성.
